/** The intro: a retro handheld-RPG dialog that asks the first-login questions and registers the hero.
 * Ledger (an original owl archivist) talks; the player answers in menus and text boxes.
 * Tap, Enter, Space or Z advances; arrow keys move the ▶ cursor. Every answer can be changed later. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError } from '../api/client';
import type { Status } from '../api/types';
import { GUIDE_SIZE, paintGuide } from '../art/guide';
import { play } from '../sound/synth';
import { replaceStatus } from '../state/store';
import { devicePxPerUnit } from '../fx/fx';
import { Sprite, useDpr } from '../ui/kit';

interface Daily { id: string; title: string; flavour: string; active: boolean }
interface IntroState {
  done: boolean;
  answers: { name: string; hero_class: string; home: string; timezone: string; sleep_hours: number; deep_minutes: number; motto: string; currency: string };
  dailies: Daily[];
}

export interface Answers {
  name: string; hero_class: string; home: string; timezone: string; sleep_hours: number; deep_minutes: number;
  dailies: string[]; goal: string; goal_months: number | null; motto: string; currency: string;
}

type Text = string | ((a: Answers) => string);
interface Option { label: string; value: string | number | null; other?: boolean }
type Step =
  | { kind: 'say'; text: Text; showHero?: boolean }
  | { kind: 'input'; key: 'name' | 'hero_class' | 'home' | 'timezone' | 'goal' | 'motto' | 'currency'; text: Text; placeholder?: string; optional?: boolean; max: number }
  | { kind: 'choice'; key: keyof Answers | 'confirm' | 'tz_ok'; text: Text; options: Option[] | ((a: Answers) => Option[]); when?: (a: Answers) => boolean }
  | { kind: 'multi'; text: Text }
  | { kind: 'submit' }
  | { kind: 'end'; text: Text };

const CLASSES: Option[] = [
  { label: 'Artificer · builds things', value: 'Artificer' },
  { label: 'Scholar · learns deeply', value: 'Scholar' },
  { label: 'Warrior · trains the body', value: 'Warrior' },
  { label: 'Ranger · explores, moves', value: 'Ranger' },
  { label: 'Bard · writes, connects', value: 'Bard' },
  { label: 'Something else…', value: null, other: true },
];

export const SCRIPT: Step[] = [
  { kind: 'say', text: '…' },
  { kind: 'say', text: 'Ah. A new light on the map. You can hear me, yes?' },
  { kind: 'say', text: "I am Ledger, keeper of the System's records. I write down every quest a hero clears." },
  { kind: 'say', text: 'This world runs on small daily quests. Clear them and you grow: XP, levels, stats, titles.' },
  { kind: 'say', text: 'But an empty record helps no one. Let me ask a few things first.' },
  { kind: 'input', key: 'name', text: 'What should I call you?', placeholder: 'Your name', max: 40 },
  { kind: 'say', text: (a) => `${a.name}… I'll write that down. Carefully.`, showHero: true },
  { kind: 'choice', key: 'hero_class', text: (a) => `And what kind of hero are you, ${a.name}?`, options: CLASSES },
  { kind: 'input', key: 'home', text: 'Where does your journey begin? Your home town is fine. (Leave it blank to skip.)', placeholder: 'Home town', optional: true, max: 60 },
  {
    kind: 'choice', key: 'tz_ok', text: (a) => `My map says your sun rises in ${a.timezone}. Is that right?`,
    options: [{ label: 'Yes, that\'s right', value: 'yes' }, { label: 'No, let me type it', value: null, other: true }],
  },
  {
    kind: 'choice', key: 'sleep_hours', text: 'How many hours of sleep restore you fully? (Sleep fills your HP.)',
    options: [7, 7.5, 8, 8.5, 9].map((h) => ({ label: `${h} hours`, value: h })),
  },
  {
    kind: 'choice', key: 'deep_minutes', text: 'On a good day, how long can you focus deeply? (Deep work fills your MP.)',
    options: [[45, '45 minutes'], [60, '1 hour'], [105, '1 h 45 min'], [120, '2 hours'], [180, '3 hours']].map(([v, l]) => ({ label: String(l), value: v })),
  },
  { kind: 'say', text: "Each morning I'll hand you daily quests. Pick the ones you'll take on. You can change them later." },
  { kind: 'multi', text: 'Choose your daily quests.' },
  { kind: 'input', key: 'goal', text: "Every hero needs a main quest. What's one big goal for the next few months? (Blank to skip.)", placeholder: 'e.g. Run a 10K', optional: true, max: 120 },
  {
    kind: 'choice', key: 'goal_months', when: (a) => !!a.goal, text: 'When do you want it done?',
    options: [[1, 'In 1 month'], [3, 'In 3 months'], [6, 'In 6 months'], [12, 'In a year'], [null, 'No deadline']].map(([v, l]) => ({ label: String(l), value: v })),
  },
  {
    kind: 'choice', key: 'motto', text: 'Every hero carries a motto. Which one is yours?',
    options: [
      { label: 'One quest at a time.', value: 'One quest at a time.' },
      { label: 'Small steps, every day.', value: 'Small steps, every day.' },
      { label: 'Rest is part of the quest.', value: 'Rest is part of the quest.' },
      { label: 'My own words…', value: null, other: true },
    ],
  },
  {
    kind: 'choice', key: 'currency', text: 'Last one. Which coin do you count in? (For the Treasury.)',
    options: [...['₹', '$', '€', '£', '¥'].map((c) => ({ label: c, value: c })), { label: 'Other…', value: null, other: true }],
  },
  {
    kind: 'choice', key: 'confirm',
    text: (a) => `So: ${a.name} the ${a.hero_class}${a.home ? ` of ${a.home}` : ''}. ${a.dailies.length} daily quests${a.goal ? `, and one main quest: ${a.goal}` : ''}. Is that right?`,
    options: [{ label: 'Yes, open the record', value: 'yes' }, { label: 'Start over', value: 'again' }],
  },
  { kind: 'submit' },
  { kind: 'end', text: 'The record is open. You are Level 0. Unranked. Unawakened.' },
  { kind: 'end', text: (a) => `Clear 50 XP of quests and you will Awaken. I'll be watching, ${a.name}. Good luck!` },
];

const INPUT_LABEL: Record<string, string> = { name: 'Name', hero_class: 'Class', home: 'Home town', timezone: 'Time zone', goal: 'Main goal', motto: 'Motto', currency: 'Currency' };

function detectTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function reduced(): boolean {
  return document.documentElement.classList.contains('fx-minimal');
}

/** Typewriter for one line. Returns the visible count and a way to finish it at once. */
function useTypewriter(text: string): [number, boolean, () => void] {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (reduced()) {
      setN(text.length);
      return;
    }
    setN(0);
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      if (i % 3 === 0 && text[i] && text[i] !== ' ') play('tick');
      setN(i);
      if (i >= text.length) window.clearInterval(id);
    }, 28);
    return () => window.clearInterval(id);
  }, [text]);
  return [n, n >= text.length, () => setN(text.length)];
}

