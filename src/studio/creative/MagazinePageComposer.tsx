import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Columns2,
  Download,
  FileDown,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Square,
  Upload,
} from 'lucide-react';
import type { SubmissionRow } from '../types';
import { supabase } from '../../lib/supabase';
import { SamLogo } from '../../components/SamLogo';
import { ProceduralBackdrop } from './ProceduralBackdrop';
import {
  DEFAULT_ART_DIRECTION,
  downloadElementAsA4Pdf,
  downloadElementAsPng,
  captureElementToCanvas,
  type ArtDirection,
} from './creativeExport';

const PAGE_W = 794;
const PAGE_H = 1123;

interface MagazinePageComposerProps {
  submissions: SubmissionRow[];
  initialRefId?: string | null;
  isBlindViewer?: boolean;
  canSave?: boolean;
  onNotify: (kind: 'success' | 'error' | 'info', message: string) => void;
}

function isImageUrl(url?: string | null): boolean {
  if (!url) return false;
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  return /\.(jpe?g|png|webp|gif)$/.test(clean);
}

function splitTitleAndBody(raw: string): { title: string; body: string } {
  const clean = (raw || '').trim();
  if (!clean) return { title: 'Untitled Contribution', body: '' };
  const lines = clean.split(/\n+/);
  if (lines.length === 1) {
    return { title: lines[0].slice(0, 90), body: lines[0] };
  }
  return { title: lines[0].trim(), body: lines.slice(1).join('\n\n').trim() };
}

