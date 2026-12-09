/** The Artificer: an original 64×64 pixel sprite (hooded builder, satchel, lantern), drawn from primitives
 * so it stays editable as code. Two idle frames: a breath (torso and head down 1 px) and a lantern flicker.
 * Palette from STYLE_GUIDE §3. Phase 2 adds gear per rank. */

export const SIZE = 64;
type Grid = (string | null)[][];

export const PALETTE: Record<string, string> = {
  o: '#06120c', // outline
  d: '#163a25', // cloak shadow
  c: '#245a37', // cloak
  C: '#3d8452', // cloak light
  h: '#80da96', // rim highlight
  k: '#7a5c45', // skin shadow
  K: '#b58a68', // skin
  e: '#0b1c14', // eyes
  l: '#6b4426', // leather
  L: '#a8743f', // leather light / copper
  g: '#1d5130', // grass dark
  G: '#4f9a66', // grass light
  y: '#d8b85e', // lantern glass
  Y: '#fff1b0', // lantern flame
  s: '#2b4e37', // stone / cast shadow
};

function blank(): Grid {
  return Array.from({ length: SIZE }, () => Array<string | null>(SIZE).fill(null));
}

function put(g: Grid, x: number, y: number, c: string): void {
  if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) g[y][x] = c;
}

function rect(g: Grid, x0: number, y0: number, x1: number, y1: number, c: string): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(g, x, y, c);
}

function ellipse(g: Grid, cx: number, cy: number, rx: number, ry: number, c: string): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) put(g, x, y, c);
}

/** Scanline polygon fill. */
function poly(g: Grid, pts: Array<[number, number]>, c: string): void {
  const ys = pts.map((p) => p[1]);
  for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]); x <= Math.round(xs[i + 1]); x++) put(g, x, y, c);
  }
}

function line(g: Grid, x0: number, y0: number, x1: number, y1: number, c: string): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) put(g, Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c);
}

/** Shade every pixel of colour `from` with `to` where `test(x, y)` holds. */
function shade(g: Grid, from: string, to: string, test: (x: number, y: number) => boolean): void {
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (g[y][x] === from && test(x, y)) g[y][x] = to;
}

function outline(g: Grid, skip: Set<string>): void {
  const add: Array<[number, number]> = [];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      if (g[y][x]) continue;
      const n = [g[y - 1]?.[x], g[y + 1]?.[x], g[y]?.[x - 1], g[y]?.[x + 1]];
      if (n.some((v) => v && !skip.has(v))) add.push([x, y]);
    }
  for (const [x, y] of add) g[y][x] = 'o';
}

export function drawArtificer(frame: 0 | 1): Grid {
  const g = blank();
  const b = frame; // breath: the upper body sits 1 px lower on frame 1

  // Ground: grass patch with tufts and a soft cast shadow.
  ellipse(g, 32, 59, 25, 3.6, 'g');
  ellipse(g, 30, 58, 11, 1.6, 's');
  for (const [x, h] of [[9, 2], [13, 3], [18, 2], [43, 3], [48, 2], [52, 3], [56, 2], [22, 1], [39, 1]] as const)
    line(g, x, 58, x + (x % 2 ? 1 : -1), 58 - h, 'G');

  // Legs and boots.
  rect(g, 25, 47, 28, 55, 'd');
  rect(g, 32, 47, 35, 55, 'd');
  rect(g, 24, 54, 29, 57, 'l');
  rect(g, 31, 54, 36, 57, 'l');
  rect(g, 24, 54, 29, 54, 'L');
  rect(g, 31, 54, 36, 54, 'L');

  // Satchel on the back (left), with a light flap.
  rect(g, 13, 30 + b, 21, 43 + b, 'l');
  rect(g, 13, 30 + b, 21, 33 + b, 'L');
  put(g, 17, 35 + b, 'L');

  // Cloak body (trapezoid), shaded left, highlighted right.
  poly(g, [[22, 28 + b], [40, 28 + b], [45, 50], [18, 50]], 'c');
  shade(g, 'c', 'd', (x) => x < 25);
  shade(g, 'c', 'C', (x, y) => x > 38 && y < 46);
  line(g, 44, 49, 40, 30 + b, 'h');
  // Hem stitch
  for (let x = 20; x <= 43; x += 3) put(g, x, 49, 'C');

  // Strap across the chest.
  line(g, 22, 30 + b, 38, 46, 'l');
  line(g, 23, 30 + b, 39, 46, 'L');

  // Right arm reaching forward to hold the lantern.
  poly(g, [[38, 29 + b], [43, 30 + b], [48, 38 + b], [45, 40 + b], [39, 34 + b]], 'c');
  shade(g, 'c', 'C', (x, y) => x > 41 && y < 37 + b);
  rect(g, 45, 38 + b, 48, 40 + b, 'K');
  put(g, 45, 40 + b, 'k');

  // Hood: pointed back, rounded front.
  poly(g, [[21, 11 + b], [32, 7 + b], [39, 10 + b], [43, 18 + b], [42, 28 + b], [22, 29 + b], [17, 22 + b]], 'c');
  shade(g, 'c', 'd', (x, y) => x < 25 || y > 26 + b);
  shade(g, 'c', 'C', (x, y) => x > 34 && y < 15 + b);
  line(g, 33, 8 + b, 40, 12 + b, 'h');
  // Face opening in shadow, lit from the lantern (right).
  ellipse(g, 35, 20 + b, 5.5, 6, 'k');
  ellipse(g, 36.5, 21 + b, 3.6, 4.4, 'K');
  rect(g, 34, 20 + b, 34, 21 + b, 'e');
  rect(g, 38, 20 + b, 38, 21 + b, 'e');
  put(g, 37, 24 + b, 'k');

  // Lantern: handle, copper frame, glass and flame (flicker on frame 1).
  line(g, 47, 41 + b, 47, 43 + b, 'L');
  rect(g, 44, 43 + b, 50, 52 + b, 'l');
  rect(g, 45, 44 + b, 49, 51 + b, 'y');
  rect(g, 46, 46 + b, 48, 49 + b, frame ? 'y' : 'Y');
  put(g, 47, frame ? 46 + b : 47 + b, 'Y');
  rect(g, 44, 43 + b, 50, 43 + b, 'L');
  rect(g, 44, 52 + b, 50, 52 + b, 'L');

  outline(g, new Set(['g', 'G', 's']));
  return g;
}

/** Draw both frames side by side into a canvas at `n` device pixels per sprite pixel. */
export function paintStrip(canvas: HTMLCanvasElement, n: number): void {
  canvas.width = SIZE * 2 * n;
  canvas.height = SIZE * n;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ([0, 1] as const).forEach((f) => {
    const grid = drawArtificer(f);
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const c = grid[y][x];
        if (!c) continue;
        ctx.fillStyle = PALETTE[c];
        ctx.fillRect((f * SIZE + x) * n, y * n, n, n);
      }
  });
}
