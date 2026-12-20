import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Instagram,
  LayoutTemplate,
  Loader2,
  Send,
  X,
} from 'lucide-react';
import type { SubmissionCommentRow, SubmissionRow, SubmissionScoreRow } from '../types';
import { getStatusStyle, STATUS_OPTIONS } from '../helpers';
import { PhotoEditStudio } from './PhotoEditStudio';
import { ArticleWorkbench } from './ArticleWorkbench';
import { SamLogo } from '../../components/SamLogo';
import { SamWorkbenchPanel } from './SamWorkbenchPanel';
import { MagazinePageComposer } from '../creative/MagazinePageComposer';
import { SocialMediaKit } from '../creative/SocialMediaKit';
import { SubmissionScorecard } from '../workflow/SubmissionScorecard';
import { SubmissionComments } from '../workflow/SubmissionComments';

interface ProReviewWorkbenchProps {
  open: boolean;
  submissions: SubmissionRow[];
  activeReferenceId: string | null;
  onSelectReferenceId: (refId: string) => void;
  onClose: () => void;
  isBlindViewer: boolean;
  canEditSubmissions: boolean;
  onSaveSubmission: (
    refId: string,
    payload: { status: string; editorial_note: string | null; internal_note: string | null }
  ) => Promise<{ ok: boolean; error?: string }>;
  onSaveEditorialEdit: (
    refId: string,
    patch: {
      edited_content?: string | null;
      edited_file_url?: string | null;
      editorial_edits_meta?: Record<string, unknown> | null;
    },
    auditAction: 'submission.media_edited' | 'submission.text_edited' | 'submission.checklist_updated',
    auditSummary: string
  ) => Promise<boolean>;
  onNotify: (kind: 'success' | 'error' | 'info', message: string) => void;
  currentUserEmail?: string;
  currentUserRole?: string;
  scoresBySubKey?: Record<string, SubmissionScoreRow[]>;
  commentsBySubKey?: Record<string, SubmissionCommentRow[]>;
  onScoreSaved?: (row: SubmissionScoreRow) => void;
  onCommentAdded?: (row: SubmissionCommentRow) => void;
}

interface ReviewChecklistState {
  originality: boolean;
  relevance_the_zero: boolean;
  print_quality: boolean;
}

function isImageFileUrl(url?: string | null): boolean {
  if (!url) return false;
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  return /\.(jpe?g|png|webp|gif)$/.test(clean);
}

function getMaskedAuthor(referenceId: string): string {
  const clean = (referenceId || '').trim();
  const last4 = clean.length >= 4 ? clean.slice(-4).toUpperCase() : clean.toUpperCase() || 'ANON';
  return `Anonymous Contributor (#${last4})`;
}

function parseChecklist(meta?: Record<string, unknown> | null): ReviewChecklistState {
  const raw =
    meta && typeof meta === 'object'
      ? (meta.review_checklist as Record<string, unknown> | undefined)
      : undefined;
  return {
    originality: Boolean(raw?.originality),
    relevance_the_zero: Boolean(raw?.relevance_the_zero),
    print_quality: Boolean(raw?.print_quality),
  };
}

