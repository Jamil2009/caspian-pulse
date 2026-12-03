import { describe, expect, it } from 'vitest';
import { azOrdinal } from './az';
import { DICTS } from './context';

type Tree = { [k: string]: unknown };

function leaves(o: Tree, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' ? leaves(v as Tree, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe('translations', () => {
  const keys = leaves(DICTS.en).sort();

  it.each(Object.keys(DICTS))('%s has every key, none empty', (locale) => {
    const d = DICTS[locale as keyof typeof DICTS] as unknown as Tree;
    expect(leaves(d).sort()).toEqual(keys);
    for (const k of keys) {
      const v = k.split('.').reduce<unknown>((o, part) => (o as Tree)[part], d);
      const text = typeof v === 'function' ? (v as (...a: number[]) => string)(1995, 3) : v;
      expect(typeof text === 'string' && text.trim().length > 0, `${locale}.${k}`).toBe(true);
    }
  });

  it('writes Azerbaijani year ordinals with vowel harmony', () => {
    expect(azOrdinal(1995)).toBe('ci'); // beş
    expect(azOrdinal(2030)).toBe('cu'); // otuz
    expect(azOrdinal(2010)).toBe('cu'); // on
    expect(azOrdinal(2003)).toBe('cü'); // üç
    expect(azOrdinal(2006)).toBe('cı'); // altı
    expect(azOrdinal(2009)).toBe('cu'); // doqquz
    expect(azOrdinal(2000)).toBe('ci'); // min
    expect(azOrdinal(2040)).toBe('cı'); // qırx
    expect(azOrdinal(1985)).toBe('ci'); // beş
  });
});
