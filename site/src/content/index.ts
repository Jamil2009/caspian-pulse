import type { Locale } from '../i18n/context';
import { helpAz } from './az';
import { helpEn } from './en';
import { helpRu } from './ru';
import type { HelpContent } from './types';
import { helpZh } from './zh';

export const HELP: Record<Locale, HelpContent> = { az: helpAz, ru: helpRu, en: helpEn, zh: helpZh };
