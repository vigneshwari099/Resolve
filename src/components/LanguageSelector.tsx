import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Search, X } from 'lucide-react';
import {
  filterLanguagesByQuery,
  getLanguageDefinition,
  type AppLanguage,
} from '@/src/i18n/languages';
import { getTranslations } from '@/src/i18n/translations';
import { cn } from '@/src/lib/utils';

const SCRIPT_FONT_CLASS: Record<AppLanguage, string> = {
  en: 'font-script-en',
  ta: 'font-script-ta',
  hi: 'font-script-hi',
  te: 'font-script-te',
  kn: 'font-script-kn',
  ml: 'font-script-ml',
  bn: 'font-script-bn',
  mr: 'font-script-mr',
  gu: 'font-script-gu',
  pa: 'font-script-pa',
  od: 'font-script-od',
};

export interface LanguageSelectorProps {
  value: AppLanguage;
  onChange: (lang: AppLanguage) => void;
  uiLanguage?: AppLanguage;
  variant?: 'compact' | 'grid';
  surface?: 'light' | 'midnight';
  align?: 'left' | 'right';
  showSearch?: boolean;
  showEnglishInTrigger?: boolean;
  className?: string;
  triggerClassName?: string;
  ariaLabel?: string;
  testId?: string;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  value,
  onChange,
  uiLanguage,
  variant = 'compact',
  surface = 'light',
  align = 'right',
  showSearch = true,
  showEnglishInTrigger = false,
  className,
  triggerClassName,
  ariaLabel,
  testId = 'language-selector',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listboxId = useId();

