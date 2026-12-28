import en from '../i18n/en.json';
import es from '../i18n/es.json';
import pt from '../i18n/pt.json';

export const LANGS = ['pt', 'en', 'es'] as const;
export type Lang = (typeof LANGS)[number];
export type Key = keyof typeof pt;
export const LANG_NAMES: Record<Lang, string> = { pt: 'Português', en: 'English', es: 'Español' };

// Each language is its own page, so the language never changes while the page is open.
const code = document.documentElement.lang.slice(0, 2);
export const lang: Lang = code === 'en' || code === 'es' ? code : 'pt';
export const locale = { pt: 'pt-BR', en: 'en-GB', es: 'es-AR' }[lang];
const dict: Record<Key, string> = { pt, en, es }[lang];

export function t(key: Key, values: Record<string, string> = {}): string {
  return dict[key].replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? '');
}
