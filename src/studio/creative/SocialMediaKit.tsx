import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Instagram,
  Layers,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import type { SubmissionRow } from '../types';
import { supabase } from '../../lib/supabase';
import { SamLogo } from '../../components/SamLogo';
import { ProceduralBackdrop } from './ProceduralBackdrop';
import {
  DEFAULT_ART_DIRECTION,
  downloadElementAsPng,
  type ArtDirection,
} from './creativeExport';

type SocialFormat = 'feed' | 'story' | 'square';
type SocialLang = 'hinglish' | 'english' | 'hindi';

interface SocialKitData {
  hookHeadline: string;
  pullQuote: string;
  instaCaption: string;
  hashtags: string[];
  reelScript: {
    hook0to3s: string;
    visuals3to15s: string;
    cta15to20s: string;
  };
  linkedinPost: string;
}

const FORMAT_DIMS: Record<SocialFormat, { w: number; h: number; label: string }> = {
  feed: { w: 1080, h: 1350, label: 'Feed (4:5)' },
  story: { w: 1080, h: 1920, label: 'Story (9:16)' },
  square: { w: 1080, h: 1080, label: 'Carousel Cover (1:1)' },
};

interface SocialMediaKitProps {
  submissions: SubmissionRow[];
  initialRefId?: string | null;
  isBlindViewer?: boolean;
  onNotify: (kind: 'success' | 'error' | 'info', message: string) => void;
}

function isImageUrl(url?: string | null): boolean {
  if (!url) return false;
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  return /\.(jpe?g|png|webp|gif)$/.test(clean);
}

