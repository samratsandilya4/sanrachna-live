import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import {
  BOARD_SECTION_GROUPS,
  FALLBACK_BOARD_SEED,
  getBoardSectionMeta,
  uploadBoardPhoto,
  type EditorialBoardMemberRow,
} from '../lib/editorialBoardData';
import { isSafeExternalResourceUrl } from '../lib/utils';

interface EditorialBoardManagerProps {
  members: EditorialBoardMemberRow[];
  loading: boolean;
  error: string;
  canManage: boolean;
  onRefresh: () => void | Promise<void>;
  onCreateMember: (
    payload: Omit<EditorialBoardMemberRow, 'id' | 'created_at'>
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateMember: (
    id: string,
    payload: Partial<Omit<EditorialBoardMemberRow, 'id' | 'created_at'>>
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteMember: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onSwapOrder: (
    first: EditorialBoardMemberRow,
    second: EditorialBoardMemberRow
  ) => Promise<{ ok: boolean; error?: string }>;
  onImportFallback: () => Promise<{ ok: boolean; error?: string }>;
}

const EMPTY_FORM = {
  name: '',
  role: '',
  section_group: 'Editorial Core',
  department: '',
  batch_year: '',
  bio: '',
  photo_url: '',
  linkedin_url: '',
  is_active: true,
};

const SECTION_OPTIONS = [
  'Patron',
  'Faculty Advisor',
  'Editorial Core',
  'Review Team',
  'Web Master',
  'Photography Team',
  'Fine Arts Team',
  'Graphic Content Team',
  'Public Relations Team',
];

function getInitials(name: string): string {
  const clean = name.replace(/^(Dr\.|Prof\.|Ms\.|Mr\.)\s+/i, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function EditorialBoardManager({
  members,
  loading,
  error,
  canManage,
  onRefresh,
  onCreateMember,
  onUpdateMember,
  onDeleteMember,
  onSwapOrder,
  onImportFallback,
}: EditorialBoardManagerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [importing, setImporting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [filterGroup, setFilterGroup] = useState<string>('all');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const flash = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const sortedMembers = useMemo(
    () =>
      [...members].sort((a, b) => {
        if (a.display_order !== b.display_order) return a.display_order - b.display_order;
        return (a.created_at || '').localeCompare(b.created_at || '');
      }),
    [members]
  );

  const visibleMembers = useMemo(() => {
    if (filterGroup === 'all') return sortedMembers;
    return sortedMembers.filter((m) => getBoardSectionMeta(m.section_group).id === filterGroup);
  }, [sortedMembers, filterGroup]);

  const startNew = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const startEdit = (member: EditorialBoardMemberRow) => {
    setEditingId(member.id);
    setForm({
      name: member.name || '',
      role: member.role || '',
      section_group: member.section_group || 'Review Team',
      department: member.department || '',
      batch_year: member.batch_year || '',
      bio: member.bio || '',
      photo_url: member.photo_url || '',
      linkedin_url: member.linkedin_url || '',
      is_active: member.is_active !== false,
    });
    setFormOpen(true);
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      flash('err', 'Please select an image file (JPG, PNG, or WebP).');
      return;
    }
    setUploadingPhoto(true);
    try {
      const publicUrl = await uploadBoardPhoto(file);
      setForm((prev) => ({ ...prev, photo_url: publicUrl }));
      flash('ok', 'Photo compressed & uploaded.');
    } catch (err) {
      flash(
        'err',
        err instanceof Error
          ? `Photo upload failed: ${err.message}`
          : 'Could not upload photo to Supabase Storage.'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canManage) return;
    const name = form.name.trim();
    const role = form.role.trim();
    if (!name || !role) {
      flash('err', 'Name and role are required.');
      return;
    }
    const cleanPhoto = form.photo_url.trim();
    if (cleanPhoto && !isSafeExternalResourceUrl(cleanPhoto)) {
      flash('err', 'Photo URL must start with https://, http://, or /.');
      return;
    }
    const cleanLinkedin = form.linkedin_url.trim();
    if (cleanLinkedin && !isSafeExternalResourceUrl(cleanLinkedin)) {
      flash('err', 'LinkedIn URL must start with https:// or http://.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        const res = await onUpdateMember(editingId, {
          name,
          role,
          section_group: form.section_group.trim() || 'Review Team',
          department: form.department.trim() || null,
          batch_year: form.batch_year.trim() || null,
          bio: form.bio.trim() || null,
          photo_url: cleanPhoto || null,
          linkedin_url: cleanLinkedin || null,
          is_active: form.is_active,
        });
        if (!res.ok) {
          flash('err', res.error || 'Could not update member.');
          return;
        }
        flash('ok', `Updated ${name}.`);
      } else {
        const maxOrder = sortedMembers.reduce((max, m) => Math.max(max, m.display_order || 0), 0);
        const res = await onCreateMember({
          name,
          role,
          section_group: form.section_group.trim() || 'Review Team',
          department: form.department.trim() || null,
          batch_year: form.batch_year.trim() || null,
          bio: form.bio.trim() || null,
          photo_url: cleanPhoto || null,
          linkedin_url: cleanLinkedin || null,
          display_order: maxOrder + 1,
          is_active: form.is_active,
        });
        if (!res.ok) {
          flash('err', res.error || 'Could not add member.');
          return;
        }
        flash('ok', `Added ${name} to the Editorial Board.`);
      }
      setFormOpen(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (member: EditorialBoardMemberRow, direction: -1 | 1) => {
    if (!canManage) return;
    const idx = sortedMembers.findIndex((m) => m.id === member.id);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= sortedMembers.length) return;
    setBusyId(member.id);
    const res = await onSwapOrder(member, sortedMembers[targetIdx]);
    setBusyId(null);
    if (!res.ok) flash('err', res.error || 'Could not reorder members.');
  };

  const handleToggleActive = async (member: EditorialBoardMemberRow) => {
    if (!canManage) return;
    setBusyId(member.id);
    const res = await onUpdateMember(member.id, { is_active: !member.is_active });
    setBusyId(null);
    if (!res.ok) {
      flash('err', res.error || 'Could not update visibility.');
    } else {
      flash('ok', `${member.name} is now ${!member.is_active ? 'visible' : 'hidden'}.`);
    }
  };

  const handleDelete = async (member: EditorialBoardMemberRow) => {
    if (!canManage) return;
    setBusyId(member.id);
    const res = await onDeleteMember(member.id);
    setBusyId(null);
    setConfirmDeleteId(null);
    if (!res.ok) flash('err', res.error || 'Could not delete member.');
    else flash('ok', `Removed ${member.name}.`);
  };

  const handleImport = async () => {
    if (!canManage || importing) return;
    setImporting(true);
    const res = await onImportFallback();
    setImporting(false);
    if (!res.ok) flash('err', res.error || 'Could not import current board.');
    else flash('ok', `Imported ${FALLBACK_BOARD_SEED.length} board members to Supabase.`);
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
          <span className="sx2-kicker">EDITORIAL BOARD CMS • LIVE PUBLIC DIRECTORY</span>
          <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: '30px', margin: '4px 0 6px' }}>
            Editorial Board
          </h1>
          <p className="sx2-muted" style={{ margin: 0, fontSize: '13px', maxWidth: '600px' }}>
            Manage faculty advisors and student coordinators shown on the public site. If empty, the site automatically falls back to the built-in committee.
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
              <span>Add Member</span>
            </button>
          )}
        </div>
      </div>

      {!canManage && (
        <div
          className="sx2-panel"
          style={{ maxWidth: '1080px', marginBottom: '16px', padding: '10px 14px', fontSize: '12.5px' }}
        >
          Read-only view. Only <strong>Web Master</strong> and <strong>Chief Editor</strong> can add, edit, reorder, or remove Editorial Board members.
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
            <span className="sx2-kicker">{editingId ? 'EDIT MEMBER' : 'NEW BOARD MEMBER'}</span>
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

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
              FULL NAME *
              <input
                required
                className="sx2-input"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Priya Kumari"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
              ROLE / DESIGNATION *
              <input
                required
                className="sx2-input"
                value={form.role}
                onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                placeholder="e.g. Chief Editor"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
              SECTION GROUP
              <select
                className="sx2-select"
                value={form.section_group}
                onChange={(e) => setForm((p) => ({ ...p, section_group: e.target.value }))}
              >
                {SECTION_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
              DEPARTMENT (OPTIONAL)
              <input
                className="sx2-input"
                value={form.department}
                onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
                placeholder="e.g. CSE"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
              BATCH YEAR (OPTIONAL)
              <input
                className="sx2-input"
                value={form.batch_year}
                onChange={(e) => setForm((p) => ({ ...p, batch_year: e.target.value }))}
                placeholder="e.g. 2023–2027"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
              LINKEDIN URL (OPTIONAL)
              <input
                className="sx2-input"
                value={form.linkedin_url}
                onChange={(e) => setForm((p) => ({ ...p, linkedin_url: e.target.value }))}
                placeholder="https://linkedin.com/in/..."
              />
            </label>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
            SHORT BIO
            <textarea
              rows={2}
              className="sx2-input"
              style={{ resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 }}
              value={form.bio}
              onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
              placeholder="Brief note about their role on the Editorial Board..."
            />
          </label>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'end' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800, flex: '1 1 280px' }}>
              PHOTO URL OR UPLOAD
              <input
                className="sx2-input"
                value={form.photo_url}
                onChange={(e) => setForm((p) => ({ ...p, photo_url: e.target.value }))}
                placeholder="https://... or upload an image"
              />
            </label>
            <label
              className="sx2-btn-ghost"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: uploadingPhoto ? 'wait' : 'pointer',
              }}
            >
              <Upload size={14} />
              <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
              <input
                type="file"
                accept="image/*"
                hidden
                disabled={uploadingPhoto}
                onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
              />
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '12.5px', fontWeight: 700, cursor: 'pointer', paddingBottom: '6px' }}>
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
              />
              <span>Visible on public site</span>
            </label>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button type="submit" className="sx2-btn-maroon" disabled={saving || uploadingPhoto}>
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Member'}
            </button>
          </div>
        </form>
      )}

      {!error && members.length === 0 && !loading && canManage && (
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
          <UserCheck size={28} style={{ color: '#C8A24A', marginBottom: '8px' }} />
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '22px', margin: '0 0 6px' }}>
            Migrate the Current Editorial Board in 1 Click
          </h2>
          <p className="sx2-muted" style={{ margin: '0 auto 14px', maxWidth: '520px', fontSize: '13px', lineHeight: 1.55 }}>
            The <code>editorial_board_members</code> table is currently empty, so the public site is displaying the built-in committee. Import all {FALLBACK_BOARD_SEED.length} current members now to start editing them live.
          </p>
          <button
            type="button"
            className="sx2-btn-maroon"
            disabled={importing}
            onClick={() => void handleImport()}
          >
            {importing ? 'Importing...' : 'Import Current Board to Database'}
          </button>
        </div>
      )}

      <div className="sx2-panel" style={{ maxWidth: '1080px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className={filterGroup === 'all' ? 'sx2-btn-maroon' : 'sx2-btn-ghost'}
            style={{ padding: '5px 11px', fontSize: '11.5px' }}
            onClick={() => setFilterGroup('all')}
          >
            All ({sortedMembers.length})
          </button>
          {BOARD_SECTION_GROUPS.map((grp) => {
            const count = sortedMembers.filter((m) => getBoardSectionMeta(m.section_group).id === grp.id).length;
            if (count === 0) return null;
            return (
              <button
                key={grp.id}
                type="button"
                className={filterGroup === grp.id ? 'sx2-btn-maroon' : 'sx2-btn-ghost'}
                style={{ padding: '5px 11px', fontSize: '11.5px' }}
                onClick={() => setFilterGroup(grp.id)}
              >
                {grp.label} ({count})
              </button>
            );
          })}
        </div>

        {loading && sortedMembers.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px 0' }}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="st-skeleton-shimmer" style={{ height: '62px', borderRadius: '12px' }} />
            ))}
          </div>
        ) : visibleMembers.length === 0 ? (
          <div className="sx2-muted" style={{ padding: '26px 16px', textAlign: 'center', fontSize: '13px' }}>
            No board members found in this view.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
            {visibleMembers.map((member) => {
              const globalIdx = sortedMembers.findIndex((m) => m.id === member.id);
              const isBusy = busyId === member.id;
              const isConfirming = confirmDeleteId === member.id;
              return (
                <div
                  key={member.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    flexWrap: 'wrap',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    border: '1px solid var(--sx-border)',
                    background: 'var(--sx-panel-solid)',
                    opacity: member.is_active ? 1 : 0.62,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: '1 1 280px' }}>
                    {member.photo_url && isSafeExternalResourceUrl(member.photo_url) ? (
                      <img
                        src={member.photo_url}
                        alt={member.name}
                        style={{
                          width: '44px',
                          height: '44px',
                          borderRadius: '50%',
                          objectFit: 'cover',
                          border: '1.5px solid #C8A24A',
                          flexShrink: 0,
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '44px',
                          height: '44px',
                          borderRadius: '50%',
                          background: '#5C0F1B',
                          color: '#FAF4EB',
                          fontWeight: 800,
                          fontSize: '13px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: '1.5px solid #C8A24A',
                          flexShrink: 0,
                        }}
                      >
                        {getInitials(member.name)}
                      </div>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '14.5px' }}>{member.name}</strong>
                        <span
                          style={{
                            fontSize: '9.5px',
                            fontWeight: 800,
                            letterSpacing: '0.06em',
                            textTransform: 'uppercase',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            border: '1px solid var(--sx-border)',
                            color: 'var(--sx-accent)',
                          }}
                        >
                          {member.section_group}
                        </span>
                        {!member.is_active && (
                          <span
                            style={{
                              fontSize: '9.5px',
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              padding: '2px 7px',
                              borderRadius: '999px',
                              background: 'rgba(185,28,28,0.1)',
                              color: '#B91C1C',
                            }}
                          >
                            Hidden
                          </span>
                        )}
                      </div>
                      <div className="sx2-muted" style={{ fontSize: '12px', marginTop: '2px' }}>
                        {member.role}
                        {member.department ? ` • ${member.department}` : ''}
                        {member.batch_year ? ` • ${member.batch_year}` : ''}
                      </div>
                    </div>
                  </div>

                  {canManage && (
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="sx2-btn-ghost"
                        style={{ padding: '6px 8px' }}
                        disabled={isBusy || globalIdx <= 0}
                        title="Move Up"
                        aria-label={`Move ${member.name} up`}
                        onClick={() => void handleMove(member, -1)}
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className="sx2-btn-ghost"
                        style={{ padding: '6px 8px' }}
                        disabled={isBusy || globalIdx < 0 || globalIdx >= sortedMembers.length - 1}
                        title="Move Down"
                        aria-label={`Move ${member.name} down`}
                        onClick={() => void handleMove(member, 1)}
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        className="sx2-btn-ghost"
                        style={{ padding: '6px 9px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                        disabled={isBusy}
                        onClick={() => void handleToggleActive(member)}
                      >
                        {member.is_active ? <EyeOff size={13} /> : <Eye size={13} />}
                        <span>{member.is_active ? 'Hide' : 'Show'}</span>
                      </button>
                      <button
                        type="button"
                        className="sx2-btn-ghost"
                        style={{ padding: '6px 9px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                        disabled={isBusy}
                        onClick={() => startEdit(member)}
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
                            onClick={() => void handleDelete(member)}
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
                          onClick={() => setConfirmDeleteId(member.id)}
                        >
                          <Trash2 size={13} />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