/** Ledger, painted at whole device pixels per sprite pixel; blinks now and then in the Full tier. */
function Guide() {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = useDpr();
  const dpr = window.devicePixelRatio || 1;
  const n = devicePxPerUnit(window.innerWidth >= 640 ? 5 : 3, dpr);
  const css = (GUIDE_SIZE * n) / dpr;
  useEffect(() => {
    if (ref.current) paintGuide(ref.current, n);
  }, [n, key]);
  return (
    <div className="overflow-hidden" style={{ width: css, height: css }}>
      <canvas ref={ref} className="guide-strip block" style={{ width: css * 2, height: css, imageRendering: 'pixelated' }} />
    </div>
  );
}

function DialogBox({ text, done, n, arrow }: { text: string; done: boolean; n: number; arrow: boolean }) {
  return (
    <div className="dlg relative min-h-[7.5rem] px-4 py-3 sm:min-h-[8.5rem] sm:px-6 sm:py-4">
      <p className="dlg-text font-px text-px-s leading-relaxed sm:text-px-m" aria-hidden>
        {text.slice(0, n)}
        <span className="invisible">{text.slice(n)}</span>
      </p>
      <p className="sr-only" aria-live="polite">{text}</p>
      {arrow && done && <span className="dlg-arrow absolute bottom-2 right-4 font-px text-px-s" aria-hidden>▼</span>}
    </div>
  );
}

