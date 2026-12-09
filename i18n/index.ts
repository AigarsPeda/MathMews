import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from '@/locales/en.json';
import lv from '@/locales/lv.json';
import ru from '@/locales/ru.json';
import { visualHelpEn } from '@/locales/visual-help/en';
import { visualHelpLv } from '@/locales/visual-help/lv';
import { visualHelpRu } from '@/locales/visual-help/ru';
import { isAppLocale, type AppLocale } from '@/types/locale';

export function getDeviceLocale(): AppLocale {
  const code = getLocales()[0]?.languageCode ?? 'en';
  return isAppLocale(code) ? code : 'en';
}

type PluralCategory = 'zero' | 'one' | 'few' | 'many' | 'other';

/** CLDR cardinal rules for the three app languages. Fractions fall to "other" in lv and ru, as in CLDR. */
function cardinalCategory(language: string, count: number): PluralCategory {
  const n = Math.abs(count);
  const whole = Number.isInteger(n);
  const last = n % 10, lastTwo = n % 100;
  if (language === 'ru') {
    if (!whole) return 'other';
    if (last === 1 && lastTwo !== 11) return 'one';
    if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'few';
    return 'many';
  }
  if (language === 'lv') {
    if (whole && (last === 0 || (lastTwo >= 11 && lastTwo <= 19))) return 'zero';
    if (whole && last === 1 && lastTwo !== 11) return 'one';
    return 'other';
  }
  return n === 1 ? 'one' : 'other';
}

const categories: Record<string, PluralCategory[]> = { ru: ['one', 'few', 'many', 'other'], lv: ['zero', 'one', 'other'] };

/**
 * Hermes ships without Intl.PluralRules. i18next then sees only "one" and "other", which shows "250 монеты"
 * and "21 monētas". This small stand-in covers cardinal counts for en, lv and ru and is used only when the engine has none.
 */
function installPluralRules() {
  const intl = globalThis.Intl as (typeof Intl & { PluralRules?: unknown }) | undefined;
  if (!intl || typeof intl.PluralRules === 'function') return;
  class PluralRules {
    private language: string;
    constructor(locale?: string | string[]) {
      const code = (Array.isArray(locale) ? locale[0] : locale) ?? 'en';
      this.language = code.split(/[-_]/)[0].toLowerCase();
    }
    select(count: number) { return cardinalCategory(this.language, count); }
    resolvedOptions() { return { locale: this.language, pluralCategories: categories[this.language] ?? ['one', 'other'] }; }
  }
  Object.defineProperty(intl, 'PluralRules', { value: PluralRules, configurable: true, writable: true });
}

installPluralRules();

const resources = {
  en: { translation: { ...en, visualHelp: visualHelpEn } },
  lv: { translation: { ...lv, visualHelp: visualHelpLv } },
  ru: { translation: { ...ru, visualHelp: visualHelpRu } },
};

// Fast Refresh reuses the instance. Merge newly authored keys without resetting
// the player's selected language or leaving the old resource store in place.
if (i18n.isInitialized) {
  for (const [locale, resource] of Object.entries(resources)) {
    i18n.addResourceBundle(locale, 'translation', resource.translation, true, true);
  }
} else {
  // eslint-disable-next-line import/no-named-as-default-member
  void i18n.use(initReactI18next).init({
    resources,
    lng: getDeviceLocale(),
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
    compatibilityJSON: 'v4',
    react: { bindI18nStore: 'added removed' },
  });
}

export default i18n;
