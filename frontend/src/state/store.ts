/** App state: the status payload, optimistic quest ticks, the moment queue and toasts. */
import { useSyncExternalStore } from 'react';
import { api, ApiError, idemKey } from '../api/client';
import type { CommandResponse, CompletionResponse, Hero, LogResponse, ProgressEvent, Quest, Status } from '../api/types';
import { play } from '../sound/synth';

export interface Toast { id: number; text: string; tone?: 'system' | 'warn' }
export interface Float { id: number; questId: string; text: string }
export interface Prompt { questId: string; log: string; unit?: string; value?: number }

interface State {
  status: Status | null;
  error: string | null;
  moments: ProgressEvent[];
  toasts: Toast[];
  floats: Float[];
  pending: Record<string, boolean>;
  prompt: Prompt | null;
  paletteOpen: boolean;
}

let state: State = { status: null, error: null, moments: [], toasts: [], floats: [], pending: {}, prompt: null, paletteOpen: false };
const listeners = new Set<() => void>();
let seq = 1;

function set(patch: Partial<State> | ((s: State) => Partial<State>)): void {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  listeners.forEach((l) => l());
}

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => select(state),
  );
}

export const getState = (): State => state;

export function toast(text: string, tone: Toast['tone'] = 'system'): void {
  const id = seq++;
  set((s) => ({ toasts: [...s.toasts, { id, text, tone }].slice(-4) }));
  window.setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4200);
}

function floatXp(questId: string, text: string): void {
  const id = seq++;
  set((s) => ({ floats: [...s.floats, { id, questId, text }] }));
  window.setTimeout(() => set((s) => ({ floats: s.floats.filter((f) => f.id !== id) })), 950);
}

const BIG = new Set(['awakening', 'level_up', 'title_unlock']);

function queueMoments(events: ProgressEvent[]): void {
  const awakened = events.some((e) => e.type === 'awakening');
  // The Awakening moment already shows Lv 1, rank E and the Village Apprentice title.
  const big = events.filter((e) => BIG.has(e.type) && !(awakened && ((e.type === 'level_up' && e.to === 1) || e.title_id === 't_apprentice')));
  // Order (system-ui): rank-up, Awakening, level-up, title, loot, stat level-up.
  const order = ['awakening', 'level_up', 'title_unlock'];
  big.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  // A level-up that lands together with Awakening is shown inside the Awakening moment's tail.
  if (big.length) set((s) => ({ moments: [...s.moments, ...big] }));
  for (const e of events) {
    if (e.type === 'stat_level_up') toast(`[ SYSTEM ] ${e.stat} reached Lv ${e.to}.`);
    if (e.type === 'daily_all_clear') play('allclear');
    if (e.type === 'level_down') toast(`[ SYSTEM ] Level adjusted: Lv ${e.from} → Lv ${e.to}.`);
  }
}

/** Client-only moment preview for the debug overlay: nothing is sent to the server. */
export function previewMoment(e: ProgressEvent): void {
  set((s) => ({ moments: [...s.moments, e] }));
}

export function shiftMoment(): void {
  set((s) => ({ moments: s.moments.slice(1) }));
}

function prependFeed(lines: string[]): void {
  if (!state.status || !lines.length) return;
  const now = new Date().toISOString();
  const items = lines.map((text) => ({ id: `local-${seq++}`, at: now, text, key: 'local' }));
  set((s) => (s.status ? { status: { ...s.status, feed: [...items.reverse(), ...s.status.feed].slice(0, 30) } } : {}));
}

function applyHero(hero: Hero): void {
  set((s) => (s.status ? { status: { ...s.status, hero } } : {}));
}

function patchQuest(id: string, patch: Partial<Quest>): void {
  set((s) => {
    if (!s.status) return {};
    const quests = s.status.quests.map((q) => (q.id === id ? { ...q, ...patch } : q));
    return { status: { ...s.status, quests, dailies_done: quests.filter((q) => q.status === 'done').length } };
  });
}

function applyCompletion(r: CompletionResponse): void {
  patchQuest(r.quest.id, { status: 'done' });
  applyHero(r.hero);
  prependFeed(r.system_messages);
  queueMoments(r.events);
}

export async function refresh(): Promise<void> {
  try {
    const status = await api<Status>('/api/status');
    set({ status, error: null });
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 401)) set({ error: (e as Error).message });
  }
}

export async function completeQuest(q: Quest): Promise<void> {
  if (state.pending[q.id]) return;
  if (q.completion.kind === 'linked_log') {
    if (q.completion.log === 'journal_entry') return; // the row navigates to the Chronicle instead
    set({ prompt: { questId: q.id, log: q.completion.log ?? '', unit: q.completion.unit, value: q.completion.value } });
    return;
  }
  // Optimistic: tick, float the XP and play the blip before the server answers (≤ 300 ms budget).
  set((s) => ({ pending: { ...s.pending, [q.id]: true } }));
  patchQuest(q.id, { status: 'done' });
  floatXp(q.id, `+${q.xp} XP`);
  play('tick');
  try {
    const r = await api<CompletionResponse>(`/api/quests/${encodeURIComponent(q.id)}/complete`, {
      method: 'POST', headers: { 'Idempotency-Key': idemKey() },
    });
    applyCompletion(r);
    play('xp');
  } catch (e) {
    patchQuest(q.id, { status: 'open' });
    toast(`[ SYSTEM ] ${(e as Error).message}`, 'warn');
  } finally {
    set((s) => {
      const pending = { ...s.pending };
      delete pending[q.id];
      return { pending };
    });
  }
}

export async function undoQuest(q: Quest): Promise<void> {
  patchQuest(q.id, { status: 'open' });
  try {
    const r = await api<{ hero: Hero; system_messages: string[]; events: ProgressEvent[] }>(
      `/api/quests/${encodeURIComponent(q.id)}/undo`, { method: 'POST' });
    applyHero(r.hero);
    prependFeed(r.system_messages);
    queueMoments(r.events);
    await refresh();
  } catch (e) {
    patchQuest(q.id, { status: 'done' });
    toast(`[ SYSTEM ] ${(e as Error).message}`, 'warn');
  }
}

function applyLog(r: LogResponse | CommandResponse): void {
  for (const c of r.completions ?? []) {
    floatXp(c.quest.id, `+${c.xp_awarded} XP`);
    applyCompletion(c);
  }
  if (r.hero) applyHero(r.hero);
  const already = new Set((r.completions ?? []).flatMap((c) => c.system_messages));
  prependFeed((r.system_messages ?? []).filter((t) => !already.has(t)));
}

export async function runCommand(text: string): Promise<CommandResponse> {
  const r = await api<CommandResponse>('/api/command', { method: 'POST', json: { text } });
  if (r.ok) {
    play('tick');
    if (r.quest && r.events) applyCompletion(r as unknown as CompletionResponse);
    else applyLog(r);
  }
  return r;
}

export async function logValue(kind: string, value: number, tag?: string): Promise<void> {
  const r = await api<LogResponse>('/api/logs', { method: 'POST', json: { kind, value, tag } });
  play('tick');
  applyLog(r);
}

export function closePrompt(): void {
  set({ prompt: null });
}

export function setPalette(open: boolean): void {
  set({ paletteOpen: open });
}

export function afterJournal(r: { completions: CompletionResponse[]; hero: Hero; system_messages: string[] }): void {
  applyLog(r as unknown as LogResponse);
}

export function replaceStatus(status: Status): void {
  set({ status, moments: [] });
}
