import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { az } from './az';
import { en, type Dict } from './en';
import { ru } from './ru';
import { zh } from './zh';

export type Locale = 'az' | 'ru' | 'en' | 'zh';
export const DICTS: Record<Locale, Dict> = { az, ru, en, zh };
const isLocale = (v: string | null): v is Locale => v !== null && v in DICTS;
const KEY = 'caspianpulse.locale';
/**
 * Number format per language. Azerbaijani writes 2,8 (comma decimals, dot thousands), but
 * Chromium's built-in Azerbaijani data gives 2.8; Turkish has exactly the Azerbaijani rules.
 */
const NUMBER_LOCALE: Record<Locale, string> = { az: 'tr', ru: 'ru', en: 'en', zh: 'zh' };

function initial(): Locale {
  const saved = localStorage.getItem(KEY);
  if (isLocale(saved)) return saved;
  for (const lang of navigator.languages) {
    const short = lang.toLowerCase().slice(0, 2);
    if (isLocale(short)) return short;
  }
  return 'en';
}

interface Ctx {
  t: Dict;
  locale: Locale;
  setLocale: (l: Locale) => void;
  num: (v: number, digits?: number) => string;
}

const I18n = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(initial);
  useEffect(() => {
    localStorage.setItem(KEY, locale);
    document.documentElement.lang = locale;
  }, [locale]);
  const value = useMemo<Ctx>(() => {
    const fmt = (digits: number) =>
      new Intl.NumberFormat(NUMBER_LOCALE[locale], {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
    return {
      t: DICTS[locale],
      locale,
      setLocale,
      num: (v, digits = 0) => fmt(digits).format(v).replace('-', '−'),
    };
  }, [locale]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

export function useI18n(): Ctx {
  const c = useContext(I18n);
  if (!c) throw new Error('useI18n outside I18nProvider');
  return c;
}
