import { useState, useMemo, useEffect, useRef } from 'react';
import { Eye, EyeOff, Keyboard, MessageSquare, Package } from 'lucide-react';
import { KeyboardShortcutsModal } from './workflow/KeyboardShortcutsModal';
import type {
  PrePressChecklist,
  PrintMode,
  SubmissionMetaLocal,
  SubmissionRow,
  ViewMode,
} from './types';
import {
  buildWhatsAppHref,
  COMMS_TEMPLATES,
  DEFAULT_META,
  estimateAbstractMetrics,
  exportSubmissionsCsv,
  getDuplicateMap,
  getStatusStyle,
  STATUS_OPTIONS,
  SUBMISSION_TYPES,
} from './helpers';

interface ManuscriptWorkspaceProps {
  submissions: SubmissionRow[];
  loading: boolean;
  error: string;
  selectedRef: string | null;
  onSelectRef: (refId: string | null) => void;
  metaMap: Record<string, SubmissionMetaLocal>;
  onUpdateMeta: (refId: string, updater: (prev: SubmissionMetaLocal) => SubmissionMetaLocal) => void;
  onUpdateEditorialScores: (refId: string, field: 'originality' | 'themeZero' | 'craft', value: number) => Promise<void>;
  onTogglePrepressChecklist: (refId: string, field: keyof PrePressChecklist) => Promise<void>;
  onSaveSubmission: (
    refId: string,
    payload: { status: string; editorial_note: string | null; internal_note: string | null }
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteSubmission: (refId: string) => Promise<{ ok: boolean; error?: string }>;
  onBulkStatusChange: (refIds: string[], nextStatus: string) => Promise<void>;
  onRefresh: () => void;
  onOpenPrint: (mode: PrintMode) => void;
  canDeleteSubmissions: boolean;
  canEditSubmissions: boolean;
  canPrintCertificates: boolean;
  blindReviewGlobal?: boolean;
  canOverrideBlindReview?: boolean;
  defaultCategoryFilter?: 'PHOTOGRAPHY' | 'DESIGN' | null;
  onOpenWorkbench?: (refId: string) => void;
  avgScoreMap?: Record<string, { avg: number; count: number }>;
  commentCountMap?: Record<string, number>;
  canExportPrintPack?: boolean;
  onOpenPrintPack?: () => void;
}

const getMaskedAuthorName = (referenceId: string): string => {
  const clean = (referenceId || '').trim();
  const last4 = clean.length >= 4 ? clean.slice(-4).toUpperCase() : clean.toUpperCase() || 'ANON';
  return `Anonymous Contributor (#${last4})`;
};

export default function ManuscriptWorkspace({
  submissions,
  loading,
  error,
  selectedRef,
  onSelectRef,
  metaMap,
  onUpdateMeta,
  onUpdateEditorialScores,
  onTogglePrepressChecklist,
  onSaveSubmission,
  onDeleteSubmission,
  onBulkStatusChange,
  onRefresh,
  onOpenPrint,
  canDeleteSubmissions,
  canEditSubmissions,
  canPrintCertificates,
  blindReviewGlobal = false,
  canOverrideBlindReview = false,
  defaultCategoryFilter = null,
  onOpenWorkbench,
  avgScoreMap = {},
  commentCountMap = {},
  canExportPrintPack = false,
  onOpenPrintPack,
}: ManuscriptWorkspaceProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [deskScopeOnly, setDeskScopeOnly] = useState<boolean>(Boolean(defaultCategoryFilter));
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [paperReader, setPaperReader] = useState(false);
  const [localBlindPreview, setLocalBlindPreview] = useState(false);
  const [revealedRefs, setRevealedRefs] = useState<Record<string, boolean>>({});

  const blindModeActive = blindReviewGlobal || (canOverrideBlindReview && localBlindPreview);
  const isEntryBlind = (refId: string): boolean => {
    if (!blindModeActive) return false;
    if (canOverrideBlindReview && blindReviewGlobal && revealedRefs[refId]) return false;
    return true;
  };
  const displayAuthor = (item: SubmissionRow): string =>
    isEntryBlind(item.reference_id) ? getMaskedAuthorName(item.reference_id) : item.full_name;
  const toggleRevealRef = (refId: string) => {
    setRevealedRefs((prev) => ({ ...prev, [refId]: !prev[refId] }));
  };

  const selectedEntry = useMemo(
    () => submissions.find((s) => s.reference_id === selectedRef) || null,
    [submissions, selectedRef]
  );

  const [draftRef, setDraftRef] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState('Received');
  const [editNote, setEditNote] = useState('');
  const [internalNote, setInternalNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [waMessage, setWaMessage] = useState('');
  const [showWaBox, setShowWaBox] = useState(false);
  const [selectedBulk, setSelectedBulk] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState('Under Review');
  const [copiedId, setCopiedId] = useState(false);
  const [sortByScore, setSortByScore] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [draggedRefId, setDraggedRefId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  if (selectedEntry && selectedEntry.reference_id !== draftRef) {
    setDraftRef(selectedEntry.reference_id);
    setEditStatus(selectedEntry.status || 'Received');
    setEditNote(selectedEntry.editorial_note || '');
    setInternalNote(selectedEntry.internal_note || '');
    setWaMessage(COMMS_TEMPLATES[0].build(selectedEntry));
    setShowWaBox(false);
    setFeedback(null);
    setConfirmDelete(false);
  }

  const duplicateMap = useMemo(() => getDuplicateMap(submissions), [submissions]);

  const stats = useMemo(
    () => ({
      total: submissions.length,
      unread: submissions.filter((s) => (s.status || 'Received') === 'Received').length,
      inProgress: submissions.filter((s) =>
        ['Read', 'Under Review', 'Edited', 'Revision Needed'].includes(s.status || '')
      ).length,
      published: submissions.filter((s) => ['Reviewed', 'Published'].includes(s.status || '')).length,
    }),
    [submissions]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((item) => {
      const st = item.status || 'Received';
      if (statusFilter !== 'ALL' && st !== statusFilter) return false;
      if (typeFilter !== 'ALL' && item.submission_type !== typeFilter) return false;
      if (defaultCategoryFilter && deskScopeOnly) {
        const hay = `${item.submission_category || ''} ${item.submission_type || ''}`.toLowerCase();
        if (defaultCategoryFilter === 'PHOTOGRAPHY') {
          if (!/(photo|photography|visual)/i.test(hay)) return false;
        } else if (defaultCategoryFilter === 'DESIGN') {
          if (!/(drawing|painting|artwork|design|graphic|visual)/i.test(hay)) return false;
        }
      }
      if (onlyDuplicates && !duplicateMap[item.reference_id]) return false;
      if (!q) return true;
      const blind = isEntryBlind(item.reference_id);
      return (
        item.reference_id.toLowerCase().includes(q) ||
        (!blind && item.full_name.toLowerCase().includes(q)) ||
        (!blind && item.email.toLowerCase().includes(q)) ||
        item.submission_type.toLowerCase().includes(q) ||
        (item.title_description || '').toLowerCase().includes(q)
      );
    }).sort((a, b) => {
      if (!sortByScore) return 0;
      const sa = (avgScoreMap[a.id || a.reference_id] || avgScoreMap[a.reference_id])?.avg ?? -1;
      const sb = (avgScoreMap[b.id || b.reference_id] || avgScoreMap[b.reference_id])?.avg ?? -1;
      return sb - sa;
    });
  }, [submissions, searchQuery, statusFilter, typeFilter, defaultCategoryFilter, deskScopeOnly, onlyDuplicates, duplicateMap, blindModeActive, canOverrideBlindReview, blindReviewGlobal, revealedRefs, sortByScore, avgScoreMap]);

  // Studio keyboard shortcuts (disabled while typing in inputs/textareas/selects)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        if (shortcutsOpen) setShortcutsOpen(false);
        return;
      }
      if (isTyping) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
      } else if (e.key.toLowerCase() === 'j' && filtered.length > 0) {
        e.preventDefault();
        const idx = filtered.findIndex((s) => s.reference_id === selectedRef);
        const nextIdx = idx < 0 ? 0 : Math.min(filtered.length - 1, idx + 1);
        onSelectRef(filtered[nextIdx].reference_id);
      } else if (e.key.toLowerCase() === 'k' && filtered.length > 0) {
        e.preventDefault();
        const idx = filtered.findIndex((s) => s.reference_id === selectedRef);
        const prevIdx = idx <= 0 ? 0 : idx - 1;
        onSelectRef(filtered[prevIdx].reference_id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filtered, onSelectRef, selectedRef, shortcutsOpen]);

