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

const idea = (id: string, likes: number, createdAt: string): Idea => ({
  id,
  text: 'an idea long enough',
  name: null,
  lang: 'en',
  createdAt,
  likes,
  comments: 0,
});

describe('ideas wall rules', () => {
  beforeEach(() => {
    store.clear();
  });

  it('rejects ideas that are too short or too long', () => {
    expect(validate('   short   ', 'idea')).toBe('tooShort');
    expect(validate('x'.repeat(LIMITS.idea.max + 1), 'idea')).toBe('tooLong');
    expect(validate('Plant reeds at the new shoreline', 'idea')).toBeNull();
    expect(validate('ok', 'comment')).toBeNull();
  });

  it('blocks rude words in the text or the name', () => {
    expect(validate('Plant reeds at the new shoreline, sh1t', 'idea')).toBe('banned');
    expect(validate('Plant reeds at the new shoreline', 'idea', 'сука')).toBe('banned');
  });

  it('allows one idea per minute', () => {
    const now = 1_000_000;
    store.set('caspianpulse.lastPost', String(now - 30_000));
    expect(validate('Plant reeds at the new shoreline', 'idea', '', now)).toBe('wait');
    expect(validate('Plant reeds at the new shoreline', 'idea', '', now + 31_000)).toBeNull();
  });

  it('sorts newest first, or by likes with newest breaking ties', () => {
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

describe('likes', () => {
  beforeEach(() => {
    store.clear();
  });

  it('a second click takes the like back', async () => {
    // The in-browser store: tests never touch the real database.
    const { LocalStore } = await import('./ideas');
    const wall = new LocalStore();
    const { idea } = await wall.add('Plant reeds at the new shoreline', '', 'en');
    expect(await wall.toggleLike(idea.id)).toBe(true);
    expect((await wall.list())[0]?.likes).toBe(1);
    expect(await wall.toggleLike(idea.id)).toBe(false);
    expect((await wall.list())[0]?.likes).toBe(0);
  });
});
