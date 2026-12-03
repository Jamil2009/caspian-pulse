/**
 * The ideas wall: anyone posts an idea to help the Caspian, others upvote or report it.
 *
 * Two stores behind one interface:
 * - Supabase (when VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set at build time): a
 *   shared Postgres table reached through its REST API, with the rules in
 *   supabase/schema.sql (length limits, one post per minute per address, three reports hide
 *   a post). No SDK: plain fetch keeps the site small.
 * - Local (otherwise): ideas stay in this browser, so the wall can be tried before the
 *   server exists. The page says so.
 */

export interface Idea {
  id: string;
  text: string;
  name: string | null;
  lang: string;
  createdAt: string;
  votes: number;
}

export const LIMITS = { min: 10, max: 500, name: 40, cooldownMs: 60_000 } as const;

export type PostError = 'tooShort' | 'tooLong' | 'wait' | 'failed';

export interface IdeaStore {
  readonly shared: boolean;
  list(): Promise<Idea[]>;
  add(text: string, name: string, lang: string): Promise<Idea>;
  vote(id: string): Promise<void>;
  report(id: string): Promise<void>;
}

const VOTER_KEY = 'caspianpulse.voter';
const LAST_POST_KEY = 'caspianpulse.lastPost';
const VOTED_KEY = 'caspianpulse.voted';
const REPORTED_KEY = 'caspianpulse.reported';
const LOCAL_KEY = 'caspianpulse.ideas';

/** A random id for this browser, so a person can vote once per idea (not an identity). */
export function voterId(): string {
  let id = localStorage.getItem(VOTER_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(VOTER_KEY, id);
  }
  return id;
}

function readSet(key: string): Set<string> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function addToSet(key: string, id: string): void {
  const s = readSet(key);
  s.add(id);
  localStorage.setItem(key, JSON.stringify([...s]));
}

export const hasVoted = (id: string): boolean => readSet(VOTED_KEY).has(id);
export const hasReported = (id: string): boolean => readSet(REPORTED_KEY).has(id);

/** Checks a post before it is sent; the server repeats the same checks. */
export function validate(text: string, now = Date.now()): PostError | null {
  const t = text.trim();
  if (t.length < LIMITS.min) return 'tooShort';
  if (t.length > LIMITS.max) return 'tooLong';
  const last = Number(localStorage.getItem(LAST_POST_KEY) ?? 0);
  if (now - last < LIMITS.cooldownMs) return 'wait';
  return null;
}

function markPosted(): void {
  localStorage.setItem(LAST_POST_KEY, String(Date.now()));
}

class LocalStore implements IdeaStore {
  readonly shared = false;

  private read(): Idea[] {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]');
      return Array.isArray(v) ? (v as Idea[]) : [];
    } catch {
      return [];
    }
  }

  private write(ideas: Idea[]): void {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(ideas));
  }

  list(): Promise<Idea[]> {
    return Promise.resolve(this.read());
  }

  add(text: string, name: string, lang: string): Promise<Idea> {
    const idea: Idea = {
      id: crypto.randomUUID(),
      text: text.trim(),
      name: name.trim() || null,
      lang,
      createdAt: new Date().toISOString(),
      votes: 0,
    };
    this.write([idea, ...this.read()]);
    markPosted();
    return Promise.resolve(idea);
  }

  vote(id: string): Promise<void> {
    if (!hasVoted(id)) {
      this.write(this.read().map((i) => (i.id === id ? { ...i, votes: i.votes + 1 } : i)));
      addToSet(VOTED_KEY, id);
    }
    return Promise.resolve();
  }

  report(id: string): Promise<void> {
    // Locally the only reader is the author, so a report just hides it here.
    this.write(this.read().filter((i) => i.id !== id));
    addToSet(REPORTED_KEY, id);
    return Promise.resolve();
  }
}

interface Row {
  id: string;
  text: string;
  name: string | null;
  lang: string;
  created_at: string;
  votes: number;
}

const fromRow = (r: Row): Idea => ({
  id: r.id,
  text: r.text,
  name: r.name,
  lang: r.lang,
  createdAt: r.created_at,
  votes: r.votes,
});

class SupabaseStore implements IdeaStore {
  readonly shared = true;

  constructor(
    private readonly url: string,
    private readonly key: string,
  ) {}

  private async call(path: string, init: RequestInit = {}): Promise<Response> {
    const res = await fetch(`${this.url}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: this.key,
        Authorization: `Bearer ${this.key}`,
        'Content-Type': 'application/json',
        ...(init.headers as Record<string, string> | undefined),
      },
    });
    if (!res.ok) throw new Error(`${res.status}`);
    return res;
  }

  async list(): Promise<Idea[]> {
    const res = await this.call(
      'ideas?select=id,text,name,lang,created_at,votes&order=created_at.desc&limit=200',
    );
    return ((await res.json()) as Row[]).map(fromRow);
  }

  async add(text: string, name: string, lang: string): Promise<Idea> {
    const res = await this.call('ideas?select=id,text,name,lang,created_at,votes', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ text: text.trim(), name: name.trim() || null, lang }),
    });
    markPosted();
    const rows = (await res.json()) as Row[];
    const row = rows[0];
    if (!row) throw new Error('empty');
    return fromRow(row);
  }

  async vote(id: string): Promise<void> {
    if (hasVoted(id)) return;
    await this.call('rpc/vote_idea', {
      method: 'POST',
      body: JSON.stringify({ idea: id, voter: voterId() }),
    });
    addToSet(VOTED_KEY, id);
  }

  async report(id: string): Promise<void> {
    if (hasReported(id)) return;
    await this.call('rpc/report_idea', {
      method: 'POST',
      body: JSON.stringify({ idea: id, voter: voterId() }),
    });
    addToSet(REPORTED_KEY, id);
  }
}

export function createStore(): IdeaStore {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return url && key ? new SupabaseStore(url.replace(/\/$/, ''), key) : new LocalStore();
}

/** Newest first, or most votes first (ties: newest). */
export function sortIdeas(ideas: readonly Idea[], by: 'new' | 'top'): Idea[] {
  return [...ideas].sort((a, b) =>
    by === 'top' && b.votes !== a.votes
      ? b.votes - a.votes
      : b.createdAt.localeCompare(a.createdAt),
  );
}
