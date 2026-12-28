import React, { useState } from 'react';
import { BookOpen, CheckCircle2, Clock, Lock, Navigation, Play, ScrollText, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  RAMAYANA_BOOK_BY_ID,
  RAMAYANA_BOOKS,
  type RamayanaBookId,
} from '../shared/ramayanaBooks';

interface BooksModalProps {
  selectedBookId: RamayanaBookId;
  activeGuidedMissionId?: string | null;
  astrasUnlockedCount?: number;
  onSelectBook: (id: RamayanaBookId) => void;
  onStartSelectedBook: (id: RamayanaBookId) => void;
  onSelectMission: (bookId: RamayanaBookId, missionId: string) => void;
  onClose: () => void;
}

export const BooksModal: React.FC<BooksModalProps> = React.memo(
  ({
    selectedBookId,
    activeGuidedMissionId,
    astrasUnlockedCount = 0,
    onSelectBook,
    onStartSelectedBook,
    onSelectMission,
    onClose,
  }) => {
    const { t } = useLanguage();
    const [focusedId, setFocusedId] = useState<RamayanaBookId>(selectedBookId);
    const activeBook = RAMAYANA_BOOK_BY_ID[focusedId];
    const activeBookText = t.bookTexts[activeBook.id];

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.booksTitle}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/68 p-3 sm:p-5"
      >
        <div className="w-full max-w-[780px] max-h-[90vh] flex flex-col overflow-hidden rounded-xl border border-amber-300/45 bg-[#0D1016]/97 shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-amber-200/15 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 items-center justify-center rounded-md border border-amber-300/50 bg-amber-400/15 shrink-0">
                <BookOpen className="h-4 w-4 text-amber-300" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-[#FAF3E3] leading-tight truncate">
                  {t.booksTitle}
                </h2>
                <p className="text-[11px] text-[#C9C1B2] truncate">
                  {t.booksSubtitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-amber-200/20 bg-[#151A24] text-[#DFD7C8] hover:border-amber-300/60 cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Two-Column Books List & Selected Book Details */}
          <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 md:grid-cols-[290px_1fr]">
            {/* Left: All Sacred Kandas */}
            <div className="border-b md:border-b-0 md:border-r border-amber-200/15 p-3 space-y-1.5">
              {RAMAYANA_BOOKS.map((book) => {
                const isFocused = book.id === focusedId;
                const isSelected = book.id === selectedBookId;
                const bText = t.bookTexts[book.id];
                return (
                  <button
                    key={book.id}
                    type="button"
                    onClick={() => setFocusedId(book.id)}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                      isFocused
                        ? 'bg-[#191D28]'
                        : 'border-white/10 bg-[#12161F]/70 hover:border-amber-300/35'
                    }`}
                    style={
                      isFocused
                        ? {
                            borderColor: book.accentHex,
                            backgroundColor: book.bgTintHex,
                          }
                        : undefined
                    }
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded font-display text-xs font-bold shrink-0"
                        style={{
                          color: book.accentHex,
                          backgroundColor: `${book.accentHex}1F`,
                          border: `1px solid ${book.accentHex}55`,
                        }}
                      >
                        {book.romanNumeral}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FAF3E3] truncate">
                          <span className="truncate">{bText?.title ?? book.englishTitle}</span>
                        </div>
                        <div className="text-[10px] text-[#C9C1B2] truncate">
                          {book.sanskritName}
                        </div>
                      </div>
                    </div>

                    {book.playable ? (
                      <span className="rounded bg-emerald-500/20 border border-emerald-400/50 px-1.5 py-0.5 text-[8.5px] font-semibold text-emerald-200 shrink-0">
                        {isSelected ? t.active : t.playable}
                      </span>
                    ) : (
                      <span className="rounded bg-amber-500/12 border border-amber-300/30 px-1.5 py-0.5 text-[8.5px] font-medium text-amber-200/85 shrink-0">
                        {isSelected ? t.queued : t.soon}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Right: Focused Book Overview & Selectable Mission Slots */}
            <div className="p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0D1016]"
                      style={{ backgroundColor: activeBook.accentHex }}
                    >
                      {activeBook.romanNumeral}
                    </span>
                    <span className="text-xs font-medium text-[#D8CEBC]">
                      {activeBook.sanskritName}
                    </span>
                    {activeBook.playable ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        {t.playableNow}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-200">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {t.comingSoon}
                      </span>
                    )}
                  </div>

                  <h3 className="font-display text-2xl font-bold text-[#FAF3E3]">
                    {activeBookText?.title ?? activeBook.englishTitle}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#CFC6B6]">
                    {activeBookText?.tagline ?? activeBook.tagline}
                  </p>
                </div>

                {/* Clickable Missions List — Selecting any mission activates full 3D pathfinding */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-amber-200">
                    <span className="inline-flex items-center gap-1.5">
                      <ScrollText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.chaptersAndMissions}</span>
                    </span>
                    <span className="font-mono-tabular text-[#C9C1B2]">
                      {activeBook.missions.length}{' '}
                      {activeBook.missions.length === 1
                        ? t.missionSingular
                        : t.missionPlural}
                    </span>
                  </div>

                  {activeBook.missions.length > 0 ? (
                    <div className="space-y-1.5">
                      {activeBook.missions.map((m, idx) => {
                        const mText = t.missionTexts[m.id];
                        const isGuided = activeGuidedMissionId === m.id;
                        const isAstraLocked = Boolean(m.requiresAllAstras && astrasUnlockedCount < 5);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            disabled={isAstraLocked}
                            onClick={() => {
                              if (isAstraLocked) return;
                              onSelectBook(activeBook.id);
                              onSelectMission(activeBook.id, m.id);
                            }}
                            className={`w-full text-left rounded-md border px-3 py-2 space-y-0.5 transition-colors ${
                              isAstraLocked
                                ? 'border-amber-200/15 bg-[#12141B]/75 opacity-70 cursor-not-allowed'
                                : isGuided
                                  ? 'border-amber-300 bg-amber-500/15 cursor-pointer'
                                  : 'border-amber-200/15 bg-[#141822] hover:border-amber-300/60 hover:bg-[#1B202E] cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#FAF3E3]">
                                {idx + 1}. {mText?.title ?? m.title}
                              </span>
                              {isAstraLocked ? (
                                <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 border border-amber-300/40 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-200 shrink-0">
                                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                  <span>{astrasUnlockedCount}/5 Astras</span>
                                </span>
                              ) : (
                                <span
                                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide shrink-0 ${
                                    isGuided
                                      ? 'bg-amber-400 text-[#0D1016]'
                                      : 'bg-emerald-500/18 border border-emerald-400/45 text-emerald-200'
                                  }`}
                                >
                                  <Navigation className="h-2.5 w-2.5" aria-hidden="true" />
                                  <span>{isGuided ? t.tracking : t.trackMission}</span>
                                </span>
                              )}
                            </div>
                            <p className="text-[10.5px] leading-snug text-[#BDB4A3]">
                              {mText?.summary ?? m.summary}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      className="rounded-lg border border-dashed p-5 text-center space-y-1.5"
                      style={{
                        borderColor: `${activeBook.accentHex}55`,
                        backgroundColor: `${activeBook.bgTintHex}88`,
                      }}
                    >
                      <ScrollText
                        className="h-6 w-6 mx-auto opacity-85"
                        style={{ color: activeBook.accentHex }}
                        aria-hidden="true"
                      />
                      <p className="text-xs font-semibold text-[#FAF3E3]">
                        {activeBookText?.title ?? activeBook.englishTitle} · {t.missionSlotReady}
                      </p>
                      <p className="text-[11px] leading-relaxed text-[#C9C1B2]">
                        {t.missionSlotDesc}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Footer */}
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-amber-200/15 pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md border border-amber-200/25 bg-[#151A24] px-4 py-2 text-xs font-medium text-[#DFD7C8] hover:border-amber-300/60 cursor-pointer"
                >
                  {t.close}
                </button>

                {activeBook.playable ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectBook(activeBook.id);
                      onStartSelectedBook(activeBook.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#D99B26] px-5 py-2 text-xs font-bold text-[#101319] hover:bg-[#E8AE3B] cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>
                      {t.enterBook} {activeBookText?.title ?? activeBook.englishTitle}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectBook(activeBook.id);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border px-4 py-2 text-xs font-semibold text-[#FAF3E3] hover:brightness-110 cursor-pointer"
                    style={{
                      borderColor: activeBook.accentHex,
                      backgroundColor: `${activeBook.accentHex}28`,
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {selectedBookId === activeBook.id
                        ? t.selectedForNext
                        : `${t.selectBook} ${activeBookText?.title ?? activeBook.englishTitle}`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
);
