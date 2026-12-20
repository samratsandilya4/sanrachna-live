import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ExternalLink,
  FileText,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  EDITION_PDF_BUCKET,
  formatEditionBadge,
  formatFileSizeMb,
  getEditionStatusLabel,
  slugifyEdition,
  uploadEditionCover,
  uploadEditionPdf,
  type EditionStatus,
  type MagazineEditionRow,
} from '../lib/magazineEditions';
import { isSafeExternalResourceUrl } from '../lib/utils';

interface EditionsManagerProps {
  editions: MagazineEditionRow[];
  loading: boolean;
  error: string;
  canManage: boolean;
  onRefresh: () => void | Promise<void>;
  onCreateEdition: (
    payload: Omit<MagazineEditionRow, 'id' | 'created_at'>
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateEdition: (
    id: string,
    payload: Partial<Omit<MagazineEditionRow, 'id' | 'created_at'>>
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteEdition: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onSwapOrder: (
    first: MagazineEditionRow,
    second: MagazineEditionRow
  ) => Promise<{ ok: boolean; error?: string }>;
  onSeedEditionOne: () => Promise<{ ok: boolean; error?: string }>;
  onPdfUploaded?: (info: { fileName: string; sizeBytes: number; publicUrl: string; editionTag: string }) => void;
}

const EMPTY_FORM = {
  edition_number: 1,
  slug: '',
  title: '',
  theme_subtitle: '',
  release_year: String(new Date().getFullYear()),
  status: 'upcoming' as EditionStatus,
  description: '',
  cover_image_url: '',
  pdf_url: '',
  flipbook_url: '',
  is_featured: false,
};

export default function EditionsManager({
  editions,
  loading,
  error,
  canManage,
  onRefresh,
  onCreateEdition,
  onUpdateEdition,
  onDeleteEdition,
  onSwapOrder,
  onSeedEditionOne,
  onPdfUploaded,
}: EditionsManagerProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadingPdfMeta, setUploadingPdfMeta] = useState<{ name: string; size: string } | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const flash = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const sortedEditions = useMemo(
    () =>
      [...editions].sort((a, b) => {
        if (a.display_order !== b.display_order) return a.display_order - b.display_order;
        return b.edition_number - a.edition_number;
      }),
    [editions]
  );

  const startNew = () => {
    const nextNum = sortedEditions.reduce((max, e) => Math.max(max, e.edition_number), 0) + 1;
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      edition_number: nextNum,
      release_year: String(new Date().getFullYear()),
    });
    setFormOpen(true);
  };

  const startEdit = (edition: MagazineEditionRow) => {
    setEditingId(edition.id);
    setForm({
      edition_number: edition.edition_number,
      slug: edition.slug,
      title: edition.title,
      theme_subtitle: edition.theme_subtitle || '',
      release_year: edition.release_year,
      status: edition.status,
      description: edition.description || '',
      cover_image_url: edition.cover_image_url || '',
      pdf_url: edition.pdf_url || '',
      flipbook_url: edition.flipbook_url || '',
      is_featured: edition.is_featured === true,
    });
    setFormOpen(true);
  };

  const handleCoverUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      flash('err', 'Please select an image file (JPG, PNG, or WebP).');
      return;
    }
    setUploadingCover(true);
    try {
      const publicUrl = await uploadEditionCover(file);
      setForm((prev) => ({ ...prev, cover_image_url: publicUrl }));
      flash('ok', 'Cover image compressed & uploaded.');
    } catch (err) {
      flash(
        'err',
        err instanceof Error
          ? `Cover upload failed: ${err.message}`
          : 'Could not upload cover image.'
      );
    } finally {
      setUploadingCover(false);
    }
  };

  const handlePdfUpload = async (file: File | undefined) => {
    if (!file) return;
    const editionTag = `edition-${String(Math.max(1, Number(form.edition_number) || 1)).padStart(2, '0')}`;
    setUploadingPdfMeta({ name: file.name, size: formatFileSizeMb(file.size) });
    setUploadingPdf(true);
    try {
      const uploaded = await uploadEditionPdf(file, editionTag);
      setForm((prev) => ({ ...prev, pdf_url: uploaded.publicUrl }));
      flash(
        'ok',
        `Uploaded ${file.name} (${formatFileSizeMb(file.size)}). Click Save Edition to apply.`
      );
      onPdfUploaded?.({
        fileName: file.name,
        sizeBytes: uploaded.sizeBytes,
        publicUrl: uploaded.publicUrl,
        editionTag,
      });
    } catch (err) {
      flash(
        'err',
        err instanceof Error
          ? err.message
          : `Could not upload PDF to Supabase Storage bucket "${EDITION_PDF_BUCKET}".`
      );
    } finally {
      setUploadingPdf(false);
      setUploadingPdfMeta(null);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canManage) return;
    const title = form.title.trim();
    const slug = (form.slug.trim() || slugifyEdition(title)).toLowerCase();
    const releaseYear = form.release_year.trim() || String(new Date().getFullYear());
    const editionNumber = Math.max(1, Number(form.edition_number) || 1);

    if (!title || !slug) {
      flash('err', 'Title and slug are required.');
      return;
    }
    const cleanCover = form.cover_image_url.trim();
    const cleanPdf = form.pdf_url.trim();
    const cleanFlipbook = form.flipbook_url.trim();
    if (cleanCover && !isSafeExternalResourceUrl(cleanCover)) {
      flash('err', 'Cover image URL must start with https://, http://, or /.');
      return;
    }
    if (cleanPdf && !isSafeExternalResourceUrl(cleanPdf)) {
      flash('err', 'PDF URL must start with https://, http://, or /.');
      return;
    }
    if (cleanFlipbook && !isSafeExternalResourceUrl(cleanFlipbook)) {
      flash('err', 'Flipbook / Read URL must start with https://, http://, or /.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        edition_number: editionNumber,
        slug,
        title,
        theme_subtitle: form.theme_subtitle.trim() || null,
        release_year: releaseYear,
        status: form.status,
        description: form.description.trim() || null,
        cover_image_url: cleanCover || null,
        pdf_url: cleanPdf || null,
        flipbook_url: cleanFlipbook || null,
        is_featured: form.is_featured,
      };
      if (editingId) {
        const res = await onUpdateEdition(editingId, payload);
        if (!res.ok) {
          flash('err', res.error || 'Could not update edition.');
          return;
        }
        flash('ok', `Updated ${title}.`);
      } else {
        const maxOrder = sortedEditions.reduce((max, e) => Math.max(max, e.display_order || 0), 0);
        const res = await onCreateEdition({ ...payload, display_order: maxOrder + 1 });
        if (!res.ok) {
          flash('err', res.error || 'Could not create edition.');
          return;
        }
        flash('ok', `Created ${title}.`);
      }
      setFormOpen(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (edition: MagazineEditionRow, nextStatus: EditionStatus) => {
    if (!canManage) return;
    setBusyId(edition.id);
    const res = await onUpdateEdition(edition.id, { status: nextStatus });
    setBusyId(null);
    if (!res.ok) flash('err', res.error || 'Could not change status.');
    else flash('ok', `${edition.title} marked ${getEditionStatusLabel(nextStatus)}.`);
  };

  const handleMove = async (edition: MagazineEditionRow, direction: -1 | 1) => {
    if (!canManage) return;
    const idx = sortedEditions.findIndex((e) => e.id === edition.id);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= sortedEditions.length) return;
    setBusyId(edition.id);
    const res = await onSwapOrder(edition, sortedEditions[targetIdx]);
    setBusyId(null);
    if (!res.ok) flash('err', res.error || 'Could not reorder editions.');
  };

  const handleDelete = async (edition: MagazineEditionRow) => {
    if (!canManage) return;
    setBusyId(edition.id);
    const res = await onDeleteEdition(edition.id);
    setBusyId(null);
    setConfirmDeleteId(null);
    if (!res.ok) flash('err', res.error || 'Could not delete edition.');
    else flash('ok', `Deleted ${edition.title}.`);
  };

  const handleSeed = async () => {
    if (!canManage || seeding) return;
    setSeeding(true);
    const res = await onSeedEditionOne();
    setSeeding(false);
    if (!res.ok) flash('err', res.error || 'Could not seed Edition I.');
    else flash('ok', 'Seeded Edition I — The Zero (शून्य).');
  };

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '26px 30px' }} className="sx2-fade">
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: '16px',
          flexWrap: 'wrap',
          marginBottom: '20px',
        }}
      >
        <div>
          <span className="sx2-kicker">MULTI-EDITION ARCHIVE CMS • /EDITIONS</span>
          <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: '30px', margin: '4px 0 6px' }}>
            Editions Archive
          </h1>
          <p className="sx2-muted" style={{ margin: 0, fontSize: '13px', maxWidth: '600px' }}>
            Publish and organize past, current, and upcoming Sanrachna volumes. If empty, the public archive falls back cleanly to Edition I.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="sx2-btn-ghost"
            onClick={() => void onRefresh()}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={14} className={loading ? 'st-spin' : ''} />
            <span>{loading ? 'Syncing...' : 'Refresh'}</span>
          </button>
          {canManage && (
            <button
              type="button"
              className="sx2-btn-maroon"
              onClick={startNew}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={14} />
              <span>New Edition</span>
            </button>
          )}
        </div>
      </div>

      {!canManage && (
        <div
          className="sx2-panel"
          style={{ maxWidth: '1080px', marginBottom: '16px', padding: '10px 14px', fontSize: '12.5px' }}
        >
          Read-only view. Only <strong>Web Master</strong> and <strong>Chief Editor</strong> can create, edit, reorder, or remove magazine editions.
        </div>
      )}

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className="sx2-panel"
          style={{
            maxWidth: '1080px',
            marginBottom: '16px',
            padding: '10px 14px',
            borderColor: feedback.type === 'ok' ? 'rgba(21,128,61,0.4)' : 'rgba(185,28,28,0.4)',
            background: feedback.type === 'ok' ? 'rgba(21,128,61,0.08)' : 'rgba(185,28,28,0.08)',
            color: feedback.type === 'ok' ? '#15803D' : '#B91C1C',
            fontSize: '12.5px',
            fontWeight: 700,
          }}
        >
          {feedback.text}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="sx2-panel"
          style={{
            maxWidth: '1080px',
            marginBottom: '18px',
            padding: '16px 18px',
            borderColor: 'rgba(185,28,28,0.38)',
            background: 'rgba(185,28,28,0.07)',
          }}
        >
          <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.14em', color: '#B91C1C', marginBottom: '4px' }}>
            DATABASE NOTICE
          </div>
          <p style={{ margin: '0 0 10px', fontSize: '13px', lineHeight: 1.55 }}>{error}</p>
          <button type="button" className="sx2-btn-ghost" onClick={() => void onRefresh()} disabled={loading}>
            Retry
          </button>
        </div>
      )}

      {formOpen && canManage && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="sx2-panel"
          style={{ maxWidth: '1080px', marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span className="sx2-kicker">{editingId ? 'EDIT EDITION' : 'CREATE EDITION'}</span>
            <button
              type="button"
              className="sx2-btn-ghost"
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
                setForm(EMPTY_FORM);
              }}
            >
              Cancel
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
              TITLE *
              <input
                required
                className="sx2-input"
                value={form.title}
                onChange={(e) => {
                  const title = e.target.value;
                  setForm((p) => ({
                    ...p,
                    title,
                    slug: editingId ? p.slug : slugifyEdition(title),
                  }));
                }}
                placeholder="Edition I — The Zero (शून्य)"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
              EDITION #
              <input
                type="number"
                min={1}
                className="sx2-input"
                value={form.edition_number}
                onChange={(e) => setForm((p) => ({ ...p, edition_number: Number(e.target.value) || 1 }))}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
              RELEASE YEAR *
              <input
                required
                className="sx2-input"
                value={form.release_year}
                onChange={(e) => setForm((p) => ({ ...p, release_year: e.target.value }))}
                placeholder="2026"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
              STATUS
              <select
                className="sx2-select"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as EditionStatus }))}
              >
                <option value="upcoming">Upcoming</option>
                <option value="current">Current</option>
                <option value="archived">Archived</option>
              </select>
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
              SLUG *
              <input
                required
                className="sx2-input"
                value={form.slug}
                onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                placeholder="edition-i-the-zero-2026"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
              THEME SUBTITLE
              <input
                className="sx2-input"
                value={form.theme_subtitle}
                onChange={(e) => setForm((p) => ({ ...p, theme_subtitle: e.target.value }))}
                placeholder="e.g. Before the first word hits paper..."
              />
            </label>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
            DESCRIPTION
            <textarea
              rows={3}
              className="sx2-input"
              style={{ resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 }}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Summary of the edition, featured voices, and curatorial theme..."
            />
          </label>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'end' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800, flex: '1 1 260px' }}>
              COVER IMAGE URL OR UPLOAD
              <input
                className="sx2-input"
                value={form.cover_image_url}
                onChange={(e) => setForm((p) => ({ ...p, cover_image_url: e.target.value }))}
                placeholder="https://... or /the-zero-poster.jpeg"
              />
            </label>
            <label
              className="sx2-btn-ghost"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: uploadingCover ? 'wait' : 'pointer',
              }}
            >
              <Upload size={14} />
              <span>{uploadingCover ? 'Uploading...' : 'Upload Cover'}</span>
              <input
                type="file"
                accept="image/*"
                hidden
                disabled={uploadingCover}
                onChange={(e) => void handleCoverUpload(e.target.files?.[0])}
              />
            </label>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '11px', fontWeight: 800 }}>READER PDF (UPLOAD OR URL)</span>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                <label
                  className="sx2-btn-ghost"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 11px',
                    fontSize: '11.5px',
                    cursor: uploadingPdf ? 'wait' : 'pointer',
                  }}
                >
                  {uploadingPdf ? <Loader2 size={13} className="st-spin" /> : <FileText size={13} />}
                  <span>
                    {uploadingPdf && uploadingPdfMeta
                      ? `Uploading ${uploadingPdfMeta.name} (${uploadingPdfMeta.size})...`
                      : 'Upload PDF File'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    hidden
                    disabled={uploadingPdf}
                    onChange={(e) => {
                      void handlePdfUpload(e.target.files?.[0]);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
                {form.pdf_url && isSafeExternalResourceUrl(form.pdf_url) && (
                  <a
                    href={form.pdf_url}
                    target="_blank"
                    rel="noreferrer"
                    className="sx2-btn-ghost"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', fontSize: '11.5px' }}
                  >
                    Preview <ExternalLink size={12} />
                  </a>
                )}
                {form.pdf_url && (
                  <button
                    type="button"
                    className="sx2-btn-ghost"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', fontSize: '11.5px', color: '#B91C1C' }}
                    onClick={() => setForm((p) => ({ ...p, pdf_url: '' }))}
                  >
                    <X size={12} /> Clear
                  </button>
                )}
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
              <input
                aria-label="PDF Download URL"
                className="sx2-input"
                value={form.pdf_url}
                onChange={(e) => setForm((p) => ({ ...p, pdf_url: e.target.value }))}
                placeholder="https://... or upload a .pdf file (max 50 MB)"
              />
              <input
                aria-label="Flipbook / Read URL"
                className="sx2-input"
                value={form.flipbook_url}
                onChange={(e) => setForm((p) => ({ ...p, flipbook_url: e.target.value }))}
                placeholder="Optional Flipbook / Read URL (https://heyzine.com/...)"
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={form.is_featured}
                onChange={(e) => setForm((p) => ({ ...p, is_featured: e.target.checked }))}
              />
              <span>Featured Edition</span>
            </label>
            <button type="submit" className="sx2-btn-maroon" disabled={saving || uploadingCover}>
              {saving ? 'Saving...' : editingId ? 'Save Edition' : 'Create Edition'}
            </button>
          </div>
        </form>
      )}

      {!error && editions.length === 0 && !loading && canManage && (
        <div
          className="sx2-panel"
          style={{
            maxWidth: '1080px',
            marginBottom: '18px',
            padding: '28px 24px',
            textAlign: 'center',
            borderColor: 'rgba(200, 162, 74, 0.5)',
            background: 'rgba(200, 162, 74, 0.08)',
          }}
        >
          <BookOpen size={28} style={{ color: '#C8A24A', marginBottom: '8px' }} />
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '22px', margin: '0 0 6px' }}>
            Seed Edition I — The Zero (शून्य)
          </h2>
          <p className="sx2-muted" style={{ margin: '0 auto 14px', maxWidth: '520px', fontSize: '13px', lineHeight: 1.55 }}>
            The <code>magazine_editions</code> table is currently empty, so the public archive is displaying the fallback Edition I card. Seed it in one click to manage covers, PDFs, and future volumes.
          </p>
          <button type="button" className="sx2-btn-maroon" disabled={seeding} onClick={() => void handleSeed()}>
            {seeding ? 'Seeding...' : 'Seed Edition I'}
          </button>
        </div>
      )}

      <div className="sx2-panel" style={{ maxWidth: '1080px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {loading && sortedEditions.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px 0' }}>
            {[0, 1].map((i) => (
              <div key={i} className="st-skeleton-shimmer" style={{ height: '104px', borderRadius: '12px' }} />
            ))}
          </div>
        ) : sortedEditions.length === 0 ? (
          <div className="sx2-muted" style={{ padding: '26px 16px', textAlign: 'center', fontSize: '13px' }}>
            No editions added yet.
          </div>
        ) : (
          sortedEditions.map((edition, idx) => {
            const isBusy = busyId === edition.id;
            const isConfirming = confirmDeleteId === edition.id;
            const statusColor =
              edition.status === 'current'
                ? '#15803D'
                : edition.status === 'upcoming'
                  ? '#9A7428'
                  : 'var(--sx-muted)';
            return (
              <div
                key={edition.id}
                style={{
                  display: 'flex',
                  gap: '16px',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  padding: '14px',
                  borderRadius: '14px',
                  border: '1px solid var(--sx-border)',
                  background: 'var(--sx-panel-solid)',
                }}
              >
                <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flex: '1 1 320px', minWidth: 0 }}>
                  {edition.cover_image_url && isSafeExternalResourceUrl(edition.cover_image_url) ? (
                    <img
                      src={edition.cover_image_url}
                      alt={edition.title}
                      style={{
                        width: '62px',
                        height: '82px',
                        borderRadius: '8px',
                        objectFit: 'cover',
                        border: '1px solid #C8A24A',
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '62px',
                        height: '82px',
                        borderRadius: '8px',
                        background: '#5C0F1B',
                        color: '#F5DC89',
                        fontFamily: "'Cinzel', serif",
                        fontSize: '11px',
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        textAlign: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {formatEditionBadge(edition.edition_number)}
                    </div>
                  )}

                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: '7px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '4px' }}>
                      <span style={{ fontFamily: 'monospace', fontSize: '10.5px', fontWeight: 800, color: 'var(--sx-accent)' }}>
                        {formatEditionBadge(edition.edition_number)} • {edition.release_year}
                      </span>
                      <span
                        style={{
                          fontSize: '9.5px',
                          fontWeight: 800,
                          letterSpacing: '0.08em',
                          padding: '2px 7px',
                          borderRadius: '999px',
                          color: statusColor,
                          border: `1px solid ${statusColor}`,
                        }}
                      >
                        {getEditionStatusLabel(edition.status)}
                      </span>
                      {edition.is_featured && (
                        <span
                          style={{
                            fontSize: '9.5px',
                            fontWeight: 800,
                            letterSpacing: '0.08em',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: 'rgba(200,162,74,0.18)',
                            color: '#7A540E',
                          }}
                        >
                          FEATURED
                        </span>
                      )}
                    </div>
                    <strong style={{ fontSize: '16px', fontFamily: "'Playfair Display', serif" }}>
                      {edition.title}
                    </strong>
                    {edition.theme_subtitle && (
                      <div className="sx2-muted" style={{ fontSize: '12.5px', marginTop: '2px' }}>
                        {edition.theme_subtitle}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '6px', fontSize: '11.5px' }}>
                      {edition.pdf_url && isSafeExternalResourceUrl(edition.pdf_url) && (
                        <a href={edition.pdf_url} target="_blank" rel="noreferrer" style={{ color: 'var(--sx-accent)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          PDF <ExternalLink size={11} />
                        </a>
                      )}
                      {edition.flipbook_url && isSafeExternalResourceUrl(edition.flipbook_url) && (
                        <a href={edition.flipbook_url} target="_blank" rel="noreferrer" style={{ color: 'var(--sx-accent)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          Flipbook <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {canManage && (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <select
                      className="sx2-select"
                      aria-label={`Status for ${edition.title}`}
                      value={edition.status}
                      disabled={isBusy}
                      style={{ padding: '5px 8px', fontSize: '11.5px' }}
                      onChange={(e) => void handleStatusChange(edition, e.target.value as EditionStatus)}
                    >
                      <option value="upcoming">Upcoming</option>
                      <option value="current">Current</option>
                      <option value="archived">Archived</option>
                    </select>
                    <button
                      type="button"
                      className="sx2-btn-ghost"
                      style={{ padding: '6px 8px' }}
                      disabled={isBusy || idx === 0}
                      title="Move Up"
                      onClick={() => void handleMove(edition, -1)}
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="sx2-btn-ghost"
                      style={{ padding: '6px 8px' }}
                      disabled={isBusy || idx === sortedEditions.length - 1}
                      title="Move Down"
                      onClick={() => void handleMove(edition, 1)}
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className="sx2-btn-ghost"
                      style={{ padding: '6px 9px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      disabled={isBusy}
                      onClick={() => startEdit(edition)}
                    >
                      <Pencil size={13} />
                      <span>Edit</span>
                    </button>
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          className="sx2-btn-danger"
                          style={{ padding: '6px 9px', fontSize: '11.5px' }}
                          disabled={isBusy}
                          onClick={() => void handleDelete(edition)}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          className="sx2-btn-ghost"
                          style={{ padding: '6px 9px', fontSize: '11.5px' }}
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="sx2-btn-ghost"
                        style={{ padding: '6px 9px', fontSize: '11.5px', color: '#B91C1C', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(edition.id)}
                      >
                        <Trash2 size={13} />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
