import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ExternalLink, Heart, ShieldCheck, User, X } from 'lucide-react';
import {
  fetchPublishedShowcase,
  getLocalApplaudedSet,
  recordReaderApplause,
  type PublishedWork,
} from '../lib/publishedShowcase';

type PaperTheme = 'ivory' | 'sepia' | 'night';

const PAPER_STYLES: Record<PaperTheme, { bg: string; text: string; muted: string; border: string }> = {
  ivory: { bg: '#FFFDF9', text: '#241715', muted: '#6B5648', border: '#E2D4BE' },
  sepia: { bg: '#F4EBD9', text: '#35261A', muted: '#755B45', border: '#D7C5A5' },
  night: { bg: '#161112', text: '#F4ECE1', muted: '#B8A699', border: '#3A282B' },
};

function isImageUrl(url?: string | null): boolean {
  if (!url) return false;
  return /\.(jpe?g|png|webp|gif)(\?|#|$)/i.test(url);
}

function getTitleAndBody(work: PublishedWork): { title: string; body: string } {
  const raw = (work.edited_content || work.title_description || '').trim();
  const lines = raw.split(/\n+/);
  const title = lines[0]?.trim() || work.submission_type;
  const body = lines.length > 1 ? lines.slice(1).join('\n\n').trim() : raw;
  return { title, body };
}

export const FeaturedPiecesShowcase = React.memo(function FeaturedPiecesShowcase() {
  const [works, setWorks] = useState<PublishedWork[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [applauded, setApplauded] = useState<Set<string>>(() => getLocalApplaudedSet());
  const [activeWork, setActiveWork] = useState<PublishedWork | null>(null);

  // Distraction-free web reader controls
  const [paperTheme, setPaperTheme] = useState<PaperTheme>('ivory');
  const [fontSize, setFontSize] = useState<number>(17);
  const [readProgress, setReadProgress] = useState<number>(0);
  const readerScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    fetchPublishedShowcase()
      .then((list) => {
        if (active) setWorks(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    works.forEach((w) => {
      if (w.submission_type) set.add(w.submission_type);
    });
    return ['ALL', ...Array.from(set)];
  }, [works]);

  const filtered = useMemo(() => {
    if (categoryFilter === 'ALL') return works;
    return works.filter((w) => w.submission_type === categoryFilter);
  }, [categoryFilter, works]);

  const handleAppreciate = useCallback(async (refId: string) => {
    const res = await recordReaderApplause(refId);
    if (res.ok) {
      setApplauded((prev) => new Set(prev).add(refId));
      setWorks((prev) =>
        prev.map((w) =>
          w.reference_id === refId ? { ...w, applause_count: w.applause_count + 1 } : w
        )
      );
      setActiveWork((prev) =>
        prev && prev.reference_id === refId
          ? { ...prev, applause_count: prev.applause_count + 1 }
          : prev
      );
    }
  }, []);

  const handleReaderScroll = () => {
    const el = readerScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) {
      setReadProgress(100);
      return;
    }
    setReadProgress(Math.min(100, Math.round((el.scrollTop / maxScroll) * 100)));
  };

  if (loading || works.length === 0) return null;

  const activeStyle = PAPER_STYLES[paperTheme];
  const activeParsed = activeWork ? getTitleAndBody(activeWork) : null;
  const activeVisual = activeWork
    ? isImageUrl(activeWork.edited_file_url)
      ? activeWork.edited_file_url
      : isImageUrl(activeWork.content_file_1_url)
        ? activeWork.content_file_1_url
        : null
    : null;

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DECBB0] pb-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#9A7428]">
            CURATED WEB READER • EDITION I
          </div>
          <h2
            className="text-2xl sm:text-3xl font-bold text-[#5C0F1B] mt-1"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Read Featured Pieces
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                categoryFilter === cat
                  ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                  : 'bg-[#FFFDF9] text-[#5C0F1B] border-[#DECBB0] hover:border-[#C8A24A]'
              }`}
            >
              {cat === 'ALL' ? `All (${works.length})` : cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((work) => {
          const { title, body } = getTitleAndBody(work);
          const hasClapped = applauded.has(work.reference_id);
          return (
            <article
              key={work.reference_id}
              className="rounded-2xl bg-[#FFFDF9] border border-[#DECBB0] p-5 flex flex-col justify-between gap-4 shadow-xs hover:shadow-md transition"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FAF5EB] border border-[#DECBB0] text-[10.5px] font-bold text-[#9A7428]">
                    {work.submission_type}
                  </span>
                  <span className="font-mono text-[10.5px] text-[#7A5E4D]">
                    {work.reference_id}
                  </span>
                </div>

                <h3
                  className="text-lg font-bold text-[#5C0F1B] leading-snug cursor-pointer hover:underline"
                  style={{ fontFamily: "'Noto Serif Devanagari', 'Playfair Display', Georgia, serif" }}
                  onClick={() => {
                    setActiveWork(work);
                    setReadProgress(0);
                  }}
                >
                  {title}
                </h3>

                <p className="text-xs text-[#4A372F] line-clamp-3 leading-relaxed">{body}</p>
              </div>

              <div className="space-y-3 pt-3 border-t border-[#F0E6D6]">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <Link
                    to={`/author/${encodeURIComponent(work.author_slug)}`}
                    className="inline-flex items-center gap-1.5 font-bold text-[#5C0F1B] hover:underline truncate"
                  >
                    <User className="w-3.5 h-3.5 text-[#C8A24A] shrink-0" />
                    <span className="truncate">{work.full_name}</span>
                  </Link>
                  {work.semester_class && (
                    <span className="text-[11px] text-[#7A5E4D] shrink-0">
                      {work.semester_class}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveWork(work);
                      setReadProgress(0);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#5C0F1B] text-white text-xs font-bold hover:bg-[#470B14]"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Read Piece
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleAppreciate(work.reference_id)}
                    disabled={hasClapped}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                      hasClapped
                        ? 'bg-[#C8A24A]/20 text-[#5C0F1B] border-[#C8A24A]'
                        : 'bg-[#FAF5EB] text-[#5C0F1B] border-[#DECBB0] hover:border-[#C8A24A] active:scale-95'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${hasClapped ? 'fill-[#5C0F1B]' : ''}`} />
                    <span>{work.applause_count}</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Distraction-Free Web Reading Modal */}
      {activeWork && activeParsed && (
        <div
          className="fixed inset-0 z-[9150] flex flex-col"
          style={{ backgroundColor: activeStyle.bg, color: activeStyle.text }}
          role="dialog"
          aria-modal="true"
          aria-label={activeParsed.title}
        >
          {/* Reading Progress Bar */}
          <div className="h-1 w-full bg-black/10">
            <div
              className="h-full bg-[#C8A24A] transition-all duration-150"
              style={{ width: `${readProgress}%` }}
            />
          </div>

          {/* Reader Toolbar */}
          <header
            className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b"
            style={{ borderColor: activeStyle.border }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-bold uppercase tracking-wider text-[#C8A24A]">
                {activeWork.submission_type}
              </span>
              <span style={{ color: activeStyle.muted }} className="text-xs truncate">
                • {activeWork.full_name}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Font size */}
              <div
                className="inline-flex items-center rounded-xl border px-1 py-0.5 text-xs font-bold"
                style={{ borderColor: activeStyle.border }}
              >
                <button
                  type="button"
                  onClick={() => setFontSize((s) => Math.max(14, s - 1))}
                  className="px-2 py-1"
                  aria-label="Decrease font size"
                >
                  A-
                </button>
                <span className="px-1.5 font-mono text-[11px]">{fontSize}px</span>
                <button
                  type="button"
                  onClick={() => setFontSize((s) => Math.min(24, s + 1))}
                  className="px-2 py-1"
                  aria-label="Increase font size"
                >
                  A+
                </button>
              </div>

              {/* Paper Theme Switcher */}
              <div
                className="inline-flex rounded-xl border p-0.5 text-[11px] font-bold"
                style={{ borderColor: activeStyle.border }}
              >
                {(
                  [
                    ['ivory', 'Ivory'],
                    ['sepia', 'Sepia'],
                    ['night', 'Night Ink'],
                  ] as const
                ).map(([t, label]) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPaperTheme(t)}
                    className={`px-2.5 py-1 rounded-lg ${
                      paperTheme === t ? 'bg-[#5C0F1B] text-white' : ''
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setActiveWork(null)}
                className="p-2 rounded-xl border"
                style={{ borderColor: activeStyle.border }}
                aria-label="Close Reader"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Article Body */}
          <div
            ref={readerScrollRef}
            onScroll={handleReaderScroll}
            className="flex-1 overflow-y-auto px-4 sm:px-6 py-8 sm:py-12"
          >
            <div className="max-w-2xl mx-auto space-y-6">
              <div className="space-y-3 pb-5 border-b" style={{ borderColor: activeStyle.border }}>
                <h1
                  className="text-2xl sm:text-4xl font-bold leading-tight"
                  style={{ fontFamily: "'Noto Serif Devanagari', 'Playfair Display', Georgia, serif" }}
                >
                  {activeParsed.title}
                </h1>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/author/${encodeURIComponent(activeWork.author_slug)}`}
                      className="inline-flex items-center gap-1 font-bold underline"
                    >
                      <User className="w-3.5 h-3.5 text-[#C8A24A]" />
                      {activeWork.full_name}
                    </Link>
                    {activeWork.designation && (
                      <span style={{ color: activeStyle.muted }}>• {activeWork.designation}</span>
                    )}
                    {activeWork.semester_class && (
                      <span style={{ color: activeStyle.muted }}>• {activeWork.semester_class}</span>
                    )}
                  </div>

                  <Link
                    to={`/verify/${encodeURIComponent(activeWork.reference_id)}`}
                    className="inline-flex items-center gap-1 font-bold text-[#C8A24A] hover:underline"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verify E-Certificate
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>

              {activeVisual && (
                <img
                  src={activeVisual}
                  alt={activeParsed.title}
                  className="w-full rounded-2xl border shadow-md max-h-[540px] object-contain"
                  style={{ borderColor: activeStyle.border }}
                />
              )}

              <div
                className="whitespace-pre-wrap leading-relaxed"
                style={{
                  fontFamily: "'Noto Serif Devanagari', Georgia, serif",
                  fontSize: `${fontSize}px`,
                  lineHeight: 1.8,
                }}
              >
                {activeParsed.body}
              </div>

              {/* Reader Appreciation Footer */}
              <div
                className="pt-8 mt-8 border-t flex flex-wrap items-center justify-between gap-4"
                style={{ borderColor: activeStyle.border }}
              >
                <span className="text-xs" style={{ color: activeStyle.muted }}>
                  Enjoyed this work? Support the contributor for the Reader&apos;s Choice Award.
                </span>
                <button
                  type="button"
                  onClick={() => void handleAppreciate(activeWork.reference_id)}
                  disabled={applauded.has(activeWork.reference_id)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#5C0F1B] text-[#F4D993] text-xs font-bold border border-[#C8A24A]"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      applauded.has(activeWork.reference_id) ? 'fill-[#F4D993]' : ''
                    }`}
                  />
                  <span>
                    {applauded.has(activeWork.reference_id) ? 'Appreciated' : 'Appreciate / Vote'} (
                    {activeWork.applause_count})
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
});

export default FeaturedPiecesShowcase;
