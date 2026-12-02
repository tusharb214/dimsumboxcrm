 import { Language } from './translations';

// Menu data (product names, categories, option steps and choices) is translated
// in the database: each record has an optional Hindi column (nameHi, categoryHi,
// titleHi, labelHi) that the franchise fills in from POS Settings.
// When the Hindi value is empty, the English value is shown — nothing breaks.

export const localize = (
  english: string,
  hindi: string | null | undefined,
  lang: Language
): string => {
  if (lang !== 'hi') return english;
  const value = hindi?.trim();
  return value ? value : english;
};

export const translateProductName = (
  name: string,
  lang: Language,
  nameHi?: string | null
): string => localize(name, nameHi, lang);

export const translateCategory = (
  category: string,
  lang: Language,
  categoryHi?: string | null
): string => localize(category, categoryHi, lang);