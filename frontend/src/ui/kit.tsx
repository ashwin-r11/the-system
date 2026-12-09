/** The shared UI kit (system-ui skill): panels, bars, tiles, badges, the sprite and pixel canvases. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { paintStrip, SIZE } from '../art/artificer';
import type { StatCode } from '../api/types';
import { devicePxPerUnit } from '../fx/fx';
import { Icon, STAT_ICON } from './Icon';

export const STAT_COLOR: Record<StatCode, string> = {
  STR: 'var(--stat-str)', AGI: 'var(--stat-agi)', VIT: 'var(--stat-vit)', INT: 'var(--stat-int)', FOC: 'var(--stat-foc)', CHA: 'var(--stat-cha)',
};
export const RANK_COLOR: Record<string, string> = {
  E: 'var(--rank-e)', D: 'var(--rank-d)', C: 'var(--rank-c)', B: 'var(--rank-b)', A: 'var(--rank-a)', S: 'var(--rank-s)',
};

export function SystemWindow({ title, children, className = '', right, id }: { title?: string; children: ReactNode; className?: string; right?: ReactNode; id?: string }) {
  return (
    <section className={`sys-window flex flex-col p-3 lg:p-4 ${className}`} aria-labelledby={title && id ? `${id}-h` : undefined}>
      {title && (
        <header className="mb-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id={id ? `${id}-h` : undefined} className="sys-header">[ {title} ]</h2>
            {right}
          </div>
          <div className="sys-rule mt-2" />
        </header>
      )}
      {children}
    </section>
  );
}

export function Bar({ value, max, color, label, stale = false }: { value: number | null; max: number; color: string; label: string; stale?: boolean }) {
  const ratio = value === null || max <= 0 ? 0 : Math.max(0, Math.min(1, value / max));
  return (
    <div className="bar-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value ?? undefined}>
      <div className="bar-fill" style={{ background: color, transform: `scaleX(${ratio})`, opacity: stale ? 0.45 : 1 }} />
    </div>
  );
}

export function useDpr(): number {
  const [dpr, setDpr] = useState(() => window.devicePixelRatio || 1);
  const [wide, setWide] = useState(() => window.innerWidth >= 640);
  useEffect(() => {
    const on = () => {
      setDpr(window.devicePixelRatio || 1);
      setWide(window.innerWidth >= 640);
    };
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return wide ? dpr * 2 : dpr; // encodes width class into the dependency for canvases
}

/** The Artificer, painted at whole device pixels per sprite pixel; 2-frame idle in Full tier only. */
export function Sprite({ k }: { k?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = useDpr();
  const dpr = window.devicePixelRatio || 1;
  const scaleK = k ?? (window.innerWidth >= 640 ? 3 : 1.5);
  const n = devicePxPerUnit(scaleK, dpr);
  const css = (SIZE * n) / dpr;
  useEffect(() => {
    if (ref.current) paintStrip(ref.current, n);
  }, [n, key]);
  return (
    <div className="sprite-stage relative overflow-hidden" style={{ width: css, height: css }} aria-label="The Artificer" role="img">
      <canvas ref={ref} className="sprite-strip block" style={{ width: css * 2, height: css, imageRendering: 'pixelated' }} />
    </div>
  );
}

export function PixelCanvas({ paint, w, h, k, fill = false }: { paint: (c: HTMLCanvasElement, n: number) => void; w: number; h: number; k: number; fill?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = useDpr();
  const dpr = window.devicePixelRatio || 1;
  const n = devicePxPerUnit(k, dpr);
  useEffect(() => {
    if (ref.current) paint(ref.current, n);
  }, [n, key, paint]);
  const style = fill ? { width: '100%', height: 'auto', imageRendering: 'pixelated' as const } : { width: (w * n) / dpr, height: (h * n) / dpr, imageRendering: 'pixelated' as const };
  return <canvas ref={ref} className="block max-w-full" style={style} aria-hidden />;
}

export function RankBadge({ rank, size = 'l' }: { rank: string | null; size?: 'l' | 'm' }) {
  const color = rank ? RANK_COLOR[rank] : 'var(--text-muted)';
  return (
    <div
      className={`relative grid flex-none place-items-center px-2 py-1 text-center ${rank ? 'glow glow-keep' : ''}`}
      style={{ border: `2px ${rank ? 'solid' : 'dashed'} ${color}`, color, minWidth: size === 'l' ? 72 : 56 }}
      aria-label={rank ? `Rank ${rank}` : 'Unranked'}
    >
      <span className={`leading-none ${size === 'l' ? 'font-px text-px-s' : 'font-mono text-xs'}`}>{rank ? 'Rank' : 'Unranked'}</span>
      <span className={`font-px num leading-none ${size === 'l' ? 'text-px-l' : 'text-px-m sm:text-px-l'}`}>{rank ?? '—'}</span>
      {rank && (
        <>
          <span className="absolute left-0.5 top-0.5 h-1 w-1" style={{ background: color }} />
          <span className="absolute right-0.5 top-0.5 h-1 w-1" style={{ background: color }} />
          <span className="absolute bottom-0.5 left-0.5 h-1 w-1" style={{ background: color }} />
          <span className="absolute bottom-0.5 right-0.5 h-1 w-1" style={{ background: color }} />
        </>
      )}
    </div>
  );
}

export function StatTile({ code, level, xp, xpToNext }: { code: StatCode; level: number; xp: number; xpToNext: number }) {
  const color = STAT_COLOR[code];
  return (
    <div className="tile flex flex-col items-center justify-center gap-1 px-2 py-2" title={`${code}: ${xp}/${xpToNext} XP to Lv ${level + 1}`}>
      <div className="flex items-center gap-1.5">
        <Icon name={STAT_ICON[code]} size={20} className="" />
        <span className="font-px text-px-s text-text-2" style={{ color }}>{code}</span>
      </div>
      <span className="font-px num text-px-l leading-none" style={{ color }}>{level}</span>
      <div className="w-full max-w-[96px]">
        <Bar value={xp} max={xpToNext} color={color} label={`${code} progress`} />
      </div>
    </div>
  );
}

export function TodoChip({ label, onClick }: { label: string; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="todo-chip px-2 py-1 font-mono text-sm">
      [ TODO: {label} — tap to set ]
    </button>
  );
}

export function Gem({ color, size = 14 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden className="flex-none">
      <path d="M3 0h2v1h1v1h1v1h1v2h-1v1h-1v1h-1v1h-2v-1h-1v-1h-1v-1h-1v-2h1v-1h1v-1h1z" fill={color} />
      <path d="M3 1h2v1h-2zM2 2h1v1h-1z" fill="rgba(255,255,255,.45)" />
    </svg>
  );
}
