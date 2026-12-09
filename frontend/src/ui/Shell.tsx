import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router';
import { api } from '../api/client';
import { setSoundEnabled } from '../sound/synth';
import { closePrompt, logValue, refresh, runCommand, setPalette, toast, useStore } from '../state/store';
import { Icon, type IconName } from './Icon';

const NAV: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/', label: 'Status', icon: 'home' },
  { to: '/quests', label: 'Quests', icon: 'list' },
  { to: '/map', label: 'Map', icon: 'map' },
  { to: '/chronicle', label: 'Chronicle', icon: 'notebook' },
  { to: '/settings', label: 'Settings', icon: 'gear' },
];

function useIstClock(nowIst: string | undefined, timeZone = 'UTC'): string {
  const [label, setLabel] = useState('');
  useEffect(() => {
    if (!nowIst) return;
    const offset = Date.parse(nowIst) - Date.now();
    const fmt = () => {
      const d = new Date(Date.now() + offset);
      // Format in the player's zone regardless of the device's own setting.
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone, weekday: 'short', month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
      }).formatToParts(d);
      const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
      setLabel(`${get('weekday')}, ${get('month')} ${get('day')}|${get('year')} · ${get('hour')}:${get('minute')}`);
    };
    fmt();
    const id = window.setInterval(fmt, 20000);
    return () => window.clearInterval(id);
  }, [nowIst, timeZone]);
  return label;
}

export function TopBar() {
  const status = useStore((s) => s.status);
  const clock = useIstClock(status?.now_ist, status?.timezone);
  const [sound, setSound] = useState(status?.settings.sound ?? true);
  useEffect(() => setSound(status?.settings.sound ?? true), [status?.settings.sound]);
  const toggleSound = async () => {
    const next = !sound;
    setSound(next);
    setSoundEnabled(next);
    try {
      await api('/api/settings', { method: 'PUT', json: { sound: next } });
    } catch {
      /* keep the local choice */
    }
  };
  const name = (status?.hero.name ?? 'Hero').toUpperCase();
  return (
    <header className="flex items-center gap-3 px-3 pb-2 lg:px-5" style={{ paddingTop: 'calc(var(--safe-top) + 10px)' }}>
      <h1 className="sys-header glow flex-none">
        <span className="hidden sm:inline">[ {name}&apos;S STATUS ]</span>
        <span className="sm:hidden">[ STATUS ]</span>
      </h1>
      <div className="hidden h-px flex-1 bg-frame sm:block" />
      <span className="ml-auto min-w-0 truncate whitespace-nowrap font-mono num text-xs text-text-2 sm:ml-0 sm:font-px sm:text-px-s" aria-label="Date and time, India">
        {clock.split('|')[0]}<span className="hidden sm:inline">, {clock.split('|')[1]}</span><span className="sm:hidden"> · {clock.split('· ')[1]}</span>
      </span>
      <button type="button" onClick={() => setPalette(true)} className="grid h-11 w-11 flex-none place-items-center text-text-2 hover:text-on-active" aria-label="Quick log (Ctrl+K)" title="Quick log (Ctrl+K)">
        <Icon name="terminal" />
      </button>
      <button type="button" onClick={toggleSound} className="grid h-11 w-11 flex-none place-items-center text-text-2 hover:text-on-active" aria-label={sound ? 'Mute sounds' : 'Unmute sounds'} aria-pressed={!sound}>
        <Icon name={sound ? 'volumeOn' : 'volumeOff'} />
      </button>
    </header>
  );
}

