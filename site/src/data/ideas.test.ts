import { beforeEach, describe, expect, it } from 'vitest';
import { LIMITS, sortIdeas, validate, type Idea } from './ideas';

// A minimal in-memory localStorage for the node test environment.
const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  },
});

const idea = (id: string, votes: number, createdAt: string): Idea => ({
  id,
  text: 'an idea long enough',
  name: null,
  lang: 'en',
  createdAt,
  votes,
});

describe('ideas wall rules', () => {
  beforeEach(() => {
    store.clear();
  });

  it('rejects ideas that are too short or too long', () => {
    expect(validate('   short   ')).toBe('tooShort');
    expect(validate('x'.repeat(LIMITS.max + 1))).toBe('tooLong');
    expect(validate('Plant reeds at the new shoreline')).toBeNull();
  });

  it('allows one idea per minute', () => {
    const now = 1_000_000;
    store.set('caspianpulse.lastPost', String(now - 30_000));
    expect(validate('Plant reeds at the new shoreline', now)).toBe('wait');
    expect(validate('Plant reeds at the new shoreline', now + 31_000)).toBeNull();
  });

  it('sorts newest first, or by support with newest breaking ties', () => {
    const ideas = [
      idea('a', 1, '2026-12-01T10:00:00Z'),
      idea('b', 5, '2026-12-02T10:00:00Z'),
      idea('c', 5, '2026-12-03T10:00:00Z'),
    ];
    expect(sortIdeas(ideas, 'new').map((i) => i.id)).toEqual(['c', 'b', 'a']);
    expect(sortIdeas(ideas, 'top').map((i) => i.id)).toEqual(['c', 'b', 'a']);
    expect(sortIdeas(ideas.slice(0, 2), 'top').map((i) => i.id)).toEqual(['b', 'a']);
  });
});
