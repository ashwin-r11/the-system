import { describe, expect, it } from 'vitest';
import { crispSize, devicePxPerUnit, iosMajor } from './fx';

describe('pixel snapping (STYLE_GUIDE §4.2)', () => {
  const cases: Array<[number, number, number]> = [
    // k, dpr, expected CSS px
    [1.5, 1, 22], [1.5, 1.25, 17.6], [1.5, 1.5, 22 / 1.5], [1.5, 2, 16.5], [1.5, 3, 55 / 3],
    [2, 1, 22], [2, 1.25, 26.4], [2, 2, 22], [3, 1.25, 35.2], [4, 1.25, 44], [8, 1.25, 88],
  ];
  it.each(cases)('k=%s dpr=%s → %s px', (k, dpr, px) => {
    expect(crispSize(k, dpr)).toBeCloseTo(px, 5);
  });
  it('every size maps each design pixel to whole device pixels', () => {
    for (const dpr of [1, 1.25, 1.5, 2, 3]) {
      for (const k of [1.5, 2, 3, 4, 8]) {
        const devicePerUnit = (crispSize(k, dpr) / 11) * dpr;
        expect(Math.abs(devicePerUnit - Math.round(devicePerUnit))).toBeLessThan(1e-9);
        expect(devicePxPerUnit(k, dpr)).toBeGreaterThanOrEqual(1);
      }
    }
  });
});

describe('iOS version from the user agent', () => {
  it('reads the 6s on iOS 15', () => {
    expect(iosMajor('Mozilla/5.0 (iPhone; CPU iPhone OS 15_8_3 like Mac OS X) AppleWebKit/605.1.15')).toBe(15);
  });
  it('is null on Windows', () => {
    expect(iosMajor('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140')).toBeNull();
  });
});
