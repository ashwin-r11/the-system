/** Chronicle: the plan's five-line journal. Saving today's entry clears the "Chronicle" daily and writes
 * the Day note into the vault (vault/The System/Days/YYYY/YYYY-MM-DD.md). */
import { useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';
import type { CompletionResponse, Hero, JournalEntry } from '../api/types';
import { play } from '../sound/synth';
import { afterJournal, toast, useStore } from '../state/store';
import { SystemWindow } from '../ui/kit';

const EMPTY: Omit<JournalEntry, 'day_ist'> = { energy: null, mood: '', happened: '', felt: '', differently: '', wins: '', tomorrow_one: '', free_text: '' };
const LINES: Array<[keyof typeof EMPTY, string]> = [
  ['happened', 'What happened'],
  ['felt', 'What I felt'],
  ['differently', "What I'll do differently"],
  ['wins', 'Wins'],
  ['tomorrow_one', "Tomorrow's one thing"],
];

export default function ChroniclePage() {
  const day = useStore((s) => s.status?.day_ist);
  const [form, setForm] = useState(EMPTY);
  const [list, setList] = useState<JournalEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [vaultNote, setVaultNote] = useState<string | null>(null);

  useEffect(() => {
    if (!day) return;
    void api<JournalEntry | null>(`/api/journal/${day}`).then((e) => setForm(e ? { ...EMPTY, ...e } : EMPTY));
    void api<JournalEntry[]>('/api/journal').then(setList);
  }, [day]);

  if (!day) return null;
  const set = (k: keyof typeof EMPTY, v: string | number | null) => setForm((f) => ({ ...f, [k]: v }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await api<{ completions: CompletionResponse[]; hero: Hero; system_messages: string[]; vault: string }>(`/api/journal/${day}`, { method: 'PUT', json: form });
      afterJournal(r);
      play(r.completions.length ? 'xp' : 'tick');
      setVaultNote(r.vault === 'written' ? 'Day note written to the vault.' : r.vault === 'unchanged' ? 'Vault note already up to date.' : 'Vault folder unavailable: use the zip download in Settings.');
      toast('[ SYSTEM ] Chronicle saved.');
      setList(await api<JournalEntry[]>('/api/journal'));
    } catch (err) {
      toast(`[ SYSTEM ] ${err instanceof ApiError ? err.message : 'Could not save.'}`, 'warn');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-4">
      <SystemWindow title="CHRONICLE" id="chronicle" right={<span className="font-px num text-px-s text-text-2">{day}</span>}>
        <form onSubmit={save} className="flex flex-col gap-4">
          <fieldset>
            <legend className="mb-2 font-px text-px-s text-text-2">Energy</legend>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-pressed={form.energy === n} onClick={() => set('energy', form.energy === n ? null : n)}
                  className={`btn w-12 px-0 ${form.energy === n ? 'btn-primary' : ''}`}>{n}</button>
              ))}
            </div>
          </fieldset>
          <label className="flex flex-col gap-1">
            <span className="font-px text-px-s text-text-2">Mood (one word)</span>
            <input className="field" maxLength={40} value={form.mood} onChange={(e) => set('mood', e.target.value)} />
          </label>
          {LINES.map(([k, label]) => (
            <label key={k} className="flex flex-col gap-1">
              <span className="font-px text-px-s text-text-2">{label}</span>
              <textarea className="field min-h-[64px]" rows={2} value={form[k] as string} onChange={(e) => set(k, e.target.value)} />
            </label>
          ))}
          <label className="flex flex-col gap-1">
            <span className="font-px text-px-s text-text-2">Free text</span>
            <textarea className="field min-h-[96px]" rows={4} value={form.free_text} onChange={(e) => set('free_text', e.target.value)} />
          </label>
          <div className="flex items-center gap-3">
            <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save chronicle'}</button>
            {vaultNote && <span className="font-mono text-xs text-text-2">{vaultNote}</span>}
          </div>
        </form>
      </SystemWindow>
      <SystemWindow title="PAST ENTRIES" id="past">
        {list.length === 0 ? <p className="font-mono text-sm text-text-2">No entries yet. The first one starts the record.</p> : (
          <ul className="flex flex-col gap-3">
            {list.map((e) => (
              <li key={e.day_ist} className="tile p-3">
                <p className="font-px text-px-s text-phosphor">{e.day_ist} · energy {e.energy ?? '—'} · {e.mood || '—'}</p>
                <p className="mt-1 font-body text-sm text-text">{e.happened || e.wins || e.free_text}</p>
              </li>
            ))}
          </ul>
        )}
      </SystemWindow>
    </div>
  );
}
