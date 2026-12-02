 import React from 'react';
import { useLanguage } from '../i18n/LanguageContext';

export const LanguageToggle: React.FC = () => {
  const { lang, setLang, t } = useLanguage();

  const buttonClass = (active: boolean) =>
    `min-w-[44px] min-h-[44px] px-3 rounded-full text-sm font-semibold transition-colors ${
      active ? 'bg-[#E3422C] text-white' : 'text-[#333]'
    }`;

  return (
    <div
      role="group"
      aria-label={t('language.label')}
      className="inline-flex bg-[#fff5f0] border border-[#E3422C] rounded-full p-1 gap-1"
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={buttonClass(lang === 'en')}
      >
        {t('language.english')}
      </button>
      <button
        type="button"
        onClick={() => setLang('hi')}
        aria-pressed={lang === 'hi'}
        lang="hi"
        className={buttonClass(lang === 'hi')}
      >
        {t('language.hindi')}
      </button>
    </div>
  );
};