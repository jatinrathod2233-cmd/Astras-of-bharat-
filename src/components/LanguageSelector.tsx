import React, { useState } from 'react';
import { Globe } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { LANGUAGE_OPTIONS, type AppLanguage } from '../i18n/translations';

interface LanguageSelectorProps {
  variant?: 'inline' | 'compact-dropdown';
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = React.memo(
  ({ variant = 'inline' }) => {
    const { language, setLanguage, t } = useLanguage();
    const [open, setOpen] = useState(false);
    const activeOpt =
      LANGUAGE_OPTIONS.find((l) => l.code === language) ?? LANGUAGE_OPTIONS[0];

    if (variant === 'compact-dropdown') {
      return (
        <div className="relative flex flex-col items-end">
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-label={`${t.language}: ${activeOpt.nativeLabel}`}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-amber-300/35 bg-[#0D1016]/85 px-2 text-[10px] font-semibold text-[#F7F1E3] hover:border-amber-300/75 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Globe className="h-3 w-3 text-amber-300 shrink-0" aria-hidden="true" />
            <span>{activeOpt.shortLabel}</span>
          </button>

          {open && (
            <div className="mt-1 w-32 overflow-hidden rounded-md border border-amber-300/45 bg-[#0D1016]/96 shadow-xl z-40">
              {LANGUAGE_OPTIONS.map((opt) => {
                const selected = opt.code === language;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => {
                      setLanguage(opt.code as AppLanguage);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] text-left cursor-pointer transition-colors ${
                      selected
                        ? 'bg-amber-400/20 text-amber-200 font-semibold'
                        : 'text-[#EAE2D2] hover:bg-white/10'
                    }`}
                  >
                    <span>{opt.nativeLabel}</span>
                    <span className="text-[9px] opacity-65">{opt.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#CFC6B6] mr-1">
          <Globe className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          <span>{t.language}:</span>
        </span>
        <div className="flex flex-wrap gap-1">
          {LANGUAGE_OPTIONS.map((opt) => {
            const selected = opt.code === language;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLanguage(opt.code)}
                className={`rounded border px-2 py-1 text-[10.5px] font-medium cursor-pointer transition-colors ${
                  selected
                    ? 'border-amber-300 bg-[#D99B26] text-[#101319] font-semibold'
                    : 'border-amber-200/20 bg-[#151A24] text-[#DFD7C8] hover:border-amber-300/60'
                }`}
              >
                {opt.nativeLabel}
              </button>
            );
          })}
        </div>
      </div>
    );
  }
);

LanguageSelector.displayName = 'LanguageSelector';