export function LeftRail() {
  const oath = useStore((s) => s.status?.oath ?? '');
  const motto = oath.replace('[ SYSTEM ] ', '');
  return (
    <nav aria-label="Main" className="sys-window sticky top-3 hidden w-[220px] flex-none flex-col p-2 lg:flex 3xl:w-[240px]" style={{ maxHeight: 'calc(100vh - 90px)' }}>
      <ul className="flex flex-col gap-1">
        {NAV.map((n) => (
          <li key={n.to}>
            <NavLink to={n.to} end={n.to === '/'} className="nav-row flex min-h-[44px] items-center gap-3 px-3">
              {({ isActive }) => (
                <>
                  <Icon name={isActive ? 'play' : n.icon} size={22} />
                  <span className="font-px text-px-s">{n.label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="mt-4 border-t border-line pt-4 text-text-2">
        <p className="px-3 font-mono text-xs uppercase tracking-wider text-muted">Later phases</p>
        <p className="px-3 py-1 font-mono text-xs text-muted">Arsenal · Vault · Guild · Treasury · Shop · Forge · Save Point</p>
      </div>
      <p className="mt-auto px-3 pb-2 pt-6 font-body text-sm italic text-text-2">{motto}</p>
    </nav>
  );
}

const BOTTOM: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/', label: 'Status', icon: 'home' },
  { to: '/quests', label: 'Quests', icon: 'list' },
  { to: '/map', label: 'Map', icon: 'map' },
  { to: '/chronicle', label: 'Chronicle', icon: 'notebook' },
  { to: '/more', label: 'More', icon: 'more' },
];

export function BottomNav() {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-frame bg-panel lg:hidden" style={{ paddingBottom: 'var(--safe-bottom)' }}>
      <ul className="mx-auto flex max-w-xl">
        {BOTTOM.map((n) => (
          <li key={n.to} className="flex-1">
            <NavLink to={n.to} end={n.to === '/'} className="nav-row flex h-14 flex-col items-center justify-center gap-0.5">
              <Icon name={n.icon} size={22} />
              <span className="font-mono text-[11px] leading-none">{n.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed inset-x-0 z-40 flex flex-col items-center gap-2 px-3" style={{ top: 'calc(var(--safe-top) + 56px)' }} aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`sys-window anim-slide max-w-md px-4 py-2 font-mono text-sm ${t.tone === 'warn' ? 'text-warning' : 'text-text'}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

function Modal({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.querySelector<HTMLElement>('input,button')?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      if (prev instanceof HTMLElement) prev.focus();
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-3 anim-fade" style={{ background: 'rgba(5,12,8,.8)', paddingTop: 'calc(var(--safe-top) + 12vh)' }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={label} className="sys-window anim-power w-full max-w-lg p-4">
        {children}
      </div>
    </div>
  );
}

const PRESETS: Record<string, { title: string; kind: string; unit: string; values: number[]; step: string }> = {
  sleep: { title: 'Log sleep', kind: 'sleep', unit: 'hours', values: [6, 7, 7.5, 8, 8.5], step: '0.25' },
  deep_work: { title: 'Log deep work', kind: 'deep_work', unit: 'minutes', values: [30, 45, 60, 90, 120], step: '5' },
};

/** Opened when a linked-log quest is tapped: one more tap on a preset logs it (≤ 2 taps). */
export function LogPrompt() {
  const prompt = useStore((s) => s.prompt);
  const [custom, setCustom] = useState('');
  if (!prompt) return null;
  const preset = PRESETS[prompt.log];
  if (!preset) return null;
  const submit = async (v: number) => {
    closePrompt();
    setCustom('');
    try {
      await logValue(preset.kind, v);
    } catch (e) {
      toast(`[ SYSTEM ] ${(e as Error).message}`, 'warn');
    }
  };
  return (
    <Modal label={preset.title} onClose={closePrompt}>
      <h2 className="sys-header mb-3">[ {preset.title.toUpperCase()} ]</h2>
      <p className="mb-3 font-mono text-sm text-text-2">Target: {prompt.value} {preset.unit}</p>
      <div className="mb-3 grid grid-cols-5 gap-2">
        {preset.values.map((v) => (
          <button key={v} type="button" className={`btn px-0 ${v === prompt.value ? 'btn-primary' : ''}`} onClick={() => void submit(v)}>
            {v}
          </button>
        ))}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = Number(custom); if (v > 0) void submit(v); }}>
        <input className="field" inputMode="decimal" type="number" step={preset.step} min="0" placeholder={`Other (${preset.unit})`} value={custom} onChange={(e) => setCustom(e.target.value)} aria-label={`Other amount in ${preset.unit}`} />
        <button className="btn" type="submit">Log</button>
      </form>
    </Modal>
  );
}

const HINTS = ['sleep 7.5', 'deep 60 lean', 'study 45', 'meditate 10', 'train pull', 'done rise', 'journal', 'help'];

export function CommandPalette({ onOpen }: { onOpen: (page: string) => void }) {
  const open = useStore((s) => s.paletteOpen);
  const [text, setText] = useState('');
  const [reply, setReply] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  if (!open) return null;
  const close = () => {
    setPalette(false);
    setReply([]);
    setText('');
  };
  const submit = async (value: string) => {
    if (!value.trim() || busy) return;
    setBusy(true);
    try {
      const r = await runCommand(value);
      if (r.open) {
        close();
        onOpen(r.open);
        return;
      }
      if (r.error === 'needs_log') {
        setReply(r.system_messages);
      } else {
        setReply(r.system_messages.length ? r.system_messages : ['[ SYSTEM ] Done.']);
      }
      if (r.ok) setText('');
      await refresh();
    } catch (e) {
      setReply([`[ SYSTEM ] ${(e as Error).message}`]);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal label="Quick log" onClose={close}>
      <form onSubmit={(e) => { e.preventDefault(); void submit(text); }} className="flex items-center gap-2">
        <span className="font-px text-px-m text-phosphor" aria-hidden>&gt;</span>
        <input
          className="field font-mono"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="sleep 7.5 · deep 60 lean · train pull"
          aria-label="Command"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {HINTS.map((h) => (
          <button key={h} type="button" data-small-ok className="border border-line px-2 py-1 font-mono text-xs text-text-2 hover:text-on-active" style={{ minHeight: 32 }} onClick={() => setText(h)}>
            {h}
          </button>
        ))}
      </div>
      <div className="mt-3 min-h-[1.5rem] font-mono text-sm text-text" aria-live="polite">
        {reply.map((r, i) => <p key={i}>{r}</p>)}
      </div>
    </Modal>
  );
}
