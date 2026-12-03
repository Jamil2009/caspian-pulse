import type { OrgId } from './types';

/**
 * Organisations on the Help page. Every link was opened and read in a browser on
 * 2026-12-03 (see research/organizations.md). Kaspika's own "help" page asks for transfers
 * to personal bank cards, so only its information page is linked.
 */
export const ORGS: Record<OrgId, { name: string; url: string; kind: 'join' | 'learn' }> = {
  idea: {
    name: 'IDEA — International Dialogue for Environmental Action',
    url: 'https://ideacampaign.org/en/volunteer',
    kind: 'join',
  },
  savecaspian: {
    name: 'Save the Caspian Sea',
    url: 'https://www.savethecaspiansea.com',
    kind: 'join',
  },
  unv: { name: 'UN Volunteers', url: 'https://app.unv.org/', kind: 'join' },
  bluemarine: {
    name: 'Blue Marine Foundation',
    url: 'https://www.bluemarinefoundation.com/projects/saving-the-sturgeon-of-the-caspian-sea-2/',
    kind: 'learn',
  },
  tehran: {
    name: 'Tehran Convention (UNEP)',
    url: 'https://www.unep.org/tehran-convention',
    kind: 'learn',
  },
  kaspika: { name: 'Kaspika', url: 'https://kaspika.org/en/', kind: 'learn' },
};

/** Sources behind the "why" section and the advice. */
export const HELP_SOURCES = [
  {
    label: 'UNEP — The race to save the vanishing Caspian Sea',
    url: 'https://www.unep.org/en/news-and-stories/story/race-save-vanishing-caspian-sea',
  },
  {
    label: 'EarthSky — study on Volga inflow and evaporation (Earth’s Future, 2026)',
    url: 'https://earthsky.org/earth/caspian-sea-earths-largest-inland-shrinking/',
  },
  {
    label: 'UNU-INWEH — human activities are a major reason',
    url: 'https://unu.edu/inweh/article/caspian-sea-has-lost-area-nearly-size-sicily-human-activities-are-major-reason-why',
  },
  {
    label: 'Astana Times — call for satellite and AI monitoring of the coastline (Oct 2026)',
    url: 'https://astanatimes.com/2026/10/caspian-seas-shrinking-shoreline-puts-regional-economies-at-risk-tokayev-says/',
  },
];
