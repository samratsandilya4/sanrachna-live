import { useEffect, useState, useMemo } from 'react';
import type {
  AnnouncementItem,
  EditorialRole,
  EditorialRoleRow,
  StudioTab,
  SubmissionMetaLocal,
  SubmissionRow,
} from './types';
import { DEFAULT_META, STATUS_OPTIONS } from './helpers';
import { ASSIGNABLE_ROLES, getRoleLabel } from './permissions';
import { supabase } from '../lib/supabase';
import StudioMediaUpload from './components/StudioMediaUpload';

interface IssuePlannerAndBroadcastProps {
  activeTab: Extract<StudioTab, 'toc' | 'announcements' | 'analytics' | 'controls'>;
  submissions: SubmissionRow[];
  metaMap: Record<string, SubmissionMetaLocal>;
  onUpdateMeta: (refId: string, updater: (prev: SubmissionMetaLocal) => SubmissionMetaLocal) => void;
  announcements: AnnouncementItem[];
  onSaveAnnouncement: (
    payload: {
      title: string;
      message: string;
      tag: AnnouncementItem['tag'];
      display_type: AnnouncementItem['display_type'];
      is_pinned: boolean;
    },
    editingId: string | null
  ) => Promise<{ ok: boolean; error?: string }>;
  onToggleAnnouncement: (id: string, field: 'is_active' | 'is_pinned', nextVal: boolean) => Promise<void>;
  onDeleteAnnouncement: (id: string) => Promise<void>;
  submissionsClosed: boolean;
  onChangeSubmissionsClosed: (val: boolean) => void;
  guidelinesUrl: string;
  onChangeGuidelinesUrl: (val: string) => void;
  templateUrl: string;
  onChangeTemplateUrl: (val: string) => void;
  onSavePortalControls: () => Promise<{ ok: boolean; error?: string }>;
  canManageAnnouncements: boolean;
  canManageControls: boolean;
  canManageRoles: boolean;
  canAccessSecretPage: boolean;
  currentUserEmail: string | null;
  secretPageEnabled: boolean;
  secretPageSaving: boolean;
  onToggleSecretPage: (enabled: boolean) => void | Promise<void>;
  submissionDeadline: string | null;
  submissionClosedNote: string;
  onSaveSubmissionSchedule: (
    deadline: string | null,
    closedNote: string
  ) => Promise<{ ok: boolean; error?: string }>;
  publicCertificatesEnabled: boolean;
  publicCertificatesSaving: boolean;
  onTogglePublicCertificates: (enabled: boolean) => void | Promise<void>;
  maintenanceMode: boolean;
  maintenanceTitle: string;
  maintenanceMessage: string;
  maintenanceEta: string;
  maintenanceSaving: boolean;
  maintenanceColumnsReady: boolean;
  onToggleMaintenanceMode: (enabled: boolean) => Promise<{ ok: boolean; error?: string }>;
  onSaveMaintenanceCopy: (payload: {
    maintenance_title: string;
    maintenance_message: string;
    maintenance_eta: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onNotify?: (title: string, message: string, tone: 'emerald' | 'maroon' | 'gold') => void;
}

export default function IssuePlannerAndBroadcast({
  activeTab,
  submissions,
  metaMap,
  onUpdateMeta,
  announcements,
  onSaveAnnouncement,
  onToggleAnnouncement,
  onDeleteAnnouncement,
  submissionsClosed,
  onChangeSubmissionsClosed,
  guidelinesUrl,
  onChangeGuidelinesUrl,
  templateUrl,
  onChangeTemplateUrl,
  onSavePortalControls,
  canManageAnnouncements,
  canManageControls,
  canManageRoles,
  canAccessSecretPage,
  currentUserEmail,
  secretPageEnabled,
  secretPageSaving,
  onToggleSecretPage,
  submissionDeadline,
  submissionClosedNote,
  onSaveSubmissionSchedule,
  publicCertificatesEnabled,
  publicCertificatesSaving,
  onTogglePublicCertificates,
  maintenanceMode,
  maintenanceTitle,
  maintenanceMessage,
  maintenanceEta,
  maintenanceSaving,
  maintenanceColumnsReady,
  onToggleMaintenanceMode,
  onSaveMaintenanceCopy,
  onNotify,
}: IssuePlannerAndBroadcastProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [tag, setTag] = useState<AnnouncementItem['tag']>('Notice');
  const [displayType, setDisplayType] = useState<AnnouncementItem['display_type']>('both');
  const [pinned, setPinned] = useState(false);
  const [savingAnn, setSavingAnn] = useState(false);
  const [annMsg, setAnnMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [savingCtl, setSavingCtl] = useState(false);
  const [ctlMsg, setCtlMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [scheduleDeadlineLocal, setScheduleDeadlineLocal] = useState('');
  const [scheduleClosedNote, setScheduleClosedNote] = useState(submissionClosedNote);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleNow, setScheduleNow] = useState(Date.now());
  const [maintTitleDraft, setMaintTitleDraft] = useState(maintenanceTitle);
  const [maintMessageDraft, setMaintMessageDraft] = useState(maintenanceMessage);
  const [maintEtaDraft, setMaintEtaDraft] = useState(maintenanceEta);
  const [confirmingMaintOn, setConfirmingMaintOn] = useState(false);
  const [maintMsg, setMaintMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [savingMaintCopy, setSavingMaintCopy] = useState(false);
  const [roleMembers, setRoleMembers] = useState<EditorialRoleRow[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [roleEmail, setRoleEmail] = useState('');
  const [roleValue, setRoleValue] = useState<EditorialRole>('reviewer');
  const [assigningRole, setAssigningRole] = useState(false);
  const [roleBusyEmail, setRoleBusyEmail] = useState<string | null>(null);
  const [roleMsg, setRoleMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [authPassword, setAuthPassword] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [inviteBanner, setInviteBanner] = useState<{
    name: string;
    email: string;
    password: string;
    role: EditorialRole;
  } | null>(null);
  const [resetBanner, setResetBanner] = useState<{
    email: string;
    password: string;
  } | null>(null);

  useEffect(() => {
    setScheduleClosedNote(submissionClosedNote);
  }, [submissionClosedNote]);

  useEffect(() => {
    setMaintTitleDraft(maintenanceTitle);
  }, [maintenanceTitle]);

  useEffect(() => {
    setMaintMessageDraft(maintenanceMessage);
  }, [maintenanceMessage]);

  useEffect(() => {
    setMaintEtaDraft(maintenanceEta);
  }, [maintenanceEta]);

  useEffect(() => {
    if (!submissionDeadline) {
      setScheduleDeadlineLocal('');
      return;
    }
    const date = new Date(submissionDeadline);
    if (Number.isNaN(date.getTime())) {
      setScheduleDeadlineLocal('');
      return;
    }
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    setScheduleDeadlineLocal(local.toISOString().slice(0, 16));
  }, [submissionDeadline]);

  useEffect(() => {
    if (!submissionDeadline) {
      setScheduleNow(Date.now());
      return;
    }
    const deadlineMs = new Date(submissionDeadline).getTime();
    if (!Number.isFinite(deadlineMs) || deadlineMs <= Date.now()) {
      setScheduleNow(Date.now());
      return;
    }
    let timer: number | undefined;
    const update = () => {
      const nextNow = Date.now();
      setScheduleNow(nextNow);
      if (deadlineMs <= nextNow && timer !== undefined) {
        window.clearInterval(timer);
      }
    };
    update();
    timer = window.setInterval(update, 1000);
    return () => {
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [submissionDeadline]);

  const scheduleStatus = useMemo(() => {
    if (!submissionDeadline) {
      return { label: 'Manual Mode (No Deadline)', tone: 'muted' };
    }
    const deadlineMs = new Date(submissionDeadline).getTime();
    if (!Number.isFinite(deadlineMs)) {
      return { label: 'Manual Mode (No Deadline)', tone: 'muted' };
    }
    const remaining = deadlineMs - scheduleNow;
    if (remaining <= 0) {
      return { label: 'Auto-Closed · Deadline Passed', tone: 'danger' };
    }
    const totalSeconds = Math.max(0, Math.ceil(remaining / 1000));
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const time = `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
    return {
      label: `Active · Closes in ${days >= 1 ? `${days}d ` : ''}${time}`,
      tone: 'active',
    };
  }, [submissionDeadline, scheduleNow]);

  const liveMarqueePreview = useMemo(() => {
    const activeItems = announcements.filter(
      (a) => a.is_active && (a.display_type === 'ticker' || a.display_type === 'both')
    );
    if (!activeItems.length) {
      return 'EDITION 2026 • THEME: THE ZERO (शून्य) • SEND YOUR ORIGINAL ARTICLES, POETRY, AND ARTWORK TO SANRACHNA.GECGODDA@GMAIL.COM';
    }
    return activeItems
      .map((n) => `${n.title.toUpperCase()} • ${n.message.toUpperCase()}`)
      .join('  ✦  ');
  }, [announcements]);

  const tocEntries = useMemo(() => {
    const eligible = submissions.filter((s) =>
      ['Published', 'Reviewed', 'Edited'].includes(s.status || '')
    );
    return [...eligible].sort((a, b) => {
      const oa = metaMap[a.reference_id]?.tocOrder ?? 9999;
      const ob = metaMap[b.reference_id]?.tocOrder ?? 9999;
      if (oa !== ob) return oa - ob;
      return a.full_name.localeCompare(b.full_name);
    });
  }, [submissions, metaMap]);

  const moveTocOrder = (refId: string, delta: number) => {
    const idx = tocEntries.findIndex((x) => x.reference_id === refId);
    const swapIdx = idx + delta;
    if (idx < 0 || swapIdx < 0 || swapIdx >= tocEntries.length) return;
    const currentItem = tocEntries[idx];
    const neighborItem = tocEntries[swapIdx];
    const currentOrder = metaMap[currentItem.reference_id]?.tocOrder ?? idx + 1;
    const neighborOrder = metaMap[neighborItem.reference_id]?.tocOrder ?? swapIdx + 1;

    onUpdateMeta(currentItem.reference_id, (m) => ({ ...DEFAULT_META, ...m, tocOrder: neighborOrder }));
    onUpdateMeta(neighborItem.reference_id, (m) => ({ ...DEFAULT_META, ...m, tocOrder: currentOrder }));
  };

  const handleAnnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSavingAnn(true);
    setAnnMsg(null);

    const res = await onSaveAnnouncement(
      {
        title: title.trim(),
        message: message.trim(),
        tag,
        display_type: displayType,
        is_pinned: pinned,
      },
      editingId
    );
    setSavingAnn(false);

    if (!res.ok) {
      setAnnMsg({ type: 'err', text: res.error || 'Failed to publish.' });
      return;
    }

    setEditingId(null);
    setTitle('');
    setMessage('');
    setPinned(false);
    setAnnMsg({
      type: 'ok',
      text:
        displayType === 'both'
          ? 'Live on Top Marquee & Notice Board!'
          : 'Published live to website!',
    });
    setTimeout(() => setAnnMsg(null), 3200);
  };

  const callTeamAdmin = async (
    body: Record<string, unknown>
  ): Promise<{ ok: boolean; error?: string; data?: any }> => {
    let token: string | undefined;
    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();
      if (sessionError) {
        return {
          ok: false,
          error: `getSession failed: ${sessionError.message}`,
        };
      }
      token = sessionData.session?.access_token;
    } catch (error) {
      return {
        ok: false,
        error: `getSession network error: ${
          error instanceof Error ? error.message : String(error)
        }`,
      };
    }
    if (!token) {
      return { ok: false, error: 'Session expired — please sign in again' };
    }
    const action = typeof body.action === 'string' ? body.action : 'request';
    try {
      const response = await fetch('/api/team-admin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('application/json')) {
        return {
          ok: false,
          error:
            `Network error calling ${action} /api/team-admin: API route returned HTML instead of JSON (check vercel.json rewrite or live Vercel URL).`,
        };
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const serverError =
          typeof data.error === 'string'
            ? data.error
            : 'Unknown server error';
        return {
          ok: false,
          error: `HTTP ${response.status} in ${action}: ${serverError}`,
        };
      }
      return { ok: true, data };
    } catch (error) {
      return {
        ok: false,
        error: `Network error calling ${action} /api/team-admin: ${
          error instanceof Error ? error.message : 'Team administration service is unavailable.'
        }`,
      };
    }
  };

  const generatePassword = () => {
    const alphabet =
      'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
    const bytes = new Uint32Array(11);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let index = 0; index < bytes.length; index += 1) {
        bytes[index] = Math.floor(Math.random() * alphabet.length);
      }
    }
    return Array.from(bytes, (value) => alphabet[value % alphabet.length]).join('');
  };

  const roleLabel = (role: EditorialRole | string) => getRoleLabel(role);

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setRoleMsg({ type: 'ok', text: 'Copied to clipboard.' });
    } catch {
      setRoleMsg({ type: 'err', text: 'Unable to copy to clipboard.' });
    }
  };

  useEffect(() => {
    if (activeTab !== 'controls' || !canManageRoles) return;

    let active = true;
    const fetchRoles = async () => {
      setRolesLoading(true);
      const result = await callTeamAdmin({ action: 'list' });
      if (!active) return;
      if (!result.ok) {
        setRoleMsg({ type: 'err', text: result.error || 'Team administration request failed.' });
      } else {
        setRoleMembers((result.data?.members as EditorialRoleRow[]) || []);
      }
      setRolesLoading(false);
    };
    void fetchRoles();
    return () => {
      active = false;
    };
  }, [activeTab, canManageRoles]);

  const handleAssignRole = async (event: React.FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const normalizedEmail = roleEmail.trim().toLowerCase();
    const trimmedName = roleName.trim();
    if (!trimmedName || !normalizedEmail) return;
    if (authPassword.length < 8) {
      setRoleMsg({ type: 'err', text: 'Password must contain at least 8 characters.' });
      return;
    }

    setAssigningRole(true);
    setRoleMsg(null);
    const result = await callTeamAdmin({
      action: 'create',
      email: normalizedEmail,
      full_name: trimmedName,
      role: roleValue,
      password: authPassword,
    });

    if (!result.ok) {
      setRoleMsg({ type: 'err', text: result.error || 'Team administration request failed.' });
    } else {
      setRoleMembers((current) => {
        const existing = current.find(
          (member) => member.email.trim().toLowerCase() === normalizedEmail
        );
        const nextMember: EditorialRoleRow = {
          email: normalizedEmail,
          full_name: trimmedName,
          role: roleValue,
          created_at: existing?.created_at || new Date().toISOString(),
          user_id: result.data?.user_id ?? null,
          has_auth_account: true,
        };
        return existing
          ? current.map((member) =>
              member.email.trim().toLowerCase() === normalizedEmail ? nextMember : member
            )
          : [...current, nextMember];
      });
      setRoleName('');
      setRoleEmail('');
      setAuthPassword('');
      setShowAuthPassword(false);
      setRoleValue('reviewer');
      setRoleMsg({ type: 'ok', text: 'Role assigned successfully.' });
      setInviteBanner({
        name: trimmedName,
        email: normalizedEmail,
        password: authPassword,
        role: roleValue,
      });
    }
    setAssigningRole(false);
  };

  const handleRoleChange = async (email: string, role: EditorialRole) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail === currentUserEmail?.trim().toLowerCase()) return;

    setRoleBusyEmail(normalizedEmail);
    setRoleMsg(null);
    const member = roleMembers.find(
      (item) => item.email.trim().toLowerCase() === normalizedEmail
    );
    const previousRole = member?.role;
    setRoleMembers((current) =>
      current.map((item) =>
        item.email.trim().toLowerCase() === normalizedEmail ? { ...item, role } : item
      )
    );

    const result = await callTeamAdmin({
      action: 'update_role',
      email: normalizedEmail,
      role,
    });

    if (!result.ok) {
      setRoleMembers((current) =>
        current.map((item) =>
          item.email.trim().toLowerCase() === normalizedEmail
            ? { ...item, role: previousRole || item.role }
            : item
        )
      );
      setRoleMsg({ type: 'err', text: result.error || 'Team administration request failed.' });
    } else {
      setRoleMsg({ type: 'ok', text: 'Member role updated.' });
    }
    setRoleBusyEmail(null);
  };

  const handleRemoveRole = async (email: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail === currentUserEmail?.trim().toLowerCase()) return;
    if (!window.confirm(`Remove ${normalizedEmail} from the editorial team?`)) return;

    setRoleBusyEmail(normalizedEmail);
    setRoleMsg(null);
    const member = roleMembers.find(
      (item) => item.email.trim().toLowerCase() === normalizedEmail
    );
    const result = await callTeamAdmin({
      action: 'delete',
      email: normalizedEmail,
      user_id: member?.user_id ?? null,
    });

    if (!result.ok) {
      setRoleMsg({ type: 'err', text: result.error || 'Team administration request failed.' });
    } else {
      setRoleMembers((current) =>
        current.filter((item) => item.email.trim().toLowerCase() !== normalizedEmail)
      );
      setRoleMsg({ type: 'ok', text: 'Team member removed.' });
    }
    setRoleBusyEmail(null);
  };

  const handleResetPassword = async (member: EditorialRoleRow) => {
    if (!member.user_id) {
      setRoleMsg({
        type: 'err',
        text: 'This member has no linked Supabase Auth account.',
      });
      return;
    }
    if (!window.confirm(`Reset password for ${member.email}?`)) return;

    const newPassword = generatePassword();
    setRoleBusyEmail(member.email.trim().toLowerCase());
    setRoleMsg(null);
    const result = await callTeamAdmin({
      action: 'reset_password',
      email: member.email.trim().toLowerCase(),
      user_id: member.user_id,
      new_password: newPassword,
    });
    if (!result.ok) {
      setRoleMsg({ type: 'err', text: result.error || 'Team administration request failed.' });
    } else {
      setResetBanner({
        email: member.email.trim().toLowerCase(),
        password: newPassword,
      });
      setRoleMsg({ type: 'ok', text: 'Password reset successfully.' });
    }
    setRoleBusyEmail(null);
  };

  if (activeTab === 'announcements') {
    return (
      <div style={{ flex: 1, overflowY: 'auto', padding: '26px 30px' }} className="sx2-fade">
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: '30px', margin: '0 0 6px' }}>
          Marquee &amp; Notice Board
        </h1>
        <p className="sx2-muted" style={{ margin: '0 0 14px' }}>
          Publish or edit notices for <strong>Both (Marquee + Notice Board)</strong>, <strong>Top Marquee</strong>, or <strong>Notice Board</strong>.
        </p>

        <div
          style={{
            background: '#6E1423',
            color: '#FDF7EC',
            padding: '10px 16px',
            borderRadius: '12px',
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            border: '1px solid #B68621',
            overflow: 'hidden',
          }}
        >
          <span
            style={{
              background: '#E5C158',
              color: '#2B080E',
              fontSize: '9.5px',
              fontWeight: 900,
              letterSpacing: '0.12em',
              padding: '3px 8px',
              borderRadius: '6px',
              flexShrink: 0,
            }}
          >
            LIVE MARQUEE
          </span>
          <div style={{ fontSize: '12px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            📢 {liveMarqueePreview}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '20px', alignItems: 'start' }}>
          {canManageAnnouncements && (
          <form onSubmit={handleAnnSubmit} className="sx2-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <span className="sx2-kicker">{editingId ? 'EDIT ANNOUNCEMENT' : 'CREATE ANNOUNCEMENT'}</span>
            <input
              type="text"
              required
              className="sx2-input"
              placeholder="Headline (e.g., Edition I Submissions Extended)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <textarea
              rows={3}
              required
              className="sx2-input"
              placeholder="Announcement body text..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '10px', fontWeight: 800, letterSpacing: '0.14em', color: 'var(--sx-muted)', marginBottom: '4px' }}>
                  PLACEMENT
                </label>
                <select
                  className="sx2-select"
                  style={{ width: '100%' }}
                  value={displayType}
                  onChange={(e) => setDisplayType(e.target.value as AnnouncementItem['display_type'])}
                >
                  <option value="both">✦ Both: Marquee + Notice Board</option>
                  <option value="ticker">📢 Top Marquee Only</option>
                  <option value="notice">📋 Notice Board Only</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '10px', fontWeight: 800, letterSpacing: '0.14em', color: 'var(--sx-muted)', marginBottom: '4px' }}>
                  TAG
                </label>
                <select
                  className="sx2-select"
                  style={{ width: '100%' }}
                  value={tag}
                  onChange={(e) => setTag(e.target.value as AnnouncementItem['tag'])}
                >
                  <option value="Notice">Notice</option>
                  <option value="Deadline">Deadline</option>
                  <option value="Event">Event</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', cursor: 'pointer' }}>
              <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
              Pin to top
            </label>

            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="submit" className="sx2-btn-maroon" disabled={savingAnn}>
                {savingAnn ? 'Publishing...' : editingId ? 'Update Live →' : 'Publish Live →'}
              </button>
              {editingId && (
                <button
                  type="button"
                  className="sx2-btn-ghost"
                  onClick={() => {
                    setEditingId(null);
                    setTitle('');
                    setMessage('');
                  }}
                >
                  Cancel
                </button>
              )}
              {annMsg && (
                <span style={{ fontSize: '12.5px', fontWeight: 700, color: annMsg.type === 'ok' ? '#15803D' : '#B91C1C' }}>
                  {annMsg.text}
                </span>
              )}
            </div>
          </form>
          )}

          <div className="sx2-panel" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <span className="sx2-kicker">SAVED ANNOUNCEMENTS ({announcements.length})</span>
            {announcements.length === 0 ? (
              <div className="sx2-muted">No announcements yet.</div>
            ) : (
              announcements.map((a) => (
                <div
                  key={a.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: '12px',
                    border: '1px solid var(--sx-border)',
                    background: 'var(--sx-panel-solid)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', marginBottom: '4px' }}>
                    <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--sx-accent)' }}>
                      {(a.display_type || 'notice').toUpperCase()} • {a.tag}
                    </span>
                    <span style={{ fontWeight: 700, color: a.is_active ? '#15803D' : 'var(--sx-muted)' }}>
                      {a.is_active ? '● Live' : '○ Hidden'}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '14.5px' }}>{a.title}</div>
                  <p className="sx2-muted" style={{ margin: '4px 0 10px' }}>{a.message}</p>
                  {canManageAnnouncements && (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="sx2-btn-ghost"
                      onClick={() => {
                        setEditingId(a.id);
                        setTitle(a.title);
                        setMessage(a.message);
                        setTag(a.tag);
                        setDisplayType(a.display_type || 'both');
                        setPinned(Boolean(a.is_pinned));
                      }}
                    >
                      ✎ Edit
                    </button>
                    <button
                      type="button"
                      className="sx2-btn-ghost"
                      onClick={() => onToggleAnnouncement(a.id, 'is_active', a.is_active)}
                    >
                      {a.is_active ? 'Hide' : 'Show Live'}
                    </button>
                    <button type="button" className="sx2-btn-danger" onClick={() => onDeleteAnnouncement(a.id)}>
                      Delete
                    </button>
                  </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'toc') {
    return (
      <div style={{ flex: 1, overflowY: 'auto', padding: '26px 30px' }} className="sx2-fade">
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: '30px', margin: '0 0 6px' }}>
          Issue Planner (Table of Contents)
        </h1>
        <p className="sx2-muted" style={{ margin: '0 0 18px' }}>
          Arrange <strong>Edited</strong>, <strong>Reviewed</strong>, and <strong>Published</strong> works in issue order.
        </p>

        <div className="sx2-panel" style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '820px' }}>
          {tocEntries.length === 0 ? (
            <div className="sx2-muted">Mark entries as Edited, Reviewed, or Published to sequence them here.</div>
          ) : (
            tocEntries.map((item, index) => (
              <div
                key={item.reference_id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  border: '1px solid var(--sx-border)',
                  background: 'var(--sx-panel-solid)',
                }}
              >
                <div>
                  <span style={{ fontFamily: 'monospace', fontSize: '11px', fontWeight: 700, color: 'var(--sx-accent)' }}>
                    #{String(index + 1).padStart(2, '0')} • {item.reference_id}
                  </span>
                  <div style={{ fontWeight: 700, fontSize: '14.5px' }}>{item.title_description}</div>
                  <div className="sx2-muted">
                    {item.full_name} • {item.submission_type} • <strong>{item.status}</strong>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="button" className="sx2-btn-ghost" disabled={index === 0} onClick={() => moveTocOrder(item.reference_id, -1)}>
                    ↑
                  </button>
                  <button
                    type="button"
                    className="sx2-btn-ghost"
                    disabled={index === tocEntries.length - 1}
                    onClick={() => moveTocOrder(item.reference_id, 1)}
                  >
                    ↓
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'analytics') {
    const total = submissions.length;
    return (
      <div style={{ flex: 1, overflowY: 'auto', padding: '26px 30px' }} className="sx2-fade">
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: '30px', margin: '0 0 18px' }}>
          Issue Insights
        </h1>
        <div className="sx2-panel" style={{ maxWidth: '760px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <span className="sx2-kicker">SUBMISSION PIPELINE DISTRIBUTION</span>
          {STATUS_OPTIONS.map((st) => {
            const count = submissions.filter((s) => (s.status || 'Received') === st).length;
            const pct = total ? Math.round((count / total) * 100) : 0;
            return (
              <div key={st}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                  <span>{st}</span>
                  <strong>{count} ({pct}%)</strong>
                </div>
                <div style={{ height: '8px', borderRadius: '999px', background: 'var(--sx-bg)', overflow: 'hidden' }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: 'var(--sx-accent)', borderRadius: '999px' }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (activeTab === 'controls' && !canManageControls) {
    return null;
  }

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '26px 30px' }} className="sx2-fade">
      <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: '30px', margin: '0 0 18px' }}>
        Portal Controls
      </h1>
      <div className="sx2-panel" style={{ maxWidth: '640px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <span className="sx2-kicker">SUBMISSION DESK &amp; DOWNLOADS</span>
        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={submissionsClosed}
            onChange={(e) => onChangeSubmissionsClosed(e.target.checked)}
          />
          <span>Close Public Submission Portal (contributors can still track IDs)</span>
        </label>
        <StudioMediaUpload
          kind="pdf"
          label="Guidelines PDF"
          badge="Max 50 MB"
          value={guidelinesUrl}
          onChange={onChangeGuidelinesUrl}
          bucket="edition-pdfs"
          folder="portal-docs"
          filePrefix="guidelines"
          placeholder="/Guidelines.pdf or upload PDF"
          hint="Click Save Portal Controls to publish the updated download link."
          canUpload={canManageControls}
          onNotify={onNotify}
        />
        <StudioMediaUpload
          kind="pdf"
          label="Submission Template PDF"
          badge="Max 50 MB"
          value={templateUrl}
          onChange={onChangeTemplateUrl}
          bucket="edition-pdfs"
          folder="portal-docs"
          filePrefix="submission-template"
          placeholder="/template%20for%20submission.pdf or upload PDF"
          hint="Click Save Portal Controls to publish the updated download link."
          canUpload={canManageControls}
          onNotify={onNotify}
        />
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            type="button"
            className="sx2-btn-maroon"
            disabled={savingCtl}
            onClick={async () => {
              setSavingCtl(true);
              const res = await onSavePortalControls();
              setSavingCtl(false);
              setCtlMsg(res.ok ? { type: 'ok', text: '✓ Saved portal settings' } : { type: 'err', text: res.error || 'Error' });
              setTimeout(() => setCtlMsg(null), 2800);
            }}
          >
            {savingCtl ? 'Saving...' : 'Save Portal Controls'}
          </button>
          {ctlMsg && (
            <span style={{ fontSize: '12.5px', fontWeight: 700, color: ctlMsg.type === 'ok' ? '#15803D' : '#B91C1C' }}>
              {ctlMsg.text}
            </span>
          )}
        </div>
      </div>

      {canManageControls && (
        <div
          className="sx2-panel"
          style={{
            maxWidth: '980px',
            marginTop: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            borderColor: maintenanceMode ? 'rgba(139, 30, 36, 0.45)' : undefined,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
            <div style={{ minWidth: '220px', flex: '1 1 420px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span className="sx2-kicker">SITE AVAILABILITY</span>
                <span
                  style={{
                    fontSize: '9.5px',
                    fontWeight: 800,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    padding: '3px 9px',
                    borderRadius: '999px',
                    color: maintenanceMode ? '#991B1B' : '#15803D',
                    border: `1px solid ${maintenanceMode ? 'rgba(153,27,27,0.4)' : 'rgba(21,128,61,0.35)'}`,
                    background: maintenanceMode ? 'rgba(153,27,27,0.09)' : 'rgba(21,128,61,0.08)',
                  }}
                >
                  {maintenanceMode ? 'MAINTENANCE ON' : 'LIVE'}
                </span>
              </div>
              <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '22px', margin: '5px 0 4px' }}>
                Maintenance Mode
              </h2>
              <p className="sx2-muted" style={{ margin: 0, fontSize: '12.5px', lineHeight: 1.55 }}>
                Temporarily show a branded maintenance notice on public pages (<code>/</code>, <code>/submit</code>, <code>/track</code>). Editorial Studio (<code>/review</code>) and Certificate Verification (<code>/verify/:refId</code>) always remain accessible.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={maintenanceMode}
              aria-label="Toggle Maintenance Mode"
              disabled={maintenanceSaving}
              onClick={async () => {
                if (!maintenanceMode) {
                  setConfirmingMaintOn(true);
                  return;
                }
                setConfirmingMaintOn(false);
                const result = await onToggleMaintenanceMode(false);
                setMaintMsg(
                  result.ok
                    ? { type: 'ok', text: '✓ Site is now LIVE.' }
                    : { type: 'err', text: result.error || 'Unable to update maintenance mode.' }
                );
                setTimeout(() => setMaintMsg(null), 4000);
              }}
              style={{
                width: '54px',
                height: '30px',
                flexShrink: 0,
                borderRadius: '999px',
                border: `1px solid ${maintenanceMode ? 'rgba(153,27,27,0.5)' : 'var(--sx-border)'}`,
                background: maintenanceMode ? '#8B1E24' : 'var(--sx-muted)',
                position: 'relative',
                cursor: maintenanceSaving ? 'wait' : 'pointer',
                padding: 0,
                transition: 'background 180ms ease, border-color 180ms ease',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  width: '22px',
                  height: '22px',
                  top: '3px',
                  left: maintenanceMode ? '27px' : '3px',
                  borderRadius: '50%',
                  background: '#fff',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                  transition: 'left 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              />
            </button>
          </div>

          {!maintenanceColumnsReady && (
            <div
              style={{
                padding: '10px 13px',
                borderRadius: '10px',
                border: '1px solid rgba(182, 134, 33, 0.45)',
                background: 'rgba(212, 175, 55, 0.1)',
                fontSize: '12px',
                lineHeight: 1.5,
                color: 'var(--sx-text)',
              }}
            >
              <strong>Setup note:</strong> Maintenance columns were not detected in <code>portal_settings</code> yet. Run the Phase C SQL migration in Supabase SQL Editor to enable saving and toggling.
            </div>
          )}

          {confirmingMaintOn && !maintenanceMode && (
            <div
              role="alertdialog"
              aria-label="Confirm enabling Maintenance Mode"
              style={{
                padding: '14px 16px',
                borderRadius: '12px',
                border: '1px solid rgba(153, 27, 27, 0.4)',
                background: 'rgba(139, 30, 36, 0.08)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ fontSize: '13px', lineHeight: 1.55 }}>
                <strong style={{ color: '#991B1B' }}>Enable Maintenance Mode?</strong>{' '}
                Public visitors on <code>/</code>, <code>/submit</code>, and <code>/track</code> will immediately see the maintenance screen. You will NOT be locked out — <code>/review</code> and <code>/verify/:refId</code> always stay online.
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="sx2-btn-maroon"
                  disabled={maintenanceSaving}
                  onClick={async () => {
                    const result = await onToggleMaintenanceMode(true);
                    setConfirmingMaintOn(false);
                    setMaintMsg(
                      result.ok
                        ? { type: 'ok', text: '✓ Maintenance Mode enabled. Studio & /verify stay online.' }
                        : { type: 'err', text: result.error || 'Unable to enable maintenance mode.' }
                    );
                    setTimeout(() => setMaintMsg(null), 4200);
                  }}
                >
                  {maintenanceSaving ? 'Enabling...' : 'Confirm & Enable'}
                </button>
                <button
                  type="button"
                  className="sx2-btn-ghost"
                  disabled={maintenanceSaving}
                  onClick={() => setConfirmingMaintOn(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11px', fontWeight: 800 }}>
              MAINTENANCE TITLE
              <input
                type="text"
                className="sx2-input"
                value={maintTitleDraft}
                onChange={(event) => setMaintTitleDraft(event.target.value)}
                placeholder="We’ll Be Right Back"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11px', fontWeight: 800 }}>
              OPTIONAL ETA
              <input
                type="text"
                className="sx2-input"
                value={maintEtaDraft}
                onChange={(event) => setMaintEtaDraft(event.target.value)}
                placeholder="e.g. Back online by 8:00 PM IST"
              />
            </label>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11px', fontWeight: 800 }}>
            MAINTENANCE MESSAGE
            <textarea
              className="sx2-input"
              rows={3}
              style={{ resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 }}
              value={maintMessageDraft}
              onChange={(event) => setMaintMessageDraft(event.target.value)}
              placeholder="We are currently performing scheduled updates to bring you a better संRACHNA experience. Please check back shortly."
            />
          </label>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="sx2-btn-maroon"
              disabled={savingMaintCopy || maintenanceSaving}
              onClick={async () => {
                setSavingMaintCopy(true);
                const result = await onSaveMaintenanceCopy({
                  maintenance_title: maintTitleDraft,
                  maintenance_message: maintMessageDraft,
                  maintenance_eta: maintEtaDraft,
                });
                setSavingMaintCopy(false);
                setMaintMsg(
                  result.ok
                    ? { type: 'ok', text: '✓ Maintenance notice saved.' }
                    : { type: 'err', text: result.error || 'Unable to save maintenance notice.' }
                );
                setTimeout(() => setMaintMsg(null), 3600);
              }}
            >
              {savingMaintCopy ? 'Saving...' : 'Save Maintenance Notice'}
            </button>
            {maintMsg && (
              <span style={{ fontSize: '12.5px', fontWeight: 700, color: maintMsg.type === 'ok' ? '#15803D' : '#B91C1C' }}>
                {maintMsg.text}
              </span>
            )}
          </div>
        </div>
      )}

      {canManageControls && (
        <div
          className="sx2-panel"
          style={{
            maxWidth: '980px',
            marginTop: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
            <div>
              <span className="sx2-kicker">AUTOMATION</span>
              <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '22px', margin: '5px 0 0' }}>
                Auto-Deadline Scheduler
              </h2>
            </div>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 800,
                letterSpacing: '0.04em',
                borderRadius: '999px',
                padding: '5px 9px',
                color: scheduleStatus.tone === 'danger' ? '#B91C1C' : scheduleStatus.tone === 'active' ? '#15803D' : 'var(--sx-muted)',
                border: `1px solid ${scheduleStatus.tone === 'danger' ? 'rgba(185,28,28,0.35)' : scheduleStatus.tone === 'active' ? 'rgba(21,128,61,0.35)' : 'var(--sx-border)'}`,
                background: 'var(--sx-panel-solid)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {scheduleStatus.label}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', alignItems: 'end' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11px', fontWeight: 800 }}>
              SUBMISSION DEADLINE
              <input
                type="datetime-local"
                className="sx2-input"
                value={scheduleDeadlineLocal}
                onChange={(event) => setScheduleDeadlineLocal(event.target.value)}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11px', fontWeight: 800 }}>
              CLOSED BANNER MESSAGE
              <input
                type="text"
                className="sx2-input"
                value={scheduleClosedNote}
                onChange={(event) => setScheduleClosedNote(event.target.value)}
                placeholder="Submissions are currently closed."
              />
            </label>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="sx2-btn-maroon"
              disabled={savingSchedule}
              onClick={async () => {
                setSavingSchedule(true);
                const deadline = scheduleDeadlineLocal
                  ? new Date(scheduleDeadlineLocal).toISOString()
                  : null;
                const result = await onSaveSubmissionSchedule(deadline, scheduleClosedNote);
                setSavingSchedule(false);
                setCtlMsg(result.ok
                  ? { type: 'ok', text: deadline ? '✓ Deadline schedule saved' : '✓ Deadline cleared' }
                  : { type: 'err', text: result.error || 'Unable to save schedule' });
                setTimeout(() => setCtlMsg(null), 2800);
              }}
            >
              {savingSchedule ? 'Saving...' : 'Save Schedule'}
            </button>
            <button
              type="button"
              className="sx2-btn-ghost"
              disabled={savingSchedule}
              onClick={async () => {
                setSavingSchedule(true);
                const result = await onSaveSubmissionSchedule(null, scheduleClosedNote);
                setSavingSchedule(false);
                if (result.ok) setScheduleDeadlineLocal('');
              }}
            >
              Clear Deadline
            </button>
            {ctlMsg && (
              <span style={{ fontSize: '12.5px', fontWeight: 700, color: ctlMsg.type === 'ok' ? '#15803D' : '#B91C1C' }}>
                {ctlMsg.text}
              </span>
            )}
          </div>
        </div>
      )}

      {canManageControls && (
        <div
          className="sx2-panel"
          style={{
            maxWidth: '980px',
            marginTop: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ minWidth: '220px', flex: '1 1 420px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span className="sx2-kicker">PUBLIC CERTIFICATES</span>
              <span
                style={{
                  fontSize: '9.5px',
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  padding: '3px 8px',
                  borderRadius: '999px',
                  color: publicCertificatesEnabled ? '#15803D' : 'var(--sx-muted)',
                  border: `1px solid ${publicCertificatesEnabled ? 'rgba(21,128,61,0.35)' : 'var(--sx-border)'}`,
                  background: 'var(--sx-panel-solid)',
                }}
              >
                {publicCertificatesEnabled ? 'Live' : 'Locked'}
              </span>
            </div>
            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '22px', margin: '5px 0 4px' }}>
              Public E-Certificate Downloads
            </h2>
            <p className="sx2-muted" style={{ margin: 0, fontSize: '12.5px', lineHeight: 1.55 }}>
              Allows accepted/published contributors to download their official E-Certificate from the public tracker.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={publicCertificatesEnabled}
            aria-label="Public E-Certificate Downloads"
            disabled={publicCertificatesSaving}
            onClick={() => void onTogglePublicCertificates(!publicCertificatesEnabled)}
            style={{
              width: '54px',
              height: '30px',
              flexShrink: 0,
              borderRadius: '999px',
              border: `1px solid ${publicCertificatesEnabled ? 'rgba(21,128,61,0.45)' : 'var(--sx-border)'}`,
              background: publicCertificatesEnabled ? '#15803D' : 'var(--sx-muted)',
              position: 'relative',
              cursor: publicCertificatesSaving ? 'wait' : 'pointer',
              padding: 0,
              transition: 'background 180ms ease, border-color 180ms ease',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                width: '22px',
                height: '22px',
                top: '3px',
                left: publicCertificatesEnabled ? '27px' : '3px',
                borderRadius: '50%',
                background: '#fff',
                boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                transition: 'left 220ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          </button>
        </div>
      )}

      {canAccessSecretPage && (
        <div
          className="sx2-panel"
          style={{
            maxWidth: '980px',
            marginTop: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ minWidth: '220px', flex: '1 1 420px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span className="sx2-kicker">PUBLIC EXPERIENCE</span>
              <span
                style={{
                  fontSize: '9.5px',
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  padding: '3px 8px',
                  borderRadius: '999px',
                  color: secretPageEnabled ? '#15803D' : 'var(--sx-muted)',
                  border: `1px solid ${secretPageEnabled ? 'rgba(21,128,61,0.35)' : 'var(--sx-border)'}`,
                  background: secretPageEnabled ? 'rgba(21,128,61,0.08)' : 'var(--sx-panel-solid)',
                }}
              >
                {secretPageEnabled ? 'Active' : 'Hidden'}
              </span>
            </div>
            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '22px', margin: '5px 0 4px' }}>
              Explore Sanrachna Secret Page
            </h2>
            <p className="sx2-muted" style={{ margin: 0, fontSize: '12.5px', lineHeight: 1.55 }}>
              Turning this off hides and blocks the secret portal trigger on the public site.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={secretPageEnabled}
            aria-label="Explore Sanrachna Secret Page"
            disabled={secretPageSaving}
            onClick={() => void onToggleSecretPage(!secretPageEnabled)}
            style={{
              width: '54px',
              height: '30px',
              flexShrink: 0,
              borderRadius: '999px',
              border: `1px solid ${secretPageEnabled ? 'rgba(21,128,61,0.45)' : 'var(--sx-border)'}`,
              background: secretPageEnabled ? '#15803D' : 'var(--sx-muted)',
              position: 'relative',
              cursor: secretPageSaving ? 'wait' : 'pointer',
              padding: 0,
              transition: 'background 180ms ease, border-color 180ms ease',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                width: '22px',
                height: '22px',
                top: '3px',
                left: secretPageEnabled ? '27px' : '3px',
                borderRadius: '50%',
                background: '#fff',
                boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                transition: 'left 220ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          </button>
        </div>
      )}

      {canManageRoles && (
        <div
          className="sx2-panel"
          style={{
            maxWidth: '980px',
            marginTop: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          <div>
            <span className="sx2-kicker">WEB MASTER ACCESS</span>
            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '22px', margin: '5px 0 0' }}>
              Team &amp; Auth Manager
            </h2>
            {import.meta.env.DEV && (
              <p className="sx2-muted" style={{ margin: '5px 0 0', fontSize: '11.5px' }}>
                Team account administration runs on the live Vercel deployment; local Vite preview may not expose /api/team-admin.
              </p>
            )}
          </div>

          <form
            onSubmit={handleAssignRole}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '10px',
              alignItems: 'end',
            }}
          >
            <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11px', fontWeight: 800 }}>
              FULL NAME
              <input
                required
                className="sx2-input"
                value={roleName}
                onChange={(event) => setRoleName(event.target.value)}
                placeholder="Member name"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11px', fontWeight: 800 }}>
              EMAIL
              <input
                required
                type="email"
                className="sx2-input"
                value={roleEmail}
                onChange={(event) => setRoleEmail(event.target.value)}
                placeholder="member@college.edu"
                autoComplete="off"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11px', fontWeight: 800 }}>
              ROLE
              <select
                className="sx2-select"
                value={roleValue}
                onChange={(event) => setRoleValue(event.target.value as EditorialRole)}
              >
                {ASSIGNABLE_ROLES.map((opt) => (
                  <option key={opt.key} value={opt.key}>{opt.label}</option>
                ))}
              </select>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11px', fontWeight: 800 }}>
              PASSWORD
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  required
                  type={showAuthPassword ? 'text' : 'password'}
                  className="sx2-input"
                  value={authPassword}
                  onChange={(event) => setAuthPassword(event.target.value)}
                  placeholder="Minimum 8 characters"
                  autoComplete="new-password"
                  style={{ minWidth: 0, flex: 1, paddingRight: '10px' }}
                />
                <button
                  type="button"
                  className="sx2-btn-ghost"
                  onClick={() => setShowAuthPassword((visible) => !visible)}
                  aria-label={showAuthPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showAuthPassword}
                >
                  {showAuthPassword ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  className="sx2-btn-ghost"
                  onClick={() => setAuthPassword(generatePassword())}
                >
                  Generate
                </button>
              </div>
            </label>
            <button type="submit" className="sx2-btn-maroon" disabled={assigningRole}>
              {assigningRole ? 'Creating...' : 'Create Account'}
            </button>
            <p
              className="sx2-muted"
              style={{ gridColumn: '1 / -1', margin: '-2px 0 0', fontSize: '11.5px', lineHeight: 1.5 }}
            >
              Accounts and role assignments are managed securely through this Studio.
            </p>
          </form>

          {roleMsg && (
            <div
              style={{
                fontSize: '12.5px',
                fontWeight: 700,
                color: roleMsg.type === 'ok' ? '#15803D' : '#B91C1C',
              }}
            >
              {roleMsg.text}
            </div>
          )}

          {inviteBanner && (
            <div
              className="sx2-panel"
              style={{
                borderColor: '#15803D',
                background: 'rgba(21,128,61,0.07)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                <strong>Account created</strong>
                <div>{inviteBanner.name} • {inviteBanner.email} • {roleLabel(inviteBanner.role)}</div>
              </div>
              <button
                type="button"
                className="sx2-btn-ghost"
                onClick={() =>
                  void copyText(
                    `Sanrachna Editorial Studio invite\nName: ${inviteBanner.name}\nEmail: ${inviteBanner.email}\nPassword: ${inviteBanner.password}\nRole: ${roleLabel(inviteBanner.role)}\nStudio: ${window.location.origin}/review`
                  )
                }
              >
                Copy WhatsApp Invite
              </button>
            </div>
          )}

          {resetBanner && (
            <div
              className="sx2-panel"
              style={{
                borderColor: '#D4AF37',
                background: 'rgba(212,175,55,0.08)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ fontSize: '12.5px', lineHeight: 1.55 }}>
                <strong>Password reset</strong>
                <div>{resetBanner.email}</div>
              </div>
              <button
                type="button"
                className="sx2-btn-ghost"
                onClick={() =>
                  void copyText(
                    `Your Sanrachna Editorial Studio password has been reset.\nEmail: ${resetBanner.email}\nNew Password: ${resetBanner.password}\nStudio: ${window.location.origin}/review`
                  )
                }
              >
                Copy WhatsApp Reset
              </button>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span className="sx2-kicker">TEAM MEMBERS ({roleMembers.length})</span>
            {rolesLoading ? (
              <div className="sx2-muted" style={{ padding: '12px 0' }}>Loading team roles...</div>
            ) : roleMembers.length === 0 ? (
              <div className="sx2-muted" style={{ padding: '12px 0' }}>No assigned team members.</div>
            ) : (
              roleMembers.map((member) => {
                const isSelf =
                  member.email.trim().toLowerCase() === currentUserEmail?.trim().toLowerCase();
                const isBusy =
                  roleBusyEmail === member.email.trim().toLowerCase();
                return (
                  <div
                    key={member.email}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(180px, 1.4fr) minmax(150px, 0.8fr) auto auto',
                      gap: '10px',
                      alignItems: 'center',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      border: '1px solid var(--sx-border)',
                      background: 'var(--sx-panel-solid)',
                    }}
                    className="st-team-role-row"
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontWeight: 700 }}>
                        <span>{member.full_name || 'Unnamed member'}</span>
                        {isSelf && (
                          <span
                            style={{
                              fontSize: '9.5px',
                              color: 'var(--sx-accent)',
                              border: '1px solid var(--sx-border)',
                              borderRadius: '999px',
                              padding: '1px 6px',
                            }}
                          >
                            (You)
                          </span>
                        )}
                      </div>
                      <div
                        className="sx2-muted"
                        style={{ marginTop: '2px', fontSize: '11.5px', overflowWrap: 'anywhere' }}
                      >
                        {member.email}
                      </div>
                      <div
                        className="sx2-muted"
                        style={{ marginTop: '2px', fontSize: '10.5px' }}
                      >
                        {member.has_auth_account
                          ? member.last_sign_in_at
                            ? `Last login ${new Date(member.last_sign_in_at).toLocaleString()}`
                            : 'Never signed in'
                          : 'No auth account'}
                      </div>
                    </div>
                    <select
                      className="sx2-select"
                      value={member.role}
                      disabled={isSelf || isBusy}
                      onChange={(event) =>
                        void handleRoleChange(member.email, event.target.value as EditorialRole)
                      }
                      aria-label={`Role for ${member.full_name || member.email}`}
                    >
                      {ASSIGNABLE_ROLES.map((opt) => (
                        <option key={opt.key} value={opt.key}>{opt.label}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="sx2-btn-ghost"
                      disabled={isSelf || isBusy || !member.has_auth_account}
                      onClick={() => void handleResetPassword(member)}
                    >
                      {isBusy ? 'Working...' : 'Reset Password'}
                    </button>
                    <button
                      type="button"
                      className="sx2-btn-danger"
                      disabled={isSelf || isBusy}
                      onClick={() => void handleRemoveRole(member.email)}
                    >
                      {isBusy ? 'Working...' : 'Delete'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}