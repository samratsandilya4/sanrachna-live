import React, { useCallback, useEffect, useMemo, useState } from 'react';
import mammoth from 'mammoth';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  GitCompare,
  Loader2,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { SubmissionRow } from '../types';

interface ArticleWorkbenchProps {
  submission: SubmissionRow;
  allActiveSubmissions: SubmissionRow[];
  primaryFileUrl?: string | null;
  canSave: boolean;
  onSaveEditedContent: (editedContent: string) => Promise<boolean>;
  onNotify: (kind: 'success' | 'error' | 'info', message: string) => void;
  externalDraftOverride?: { version: number; text: string } | null;
  onActiveTextChange?: (text: string, duplicateSummary: string) => void;
}

function getFileExtension(url?: string | null): string {
  if (!url) return '';
  try {
    const clean = url.split('?')[0].split('#')[0];
    const dot = clean.lastIndexOf('.');
    return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : '';
  } catch {
    return '';
  }
}

function buildFiveWordShingles(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const shingles = new Set<string>();
  if (words.length < 5) return shingles;
  for (let i = 0; i <= words.length - 5; i++) {
    shingles.add(`${words[i]} ${words[i + 1]} ${words[i + 2]} ${words[i + 3]} ${words[i + 4]}`);
  }
  return shingles;
}