export const MagazinePageComposer = React.memo(function MagazinePageComposer({
  submissions,
  initialRefId,
  isBlindViewer = false,
  canSave = true,
  onNotify,
}: MagazinePageComposerProps) {
  const [selectedRefId, setSelectedRefId] = useState<string>(
    initialRefId || submissions[0]?.reference_id || ''
  );

  useEffect(() => {
    if (initialRefId) {
      setSelectedRefId(initialRefId);
    } else if (!selectedRefId && submissions[0]?.reference_id) {
      setSelectedRefId(submissions[0].reference_id);
    }
  }, [initialRefId, selectedRefId, submissions]);

  const submission = useMemo(
    () => submissions.find((s) => s.reference_id === selectedRefId) || submissions[0] || null,
    [selectedRefId, submissions]
  );

  const parsedContent = useMemo(
    () =>
      splitTitleAndBody(
        submission?.edited_content ?? submission?.title_description ?? ''
      ),
    [submission?.edited_content, submission?.title_description]
  );

  const [artDirection, setArtDirection] = useState<ArtDirection>(DEFAULT_ART_DIRECTION);
  const [backgroundDataUrl, setBackgroundDataUrl] = useState<string | null>(null);
  const [bgOpacity, setBgOpacity] = useState<number>(34); // 15-65%
  const [generatingTheme, setGeneratingTheme] = useState<boolean>(false);

  // Locked Contributor Identity controls
  const [photoMode, setPhotoMode] = useState<'blank' | 'photo'>('photo');
  const [customPhotoUrl, setCustomPhotoUrl] = useState<string | null>(null);
  const [authorName, setAuthorName] = useState<string>('');
  const [authorBranch, setAuthorBranch] = useState<string>('');
  const [authorSemester, setAuthorSemester] = useState<string>('');

  // Verbatim Content controls
  const [fontSize, setFontSize] = useState<number>(15);
  const [columns, setColumns] = useState<1 | 2>(1);
  const [exporting, setExporting] = useState<'png' | 'pdf' | 'save' | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const resetIdentityFields = useCallback(() => {
    if (!submission) return;
    if (isBlindViewer) {
      const last4 = submission.reference_id.slice(-4).toUpperCase();
      setAuthorName(`Anonymous Contributor (#${last4})`);
      setAuthorBranch('Sanrachna Contributor');
      setAuthorSemester('Edition I • 2026');
      setPhotoMode('blank');
      setCustomPhotoUrl(null);
      return;
    }
    setAuthorName(submission.full_name || 'Contributor');
    setAuthorBranch(
      submission.designation || submission.contributed_by || 'GEC Godda'
    );
    setAuthorSemester(submission.semester_class || '2026');
    setPhotoMode(submission.author_photo_url ? 'photo' : 'blank');
    setCustomPhotoUrl(null);
  }, [isBlindViewer, submission]);

  useEffect(() => {
    resetIdentityFields();
    setArtDirection(DEFAULT_ART_DIRECTION);
    setBackgroundDataUrl(null);
  }, [resetIdentityFields]);

  const handleGenerateTheme = useCallback(async () => {
    if (!submission) return;
    setGeneratingTheme(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('Active Studio session required.');

      const res = await fetch('/api/sam-creative', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'magazine_backdrop',
          title: parsedContent.title,
          category: submission.submission_type || submission.submission_category,
          text: parsedContent.body,
        }),
      });

      const data = (await res.json()) as {
        artDirection?: ArtDirection;
        backgroundDataUrl?: string | null;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
      if (data.artDirection) setArtDirection(data.artDirection);
      setBackgroundDataUrl(data.backgroundDataUrl || null);
      onNotify(
        'success',
        `Applied "${data.artDirection?.moodLabel || 'Thematic'}" backdrop.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Could not generate theme backdrop.'
      );
    } finally {
      setGeneratingTheme(false);
    }
  }, [onNotify, parsedContent.body, parsedContent.title, submission]);

  const handlePickLocalPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCustomPhotoUrl(String(reader.result || ''));
      setPhotoMode('photo');
    };
    reader.readAsDataURL(file);
  };

  const handleExportPng = async () => {
    if (!canvasRef.current || !submission) return;
    setExporting('png');
    try {
      await downloadElementAsPng(
        canvasRef.current,
        `sanrachna-page-${submission.reference_id}.png`,
        PAGE_W,
        PAGE_H,
        2
      );
      onNotify('success', 'Downloaded 2× Print-Ready Magazine Page PNG.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'PNG export failed.');
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    if (!canvasRef.current || !submission) return;
    setExporting('pdf');
    try {
      await downloadElementAsA4Pdf(
        canvasRef.current,
        `sanrachna-page-${submission.reference_id}.pdf`,
        PAGE_W,
        PAGE_H
      );
      onNotify('success', 'Downloaded A4 Portrait Magazine Page PDF.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setExporting(null);
    }
  };

  const handleSaveLayoutToSubmission = async () => {
    if (!canvasRef.current || !submission || !canSave) return;
    setExporting('save');
    try {
      const canvas = await captureElementToCanvas(canvasRef.current, PAGE_W, PAGE_H, 2);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png', 0.95)
      );
      if (!blob) throw new Error('Failed to encode page layout.');

      const safeRef = submission.reference_id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const path = `page-layouts/${safeRef}-${Date.now()}.png`;
      const { error: uploadErr } = await supabase.storage
        .from('sanrachna-uploads')
        .upload(path, blob, { contentType: 'image/png', upsert: true });
      if (uploadErr) throw uploadErr;

      onNotify('success', `Saved page layout to ${path} in Supabase Storage.`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Could not save page layout.'
      );
    } finally {
      setExporting(null);
    }
  };

  if (!submission) {
    return (
      <div className="p-8 text-center text-sm text-[#6B5648]">
        No active submissions available for Magazine Page Composer.
      </div>
    );
  }

  const primaryVisualUrl = isImageUrl(submission.edited_file_url)
    ? submission.edited_file_url
    : isImageUrl(submission.content_file_1_url)
      ? submission.content_file_1_url
      : null;

  const portraitSrc =
    photoMode === 'photo'
      ? customPhotoUrl || (!isBlindViewer ? submission.author_photo_url : null)
      : null;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[340px_minmax(0,1fr)] gap-5 p-4 sm:p-5 bg-[#F5EFE4]">
      {/* Left Controls */}
      <aside className="space-y-4 bg-[#FFFDF9] p-4 rounded-2xl border border-[#E2D4BE] h-fit">
        <div className="flex items-center gap-2 pb-2.5 border-b border-[#E6DAC6]">
          <SamLogo size={22} variant="maroon" pulse={generatingTheme} />
          <div>
            <div className="text-sm font-bold text-[#5C0F1B]">
              Locked Magazine Page Composer
            </div>
            <div className="text-[11px] text-[#7A5E4D]">
              794×1123 A4 Portrait • Verbatim Text
            </div>
          </div>
        </div>

        {/* Submission Selector */}
        <div className="space-y-1">
          <label className="block text-[11px] font-bold uppercase text-[#5C0F1B]">
            Submission Entry
          </label>
          <select
            value={submission.reference_id}
            onChange={(e) => setSelectedRefId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#DECBB0] bg-white text-xs font-semibold text-[#241715]"
          >
            {submissions.map((s) => (
              <option key={s.reference_id} value={s.reference_id}>
                {s.reference_id} — {isBlindViewer ? 'Anonymous' : s.full_name} ({s.submission_type})
              </option>
            ))}
          </select>
        </div>

        {/* SAM Content-Matched Backdrop */}
        <div className="p-3 rounded-xl bg-[#FAF5EB] border border-[#E6DAC6] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-[#5C0F1B]">
              Thematic Backdrop
            </span>
            <span className="text-[10px] font-semibold text-[#9A7428]">
              {artDirection.moodLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleGenerateTheme()}
            disabled={generatingTheme}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#5C0F1B] text-white text-xs font-bold hover:bg-[#470B14] disabled:opacity-55"
          >
            {generatingTheme ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            {generatingTheme ? 'Composing Theme...' : 'Generate Content-Matched Backdrop'}
          </button>

          <label className="block text-[11px] font-semibold text-[#5C4639]">
            <span className="flex justify-between">
              <span>Background Blend / Opacity</span>
              <span className="font-mono">{bgOpacity}%</span>
            </span>
            <input
              type="range"
              min={15}
              max={65}
              value={bgOpacity}
              onChange={(e) => setBgOpacity(Number(e.target.value))}
              className="w-full accent-[#5C0F1B] mt-1"
            />
          </label>
        </div>

        {/* Locked Portrait Box Toggle */}
        <div className="p-3 rounded-xl bg-[#FAF5EB] border border-[#E6DAC6] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-[#5C0F1B]">
              Contributor Box (Locked)
            </span>
            <button
              type="button"
              onClick={resetIdentityFields}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#7A5E4D] hover:text-[#5C0F1B]"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setPhotoMode('blank')}
              className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-bold border ${
                photoMode === 'blank'
                  ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                  : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
              }`}
            >
              <Square className="w-3 h-3" />
              Blank Box
            </button>
            <button
              type="button"
              onClick={() => setPhotoMode('photo')}
              className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-bold border ${
                photoMode === 'photo'
                  ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                  : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
              }`}
            >
              <ImageIcon className="w-3 h-3" />
              Use Photo
            </button>
          </div>

          <input
            ref={photoInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePickLocalPhoto}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-[#DECBB0] bg-white text-[11px] font-semibold text-[#5C0F1B] hover:bg-[#F5EFE4]"
          >
            <Upload className="w-3 h-3" />
            Upload Portrait Photo
          </button>

          <input
            type="text"
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            placeholder="Contributor Name"
            className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECBB0] bg-white text-xs"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={authorBranch}
              onChange={(e) => setAuthorBranch(e.target.value)}
              placeholder="Branch / Dept"
              className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECBB0] bg-white text-xs"
            />
            <input
              type="text"
              value={authorSemester}
              onChange={(e) => setAuthorSemester(e.target.value)}
              placeholder="Semester / Batch"
              className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECBB0] bg-white text-xs"
            />
          </div>
        </div>

        {/* Typography & Columns */}
        <div className="p-3 rounded-xl bg-[#FAF5EB] border border-[#E6DAC6] space-y-2.5">
          <label className="block text-[11px] font-semibold text-[#5C4639]">
            <span className="flex justify-between">
              <span>Body Font Size</span>
              <span className="font-mono">{fontSize}px</span>
            </span>
            <input
              type="range"
              min={13}
              max={20}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="w-full accent-[#5C0F1B] mt-1"
            />
          </label>

          {!primaryVisualUrl && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setColumns(1)}
                className={`py-1.5 rounded-lg text-[11px] font-bold border ${
                  columns === 1
                    ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                    : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
                }`}
              >
                1 Column
              </button>
              <button
                type="button"
                onClick={() => setColumns(2)}
                className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold border ${
                  columns === 2
                    ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                    : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
                }`}
              >
                <Columns2 className="w-3 h-3" />
                2 Columns
              </button>
            </div>
          )}
        </div>

        {/* Export Actions */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={() => void handleExportPng()}
            disabled={exporting !== null}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#5C0F1B] text-white text-xs font-bold hover:bg-[#470B14] disabled:opacity-55"
          >
            {exporting === 'png' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            Download Magazine Page (PNG 2×)
          </button>
          <button
            type="button"
            onClick={() => void handleExportPdf()}
            disabled={exporting !== null}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-[#C8A24A] bg-white text-[#5C0F1B] text-xs font-bold hover:bg-[#FAF5EB] disabled:opacity-55"
          >
            {exporting === 'pdf' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            Download Magazine Page (A4 PDF)
          </button>
          {canSave && (
            <button
              type="button"
              onClick={() => void handleSaveLayoutToSubmission()}
              disabled={exporting !== null}
              className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl border border-[#DECBB0] bg-[#FAF5EB] text-[#5C0F1B] text-xs font-semibold hover:bg-[#F3E8D3] disabled:opacity-55"
            >
              {exporting === 'save' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Save Page Layout to Storage
            </button>
          )}
        </div>
      </aside>

      {/* Right Pixel-Locked A4 Portrait Preview */}
      <div className="flex justify-center overflow-auto bg-[#E9DFCF] rounded-2xl p-4 sm:p-6 border border-[#D8C8AE]">
        <div
          ref={canvasRef}
          style={{
            position: 'relative',
            width: `${PAGE_W}px`,
            height: `${PAGE_H}px`,
            flexShrink: 0,
            backgroundColor: '#FBF7EE',
            color: '#231715',
            overflow: 'hidden',
            boxShadow: '0 18px 44px rgba(45, 22, 16, 0.16)',
          }}
        >
          {/* Layer 0: Content-Matched Backdrop */}
          <ProceduralBackdrop
            artDirection={artDirection}
            backgroundDataUrl={backgroundDataUrl}
            opacity={bgOpacity / 100}
            width={PAGE_W}
            height={PAGE_H}
          />

          {/* Layer 1: Unified Blended Distressed Border (IDENTICAL ON EVERY PAGE) */}
          <svg
            width={PAGE_W}
            height={PAGE_H}
            viewBox={`0 0 ${PAGE_W} ${PAGE_H}`}
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1 }}
          >
            {/* Outer soft parchment vignette frame */}
            <rect
              x="28"
              y="28"
              width={PAGE_W - 56}
              height={PAGE_H - 56}
              stroke={artDirection.palette.borderTint || '#C59D45'}
              strokeOpacity="0.48"
              strokeWidth="1.4"
            />
            {/* Inner distressed hairline */}
            <rect
              x="36"
              y="36"
              width={PAGE_W - 72}
              height={PAGE_H - 72}
              stroke="#5C0F1B"
              strokeOpacity="0.22"
              strokeWidth="0.9"
              strokeDasharray="18 3 8 2"
            />
            {/* Corner archival registration ticks */}
            <path d="M22 42H42V22" stroke="#C8A24A" strokeOpacity="0.55" strokeWidth="1.2" />
            <path
              d={`M${PAGE_W - 22} 42H${PAGE_W - 42}V22`}
              stroke="#C8A24A"
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />
            <path
              d={`M22 ${PAGE_H - 42}H42V${PAGE_H - 22}`}
              stroke="#C8A24A"
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />
            <path
              d={`M${PAGE_W - 22} ${PAGE_H - 42}H${PAGE_W - 42}V${PAGE_H - 22}`}
              stroke="#C8A24A"
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />
          </svg>

          {/* Layer 2 & 3: Locked Header, Contributor Identity Strip, and Verbatim Content */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              width: '100%',
              height: '100%',
              padding: '56px 64px 52px',
              display: 'flex',
              flexDirection: 'column',
              boxSizing: 'border-box',
            }}
          >
            {/* Top Running Header */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: '12px',
                borderBottom: '1px solid rgba(197, 157, 69, 0.45)',
              }}
            >
              <span
                style={{
                  fontSize: '10.5px',
                  fontWeight: 700,
                  letterSpacing: '2.2px',
                  color: '#5C0F1B',
                  textTransform: 'uppercase',
                }}
              >
                संRACHNA • EDITION I: THE ZERO (शून्य)
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  letterSpacing: '1.4px',
                  textTransform: 'uppercase',
                  padding: '3px 10px',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(92, 15, 27, 0.08)',
                  border: '1px solid rgba(197, 157, 69, 0.5)',
                  color: '#5C0F1B',
                }}
              >
                {submission.submission_type || submission.submission_category}
              </span>
            </div>

            {/* Locked Contributor Identity Strip */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '20px',
                marginTop: '20px',
                marginBottom: '22px',
                paddingBottom: '18px',
                borderBottom: '1px solid rgba(92, 15, 27, 0.14)',
              }}
            >
              {/* Locked Portrait Photo Box (108px x 132px) */}
              <div
                style={{
                  width: '108px',
                  height: '132px',
                  flexShrink: 0,
                  padding: '4px',
                  border: '1.25px solid #C8A24A',
                  backgroundColor: 'rgba(255, 253, 249, 0.72)',
                  position: 'relative',
                  boxSizing: 'border-box',
                }}
              >
                {portraitSrc ? (
                  <img
                    src={portraitSrc}
                    alt={authorName}
                    crossOrigin="anonymous"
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
                      width: '100%',
                      height: '100%',
                      border: '1px dashed rgba(92, 15, 27, 0.25)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      textAlign: 'center',
                      fontSize: '9px',
                      letterSpacing: '1px',
                      textTransform: 'uppercase',
                      color: 'rgba(92, 15, 27, 0.45)',
                      padding: '6px',
                    }}
                  >
                    Contributor Portrait
                  </div>
                )}
              </div>

              {/* Fixed Aligned Typography Block */}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: '9.5px',
                    fontWeight: 700,
                    letterSpacing: '2px',
                    textTransform: 'uppercase',
                    color: '#9A7428',
                    marginBottom: '4px',
                  }}
                >
                  Featured Contributor
                </div>
                <div
                  style={{
                    fontFamily: "'Playfair Display', Georgia, serif",
                    fontSize: '23px',
                    fontWeight: 700,
                    color: '#5C0F1B',
                    lineHeight: 1.2,
                  }}
                >
                  {authorName}
                </div>
                <div
                  style={{
                    marginTop: '6px',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    color: '#4A372F',
                  }}
                >
                  {authorBranch}
                  {authorSemester ? ` • ${authorSemester}` : ''}
                </div>
                <div
                  style={{
                    marginTop: '4px',
                    fontSize: '10.5px',
                    fontFamily: 'monospace',
                    color: '#7A5E4D',
                  }}
                >
                  ARCHIVE REF: {submission.reference_id}
                </div>
              </div>
            </div>

            {/* Verbatim Content Area */}
            <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
              <h1
                style={{
                  fontFamily: "'Noto Serif Devanagari', 'Playfair Display', Georgia, serif",
                  fontSize: '25px',
                  fontWeight: 700,
                  color: '#5C0F1B',
                  lineHeight: 1.3,
                  margin: '0 0 14px 0',
                }}
              >
                {parsedContent.title}
              </h1>

              {primaryVisualUrl ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div
                    style={{
                      padding: '10px',
                      backgroundColor: '#FFFDF9',
                      border: '1px solid rgba(197, 157, 69, 0.55)',
                      boxShadow: '0 6px 18px rgba(45, 22, 16, 0.08)',
                    }}
                  >
                    <img
                      src={primaryVisualUrl}
                      alt={parsedContent.title}
                      crossOrigin="anonymous"
                      style={{
                        width: '100%',
                        maxHeight: '520px',
                        objectFit: 'contain',
                        display: 'block',
                      }}
                    />
                  </div>
                  {parsedContent.body && (
                    <p
                      style={{
                        fontFamily: "'Noto Serif Devanagari', Georgia, serif",
                        fontSize: `${fontSize}px`,
                        lineHeight: 1.65,
                        color: '#2A1D19',
                        margin: 0,
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {parsedContent.body}
                    </p>
                  )}
                </div>
              ) : (
                <div
                  style={{
                    fontFamily: "'Noto Serif Devanagari', Georgia, serif",
                    fontSize: `${fontSize}px`,
                    lineHeight: 1.72,
                    color: '#241715',
                    whiteSpace: 'pre-wrap',
                    columnCount: columns,
                    columnGap: '28px',
                    textAlign: 'justify',
                  }}
                >
                  {parsedContent.body || parsedContent.title}
                </div>
              )}
            </div>

            {/* Bottom Folio Footer */}
            <div
              style={{
                marginTop: '16px',
                paddingTop: '10px',
                borderTop: '1px solid rgba(197, 157, 69, 0.45)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '10px',
                letterSpacing: '1.4px',
                textTransform: 'uppercase',
                color: '#7A5E4D',
              }}
            >
              <span>Government Engineering College, Godda</span>
              <span>सृजन से निर्माण तक • 2026</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

export default MagazinePageComposer;