function Menu({ options, onPick, label }: { options: Option[]; onPick: (o: Option) => void; label: string }) {
  const [i, setI] = useState(0);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  useEffect(() => refs.current[0]?.focus(), [options]);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = (i + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length;
      setI(next);
      refs.current[next]?.focus();
      play('tick');
    }
  };
  return (
    <div role="menu" aria-label={label} className="dlg dlg-menu ml-auto w-full max-w-md px-2 py-2 sm:w-auto sm:min-w-[22rem]" onKeyDown={onKey}>
      {options.map((o, k) => (
        <button key={o.label} ref={(el) => { refs.current[k] = el; }} type="button" role="menuitem"
          onFocus={() => setI(k)} onMouseEnter={() => refs.current[k]?.focus()} onClick={() => onPick(o)}
          className="dlg-item flex min-h-[44px] w-full items-center gap-2 px-2 text-left font-px text-px-s">
          <span className="w-4 flex-none" aria-hidden>{i === k ? '▶' : ''}</span>
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

function TextEntry({ label, initial, placeholder, optional, max, onSubmit }: {
  label: string; initial: string; placeholder?: string; optional?: boolean; max: number; onSubmit: (v: string) => void;
}) {
  const [v, setV] = useState(initial);
  const ok = optional || v.trim().length > 0;
  return (
    <form className="dlg dlg-menu ml-auto flex w-full max-w-md items-center gap-2 px-3 py-2" onSubmit={(e) => { e.preventDefault(); if (ok) onSubmit(v.trim()); }}>
      <label className="sr-only" htmlFor="intro-input">{label}</label>
      <input id="intro-input" className="dlg-input min-w-0 flex-1 px-2 py-2 font-mono" value={v} maxLength={max} placeholder={placeholder}
        onChange={(e) => setV(e.target.value)} autoFocus autoComplete="off" spellCheck={false} />
      <button type="submit" disabled={!ok} className="dlg-item min-h-[44px] px-3 font-px text-px-s">{v.trim() || !optional ? 'OK' : 'Skip'}</button>
    </form>
  );
}

function DailyPicker({ dailies, initial, onDone }: { dailies: Daily[]; initial: string[]; onDone: (ids: string[]) => void }) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set(initial));
  const toggle = (id: string) => {
    play('tick');
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };
  return (
    <div className="dlg dlg-menu w-full px-2 py-2">
      <ul className="grid max-h-[46vh] gap-x-4 overflow-y-auto sm:grid-cols-2" aria-label="Daily quests">
        {dailies.map((d) => (
          <li key={d.id}>
            <button type="button" role="checkbox" aria-checked={picked.has(d.id)} onClick={() => toggle(d.id)}
              className="dlg-item flex min-h-[44px] w-full items-start gap-2 px-2 py-1 text-left">
              <span className="font-px text-px-s" aria-hidden>{picked.has(d.id) ? '☑' : '☐'}</span>
              <span className="min-w-0">
                <span className="block font-px text-px-s">{d.title}</span>
                <span className="block font-body text-xs opacity-75">{d.flavour}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-between gap-2 px-2">
        <span className="font-mono text-xs opacity-75">{picked.size} chosen</span>
        <button type="button" disabled={picked.size === 0} onClick={() => onDone([...picked])} className="dlg-item min-h-[44px] px-3 font-px text-px-s">
          ▶ Done
        </button>
      </div>
    </div>
  );
}

export default function Intro({ onDone }: { onDone: () => void }) {
  const [intro, setIntro] = useState<IntroState | null>(null);
  const [step, setStep] = useState(0);
  const [other, setOther] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Answers>({
    name: '', hero_class: '', home: '', timezone: detectTz(), sleep_hours: 8, deep_minutes: 105,
    dailies: [], goal: '', goal_months: 3, motto: '', currency: '',
  });
  const status = useRef<Status | null>(null);

  useEffect(() => {
    void api<IntroState>('/api/onboarding').then((s) => {
      setIntro(s);
      const a = s.answers;
      setAnswers((prev) => ({
        ...prev,
        // A re-run starts from the current answers; a fresh install starts blank.
        name: a.name === 'Hero' ? '' : a.name,
        hero_class: a.hero_class === 'Adventurer' ? '' : a.hero_class,
        home: a.home, timezone: s.done ? a.timezone : prev.timezone,
        sleep_hours: a.sleep_hours, deep_minutes: a.deep_minutes,
        dailies: s.dailies.filter((d) => d.active).map((d) => d.id),
        motto: s.done ? a.motto : '', currency: a.currency,
      }));
    });
  }, []);

  const cur = SCRIPT[step];
  const resolve = (t: Text) => (typeof t === 'function' ? t(answers) : t);
  const text = error ?? (cur && cur.kind !== 'submit' ? resolve(cur.text) : 'Writing it all down…');
  const [n, typed, finish] = useTypewriter(text);

  const next = useCallback((patch: Partial<Answers> = {}) => {
    setOther(false);
    setError(null);
    setAnswers((a) => {
      const merged = { ...a, ...patch };
      let i = step + 1;
      while (i < SCRIPT.length) {
        const s = SCRIPT[i];
        if (s.kind === 'choice' && s.when && !s.when(merged)) i += 1;
        else break;
      }
      setStep(i);
      return merged;
    });
  }, [step]);

  // Submit when the script reaches the submit step.
  useEffect(() => {
    if (cur?.kind !== 'submit') return;
    const body = { ...answers, home: answers.home || null, goal: answers.goal || null, goal_months: answers.goal ? answers.goal_months : null, motto: answers.motto || null, currency: answers.currency || null };
    api<{ status: Status }>('/api/onboarding', { method: 'POST', json: body })
      .then((r) => {
        status.current = r.status;
        play('levelup');
        setStep((x) => x + 1);
      })
      .catch((e) => {
        play('error');
        const msg = e instanceof ApiError ? e.message : 'The record could not be written.';
        const tzBad = /time zone/i.test(msg);
        setError(`Hmm. ${msg} ${tzBad ? 'Let me ask that again.' : 'Let us go over it once more.'}`);
        setStep(SCRIPT.findIndex((s) => s.kind === 'choice' && s.key === (tzBad ? 'tz_ok' : 'confirm')));
        if (tzBad) setOther(true);
      });
  }, [cur, answers]);

  // Say/end lines advance on tap, Enter, Space or Z.
  const advance = useCallback(() => {
    if (!cur) return;
    if (!typed) return finish();
    if (error) return setError(null);
    if (cur.kind === 'say') {
      play('tick');
      next();
    } else if (cur.kind === 'end') {
      if (step + 1 < SCRIPT.length) setStep(step + 1);
      else {
        if (status.current) replaceStatus(status.current);
        onDone();
      }
    }
  }, [cur, typed, finish, error, next, step, onDone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.closest('[role="menu"]') || t.closest('.dlg-menu')) return;
      if (e.key === 'Enter' || e.key === ' ' || e.key.toLowerCase() === 'z') {
        e.preventDefault();
        advance();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance]);

  const showHero = useMemo(() => SCRIPT.slice(0, step + 1).some((s) => s.kind === 'say' && s.showHero) || step >= SCRIPT.length - 3, [step]);

  if (!intro || !cur) return <main className="intro grid min-h-screen place-items-center" />;

  const awaitingAnswer = typed && !error && (cur.kind === 'input' || cur.kind === 'choice' || cur.kind === 'multi');
  const pick = (o: Option) => {
    play('tick');
    if (cur.kind !== 'choice') return;
    if (o.other) return setOther(true);
    if (cur.key === 'confirm') {
      if (o.value === 'again') {
        setStep(5);
        return;
      }
      return next();
    }
    if (cur.key === 'tz_ok') return next();
    next({ [cur.key]: o.value } as Partial<Answers>);
  };
  const otherKey = cur.kind === 'choice' ? (cur.key === 'tz_ok' ? 'timezone' : cur.key) : null;

  return (
    <main className="intro relative flex min-h-screen flex-col" onClick={(e) => {
      if ((e.target as HTMLElement).closest('button,input,form,[role="menu"]')) return;
      advance();
    }}>
      <div className="intro-scene relative flex flex-1 items-end justify-center gap-6 px-4 pb-4 sm:gap-16" style={{ paddingTop: 'calc(var(--safe-top) + 24px)' }}>
        <p className="absolute left-4 top-0 font-px text-px-s text-text-2" style={{ top: 'calc(var(--safe-top) + 12px)' }}>[ THE SYSTEM ]</p>
        <div className="intro-guide flex flex-col items-center" aria-label="Ledger, the archivist" role="img">
          <Guide />
          <span className="mt-1 font-px text-px-s text-text-2">LEDGER</span>
        </div>
        {showHero && (
          <div className="anim-fade flex flex-col items-center">
            <Sprite />
            <span className="mt-1 font-px text-px-s text-phosphor">{(answers.name || 'HERO').toUpperCase()}</span>
          </div>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-3" style={{ paddingBottom: 'calc(var(--safe-bottom) + 12px)' }}>
        {awaitingAnswer && cur.kind === 'choice' && !other && (
          <Menu options={typeof cur.options === 'function' ? cur.options(answers) : cur.options} onPick={pick} label={text} />
        )}
        {awaitingAnswer && cur.kind === 'choice' && other && otherKey && (
          <TextEntry key={`${step}-other`} label={INPUT_LABEL[otherKey] ?? 'Answer'} max={otherKey === 'currency' ? 8 : 60}
            initial={otherKey === 'timezone' ? answers.timezone : ''} placeholder={otherKey === 'timezone' ? 'e.g. Europe/Berlin' : undefined}
            onSubmit={(v) => next({ [otherKey]: v } as Partial<Answers>)} />
        )}
        {awaitingAnswer && cur.kind === 'input' && (
          <TextEntry key={step} label={INPUT_LABEL[cur.key]} initial={String(answers[cur.key] ?? '')} placeholder={cur.placeholder}
            optional={cur.optional} max={cur.max} onSubmit={(v) => next({ [cur.key]: v } as Partial<Answers>)} />
        )}
        {awaitingAnswer && cur.kind === 'multi' && (
          <DailyPicker dailies={intro.dailies} initial={answers.dailies} onDone={(ids) => next({ dailies: ids })} />
        )}
        <DialogBox text={text} n={n} done={typed} arrow={cur.kind === 'say' || cur.kind === 'end' || !!error} />
      </div>
    </main>
  );
}
