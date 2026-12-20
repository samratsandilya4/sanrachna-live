import { useEffect, useState } from 'react';
import { BookOpen, Download, ExternalLink } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  FALLBACK_EDITION_ONE,
  formatEditionBadge,
  getEditionStatusLabel,
  type MagazineEditionRow,
} from '../lib/magazineEditions';
import { isSafeExternalResourceUrl } from '../lib/utils';

interface EditionsArchiveSectionProps {
  isDarkMode?: boolean;
  publishedPdfUrl?: string;
  publishedCoverUrl?: string;
  isEditionOnePublished?: boolean;
}

export default function EditionsArchiveSection({
  isDarkMode = false,
  publishedPdfUrl = '',
  publishedCoverUrl = '',
  isEditionOnePublished = false,
}: EditionsArchiveSectionProps) {
  const [editions, setEditions] = useState<MagazineEditionRow[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const loadEditions = async () => {
      try {
        const { data, error } = await supabase
          .from('magazine_editions')
          .select('*')
          .order('display_order', { ascending: true })
          .order('edition_number', { ascending: false });
        if (!active) return;
        if (!error && Array.isArray(data) && data.length > 0) {
          setEditions(data as MagazineEditionRow[]);
        } else {
          setEditions([]);
        }
      } catch {
        if (active) setEditions([]);
      } finally {
        if (active) setLoaded(true);
      }
    };

    void loadEditions();
    return () => {
      active = false;
    };
  }, []);

  const displayEditions: MagazineEditionRow[] =
    editions.length > 0
      ? editions
      : [
          {
            ...FALLBACK_EDITION_ONE,
            id: 'fallback-edition-1',
            cover_image_url:
              publishedCoverUrl && isSafeExternalResourceUrl(publishedCoverUrl)
                ? publishedCoverUrl
                : FALLBACK_EDITION_ONE.cover_image_url,
            pdf_url:
              isEditionOnePublished && publishedPdfUrl && isSafeExternalResourceUrl(publishedPdfUrl)
                ? publishedPdfUrl
                : null,
            status: isEditionOnePublished ? 'current' : 'current',
          },
        ];

  const surface = isDarkMode ? '#141110' : '#FFFDF9';
  const border = isDarkMode ? 'rgba(200, 162, 74, 0.25)' : 'rgba(92, 15, 27, 0.14)';
  const textMain = isDarkMode ? '#FAF4EB' : '#1E1916';
  const textSub = isDarkMode ? '#B8ACA0' : '#5C5248';
  const accent = isDarkMode ? '#E5C158' : '#5C0F1B';
  const gold = '#C8A24A';

  return (
    <section
      id="editions-archive"
      aria-labelledby="editions-archive-title"
      style={{
        width: '100%',
        maxWidth: '1160px',
        margin: '0 auto',
        padding: 'clamp(44px, 6vw, 76px) clamp(18px, 4vw, 32px)',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ textAlign: 'center', marginBottom: 'clamp(28px, 4vw, 44px)' }}>
        <p
          style={{
            margin: '0 0 8px',
            fontSize: '10.5px',
            fontWeight: 800,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: accent,
          }}
        >
          THE ARCHIVE • SANRACHNA VOLUMES
        </p>
        <h2
          id="editions-archive-title"
          style={{
            fontFamily: "'Playfair Display', Georgia, serif",
            fontSize: 'clamp(28px, 4.4vw, 42px)',
            fontWeight: 700,
            margin: '0 0 10px',
            color: textMain,
            lineHeight: 1.15,
          }}
        >
          Editions &amp; Archive
        </h2>
        <p
          style={{
            margin: '0 auto',
            maxWidth: '580px',
            fontSize: '14.5px',
            lineHeight: 1.65,
            color: textSub,
          }}
        >
          Browse past, current, and upcoming collectors’ editions published by Government Engineering College, Godda.
        </p>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            displayEditions.length === 1
              ? 'minmax(0, 820px)'
              : 'repeat(auto-fit, minmax(290px, 1fr))',
          justifyContent: 'center',
          gap: '22px',
          opacity: loaded ? 1 : 0.92,
          transition: 'opacity 220ms ease',
        }}
      >
        {displayEditions.map((edition) => {
          const coverSrc =
            edition.cover_image_url && isSafeExternalResourceUrl(edition.cover_image_url)
              ? edition.cover_image_url
              : '';
          const pdfHref =
            edition.pdf_url && isSafeExternalResourceUrl(edition.pdf_url)
              ? edition.pdf_url
              : '';
          const flipbookHref =
            edition.flipbook_url && isSafeExternalResourceUrl(edition.flipbook_url)
              ? edition.flipbook_url
              : '';
          const isSingle = displayEditions.length === 1;

          return (
            <article
              key={edition.id}
              style={{
                background: surface,
                border: `1px solid ${edition.is_featured ? gold : border}`,
                borderRadius: '20px',
                overflow: 'hidden',
                display: isSingle ? 'grid' : 'flex',
                gridTemplateColumns: isSingle ? 'repeat(auto-fit, minmax(240px, 1fr))' : undefined,
                flexDirection: isSingle ? undefined : 'column',
                boxShadow: isDarkMode
                  ? '0 18px 40px rgba(0, 0, 0, 0.32)'
                  : '0 16px 38px rgba(92, 15, 27, 0.06)',
              }}
            >
              <div
                style={{
                  background: isDarkMode ? '#1E1816' : '#F4E9D2',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: isSingle ? '280px' : '240px',
                  maxHeight: isSingle ? '380px' : '280px',
                  overflow: 'hidden',
                  position: 'relative',
                }}
              >
                {coverSrc ? (
                  <img
                    src={coverSrc}
                    alt={`${edition.title} cover`}
                    loading="lazy"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      padding: '28px',
                      textAlign: 'center',
                      color: '#5C0F1B',
                      fontFamily: "'Cinzel', Georgia, serif",
                    }}
                  >
                    <BookOpen size={30} style={{ color: gold, marginBottom: '10px' }} />
                    <div style={{ fontSize: '18px', fontWeight: 800 }}>
                      {formatEditionBadge(edition.edition_number)}
                    </div>
                    <div style={{ fontSize: '11px', letterSpacing: '0.18em', marginTop: '4px' }}>
                      {edition.release_year}
                    </div>
                  </div>
                )}
              </div>

              <div
                style={{
                  padding: 'clamp(20px, 3vw, 28px)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '14px',
                  flex: 1,
                }}
              >
                <div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '10px' }}>
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        letterSpacing: '0.16em',
                        color: accent,
                        fontFamily: 'monospace',
                      }}
                    >
                      {formatEditionBadge(edition.edition_number)} • {edition.release_year}
                    </span>
                    <span
                      style={{
                        fontSize: '9.5px',
                        fontWeight: 800,
                        letterSpacing: '0.12em',
                        padding: '3px 9px',
                        borderRadius: '999px',
                        border: `1px solid ${edition.status === 'current' ? 'rgba(21,128,61,0.4)' : border}`,
                        color:
                          edition.status === 'current'
                            ? '#15803D'
                            : edition.status === 'upcoming'
                              ? '#9A7428'
                              : textSub,
                      }}
                    >
                      {getEditionStatusLabel(edition.status)}
                    </span>
                  </div>

                  <h3
                    style={{
                      fontFamily: "'Playfair Display', Georgia, serif",
                      fontSize: isSingle ? 'clamp(22px, 3vw, 28px)' : '21px',
                      fontWeight: 700,
                      margin: '0 0 6px',
                      color: textMain,
                      lineHeight: 1.25,
                    }}
                  >
                    {edition.title}
                  </h3>

                  {edition.theme_subtitle && (
                    <p
                      style={{
                        margin: '0 0 10px',
                        fontSize: '13px',
                        fontWeight: 600,
                        fontStyle: 'italic',
                        color: gold,
                      }}
                    >
                      {edition.theme_subtitle}
                    </p>
                  )}

                  {edition.description && (
                    <p
                      style={{
                        margin: 0,
                        fontSize: '13.5px',
                        lineHeight: 1.65,
                        color: textSub,
                      }}
                    >
                      {edition.description}
                    </p>
                  )}
                </div>

                {(flipbookHref || pdfHref) && (
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', paddingTop: '6px' }}>
                    {flipbookHref && (
                      <a
                        href={flipbookHref}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '7px',
                          padding: '9px 16px',
                          borderRadius: '999px',
                          background: '#5C0F1B',
                          color: '#FFFDF9',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          letterSpacing: '0.08em',
                          textTransform: 'uppercase',
                          textDecoration: 'none',
                          border: '1px solid #C8A24A',
                        }}
                      >
                        <ExternalLink size={13} />
                        <span>Read Online</span>
                      </a>
                    )}
                    {pdfHref && (
                      <a
                        href={pdfHref}
                        target="_blank"
                        rel="noreferrer"
                        download
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '7px',
                          padding: '9px 16px',
                          borderRadius: '999px',
                          background: flipbookHref ? 'transparent' : '#5C0F1B',
                          color: flipbookHref ? accent : '#FFFDF9',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          letterSpacing: '0.08em',
                          textTransform: 'uppercase',
                          textDecoration: 'none',
                          border: `1px solid ${gold}`,
                        }}
                      >
                        <Download size={13} />
                        <span>Download PDF</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