export const ProReviewWorkbench = React.memo(function ProReviewWorkbench({
  open,
  submissions,
  activeReferenceId,
  onSelectReferenceId,
  onClose,
  isBlindViewer,
  canEditSubmissions,
  onSaveSubmission,
  onSaveEditorialEdit,
  onNotify,
  currentUserEmail = '',
  currentUserRole = 'reviewer',
  scoresBySubKey = {},
  commentsBySubKey = {},
  onScoreSaved,
  onCommentAdded,
}: ProReviewWorkbenchProps) {
  const currentIndex = useMemo(
    () => submissions.findIndex((s) => s.reference_id === activeReferenceId),
    [submissions, activeReferenceId]
  );

  const submission = currentIndex >= 0 ? submissions[currentIndex] : null;

  const [statusDraft, setStatusDraft] = useState<string>('Pending');
  const [editorialNoteDraft, setEditorialNoteDraft] = useState<string>('');
  const [internalNoteDraft, setInternalNoteDraft] = useState<string>('');
  const [checklist, setChecklist] = useState<ReviewChecklistState>({
    originality: false,
    relevance_the_zero: false,
    print_quality: false,
  });
  const [compareV1Open, setCompareV1Open] = useState<boolean>(false);
  const [savingReview, setSavingReview] = useState<boolean>(false);
  const [rightTab, setRightTab] = useState<'review' | 'scorecard' | 'discussion' | 'ai'>('review');
  const [leftTab, setLeftTab] = useState<'file1' | 'file2' | 'article' | 'page_layout' | 'social_kit'>('file1');
  const [liveArticleText, setLiveArticleText] = useState<string>('');
  const [internalDuplicateBadge, setInternalDuplicateBadge] = useState<string | null>(null);
  const [externalDraftOverride, setExternalDraftOverride] = useState<{
    version: number;
    text: string;
  } | null>(null);

  useEffect(() => {
    document.body.dataset.samWorkbenchOpen = open ? '1' : '0';
    window.dispatchEvent(new Event('sam-workbench-toggle'));
    return () => {
      document.body.dataset.samWorkbenchOpen = '0';
      window.dispatchEvent(new Event('sam-workbench-toggle'));
    };
  }, [open]);

  const file1IsImage = useMemo(
    () => isImageFileUrl(submission?.content_file_1_url),
    [submission?.content_file_1_url]
  );
  const file2IsImage = useMemo(
    () => isImageFileUrl(submission?.content_file_2_url),
    [submission?.content_file_2_url]
  );

  // Sync draft fields when switching submissions
  useEffect(() => {
    if (!submission) return;
    setStatusDraft(submission.status || 'Pending');
    setEditorialNoteDraft(submission.editorial_note || '');
    setInternalNoteDraft(submission.internal_note || '');
    setChecklist(parseChecklist(submission.editorial_edits_meta));
    setRightTab('review');
    setLiveArticleText(submission.edited_content ?? submission.title_description ?? '');
    setInternalDuplicateBadge(null);
    setExternalDraftOverride(null);

    if (submission.content_file_1_url) {
      setLeftTab(isImageFileUrl(submission.content_file_1_url) ? 'file1' : 'article');
    } else {
      setLeftTab('article');
    }
  }, [submission]);

  const handleActiveTextChange = useCallback((text: string, dupSummary: string) => {
    setLiveArticleText(text);
    setInternalDuplicateBadge(dupSummary);
  }, []);

  const handleApplyTextFromSam = useCallback((nextText: string) => {
    setExternalDraftOverride((prev) => ({
      version: (prev?.version ?? 0) + 1,
      text: nextText,
    }));
    setLiveArticleText(nextText);
    setLeftTab('article');
  }, []);

  const handleInsertNoteFromSam = useCallback((noteText: string) => {
    setEditorialNoteDraft(noteText);
    setRightTab('review');
  }, []);

  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      onSelectReferenceId(submissions[currentIndex - 1].reference_id);
    }
  }, [currentIndex, onSelectReferenceId, submissions]);

  const handleNext = useCallback(() => {
    if (currentIndex >= 0 && currentIndex < submissions.length - 1) {
      onSelectReferenceId(submissions[currentIndex + 1].reference_id);
    }
  }, [currentIndex, onSelectReferenceId, submissions]);

  // Esc key handler
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleSaveStatusAndNotify = useCallback(async () => {
    if (!submission || !canEditSubmissions) return;
    setSavingReview(true);
    try {
      const res = await onSaveSubmission(submission.reference_id, {
        status: statusDraft,
        editorial_note: editorialNoteDraft.trim() || null,
        internal_note: internalNoteDraft.trim() || null,
      });
      if (res.ok) {
        // Also persist quick checklist silently if changed
        const existingMeta =
          submission.editorial_edits_meta && typeof submission.editorial_edits_meta === 'object'
            ? submission.editorial_edits_meta
            : {};
        await onSaveEditorialEdit(
          submission.reference_id,
          {
            editorial_edits_meta: {
              ...existingMeta,
              review_checklist: checklist,
            },
          },
          'submission.checklist_updated',
          `Updated review checklist for ${submission.reference_id}`
        );
      }
    } finally {
      setSavingReview(false);
    }
  }, [
    canEditSubmissions,
    checklist,
    editorialNoteDraft,
    internalNoteDraft,
    onSaveEditorialEdit,
    onSaveSubmission,
    statusDraft,
    submission,
  ]);

  const handleSaveEditedImage = useCallback(
    async (patch: { edited_file_url: string; editorial_edits_meta: Record<string, unknown> }) => {
      if (!submission) return false;
      const existingMeta =
        submission.editorial_edits_meta && typeof submission.editorial_edits_meta === 'object'
          ? submission.editorial_edits_meta
          : {};
      return onSaveEditorialEdit(
        submission.reference_id,
        {
          edited_file_url: patch.edited_file_url,
          editorial_edits_meta: {
            ...existingMeta,
            ...patch.editorial_edits_meta,
            review_checklist: checklist,
          },
        },
        'submission.media_edited',
        `Saved non-destructive edited image for ${submission.reference_id}`
      );
    },
    [checklist, onSaveEditorialEdit, submission]
  );

  const handleSaveEditedContent = useCallback(
    async (editedContent: string) => {
      if (!submission) return false;
      return onSaveEditorialEdit(
        submission.reference_id,
        { edited_content: editedContent },
        'submission.text_edited',
        `Saved print-ready edited text for ${submission.reference_id}`
      );
    },
    [onSaveEditorialEdit, submission]
  );

  if (!open || !submission) return null;

  const statusStyle = getStatusStyle(submission.status);
  const contributorLabel = isBlindViewer
    ? getMaskedAuthor(submission.reference_id)
    : `${submission.full_name}${submission.semester_class ? ` (${submission.semester_class})` : ''}`;

  return (
    <div
      className="fixed inset-0 z-[9000] flex flex-col bg-[#F5EFE4] text-[#241715]"
      role="dialog"
      aria-modal="true"
      aria-label={`Pro Review Workbench for ${submission.reference_id}`}
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-[#FFFDF9] border-b border-[#E2D4BE] shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-xs sm:text-sm font-bold px-2.5 py-1 rounded-lg bg-[#5C0F1B] text-[#F9E7B2]">
            {submission.reference_id}
          </span>
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FAF5EB] border border-[#DECBB0] text-[#5C0F1B]">
            {submission.submission_type || submission.submission_category}
          </span>
          <span
            className="px-2.5 py-1 rounded-full text-xs font-bold border"
            style={{
              background: statusStyle.bg,
              color: statusStyle.color,
              borderColor: statusStyle.border,
            }}
          >
            {submission.status}
          </span>
          {(submission.previous_versions?.length || 0) > 0 && (
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
              v{(submission.revision_count || submission.previous_versions?.length || 1) + 1} (Revised)
            </span>
          )}
          <span className="text-xs sm:text-sm font-semibold text-[#4A372F] inline-flex items-center gap-1.5">
            {isBlindViewer && <EyeOff className="w-3.5 h-3.5 text-[#9A7428]" />}
            {contributorLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline text-xs font-mono text-[#7A5E4D] mr-1">
            {currentIndex + 1} / {submissions.length}
          </span>
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentIndex <= 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#DECBB0] bg-white text-[#5C0F1B] text-xs font-semibold hover:bg-[#FAF5EB] disabled:opacity-40"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <button
            type="button"
            onClick={handleNext}
            disabled={currentIndex < 0 || currentIndex >= submissions.length - 1}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#DECBB0] bg-white text-[#5C0F1B] text-xs font-semibold hover:bg-[#FAF5EB] disabled:opacity-40"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#5C0F1B] text-white text-xs font-semibold hover:bg-[#470B14]"
            title="Close Workbench (Esc)"
          >
            <X className="w-3.5 h-3.5" />
            Close
          </button>
        </div>
      </header>

      {/* Main Split Body */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Pane (~65% desktop) */}
        <section className="lg:w-[65%] w-full flex-1 min-h-0 flex flex-col p-3 sm:p-4 overflow-hidden">
          {/* Attachment / Workspace Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
            {submission.content_file_1_url && file1IsImage && (
              <button
                type="button"
                onClick={() => setLeftTab('file1')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                  leftTab === 'file1'
                    ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                    : 'bg-[#FFFDF9] text-[#5C0F1B] border-[#DECBB0]'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Photo / Artwork Studio
              </button>
            )}
            {submission.content_file_2_url && (
              <button
                type="button"
                onClick={() => setLeftTab('file2')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                  leftTab === 'file2'
                    ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                    : 'bg-[#FFFDF9] text-[#5C0F1B] border-[#DECBB0]'
                }`}
              >
                {file2IsImage ? (
                  <ImageIcon className="w-3.5 h-3.5" />
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
                Attachment 2
              </button>
            )}
            <button
              type="button"
              onClick={() => setLeftTab('article')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                leftTab === 'article'
                  ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                  : 'bg-[#FFFDF9] text-[#5C0F1B] border-[#DECBB0]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Article / Document Workbench
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('page_layout')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                leftTab === 'page_layout'
                  ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                  : 'bg-[#FFFDF9] text-[#5C0F1B] border-[#DECBB0]'
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              Page Layout
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('social_kit')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                leftTab === 'social_kit'
                  ? 'bg-[#5C0F1B] text-white border-[#5C0F1B]'
                  : 'bg-[#FFFDF9] text-[#5C0F1B] border-[#DECBB0]'
              }`}
            >
              <Instagram className="w-3.5 h-3.5" />
              Social Kit
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
            {leftTab === 'file1' && submission.content_file_1_url && file1IsImage ? (
              <PhotoEditStudio
                referenceId={submission.reference_id}
                originalUrl={submission.content_file_1_url}
                editedFileUrl={submission.edited_file_url}
                editorialEditsMeta={submission.editorial_edits_meta}
                canSave={canEditSubmissions}
                onSaveEditedImage={handleSaveEditedImage}
                onNotify={onNotify}
              />
            ) : leftTab === 'file2' && submission.content_file_2_url ? (
              file2IsImage ? (
                <PhotoEditStudio
                  referenceId={`${submission.reference_id}-att2`}
                  originalUrl={submission.content_file_2_url}
                  editedFileUrl={null}
                  editorialEditsMeta={null}
                  canSave={canEditSubmissions}
                  onSaveEditedImage={handleSaveEditedImage}
                  onNotify={onNotify}
                />
              ) : (
                <ArticleWorkbench
                  submission={submission}
                  allActiveSubmissions={submissions}
                  primaryFileUrl={submission.content_file_2_url}
                  canSave={canEditSubmissions}
                  onSaveEditedContent={handleSaveEditedContent}
                  onNotify={onNotify}
                  externalDraftOverride={externalDraftOverride}
                  onActiveTextChange={handleActiveTextChange}
                />
              )
            ) : leftTab === 'page_layout' ? (
              <div className="h-full overflow-y-auto rounded-2xl border border-[#E6DAC6]">
                <MagazinePageComposer
                  submissions={submissions}
                  initialRefId={submission.reference_id}
                  isBlindViewer={isBlindViewer}
                  canSave={canEditSubmissions}
                  onNotify={onNotify}
                />
              </div>
            ) : leftTab === 'social_kit' ? (
              <div className="h-full overflow-y-auto rounded-2xl border border-[#E6DAC6]">
                <SocialMediaKit
                  submissions={submissions}
                  initialRefId={submission.reference_id}
                  isBlindViewer={isBlindViewer}
                  onNotify={onNotify}
                />
              </div>
            ) : (
              <ArticleWorkbench
                submission={submission}
                allActiveSubmissions={submissions}
                primaryFileUrl={!file1IsImage ? submission.content_file_1_url : null}
                canSave={canEditSubmissions}
                onSaveEditedContent={handleSaveEditedContent}
                onNotify={onNotify}
                externalDraftOverride={externalDraftOverride}
                onActiveTextChange={handleActiveTextChange}
              />
            )}
          </div>
        </section>

        {/* Right Pane (~35% desktop) */}
        <aside className="lg:w-[35%] w-full border-t lg:border-t-0 lg:border-l border-[#E2D4BE] bg-[#FFFDF9] flex flex-col min-h-0 overflow-y-auto">
          {/* Right Pane Sub-Tabs */}
          <div className="flex flex-wrap border-b border-[#E6DAC6] px-4 pt-3 gap-1.5 bg-[#FAF5EB]">
            <button
              type="button"
              onClick={() => setRightTab('review')}
              className={`px-2.5 py-2 text-xs font-bold border-b-2 transition ${
                rightTab === 'review'
                  ? 'border-[#5C0F1B] text-[#5C0F1B]'
                  : 'border-transparent text-[#7A5E4D] hover:text-[#5C0F1B]'
              }`}
            >
              Review Controls
            </button>
            <button
              type="button"
              onClick={() => setRightTab('scorecard')}
              className={`px-2.5 py-2 text-xs font-bold border-b-2 transition ${
                rightTab === 'scorecard'
                  ? 'border-[#5C0F1B] text-[#5C0F1B]'
                  : 'border-transparent text-[#7A5E4D] hover:text-[#5C0F1B]'
              }`}
            >
              Scorecard
            </button>
            <button
              type="button"
              onClick={() => setRightTab('discussion')}
              className={`px-2.5 py-2 text-xs font-bold border-b-2 transition ${
                rightTab === 'discussion'
                  ? 'border-[#5C0F1B] text-[#5C0F1B]'
                  : 'border-transparent text-[#7A5E4D] hover:text-[#5C0F1B]'
              }`}
            >
              Discussion (
              {(commentsBySubKey[submission.id || submission.reference_id] ||
                commentsBySubKey[submission.reference_id] ||
                []
              ).length}
              )
            </button>
            <button
              type="button"
              onClick={() => setRightTab('ai')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-bold border-b-2 transition ${
                rightTab === 'ai'
                  ? 'border-[#5C0F1B] text-[#5C0F1B]'
                  : 'border-transparent text-[#7A5E4D] hover:text-[#5C0F1B]'
              }`}
            >
              <SamLogo size={16} variant="maroon" />
              SAM AI
            </button>
          </div>

          {rightTab === 'review' ? (
            <div className="p-4 sm:p-5 space-y-5 flex-1">
              {/* Blind Review Notice or Contributor Details */}
              {isBlindViewer ? (
                <div className="p-3 rounded-xl bg-[#FAF5EB] border border-[#DECBB0] text-xs text-[#6B5648] flex items-start gap-2">
                  <EyeOff className="w-4 h-4 text-[#9A7428] shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-[#5C0F1B]">Blind Review Active:</strong> Personal
                    identifiers, contact details, and portrait are hidden for unbiased evaluation.
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-[#FAF5EB] border border-[#E6DAC6] text-xs space-y-1">
                  <div className="font-bold text-[#5C0F1B] text-sm">{submission.full_name}</div>
                  <div className="text-[#6B5648]">
                    {submission.designation || submission.contributed_by}
                    {submission.semester_class ? ` • ${submission.semester_class}` : ''}
                    {submission.id_number ? ` • ID: ${submission.id_number}` : ''}
                  </div>
                  <div className="text-[#7A5E4D] break-all">{submission.email}</div>
                </div>
              )}

              {/* Quick Review Checklist */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#5C0F1B]">
                  Quick Review Checklist
                </div>
                <div className="space-y-2 p-3.5 rounded-xl bg-[#FAF5EB]/70 border border-[#E6DAC6]">
                  {(
                    [
                      ['originality', 'Originality & Authenticity'],
                      ['relevance_the_zero', 'Relevance to "The Zero (शून्य)"'],
                      ['print_quality', 'Print & Editorial Quality'],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2.5 text-xs font-medium text-[#3D2B24] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checklist[key]}
                        disabled={!canEditSubmissions}
                        onChange={(e) =>
                          setChecklist((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[#5C0F1B] rounded"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Status Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#5C0F1B]">
                  Editorial Status
                </label>
                <select
                  value={statusDraft}
                  disabled={!canEditSubmissions}
                  onChange={(e) => setStatusDraft(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DECBB0] bg-white text-sm font-semibold text-[#241715] focus:outline-none focus:border-[#5C0F1B]"
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {/* Editorial Note */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#5C0F1B]">
                  Editorial Note (Visible to Contributor)
                </label>
                <textarea
                  rows={4}
                  value={editorialNoteDraft}
                  disabled={!canEditSubmissions}
                  onChange={(e) => setEditorialNoteDraft(e.target.value)}
                  placeholder="Write constructive feedback or publication confirmation notes..."
                  className="w-full px-3 py-2.5 rounded-xl border border-[#DECBB0] bg-white text-xs sm:text-sm text-[#241715] focus:outline-none focus:border-[#5C0F1B]"
                />
              </div>

              {/* Internal Note */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#7A5E4D]">
                  Internal Desk Note (Private)
                </label>
                <textarea
                  rows={2}
                  value={internalNoteDraft}
                  disabled={!canEditSubmissions}
                  onChange={(e) => setInternalNoteDraft(e.target.value)}
                  placeholder="Private notes for editorial board..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E6DAC6] bg-[#FAF5EB]/50 text-xs text-[#241715] focus:outline-none focus:border-[#5C0F1B]"
                />
              </div>

              {/* Save Status + Notify */}
              {canEditSubmissions && (
                <button
                  type="button"
                  onClick={handleSaveStatusAndNotify}
                  disabled={savingReview}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#5C0F1B] text-white text-sm font-bold hover:bg-[#470B14] disabled:opacity-60 shadow-sm"
                >
                  {savingReview ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  Save Status + Notify Contributor
                </button>
              )}

              {/* Non-destructive indicator */}
              <div className="flex items-center gap-2 text-[11px] text-[#7A5E4D] pt-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  Edits are saved non-destructively to separate archival columns.
                </span>
              </div>

              {/* Revision Magic Link Copy */}
              {submission.status === 'Needs Revision' && submission.revision_token && (
                <button
                  type="button"
                  onClick={async () => {
                    const link = `${window.location.origin}/revise/${encodeURIComponent(
                      submission.reference_id
                    )}?token=${encodeURIComponent(submission.revision_token || '')}`;
                    await navigator.clipboard.writeText(link);
                    onNotify('success', 'Copied contributor Revision Magic Link.');
                  }}
                  className="w-full py-2 px-3 rounded-xl border border-[#C8A24A] bg-[#FAF5EB] text-[#5C0F1B] text-xs font-bold hover:bg-[#F2E7D3]"
                >
                  Copy Revision Link
                </button>
              )}

              {/* Compare v1 vs v2 */}
              {submission.previous_versions && submission.previous_versions.length > 0 && (
                <div className="p-3 rounded-xl bg-[#FAF5EB] border border-[#DECBB0] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#5C0F1B]">
                      Revision History ({submission.previous_versions.length} prior)
                    </span>
                    <button
                      type="button"
                      onClick={() => setCompareV1Open((v) => !v)}
                      className="text-[11px] font-bold underline text-[#5C0F1B]"
                    >
                      {compareV1Open ? 'Hide v1' : 'Compare v1 vs v2'}
                    </button>
                  </div>
                  {compareV1Open && (
                    <div className="p-2.5 rounded-lg bg-white border border-[#E6DAC6] text-[11px] space-y-1 max-h-40 overflow-y-auto">
                      <div className="font-bold text-[#9A7428] uppercase text-[10px]">
                        Archived v1 Draft
                      </div>
                      <p className="whitespace-pre-wrap text-[#4A372F]">
                        {submission.previous_versions[0]?.title_description}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : rightTab === 'scorecard' ? (
            <div className="p-4 sm:p-5 flex-1">
              <SubmissionScorecard
                submissionKey={submission.id || submission.reference_id}
                referenceId={submission.reference_id}
                currentUserEmail={currentUserEmail}
                currentUserRole={currentUserRole}
                canScore={canEditSubmissions}
                scores={
                  scoresBySubKey[submission.id || submission.reference_id] ||
                  scoresBySubKey[submission.reference_id] ||
                  []
                }
                onScoreSaved={(row) => onScoreSaved?.(row)}
                onNotify={onNotify}
              />
            </div>
          ) : rightTab === 'discussion' ? (
            <div className="p-4 sm:p-5 flex-1">
              <SubmissionComments
                submissionKey={submission.id || submission.reference_id}
                currentUserEmail={currentUserEmail}
                currentUserRole={currentUserRole}
                comments={
                  commentsBySubKey[submission.id || submission.reference_id] ||
                  commentsBySubKey[submission.reference_id] ||
                  []
                }
                onCommentAdded={(row) => onCommentAdded?.(row)}
                onNotify={onNotify}
              />
            </div>
          ) : (
            <SamWorkbenchPanel
              referenceId={submission.reference_id}
              category={submission.submission_type || submission.submission_category}
              activeText={liveArticleText}
              internalDuplicateBadge={internalDuplicateBadge}
              canEdit={canEditSubmissions}
              onApplyTextToEditor={handleApplyTextFromSam}
              onInsertEditorialNote={handleInsertNoteFromSam}
              onNotify={onNotify}
            />
          )}
        </aside>
      </div>
    </div>
  );
});
