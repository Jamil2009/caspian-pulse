import { describe, expect, it } from 'vitest';
import { extent, linePath, linear, ticks } from './chart';

describe('chart helpers', () => {
  it('maps a domain onto a range, including inverted ones (SVG y grows down)', () => {
    const y = linear([-29, -26], [200, 0]);
    expect(y(-29)).toBe(200);
    expect(y(-26)).toBe(0);
    expect(y(-27.5)).toBe(100);
  });

  it('builds an SVG path', () => {
    expect(
      linePath([
        [0, 0],
        [10, 5.25],
      ]),
    ).toBe('M0.0 0.0L10.0 5.3');
  });

  it('picks round ticks', () => {
    expect(ticks(1993, 2026, 4)).toEqual([2000, 2010, 2020]);
    expect(ticks(-28.7, -25.9, 3)).toEqual([-28, -27, -26]);
  });

  it('pads the extent', () => {
    expect(extent([1, 3], 0.5)).toEqual([0, 4]);
  });
});