  const activeMeta: SubmissionMetaLocal = selectedEntry
    ? { ...DEFAULT_META, ...(metaMap[selectedEntry.reference_id] || {}) }
    : DEFAULT_META;

  const metrics = selectedEntry
    ? estimateAbstractMetrics(selectedEntry.title_description)
    : { words: 0, chars: 0, mins: 1 };

  const toggleBulkId = (refId: string) => {
    setSelectedBulk((prev) =>
      prev.includes(refId) ? prev.filter((id) => id !== refId) : [...prev, refId]
    );
  };

  const handleSave = async (forcedStatus?: string) => {
    if (!selectedEntry) return;
    const nextSt = forcedStatus || editStatus;
    setSaving(true);
    setFeedback(null);
    const res = await onSaveSubmission(selectedEntry.reference_id, {
      status: nextSt,
      editorial_note: editNote.trim() || null,
      internal_note: internalNote.trim() || null,
    });
    setSaving(false);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error || 'Could not save changes.' });
      return;
    }
    setEditStatus(nextSt);
    onUpdateMeta(selectedEntry.reference_id, (m) => ({
      ...m,
      activity: [
        {
          id: `${Date.now()}`,
          action: `Status set to ${nextSt}`,
          by: 'Editorial Board',
          at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...(m.activity || []).slice(0, 7),
      ],
    }));
    setFeedback({ type: 'ok', text: `Saved • ${nextSt}` });
    setTimeout(() => setFeedback(null), 2800);
  };

  const handleDelete = async () => {
    if (!selectedEntry) return;
    setDeleting(true);
    const res = await onDeleteSubmission(selectedEntry.reference_id);
    setDeleting(false);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error || 'Delete failed.' });
    } else {
      onSelectRef(null);
    }
  };

  const setStarScore = (field: 'originality' | 'themeZero' | 'craft', val: number) => {
    if (!selectedEntry) return;
    void onUpdateEditorialScores(selectedEntry.reference_id, field, val);
  };

  const toggleCheck = (key: keyof PrePressChecklist) => {
    if (!selectedEntry) return;
    void onTogglePrepressChecklist(selectedEntry.reference_id, key);
  };

  return (
    <div
      className="st-manuscript-workspace"
      style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
    >
      <header
        style={{
          padding: '14px 22px 12px',
          borderBottom: '1px solid var(--sx-border)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        {blindModeActive && (
          <div
            role="status"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'rgba(200, 162, 74, 0.14)',
              border: '1px solid rgba(182, 134, 33, 0.45)',
              color: '#7A540E',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
              <EyeOff size={14} />
              Blind Review Mode Active — Contributor identities are hidden
            </span>
            {canOverrideBlindReview && !blindReviewGlobal && localBlindPreview && (
              <button
                type="button"
                onClick={() => setLocalBlindPreview(false)}
                style={{
                  border: '1px solid rgba(182, 134, 33, 0.45)',
                  background: '#FFFDF9',
                  color: '#5C0F1B',
                  borderRadius: '999px',
                  padding: '3px 10px',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Exit Preview
              </button>
            )}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
          {[
            { label: 'TOTAL ENTRIES', val: stats.total, filter: 'ALL', color: 'var(--sx-text)' },
            { label: 'UNREAD / NEW', val: stats.unread, filter: 'Received', color: 'var(--sx-accent)' },
            { label: 'IN CURATION', val: stats.inProgress, filter: 'Under Review', color: '#0369A1' },
            { label: 'PUBLISHED / READY', val: stats.published, filter: 'Published', color: '#15803D' },
          ].map((k) => (
            <button
              key={k.label}
              type="button"
              onClick={() => setStatusFilter(k.filter)}
              className="sx2-panel"
              style={{
                padding: '10px 14px',
                textAlign: 'left',
                cursor: 'pointer',
                borderColor: statusFilter === k.filter ? 'var(--sx-accent)' : undefined,
              }}
            >
              <div style={{ fontSize: '9.5px', fontWeight: 800, letterSpacing: '0.15em', color: 'var(--sx-muted)' }}>
                {k.label}
              </div>
              <div style={{ fontFamily: "'Playfair Display', serif", fontSize: '24px', fontWeight: 700, color: k.color }}>
                {k.val}
              </div>
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            ref={searchInputRef}
            type="text"
            className="sx2-input"
            style={{ flex: 1, minWidth: '190px' }}
            placeholder={
              blindModeActive
                ? 'Search SAN-2026-XXXX, format, title... (Blind mode hides names/emails)'
                : 'Search author, SAN-2026-XXXX, email, title... (↑ ↓ keys)'
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <select className="sx2-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="ALL">All Formats</option>
            {SUBMISSION_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select className="sx2-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All Statuses</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>

          {defaultCategoryFilter && (
            <button
              type="button"
              className={`sx2-btn-ghost ${deskScopeOnly ? 'active-pill' : ''}`}
              onClick={() => setDeskScopeOnly((v) => !v)}
              style={{ fontWeight: 700 }}
            >
              {defaultCategoryFilter === 'PHOTOGRAPHY'
                ? deskScopeOnly
                  ? '📷 Photography Only'
                  : 'Showing All'
                : deskScopeOnly
                  ? '🎨 Design & Art Only'
                  : 'Showing All'}
            </button>
          )}
          <button
            type="button"
            className={`sx2-btn-ghost ${onlyDuplicates ? 'active-pill' : ''}`}
            onClick={() => setOnlyDuplicates((v) => !v)}
          >
            ⚠ Dupes ({Object.keys(duplicateMap).length})
          </button>
          <button
            type="button"
            className={`sx2-btn-ghost ${sortByScore ? 'active-pill' : ''}`}
            onClick={() => setSortByScore((v) => !v)}
            title="Sort submissions by highest average reviewer score"
          >
            Sort by Highest Score
          </button>

          <div style={{ display: 'inline-flex', borderRadius: '10px', overflow: 'hidden', border: '1px solid var(--sx-border)' }}>
            {(['split', 'kanban', 'gallery'] as ViewMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                style={{
                  padding: '8px 11px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 700,
                  textTransform: 'capitalize',
                  background: viewMode === m ? 'var(--sx-accent)' : 'var(--sx-panel-solid)',
                  color: viewMode === m ? 'var(--sx-accent-contrast)' : 'var(--sx-text)',
                }}
              >
                {m}
              </button>
            ))}
          </div>

          {canOverrideBlindReview && !blindReviewGlobal && (
            <button
              type="button"
              className={`sx2-btn-ghost ${localBlindPreview ? 'active-pill' : ''}`}
              onClick={() => setLocalBlindPreview((v) => !v)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              title="Locally preview Blind Review Mode"
            >
              <EyeOff size={13} />
              <span>{localBlindPreview ? 'Blind Preview ON' : 'Preview Blind'}</span>
            </button>
          )}
          <button
            type="button"
            className="sx2-btn-ghost"
            onClick={() => exportSubmissionsCsv(filtered)}
            disabled={blindModeActive && !canOverrideBlindReview}
            title={blindModeActive && !canOverrideBlindReview ? 'Disabled during Blind Review Mode' : 'Export CSV'}
          >
            ⬇ CSV
          </button>
          {canExportPrintPack && onOpenPrintPack && (
            <button
              type="button"
              className="sx2-btn-maroon"
              onClick={onOpenPrintPack}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              title="Export Print-Ready ZIP Pack"
            >
              <Package size={13} />
              <span>Export Print Pack (.zip)</span>
            </button>
          )}
          <button
            type="button"
            className="sx2-btn-ghost"
            onClick={() => setShortcutsOpen(true)}
            title="Keyboard Shortcuts (?)"
          >
            <Keyboard size={14} />
          </button>
          <button
            type="button"
            className="sx2-btn-ghost"
            onClick={() => onOpenPrint('shortlist')}
            disabled={blindModeActive && !canOverrideBlindReview}
          >
            🖨 List
          </button>
          <button type="button" className="sx2-btn-ghost" onClick={onRefresh} title="Refresh">
            ↻
          </button>
        </div>

        {canEditSubmissions && selectedBulk.length > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              padding: '8px 14px',
              borderRadius: '10px',
              background: 'var(--sx-panel-solid)',
              border: '1px solid var(--sx-accent)',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--sx-accent)' }}>
              {selectedBulk.length} entries selected
            </span>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <select className="sx2-select" value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)}>
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <button
                type="button"
                className="sx2-btn-maroon"
                onClick={async () => {
                  await onBulkStatusChange(selectedBulk, bulkStatus);
                  setSelectedBulk([]);
                }}
              >
                Apply Bulk Status
              </button>
              <button
                type="button"
                className="sx2-btn-ghost"
                disabled={blindModeActive && !canOverrideBlindReview}
                onClick={() =>
                  exportSubmissionsCsv(
                    filtered.filter((s) => selectedBulk.includes(s.reference_id))
                  )
                }
              >
                Export Selected CSV
              </button>
              <button type="button" className="sx2-btn-ghost" onClick={() => setSelectedBulk([])}>
                Clear
              </button>
            </div>
          </div>
        )}
      </header>

      {error && <div style={{ padding: '8px 22px', color: '#B91C1C', fontSize: '12.5px' }}>{error}</div>}

      {viewMode === 'split' && (
        <div
          className="st-manuscript-split"
          style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'grid', gridTemplateColumns: 'minmax(290px, 355px) minmax(0, 1fr)', overflow: 'hidden' }}
        >
          <div
            className="st-manuscript-list-scroll"
            data-lenis-prevent
            style={{
              minWidth: 0,
              minHeight: 0,
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              WebkitOverflowScrolling: 'touch',
              borderRight: '1px solid var(--sx-border)',
              padding: '12px 12px 64px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            {loading ? (
              <div className="sx2-muted" style={{ padding: '32px', textAlign: 'center' }}>Loading entries...</div>
            ) : filtered.length === 0 ? (
              <div className="sx2-muted" style={{ padding: '32px', textAlign: 'center' }}>No manuscripts found.</div>
            ) : (
              filtered.map((item) => {
                const st = getStatusStyle(item.status);
                const active = selectedRef === item.reference_id;
                const isDup = Boolean(duplicateMap[item.reference_id]);
                return (
                  <div
                    key={item.reference_id}
                    onClick={() => onSelectRef(item.reference_id)}
                    style={{
                      padding: '12px 14px',
                      borderRadius: '13px',
                      cursor: 'pointer',
                      background: active ? 'var(--sx-panel-solid)' : 'var(--sx-panel)',
                      border: `1px solid ${active ? 'var(--sx-accent)' : 'var(--sx-border)'}`,
                      transition: 'all 0.18s ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {canEditSubmissions && (
                          <input
                            type="checkbox"
                            checked={selectedBulk.includes(item.reference_id)}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => toggleBulkId(item.reference_id)}
                          />
                        )}
                        <span style={{ fontFamily: 'monospace', fontSize: '11px', fontWeight: 700, color: 'var(--sx-accent)' }}>
                          {item.reference_id}
                        </span>
                        {(item.previous_versions?.length || 0) > 0 && (
                          <span style={{ fontSize: '9.5px', fontWeight: 800, color: '#15803D', background: 'rgba(21,128,61,0.1)', padding: '1px 6px', borderRadius: '6px' }}>
                            v{(item.revision_count || item.previous_versions?.length || 1) + 1} (Revised)
                          </span>
                        )}
                        {isDup && (
                          <span style={{ fontSize: '9.5px', fontWeight: 800, color: '#B91C1C', background: 'rgba(185,28,28,0.1)', padding: '1px 6px', borderRadius: '6px' }}>
                            DUP ×{duplicateMap[item.reference_id]}
                          </span>
                        )}
                      </div>
                      <span
                        style={{
                          fontSize: '9.5px',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          color: st.color,
                          background: st.bg,
                          border: `1px solid ${st.border}`,
                        }}
                      >
                        {item.status || 'Received'}
                      </span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '14.5px', marginTop: '5px' }}>
                      {displayAuthor(item)}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--sx-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.title_description}
                    </div>
                    {(() => {
                      const subKey = item.id || item.reference_id;
                      const scoreInfo = avgScoreMap[subKey] || avgScoreMap[item.reference_id];
                      const cCount = commentCountMap[subKey] || commentCountMap[item.reference_id] || 0;
                      if (!scoreInfo && cCount === 0) return null;
                      return (
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '6px', flexWrap: 'wrap' }}>
                          {scoreInfo && (
                            <span style={{ fontSize: '10.5px', fontWeight: 700, padding: '2px 7px', borderRadius: '999px', background: 'rgba(200,162,74,0.16)', color: '#5C0F1B', border: '1px solid rgba(200,162,74,0.45)' }}>
                              {scoreInfo.avg.toFixed(1)} / 10 • {scoreInfo.count} {scoreInfo.count === 1 ? 'review' : 'reviews'}
                            </span>
                          )}
                          {cCount > 0 && (
                            <span style={{ fontSize: '10.5px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px', color: 'var(--sx-muted)' }}>
                              <MessageSquare size={11} /> {cCount}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                    {onOpenWorkbench && (
                      <div style={{ marginTop: '8px', display: 'flex', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="sx2-btn-ghost"
                          style={{ padding: '4px 10px', fontSize: '11px', fontWeight: 700 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectRef(item.reference_id);
                            onOpenWorkbench(item.reference_id);
                          }}
                        >
                          Open Review Workbench
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div
            className="st-manuscript-detail-scroll"
            data-lenis-prevent
            style={{
              minWidth: 0,
              minHeight: 0,
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              WebkitOverflowScrolling: 'touch',
              padding: '20px 26px 64px',
              background: paperReader ? '#FAF3E3' : 'transparent',
              color: paperReader ? '#1E1916' : 'var(--sx-text)',
            }}
          >
            {!selectedEntry ? (
              <div style={{ textAlign: 'center', padding: '70px 20px', color: 'var(--sx-muted)' }}>
                <div style={{ fontSize: '34px', color: 'var(--sx-gold)', marginBottom: '10px' }}>✦</div>
                <h2 style={{ fontFamily: "'Playfair Display', serif", margin: '0 0 6px', color: 'var(--sx-text)' }}>
                  Select a Manuscript
                </h2>
                <p style={{ fontSize: '13.5px' }}>
                  Score entries, complete pre-press checks, issue an E-Certificate, or print an Author Card.
                </p>
              </div>
            ) : (
              <div key={selectedEntry.reference_id} className="sx2-fade" style={{ maxWidth: '860px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {!canEditSubmissions && (
                  <div
                    className="sx2-panel"
                    style={{ padding: '9px 12px', color: 'var(--sx-muted)', fontSize: '12px', fontWeight: 700 }}
                  >
                    View-only access for PR role
                  </div>
                )}
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  <button type="button" className="sx2-btn-ghost" onClick={() => onSelectRef(null)}>
                    ← Back to List
                  </button>
                  <button
                    type="button"
                    className={`sx2-btn-ghost ${paperReader ? 'active-pill' : ''}`}
                    onClick={() => setPaperReader((v) => !v)}
                  >
                    📖 Focus Paper
                  </button>
                  {onOpenWorkbench && (
                    <button
                      type="button"
                      className="sx2-btn-maroon"
                      onClick={() => onOpenWorkbench(selectedEntry.reference_id)}
                    >
                      ✨ Open Review Workbench
                    </button>
                  )}
                  {canOverrideBlindReview && blindReviewGlobal && (
                    <button
                      type="button"
                      className="sx2-btn-ghost"
                      onClick={() => toggleRevealRef(selectedEntry.reference_id)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      {isEntryBlind(selectedEntry.reference_id) ? <Eye size={14} /> : <EyeOff size={14} />}
                      <span>
                        {isEntryBlind(selectedEntry.reference_id) ? 'Reveal Identity' : 'Re-mask Identity'}
                      </span>
                    </button>
                  )}
                  {canPrintCertificates && !isEntryBlind(selectedEntry.reference_id) && (
                    <button type="button" className="sx2-btn-maroon" onClick={() => onOpenPrint('certificate')}>
                      🎓 E-Certificate
                    </button>
                  )}
                  {selectedEntry.status === 'Needs Revision' && selectedEntry.revision_token && (
                    <button
                      type="button"
                      className="sx2-btn-gold"
                      onClick={() => {
                        const link = `${window.location.origin}/revise/${encodeURIComponent(
                          selectedEntry.reference_id
                        )}?token=${encodeURIComponent(selectedEntry.revision_token || '')}`;
                        void navigator.clipboard.writeText(link);
                      }}
                    >
                      🔗 Copy Revision Link
                    </button>
                  )}
                  {!isEntryBlind(selectedEntry.reference_id) && (
                    <button type="button" className="sx2-btn-gold" onClick={() => onOpenPrint('author_card')}>
                      🪪 Author Card
                    </button>
                  )}
                </div>

                <div className="sx2-panel">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <div style={{ display: 'flex', gap: '14px', alignItems: 'center' }}>
                      {!isEntryBlind(selectedEntry.reference_id) && selectedEntry.author_photo_url && (
                        <img
                          src={selectedEntry.author_photo_url}
                          alt={selectedEntry.full_name}
                          style={{ width: '60px', height: '60px', borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--sx-gold)' }}
                        />
                      )}
                      <div>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <span style={{ fontFamily: 'monospace', fontSize: '11.5px', fontWeight: 700, color: 'var(--sx-accent)' }}>
                            {selectedEntry.reference_id}
                          </span>
                          <button
                            type="button"
                            className="sx2-btn-ghost"
                            style={{ padding: '2px 8px', fontSize: '11px' }}
                            onClick={() => {
                              navigator.clipboard.writeText(selectedEntry.reference_id);
                              setCopiedId(true);
                              setTimeout(() => setCopiedId(false), 1800);
                            }}
                          >
                            {copiedId ? '✓ Copied' : 'Copy ID'}
                          </button>
                        </div>
                        <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '23px', margin: '2px 0' }}>
                          {displayAuthor(selectedEntry)}
                        </h2>
                        {isEntryBlind(selectedEntry.reference_id) ? (
                          <div className="sx2-muted" style={{ fontSize: '12px' }}>
                            Personal identifiers, email, phone, and portrait are masked for unbiased review.
                          </div>
                        ) : (
                          <div className="sx2-muted">
                            {selectedEntry.contributed_by}
                            {selectedEntry.semester_class ? ` • ${selectedEntry.semester_class}` : ''}
                            {selectedEntry.designation ? ` • ${selectedEntry.designation}` : ''} • {selectedEntry.institution_name}
                          </div>
                        )}
                      </div>
                    </div>

                    {!isEntryBlind(selectedEntry.reference_id) && (
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <a
                          href={`mailto:${selectedEntry.email}?subject=${encodeURIComponent(
                            `संRACHNA 2026 — ${selectedEntry.reference_id}`
                          )}&body=${encodeURIComponent(waMessage)}`}
                          className="sx2-btn-ghost"
                        >
                          ✉ Email
                        </a>
                        {selectedEntry.phone && (
                          <>
                            <button type="button" className="sx2-btn-ghost" onClick={() => setShowWaBox((v) => !v)}>
                              ✎ Templates
                            </button>
                            <a
                              href={buildWhatsAppHref(selectedEntry.phone, waMessage)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="sx2-btn-wa"
                            >
                              WhatsApp ↗
                            </a>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {!isEntryBlind(selectedEntry.reference_id) && showWaBox && (
                    <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--sx-border)' }}>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
                        {COMMS_TEMPLATES.map((tpl) => (
                          <button
                            key={tpl.label}
                            type="button"
                            className="sx2-btn-ghost"
                            style={{ fontSize: '11px', padding: '5px 10px' }}
                            onClick={() => setWaMessage(tpl.build(selectedEntry))}
                          >
                            {tpl.label}
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={2}
                        disabled={!canEditSubmissions}
                        className="sx2-input"
                        style={{ width: '100%' }}
                        value={waMessage}
                        onChange={(e) => setWaMessage(e.target.value)}
                      />
                    </div>
                  )}
                </div>

                <div className="sx2-panel">
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <span className="sx2-kicker">MANUSCRIPT &amp; FILES</span>
                    <span className="sx2-muted">
                      {metrics.words} words • ~{metrics.mins} min read
                    </span>
                  </div>
                  <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: '20px', margin: '0 0 6px' }}>
                    {selectedEntry.title_description}
                  </h3>
                  <div className="sx2-muted" style={{ marginBottom: '12px' }}>
                    {selectedEntry.submission_category} • {selectedEntry.submission_type}
                  </div>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    {selectedEntry.content_file_1_url && (
                      <a href={selectedEntry.content_file_1_url} target="_blank" rel="noopener noreferrer" className="sx2-btn-ghost">
                        📄 File 01 ↗
                      </a>
                    )}
                    {selectedEntry.content_file_2_url && (
                      <a href={selectedEntry.content_file_2_url} target="_blank" rel="noopener noreferrer" className="sx2-btn-ghost">
                        📄 File 02 ↗
                      </a>
                    )}
                    {!isEntryBlind(selectedEntry.reference_id) && selectedEntry.author_photo_url && (
                      <a href={selectedEntry.author_photo_url} target="_blank" rel="noopener noreferrer" className="sx2-btn-ghost">
                        🖼 Portrait ↗
                      </a>
                    )}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                  <div className="sx2-panel">
                    <span className="sx2-kicker">EDITORIAL RUBRIC (1–5)</span>
                    {(
                      [
                        ['originality', 'Originality'],
                        ['themeZero', 'Theme: The Zero (शून्य)'],
                        ['craft', 'Craft & Clarity'],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: 600 }}>{label}</span>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              disabled={!canEditSubmissions}
                              onClick={() => setStarScore(key, n)}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                cursor: canEditSubmissions ? 'pointer' : 'not-allowed',
                                fontSize: '15px',
                                color: activeMeta.scores[key] >= n ? 'var(--sx-gold)' : 'var(--sx-muted)',
                              }}
                            >
                              ★
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="sx2-panel">
                    <span className="sx2-kicker">PRE-PRESS CHECKLIST</span>
                    {(
                      [
                        ['plagiarismChecked', 'Originality / Plagiarism Verified'],
                        ['grammarProofed', 'Language & Proofreading Done'],
                        ['highResMediaOk', 'Image / Artwork Resolution OK'],
                        ['layoutReady', 'Ready for Magazine Layout'],
                      ] as const
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', marginBottom: '7px', cursor: 'pointer' }}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(activeMeta.checklist[key])}
                          disabled={!canEditSubmissions}
                          onChange={() => toggleCheck(key)}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="sx2-panel">
                  <span className="sx2-kicker">CURATION STAGE &amp; NOTES</span>
                  <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap', marginBottom: '12px' }}>
                    {STATUS_OPTIONS.map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={!canEditSubmissions}
                        onClick={() => setEditStatus(st)}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '9px',
                          border: `1px solid ${editStatus === st ? 'var(--sx-accent)' : 'var(--sx-border)'}`,
                          background: editStatus === st ? 'var(--sx-accent)' : 'var(--sx-panel-solid)',
                          color: editStatus === st ? 'var(--sx-accent-contrast)' : 'var(--sx-text)',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: canEditSubmissions ? 'pointer' : 'not-allowed',
                        }}
                      >
                        {st}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' }}>
                    <textarea
                      rows={2}
                      disabled={!canEditSubmissions}
                      className="sx2-input"
                      placeholder="Public Editorial Note (visible to contributor on Track Status)"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                    />
                    <textarea
                      rows={2}
                      className="sx2-input"
                      placeholder="Private Board Note (internal only)"
                      value={internalNote}
                      onChange={(e) => setInternalNote(e.target.value)}
                    />
                  </div>

                  {canEditSubmissions && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '12px', flexWrap: 'wrap' }}>
                    <button type="button" className="sx2-btn-maroon" disabled={saving} onClick={() => handleSave()}>
                      {saving ? 'Saving...' : 'Save Status & Notes'}
                    </button>
                    {editStatus !== 'Published' && (
                      <button type="button" className="sx2-btn-gold" disabled={saving} onClick={() => handleSave('Published')}>
                        ✦ Approve &amp; Publish
                      </button>
                    )}
                    {feedback && (
                      <span style={{ fontSize: '12.5px', fontWeight: 700, color: feedback.type === 'ok' ? '#15803D' : '#B91C1C' }}>
                        {feedback.text}
                      </span>
                    )}
                  </div>
                  )}

                  {activeMeta.activity.length > 0 && (
                    <div style={{ marginTop: '14px', paddingTop: '10px', borderTop: '1px solid var(--sx-border)', fontSize: '11.5px', color: 'var(--sx-muted)' }}>
                      <strong style={{ color: 'var(--sx-text)' }}>Recent Activity:</strong>{' '}
                      {activeMeta.activity.map((a) => `${a.action} (${a.at})`).join(' • ')}
                    </div>
                  )}
                </div>

                {canDeleteSubmissions && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    {!confirmDelete ? (
                      <button type="button" className="sx2-btn-danger" onClick={() => setConfirmDelete(true)}>
                        Move to Recycle Bin
                      </button>
                    ) : (
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '12px', color: '#B91C1C', fontWeight: 700 }}>
                          Move to Recycle Bin? (You can restore it later.)
                        </span>
                        <button type="button" className="sx2-btn-danger" style={{ background: '#B91C1C', color: '#fff' }} disabled={deleting} onClick={handleDelete}>
                          {deleting ? '...' : 'Yes, Move to Bin'}
                        </button>
                        <button type="button" className="sx2-btn-ghost" onClick={() => setConfirmDelete(false)}>
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {viewMode === 'kanban' && (
        <div
          data-lenis-prevent
          style={{ flex: 1, minWidth: 0, minHeight: 0, overflowX: 'auto', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', padding: '16px 20px 64px', display: 'flex', gap: '14px', alignItems: 'flex-start' }}
        >
          {STATUS_OPTIONS.map((st, colIdx) => {
            const cols = filtered.filter((s) => (s.status || 'Received') === st);
            return (
              <div
                key={st}
                className="sx2-panel"
                data-lenis-prevent
                onDragOver={(e) => {
                  if (canEditSubmissions) e.preventDefault();
                }}
                onDrop={async (e) => {
                  e.preventDefault();
                  if (!canEditSubmissions || !draggedRefId) return;
                  const target = submissions.find((s) => s.reference_id === draggedRefId);
                  setDraggedRefId(null);
                  if (!target || target.status === st) return;
                  await onSaveSubmission(target.reference_id, {
                    status: st,
                    editorial_note: target.editorial_note,
                    internal_note: target.internal_note ?? null,
                  });
                }}
                style={{ width: '275px', minHeight: '220px', flexShrink: 0, padding: '12px 12px 64px', maxHeight: '100%', overflowY: 'auto', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '12px', fontWeight: 800 }}>
                  <span>{st}</span>
                  <span style={{ color: 'var(--sx-accent)' }}>{cols.length}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {cols.map((item) => {
                    const subKey = item.id || item.reference_id;
                    const scoreInfo = avgScoreMap[subKey] || avgScoreMap[item.reference_id];
                    const cCount = commentCountMap[subKey] || commentCountMap[item.reference_id] || 0;
                    return (
                      <div
                        key={item.reference_id}
                        draggable={canEditSubmissions}
                        onDragStart={() => setDraggedRefId(item.reference_id)}
                        onClick={() => {
                          onSelectRef(item.reference_id);
                          setViewMode('split');
                        }}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: '10px',
                          border: '1px solid var(--sx-border)',
                          background: 'var(--sx-panel-solid)',
                          color: 'var(--sx-text)',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px' }}>
                          <span style={{ fontFamily: 'monospace', fontSize: '10.5px', color: 'var(--sx-accent)' }}>{item.reference_id}</span>
                          {scoreInfo && (
                            <span style={{ fontSize: '10px', fontWeight: 700, color: '#5C0F1B', background: 'rgba(200,162,74,0.18)', padding: '1px 6px', borderRadius: '999px' }}>
                              {scoreInfo.avg.toFixed(1)}/10
                            </span>
                          )}
                        </div>
                        <div style={{ fontWeight: 700, fontSize: '13px', marginTop: '3px' }}>{displayAuthor(item)}</div>
                        <div style={{ fontSize: '11.5px', color: 'var(--sx-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title_description}</div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
                          <span style={{ fontSize: '10px', color: 'var(--sx-muted)' }}>
                            {cCount > 0 ? `💬 ${cCount}` : item.submission_type}
                          </span>
                          {canEditSubmissions && (
                            <div style={{ display: 'flex', gap: '4px' }} onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                className="sx2-btn-ghost"
                                disabled={colIdx <= 0}
                                style={{ padding: '2px 6px', fontSize: '11px' }}
                                title="Move to previous status"
                                onClick={() =>
                                  void onSaveSubmission(item.reference_id, {
                                    status: STATUS_OPTIONS[colIdx - 1],
                                    editorial_note: item.editorial_note,
                                    internal_note: item.internal_note ?? null,
                                  })
                                }
                              >
                                ←
                              </button>
                              <button
                                type="button"
                                className="sx2-btn-ghost"
                                disabled={colIdx >= STATUS_OPTIONS.length - 1}
                                style={{ padding: '2px 6px', fontSize: '11px' }}
                                title="Move to next status"
                                onClick={() =>
                                  void onSaveSubmission(item.reference_id, {
                                    status: STATUS_OPTIONS[colIdx + 1],
                                    editorial_note: item.editorial_note,
                                    internal_note: item.internal_note ?? null,
                                  })
                                }
                              >
                                →
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewMode === 'gallery' && (
        <div
          data-lenis-prevent
          style={{ flex: 1, minWidth: 0, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', padding: '18px 22px 64px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '14px' }}
        >
          {filtered.map((item) => {
            const imgSrc = isEntryBlind(item.reference_id)
              ? item.content_file_1_url
              : item.content_file_1_url || item.author_photo_url;
            return (
              <div
                key={item.reference_id}
                onClick={() => {
                  onSelectRef(item.reference_id);
                  setViewMode('split');
                }}
                className="sx2-panel"
                style={{ padding: '12px', cursor: 'pointer' }}
              >
                {imgSrc && (
                  <img
                    src={imgSrc}
                    alt={item.title_description}
                    style={{ width: '100%', height: '145px', objectFit: 'cover', borderRadius: '10px', marginBottom: '10px' }}
                  />
                )}
                <div style={{ fontFamily: 'monospace', fontSize: '10.5px', color: 'var(--sx-accent)' }}>{item.reference_id}</div>
                <div style={{ fontWeight: 700, fontSize: '14px' }}>{displayAuthor(item)}</div>
                <div style={{ fontSize: '12px', color: 'var(--sx-muted)' }}>{item.title_description}</div>
              </div>
            );
          })}
        </div>
      )}
      <KeyboardShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </div>
  );
}