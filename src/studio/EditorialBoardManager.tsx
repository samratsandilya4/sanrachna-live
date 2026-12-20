import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {
  DEFAULT_ROLE_PRESETS,
  DEFAULT_SECTION_PRESETS,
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

const CUSTOM_OPTION_VALUE = '__sanrachna_custom__';

interface BoardFormState {
  name: string;
  role: string;
  section_group: string;
  department: string;
  batch_year: string;
  bio: string;
  photo_url: string;
  linkedin_url: string;
  is_active: boolean;
}

const EMPTY_FORM: BoardFormState = {
  name: '',
  role: 'Editorial Core',
  section_group: 'Editorial Core',
  department: '',
  batch_year: '',
  bio: '',
  photo_url: '',
  linkedin_url: '',
  is_active: true,
};

function mergeUniqueOptions(presets: string[], existingValues: Array<string | null | undefined>, currentValue?: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const push = (raw: string | null | undefined) => {
    const clean = (raw || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };
  for (const p of presets) push(p);
  for (const v of existingValues) push(v);
  if (currentValue) push(currentValue);
  return result;
}

function getInitials(name: string): string {
  const clean = name.replace(/^(Dr\.|Prof\.|Ms\.|Mr\.)\s+/i, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface DynamicComboSelectProps {
  label: string;
  value: string;
  options: string[];
  placeholder: string;
  required?: boolean;
  onChange: (nextVal: string) => void;
}

const DynamicComboSelect = memo(function DynamicComboSelect({
  label,
  value,
  options,
  placeholder,
  required = false,
  onChange,
}: DynamicComboSelectProps) {
  const [customMode, setCustomMode] = useState(false);

  const matchedOption = useMemo(() => {
    const needle = value.trim().toLowerCase();
    if (!needle) return '';
    return options.find((opt) => opt.toLowerCase() === needle) || '';
  }, [options, value]);

  const showCustomInput = customMode || (value.trim().length > 0 && !matchedOption);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
        <span>{label}</span>
        {showCustomInput && (
          <button
            type="button"
            onClick={() => {
              setCustomMode(false);
              if (options.length > 0 && !matchedOption) onChange(options[0]);
            }}
            style={{
              border: 'none',
              background: 'transparent',
              color: 'var(--sx-accent)',
              fontSize: '10px',
              fontWeight: 700,
              cursor: 'pointer',
              padding: 0,
            }}
          >
            Choose from list
          </button>
        )}
      </div>

      {showCustomInput ? (
        <input
          autoFocus={customMode}
          required={required}
          className="sx2-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
      ) : (
        <select
          required={required}
          className="sx2-select"
          value={matchedOption || ''}
          onChange={(e) => {
            if (e.target.value === CUSTOM_OPTION_VALUE) {
              setCustomMode(true);
              onChange('');
            } else {
              setCustomMode(false);
              onChange(e.target.value);
            }
          }}
        >
          {!matchedOption && <option value="" disabled>Select...</option>}
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
          <option value={CUSTOM_OPTION_VALUE}>+ Add new / custom...</option>
        </select>
      )}
    </div>
  );
});

interface BoardMemberFormModalProps {
  open: boolean;
  editingMember: EditorialBoardMemberRow | null;
  roleOptions: string[];
  sectionOptions: string[];
  nextDisplayOrder: number;
  onClose: () => void;
  onCreateMember: EditorialBoardManagerProps['onCreateMember'];
  onUpdateMember: EditorialBoardManagerProps['onUpdateMember'];
  onSaved: (message: string) => void;
}

const BoardMemberFormModal = memo(function BoardMemberFormModal({
  open,
  editingMember,
  roleOptions,
  sectionOptions,
  nextDisplayOrder,
  onClose,
  onCreateMember,
  onUpdateMember,
  onSaved,
}: BoardMemberFormModalProps) {
  const [form, setForm] = useState<BoardFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState('');

  // Populate synchronously from in-memory prop — zero network delay.
  useEffect(() => {
    if (!open) return;
    setFormError('');
    if (editingMember) {
      setForm({
        name: editingMember.name || '',
        role: editingMember.role || '',
        section_group: editingMember.section_group || 'Review Team',
        department: editingMember.department || '',
        batch_year: editingMember.batch_year || '',
        bio: editingMember.bio || '',
        photo_url: editingMember.photo_url || '',
        linkedin_url: editingMember.linkedin_url || '',
        is_active: editingMember.is_active !== false,
      });
    } else {
      setForm({
        ...EMPTY_FORM,
        role: 'Editor',
        section_group: 'Editorial Core',
      });
    }
  }, [open, editingMember]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  const effectiveRoleOptions = useMemo(
    () => mergeUniqueOptions(roleOptions, [], editingMember?.role),
    [roleOptions, editingMember?.role]
  );

  const effectiveSectionOptions = useMemo(
    () => mergeUniqueOptions(sectionOptions, [], editingMember?.section_group),
    [sectionOptions, editingMember?.section_group]
  );

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please select an image file (JPG, PNG, or WebP).');
      return;
    }
    setFormError('');
    setUploadingPhoto(true);
    try {
      const publicUrl = await uploadBoardPhoto(file);
      setForm((prev) => ({ ...prev, photo_url: publicUrl }));
    } catch (err) {
      setFormError(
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
    const name = form.name.trim();
    const role = form.role.trim();
    const sectionGroup = form.section_group.trim() || 'Review Team';
    if (!name || !role) {
      setFormError('Name and post / designation are required.');
      return;
    }
    const cleanPhoto = form.photo_url.trim();
    if (cleanPhoto && !isSafeExternalResourceUrl(cleanPhoto)) {
      setFormError('Photo URL must start with https://, http://, or /.');
      return;
    }
    const cleanLinkedin = form.linkedin_url.trim();
    if (cleanLinkedin && !isSafeExternalResourceUrl(cleanLinkedin)) {
      setFormError('LinkedIn URL must start with https:// or http://.');
      return;
    }

    setFormError('');
    setSaving(true);
    try {
      const payload = {
        name,
        role,
        section_group: sectionGroup,
        department: form.department.trim() || null,
        batch_year: form.batch_year.trim() || null,
        bio: form.bio.trim() || null,
        photo_url: cleanPhoto || null,
        linkedin_url: cleanLinkedin || null,
        is_active: form.is_active,
      };
      if (editingMember) {
        const res = await onUpdateMember(editingMember.id, payload);
        if (!res.ok) {
          setFormError(res.error || 'Could not update member.');
          return;
        }
        onSaved(`Updated ${name}.`);
      } else {
        const res = await onCreateMember({
          ...payload,
          display_order: nextDisplayOrder,
        });
        if (!res.ok) {
          setFormError(res.error || 'Could not add member.');
          return;
        }
        onSaved(`Added ${name} to the Editorial Board.`);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingMember ? `Edit ${editingMember.name}` : 'Add Board Member'}
      onClick={() => {
        if (!saving) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9990,
        background: 'rgba(18, 12, 13, 0.56)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '18px',
        boxSizing: 'border-box',
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '720px',
          maxHeight: '90dvh',
          overflowY: 'auto',
          background: 'var(--sx-panel-solid)',
          border: '1px solid #C8A24A',
          borderRadius: '18px',
          padding: '22px 24px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.34)',
          display: 'flex',
          flexDirection: 'column',
          gap: '13px',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <div>
            <span className="sx2-kicker">
              {editingMember ? 'EDIT BOARD MEMBER' : 'NEW BOARD MEMBER'}
            </span>
            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '22px', margin: '3px 0 0' }}>
              {editingMember ? editingMember.name : 'Add Member'}
            </h2>
          </div>
          <button
            type="button"
            className="sx2-btn-ghost"
            aria-label="Close modal"
            disabled={saving}
            onClick={onClose}
            style={{ padding: '7px' }}
          >
            <X size={16} />
          </button>
        </div>

        {formError && (
          <div
            role="alert"
            style={{
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1px solid rgba(185,28,28,0.4)',
              background: 'rgba(185,28,28,0.08)',
              color: '#B91C1C',
              fontSize: '12.5px',
              fontWeight: 700,
            }}
          >
            {formError}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '11px' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800 }}>
            FULL NAME *
            <input
              autoFocus
              required
              className="sx2-input"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. Priya Kumari"
            />
          </label>

          <DynamicComboSelect
            label="POST / DESIGNATION *"
            required
            value={form.role}
            options={effectiveRoleOptions}
            placeholder="Type new post (e.g. Joint Editor)"
            onChange={(nextRole) => setForm((p) => ({ ...p, role: nextRole }))}
          />

          <DynamicComboSelect
            label="BOARD SECTION *"
            required
            value={form.section_group}
            options={effectiveSectionOptions}
            placeholder="Type new section (e.g. Media & Reels)"
            onChange={(nextGroup) => setForm((p) => ({ ...p, section_group: nextGroup }))}
          />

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
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', fontWeight: 800, flex: '1 1 260px' }}>
            PHOTO URL OR UPLOAD NEW
            <input
              className="sx2-input"
              value={form.photo_url}
              onChange={(e) => setForm((p) => ({ ...p, photo_url: e.target.value }))}
              placeholder="https://... or upload a new image"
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
            {uploadingPhoto ? <Loader2 size={14} className="st-spin" /> : <Upload size={14} />}
            <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
            <input
              type="file"
              accept="image/*"
              hidden
              disabled={uploadingPhoto}
              onChange={(e) => {
                void handlePhotoUpload(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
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

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '6px', borderTop: '1px solid var(--sx-border)' }}>
          <button type="button" className="sx2-btn-ghost" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="sx2-btn-maroon"
            disabled={saving || uploadingPhoto}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}
          >
            {saving && <Loader2 size={14} className="st-spin" />}
            <span>{saving ? 'Saving...' : editingMember ? 'Save Changes' : 'Add Member'}</span>
          </button>
        </div>
      </form>
    </div>
  );
});

interface BoardMemberCardProps {
  member: EditorialBoardMemberRow;
  canManage: boolean;
  isFirst: boolean;
  isLast: boolean;
  isBusy: boolean;
  isConfirming: boolean;
  onEdit: (member: EditorialBoardMemberRow) => void;
  onMove: (member: EditorialBoardMemberRow, dir: -1 | 1) => void;
  onToggleActive: (member: EditorialBoardMemberRow) => void;
  onAskDelete: (id: string) => void;
  onCancelDelete: () => void;
  onConfirmDelete: (member: EditorialBoardMemberRow) => void;
}

const BoardMemberCard = memo(function BoardMemberCard({
  member,
  canManage,
  isFirst,
  isLast,
  isBusy,
  isConfirming,
  onEdit,
  onMove,
  onToggleActive,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
}: BoardMemberCardProps) {
  return (
    <div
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
            loading="lazy"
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
            disabled={isBusy || isFirst}
            title="Move Up"
            aria-label={`Move ${member.name} up`}
            onClick={() => onMove(member, -1)}
          >
            <ArrowUp size={13} />
          </button>
          <button
            type="button"
            className="sx2-btn-ghost"
            style={{ padding: '6px 8px' }}
            disabled={isBusy || isLast}
            title="Move Down"
            aria-label={`Move ${member.name} down`}
            onClick={() => onMove(member, 1)}
          >
            <ArrowDown size={13} />
          </button>
          <button
            type="button"
            className="sx2-btn-ghost"
            style={{ padding: '6px 9px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            disabled={isBusy}
            onClick={() => onToggleActive(member)}
          >
            {member.is_active ? <EyeOff size={13} /> : <Eye size={13} />}
            <span>{member.is_active ? 'Hide' : 'Show'}</span>
          </button>
          <button
            type="button"
            className="sx2-btn-ghost"
            style={{ padding: '6px 9px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            disabled={isBusy}
            onClick={() => onEdit(member)}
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
                onClick={() => onConfirmDelete(member)}
              >
                Confirm
              </button>
              <button
                type="button"
                className="sx2-btn-ghost"
                style={{ padding: '6px 9px', fontSize: '11.5px' }}
                disabled={isBusy}
                onClick={onCancelDelete}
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
              onClick={() => onAskDelete(member.id)}
            >
              <Trash2 size={13} />
              <span>Delete</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
});

const EditorialBoardManager = memo(function EditorialBoardManager({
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
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<EditorialBoardMemberRow | null>(null);
  const [importing, setImporting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [filterGroup, setFilterGroup] = useState<string>('all');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const flash = useCallback((type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 3800);
  }, []);

  const sortedMembers = useMemo(
    () =>
      [...members].sort((a, b) => {
        if (a.display_order !== b.display_order) return a.display_order - b.display_order;
        return (a.created_at || '').localeCompare(b.created_at || '');
      }),
    [members]
  );

  // Dynamically combine presets + all saved values (case-insensitive deduplicated).
  const roleOptions = useMemo(
    () => mergeUniqueOptions(DEFAULT_ROLE_PRESETS, sortedMembers.map((m) => m.role)),
    [sortedMembers]
  );

  const sectionOptions = useMemo(
    () => mergeUniqueOptions(DEFAULT_SECTION_PRESETS, sortedMembers.map((m) => m.section_group)),
    [sortedMembers]
  );

  // Dynamic filter pills including custom section groups.
  const filterChips = useMemo(() => {
    const map = new Map<string, { id: string; label: string; count: number }>();
    for (const member of sortedMembers) {
      const meta = getBoardSectionMeta(member.section_group);
      const existing = map.get(meta.id);
      if (existing) existing.count += 1;
      else map.set(meta.id, { id: meta.id, label: meta.label, count: 1 });
    }
    return Array.from(map.values());
  }, [sortedMembers]);

  const visibleMembers = useMemo(() => {
    if (filterGroup === 'all') return sortedMembers;
    return sortedMembers.filter((m) => getBoardSectionMeta(m.section_group).id === filterGroup);
  }, [sortedMembers, filterGroup]);

  const nextDisplayOrder = useMemo(
    () => sortedMembers.reduce((max, m) => Math.max(max, m.display_order || 0), 0) + 1,
    [sortedMembers]
  );

  const handleOpenNew = useCallback(() => {
    setEditingMember(null);
    setModalOpen(true);
  }, []);

  const handleOpenEdit = useCallback((member: EditorialBoardMemberRow) => {
    setEditingMember(member);
    setModalOpen(true);
  }, []);

  const handleCloseModal = useCallback(() => {
    setModalOpen(false);
    setEditingMember(null);
  }, []);

  const handleSaved = useCallback(
    (message: string) => {
      flash('ok', message);
    },
    [flash]
  );

  const handleMove = useCallback(
    async (member: EditorialBoardMemberRow, direction: -1 | 1) => {
      if (!canManage) return;
      const idx = sortedMembers.findIndex((m) => m.id === member.id);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= sortedMembers.length) return;
      setBusyId(member.id);
      const res = await onSwapOrder(member, sortedMembers[targetIdx]);
      setBusyId(null);
      if (!res.ok) flash('err', res.error || 'Could not reorder members.');
    },
    [canManage, sortedMembers, onSwapOrder, flash]
  );

  const handleToggleActive = useCallback(
    async (member: EditorialBoardMemberRow) => {
      if (!canManage) return;
      setBusyId(member.id);
      const res = await onUpdateMember(member.id, { is_active: !member.is_active });
      setBusyId(null);
      if (!res.ok) flash('err', res.error || 'Could not update visibility.');
      else flash('ok', `${member.name} is now ${!member.is_active ? 'visible' : 'hidden'}.`);
    },
    [canManage, onUpdateMember, flash]
  );

  const handleConfirmDelete = useCallback(
    async (member: EditorialBoardMemberRow) => {
      if (!canManage) return;
      setBusyId(member.id);
      const res = await onDeleteMember(member.id);
      setBusyId(null);
      setConfirmDeleteId(null);
      if (!res.ok) flash('err', res.error || 'Could not delete member.');
      else flash('ok', `Removed ${member.name}.`);
    },
    [canManage, onDeleteMember, flash]
  );

  const handleAskDelete = useCallback((id: string) => setConfirmDeleteId(id), []);
  const handleCancelDelete = useCallback(() => setConfirmDeleteId(null), []);

  const handleImport = async () => {
    if (!canManage || importing) return;
    setImporting(true);
    const res = await onImportFallback();
    setImporting(false);
    if (!res.ok) flash('err', res.error || 'Could not import current board.');
    else flash('ok', `Imported ${FALLBACK_BOARD_SEED.length} board members to Supabase.`);
  };

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '26px 30px' }}>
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
            Manage faculty advisors and student coordinators shown on the public site. Add custom posts or sections anytime — they automatically appear on the public Editorial Board too.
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
              onClick={handleOpenNew}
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
          {filterChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              className={filterGroup === chip.id ? 'sx2-btn-maroon' : 'sx2-btn-ghost'}
              style={{ padding: '5px 11px', fontSize: '11.5px' }}
              onClick={() => setFilterGroup(chip.id)}
            >
              {chip.label} ({chip.count})
            </button>
          ))}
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
              return (
                <BoardMemberCard
                  key={member.id}
                  member={member}
                  canManage={canManage}
                  isFirst={globalIdx <= 0}
                  isLast={globalIdx < 0 || globalIdx >= sortedMembers.length - 1}
                  isBusy={busyId === member.id}
                  isConfirming={confirmDeleteId === member.id}
                  onEdit={handleOpenEdit}
                  onMove={handleMove}
                  onToggleActive={handleToggleActive}
                  onAskDelete={handleAskDelete}
                  onCancelDelete={handleCancelDelete}
                  onConfirmDelete={handleConfirmDelete}
                />
              );
            })}
          </div>
        )}
      </div>

      <BoardMemberFormModal
        key={modalOpen ? (editingMember?.id ?? 'new') : 'closed'}
        open={modalOpen && canManage}
        editingMember={editingMember}
        roleOptions={roleOptions}
        sectionOptions={sectionOptions}
        nextDisplayOrder={nextDisplayOrder}
        onClose={handleCloseModal}
        onCreateMember={onCreateMember}
        onUpdateMember={onUpdateMember}
        onSaved={handleSaved}
      />
    </div>
  );
});

export default EditorialBoardManager;
