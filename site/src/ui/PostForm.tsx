import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { useI18n } from '../i18n/context';
import {
  HttpError,
  LIMITS,
  validate,
  type Kind,
  type Outcome,
  type PostError,
} from '../data/ideas';

type Status =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'done'; outcome: Outcome }
  | { kind: 'error'; error: PostError };

interface Props {
  kind: Kind;
  /** Sends the post; resolves with what moderation decided. */
  send: (text: string, name: string) => Promise<Outcome>;
  compact?: boolean;
  /** Text to start with, e.g. a sentence starter chosen on the main page. */
  initialText?: string;
  /** Put the cursor in the text box when the page opens. */
  autoFocus?: boolean;
}

/** The form for an idea or a comment: limits, word filter, honeypot, moderation result. */
export function PostForm({
  kind,
  send,
  compact = false,
  initialText = '',
  autoFocus = false,
}: Props) {
  const { t } = useI18n();
  const w = t.ideas;
  const ids = useId();
  const [text, setText] = useState(initialText);
  const [name, setName] = useState('');
  const [trap, setTrap] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const textRef = useRef<HTMLTextAreaElement>(null);
  const lim = LIMITS[kind];

  useEffect(() => {
    if (!autoFocus) return;
    // After the page has scrolled to the top on opening, bring the form into view and type-ready.
    const id = window.setTimeout(() => {
      const el = textRef.current;
      if (!el) return;
      el.scrollIntoView({ block: 'center' });
      el.focus({ preventScroll: true });
      el.setSelectionRange(el.value.length, el.value.length);
    }, 50);
    return () => {
      window.clearTimeout(id);
    };
  }, [autoFocus]);

  const message = (s: Status): string => {
    if (s.kind === 'done') {
      if (kind === 'idea') {
        return s.outcome === 'approved'
          ? w.posted
          : s.outcome === 'pending'
            ? w.pending
            : w.rejected;
      }
      return s.outcome === 'approved'
        ? w.commentPosted
        : s.outcome === 'pending'
          ? w.commentPending
          : w.commentRejected;
    }
    if (s.kind !== 'error') return '';
    switch (s.error) {
      case 'tooShort':
        return w.tooShort(lim.min);
      case 'tooLong':
        return w.tooLong(lim.max);
      case 'wait':
        return w.wait;
      case 'banned':
        return w.banned;
      case 'failed':
        return w.failed;
    }
  };

  const submit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (trap) return; // a bot filled the hidden field
    const problem = validate(text, kind, name);
    if (problem) {
      setStatus({ kind: 'error', error: problem });
      textRef.current?.focus();
      return;
    }
    setStatus({ kind: 'sending' });
    try {
      const outcome = await send(text, name.slice(0, LIMITS.name));
      if (outcome !== 'rejected') setText('');
      setStatus({ kind: 'done', outcome });
    } catch (err) {
      // The database answers 400 when the one-post-per-minute rule refuses the insert.
      const wait = err instanceof HttpError && err.status === 400;
      setStatus({ kind: 'error', error: wait ? 'wait' : 'failed' });
    }
  };

  const left = lim.max - text.trim().length;
  const bad =
    (status.kind === 'error' && status.error !== 'failed' && status.error !== 'wait') ||
    (status.kind === 'done' && status.outcome === 'rejected');

  return (
    <form
      className={compact ? 'post-form post-form--compact' : 'post-form'}
      onSubmit={(e) => {
        void submit(e);
      }}
      noValidate
    >
      <label className="field">
        <span>{kind === 'idea' ? w.label : w.commentLabel}</span>
        <textarea
          ref={textRef}
          value={text}
          maxLength={lim.max + 50}
          rows={compact ? 2 : 3}
          placeholder={kind === 'idea' ? w.placeholder : w.commentPlaceholder}
          onChange={(e) => {
            setText(e.target.value);
            if (status.kind !== 'sending') setStatus({ kind: 'idle' });
          }}
          aria-describedby={`${ids}-status ${ids}-left`}
          aria-invalid={bad}
        />
      </label>
      <div className="post-form__row">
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
        <span
          id={`${ids}-left`}
          className={left < 0 ? 'post-form__left is-over' : 'post-form__left'}
        >
          {w.left(left)}
        </span>
        <button className="btn btn--primary btn--small" disabled={status.kind === 'sending'}>
          {status.kind === 'sending' ? w.sending : kind === 'idea' ? w.submit : w.commentSubmit}
        </button>
      </div>
      <p
        id={`${ids}-status`}
        className={bad ? 'post-form__status is-error' : 'post-form__status'}
        role="status"
      >
        {message(status)}
      </p>
    </form>
  );
}
