import { HELP } from '../content';
import { HELP_SOURCES, ORGS } from '../content/orgs';
import { useI18n } from '../i18n/context';
import { IdeasTeaser } from './IdeasPage';

const GROUP_ICON: Record<string, string> = {
  everyone: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8c0-3.3 3.1-6 7-6s7 2.7 7 6',
  coast: 'M3 17c2.5-2 4.5-2 7 0s4.5 2 7 0 4-2 4-2M3 12c2.5-2 4.5-2 7 0s4.5 2 7 0 4-2 4-2M12 3v5',
  community: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6',
};

export function Help() {
  const { locale } = useI18n();
  const h = HELP[locale];

  return (
    <section className="help" id="help" aria-labelledby="help-title">
      <h2 id="help-title" className="section-title">
        {h.title}
      </h2>
      <p className="section-lead">{h.lead}</p>

      <div className="why">
        <h3 className="sub-title">{h.why.title}</h3>
        <ol className="why__list">
          {h.why.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ol>
        <p className="why__honest">{h.why.honest}</p>
      </div>

      {h.groups.map((g) => (
        <div key={g.id} className="tips">
          <div className="tips__head">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={GROUP_ICON[g.id]} />
            </svg>
            <div>
              <h3 className="sub-title">{g.title}</h3>
              <p className="tips__intro">{g.intro}</p>
            </div>
          </div>
          <ul className="tips__grid">
            {g.tips.map((tip) => (
              <li key={tip.title} className="tip">
                <h4>{tip.title}</h4>
                <p>{tip.body}</p>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <IdeasTeaser />

      <div className="orgs">
        <h3 className="sub-title">{h.orgs.title}</h3>
        <p className="orgs__lead">{h.orgs.lead}</p>
        <ul className="orgs__grid">
          {h.orgs.items.map((o) => {
            const org = ORGS[o.id];
            return (
              <li key={o.id} className={org.kind === 'join' ? 'org org--join' : 'org'}>
                <span className="org__where">{o.where}</span>
                <h4>{org.name}</h4>
                <p>{o.what}</p>
                <a className="org__link" href={org.url} target="_blank" rel="noopener noreferrer">
                  {o.action}
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M7 17L17 7M9 7h8v8" />
                  </svg>
                </a>
              </li>
            );
          })}
        </ul>
      </div>

      <details className="sources">
        <summary>{h.sources}</summary>
        <ul>
          {HELP_SOURCES.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
