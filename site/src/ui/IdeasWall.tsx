import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from 'react';
import { useI18n } from '../i18n/context';
import {
  LIMITS,
  createStore,
  hasReported,
  hasVoted,
  sortIdeas,
  validate,
  type Idea,
  type PostError,
} from '../data/ideas';

type Status =
  { kind: 'idle' } | { kind: 'sending' } | { kind: 'posted' } | { kind: 'error'; error: PostError };

export function IdeasWall() {
  const { t, locale } = useI18n();
  const w = t.ideas;
  const store = useMemo(() => createStore(), []);
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [sort, setSort] = useState<'new' | 'top'>('new');
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [trap, setTrap] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  // Bumped after a vote or report, so the buttons re-read their stored state.
  const [, setTick] = useState(0);
  const textRef = useRef<HTMLTextAreaElement>(null);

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

  const message = (e: PostError): string =>
    e === 'tooShort'
      ? w.tooShort(LIMITS.min)
      : e === 'tooLong'
        ? w.tooLong(LIMITS.max)
        : e === 'wait'
          ? w.wait
          : w.failed;

  const submit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (trap) return; // a bot filled the hidden field
    const problem = validate(text);
    if (problem) {
      setStatus({ kind: 'error', error: problem });
      textRef.current?.focus();
      return;
    }
    setStatus({ kind: 'sending' });
    try {
      const idea = await store.add(text, name.slice(0, LIMITS.name), locale);
      setIdeas((list) => [idea, ...(list ?? [])]);
      setText('');
      setStatus({ kind: 'posted' });
    } catch (err) {
      const wait = err instanceof Error && err.message === '400';
      setStatus({ kind: 'error', error: wait ? 'wait' : 'failed' });
    }
  };

  const vote = async (id: string) => {
    if (hasVoted(id)) return;
    try {
      await store.vote(id);
      setIdeas(
        (list) => list?.map((i) => (i.id === id ? { ...i, votes: i.votes + 1 } : i)) ?? null,
      );
      setTick((n) => n + 1);
    } catch {
      setStatus({ kind: 'error', error: 'failed' });
    }
  };

  const report = async (id: string) => {
    if (hasReported(id)) return;
    try {
      await store.report(id);
      setTick((n) => n + 1);
      if (!store.shared) setIdeas((list) => list?.filter((i) => i.id !== id) ?? null);
    } catch {
      setStatus({ kind: 'error', error: 'failed' });
    }
  };

  const left = LIMITS.max - text.trim().length;
  const shown = ideas ? sortIdeas(ideas, sort) : [];
  const dateFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });

  return (
    <section className="ideas" aria-labelledby="ideas-title">
      <h3 id="ideas-title" className="sub-title">
        {w.title}
      </h3>
      <p className="ideas__lead">{w.lead}</p>
      {!store.shared && <p className="ideas__demo">{w.demo}</p>}

      <form
        className="ideas__form"
        onSubmit={(e) => {
          void submit(e);
        }}
        noValidate
      >
        <label className="field">
          <span>{w.label}</span>
          <textarea
            ref={textRef}
            value={text}
            maxLength={LIMITS.max + 50}
            rows={3}
            placeholder={w.placeholder}
            onChange={(e) => {
              setText(e.target.value);
              if (status.kind !== 'sending') setStatus({ kind: 'idle' });
            }}
            aria-describedby="ideas-status ideas-left"
            aria-invalid={status.kind === 'error' && status.error !== 'failed'}
          />
        </label>
        <div className="ideas__row">
          <label className="field field--name">
            <span>{w.nameLabel}</span>
            <input
              value={name}
              maxLength={LIMITS.name}
              autoComplete="nickname"
              onChange={(e) => {
                setName(e.target.value);
              }}
            />
          </label>
          {/* Hidden from people, tempting to bots. */}
          <label className="trap" aria-hidden="true">
            Website
            <input
              tabIndex={-1}
              autoComplete="off"
              value={trap}
              onChange={(e) => {
                setTrap(e.target.value);
              }}
            />
          </label>
          <span id="ideas-left" className={left < 0 ? 'ideas__left is-over' : 'ideas__left'}>
            {w.left(left)}
          </span>
          <button className="btn btn--primary btn--small" disabled={status.kind === 'sending'}>
            {status.kind === 'sending' ? w.sending : w.submit}
          </button>
        </div>
        <p
          id="ideas-status"
          className={status.kind === 'error' ? 'ideas__status is-error' : 'ideas__status'}
          role="status"
        >
          {status.kind === 'posted'
            ? w.posted
            : status.kind === 'error'
              ? message(status.error)
              : ''}
        </p>
      </form>

      <div className="ideas__bar">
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
        <p className="ideas__empty">{w.loading}</p>
      ) : shown.length === 0 ? (
        <p className="ideas__empty">{w.empty}</p>
      ) : (
        <ul className="ideas__list">
          {shown.map((i) => {
            const voted = hasVoted(i.id);
            const reported = hasReported(i.id);
            return (
              <li key={i.id} className="idea" lang={i.lang}>
                <p className="idea__text">{i.text}</p>
                <div className="idea__meta">
                  <span>
                    {i.name ?? w.anonymous} · {dateFmt.format(new Date(i.createdAt))}
                  </span>
                  <span className="idea__actions">
                    <button
                      type="button"
                      className={voted ? 'chip is-on' : 'chip'}
                      aria-pressed={voted}
                      onClick={() => {
                        void vote(i.id);
                      }}
                    >
                      ▲ {voted ? w.voted : w.vote} · {w.votes(i.votes)}
                    </button>
                    <button
                      type="button"
                      className="chip chip--quiet"
                      disabled={reported}
                      onClick={() => {
                        void report(i.id);
                      }}
                    >
                      {reported ? w.reported : w.report}
                    </button>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
