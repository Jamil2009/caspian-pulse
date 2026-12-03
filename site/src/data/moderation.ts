/**
 * The moderator's side of the ideas wall: sign in with the Supabase account listed in
 * public.moderators, see what is waiting (with the AI's reason), approve or reject.
 * The database checks the moderator role on every request (row-level security), so this
 * page grants nothing by itself.
 */

import { SupabaseStore, supabaseConfig } from './ideas';

export type Table = 'ideas' | 'idea_comments';

export interface QueueItem {
  table: Table;
  id: string;
  text: string;
  name: string | null;
  lang: string;
  createdAt: string;
  status: 'pending' | 'approved' | 'rejected';
  aiVerdict: 'approve' | 'reject' | 'review' | null;
  aiReason: string | null;
  /** For comments: the idea it answers. */
  parent: string | null;
}

interface Row {
  id: string;
  text: string;
  name: string | null;
  lang: string;
  created_at: string;
  status: QueueItem['status'];
  ai_verdict: QueueItem['aiVerdict'];
  ai_reason: string | null;
  idea?: string;
}

const SESSION_KEY = 'caspianpulse.moderator';

export interface Session {
  token: string;
  email: string;
  expiresAt: number;
}

function store(): SupabaseStore | null {
  const cfg = supabaseConfig();
  return cfg ? new SupabaseStore(cfg.url, cfg.key) : null;
}

export const moderationAvailable = (): boolean => supabaseConfig() !== null;

export function savedSession(): Session | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null') as Session | null;
    return s && s.expiresAt > Date.now() ? s : null;
  } catch {
    return null;
  }
}

export function signOut(): void {
  sessionStorage.removeItem(SESSION_KEY);
}

export async function signIn(email: string, password: string): Promise<Session> {
  const s = store();
  if (!s) throw new Error('not configured');
  const res = await s.call('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  const body = (await res.json()) as { access_token: string; expires_in: number };
  const session = {
    token: body.access_token,
    email,
    expiresAt: Date.now() + body.expires_in * 1000,
  };
  // Session storage: forgotten when the tab closes.
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

const COLS = 'id,text,name,lang,created_at,status,ai_verdict,ai_reason';

export async function queue(session: Session, which: 'pending' | 'recent'): Promise<QueueItem[]> {
  const s = store();
  if (!s) return [];
  const filter =
    which === 'pending'
      ? 'status=eq.pending&order=created_at.asc'
      : 'status=neq.pending&order=created_at.desc&limit=50';
  const load = async (table: Table, cols: string) => {
    const res = await s.call(`/rest/v1/${table}?select=${cols}&${filter}`, {}, session.token);
    return ((await res.json()) as Row[]).map((r): QueueItem => ({
      table,
      id: r.id,
      text: r.text,
      name: r.name,
      lang: r.lang,
      createdAt: r.created_at,
      status: r.status,
      aiVerdict: r.ai_verdict,
      aiReason: r.ai_reason,
      parent: r.idea ?? null,
    }));
  };
  const [ideas, comments] = await Promise.all([
    load('ideas', COLS),
    load('idea_comments', `${COLS},idea`),
  ]);
  return [...ideas, ...comments].sort((a, b) =>
    which === 'pending'
      ? a.createdAt.localeCompare(b.createdAt)
      : b.createdAt.localeCompare(a.createdAt),
  );
}

export async function decide(
  session: Session,
  item: Pick<QueueItem, 'table' | 'id'>,
  status: 'approved' | 'rejected',
): Promise<void> {
  const s = store();
  if (!s) return;
  await s.call(
    `/rest/v1/${item.table}?id=eq.${encodeURIComponent(item.id)}`,
    { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status }) },
    session.token,
  );
}
