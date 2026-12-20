import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, BookOpen, Check, Copy, Loader2, ShieldCheck, User } from 'lucide-react';
import { fetchPublishedShowcase, type PublishedWork } from '../lib/publishedShowcase';

export default function AuthorProfilePage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [works, setWorks] = useState<PublishedWork[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetchPublishedShowcase()
      .then((all) => {
        if (active) setWorks(all);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const authorWorks = useMemo(
    () => works.filter((w) => w.author_slug === decodeURIComponent(slug).toLowerCase()),
    [slug, works]
  );

  const primary = authorWorks[0] || null;

  const handleCopyProfile = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-[#F5EFE4] text-[#241715] px-4 sm:px-6 py-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/editions"
            className="text-xs font-bold text-[#5C0F1B] hover:underline"
          >
            &larr; Back to Editions &amp; Featured Works
          </Link>
          <button
            type="button"
            onClick={() => void handleCopyProfile()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FFFDF9] border border-[#DECBB0] text-xs font-bold text-[#5C0F1B] hover:border-[#C8A24A]"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Profile Link Copied' : 'Copy Profile Link'}
          </button>
        </div>

        {loading ? (
          <div className="rounded-3xl bg-[#FFFDF9] border border-[#DECBB0] p-12 flex flex-col items-center gap-2 text-sm text-[#6B5648]">
            <Loader2 className="w-6 h-6 animate-spin text-[#5C0F1B]" />
            <span>Loading Author Archive...</span>
          </div>
        ) : !primary ? (
          <div className="rounded-3xl bg-[#FFFDF9] border border-[#DECBB0] p-10 text-center space-y-3">
            <User className="w-10 h-10 text-[#C8A24A] mx-auto" />
            <h1 className="text-xl font-bold text-[#5C0F1B]">Author Archive Not Found</h1>
            <p className="text-xs text-[#6B5648]">
              No published Sanrachna works match this contributor profile yet.
            </p>
            <Link
              to="/editions"
              className="inline-block px-4 py-2 rounded-xl bg-[#5C0F1B] text-white text-xs font-bold"
            >
              Browse Published Works
            </Link>
          </div>
        ) : (
          <>
            {/* Institutional Author Header */}
            <header className="rounded-3xl bg-[#FFFDF9] border border-[#DECBB0] shadow-md p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF5EB] border border-[#C8A24A]/70 text-[11px] font-bold text-[#9A7428]">
                  <Award className="w-3.5 h-3.5" />
                  Sanrachna Published Contributor
                </div>
                <h1
                  className="text-2xl sm:text-4xl font-bold text-[#5C0F1B]"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  {primary.full_name}
                </h1>
                <div className="text-xs sm:text-sm font-medium text-[#6B5648]">
                  {primary.designation || 'Contributor'}
                  {primary.semester_class ? ` • ${primary.semester_class}` : ''} • Government
                  Engineering College, Godda
                </div>
              </div>

              <div className="px-5 py-3 rounded-2xl bg-[#5C0F1B] text-[#FFFDF9] text-center">
                <div className="text-2xl font-bold text-[#F4D993]">{authorWorks.length}</div>
                <div className="text-[10px] font-bold uppercase tracking-wider">
                  Published {authorWorks.length === 1 ? 'Work' : 'Works'}
                </div>
              </div>
            </header>

            {/* Published Works List */}
            <div className="space-y-4">
              {authorWorks.map((work) => {
                const raw = (work.edited_content || work.title_description || '').trim();
                const lines = raw.split(/\n+/);
                const title = lines[0]?.trim() || work.submission_type;
                const excerpt = lines.length > 1 ? lines.slice(1).join(' ') : raw;

                return (
                  <article
                    key={work.reference_id}
                    className="rounded-2xl bg-[#FFFDF9] border border-[#DECBB0] p-5 sm:p-6 space-y-3 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FAF5EB] border border-[#DECBB0] text-[11px] font-bold text-[#9A7428]">
                        {work.submission_type}
                      </span>
                      <span className="font-mono text-xs text-[#7A5E4D]">{work.reference_id}</span>
                    </div>

                    <h2
                      className="text-xl font-bold text-[#5C0F1B]"
                      style={{ fontFamily: "'Noto Serif Devanagari', 'Playfair Display', Georgia, serif" }}
                    >
                      {title}
                    </h2>

                    <p className="text-xs sm:text-sm text-[#4A372F] line-clamp-3 leading-relaxed">
                      {excerpt}
                    </p>

                    <div className="pt-2 flex flex-wrap gap-2">
                      <Link
                        to="/editions"
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#5C0F1B] text-white text-xs font-bold hover:bg-[#470B14]"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        Read Work
                      </Link>
                      <Link
                        to={`/verify/${encodeURIComponent(work.reference_id)}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#C8A24A] bg-[#FAF5EB] text-[#5C0F1B] text-xs font-bold"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verify E-Certificate
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
