import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../i18n/context';
import {
  createStore,
  hasLiked,
  hasReported,
  sortIdeas,
  type Comment,
  type Idea,
  type IdeaStore,
} from '../data/ideas';
import { PostForm } from './PostForm';

function Comments({ store, idea, onAdded }: { store: IdeaStore; idea: Idea; onAdded: () => void }) {
  const { t, locale } = useI18n();
  const w = t.ideas;
  const [list, setList] = useState<Comment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [, setTick] = useState(0);
  const dateFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });

  useEffect(() => {
    let alive = true;
    store
      .comments(idea.id)
      .then((c) => {
        if (alive) setList(c);
      })
      .catch(() => {
        if (alive) setList([]);
      });
    return () => {
      alive = false;
    };
  }, [store, idea.id]);

  return (
    <div className="thread">
      {list === null ? (
        <p className="thread__empty">{w.loading}</p>
      ) : list.length === 0 ? (
        <p className="thread__empty">{w.noComments}</p>
      ) : (
        <ul className="thread__list">
          {list.map((c) => (
            <li key={c.id} className="reply" lang={c.lang}>
              <p className="reply__text">{c.text}</p>
              <span className="reply__meta">
                {c.name ?? w.anonymous} · {dateFmt.format(new Date(c.createdAt))} ·{' '}
                <button
                  type="button"
                  className="link-btn link-btn--quiet"
                  disabled={hasReported(c.id)}
                  onClick={() => {
                    store
                      .report(c.id)
                      .then(() => {
                        setFailed(false);
                        setTick((n) => n + 1);
                        if (!store.shared) setList((l) => l?.filter((x) => x.id !== c.id) ?? null);
                      })
                      .catch(() => {
                        setFailed(true);
                      });
                  }}
                >
                  {hasReported(c.id) ? w.reported : w.report}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {failed && (
        <p className="action-error" role="alert">
          {w.actionFailed}
        </p>
      )}
      <PostForm
        kind="comment"
        compact
        send={async (text, name) => {
          const { comment, outcome } = await store.addComment(idea.id, text, name, locale);
          if (outcome === 'approved') {
            setList((l) => [...(l ?? []), comment]);
            onAdded();
          }
          return outcome;
        }}
      />
    </div>
  );
}

function IdeaCard({
  store,
  idea,
  onChange,
}: {
  store: IdeaStore;
  idea: Idea;
  onChange: (i: Idea | null) => void;
}) {
  const { t, locale } = useI18n();
  const w = t.ideas;
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  const liked = hasLiked(idea.id);
  const reported = hasReported(idea.id);
  const dateFmt = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <li className="idea" lang={idea.lang}>
      <p className="idea__text">{idea.text}</p>
      <div className="idea__meta">
        <span>
          {idea.name ?? w.anonymous} · {dateFmt.format(new Date(idea.createdAt))}
        </span>
        <span className="idea__actions">
          <button
            type="button"
            className={liked ? 'chip is-on' : 'chip'}
            aria-pressed={liked}
            disabled={busy}
            onClick={() => {
              setBusy(true);
              store
                .toggleLike(idea.id)
                .then((now) => {
                  setFailed(false);
                  onChange({ ...idea, likes: Math.max(0, idea.likes + (now ? 1 : -1)) });
                  setTick((n) => n + 1);
                })
                .catch(() => {
                  setFailed(true);
                })
                .finally(() => {
                  setBusy(false);
                });
            }}
          >
            ♥ {liked ? w.liked : w.like} · {w.likes(idea.likes)}
          </button>
          <button
            type="button"
            className={open ? 'chip is-open' : 'chip'}
            aria-expanded={open}
            onClick={() => {
              setOpen((o) => !o);
            }}
          >
            {open ? w.hideComments : w.showComments(idea.comments)}
          </button>
          <button
            type="button"
            className="chip chip--quiet"
            disabled={reported}
            onClick={() => {
              store
                .report(idea.id)
                .then(() => {
                  setFailed(false);
                  setTick((n) => n + 1);
                  if (!store.shared) onChange(null);
                })
                .catch(() => {
                  setFailed(true);
                });
            }}
          >
            {reported ? w.reported : w.report}
          </button>
        </span>
      </div>
      {failed && (
        <p className="action-error" role="alert">
          {w.actionFailed}
        </p>
      )}
      {open && (
        <Comments
          store={store}
          idea={idea}
          onAdded={() => {
            onChange({ ...idea, comments: idea.comments + 1 });
          }}
        />
      )}
    </li>
  );
}

/** The ideas wall on its own page: post, like, comment, report. */
export function IdeasPage() {
  const { t, locale } = useI18n();
  const w = t.ideas;
  const store = useMemo(() => createStore(), []);
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [sort, setSort] = useState<'new' | 'top'>('new');
  const [intent] = useState(() => composeIntent(w.starters));

  useEffect(() => {
    let alive = true;
    store
      .list()
      .then((list) => {
        if (alive) setIdeas(list);
      })
      .catch(() => {
        if (alive) setIdeas([]);
      });
    return () => {
      alive = false;
    };
  }, [store]);

  const shown = ideas ? sortIdeas(ideas, sort) : [];

  return (
    <section className="wall" aria-labelledby="wall-title">
      <h1 id="wall-title" className="wall__title">
        {w.title}
      </h1>
      <p className="section-lead">{w.lead}</p>
      <p className="wall__moderated">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
        {w.moderated}
      </p>
      {!store.shared && <p className="wall__demo">{w.demo}</p>}

      <div className="wall__compose">
        <PostForm
          kind="idea"
          initialText={intent.text}
          autoFocus={intent.focus}
          send={async (text, name) => {
            const { idea, outcome } = await store.add(text, name, locale);
            if (outcome === 'approved') setIdeas((list) => [idea, ...(list ?? [])]);
            return outcome;
          }}
        />
      </div>

      <div className="wall__bar">
        <div className="seg" role="group" aria-label={w.title}>
          {(['new', 'top'] as const).map((k) => (
            <button
              key={k}
              type="button"
              className={sort === k ? 'seg__btn is-on' : 'seg__btn'}
              aria-pressed={sort === k}
              onClick={() => {
                setSort(k);
              }}
            >
              {k === 'new' ? w.sortNew : w.sortTop}
            </button>
          ))}
        </div>
      </div>

      {ideas === null ? (
        <p className="wall__empty">{w.loading}</p>
      ) : shown.length === 0 ? (
        <p className="wall__empty">{w.empty}</p>
      ) : (
        <ul className="wall__list">
          {shown.map((i) => (
            <IdeaCard
              key={i.id}
              store={store}
              idea={i}
              onChange={(next) => {
                setIdeas(
                  (list) =>
                    list?.flatMap((x) => (x.id === i.id ? (next ? [next] : []) : [x])) ?? null,
                );
              }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * The invitation on the main page, right after the map: a big "share your idea" card with
 * the number of ideas so far and a few ways to start a sentence (each opens the form filled in).
 */
export function IdeasCallout() {
  const { t } = useI18n();
  const w = t.ideas;
  const store = useMemo(() => createStore(), []);
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    store
      .list()
      .then((l) => {
        if (alive) setCount(l.length);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [store]);
  return (
    <section className="callout" id="share" aria-labelledby="callout-title">
      <svg className="callout__bubble" viewBox="0 0 120 100" aria-hidden="true">
        <path d="M14 8h92a10 10 0 0 1 10 10v46a10 10 0 0 1-10 10H52L28 94V74H14A10 10 0 0 1 4 64V18A10 10 0 0 1 14 8z" />
      </svg>
      <div className="callout__body">
        <p className="callout__kicker">
          <span className="callout__dot" aria-hidden="true" />
          {w.calloutKicker}
        </p>
        <h2 id="callout-title" className="callout__title">
          {w.calloutTitle}
        </h2>
        <p className="callout__lead">{w.calloutLead}</p>
        <p className="callout__count">{w.teaserLead(count)}</p>

        <p className="callout__start">{w.calloutStart}</p>
        <ul className="callout__starters">
          {w.starters.map((s, i) => (
            <li key={s}>
              <a href={`#/ideas?start=${String(i)}`}>{s}</a>
            </li>
          ))}
        </ul>

        <div className="callout__actions">
          <a className="btn btn--sun" href="#/ideas?write">
            {w.calloutShare}
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 20l4-1 11-11-3-3L5 16zM14 6l3 3" />
            </svg>
          </a>
          <a className="btn btn--ghost" href="#/ideas">
            {w.open}
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </a>
        </div>
      </div>
      <svg
        className="callout__waves"
        viewBox="0 0 1200 120"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0 60c100-30 200-30 300 0s200 30 300 0 200-30 300 0 200 30 300 0v60H0z" />
        <path d="M0 80c100-25 200-25 300 0s200 25 300 0 200-25 300 0 200 25 300 0v40H0z" />
      </svg>
    </section>
  );
}

/** "#/ideas?start=1" or "#/ideas?write": which sentence starter to put in the form, and whether to jump to it. */
function composeIntent(starters: readonly string[]): { text: string; focus: boolean } {
  const query = window.location.hash.split('?')[1] ?? '';
  const params = new URLSearchParams(query);
  const i = Number(params.get('start'));
  const start = params.has('start') && Number.isInteger(i) ? starters[i] : undefined;
  return { text: start ? `${start} ` : '', focus: start !== undefined || params.has('write') };
}
