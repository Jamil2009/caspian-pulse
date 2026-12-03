import type { Locale } from '../i18n/context';
import { helpAz, methodAz } from './az';
import { helpEn, methodEn } from './en';
import { helpRu, methodRu } from './ru';
import type { HelpContent, MethodContent } from './types';
import { helpZh, methodZh } from './zh';

export const HELP: Record<Locale, HelpContent> = { az: helpAz, ru: helpRu, en: helpEn, zh: helpZh };
export const METHOD: Record<Locale, MethodContent> = {
  az: methodAz,
  ru: methodRu,
  en: methodEn,
  zh: methodZh,
};