  const currentDef = getLanguageDefinition(value);
  const t = getTranslations(uiLanguage ?? value);
  const filteredLanguages = useMemo(() => filterLanguagesByQuery(query), [query]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open && showSearch) {
      window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 20);
    }
  }, [open, showSearch]);

  const handleSelect = (code: AppLanguage) => {
    onChange(code);
    setOpen(false);
    setQuery('');
  };

  if (variant === 'grid') {
    return (
      <div
        data-testid={testId}
        data-language-selector="grid"
        className={cn('space-y-3', className)}
      >
        {showSearch && (
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#827992] dark:text-[#B4ABC7] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.nav.searchLanguagesPlaceholder}
              aria-label={t.nav.searchLanguagesPlaceholder}
              className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-xl bg-[#F4F5F9] dark:bg-[#171226] border border-[#201C36]/10 dark:border-[#C5B5FF]/18 text-sm text-[#171226] dark:text-white placeholder:text-[#827992] focus:outline-none focus:border-[#6850C5] dark:focus:border-[#C5B5FF]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#827992] hover:text-[#171226] dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {filteredLanguages.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#827992] dark:text-[#B4ABC7]">
            {t.nav.noLanguagesFound}
          </p>
        ) : (
          <div
            role="listbox"
            aria-label={ariaLabel || t.nav.switchLanguageAria}
            className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
          >
            {filteredLanguages.map((lang) => {
              const selected = lang.code === value;
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-lang-option={lang.code}
                  lang={lang.htmlLang}
                  onClick={() => handleSelect(lang.code)}
                  className={cn(
                    'min-h-[66px] px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2',
                    selected
                      ? 'bg-[#ECE7FF]/75 dark:bg-[#6850C5]/30 border-[#6850C5] dark:border-[#C5B5FF] shadow-[0_2px_10px_rgba(104,80,197,0.14)]'
                      : 'bg-white dark:bg-[#171226]/70 border-[#201C36]/10 dark:border-[#C5B5FF]/15 hover:border-[#6850C5]/45'
                  )}
                >
                  <div className="min-w-0">
                    <span
                      className={cn(
                        'block text-[15px] font-semibold text-[#171226] dark:text-white leading-snug break-words',
                        SCRIPT_FONT_CLASS[lang.code]
                      )}
                    >
                      {lang.nativeName}
                    </span>
                    <span className="block text-[11px] text-[#6C637E] dark:text-[#B4ABC7] truncate">
                      {lang.englishName}
                    </span>
                  </div>
                  {selected && (
                    <span className="w-5 h-5 rounded-full bg-[#6850C5] text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" aria-hidden="true" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const isMidnight = surface === 'midnight';

  return (
    <div
      ref={containerRef}
      data-testid={testId}
      data-language-selector="compact"
      className={cn('relative inline-block', className)}
    >
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel || t.nav.switchLanguageAria}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
          isMidnight
            ? 'bg-white/8 border-white/15 text-white hover:bg-white/14'
            : 'bg-white dark:bg-[#201936] border-[#201C36]/12 dark:border-[#C5B5FF]/18 text-[#201C36] dark:text-[#EAE4FA] hover:border-[#6850C5]/50',
          triggerClassName
        )}
      >
        <span className="inline-flex items-center gap-2 min-w-0 truncate">
          <Globe
            className={cn(
              'w-3.5 h-3.5 shrink-0',
              isMidnight ? 'text-[#C5B5FF]' : 'text-[#6850C5] dark:text-[#C5B5FF]'
            )}
            aria-hidden="true"
          />
          <span lang={currentDef.htmlLang} className={cn('truncate', SCRIPT_FONT_CLASS[currentDef.code])}>
            {currentDef.nativeName}
          </span>
          {showEnglishInTrigger && currentDef.code !== 'en' && (
            <span
              className={cn(
                'font-normal truncate',
                isMidnight ? 'text-[#C5B5FF]/80' : 'text-[#6C637E] dark:text-[#B4ABC7]'
              )}
            >
              · {currentDef.englishName}
            </span>
          )}
        </span>
        <ChevronDown
          className={cn(
            'w-3.5 h-3.5 shrink-0 transition-transform',
            open && 'rotate-180',
            isMidnight ? 'text-[#C5B5FF]/80' : 'text-[#827992] dark:text-[#B4ABC7]'
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={listboxId}
          className={cn(
            'absolute z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border shadow-[0_14px_40px_rgba(23,18,38,0.18)] overflow-hidden',
            align === 'right' ? 'right-0' : 'left-0',
            isMidnight
              ? 'bg-[#201936] border-[#C5B5FF]/22 text-white'
              : 'bg-white dark:bg-[#201936] border-[#201C36]/12 dark:border-[#C5B5FF]/18 text-[#201C36] dark:text-white'
          )}
        >
          {showSearch && (
            <div
              className={cn(
                'p-2.5 border-b',
                isMidnight
                  ? 'border-white/10 bg-[#171226]/70'
                  : 'border-[#201C36]/8 dark:border-[#C5B5FF]/12 bg-[#F4F5F9]/70 dark:bg-[#171226]/70'
              )}
            >
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-[#827992] dark:text-[#B4ABC7] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.nav.searchLanguagesPlaceholder}
                  aria-label={t.nav.searchLanguagesPlaceholder}
                  className={cn(
                    'w-full min-h-[36px] pl-8 pr-7 py-1.5 rounded-xl text-xs focus:outline-none border',
                    isMidnight
                      ? 'bg-[#201936] border-white/15 text-white placeholder:text-[#B4ABC7]/70 focus:border-[#C5B5FF]'
                      : 'bg-white dark:bg-[#201936] border-[#201C36]/10 dark:border-[#C5B5FF]/18 text-[#171226] dark:text-white placeholder:text-[#827992] focus:border-[#6850C5]'
                  )}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[#827992] hover:text-[#171226] dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div
            role="listbox"
            aria-label={ariaLabel || t.nav.switchLanguageAria}
            className="max-h-72 overflow-y-auto p-1.5 space-y-0.5"
          >
            {filteredLanguages.length === 0 ? (
              <p className="py-5 px-3 text-center text-xs text-[#827992] dark:text-[#B4ABC7]">
                {t.nav.noLanguagesFound}
              </p>
            ) : (
              filteredLanguages.map((lang) => {
                const selected = lang.code === value;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    data-lang-option={lang.code}
                    lang={lang.htmlLang}
                    onClick={() => handleSelect(lang.code)}
                    className={cn(
                      'w-full min-h-[42px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-3 transition-colors cursor-pointer',
                      selected
                        ? isMidnight
                          ? 'bg-[#6850C5]/35 text-white'
                          : 'bg-[#ECE7FF] dark:bg-[#6850C5]/30 text-[#4B369E] dark:text-[#C5B5FF]'
                        : isMidnight
                          ? 'text-[#EAE4FA] hover:bg-white/8'
                          : 'text-[#201C36] dark:text-[#EAE4FA] hover:bg-[#F4F5F9] dark:hover:bg-white/6'
                    )}
                  >
                    <div className="min-w-0">
                      <span
                        className={cn(
                          'block text-sm font-semibold leading-snug',
                          SCRIPT_FONT_CLASS[lang.code]
                        )}
                      >
                        {lang.nativeName}
                      </span>
                      <span
                        className={cn(
                          'block text-[11px]',
                          isMidnight ? 'text-[#C5B5FF]/75' : 'text-[#827992] dark:text-[#B4ABC7]'
                        )}
                      >
                        {lang.englishName}
                      </span>
                    </div>
                    {selected && (
                      <Check
                        className={cn(
                          'w-4 h-4 shrink-0',
                          isMidnight ? 'text-[#C5B5FF]' : 'text-[#6850C5] dark:text-[#C5B5FF]'
                        )}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
