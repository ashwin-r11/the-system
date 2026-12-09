/** Original pixel vignette of the Starting Village for the map preview (Phase 1).
 * The full World Map with all six regions arrives in Phase 2. */

export const W = 80;
export const H = 56;

const P: Record<string, string> = {
  a: '#0b1c14', b: '#10241a', m: '#1b3a28', M: '#2b5a3c', n: '#4f9a66', w: '#c8d8c0',
  t: '#163a25', T: '#2f6b45', p: '#6d6a4a', P: '#a39a6a', r: '#6b4426', R: '#a8743f', y: '#ecd17d', f: '#0d2016',
};

function hash(x: number, y: number): number {
  return ((x * 73856093) ^ (y * 19349663)) >>> 0;
}

export function paintVillage(canvas: HTMLCanvasElement, n: number): void {
  canvas.width = W * n;
  canvas.height = H * n;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const px = (x: number, y: number, c: string) => {
    ctx.fillStyle = P[c];
    ctx.fillRect(x * n, y * n, n, n);
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px(x, y, y < 20 ? 'a' : 'b');
  // Stars (static).
  for (let i = 0; i < 18; i++) {
    const h = hash(i, 7);
    px(h % W, (h >> 8) % 14, h % 3 ? 'M' : 'n');
  }
  // Mountains.
  for (let x = 0; x < W; x++) {
    const ridge = 18 + Math.round(6 * Math.sin(x / 7) + 4 * Math.sin(x / 3.3));
    for (let y = ridge; y < 32; y++) px(x, y, y === ridge ? 'n' : x % 9 < 4 ? 'M' : 'm');
    if (ridge < 17) px(x, ridge, 'w');
  }
  // Fields.
  for (let y = 30; y < H; y++) for (let x = 0; x < W; x++) px(x, y, (hash(x, y) % 11 === 0) ? 'M' : 'm');
  // Path winding to the bottom.
  for (let y = 30; y < H; y++) {
    const cx = Math.round(46 + 10 * Math.sin((y - 30) / 6));
    for (let x = cx - 1 - Math.floor((y - 30) / 10); x <= cx + 1 + Math.floor((y - 30) / 10); x++) px(x, y, (x + y) % 5 ? 'p' : 'P');
  }
  // Trees.
  for (const [tx, ty] of [[8, 38], [14, 44], [20, 36], [66, 40], [72, 46], [60, 50], [10, 50], [28, 48]]) {
    for (let dy = 0; dy < 6; dy++) for (let dx = -dy / 2; dx <= dy / 2; dx++) px(Math.round(tx + dx), ty - 6 + dy, dy < 2 ? 'T' : 't');
    px(tx, ty, 'r');
  }
  // Village hut with a lit window.
  for (let y = 33; y < 39; y++) for (let x = 36; x < 44; x++) px(x, y, 'r');
  for (let i = 0; i < 5; i++) for (let x = 35 + i; x < 45 - i; x++) px(x, 33 - i, i === 4 ? 'R' : 'R');
  px(38, 35, 'y'); px(39, 35, 'y'); px(41, 37, 'f'); px(41, 36, 'f');
  // Position marker on the path.
  for (const [dx, dy] of [[0, -2], [-1, -1], [0, -1], [1, -1], [0, 0]]) px(47 + dx, 44 + dy, 'y');
}