function cleanEditorialFormatting(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/\t+/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ ]{2,}/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const ArticleWorkbench = React.memo(function ArticleWorkbench({
  submission,
  allActiveSubmissions,
  primaryFileUrl,
  canSave,
  onSaveEditedContent,
  onNotify,
  externalDraftOverride,
  onActiveTextChange,
}: ArticleWorkbenchProps) {
  const ext = useMemo(() => getFileExtension(primaryFileUrl), [primaryFileUrl]);
  const initialDraft = submission.edited_content ?? submission.title_description ?? '';

  const [draftText, setDraftText] = useState<string>(initialDraft);
  const [extractedText, setExtractedText] = useState<string | null>(null);
  const [extracting, setExtracting] = useState<boolean>(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [workspaceView, setWorkspaceView] = useState<'editor' | 'document'>(
    ext === 'pdf' ? 'document' : 'editor'
  );

  useEffect(() => {
    setDraftText(submission.edited_content ?? submission.title_description ?? '');
    setExtractedText(null);
    setExtractError(null);
    setCompareMode(false);
    setWorkspaceView(ext === 'pdf' ? 'document' : 'editor');
  }, [submission.reference_id, submission.edited_content, submission.title_description, ext]);

  useEffect(() => {
    if (externalDraftOverride) {
      setDraftText(externalDraftOverride.text);
      setWorkspaceView('editor');
    }
  }, [externalDraftOverride]);

  // Auto-extract .txt / .md / .docx files
  useEffect(() => {
    if (!primaryFileUrl) return;
    if (ext !== 'txt' && ext !== 'md' && ext !== 'docx') return;

    let cancelled = false;
    setExtracting(true);
    setExtractError(null);

    (async () => {
      try {
        const res = await fetch(primaryFileUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        if (ext === 'txt' || ext === 'md') {
          const text = await res.text();
          if (!cancelled) setExtractedText(text);
        } else if (ext === 'docx') {
          const arrayBuffer = await res.arrayBuffer();
          const result = await mammoth.extractRawText({ arrayBuffer });
          if (!cancelled) {
            setExtractedText(result.value?.trim() || '');
          }
        }
      } catch (err) {
        if (!cancelled) {
          setExtractError(
            err instanceof Error
              ? `Could not extract .${ext} preview (${err.message}). Use Download below.`
              : `Could not extract .${ext} preview.`
          );
        }
      } finally {
        if (!cancelled) setExtracting(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [primaryFileUrl, ext]);

  const metrics = useMemo(() => {
    const trimmed = draftText.trim();
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
    const chars = draftText.length;
    const paragraphs = trimmed ? trimmed.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length : 0;
    const readingMins = words > 0 ? Math.max(1, Math.ceil(words / 200)) : 0;
    return { words, chars, paragraphs, readingMins };
  }, [draftText]);

  const duplicateMatch = useMemo(() => {
    const currentShingles = buildFiveWordShingles(draftText);
    if (currentShingles.size < 4) {
      return null;
    }

    let bestMatch: { referenceId: string; percent: number } | null = null;

    for (const other of allActiveSubmissions) {
      if (other.reference_id === submission.reference_id) continue;
      const otherText = `${other.edited_content || ''}\n${other.title_description || ''}`.trim();
      if (!otherText) continue;

      const otherShingles = buildFiveWordShingles(otherText);
      if (otherShingles.size === 0) continue;

      let overlap = 0;
      for (const s of currentShingles) {
        if (otherShingles.has(s)) overlap += 1;
      }
      if (overlap === 0) continue;

      const percent = Math.round((overlap / currentShingles.size) * 100);
      if (percent >= 12 && (!bestMatch || percent > bestMatch.percent)) {
        bestMatch = { referenceId: other.reference_id, percent };
      }
    }

    return bestMatch;
  }, [allActiveSubmissions, draftText, submission.reference_id]);

  useEffect(() => {
    if (!onActiveTextChange) return;
    const summary = duplicateMatch
      ? `Possible Overlap (${duplicateMatch.percent}% match with ${duplicateMatch.referenceId})`
      : 'No Internal Duplicates Found';
    onActiveTextChange(draftText, summary);
  }, [draftText, duplicateMatch, onActiveTextChange]);

  const handleLoadExtracted = useCallback(() => {
    if (!extractedText) return;
    setDraftText(extractedText);
    setWorkspaceView('editor');
    onNotify('info', 'Loaded extracted document text into the Print-Ready Editor.');
  }, [extractedText, onNotify]);

  const handleCleanFormatting = useCallback(() => {
    setDraftText((prev) => cleanEditorialFormatting(prev));
    onNotify('info', 'Cleaned extra spaces and stray line breaks.');
  }, [onNotify]);

  const handleCopyText = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(draftText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      onNotify('success', 'Copied print-ready text to clipboard.');
    } catch {
      onNotify('error', 'Clipboard copy failed.');
    }
  }, [draftText, onNotify]);

  const handleSave = useCallback(async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await onSaveEditedContent(draftText);
    } finally {
      setSaving(false);
    }
  }, [canSave, draftText, onSaveEditedContent]);

  const originalComparisonText = extractedText || submission.title_description || '';

  return (
    <div className="flex flex-col h-full bg-[#FFFDF9] rounded-2xl border border-[#E6DAC6] overflow-hidden">
      {/* Top Bar: Mode Switcher + Duplicate Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#FAF5EB] border-b border-[#E6DAC6]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWorkspaceView('editor')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold border ${
              workspaceView === 'editor'
                ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Print-Ready Editor
          </button>
          {primaryFileUrl && (
            <button
              type="button"
              onClick={() => setWorkspaceView('document')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold border ${
                workspaceView === 'document'
                  ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                  : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
              }`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Source Document ({ext ? `.${ext.toUpperCase()}` : 'File'})
            </button>
          )}
        </div>

        {/* Instant Internal Duplicate Check */}
        <div>
          {duplicateMatch ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" />
              Possible Overlap ({duplicateMatch.percent}% match with {duplicateMatch.referenceId})
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              No Internal Duplicates Found
            </span>
          )}
        </div>
      </div>

      {/* Body */}
      {workspaceView === 'document' && primaryFileUrl ? (
        <div className="flex-1 flex flex-col min-h-[320px] bg-[#FAF5EB]/50">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-white border-b border-[#E6DAC6]">
            <span className="text-xs font-semibold text-[#5C4639]">
              Attached File Preview ({ext ? `.${ext.toUpperCase()}` : 'Document'})
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {extractedText && (
                <button
                  type="button"
                  onClick={handleLoadExtracted}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#5C0F1B] text-white text-xs font-semibold hover:bg-[#470B14]"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Load into Print-Ready Editor
                </button>
              )}
              <a
                href={primaryFileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DECBB0] bg-white text-[#5C0F1B] text-xs font-semibold hover:bg-[#F5EFE4]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Full File
              </a>
              <a
                href={primaryFileUrl}
                download
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DECBB0] bg-white text-[#5C0F1B] text-xs font-semibold hover:bg-[#F5EFE4]"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </a>
            </div>
          </div>

          {ext === 'pdf' ? (
            <iframe
              src={primaryFileUrl}
              title={`PDF Preview ${submission.reference_id}`}
              className="flex-1 w-full min-h-[420px] bg-white"
            />
          ) : extracting ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-[#6B5648] gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#5C0F1B]" />
              <p className="text-xs font-medium">Extracting readable text from .{ext} document...</p>
            </div>
          ) : extractedText !== null ? (
            <div className="flex-1 overflow-auto p-5">
              <pre
                className="whitespace-pre-wrap text-sm leading-relaxed text-[#2D1E1A] bg-white p-5 rounded-xl border border-[#E6DAC6]"
                style={{ fontFamily: "'Noto Serif Devanagari', Georgia, serif" }}
              >
                {extractedText || '(Document contained no extractable plain text)'}
              </pre>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-3">
              <FileText className="w-10 h-10 text-[#C8A24A]" />
              <p className="text-sm font-medium text-[#5C4639]">
                {extractError || 'Inline preview is not supported for this file type.'}
              </p>
              <a
                href={primaryFileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5C0F1B] text-white text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Download / Open File
              </a>
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-[320px]">
          {/* Live Metrics & Editor Helpers */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-white border-b border-[#E6DAC6]">
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#6B5648]">
              <span>
                <strong className="text-[#5C0F1B]">{metrics.words}</strong> Words
              </span>
              <span>•</span>
              <span>
                <strong className="text-[#5C0F1B]">{metrics.chars}</strong> Chars
              </span>
              <span>•</span>
              <span>
                <strong className="text-[#5C0F1B]">{metrics.paragraphs}</strong> Paragraphs
              </span>
              <span>•</span>
              <span>
                <strong className="text-[#5C0F1B]">{metrics.readingMins} min</strong> read
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {extractedText && (
                <button
                  type="button"
                  onClick={handleLoadExtracted}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#C8A24A] bg-[#FAF5EB] text-[#5C0F1B] text-[11px] font-semibold hover:bg-[#F3E9D4]"
                >
                  <Upload className="w-3 h-3" />
                  Load .{ext.toUpperCase()} Text
                </button>
              )}
              <button
                type="button"
                onClick={handleCleanFormatting}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DECBB0] bg-white text-[#5C0F1B] text-[11px] font-semibold hover:bg-[#F5EFE4]"
              >
                <Sparkles className="w-3 h-3 text-[#C8A24A]" />
                Clean Formatting
              </button>
              <button
                type="button"
                onClick={() => setCompareMode((c) => !c)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                  compareMode
                    ? 'bg-[#C8A24A] text-[#2A090F] border-[#B48C33]'
                    : 'bg-white text-[#5C0F1B] border-[#DECBB0]'
                }`}
              >
                <GitCompare className="w-3 h-3" />
                {compareMode ? 'Exit Compare' : 'Compare Original vs Edited'}
              </button>
            </div>
          </div>

          {/* Editor / Compare Body */}
          {compareMode ? (
            <div className="flex-1 grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E6DAC6] overflow-hidden">
              <div className="flex flex-col overflow-auto p-4 bg-[#FAF5EB]/50">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#7A5E4D] mb-2">
                  Original Submission / Extracted Text
                </div>
                <pre
                  className="whitespace-pre-wrap text-sm leading-relaxed text-[#4A372F]"
                  style={{ fontFamily: "'Noto Serif Devanagari', Georgia, serif" }}
                >
                  {originalComparisonText || '(Empty)'}
                </pre>
              </div>
              <div className="flex flex-col overflow-auto p-4 bg-white">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5C0F1B] mb-2">
                  Print-Ready Edited Copy
                </div>
                <textarea
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  className="flex-1 w-full min-h-[260px] resize-none outline-none text-sm leading-relaxed text-[#241715]"
                  style={{ fontFamily: "'Noto Serif Devanagari', 'Playfair Display', Georgia, serif" }}
                  placeholder="Edit or proofread the print-ready text here..."
                />
              </div>
            </div>
          ) : (
            <div className="flex-1 p-4 bg-white flex flex-col">
              <textarea
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                className="flex-1 w-full min-h-[300px] resize-none outline-none text-[15px] leading-relaxed text-[#241715]"
                style={{ fontFamily: "'Noto Serif Devanagari', 'Playfair Display', Georgia, serif" }}
                placeholder="Write or proofread the print-ready article, poem, or caption here..."
              />
            </div>
          )}

          {/* Footer Save Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#FAF5EB] border-t border-[#E6DAC6]">
            <span className="text-[11px] text-[#7A5E4D]">
              Non-destructive: saves to <code className="font-mono">edited_content</code> without altering contributor&apos;s original.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DECBB0] bg-white text-[#5C0F1B] text-xs font-semibold hover:bg-[#F5EFE4]"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Print-Ready Text'}
              </button>
              {canSave && (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#5C0F1B] text-white text-xs font-semibold hover:bg-[#470B14] disabled:opacity-60"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save Print-Ready Copy
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
