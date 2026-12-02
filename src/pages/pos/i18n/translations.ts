 import en from './en.json';
import hi from './hi.json';

export type Language = 'en' | 'hi';
type Dict = Record<string, string>;

// UI strings live in en.json / hi.json. LanguageContext falls back to English
// (and then to the key itself) when a Hindi string is missing.
export const translations: Record<Language, Dict> = {
  en: en as Dict,
  hi: hi as Dict,
};