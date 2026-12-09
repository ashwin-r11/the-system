/** Original chiptune voices synthesised with the Web Audio API: no audio files (STYLE_GUIDE §8).
 * The context is created on the first user gesture (iOS). Every moment is complete without sound. */

type Voice = 'tick' | 'xp' | 'allclear' | 'levelup' | 'awakening' | 'title' | 'error';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;

export function setSoundEnabled(on: boolean): void {
  enabled = on;
}

export function soundEnabled(): boolean {
  return enabled;
}

function ensure(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.value = 0.25;
  master.connect(ctx.destination);
  return ctx;
}

/** Call once at startup: unlocks audio on the first tap or key press. */
export function installAudioUnlock(): void {
  const unlock = () => {
    const c = ensure();
    if (c && c.state === 'suspended') void c.resume();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

function note(freq: number, start: number, dur: number, type: OscillatorType = 'square', vol = 0.5): void {
  if (!ctx || !master) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

const N = (semi: number) => 440 * Math.pow(2, (semi - 9) / 12); // semitones from C4

export function play(voice: Voice): void {
  if (!enabled) return;
  const c = ensure();
  if (!c || c.state !== 'running') return;
  const t = c.currentTime + 0.01;
  switch (voice) {
    case 'tick':
      note(N(24), t, 0.04, 'square', 0.3);
      break;
    case 'xp':
      note(N(19), t, 0.06, 'square', 0.25);
      note(N(24), t + 0.06, 0.09, 'square', 0.25);
      break;
    case 'allclear':
      [12, 16, 19, 24].forEach((s, i) => note(N(s), t + i * 0.07, 0.12, 'triangle', 0.4));
      break;
    case 'levelup':
      [12, 16, 19, 24].forEach((s, i) => note(N(s), t + i * 0.11, 0.18, 'square', 0.3));
      note(N(28), t + 0.48, 0.32, 'triangle', 0.4);
      break;
    case 'awakening':
      note(N(0), t, 2.0, 'triangle', 0.35);
      [7, 12, 14, 19, 24, 31].forEach((s, i) => note(N(s), t + 0.25 + i * 0.22, 0.3, 'square', 0.22));
      break;
    case 'title':
      [19, 24, 28].forEach((s, i) => note(N(s), t + i * 0.09, 0.14, 'triangle', 0.35));
      break;
    case 'error':
      note(N(4), t, 0.12, 'square', 0.2);
      break;
  }
}
