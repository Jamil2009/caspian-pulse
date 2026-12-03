import { METHOD } from '../content';
import { useI18n } from '../i18n/context';

export function Method() {
  const { locale } = useI18n();
  const m = METHOD[locale];
  return (
    <section className="method" id="method" aria-labelledby="method-title">
      <h2 id="method-title" className="section-title">
        {m.title}
      </h2>
      <p className="section-lead">{m.lead}</p>
      <ol className="steps">
        {m.steps.map((s) => (
          <li key={s.title} className="step">
            <h3>{s.title}</h3>
            <p>{s.body}</p>
          </li>
        ))}
      </ol>
      <div className="method__cols">
        <div className="checks">
          <h3 className="sub-title">{m.checks.title}</h3>
          <ul>
            {m.checks.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
        <div className="limits">
          <h3 className="sub-title">{m.limits.title}</h3>
          <ul>
            {m.limits.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
