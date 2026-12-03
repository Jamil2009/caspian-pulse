/**
 * The ideas wall: ideas to help the Caspian, likes, comments and their moderation.
 *
 * Two stores behind one interface:
 * - Supabase (when VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set at build time): a
 *   shared database with the rules in supabase/schema.sql. Every post starts hidden; the
 *   `moderate` Edge Function filters words, asks Claude, and approves, rejects or leaves it
 *   for the human moderator. No SDK: plain fetch keeps the site small.
 * - Local (otherwise): this browser only, so the wall can be tried before the server
 *   exists. The word filter runs; the AI step does not. The page says so.
 */

import { findBanned } from '../../supabase/functions/_shared/profanity';

export interface Idea {
  id: string;
  text: string;
  name: string | null;
  lang: string;
  createdAt: string;
  likes: number;
  comments: number;
}

export interface Comment {
  id: string;
  idea: string;
  text: string;
  name: string | null;
  lang: string;
  createdAt: string;
}

/** What moderation decided right after posting. */
export type Outcome = 'approved' | 'pending' | 'rejected';

export const LIMITS = {
  idea: { min: 10, max: 500 },
  comment: { min: 2, max: 300 },
  name: 40,
  cooldownMs: 60_000,
} as const;

export type PostError = 'tooShort' | 'tooLong' | 'wait' | 'banned' | 'failed';
export type Kind = 'idea' | 'comment';

export interface IdeaStore {
  readonly shared: boolean;
  list(): Promise<Idea[]>;
  add(text: string, name: string, lang: string): Promise<{ idea: Idea; outcome: Outcome }>;
  like(id: string): Promise<void>;
  report(id: string): Promise<void>;
  comments(idea: string): Promise<Comment[]>;
  addComment(
    idea: string,
    text: string,
    name: string,
    lang: string,
  ): Promise<{ comment: Comment; outcome: Outcome }>;
}

const VOTER_KEY = 'caspianpulse.voter';
const LAST_POST_KEY = 'caspianpulse.lastPost';
const LIKED_KEY = 'caspianpulse.liked';
const REPORTED_KEY = 'caspianpulse.reported';
const LOCAL_IDEAS = 'caspianpulse.ideas';
const LOCAL_COMMENTS = 'caspianpulse.comments';

