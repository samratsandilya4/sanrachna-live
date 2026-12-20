import React, { useRef, useState } from 'react';
import { Check, Copy, Download, Instagram, Loader2, Share2, X } from 'lucide-react';
import { downloadElementAsPng } from '../studio/creative/creativeExport';
import { ProceduralBackdrop } from '../studio/creative/ProceduralBackdrop';
import { DEFAULT_ART_DIRECTION } from '../studio/creative/creativeExport';

interface PublishedShareCardModalProps {
  open: boolean;
  onClose: () => void;
  referenceId: string;
  contributorName: string;
  workTitle: string;
  category: string;
  status: string;
}

export const PublishedShareCardModal = React.memo(function PublishedShareCardModal({
  open,
  onClose,
  referenceId,
  contributorName,
  workTitle,
  category,
  status,
}: PublishedShareCardModalProps) {
  const [format, setFormat] = useState<'story' | 'feed'>('feed');
  const [downloading, setDownloading] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);

  const storyRef = useRef<HTMLDivElement | null>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);

  if (!open) return null;

  const dims = format === 'story' ? { w: 1080, h: 1920 } : { w: 1080, h: 1350 };
  const scale = format === 'story' ? 0.24 : 0.31;

  const readyCaption = `Honoured to share that my ${category} piece "${workTitle}" has been ${status} in संRACHNA — Edition I: The Zero (2026), the Official Annual Magazine of Government Engineering College, Godda!\n\nVerify my official credential: https://sanrachna-live.vercel.app/verify/${encodeURIComponent(
    referenceId
  )}\n\n#Sanrachna #GECGodda #TheZero #Shunya #CampusMagazine`;

  const handleDownload = async () => {
    const node = format === 'story' ? storyRef.current : feedRef.current;
    if (!node || downloading) return;
    setDownloading(true);
    try {
      await downloadElementAsPng(
        node,
        `sanrachna-share-${referenceId}-${format}.png`,
        dims.w,
        dims.h,
        1
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(readyCaption);
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 1800);
    } catch {
      // ignore
    }
  };

  const renderCard = (fmt: 'story' | 'feed', refObj: React.RefObject<HTMLDivElement | null>) => {
    const w = 1080;
    const h = fmt === 'story' ? 1920 : 1350;
    const isStory = fmt === 'story';
    return (
      <div
        ref={refObj}
        style={{
          position: 'relative',
          width: `${w}px`,
          height: `${h}px`,
          backgroundColor: '#FBF7EE',
          color: '#241715',
          padding: isStory ? '110px 84px' : '78px 78px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        <ProceduralBackdrop
          artDirection={DEFAULT_ART_DIRECTION}
          opacity={0.35}
          width={w}
          height={h}
        />

        <div
          style={{
            position: 'absolute',
            inset: isStory ? '44px' : '32px',
            border: '2.5px solid #C8A24A',
            pointerEvents: 'none',
            zIndex: 1,
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: isStory ? '56px' : '42px',
            border: '1px solid rgba(92, 15, 27, 0.28)',
            pointerEvents: 'none',
            zIndex: 1,
          }}
        />

        <div
          style={{
            position: 'relative',
            zIndex: 2,
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          {/* Top Institutional Crest Row */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <img
              src="/gec-godda-logo.png"
              alt="GEC Godda"
              style={{ width: '92px', height: '92px', objectFit: 'contain' }}
            />
            <div style={{ textAlign: 'center' }}>
              <div
                style={{
                  fontSize: '20px',
                  fontWeight: 800,
                  letterSpacing: '3px',
                  color: '#9A7428',
                  textTransform: 'uppercase',
                }}
              >
                FEATURED IN संRACHNA
              </div>
              <div
                style={{
                  fontSize: '18px',
                  fontWeight: 700,
                  letterSpacing: '2px',
                  color: '#5C0F1B',
                  marginTop: '6px',
                }}
              >
                EDITION I: THE ZERO (2026)
              </div>
            </div>
            <img
              src="/sanrachna-official-logo.png"
              alt="Sanrachna"
              style={{ width: '92px', height: '92px', objectFit: 'contain' }}
            />
          </div>

          {/* Center Spotlight */}
          <div style={{ textAlign: 'center', padding: '36px 20px' }}>
            <span
              style={{
                display: 'inline-block',
                padding: '10px 26px',
                borderRadius: '999px',
                backgroundColor: '#5C0F1B',
                color: '#F4D993',
                fontSize: '20px',
                fontWeight: 700,
                letterSpacing: '2.5px',
                textTransform: 'uppercase',
                marginBottom: '32px',
              }}
            >
              {category}
            </span>

            <h2
              style={{
                fontFamily: "'Noto Serif Devanagari', 'Playfair Display', Georgia, serif",
                fontSize: isStory ? '62px' : '54px',
                fontWeight: 700,
                color: '#5C0F1B',
                lineHeight: 1.22,
                margin: '0 0 32px 0',
              }}
            >
              &ldquo;{workTitle}&rdquo;
            </h2>

            <div
              style={{
                width: '220px',
                height: '2px',
                backgroundColor: '#C8A24A',
                margin: '0 auto 30px',
              }}
            />

            <div
              style={{
                fontFamily: "'Playfair Display', Georgia, serif",
                fontSize: '42px',
                fontWeight: 700,
                color: '#241715',
              }}
            >
              {contributorName}
            </div>
            <div style={{ fontSize: '22px', color: '#6B5648', marginTop: '8px' }}>
              Government Engineering College, Godda
            </div>
          </div>

          {/* Verified Footer */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: '24px',
              borderTop: '1.5px solid rgba(200, 162, 74, 0.6)',
            }}
          >
            <div
              style={{
                fontFamily: 'monospace',
                fontSize: '22px',
                fontWeight: 700,
                color: '#5C0F1B',
              }}
            >
              VERIFIED ID: {referenceId}
            </div>
            <div
              style={{
                fontSize: '20px',
                fontWeight: 700,
                color: '#9A7428',
              }}
            >
              sanrachna-live.vercel.app
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[9200] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Published in Sanrachna Share Card"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-3xl bg-[#FFFDF9] border border-[#DECBB0] shadow-2xl p-5 sm:p-6 space-y-4 text-[#241715] max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E6DAC6] pb-3">
          <div className="flex items-center gap-2">
            <Share2 className="w-5 h-5 text-[#5C0F1B]" />
            <div>
              <h3 className="text-base font-bold text-[#5C0F1B]">
                &ldquo;Published in Sanrachna&rdquo; Share Card
              </h3>
              <p className="text-xs text-[#7A5E4D]">
                Download your official Instagram Story or LinkedIn/Feed graphic
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#7A5E4D] hover:text-[#5C0F1B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setFormat('feed')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                format === 'feed'
                  ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                  : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
              }`}
            >
              <Instagram className="w-3.5 h-3.5" />
              LinkedIn / Insta Feed (4:5)
            </button>
            <button
              type="button"
              onClick={() => setFormat('story')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                format === 'story'
                  ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                  : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
              }`}
            >
              <Instagram className="w-3.5 h-3.5" />
              Instagram Story (9:16)
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopyCaption()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DECBB0] bg-white text-xs font-bold text-[#5C0F1B]"
            >
              {copiedCaption ? (
                <Check className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedCaption ? 'Copied Caption' : 'Copy Ready Caption'}
            </button>
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#5C0F1B] text-white text-xs font-bold hover:bg-[#470B14] disabled:opacity-55"
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              Download PNG
            </button>
          </div>
        </div>

        {/* Scaled Preview */}
        <div className="flex justify-center bg-[#E9DFCF] rounded-2xl p-4 border border-[#D8C8AE]">
          <div
            style={{
              width: `${Math.round(dims.w * scale)}px`,
              height: `${Math.round(dims.h * scale)}px`,
              overflow: 'hidden',
              boxShadow: '0 12px 32px rgba(45, 22, 16, 0.16)',
            }}
          >
            <div
              style={{
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
                width: `${dims.w}px`,
                height: `${dims.h}px`,
              }}
            >
              {renderCard(format, { current: null })}
            </div>
          </div>
        </div>

        {/* Hidden Full-Res Export Nodes */}
        <div
          aria-hidden="true"
          style={{ position: 'fixed', left: '-20000px', top: 0, pointerEvents: 'none' }}
        >
          {renderCard('feed', feedRef)}
          {renderCard('story', storyRef)}
        </div>
      </div>
    </div>
  );
});

export default PublishedShareCardModal;
