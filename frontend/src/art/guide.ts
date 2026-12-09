/** Ledger, the owl archivist who runs the intro: an original 32×32 pixel sprite drawn from primitives.
 * Two frames: eyes open, and a blink. */

export const GUIDE_SIZE = 32;
type Grid = (string | null)[][];

const P: Record<string, string> = {
  o: '#14201a', // outline
  b: '#5b4a3a', // feathers dark
  B: '#8a6f52', // feathers
  f: '#d8c9a8', // face disc
  F: '#efe4c8', // face light
  w: '#ffffff', // eye white
  e: '#1a2016', // pupil
  g: '#e0b84f', // beak / feet
  t: '#3f6b4c', // book cover
  T: '#d5d6bf', // book pages
  p: '#6b4426', // perch
};

function grid(): Grid {
  return Array.from({ length: GUIDE_SIZE }, () => Array<string | null>(GUIDE_SIZE).fill(null));
}

function ellipse(g: Grid, cx: number, cy: number, rx: number, ry: number, c: string): void {
  for (let y = 0; y < GUIDE_SIZE; y++)
    for (let x = 0; x < GUIDE_SIZE; x++)
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) g[y][x] = c;
}

function rect(g: Grid, x0: number, y0: number, x1: number, y1: number, c: string): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = c;
}

export function drawGuide(frame: 0 | 1): Grid {
  const g = grid();
  rect(g, 4, 27, 27, 28, 'p'); // perch
  ellipse(g, 15.5, 18, 9, 9.5, 'b'); // body
  ellipse(g, 15.5, 19.5, 6.5, 7, 'B');
  ellipse(g, 15.5, 11, 9.5, 7.5, 'b'); // head
  rect(g, 7, 3, 8, 6, 'b'); // ear tufts
  rect(g, 23, 3, 24, 6, 'b');
  ellipse(g, 11.5, 11, 4, 4, 'f'); // face discs
  ellipse(g, 19.5, 11, 4, 4, 'f');
  ellipse(g, 11.5, 10.5, 2.6, 2.6, 'F');
  ellipse(g, 19.5, 10.5, 2.6, 2.6, 'F');
  if (frame === 0) {
    rect(g, 10, 10, 13, 12, 'w');
    rect(g, 18, 10, 21, 12, 'w');
    rect(g, 11, 10, 12, 12, 'e');
    rect(g, 19, 10, 20, 12, 'e');
  } else {
    rect(g, 10, 11, 13, 11, 'e');
    rect(g, 18, 11, 21, 11, 'e');
  }
  rect(g, 15, 13, 16, 15, 'g'); // beak
  // An open ledger held under one wing.
  rect(g, 18, 20, 26, 24, 't');
  rect(g, 19, 20, 25, 23, 'T');
  rect(g, 22, 20, 22, 23, 't');
  rect(g, 11, 26, 12, 26, 'g'); // feet
  rect(g, 18, 26, 19, 26, 'g');
  // Outline.
  const add: Array<[number, number]> = [];
  for (let y = 0; y < GUIDE_SIZE; y++)
    for (let x = 0; x < GUIDE_SIZE; x++) {
      if (g[y][x]) continue;
      if ([g[y - 1]?.[x], g[y + 1]?.[x], g[y]?.[x - 1], g[y]?.[x + 1]].some((v) => v && v !== 'p')) add.push([x, y]);
    }
  for (const [x, y] of add) g[y][x] = 'o';
  return g;
}

/** Both frames side by side, `n` device pixels per sprite pixel. */
export function paintGuide(canvas: HTMLCanvasElement, n: number): void {
  canvas.width = GUIDE_SIZE * 2 * n;
  canvas.height = GUIDE_SIZE * n;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ([0, 1] as const).forEach((f) => {
    const g = drawGuide(f);
    for (let y = 0; y < GUIDE_SIZE; y++)
      for (let x = 0; x < GUIDE_SIZE; x++) {
        const c = g[y][x];
        if (!c) continue;
        ctx.fillStyle = P[c];
        ctx.fillRect((f * GUIDE_SIZE + x) * n, y * n, n, n);
      }
  });
}
