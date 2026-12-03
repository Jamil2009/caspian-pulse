/** Long-form page content, one object per language (UI strings live in src/i18n). */

export interface Tip {
  title: string;
  body: string;
}

export interface TipGroup {
  id: 'everyone' | 'coast' | 'community';
  title: string;
  intro: string;
  tips: Tip[];
}

export interface OrgText {
  id: OrgId;
  where: string;
  what: string;
  action: string;
}

export type OrgId = 'idea' | 'savecaspian' | 'bluemarine' | 'tehran' | 'unv' | 'kaspika';

export interface HelpContent {
  title: string;
  lead: string;
  why: { title: string; points: string[]; honest: string };
  groups: TipGroup[];
  orgs: { title: string; lead: string; items: OrgText[]; visit: string };
  sources: string;
}

export interface MethodContent {
  title: string;
  lead: string;
  steps: Tip[];
  checks: { title: string; points: string[] };
  limits: { title: string; points: string[] };
}
