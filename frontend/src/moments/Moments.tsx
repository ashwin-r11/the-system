/** MomentQueue: plays reward moments one at a time (Awakening, level-up, title unlock).
 * One tap or Esc skips; logging is never blocked for more than one tap. Choreography: STYLE_GUIDE §7. */
import { useEffect, useRef, useState } from 'react';
import type { ProgressEvent } from '../api/types';
import { play } from '../sound/synth';
import { shiftMoment, useStore } from '../state/store';
import { RankBadge } from '../ui/kit';

function useRoll(target: number, from: number, ms: number): number {
  const [v, setV] = useState(from);
  useEffect(() => {
    if (document.documentElement.classList.contains('fx-minimal')) {
      setV(target);
      return;
    }
    const steps = Math.max(1, Math.min(12, Math.abs(target - from) * 4));
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setV(Math.round(from + ((target - from) * i) / steps));
      if (i >= steps) window.clearInterval(id);
    }, ms / steps);
    return () => window.clearInterval(id);
  }, [target, from, ms]);
  return v;
}

function TypeLine({ text, delay = 0 }: { text: string; delay?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (document.documentElement.classList.contains('fx-minimal')) {
      setN(text.length);
      return;
    }
    let id = 0;
    const t = window.setTimeout(() => {
      id = window.setInterval(() => setN((x) => (x >= text.length ? (window.clearInterval(id), x) : x + 2)), 18);
    }, delay);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(id);
    };
  }, [text, delay]);
  return (
    <p className="font-mono text-sm leading-relaxed text-text" aria-hidden>
      {text.slice(0, n)}
      <span className="opacity-0">{text.slice(n)}</span>
    </p>
  );
}

function Awakening({ e }: { e: ProgressEvent }) {
  void e;
  const line = '[ SYSTEM ] Awakening complete. Lv 0 → Lv 1. Rank E granted. Title unlocked: Village Apprentice. The journey begins.';
  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <div className="anim-scan pointer-events-none fixed inset-x-0 top-0 h-1 bg-phosphor opacity-60" />
      <TypeLine text={line} delay={250} />
      <h2 className="font-px glow text-px-xl leading-none text-phosphor sm:text-px-xxl anim-power" style={{ animationDelay: '900ms' }}>
        AWAKENING
      </h2>
      <div className="anim-stamp" style={{ animationDelay: '1500ms' }}>
        <RankBadge rank="E" />
      </div>
      <p className="font-px text-px-m text-gold anim-fade" style={{ animationDelay: '2000ms' }}>Title · Village Apprentice</p>
      <p className="sr-only">{line}</p>
    </div>
  );
}

function LevelUp({ e }: { e: ProgressEvent }) {
  const to = e.to ?? 0;
  const lv = useRoll(to, e.from ?? to - 1, 600);
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <h2 className="font-px glow text-px-xl leading-none text-phosphor sm:text-px-xxl">LEVEL UP</h2>
      <p className="font-px num text-px-xl text-text">
        Lv {e.from} → <span className="glow text-phosphor">Lv {lv}</span>
      </p>
      <p className="font-mono text-sm text-text-2 anim-fade" style={{ animationDelay: '700ms' }}>
        [ SYSTEM ] +5 Crystals · 1 chest stored (loot opens in Phase 2)
      </p>
    </div>
  );
}

function TitleUnlock({ e }: { e: ProgressEvent }) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <p className="font-px text-px-m text-text-2">[ TITLE UNLOCKED ]</p>
      <div className="dither-card anim-stamp px-8 py-5" style={{ borderColor: 'var(--rarity-legendary)' }}>
        <p className="font-px text-px-m" style={{ color: 'var(--ink-legendary)' }}>◆ TITLE ◆</p>
        <p className="font-px text-px-l mt-2">{e.title}</p>
      </div>
    </div>
  );
}

const VOICE: Record<string, 'awakening' | 'levelup' | 'title'> = { awakening: 'awakening', level_up: 'levelup', title_unlock: 'title' };

export function MomentLayer() {
  const moment = useStore((s) => s.moments[0]);
  const boxRef = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    if (!moment) return;
    opener.current = document.activeElement;
    play(VOICE[moment.type] ?? 'title');
    boxRef.current?.focus();
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        shiftMoment();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (opener.current instanceof HTMLElement) opener.current.focus();
    };
  }, [moment]);

  if (!moment) return null;
  const label = moment.type === 'awakening' ? 'Awakening' : moment.type === 'level_up' ? `Level up to ${moment.to}` : `Title unlocked: ${moment.title}`;
  return (
    <div
      ref={boxRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={shiftMoment}
      className="fixed inset-0 z-50 grid cursor-pointer place-items-center px-4 anim-fade outline-none"
      style={{ background: 'rgba(5, 12, 8, 0.88)', paddingTop: 'var(--safe-top)', paddingBottom: 'var(--safe-bottom)' }}
    >
      <div key={`${moment.type}-${moment.to ?? moment.title_id}`} className="sys-window anim-power w-full max-w-xl px-5 py-8">
        {moment.type === 'awakening' && <Awakening e={moment} />}
        {moment.type === 'level_up' && <LevelUp e={moment} />}
        {moment.type === 'title_unlock' && <TitleUnlock e={moment} />}
        <p className="mt-6 text-center font-mono text-xs text-text-2">tap or press Esc to continue</p>
      </div>
    </div>
  );
}
