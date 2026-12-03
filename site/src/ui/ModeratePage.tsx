import { useEffect, useState, type SyntheticEvent } from 'react';
import { useI18n } from '../i18n/context';
import {
  decide,
  moderationAvailable,
  queue,
  savedSession,
  signIn,
  signOut,
  type QueueItem,
  type Session,
} from '../data/moderation';

/** The moderator's page (#/moderate): not linked from the site. */
export function ModeratePage() {
  const { t, locale } = useI18n();
  const m = t.mod;
  const [session, setSession] = useState<Session | null>(savedSession);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<'pending' | 'recent'>('pending');
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const dateFmt = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });

  // Bumped by "Refresh" to load the queue again.
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!session) return;
    let alive = true;
    queue(session, tab)
      .then((list) => {
        if (alive) setItems(list);
      })
      .catch(() => {
        // An expired or revoked sign-in: back to the login form.
        if (!alive) return;
        signOut();
        setSession(null);
      });
    return () => {
      alive = false;
    };
  }, [session, tab, reload]);

  if (!moderationAvailable()) {
    return (
      <section className="mod">
        <h1 className="wall__title">{m.title}</h1>
        <p className="section-lead">{m.notConfigured}</p>
      </section>
    );
  }

  const submit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      setSession(await signIn(email, password));
      setPassword('');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  if (!session) {
    return (
      <section className="mod">
        <h1 className="wall__title">{m.title}</h1>
        <form
          className="mod__login"
          onSubmit={(e) => {
            void submit(e);
          }}
        >
          <label className="field field--light">
            <span>{m.email}</span>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
              }}
              required
            />
          </label>
          <label className="field field--light">
            <span>{m.password}</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
              }}
              required
            />
          </label>
          <button className="btn btn--primary btn--small" disabled={busy}>
            {busy ? m.signingIn : m.signIn}
          </button>
          <p className="post-form__status is-error" role="status">
            {failed ? m.signInFailed : ''}
          </p>
        </form>
      </section>
    );
  }

  const act = async (item: QueueItem, status: 'approved' | 'rejected') => {
    await decide(session, item, status);
    setItems((list) => list?.filter((i) => i.id !== item.id) ?? null);
  };

  return (
    <section className="mod">
      <div className="mod__head">
        <h1 className="wall__title">{m.title}</h1>
        <span className="mod__who">
          {session.email} ·{' '}
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              signOut();
              setSession(null);
            }}
          >
            {m.signOut}
          </button>
        </span>
      </div>
      <div className="mod__bar">
        <div className="seg" role="group" aria-label={m.title}>
          {(['pending', 'recent'] as const).map((k) => (
            <button
              key={k}
              type="button"
              className={tab === k ? 'seg__btn is-on' : 'seg__btn'}
              aria-pressed={tab === k}
              onClick={() => {
                setItems(null);
                setTab(k);
              }}
            >
              {k === 'pending' ? m.pending : m.recent}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="seg__btn"
          onClick={() => {
            setItems(null);
            setReload((n) => n + 1);
          }}
        >
          {m.refresh}
        </button>
      </div>
      {items === null ? (
        <p className="wall__empty">…</p>
      ) : items.length === 0 ? (
        <p className="wall__empty">{m.empty}</p>
      ) : (
        <ul className="mod__list">
          {items.map((i) => (
            <li key={i.id} className={`mod-item mod-item--${i.status}`} lang={i.lang}>
              <div className="mod-item__top">
                <span className="mod-item__kind">{i.table === 'ideas' ? m.idea : m.comment}</span>
                <span>
                  {i.name ?? '—'} · {dateFmt.format(new Date(i.createdAt))} · {i.lang}
                </span>
              </div>
              <p className="mod-item__text">{i.text}</p>
              {i.aiVerdict && (
                <p className={`mod-item__ai mod-item__ai--${i.aiVerdict}`}>
                  {m.ai}: {i.aiVerdict}
                  {i.aiReason ? ` — ${i.aiReason}` : ''}
                </p>
              )}
              <div className="mod-item__actions">
                {i.status !== 'approved' && (
                  <button
                    type="button"
                    className="btn btn--primary btn--small"
                    onClick={() => {
                      void act(i, 'approved');
                    }}
                  >
                    {m.approve}
                  </button>
                )}
                {i.status !== 'rejected' && (
                  <button
                    type="button"
                    className="seg__btn"
                    onClick={() => {
                      void act(i, 'rejected');
                    }}
                  >
                    {m.reject}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