export const SocialMediaKit = React.memo(function SocialMediaKit({
  submissions,
  initialRefId,
  isBlindViewer = false,
  onNotify,
}: SocialMediaKitProps) {
  const [sourceMode, setSourceMode] = useState<'submission' | 'announcement'>('submission');
  const [selectedRefId, setSelectedRefId] = useState<string>(
    initialRefId || submissions[0]?.reference_id || ''
  );
  const [announcementTitle, setAnnouncementTitle] = useState<string>(
    'Call for Entries • Edition I: The Zero (शून्य)'
  );
  const [announcementDetails, setAnnouncementDetails] = useState<string>(
    'Submit your essays, poetry, artwork, and photography for the inaugural Collectors’ Edition of संRACHNA at GEC Godda.'
  );

  const [format, setFormat] = useState<SocialFormat>('feed');
  const [language, setLanguage] = useState<SocialLang>('hinglish');
  const [generating, setGenerating] = useState<boolean>(false);
  const [exporting, setExporting] = useState<'single' | 'all' | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [artDirection, setArtDirection] = useState<ArtDirection>(DEFAULT_ART_DIRECTION);
  const [kit, setKit] = useState<SocialKitData>({
    hookHeadline: 'Edition I: The Zero (शून्य)',
    pullQuote:
      'Every great creation begins from Zero — the quiet point of infinite possibility.',
    instaCaption:
      'Introducing a featured voice from संRACHNA — the Official Annual Magazine of GEC Godda. Read, reflect, and celebrate campus creativity!',
    hashtags: [
      '#Sanrachna',
      '#GECGodda',
      '#TheZero',
      '#Shunya',
      '#CampusLiterature',
      '#EngineeringCreativity',
      '#AnnualMagazine',
      '#Jharkhand',
    ],
    reelScript: {
      hook0to3s: 'Text on screen: "Everything begins from The Zero."',
      visuals3to15s: 'Quick cuts of campus notebooks, calligraphy ink, and featured quote card.',
      cta15to20s: 'Submit or read at sanrachna-live.vercel.app — link in bio.',
    },
    linkedinPost:
      'Proud to spotlight student and faculty creativity in संRACHNA (Edition I: The Zero), the Official Annual Magazine of Government Engineering College, Godda.',
  });

  const exportRefs = {
    feed: useRef<HTMLDivElement | null>(null),
    story: useRef<HTMLDivElement | null>(null),
    square: useRef<HTMLDivElement | null>(null),
  };

  useEffect(() => {
    if (initialRefId) setSelectedRefId(initialRefId);
  }, [initialRefId]);

  const submission = useMemo(
    () => submissions.find((s) => s.reference_id === selectedRefId) || submissions[0] || null,
    [selectedRefId, submissions]
  );

  const contributorCredit = useMemo(() => {
    if (sourceMode === 'announcement') {
      return { name: 'Official Editorial Desk', sub: 'Government Engineering College, Godda' };
    }
    if (!submission) {
      return { name: 'Sanrachna Contributor', sub: 'GEC Godda' };
    }
    if (isBlindViewer) {
      return {
        name: `Anonymous Contributor (#${submission.reference_id.slice(-4).toUpperCase()})`,
        sub: submission.submission_type || 'Edition I Feature',
      };
    }
    return {
      name: submission.full_name,
      sub: `${submission.designation || submission.contributed_by}${
        submission.semester_class ? ` • ${submission.semester_class}` : ''
      }`,
    };
  }, [isBlindViewer, sourceMode, submission]);

  const featuredImageUrl = useMemo(() => {
    if (sourceMode !== 'submission' || !submission) return null;
    if (isImageUrl(submission.edited_file_url)) return submission.edited_file_url;
    if (isImageUrl(submission.content_file_1_url)) return submission.content_file_1_url;
    return null;
  }, [sourceMode, submission]);

  const handleGenerateKit = useCallback(async () => {
    setGenerating(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('Active Studio session required.');

      const title =
        sourceMode === 'announcement'
          ? announcementTitle
          : (submission?.edited_content || submission?.title_description || '').split('\n')[0] ||
            submission?.submission_type ||
            'Sanrachna Feature';

      const text =
        sourceMode === 'announcement'
          ? announcementDetails
          : submission?.edited_content || submission?.title_description || '';

      const [kitRes, artRes] = await Promise.all([
        fetch('/api/sam-creative', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'social_kit',
            sourceType: sourceMode,
            language,
            title,
            category: submission?.submission_type || 'Announcement',
            text,
            contributorName: contributorCredit.name,
            branch: contributorCredit.sub,
          }),
        }),
        fetch('/api/sam-creative', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'magazine_backdrop',
            tryImageGen: false,
            title,
            category: submission?.submission_type || 'Announcement',
            text,
          }),
        }),
      ]);

      const kitData = (await kitRes.json()) as SocialKitData & { error?: string };
      if (!kitRes.ok) throw new Error(kitData.error || `Kit request failed (${kitRes.status})`);

      const artData = (await artRes.json().catch(() => ({}))) as {
        artDirection?: ArtDirection;
      };
      if (artData.artDirection) {
        setArtDirection(artData.artDirection);
      }
      setKit(kitData);
      onNotify('success', 'Generated Social Media Kit & visual theme with SAM.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Could not generate Social Media Kit.'
      );
    } finally {
      setGenerating(false);
    }
  }, [
    announcementDetails,
    announcementTitle,
    contributorCredit.name,
    contributorCredit.sub,
    language,
    onNotify,
    sourceMode,
    submission,
  ]);

  const handleCopy = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
      onNotify('info', 'Copied to clipboard.');
    } catch {
      onNotify('error', 'Clipboard copy failed.');
    }
  };

  const handleDownloadOne = async (targetFormat: SocialFormat) => {
    const node = exportRefs[targetFormat].current;
    if (!node) return;
    setExporting('single');
    try {
      const dims = FORMAT_DIMS[targetFormat];
      const slug =
        sourceMode === 'announcement' ? 'announcement' : submission?.reference_id || 'feature';
      await downloadElementAsPng(
        node,
        `sanrachna-${slug}-${targetFormat}.png`,
        dims.w,
        dims.h,
        1
      );
      onNotify('success', `Downloaded ${dims.label} PNG (${dims.w}×${dims.h}).`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(null);
    }
  };

  const handleDownloadAllThree = async () => {
    setExporting('all');
    try {
      const slug =
        sourceMode === 'announcement' ? 'announcement' : submission?.reference_id || 'feature';
      for (const fmt of ['feed', 'story', 'square'] as const) {
        const node = exportRefs[fmt].current;
        if (!node) continue;
        const dims = FORMAT_DIMS[fmt];
        await downloadElementAsPng(node, `sanrachna-${slug}-${fmt}.png`, dims.w, dims.h, 1);
      }
      onNotify('success', 'Downloaded all 3 Instagram formats (4:5, 9:16, 1:1).');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Batch export failed.');
    } finally {
      setExporting(null);
    }
  };

  const renderTemplateCard = (fmt: SocialFormat, refObj: React.RefObject<HTMLDivElement | null>) => {
    const { w, h } = FORMAT_DIMS[fmt];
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
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          padding: isStory ? '110px 80px 96px' : '74px 74px 66px',
          boxSizing: 'border-box',
        }}
      >
        <ProceduralBackdrop artDirection={artDirection} opacity={0.38} width={w} height={h} />

        {/* Locked Sanrachna Gold/Maroon Outer Frame */}
        <div
          style={{
            position: 'absolute',
            inset: isStory ? '44px' : '32px',
            border: '2px solid #C8A24A',
            pointerEvents: 'none',
            zIndex: 1,
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: isStory ? '54px' : '42px',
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
          {/* Top Brand Badge */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '12px',
                padding: '10px 20px',
                borderRadius: '999px',
                backgroundColor: '#5C0F1B',
                color: '#FFFDF9',
                fontSize: '20px',
                fontWeight: 700,
                letterSpacing: '2px',
              }}
            >
              संRACHNA • GEC GODDA
            </div>
            <span
              style={{
                fontSize: '18px',
                fontWeight: 700,
                letterSpacing: '2px',
                textTransform: 'uppercase',
                color: '#9A7428',
              }}
            >
              EDITION I • 2026
            </span>
          </div>

          {/* Middle Visual / Pull Quote */}
          <div style={{ margin: 'auto 0', padding: '24px 0' }}>
            <div
              style={{
                fontSize: '20px',
                fontWeight: 700,
                letterSpacing: '3px',
                textTransform: 'uppercase',
                color: '#9A7428',
                marginBottom: '18px',
              }}
            >
              {sourceMode === 'announcement'
                ? 'OFFICIAL PORTAL NOTICE'
                : submission?.submission_type || 'THE ZERO (शून्य)'}
            </div>

            <h2
              style={{
                fontFamily: "'Playfair Display', 'Noto Serif Devanagari', Georgia, serif",
                fontSize: isStory ? '64px' : '54px',
                fontWeight: 700,
                color: '#5C0F1B',
                lineHeight: 1.18,
                margin: '0 0 28px 0',
              }}
            >
              {kit.hookHeadline}
            </h2>

            {featuredImageUrl && (
              <div
                style={{
                  marginBottom: '28px',
                  padding: '14px',
                  backgroundColor: '#FFFDF9',
                  border: '1.5px solid #C8A24A',
                  boxShadow: '0 14px 30px rgba(45, 22, 16, 0.1)',
                }}
              >
                <img
                  src={featuredImageUrl}
                  alt={kit.hookHeadline}
                  crossOrigin="anonymous"
                  style={{
                    width: '100%',
                    maxHeight: isStory ? '620px' : fmt === 'square' ? '360px' : '480px',
                    objectFit: 'cover',
                    display: 'block',
                  }}
                />
              </div>
            )}

            <blockquote
              style={{
                fontFamily: "'Noto Serif Devanagari', Georgia, serif",
                fontSize: isStory ? '36px' : '30px',
                lineHeight: 1.5,
                color: '#2A1D19',
                borderLeft: '5px solid #C8A24A',
                paddingLeft: '24px',
                margin: 0,
              }}
            >
              &ldquo;{kit.pullQuote}&rdquo;
            </blockquote>
          </div>

          {/* Bottom Contributor / CTA Strip */}
          <div
            style={{
              paddingTop: '22px',
              borderTop: '1.5px solid rgba(200, 162, 74, 0.55)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '20px',
            }}
          >
            <div>
              <div
                style={{
                  fontFamily: "'Playfair Display', Georgia, serif",
                  fontSize: '30px',
                  fontWeight: 700,
                  color: '#5C0F1B',
                }}
              >
                {contributorCredit.name}
              </div>
              <div style={{ fontSize: '20px', color: '#6B5648', marginTop: '4px' }}>
                {contributorCredit.sub}
              </div>
            </div>
            <div
              style={{
                padding: '12px 22px',
                borderRadius: '14px',
                backgroundColor: '#5C0F1B',
                color: '#F4D993',
                fontSize: '18px',
                fontWeight: 700,
                letterSpacing: '0.8px',
              }}
            >
              sanrachna-live.vercel.app
            </div>
          </div>
        </div>
      </div>
    );
  };

  const activeDims = FORMAT_DIMS[format];
  const previewScale = format === 'story' ? 0.28 : format === 'feed' ? 0.34 : 0.38;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[420px_minmax(0,1fr)] gap-5 p-4 sm:p-5 bg-[#F5EFE4]">
      {/* Left: Source + SAM Copywriter Panel */}
      <div className="space-y-4 bg-[#FFFDF9] p-4 rounded-2xl border border-[#E2D4BE]">
        <div className="flex items-center gap-2 pb-2.5 border-b border-[#E6DAC6]">
          <SamLogo size={22} variant="maroon" pulse={generating} />
          <div>
            <div className="text-sm font-bold text-[#5C0F1B]">
              Instagram &amp; Social Media Studio
            </div>
            <div className="text-[11px] text-[#7A5E4D]">
              4:5 Feed • 9:16 Story • 1:1 Cover + SAM Copywriter
            </div>
          </div>
        </div>

        {/* Source Switcher */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setSourceMode('submission')}
            className={`py-2 rounded-xl text-xs font-bold border ${
              sourceMode === 'submission'
                ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
            }`}
          >
            From Submission
          </button>
          <button
            type="button"
            onClick={() => setSourceMode('announcement')}
            className={`py-2 rounded-xl text-xs font-bold border ${
              sourceMode === 'announcement'
                ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
            }`}
          >
            Custom Announcement
          </button>
        </div>

        {sourceMode === 'submission' ? (
          <select
            value={submission?.reference_id || ''}
            onChange={(e) => setSelectedRefId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#DECBB0] bg-white text-xs font-semibold"
          >
            {submissions.map((s) => (
              <option key={s.reference_id} value={s.reference_id}>
                {s.reference_id} — {isBlindViewer ? 'Anonymous' : s.full_name} ({s.submission_type})
              </option>
            ))}
          </select>
        ) : (
          <div className="space-y-2">
            <input
              type="text"
              value={announcementTitle}
              onChange={(e) => setAnnouncementTitle(e.target.value)}
              placeholder="Announcement Headline"
              className="w-full px-3 py-2 rounded-xl border border-[#DECBB0] bg-white text-xs"
            />
            <textarea
              rows={2}
              value={announcementDetails}
              onChange={(e) => setAnnouncementDetails(e.target.value)}
              placeholder="Details (deadline, call for entries, launch info)..."
              className="w-full px-3 py-2 rounded-xl border border-[#DECBB0] bg-white text-xs"
            />
          </div>
        )}

        {/* Language Switcher + Generate */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-[#DECBB0] bg-[#FAF5EB] p-0.5 text-[11px] font-bold">
            {(['hinglish', 'english', 'hindi'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setLanguage(lang)}
                className={`px-2.5 py-1 rounded-lg capitalize ${
                  language === lang ? 'bg-[#5C0F1B] text-white' : 'text-[#5C0F1B]'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void handleGenerateKit()}
            disabled={generating}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#5C0F1B] text-white text-xs font-bold hover:bg-[#470B14] disabled:opacity-55"
          >
            {generating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            {generating ? 'Generating...' : 'Generate Insta Kit with SAM'}
          </button>
        </div>

        {/* Editable Graphic Text */}
        <div className="space-y-2 p-3 rounded-xl bg-[#FAF5EB] border border-[#E6DAC6]">
          <div className="text-[10px] font-bold uppercase text-[#5C0F1B]">
            Graphic Headline &amp; Pull Quote
          </div>
          <input
            type="text"
            value={kit.hookHeadline}
            onChange={(e) => setKit((k) => ({ ...k, hookHeadline: e.target.value }))}
            className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECBB0] bg-white text-xs font-semibold"
          />
          <textarea
            rows={2}
            value={kit.pullQuote}
            onChange={(e) => setKit((k) => ({ ...k, pullQuote: e.target.value }))}
            className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECBB0] bg-white text-xs"
          />
        </div>

        {/* Copywriter Cards */}
        <div className="space-y-2.5">
          {[
            { key: 'caption', label: 'Instagram Caption', value: kit.instaCaption, rows: 3 },
            {
              key: 'hashtags',
              label: 'Hashtag Pack',
              value: kit.hashtags.join(' '),
              rows: 2,
            },
            {
              key: 'reel',
              label: '20s Reel Script',
              value: `Hook (0-3s): ${kit.reelScript.hook0to3s}\nVisuals (3-15s): ${kit.reelScript.visuals3to15s}\nCTA (15-20s): ${kit.reelScript.cta15to20s}`,
              rows: 3,
            },
            { key: 'linkedin', label: 'LinkedIn Post', value: kit.linkedinPost, rows: 3 },
          ].map((card) => (
            <div
              key={card.key}
              className="p-2.5 rounded-xl bg-[#FAF5EB]/70 border border-[#E6DAC6] space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-[#5C0F1B]">
                  {card.label}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy(card.key, card.value)}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-[#5C0F1B]"
                >
                  {copiedKey === card.key ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-700" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy
                    </>
                  )}
                </button>
              </div>
              <textarea
                rows={card.rows}
                readOnly={card.key === 'reel'}
                value={card.value}
                onChange={(e) => {
                  const val = e.target.value;
                  if (card.key === 'caption') setKit((k) => ({ ...k, instaCaption: val }));
                  if (card.key === 'hashtags')
                    setKit((k) => ({ ...k, hashtags: val.split(/\s+/).filter(Boolean) }));
                  if (card.key === 'linkedin') setKit((k) => ({ ...k, linkedinPost: val }));
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECBB0] bg-white text-[11.5px] leading-relaxed"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Right: Live Visual Templates + Export */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FFFDF9] p-3.5 rounded-2xl border border-[#E2D4BE]">
          <div className="flex flex-wrap gap-1.5">
            {(['feed', 'story', 'square'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormat(fmt)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                  format === fmt
                    ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                    : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
                }`}
              >
                <Instagram className="w-3.5 h-3.5" />
                {FORMAT_DIMS[fmt].label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadOne(format)}
              disabled={exporting !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#5C0F1B] text-white text-xs font-bold hover:bg-[#470B14] disabled:opacity-55"
            >
              {exporting === 'single' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              Download Active Visual (PNG)
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadAllThree()}
              disabled={exporting !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#C8A24A] bg-white text-[#5C0F1B] text-xs font-bold hover:bg-[#FAF5EB] disabled:opacity-55"
            >
              {exporting === 'all' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Layers className="w-3.5 h-3.5" />
              )}
              Download All 3 Formats
            </button>
          </div>
        </div>

        {/* Scaled Interactive Preview */}
        <div className="flex justify-center items-start bg-[#E9DFCF] rounded-2xl p-6 border border-[#D8C8AE] overflow-auto min-h-[540px]">
          <div
            style={{
              width: `${Math.round(activeDims.w * previewScale)}px`,
              height: `${Math.round(activeDims.h * previewScale)}px`,
              position: 'relative',
              overflow: 'hidden',
              boxShadow: '0 16px 40px rgba(45, 22, 16, 0.16)',
            }}
          >
            <div
              style={{
                transform: `scale(${previewScale})`,
                transformOrigin: 'top left',
                width: `${activeDims.w}px`,
                height: `${activeDims.h}px`,
              }}
            >
              {renderTemplateCard(format, { current: null })}
            </div>
          </div>
        </div>

        {/* Hidden Full-Res Export Nodes (1080x1350, 1080x1920, 1080x1080) */}
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-20000px',
            top: 0,
            pointerEvents: 'none',
            opacity: 1,
          }}
        >
          {renderTemplateCard('feed', exportRefs.feed)}
          {renderTemplateCard('story', exportRefs.story)}
          {renderTemplateCard('square', exportRefs.square)}
        </div>
      </div>
    </div>
  );
});

export default SocialMediaKit;
