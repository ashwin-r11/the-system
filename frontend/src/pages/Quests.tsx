import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Quest } from '../api/types';
import { completeQuest, refresh, toast, undoQuest, useStore } from '../state/store';
import { Icon } from '../ui/Icon';
import { STAT_COLOR, SystemWindow } from '../ui/kit';
import { QuestRow } from './Status';

const TABS = [
  { id: 'daily', label: 'Daily' },
  { id: 'main', label: 'Main' },
  { id: 'later', label: 'Weekly · Side · Gates' },
] as const;
type Tab = (typeof TABS)[number]['id'];

function MainQuest({ q, onChange }: { q: Quest; onChange: () => void }) {
  const done = q.status === 'done';
  const locked = q.region_state === 'locked';
  const act = async () => {
    if (locked) return;
    try {
      if (done) await undoQuest(q);
      else if (q.completion.kind === 'linked_log') toast('[ SYSTEM ] This quest clears itself from your logs (Treasury, Phase 2).');
      else await completeQuest(q);
    } finally {
      onChange();
    }
  };
  return (
    <li className={`tile flex items-start gap-3 p-3 ${locked ? 'opacity-50' : ''}`}>
      <button type="button" onClick={() => void act()} disabled={locked} aria-pressed={done}
        aria-label={locked ? `${q.title} (locked)` : done ? `Undo ${q.title}` : `Complete ${q.title}`}
        className={`check mt-0.5 h-11 w-11 ${done ? 'check-done' : ''}`}>
        {locked ? <Icon name="lock" size={18} className="text-muted" /> : done ? <Icon name="check" size={20} /> : null}
      </button>
      <div className="min-w-0 flex-1">
        <p className="font-px text-px-s text-text">{q.title}</p>
        <p className="font-body text-sm text-text-2">{q.flavour}</p>
        <p className="mt-1 font-mono text-xs text-text-2">
          {q.region}{q.due_date ? ` · due ${q.due_date}` : ''} · <span style={{ color: q.stat ? STAT_COLOR[q.stat] : undefined }}>{q.stat}</span>
        </p>
      </div>
      <span className="flex-none font-px num text-px-s text-xp">+{q.xp} XP</span>
    </li>
  );
}

export default function QuestsPage() {
  const [tab, setTab] = useState<Tab>('daily');
  const status = useStore((s) => s.status);
  const [main, setMain] = useState<Quest[] | null>(null);
  const loadMain = () => api<Quest[]>('/api/quests?type=main').then(setMain).catch(() => setMain([]));
  useEffect(() => {
    if (tab === 'main') void loadMain();
  }, [tab]);

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
    if (next === null) return;
    const t = TABS[(next + TABS.length) % TABS.length];
    setTab(t.id);
    document.getElementById(`tab-${t.id}`)?.focus();
  };

  return (
    <SystemWindow title="QUEST LOG" id="quests">
      <div role="tablist" aria-label="Quest types" className="mb-3 flex flex-wrap gap-2">
        {TABS.map((t, i) => (
          <button key={t.id} id={`tab-${t.id}`} role="tab" type="button" aria-selected={tab === t.id} aria-controls={`panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1} onKeyDown={(e) => onKey(e, i)} onClick={() => setTab(t.id)}
            className={`btn ${tab === t.id ? 'btn-primary' : ''}`}>{t.label}</button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'daily' && status && (
          <ul className="flex flex-col">{status.quests.map((q) => <QuestRow key={q.id} q={q} />)}</ul>
        )}
        {tab === 'main' && (
          main === null ? <p className="font-mono text-sm text-text-2">Loading…</p> : (
            <ul className="flex flex-col gap-2">{main.map((q) => <MainQuest key={q.id} q={q} onChange={() => { void loadMain(); void refresh(); }} />)}</ul>
          )
        )}
        {tab === 'later' && (
          <p className="font-mono text-sm text-text-2">[ SYSTEM ] Weekly quests, side quests with the stacking test, and gate checklists unlock in Phase 2.</p>
        )}
      </div>
    </SystemWindow>
  );
}
