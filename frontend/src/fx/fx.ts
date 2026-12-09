/** Effects tier, Comfort mode and pixel-size snapping (STYLE_GUIDE §4.2, §9; device-compat). */

export type Tier = 'full' | 'lite' | 'minimal';
export type EffectsSetting = 'auto' | Tier;

const PX_GRID = 11; // Departure Mono is drawn on an 11 px grid
export const PX_TOKENS: Record<string, number> = { s: 1.5, m: 2, l: 3, xl: 4, xxl: 8 };
const SPRITE_K = { phone: 1.5, wide: 3 };

/** Device pixels per design pixel for a target scale k at this DPR. */
export function devicePxPerUnit(k: number, dpr: number): number {
  return Math.max(1, Math.round(k * dpr));
}

/** Crisp CSS size for a pixel-font token at this DPR. */
export function crispSize(k: number, dpr: number, grid = PX_GRID): number {
  return (grid * devicePxPerUnit(k, dpr)) / dpr;
}

export function iosMajor(ua: string): number | null {
  const m = /(?:iPhone|iPad|iPod).*? OS (\d+)_/.exec(ua);
  return m ? Number(m[1]) : null;
}

export function autoTier(): Tier {
  const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return 'minimal';
  const ios = iosMajor(navigator.userAgent);
  if (ios !== null && ios <= 15 && (window.devicePixelRatio || 1) <= 2 && Math.min(screen.width, screen.height) <= 375) return 'lite';
  return 'full';
}

export function resolveTier(setting: EffectsSetting | undefined): Tier {
  return !setting || setting === 'auto' ? autoTier() : setting;
}

const CACHE_KEY = 'system.fx';

export function applyFx(tier: Tier, comfort: boolean): void {
  const cl = document.documentElement.classList;
  cl.remove('fx-full', 'fx-lite', 'fx-minimal');
  cl.add(`fx-${tier}`);
  cl.toggle('comfort', comfort);
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ tier, comfort }));
  } catch {
    /* private mode: the cache is optional */
  }
}

export function applyCachedFx(): void {
  let tier: Tier = autoTier();
  let comfort = false;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) ({ tier, comfort } = JSON.parse(raw));
  } catch {
    /* ignore */
  }
  applyFx(tier, comfort);
}

/** Write --px-* and --sprite-scale for the current DPR. Re-run on resize (browser zoom changes DPR). */
export function snapPixelSizes(): void {
  const dpr = window.devicePixelRatio || 1;
  const root = document.documentElement.style;
  for (const [name, k] of Object.entries(PX_TOKENS)) root.setProperty(`--px-${name}`, `${crispSize(k, dpr)}px`);
  const wide = window.innerWidth >= 640;
  const n = devicePxPerUnit(wide ? SPRITE_K.wide : SPRITE_K.phone, dpr);
  root.setProperty('--sprite-scale', `${n / dpr}px`);
  root.setProperty('--dpr', String(dpr));
}

export function installPixelSnapping(): void {
  snapPixelSizes();
  let raf = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(snapPixelSizes);
  });
}