/** A random id for this browser, so a person can like once per idea (not an identity). */
export function voterId(): string {
  let id = localStorage.getItem(VOTER_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(VOTER_KEY, id);
  }
  return id;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function readSet(key: string): Set<string> {
  const v = readJson<unknown>(key, []);
  return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
}

function addToSet(key: string, id: string): void {
  const s = readSet(key);
  s.add(id);
  localStorage.setItem(key, JSON.stringify([...s]));
}

export const hasLiked = (id: string): boolean => readSet(LIKED_KEY).has(id);
export const hasReported = (id: string): boolean => readSet(REPORTED_KEY).has(id);

/** Checks a post before it is sent; the server repeats every check that matters. */
export function validate(text: string, kind: Kind, name = '', now = Date.now()): PostError | null {
  const t = text.trim();
  const lim = LIMITS[kind];
  if (t.length < lim.min) return 'tooShort';
  if (t.length > lim.max) return 'tooLong';
  if (findBanned(`${t} ${name}`)) return 'banned';
  const last = Number(localStorage.getItem(LAST_POST_KEY) ?? 0);
  if (now - last < LIMITS.cooldownMs) return 'wait';
  return null;
}

function markPosted(): void {
  localStorage.setItem(LAST_POST_KEY, String(Date.now()));
}

class LocalStore implements IdeaStore {
  readonly shared = false;

  list(): Promise<Idea[]> {
    return Promise.resolve(readJson<Idea[]>(LOCAL_IDEAS, []));
  }

  add(text: string, name: string, lang: string) {
    const idea: Idea = {
      id: crypto.randomUUID(),
      text: text.trim(),
      name: name.trim() || null,
      lang,
      createdAt: new Date().toISOString(),
      likes: 0,
      comments: 0,
    };
    localStorage.setItem(LOCAL_IDEAS, JSON.stringify([idea, ...readJson<Idea[]>(LOCAL_IDEAS, [])]));
    markPosted();
    return Promise.resolve({ idea, outcome: 'approved' as const });
  }

  like(id: string): Promise<void> {
    if (!hasLiked(id)) {
      const ideas = readJson<Idea[]>(LOCAL_IDEAS, []).map((i) =>
        i.id === id ? { ...i, likes: i.likes + 1 } : i,
      );
      localStorage.setItem(LOCAL_IDEAS, JSON.stringify(ideas));
      addToSet(LIKED_KEY, id);
    }
    return Promise.resolve();
  }

  report(id: string): Promise<void> {
    // Locally the only reader is the author, so a report just removes it here.
    localStorage.setItem(
      LOCAL_IDEAS,
      JSON.stringify(readJson<Idea[]>(LOCAL_IDEAS, []).filter((i) => i.id !== id)),
    );
    addToSet(REPORTED_KEY, id);
    return Promise.resolve();
  }

  comments(idea: string): Promise<Comment[]> {
    return Promise.resolve(readJson<Comment[]>(LOCAL_COMMENTS, []).filter((c) => c.idea === idea));
  }

  addComment(idea: string, text: string, name: string, lang: string) {
    const comment: Comment = {
      id: crypto.randomUUID(),
      idea,
      text: text.trim(),
      name: name.trim() || null,
      lang,
      createdAt: new Date().toISOString(),
    };
    localStorage.setItem(
      LOCAL_COMMENTS,
      JSON.stringify([...readJson<Comment[]>(LOCAL_COMMENTS, []), comment]),
    );
    const ideas = readJson<Idea[]>(LOCAL_IDEAS, []).map((i) =>
      i.id === idea ? { ...i, comments: i.comments + 1 } : i,
    );
    localStorage.setItem(LOCAL_IDEAS, JSON.stringify(ideas));
    markPosted();
    return Promise.resolve({ comment, outcome: 'approved' as const });
  }
}

interface IdeaRow {
  id: string;
  text: string;
  name: string | null;
  lang: string;
  created_at: string;
  likes: number;
  comments: number;
}

interface CommentRow {
  id: string;
  idea: string;
  text: string;
  name: string | null;
  lang: string;
  created_at: string;
}

const fromIdeaRow = (r: IdeaRow): Idea => ({
  id: r.id,
  text: r.text,
  name: r.name,
  lang: r.lang,
  createdAt: r.created_at,
  likes: r.likes,
  comments: r.comments,
});

const fromCommentRow = (r: CommentRow): Comment => ({
  id: r.id,
  idea: r.idea,
  text: r.text,
  name: r.name,
  lang: r.lang,
  createdAt: r.created_at,
});

/** A status code the caller can act on (400 = the database refused: e.g. posting too fast). */
export class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${String(status)}`);
  }
}

export class SupabaseStore implements IdeaStore {
  readonly shared = true;

  constructor(
    readonly url: string,
    readonly key: string,
  ) {}

  async call(path: string, init: RequestInit = {}, token?: string): Promise<Response> {
    const res = await fetch(`${this.url}${path}`, {
      ...init,
      headers: {
        apikey: this.key,
        Authorization: `Bearer ${token ?? this.key}`,
        'Content-Type': 'application/json',
        ...(init.headers as Record<string, string> | undefined),
      },
    });
    if (!res.ok) throw new HttpError(res.status);
    return res;
  }

  private async moderate(table: 'ideas' | 'idea_comments', id: string): Promise<Outcome> {
    try {
      const res = await this.call('/functions/v1/moderate', {
        method: 'POST',
        body: JSON.stringify({ table, id }),
      });
      const body = (await res.json()) as { status?: Outcome };
      return body.status ?? 'pending';
    } catch {
      return 'pending'; // the moderator will see it
    }
  }

  async list(): Promise<Idea[]> {
    const res = await this.call(
      '/rest/v1/ideas?select=id,text,name,lang,created_at,likes,comments&order=created_at.desc&limit=300',
    );
    return ((await res.json()) as IdeaRow[]).map(fromIdeaRow);
  }

  async add(text: string, name: string, lang: string) {
    // The new row is hidden until moderated, so the browser cannot read it back: it picks
    // the id itself and passes it on to moderation.
    const idea: Idea = {
      id: crypto.randomUUID(),
      text: text.trim(),
      name: name.trim() || null,
      lang,
      createdAt: new Date().toISOString(),
      likes: 0,
      comments: 0,
    };
    await this.call('/rest/v1/ideas', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ id: idea.id, text: idea.text, name: idea.name, lang }),
    });
    markPosted();
    return { idea, outcome: await this.moderate('ideas', idea.id) };
  }

  async like(id: string): Promise<void> {
    if (hasLiked(id)) return;
    await this.call('/rest/v1/rpc/like_idea', {
      method: 'POST',
      body: JSON.stringify({ idea: id, voter: voterId() }),
    });
    addToSet(LIKED_KEY, id);
  }

  async report(id: string): Promise<void> {
    if (hasReported(id)) return;
    await this.call('/rest/v1/rpc/report_item', {
      method: 'POST',
      body: JSON.stringify({ item: id, voter: voterId() }),
    });
    addToSet(REPORTED_KEY, id);
  }

  async comments(idea: string): Promise<Comment[]> {
    const res = await this.call(
      `/rest/v1/idea_comments?select=id,idea,text,name,lang,created_at&idea=eq.${encodeURIComponent(idea)}&order=created_at.asc&limit=200`,
    );
    return ((await res.json()) as CommentRow[]).map(fromCommentRow);
  }

  async addComment(idea: string, text: string, name: string, lang: string) {
    const comment: Comment = {
      id: crypto.randomUUID(),
      idea,
      text: text.trim(),
      name: name.trim() || null,
      lang,
      createdAt: new Date().toISOString(),
    };
    await this.call('/rest/v1/idea_comments', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ id: comment.id, idea, text: comment.text, name: comment.name, lang }),
    });
    markPosted();
    return { comment, outcome: await this.moderate('idea_comments', comment.id) };
  }
}

export function supabaseConfig(): { url: string; key: string } | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return url && key ? { url: url.replace(/\/$/, ''), key } : null;
}

export function createStore(): IdeaStore {
  const cfg = supabaseConfig();
  return cfg ? new SupabaseStore(cfg.url, cfg.key) : new LocalStore();
}

/** Newest first, or most liked first (ties: newest). */
export function sortIdeas(ideas: readonly Idea[], by: 'new' | 'top'): Idea[] {
  return [...ideas].sort((a, b) =>
    by === 'top' && b.likes !== a.likes
      ? b.likes - a.likes
      : b.createdAt.localeCompare(a.createdAt),
  );
}
