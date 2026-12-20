import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Command,
  History,
  Inbox,
  ListOrdered,
  LogOut,
  Megaphone,
  Palette,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { isSafeExternalResourceUrl } from '../lib/utils';
import {
  DEFAULT_MAINTENANCE_SETTINGS,
  isMissingColumnError,
  isMissingTableError,
  isPermissionDeniedError,
  parseMaintenanceSettings,
} from '../lib/maintenance';
import {
  FALLBACK_BOARD_SEED,
  type EditorialBoardMemberRow,
} from '../lib/editorialBoardData';
import {
  EDITION_PDF_BUCKET,
  FALLBACK_EDITION_ONE,
  formatFileSizeMb,
  type MagazineEditionRow,
} from '../lib/magazineEditions';
import type {
  AnnouncementItem,
  LiveToast,
  PrintMode,
  StudioTab,
  StudioTheme,
  EditorialScores,
  PrePressChecklist,
  SubmissionMetaLocal,
  SubmissionRow,
  SubmissionScoreRow,
  SubmissionCommentRow,
  WaitlistEntry,
} from '../studio/types';
import { DEFAULT_META, getRolePermissions } from '../studio/helpers';
import { normalizeRoleKey } from '../studio/permissions';
import PrintViews from '../studio/PrintViews';
import CommandPalette from '../studio/CommandPalette';
import ManuscriptWorkspace from '../studio/ManuscriptWorkspace';
import IssuePlannerAndBroadcast from '../studio/IssuePlannerAndBroadcast';
import { ProReviewWorkbench } from '../studio/workbench/ProReviewWorkbench';
import { CreativeStudioWorkspace } from '../studio/creative/CreativeStudioWorkspace';
import { PrintPackModal } from '../studio/workflow/PrintPackModal';
import { SamSuggestions } from './SamSuggestions';
import WaitlistViewer, { getWaitlistEntryKey } from '../studio/WaitlistViewer';
import EditorialBoardManager from '../studio/EditorialBoardManager';
import EditionsManager from '../studio/EditionsManager';
import AnalyticsDashboard from '../studio/AnalyticsDashboard';
import BlindAndBackupControls from '../studio/BlindAndBackupControls';
import AuditLogViewer from '../studio/AuditLogViewer';
import RecycleBinViewer from '../studio/RecycleBinViewer';
import StudioMediaUpload from '../studio/components/StudioMediaUpload';
import { logAuditEvent } from '../utils/auditLog';
import '../studio/studioThemes.css';

interface ReviewDashboardProps {
  onExit?: () => void;
}

// ===========================================================================
// 1. MORPHING 2D SUN ↔ MOON ANIMATED THEME ICON
// ===========================================================================
function StudioThemeIcon({ isDark, maskId }: { isDark: boolean; maskId: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{
        width: '18px',
        height: '18px',
        color: isDark ? '#EBD28C' : '#8B1E24',
        transition: 'transform 0.7s cubic-bezier(0.16, 1, 0.3, 1), color 0.4s ease',
        transform: isDark ? 'rotate(-28deg) scale(1.05)' : 'rotate(90deg) scale(1)',
        overflow: 'visible',
      }}
    >
      <defs>
        <mask id={maskId}>
          <rect x="0" y="0" width="24" height="24" fill="white" />
          <circle
            cx={isDark ? '16' : '29'}
            cy={isDark ? '8' : '0'}
            r="8"
            fill="black"
            style={{ transition: 'all 0.7s cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
        </mask>
      </defs>

      <circle
        cx="12"
        cy="12"
        r={isDark ? '9.5' : '5'}
        fill="currentColor"
        mask={`url(#${maskId})`}
        style={{ transition: 'all 0.7s cubic-bezier(0.16, 1, 0.3, 1)' }}
      />

      <g
        stroke="currentColor"
        style={{
          transition: 'all 0.7s cubic-bezier(0.16, 1, 0.3, 1)',
          opacity: isDark ? 0 : 1,
          transform: isDark ? 'scale(0.2) rotate(-60deg)' : 'scale(1) rotate(0deg)',
          transformOrigin: '12px 12px',
        }}
      >
        <line x1="12" y1="1.2" x2="12" y2="3.2" />
        <line x1="12" y1="20.8" x2="12" y2="22.8" />
        <line x1="4.3" y1="4.3" x2="5.7" y2="5.7" />
        <line x1="18.3" y1="18.3" x2="19.7" y2="19.7" />
        <line x1="1.2" y1="12" x2="3.2" y2="12" />
        <line x1="20.8" y1="12" x2="22.8" y2="12" />
        <line x1="4.3" y1="19.7" x2="5.7" y2="18.3" />
        <line x1="18.3" y1="5.7" x2="19.7" y2="4.3" />
      </g>
    </svg>
  );
}

// ===========================================================================
// 3. ROLLING ODOMETER DIGITS FOR LIVE STATS
// ===========================================================================
// ===========================================================================
// 4. SINGLE-ROW SLIDING PILL TABS (ZERO AUTO-SCROLL BUG)
// ===========================================================================
interface StudioPillItem {
  id: StudioTab;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

function StudioSlidingPillTabs({
  items,
  activeId,
  onSelect,
  isDarkMode,
  compact = false,
}: {
  items: StudioPillItem[];
  activeId: StudioTab;
  onSelect: (id: StudioTab) => void;
  isDarkMode: boolean;
  compact?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState({ left: 0, width: 0, ready: false });

  useEffect(() => {
    const sync = () => {
      const btn = btnRefs.current[activeId];
      const wrap = wrapRef.current;
      if (!btn || !wrap) return;
      setPill({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true });
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [activeId, items.length]);

  return (
    <div className="st-tabs-scroll-outer">
      <div
        ref={wrapRef}
        style={{
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'center',
          flexWrap: 'nowrap',
          gap: '4px',
          padding: compact ? '4px' : '5px',
          borderRadius: '999px',
          background: isDarkMode ? 'rgba(13, 20, 42, 0.78)' : 'rgba(255, 255, 255, 0.86)',
          border: `1px solid ${isDarkMode ? 'rgba(212, 175, 55, 0.28)' : 'rgba(139, 30, 36, 0.18)'}`,
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: compact ? '4px' : '5px',
            bottom: compact ? '4px' : '5px',
            left: 0,
            width: `${pill.width}px`,
            transform: `translate3d(${pill.left}px, 0, 0)`,
            opacity: pill.ready ? 1 : 0,
            borderRadius: '999px',
            background: 'linear-gradient(135deg, #8B1E24 0%, #5A1220 55%, #1E3A5F 100%)',
            border: '1px solid rgba(212, 175, 55, 0.68)',
            boxShadow: '0 6px 18px rgba(139, 30, 36, 0.34)',
            transition:
              'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), width 0.42s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease',
            pointerEvents: 'none',
            zIndex: 0,
          }}
        />

        {items.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              ref={(el) => {
                btnRefs.current[item.id] = el;
              }}
              type="button"
              onClick={() => onSelect(item.id)}
              style={{
                position: 'relative',
                zIndex: 1,
                border: 'none',
                background: 'transparent',
                padding: compact ? '7px 13px' : '8px 15px',
                borderRadius: '999px',
                fontSize: compact ? '12px' : '12.5px',
                fontWeight: 700,
                letterSpacing: '0.25px',
                color: isActive ? '#FAF9F5' : isDarkMode ? '#CBD5E1' : '#334155',
                cursor: 'pointer',
                fontFamily: 'inherit',
                transition: 'color 0.28s ease',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Icon size={14} />
              <span>{item.label}</span>
              {typeof item.badge === 'number' && (
                <span
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 800,
                    fontVariantNumeric: 'tabular-nums',
                    padding: '1px 7px',
                    borderRadius: '999px',
                    background: isActive
                      ? 'rgba(212, 175, 55, 0.26)'
                      : isDarkMode
                      ? 'rgba(255,255,255,0.08)'
                      : 'rgba(139, 30, 36, 0.1)',
                    color: isActive ? '#F5E6B8' : isDarkMode ? '#EBD28C' : '#8B1E24',
                  }}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ===========================================================================
// 5. MAIN PREMIUM EDITORIAL STUDIO DASHBOARD
// ===========================================================================
const PORTAL_CLOSED_KEY = 'sanrachna_submissions_closed_v1';
const STUDIO_THEME_KEY = 'sanrachna_studio_theme_v2';

const normalizeEditorialScores = (value: unknown): EditorialScores => ({
  originality:
    typeof value === 'object' && value !== null &&
    typeof (value as Partial<EditorialScores>).originality === 'number'
      ? (value as EditorialScores).originality
      : DEFAULT_META.scores.originality,
  themeZero:
    typeof value === 'object' && value !== null &&
    typeof (value as Partial<EditorialScores>).themeZero === 'number'
      ? (value as EditorialScores).themeZero
      : DEFAULT_META.scores.themeZero,
  craft:
    typeof value === 'object' && value !== null &&
    typeof (value as Partial<EditorialScores>).craft === 'number'
      ? (value as EditorialScores).craft
      : DEFAULT_META.scores.craft,
});

const normalizePrepressChecklist = (value: unknown): PrePressChecklist => ({
  plagiarismChecked:
    typeof value === 'object' && value !== null &&
    typeof (value as Partial<PrePressChecklist>).plagiarismChecked === 'boolean'
      ? (value as PrePressChecklist).plagiarismChecked
      : DEFAULT_META.checklist.plagiarismChecked,
  grammarProofed:
    typeof value === 'object' && value !== null &&
    typeof (value as Partial<PrePressChecklist>).grammarProofed === 'boolean'
      ? (value as PrePressChecklist).grammarProofed
      : DEFAULT_META.checklist.grammarProofed,
  highResMediaOk:
    typeof value === 'object' && value !== null &&
    typeof (value as Partial<PrePressChecklist>).highResMediaOk === 'boolean'
      ? (value as PrePressChecklist).highResMediaOk
      : DEFAULT_META.checklist.highResMediaOk,
  layoutReady:
    typeof value === 'object' && value !== null &&
    typeof (value as Partial<PrePressChecklist>).layoutReady === 'boolean'
      ? (value as PrePressChecklist).layoutReady
      : DEFAULT_META.checklist.layoutReady,
});

export default function ReviewDashboard({ onExit }: ReviewDashboardProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  const [theme, setTheme] = useState<StudioTheme>(() => {
    try {
      return localStorage.getItem(STUDIO_THEME_KEY) === 'espresso' ? 'espresso' : 'parchment';
    } catch {
      return 'parchment';
    }
  });

  const [themePulseKey, setThemePulseKey] = useState(0);
  const [themePulseTarget, setThemePulseTarget] = useState<StudioTheme>(theme);

  const [activeTab, setActiveTab] = useState<StudioTab>('submissions');
  const [printMode, setPrintMode] = useState<PrintMode>('none');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [workbenchRefId, setWorkbenchRefId] = useState<string | null>(null);
  const [printPackOpen, setPrintPackOpen] = useState(false);
  const [submissionScores, setSubmissionScores] = useState<SubmissionScoreRow[]>([]);
  const [submissionComments, setSubmissionComments] = useState<SubmissionCommentRow[]>([]);

  // Scroll & Video-Style Morph State
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isDocked, setIsDocked] = useState(false);
  const [railHovered, setRailHovered] = useState(false);

  // Auth
  const [authChecked, setAuthChecked] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [editorialRole, setEditorialRole] = useState<string>('reviewer');
  const permissions = useMemo(
    () => getRolePermissions(editorialRole),
    [editorialRole]
  );
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Submissions & Local Editorial Metadata
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [loadingSub, setLoadingSub] = useState(false);
  const [subError, setSubError] = useState('');
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [reviewedInSession, setReviewedInSession] = useState(0);
  const [toasts, setToasts] = useState<LiveToast[]>([]);

  const [metaMap, setMetaMap] = useState<Record<string, SubmissionMetaLocal>>({});

  // Announcements
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);

  // Portal Controls
  const [submissionsClosed, setSubmissionsClosed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PORTAL_CLOSED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [guidelinesUrl, setGuidelinesUrl] = useState('/Guidelines.pdf');
  const [templateUrl, setTemplateUrl] = useState('/template%20for%20submission.pdf');
  const [editionPublished, setEditionPublished] = useState(false);
  const [editionPdfUrl, setEditionPdfUrl] = useState('');
  const [editionCoverUrl, setEditionCoverUrl] = useState('');
  const [editionPageCount, setEditionPageCount] = useState('');
  const [editionSettingsSaving, setEditionSettingsSaving] = useState(false);
  const [submissionDeadline, setSubmissionDeadline] = useState<string | null>(null);
  const [submissionClosedNote, setSubmissionClosedNote] = useState(
    'Submissions are currently closed.'
  );
  const [secretPageEnabled, setSecretPageEnabled] = useState(true);
  const [secretPageSaving, setSecretPageSaving] = useState(false);
  const [publicCertificatesEnabled, setPublicCertificatesEnabled] = useState(false);
  const [publicCertificatesSaving, setPublicCertificatesSaving] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceTitle, setMaintenanceTitle] = useState(
    DEFAULT_MAINTENANCE_SETTINGS.maintenance_title
  );
  const [maintenanceMessage, setMaintenanceMessage] = useState(
    DEFAULT_MAINTENANCE_SETTINGS.maintenance_message
  );
  const [maintenanceEta, setMaintenanceEta] = useState('');
  const [maintenanceSaving, setMaintenanceSaving] = useState(false);
  const [maintenanceColumnsReady, setMaintenanceColumnsReady] = useState(true);
  const [blindReviewMode, setBlindReviewMode] = useState(false);
  const [blindReviewSaving, setBlindReviewSaving] = useState(false);
  const [blindReviewColumnsReady, setBlindReviewColumnsReady] = useState(true);
  const [softDeleteColumnsReady, setSoftDeleteColumnsReady] = useState(true);

  // Edition Waitlist
  const [waitlistEntries, setWaitlistEntries] = useState<WaitlistEntry[]>([]);
  const [waitlistLoading, setWaitlistLoading] = useState(false);
  const [waitlistError, setWaitlistError] = useState('');
  const [waitlistDeletingKey, setWaitlistDeletingKey] = useState<string | null>(null);

  // Editorial Board CMS
  const [boardMembers, setBoardMembers] = useState<EditorialBoardMemberRow[]>([]);
  const [boardLoading, setBoardLoading] = useState(false);
  const [boardError, setBoardError] = useState('');

  // Magazine Editions Archive CMS
  const [magazineEditions, setMagazineEditions] = useState<MagazineEditionRow[]>([]);
  const [editionsLoading, setEditionsLoading] = useState(false);
  const [editionsError, setEditionsError] = useState('');

  const isDarkMode = theme === 'espresso';

  const pushToast = useCallback(
    (title: string, subtitle: string, tone: LiveToast['tone'] = 'gold') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, subtitle, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const audit = useCallback(
    (
      action: string,
      targetType: 'submission' | 'settings' | 'board' | 'edition' | 'waitlist' | 'backup' | 'team',
      summary: string,
      targetId?: string | null,
      details?: Record<string, unknown> | null
    ) => {
      void logAuditEvent({
        actorEmail: userEmail,
        actorRole: editorialRole,
        action,
        targetType,
        targetId,
        summary,
        details,
      });
    },
    [userEmail, editorialRole]
  );

  const activeSubmissions = useMemo(
    () => submissions.filter((row) => !row.deleted_at),
    [submissions]
  );
  const trashedSubmissions = useMemo(
    () => submissions.filter((row) => Boolean(row.deleted_at)),
    [submissions]
  );

  const copyShareLink = useCallback(async (path: '/submit' | '/track') => {
    const url = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      pushToast(path === '/submit' ? 'Submission Link Copied' : 'Tracker Link Copied', url);
    } catch {
      pushToast('Unable to Copy Link', url, 'maroon');
    }
  }, [pushToast]);

  const notifySubmissionStatus = useCallback(async (
    refId: string,
    status: string,
    editorialNote: string | null
  ) => {
    const eligibleStatus = new Set(['Accepted', 'Needs Revision', 'Published', 'Rejected']);
    if (!eligibleStatus.has(status.trim())) return;

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        pushToast('Status Email Skipped', 'Studio session authentication is required.', 'maroon');
        return;
      }
      const response = await fetch('/api/notify-submission-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          reference_id: refId,
          status,
          editorial_note: editorialNote,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        pushToast(
          'Status Email Failed',
          `${result.step || 'resend_send'}: ${result.error || 'Unable to send status email.'}`,
          'maroon'
        );
      } else if (result.skipped === 'no_resend_key') {
        pushToast('Email Skipped', 'No mail key configured', 'gold');
      } else if (result.skipped === 'already_notified') {
        pushToast('Status Email Unchanged', 'This status was already notified.', 'gold');
      } else if (result.skipped === 'not_eligible') {
        return;
      } else {
        pushToast('Status Email Sent', `Notification sent for ${refId}.`);
      }
    } catch (error) {
      pushToast(
        'Status Email Failed',
        error instanceof Error ? error.message : 'Unable to send status email.',
        'maroon'
      );
    }
  }, [pushToast]);

  const getMutationErrorMessage = useCallback((error: unknown) => {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const message =
      typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message)
        : '';
    return code === '42501' || /row-level security|permission denied|rls/i.test(message)
      ? 'Your current role does not have permission for this action.'
      : message || 'Unable to complete this action.';
  }, []);

  const updateMeta = useCallback(
    (refId: string, updater: (prev: SubmissionMetaLocal) => SubmissionMetaLocal) => {
      setMetaMap((prev) => {
        const current = { ...DEFAULT_META, ...(prev[refId] || {}) };
        return { ...prev, [refId]: updater(current) };
      });
    },
    []
  );

  const updateEditorialScores = useCallback(async (
    refId: string,
    field: keyof EditorialScores,
    value: number
  ) => {
    if (!permissions.canEditSubmissions) return;
    const currentRow = submissions.find((row) => row.reference_id === refId);
    const previousScores = normalizeEditorialScores(
      metaMap[refId]?.scores ?? currentRow?.editorial_scores
    );
    const nextScores = { ...previousScores, [field]: value };

    setMetaMap((prev) => ({
      ...prev,
      [refId]: {
        ...DEFAULT_META,
        ...(prev[refId] || {}),
        scores: nextScores,
      },
    }));
    setSubmissions((prev) =>
      prev.map((row) =>
        row.reference_id === refId ? { ...row, editorial_scores: nextScores } : row
      )
    );

    const { error } = await supabase
      .from('submissions')
      .update({ editorial_scores: nextScores })
      .eq('reference_id', refId);

    if (error) {
      setMetaMap((prev) => ({
        ...prev,
        [refId]: {
          ...DEFAULT_META,
          ...(prev[refId] || {}),
          scores: previousScores,
        },
      }));
      setSubmissions((prev) =>
        prev.map((row) =>
          row.reference_id === refId
            ? { ...row, editorial_scores: previousScores }
            : row
        )
      );
      pushToast('Score Update Failed', getMutationErrorMessage(error), 'maroon');
    }
  }, [getMutationErrorMessage, metaMap, permissions.canEditSubmissions, pushToast, submissions]);

  const togglePrepressChecklist = useCallback(async (
    refId: string,
    field: keyof PrePressChecklist
  ) => {
    if (!permissions.canEditSubmissions) return;
    const currentRow = submissions.find((row) => row.reference_id === refId);
    const previousChecklist = normalizePrepressChecklist(
      metaMap[refId]?.checklist ?? currentRow?.prepress_checklist
    );
    const nextChecklist = {
      ...previousChecklist,
      [field]: !previousChecklist[field],
    };

    setMetaMap((prev) => ({
      ...prev,
      [refId]: {
        ...DEFAULT_META,
        ...(prev[refId] || {}),
        checklist: nextChecklist,
      },
    }));
    setSubmissions((prev) =>
      prev.map((row) =>
        row.reference_id === refId ? { ...row, prepress_checklist: nextChecklist } : row
      )
    );

    const { error } = await supabase
      .from('submissions')
      .update({ prepress_checklist: nextChecklist })
      .eq('reference_id', refId);

    if (error) {
      setMetaMap((prev) => ({
        ...prev,
        [refId]: {
          ...DEFAULT_META,
          ...(prev[refId] || {}),
          checklist: previousChecklist,
        },
      }));
      setSubmissions((prev) =>
        prev.map((row) =>
          row.reference_id === refId
            ? { ...row, prepress_checklist: previousChecklist }
            : row
        )
      );
      pushToast('Checklist Update Failed', getMutationErrorMessage(error), 'maroon');
    }
  }, [getMutationErrorMessage, metaMap, permissions.canEditSubmissions, pushToast, submissions]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: StudioTheme = prev === 'parchment' ? 'espresso' : 'parchment';
      setThemePulseTarget(next);
      setThemePulseKey((k) => k + 1);
      try {
        localStorage.setItem(STUDIO_THEME_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!rootRef.current) return;
    rootRef.current.style.setProperty('--mx', `${e.clientX}px`);
    rootRef.current.style.setProperty('--my', `${e.clientY}px`);
  };

  // Track the dashboard or its nested manuscript panes for the rail morph.
  useEffect(() => {
    const scroller = rootRef.current;
    if (!scroller) return;
    scroller.scrollTop = 0;

    const onScroll = (event?: Event) => {
      const source = event?.target instanceof HTMLElement ? event.target : scroller;
      const y = source.scrollTop;
      const maxScroll = Math.max(1, source.scrollHeight - source.clientHeight);
      setScrollProgress(Math.min(100, Math.max(0, (y / maxScroll) * 100)));
      setIsDocked(y > 95);
    };

    scroller.addEventListener('scroll', onScroll, { passive: true, capture: true });
    onScroll();
    return () => scroller.removeEventListener('scroll', onScroll, true);
  }, [authChecked, userEmail, printMode]);

  // Cmd/Ctrl + K Command Palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setUserEmail(data.session?.user?.email ?? null);
      setAuthChecked(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setUserEmail(session?.user?.email ?? null);
      setAuthChecked(true);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const fetchSubmissions = useCallback(async () => {
    setLoadingSub(true);
    setSubError('');
    const { data, error } = await supabase
      .from('submissions')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      setSubError(error.message);
    } else {
      const rows = (data as SubmissionRow[]) || [];
      if (rows.length > 0) {
        setSoftDeleteColumnsReady(Object.prototype.hasOwnProperty.call(rows[0], 'deleted_at'));
      }
      setSubmissions(rows);
      setMetaMap((prev) => {
        const next = { ...prev };
        for (const row of rows) {
          const existing = prev[row.reference_id] || DEFAULT_META;
          next[row.reference_id] = {
            ...existing,
            scores: normalizeEditorialScores(row.editorial_scores),
            checklist: normalizePrepressChecklist(row.prepress_checklist),
          };
        }
        return next;
      });
    }
    setLoadingSub(false);
  }, []);

  const fetchAnnouncements = useCallback(async () => {
    const { data } = await supabase
      .from('announcements')
      .select('*')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false });
    if (data) {
      setAnnouncements(
        (data as any[]).map((a) => ({
          ...a,
          display_type:
            a.display_type === 'both' || a.display_type === 'ticker' ? a.display_type : 'notice',
        }))
      );
    }
  }, []);

  const fetchWaitlist = useCallback(async () => {
    setWaitlistLoading(true);
    setWaitlistError('');
    try {
      let { data, error } = await supabase
        .from('edition_waitlist')
        .select('*')
        .order('created_at', { ascending: false });

      if (error && isMissingColumnError(error)) {
        const retry = await supabase.from('edition_waitlist').select('*');
        data = retry.data;
        error = retry.error;
      }

      if (error) {
        setWaitlistEntries([]);
        if (isPermissionDeniedError(error)) {
          setWaitlistError(
            'Your account does not have permission to view the edition waitlist. Check Supabase RLS policies for edition_waitlist.'
          );
        } else if (isMissingTableError(error)) {
          setWaitlistError(
            'The edition_waitlist table was not found in Supabase yet.'
          );
        } else {
          setWaitlistError(error.message || 'Unable to load waitlist subscribers.');
        }
      } else {
        setWaitlistEntries((data as WaitlistEntry[]) || []);
      }
    } catch (err) {
      setWaitlistEntries([]);
      setWaitlistError(
        err instanceof Error ? err.message : 'Unable to load waitlist subscribers.'
      );
    } finally {
      setWaitlistLoading(false);
    }
  }, []);

  const fetchBoardMembers = useCallback(async () => {
    setBoardLoading(true);
    setBoardError('');
    try {
      const { data, error } = await supabase
        .from('editorial_board_members')
        .select('*')
        .order('display_order', { ascending: true })
        .order('created_at', { ascending: true });
      if (error) {
        setBoardMembers([]);
        if (isMissingTableError(error)) {
          setBoardError(
            'The editorial_board_members table was not found yet. Run the Phase C (Part 2) SQL migration in Supabase SQL Editor.'
          );
        } else if (isPermissionDeniedError(error)) {
          setBoardError(
            'Permission denied while loading editorial_board_members. Check RLS policies.'
          );
        } else {
          setBoardError(error.message || 'Unable to load Editorial Board members.');
        }
      } else {
        setBoardMembers((data as EditorialBoardMemberRow[]) || []);
      }
    } catch (err) {
      setBoardMembers([]);
      setBoardError(
        err instanceof Error ? err.message : 'Unable to load Editorial Board members.'
      );
    } finally {
      setBoardLoading(false);
    }
  }, []);

  const fetchMagazineEditions = useCallback(async () => {
    setEditionsLoading(true);
    setEditionsError('');
    try {
      const { data, error } = await supabase
        .from('magazine_editions')
        .select('*')
        .order('display_order', { ascending: true })
        .order('edition_number', { ascending: false });
      if (error) {
        setMagazineEditions([]);
        if (isMissingTableError(error)) {
          setEditionsError(
            'The magazine_editions table was not found yet. Run the Phase C (Part 2) SQL migration in Supabase SQL Editor.'
          );
        } else if (isPermissionDeniedError(error)) {
          setEditionsError(
            'Permission denied while loading magazine_editions. Check RLS policies.'
          );
        } else {
          setEditionsError(error.message || 'Unable to load magazine editions.');
        }
      } else {
        setMagazineEditions((data as MagazineEditionRow[]) || []);
      }
    } catch (err) {
      setMagazineEditions([]);
      setEditionsError(
        err instanceof Error ? err.message : 'Unable to load magazine editions.'
      );
    } finally {
      setEditionsLoading(false);
    }
  }, []);

  const loadInitialStudioData = useCallback(async () => {
    setLoadingSub(true);
    setSubError('');

    const [
      submissionsResult,
      announcementsResult,
      portalSettingsResult,
      roleResult,
      scoresResult,
      commentsResult,
    ] = await Promise.all([
      supabase
        .from('submissions')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('announcements')
        .select('*')
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('portal_settings')
        .select('*')
        .eq('id', 'sanrachna_2026')
        .order('id', { ascending: true })
        .limit(1)
        .maybeSingle(),
      supabase.rpc('get_my_editorial_role'),
      supabase.from('submission_scores').select('*'),
      supabase
        .from('submission_comments')
        .select('*')
        .order('created_at', { ascending: true }),
    ]);

    if (!scoresResult.error && Array.isArray(scoresResult.data)) {
      setSubmissionScores(scoresResult.data as SubmissionScoreRow[]);
    }
    if (!commentsResult.error && Array.isArray(commentsResult.data)) {
      setSubmissionComments(commentsResult.data as SubmissionCommentRow[]);
    }

    const rawRole = Array.isArray(roleResult.data)
      ? roleResult.data[0]?.get_my_editorial_role ??
        roleResult.data[0]?.role ??
        roleResult.data[0]
      : typeof roleResult.data === 'string'
        ? roleResult.data
        : typeof roleResult.data === 'object' && roleResult.data !== null
          ? String(
              (roleResult.data as { get_my_editorial_role?: unknown; role?: unknown })
                .get_my_editorial_role ??
                (roleResult.data as { role?: unknown }).role ??
                ''
            )
          : null;
    const normalizedRole = normalizeRoleKey(rawRole) || 'reviewer';
    setEditorialRole(normalizedRole);

    if (submissionsResult.error) {
      setSubError(submissionsResult.error.message);
    } else {
      const rows = (submissionsResult.data as SubmissionRow[]) || [];
      if (rows.length > 0) {
        setSoftDeleteColumnsReady(Object.prototype.hasOwnProperty.call(rows[0], 'deleted_at'));
      }
      setSubmissions(rows);
      setMetaMap((prev) => {
        const next = { ...prev };
        for (const row of rows) {
          const existing = prev[row.reference_id] || DEFAULT_META;
          next[row.reference_id] = {
            ...existing,
            scores: normalizeEditorialScores(row.editorial_scores),
            checklist: normalizePrepressChecklist(row.prepress_checklist),
          };
        }
        return next;
      });
    }

    const announcementRows = (announcementsResult.data as any[] | null) || [];
    setAnnouncements(
      announcementRows.map((a) => ({
        ...a,
        display_type:
          a.display_type === 'both' || a.display_type === 'ticker' ? a.display_type : 'notice',
      }))
    );

    const portalData = portalSettingsResult.data;
    if (!portalSettingsResult.error && portalData) {
      setSubmissionsClosed(Boolean(portalData.submissions_closed));
      setGuidelinesUrl(
        typeof portalData.guidelines_url === 'string' &&
        isSafeExternalResourceUrl(portalData.guidelines_url)
          ? portalData.guidelines_url.trim()
          : '/Guidelines.pdf'
      );
      setTemplateUrl(
        typeof portalData.template_url === 'string' &&
        isSafeExternalResourceUrl(portalData.template_url)
          ? portalData.template_url.trim()
          : '/template%20for%20submission.pdf'
      );
      setEditionPublished(portalData.edition_published === true);
      setSubmissionDeadline(
        typeof portalData.submission_deadline === 'string'
          ? portalData.submission_deadline
          : null
      );
      setSubmissionClosedNote(
        typeof portalData.submission_closed_note === 'string' &&
        portalData.submission_closed_note.trim()
          ? portalData.submission_closed_note.trim()
          : 'Submissions are currently closed.'
      );
      setSecretPageEnabled(
        typeof portalData.secret_page_enabled === 'boolean'
          ? portalData.secret_page_enabled
          : true
      );
      setPublicCertificatesEnabled(
        typeof portalData.public_certificates_enabled === 'boolean'
          ? portalData.public_certificates_enabled
          : false
      );
      setEditionPdfUrl(
        typeof portalData.edition_pdf_url === 'string' &&
        isSafeExternalResourceUrl(portalData.edition_pdf_url)
          ? portalData.edition_pdf_url.trim()
          : ''
      );
      setEditionCoverUrl(
        typeof portalData.edition_cover_url === 'string' &&
        isSafeExternalResourceUrl(portalData.edition_cover_url)
          ? portalData.edition_cover_url.trim()
          : ''
      );
      setEditionPageCount(
        typeof portalData.edition_page_count === 'number' &&
        Number.isInteger(portalData.edition_page_count)
          ? String(portalData.edition_page_count)
          : ''
      );
      const hasMaintColumns =
        Object.prototype.hasOwnProperty.call(portalData, 'maintenance_mode');
      setMaintenanceColumnsReady(hasMaintColumns);
      const parsedMaint = parseMaintenanceSettings(portalData);
      setMaintenanceMode(parsedMaint.maintenance_mode);
      setMaintenanceTitle(parsedMaint.maintenance_title);
      setMaintenanceMessage(parsedMaint.maintenance_message);
      setMaintenanceEta(parsedMaint.maintenance_eta);
      const hasBlindCol = Object.prototype.hasOwnProperty.call(portalData, 'blind_review_mode');
      setBlindReviewColumnsReady(hasBlindCol);
      setBlindReviewMode(portalData.blind_review_mode === true);
    }

    void fetchWaitlist();
    void fetchBoardMembers();
    void fetchMagazineEditions();
    setLoadingSub(false);
  }, [fetchWaitlist, fetchBoardMembers, fetchMagazineEditions]);

  useEffect(() => {
    if (!userEmail) return;
    void loadInitialStudioData();

    let channel: ReturnType<typeof supabase.channel> | null = null;
    const realtimeTimer = window.setTimeout(() => {
      channel = supabase
        .channel(`sanrachna-studio-live-${userEmail}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'submissions' },
          (payload) => {
            const incoming = payload.new as SubmissionRow;
            setSubmissions((prev) =>
              prev.some((r) => r.reference_id === incoming.reference_id)
                ? prev.map((r) =>
                    r.reference_id === incoming.reference_id ? { ...r, ...incoming } : r
                  )
                : [incoming, ...prev]
            );
            setMetaMap((prev) => ({
              ...prev,
              [incoming.reference_id]: {
                ...(prev[incoming.reference_id] || DEFAULT_META),
                scores: normalizeEditorialScores(incoming.editorial_scores),
                checklist: normalizePrepressChecklist(incoming.prepress_checklist),
              },
            }));
            pushToast(
              `New Entry: ${incoming.full_name}`,
              `${incoming.reference_id} • ${incoming.submission_type}`
            );
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'submissions' },
          (payload) => {
            const incoming = payload.new as SubmissionRow;
            setSubmissions((prev) =>
              prev.map((row) =>
                row.reference_id === incoming.reference_id ? { ...row, ...incoming } : row
              )
            );
            setMetaMap((prev) => {
              const existing = prev[incoming.reference_id] || DEFAULT_META;
              return {
                ...prev,
                [incoming.reference_id]: {
                  ...existing,
                  scores: normalizeEditorialScores(incoming.editorial_scores),
                  checklist: normalizePrepressChecklist(incoming.prepress_checklist),
                },
              };
            });
          }
        )
        .subscribe();
    }, 0);

    return () => {
      window.clearTimeout(realtimeTimer);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [userEmail, loadInitialStudioData, pushToast]);

  const selectedEntry = useMemo(
    () => submissions.find((s) => s.reference_id === selectedRef) || null,
    [submissions, selectedRef]
  );

  const pendingCount = useMemo(
    () => submissions.filter((s) => (s.status || 'Received') === 'Received').length,
    [submissions]
  );

  const scoresBySubKey = useMemo(() => {
    const map: Record<string, SubmissionScoreRow[]> = {};
    for (const s of submissionScores) {
      if (!map[s.submission_id]) map[s.submission_id] = [];
      map[s.submission_id].push(s);
    }
    return map;
  }, [submissionScores]);

  const avgScoreMap = useMemo(() => {
    const map: Record<string, { avg: number; count: number }> = {};
    for (const [key, list] of Object.entries(scoresBySubKey)) {
      if (list.length === 0) continue;
      const sum = list.reduce((acc, row) => acc + Number(row.total_avg || 0), 0);
      map[key] = { avg: sum / list.length, count: list.length };
    }
    return map;
  }, [scoresBySubKey]);

  const commentsBySubKey = useMemo(() => {
    const map: Record<string, SubmissionCommentRow[]> = {};
    for (const c of submissionComments) {
      if (!map[c.submission_id]) map[c.submission_id] = [];
      map[c.submission_id].push(c);
    }
    return map;
  }, [submissionComments]);

  const commentCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const [key, list] of Object.entries(commentsBySubKey)) {
      map[key] = list.length;
    }
    return map;
  }, [commentsBySubKey]);

  const handleScoreSaved = useCallback((row: SubmissionScoreRow) => {
    setSubmissionScores((prev) => {
      const idx = prev.findIndex(
        (s) =>
          s.submission_id === row.submission_id &&
          s.reviewer_email.toLowerCase() === row.reviewer_email.toLowerCase()
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = row;
        return next;
      }
      return [...prev, row];
    });
  }, []);

  const handleCommentAdded = useCallback((row: SubmissionCommentRow) => {
    setSubmissionComments((prev) => [...prev, row]);
  }, []);

  const activeAnnouncementsCount = useMemo(
    () => announcements.filter((a) => a.is_active).length,
    [announcements]
  );
  useEffect(() => {
    if (!permissions.allowedTabs.includes(activeTab)) {
      setActiveTab(permissions.allowedTabs[0]);
    }
  }, [activeTab, permissions.allowedTabs]);
  const safeGuidelinesUrl = isSafeExternalResourceUrl(guidelinesUrl)
    ? guidelinesUrl.trim()
    : '/Guidelines.pdf';
  const safeTemplateUrl = isSafeExternalResourceUrl(templateUrl)
    ? templateUrl.trim()
    : '/template%20for%20submission.pdf';

  const navItems: StudioPillItem[] = useMemo(() => {
    const catalog: Record<StudioTab, StudioPillItem> = {
      submissions: { id: 'submissions', label: 'Manuscripts', icon: Inbox, badge: activeSubmissions.length },
      toc: { id: 'toc', label: 'Issue TOC', icon: ListOrdered },
      announcements: { id: 'announcements', label: 'Marquee & Board', icon: Megaphone, badge: activeAnnouncementsCount },
      waitlist: { id: 'waitlist', label: 'Waitlist', icon: Users, badge: waitlistEntries.length || undefined },
      board: { id: 'board', label: 'Board CMS', icon: UserCheck, badge: boardMembers.length || undefined },
      editions: { id: 'editions', label: 'Editions', icon: BookOpen, badge: magazineEditions.length || undefined },
      analytics: { id: 'analytics', label: 'Insights', icon: BarChart3 },
      creative: { id: 'creative', label: 'Creative Studio', icon: Palette },
      recycle_bin: { id: 'recycle_bin', label: 'Recycle Bin', icon: Trash2, badge: trashedSubmissions.length || undefined },
      audit_log: { id: 'audit_log', label: 'Audit Log', icon: History },
      controls: { id: 'controls', label: 'Controls', icon: SlidersHorizontal },
    };
    return permissions.allowedTabs.map((tabId) => catalog[tabId]);
  }, [
    permissions.allowedTabs,
    activeSubmissions.length,
    activeAnnouncementsCount,
    waitlistEntries.length,
    boardMembers.length,
    magazineEditions.length,
    trashedSubmissions.length,
  ]);

  const handleLogin = async (e: React.FormEvent) => {
    if (loginLoading) return;
    e.preventDefault();
    setLoginLoading(true);
    setLoginError('');
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (error) {
        setLoginError(error.message);
        setLoginLoading(false);
        return;
      }
      if (data.session?.user.email) {
        setUserEmail(data.session.user.email);
        setAuthChecked(true);
        setLoginPassword('');
        setShowPassword(false);
      } else {
        setLoginError('Sign-in succeeded but no active session was returned.');
      }
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Unable to sign in right now.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSaveSubmission = async (
    refId: string,
    payload: { status: string; editorial_note: string | null; internal_note: string | null }
  ) => {
    if (!permissions.canEditSubmissions) {
      return { ok: false, error: 'Your current role does not have permission for this action.' };
    }
    const previousRow = submissions.find((r) => r.reference_id === refId);
    const { error } = await supabase.from('submissions').update(payload).eq('reference_id', refId);
    if (error) return { ok: false, error: getMutationErrorMessage(error) };
    setSubmissions((prev) =>
      prev.map((r) => (r.reference_id === refId ? { ...r, ...payload } : r))
    );
    setReviewedInSession((n) => n + 1);
    void notifySubmissionStatus(refId, payload.status, payload.editorial_note);
    audit(
      'submission.status_updated',
      'submission',
      `Updated ${refId} status from ${previousRow?.status || 'Received'} to ${payload.status}`,
      refId,
      {
        from: previousRow?.status || 'Received',
        to: payload.status,
        note_changed: (previousRow?.editorial_note || null) !== payload.editorial_note,
      }
    );
    return { ok: true };
  };

  // Soft-delete: move submission to Recycle Bin
  const handleDeleteSubmission = async (refId: string) => {
    if (!permissions.canDeleteSubmissions) {
      return { ok: false, error: 'Your current role does not have permission for this action.' };
    }
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from('submissions')
      .update({ deleted_at: nowIso, deleted_by: userEmail || 'admin' })
      .eq('reference_id', refId);
    if (error) {
      if (isMissingColumnError(error)) {
        setSoftDeleteColumnsReady(false);
        return {
          ok: false,
          error: 'Run the Phase D (Part 2) SQL migration in Supabase to add deleted_at/deleted_by before moving entries to the Recycle Bin.',
        };
      }
      return { ok: false, error: getMutationErrorMessage(error) };
    }
    setSoftDeleteColumnsReady(true);
    setSubmissions((prev) =>
      prev.map((r) =>
        r.reference_id === refId
          ? { ...r, deleted_at: nowIso, deleted_by: userEmail || 'admin' }
          : r
      )
    );
    pushToast('Moved to Recycle Bin', `${refId} can be restored anytime.`);
    audit(
      'submission.soft_deleted',
      'submission',
      `Moved submission ${refId} to Recycle Bin`,
      refId
    );
    return { ok: true };
  };

  const handleRestoreSubmission = useCallback(
    async (refId: string) => {
      if (!permissions.canViewAuditAndRecycle) {
        return { ok: false, error: 'Your current role does not have permission for this action.' };
      }
      const { error } = await supabase
        .from('submissions')
        .update({ deleted_at: null, deleted_by: null })
        .eq('reference_id', refId);
      if (error) return { ok: false, error: getMutationErrorMessage(error) };
      setSubmissions((prev) =>
        prev.map((r) =>
          r.reference_id === refId ? { ...r, deleted_at: null, deleted_by: null } : r
        )
      );
      pushToast('Submission Restored', `${refId} is back in active Manuscripts.`, 'emerald');
      audit(
        'submission.restored',
        'submission',
        `Restored submission ${refId} from Recycle Bin`,
        refId
      );
      return { ok: true };
    },
    [permissions.canViewAuditAndRecycle, getMutationErrorMessage, pushToast, audit]
  );

  const handlePermanentlyDeleteSubmission = useCallback(
    async (refId: string) => {
      if (!permissions.canPermanentlyDelete) {
        return { ok: false, error: 'Only Web Master can permanently delete submissions.' };
      }
      const { error } = await supabase.from('submissions').delete().eq('reference_id', refId);
      if (error) return { ok: false, error: getMutationErrorMessage(error) };
      setSubmissions((prev) => prev.filter((r) => r.reference_id !== refId));
      pushToast('Permanently Deleted', `${refId} was removed from the database.`, 'maroon');
      audit(
        'submission.permanently_deleted',
        'submission',
        `Permanently deleted submission ${refId}`,
        refId
      );
      return { ok: true };
    },
    [permissions.canPermanentlyDelete, getMutationErrorMessage, pushToast, audit]
  );

  const handleBulkStatusChange = async (refIds: string[], nextStatus: string) => {
    if (!permissions.canEditSubmissions) return;
    const { error } = await supabase
      .from('submissions')
      .update({ status: nextStatus })
      .in('reference_id', refIds);
    if (!error) {
      setSubmissions((prev) =>
        prev.map((r) => (refIds.includes(r.reference_id) ? { ...r, status: nextStatus } : r))
      );
      refIds.forEach((refId) => {
        const existing = submissions.find((row) => row.reference_id === refId);
        void notifySubmissionStatus(refId, nextStatus, existing?.editorial_note ?? null);
      });
      pushToast('Bulk Status Updated', `${refIds.length} entries set to ${nextStatus}`);
      audit(
        'submission.status_updated',
        'submission',
        `Bulk updated ${refIds.length} submissions to ${nextStatus}`,
        null,
        { count: refIds.length, to: nextStatus, ref_ids: refIds.slice(0, 25) }
      );
    } else {
      pushToast('Bulk Status Update Failed', getMutationErrorMessage(error), 'maroon');
    }
  };

  const handleSaveAnnouncement = async (
    payload: {
      title: string;
      message: string;
      tag: AnnouncementItem['tag'];
      display_type: AnnouncementItem['display_type'];
      is_pinned: boolean;
    },
    editingId: string | null
  ) => {
    if (!permissions.canManageAnnouncements) {
      return { ok: false, error: 'Your current role does not have permission for this action.' };
    }
    const { error } = editingId
      ? await supabase.from('announcements').update(payload).eq('id', editingId)
      : await supabase.from('announcements').insert([{ ...payload, is_active: true }]);
    if (error) return { ok: false, error: getMutationErrorMessage(error) };
    await fetchAnnouncements();
    return { ok: true };
  };

  const handleToggleAnnouncement = async (
    id: string,
    field: 'is_active' | 'is_pinned',
    nextVal: boolean
  ) => {
    if (!permissions.canManageAnnouncements) {
      pushToast('Permission Denied', 'Your current role does not have permission for this action.', 'maroon');
      return;
    }
    try {
      const { error } = await supabase
        .from('announcements')
        .update({ [field]: nextVal })
        .eq('id', id);
      if (error) {
        pushToast('Announcement Update Failed', getMutationErrorMessage(error), 'maroon');
        return;
      }
      await fetchAnnouncements();
    } catch (error) {
      pushToast(
        'Announcement Update Failed',
        error instanceof Error ? getMutationErrorMessage(error) : 'Unable to update the announcement.',
        'maroon'
      );
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!permissions.canManageAnnouncements) {
      pushToast('Permission Denied', 'Your current role does not have permission for this action.', 'maroon');
      return;
    }
    try {
      const { error } = await supabase.from('announcements').delete().eq('id', id);
      if (error) {
        pushToast('Announcement Delete Failed', getMutationErrorMessage(error), 'maroon');
        return;
      }
      await fetchAnnouncements();
      pushToast('Announcement Deleted', 'The announcement has been removed.');
    } catch (error) {
      pushToast(
        'Announcement Delete Failed',
        error instanceof Error ? getMutationErrorMessage(error) : 'Unable to delete the announcement.',
        'maroon'
      );
    }
  };

  const handleSavePortalControls = async () => {
    if (!permissions.canManageControls) {
      return { ok: false, error: 'Your current role does not have permission for this action.' };
    }
    const safeGuidelinesUrl = guidelinesUrl.trim();
    const safeTemplateUrl = templateUrl.trim();
    if (!isSafeExternalResourceUrl(safeGuidelinesUrl)) {
      return { ok: false, error: 'Invalid Guidelines URL. Use https://, http://, or a /site path.' };
    }
    if (!isSafeExternalResourceUrl(safeTemplateUrl)) {
      return { ok: false, error: 'Invalid Template URL. Use https://, http://, or a /site path.' };
    }
    localStorage.setItem(PORTAL_CLOSED_KEY, String(submissionsClosed));
    const { error } = await supabase.from('portal_settings').upsert({
      id: 'sanrachna_2026',
      submissions_closed: submissionsClosed,
      guidelines_url: safeGuidelinesUrl,
      template_url: safeTemplateUrl,
      submission_deadline: submissionDeadline,
      submission_closed_note: submissionClosedNote,
      updated_at: new Date().toISOString(),
    });
    if (error) return { ok: false, error: getMutationErrorMessage(error) };
    audit('settings.updated', 'settings', `Saved portal controls (submissions ${submissionsClosed ? 'closed' : 'open'})`, 'sanrachna_2026', { submissions_closed: submissionsClosed });
    return { ok: true };
  };

  const handleSaveSubmissionSchedule = async (
    deadline: string | null,
    closedNote: string
  ) => {
    if (!permissions.canManageControls) {
      return { ok: false, error: 'Your current role does not have permission for this action.' };
    }
    const note = closedNote.trim() || 'Submissions are currently closed.';
    const { data: updated, error } = await supabase
      .from('portal_settings')
      .update({
        submission_deadline: deadline,
        submission_closed_note: note,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 'sanrachna_2026')
      .select('id')
      .maybeSingle();
    if (error) return { ok: false, error: getMutationErrorMessage(error) };
    if (!updated) {
      return { ok: false, error: 'portal_settings row sanrachna_2026 was not found.' };
    }
    setSubmissionDeadline(deadline);
    setSubmissionClosedNote(note);
    pushToast(
      deadline ? 'Submission Schedule Saved' : 'Deadline Cleared',
      deadline ? 'The automatic deadline is now active.' : 'Submissions now follow only the manual toggle.'
    );
    return { ok: true };
  };

  const handleToggleSecretPage = async (nextEnabled: boolean) => {
    if (!permissions.canAccessSecretPage) {
      pushToast(
        'Permission Denied',
        'Only Webmaster can manage the Explore Sanrachna secret page.',
        'maroon'
      );
      return;
    }

    const previousEnabled = secretPageEnabled;
    setSecretPageEnabled(nextEnabled);
    setSecretPageSaving(true);
    try {
      const { data: updatedSetting, error } = await supabase
        .from('portal_settings')
        .update(
          {
            secret_page_enabled: nextEnabled,
            updated_at: new Date().toISOString(),
          }
        )
        .eq('id', 'sanrachna_2026')
        .select('id')
        .maybeSingle();
      const finalError =
        error ||
        (!updatedSetting
          ? new Error('portal_settings row sanrachna_2026 was not found.')
          : null);
      if (finalError) {
        setSecretPageEnabled(previousEnabled);
        pushToast(
          'Secret Page Setting Failed',
          getMutationErrorMessage(finalError),
          'maroon'
        );
      } else {
        pushToast(
          nextEnabled ? 'Secret Page Active' : 'Secret Page Hidden',
          nextEnabled
            ? 'Explore Sanrachna is available again.'
            : 'Explore Sanrachna is blocked on the public site.'
        );
      }
    } catch (error) {
      setSecretPageEnabled(previousEnabled);
      pushToast(
        'Secret Page Setting Failed',
        error instanceof Error ? getMutationErrorMessage(error) : 'Unable to update the setting.',
        'maroon'
      );
    } finally {
      setSecretPageSaving(false);
    }
  };

  const handleTogglePublicCertificates = async (nextEnabled: boolean) => {
    if (!permissions.canManageControls) {
      pushToast('Permission Denied', 'Your current role does not have permission for this action.', 'maroon');
      return;
    }

    const previousEnabled = publicCertificatesEnabled;
    setPublicCertificatesEnabled(nextEnabled);
    setPublicCertificatesSaving(true);
    try {
      const { data: updatedSetting, error } = await supabase
        .from('portal_settings')
        .update({
          public_certificates_enabled: nextEnabled,
          updated_at: new Date().toISOString(),
        })
        .eq('id', 'sanrachna_2026')
        .select('id')
        .maybeSingle();
      const finalError =
        error ||
        (!updatedSetting
          ? new Error('portal_settings row sanrachna_2026 was not found.')
          : null);
      if (finalError) {
        setPublicCertificatesEnabled(previousEnabled);
        pushToast('Certificate Setting Failed', getMutationErrorMessage(finalError), 'maroon');
      } else {
        pushToast(
          nextEnabled ? 'Certificate Downloads Live' : 'Certificate Downloads Locked',
          nextEnabled
            ? 'Published contributors can download certificates publicly.'
            : 'Public certificate downloads are hidden.'
        );
      }
    } catch (error) {
      setPublicCertificatesEnabled(previousEnabled);
      pushToast(
        'Certificate Setting Failed',
        error instanceof Error ? getMutationErrorMessage(error) : 'Unable to update the setting.',
        'maroon'
      );
    } finally {
      setPublicCertificatesSaving(false);
    }
  };

  const handleToggleMaintenanceMode = async (nextEnabled: boolean) => {
    if (!permissions.canManageControls) {
      return { ok: false, error: 'Your current role does not have permission for this action.' };
    }

    const previousEnabled = maintenanceMode;
    setMaintenanceMode(nextEnabled);
    setMaintenanceSaving(true);
    try {
      const { data: updatedSetting, error } = await supabase
        .from('portal_settings')
        .update({
          maintenance_mode: nextEnabled,
          updated_at: new Date().toISOString(),
        })
        .eq('id', 'sanrachna_2026')
        .select('id')
        .maybeSingle();

      if (error) {
        setMaintenanceMode(previousEnabled);
        if (isMissingColumnError(error)) {
          setMaintenanceColumnsReady(false);
          return {
            ok: false,
            error: 'Run the Phase C SQL migration in Supabase to add maintenance_mode columns first.',
          };
        }
        return { ok: false, error: getMutationErrorMessage(error) };
      }
      if (!updatedSetting) {
        setMaintenanceMode(previousEnabled);
        return { ok: false, error: 'portal_settings row sanrachna_2026 was not found.' };
      }
      setMaintenanceColumnsReady(true);
      pushToast(
        nextEnabled ? 'Maintenance Mode ON' : 'Portal Back Live',
        nextEnabled
          ? 'Public routes show the maintenance screen. /review and /verify stay accessible.'
          : 'All public pages are now live again.',
        nextEnabled ? 'maroon' : 'emerald'
      );
      audit(
        'settings.updated',
        'settings',
        `Turned Maintenance Mode ${nextEnabled ? 'ON' : 'OFF'}`,
        'maintenance_mode',
        { maintenance_mode: nextEnabled }
      );
      return { ok: true };
    } catch (error) {
      setMaintenanceMode(previousEnabled);
      return {
        ok: false,
        error: error instanceof Error ? getMutationErrorMessage(error) : 'Unable to update maintenance mode.',
      };
    } finally {
      setMaintenanceSaving(false);
    }
  };

  const handleSaveMaintenanceCopy = async (payload: {
    maintenance_title: string;
    maintenance_message: string;
    maintenance_eta: string;
  }) => {
    if (!permissions.canManageControls) {
      return { ok: false, error: 'Your current role does not have permission for this action.' };
    }
    const cleanTitle =
      payload.maintenance_title.trim() || DEFAULT_MAINTENANCE_SETTINGS.maintenance_title;
    const cleanMessage =
      payload.maintenance_message.trim() || DEFAULT_MAINTENANCE_SETTINGS.maintenance_message;
    const cleanEta = payload.maintenance_eta.trim();

    setMaintenanceSaving(true);
    try {
      const { data: updatedSetting, error } = await supabase
        .from('portal_settings')
        .update({
          maintenance_title: cleanTitle,
          maintenance_message: cleanMessage,
          maintenance_eta: cleanEta || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', 'sanrachna_2026')
        .select('id')
        .maybeSingle();

      if (error) {
        if (isMissingColumnError(error)) {
          setMaintenanceColumnsReady(false);
          return {
            ok: false,
            error: 'Run the Phase C SQL migration in Supabase to add maintenance columns first.',
          };
        }
        return { ok: false, error: getMutationErrorMessage(error) };
      }
      if (!updatedSetting) {
        return { ok: false, error: 'portal_settings row sanrachna_2026 was not found.' };
      }
      setMaintenanceColumnsReady(true);
      setMaintenanceTitle(cleanTitle);
      setMaintenanceMessage(cleanMessage);
      setMaintenanceEta(cleanEta);
      pushToast('Maintenance Notice Saved', 'Custom title, message, and ETA updated.');
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? getMutationErrorMessage(error) : 'Unable to save maintenance notice.',
      };
    } finally {
      setMaintenanceSaving(false);
    }
  };

  const handleDeleteWaitlistEntry = async (entry: WaitlistEntry) => {
    if (!permissions.canDeleteWaitlist) {
      return { ok: false, error: 'Your current role does not have permission for this action.' };
    }
    const key = getWaitlistEntryKey(entry);
    setWaitlistDeletingKey(key);
    try {
      let query = supabase.from('edition_waitlist').delete();
      if (entry.id !== undefined && entry.id !== null && String(entry.id).trim() !== '') {
        query = query.eq('id', entry.id);
      } else {
        query = query.eq('email', entry.email);
        if (entry.edition) {
          query = query.eq('edition', entry.edition);
        }
      }
      const { error } = await query;
      if (error) {
        return { ok: false, error: getMutationErrorMessage(error) };
      }
      setWaitlistEntries((prev) =>
        prev.filter((item, idx) => getWaitlistEntryKey(item, idx) !== key)
      );
      pushToast('Waitlist Entry Removed', entry.email);
      audit('waitlist.deleted', 'waitlist', `Removed waitlist entry ${entry.email}`, entry.email);
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? getMutationErrorMessage(error) : 'Unable to delete waitlist entry.',
      };
    } finally {
      setWaitlistDeletingKey(null);
    }
  };

  const handleWorkbenchNotify = useCallback(
    (kind: 'success' | 'error' | 'info', message: string) => {
      const tone: LiveToast['tone'] =
        kind === 'success' ? 'emerald' : kind === 'error' ? 'maroon' : 'gold';
      const title =
        kind === 'success' ? 'Workbench Saved' : kind === 'error' ? 'Workbench Error' : 'Workbench';
      pushToast(title, message, tone);
    },
    [pushToast]
  );

  const handleSaveEditorialEdit = useCallback(
    async (
      refId: string,
      patch: {
        edited_content?: string | null;
        edited_file_url?: string | null;
        editorial_edits_meta?: Record<string, unknown> | null;
      },
      auditAction: 'submission.media_edited' | 'submission.text_edited' | 'submission.checklist_updated',
      auditSummary: string
    ): Promise<boolean> => {
      if (!permissions.canEditSubmissions) {
        pushToast('Permission Denied', 'Your role cannot save editorial edits.', 'maroon');
        return false;
      }
      try {
        const { error } = await supabase
          .from('submissions')
          .update(patch)
          .eq('reference_id', refId);
        if (error) {
          if (isMissingColumnError(error)) {
            pushToast(
              'Migration Required',
              'Run the Pro Review Workbench SQL migration in Supabase to save editorial edits.',
              'maroon'
            );
          } else {
            pushToast('Save Failed', getMutationErrorMessage(error), 'maroon');
          }
          return false;
        }
        setSubmissions((prev) =>
          prev.map((row) => (row.reference_id === refId ? { ...row, ...patch } : row))
        );
        if (auditAction !== 'submission.checklist_updated') {
          pushToast('Editorial Edit Saved', auditSummary, 'emerald');
        }
        audit(auditAction, 'submission', auditSummary, refId);
        return true;
      } catch (err) {
        pushToast(
          'Save Failed',
          err instanceof Error ? getMutationErrorMessage(err) : 'Unable to save editorial edit.',
          'maroon'
        );
        return false;
      }
    },
    [audit, permissions.canEditSubmissions, pushToast]
  );

  const handleToggleBlindReviewMode = useCallback(
    async (nextEnabled: boolean) => {
      if (!permissions.canManageControls) {
        return { ok: false, error: 'Your current role does not have permission for this action.' };
      }
      const prev = blindReviewMode;
      setBlindReviewMode(nextEnabled);
      setBlindReviewSaving(true);
      try {
        const { data: updated, error } = await supabase
          .from('portal_settings')
          .update({
            blind_review_mode: nextEnabled,
            updated_at: new Date().toISOString(),
          })
          .eq('id', 'sanrachna_2026')
          .select('id')
          .maybeSingle();

        if (error) {
          setBlindReviewMode(prev);
          if (isMissingColumnError(error)) {
            setBlindReviewColumnsReady(false);
            return {
              ok: false,
              error: 'Run the Phase D SQL migration in Supabase to add blind_review_mode first.',
            };
          }
          return { ok: false, error: getMutationErrorMessage(error) };
        }
        if (!updated) {
          setBlindReviewMode(prev);
          return { ok: false, error: 'portal_settings row sanrachna_2026 was not found.' };
        }
        setBlindReviewColumnsReady(true);
        pushToast(
          nextEnabled ? 'Blind Review Mode ON' : 'Blind Review Mode OFF',
          nextEnabled
            ? 'Contributor identities are now hidden for unbiased judging.'
            : 'Contributor identities are visible again.'
        );
        audit(
          'settings.updated',
          'settings',
          `Turned Blind Review Mode ${nextEnabled ? 'ON' : 'OFF'}`,
          'blind_review_mode',
          { blind_review_mode: nextEnabled }
        );
        return { ok: true };
      } catch (err) {
        setBlindReviewMode(prev);
        return {
          ok: false,
          error: err instanceof Error ? getMutationErrorMessage(err) : 'Unable to update setting.',
        };
      } finally {
        setBlindReviewSaving(false);
      }
    },
    [permissions.canManageControls, blindReviewMode, getMutationErrorMessage, pushToast]
  );

  const handleBackupComplete = useCallback(
    (summary: string, details?: { totalRecords: number; counts: Record<string, number> }) => {
      pushToast('Backup Downloaded', summary, 'emerald');
      audit(
        'backup.exported',
        'backup',
        summary,
        null,
        details ? { total_records: details.totalRecords, counts: details.counts } : null
      );
    },
    [pushToast, audit]
  );

  // Editorial Board CMS Handlers (memoized so typing/editing stays instant)
  const handleCreateBoardMember = useCallback(
    async (payload: Omit<EditorialBoardMemberRow, 'id' | 'created_at'>) => {
      if (!permissions.canManageCms) {
        return { ok: false, error: 'Your current role does not have permission for this action.' };
      }
      const { data, error } = await supabase
        .from('editorial_board_members')
        .insert(payload)
        .select('*')
        .single();
      if (error) return { ok: false, error: getMutationErrorMessage(error) };
      if (data) setBoardMembers((prev) => [...prev, data as EditorialBoardMemberRow]);
      audit('board.saved', 'board', `Added board member ${payload.name} (${payload.role})`, (data as EditorialBoardMemberRow)?.id || null, { section_group: payload.section_group });
      return { ok: true };
    },
    [permissions.canManageCms, getMutationErrorMessage, audit]
  );

  const handleUpdateBoardMember = useCallback(
    async (
      id: string,
      payload: Partial<Omit<EditorialBoardMemberRow, 'id' | 'created_at'>>
    ) => {
      if (!permissions.canManageCms) {
        return { ok: false, error: 'Your current role does not have permission for this action.' };
      }
      const { data, error } = await supabase
        .from('editorial_board_members')
        .update(payload)
        .eq('id', id)
        .select('*')
        .single();
      if (error) return { ok: false, error: getMutationErrorMessage(error) };
      if (data) {
        setBoardMembers((prev) =>
          prev.map((m) => (m.id === id ? (data as EditorialBoardMemberRow) : m))
        );
        audit('board.saved', 'board', `Updated board member ${(data as EditorialBoardMemberRow).name}`, id, payload as Record<string, unknown>);
      }
      return { ok: true };
    },
    [permissions.canManageCms, getMutationErrorMessage, audit]
  );

  const handleDeleteBoardMember = useCallback(
    async (id: string) => {
      if (!permissions.canManageCms) {
        return { ok: false, error: 'Your current role does not have permission for this action.' };
      }
      const { error } = await supabase.from('editorial_board_members').delete().eq('id', id);
      if (error) return { ok: false, error: getMutationErrorMessage(error) };
      setBoardMembers((prev) => prev.filter((m) => m.id !== id));
      audit('board.deleted', 'board', `Deleted board member ${id}`, id);
      return { ok: true };
    },
    [permissions.canManageCms, getMutationErrorMessage, audit]
  );

  const handleSwapBoardOrder = useCallback(
    async (first: EditorialBoardMemberRow, second: EditorialBoardMemberRow) => {
      if (!permissions.canManageCms) {
        return { ok: false, error: 'Your current role does not have permission for this action.' };
      }
      const orderA = first.display_order;
      const orderB =
        second.display_order === first.display_order
          ? first.display_order + 1
          : second.display_order;
      const [resA, resB] = await Promise.all([
        supabase.from('editorial_board_members').update({ display_order: orderB }).eq('id', first.id),
        supabase.from('editorial_board_members').update({ display_order: orderA }).eq('id', second.id),
      ]);
      if (resA.error || resB.error) {
        return { ok: false, error: getMutationErrorMessage(resA.error || resB.error) };
      }
      setBoardMembers((prev) =>
        prev.map((m) =>
          m.id === first.id
            ? { ...m, display_order: orderB }
            : m.id === second.id
              ? { ...m, display_order: orderA }
              : m
        )
      );
      return { ok: true };
    },
    [permissions.canManageCms, getMutationErrorMessage]
  );

  const handleImportFallbackBoard = useCallback(async () => {
    if (!permissions.canManageCms) {
      return { ok: false, error: 'Your current role does not have permission for this action.' };
    }
    const { data, error } = await supabase
      .from('editorial_board_members')
      .insert(FALLBACK_BOARD_SEED)
      .select('*');
    if (error) return { ok: false, error: getMutationErrorMessage(error) };
    setBoardMembers((data as EditorialBoardMemberRow[]) || []);
    pushToast('Editorial Board Imported', `${FALLBACK_BOARD_SEED.length} members migrated to Supabase.`);
    return { ok: true };
  }, [permissions.canManageCms, getMutationErrorMessage, pushToast]);

  // Magazine Editions Archive CMS Handlers
  const handleCreateEdition = async (
    payload: Omit<MagazineEditionRow, 'id' | 'created_at'>
  ) => {
    if (!permissions.canManageCms) {
      return { ok: false, error: 'Your current role does not have permission for this action.' };
    }
    const { data, error } = await supabase
      .from('magazine_editions')
      .insert(payload)
      .select('*')
      .single();
    if (error) return { ok: false, error: getMutationErrorMessage(error) };
    if (data) setMagazineEditions((prev) => [...prev, data as MagazineEditionRow]);
    audit('edition.saved', 'edition', `Created edition ${payload.title}`, payload.slug, { status: payload.status });
    return { ok: true };
  };

  const handleUpdateEdition = async (
    id: string,
    payload: Partial<Omit<MagazineEditionRow, 'id' | 'created_at'>>
  ) => {
    if (!permissions.canManageCms) {
      return { ok: false, error: 'Your current role does not have permission for this action.' };
    }
    const { data, error } = await supabase
      .from('magazine_editions')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();
    if (error) return { ok: false, error: getMutationErrorMessage(error) };
    if (data) {
      setMagazineEditions((prev) =>
        prev.map((e) => (e.id === id ? (data as MagazineEditionRow) : e))
      );
      audit('edition.saved', 'edition', `Updated edition ${(data as MagazineEditionRow).title}`, (data as MagazineEditionRow).slug, payload as Record<string, unknown>);
    }
    return { ok: true };
  };

  const handleDeleteEdition = async (id: string) => {
    if (!permissions.canManageCms) {
      return { ok: false, error: 'Your current role does not have permission for this action.' };
    }
    const { error } = await supabase.from('magazine_editions').delete().eq('id', id);
    if (error) return { ok: false, error: getMutationErrorMessage(error) };
    setMagazineEditions((prev) => prev.filter((e) => e.id !== id));
    audit('edition.deleted', 'edition', `Deleted edition ${id}`, id);
    return { ok: true };
  };

  const handleSwapEditionOrder = async (
    first: MagazineEditionRow,
    second: MagazineEditionRow
  ) => {
    if (!permissions.canManageCms) {
      return { ok: false, error: 'Your current role does not have permission for this action.' };
    }
    const orderA = first.display_order;
    const orderB = second.display_order === first.display_order ? first.display_order + 1 : second.display_order;
    const [resA, resB] = await Promise.all([
      supabase.from('magazine_editions').update({ display_order: orderB }).eq('id', first.id),
      supabase.from('magazine_editions').update({ display_order: orderA }).eq('id', second.id),
    ]);
    if (resA.error || resB.error) {
      return { ok: false, error: getMutationErrorMessage(resA.error || resB.error) };
    }
    setMagazineEditions((prev) =>
      prev.map((e) =>
        e.id === first.id
          ? { ...e, display_order: orderB }
          : e.id === second.id
            ? { ...e, display_order: orderA }
            : e
      )
    );
    return { ok: true };
  };

  const handleSeedEditionOne = async () => {
    if (!permissions.canManageCms) {
      return { ok: false, error: 'Your current role does not have permission for this action.' };
    }
    const seed = {
      ...FALLBACK_EDITION_ONE,
      cover_image_url: editionCoverUrl.trim() || FALLBACK_EDITION_ONE.cover_image_url,
      pdf_url: editionPublished && editionPdfUrl.trim() ? editionPdfUrl.trim() : null,
    };
    const { data, error } = await supabase
      .from('magazine_editions')
      .insert(seed)
      .select('*')
      .single();
    if (error) return { ok: false, error: getMutationErrorMessage(error) };
    if (data) setMagazineEditions([data as MagazineEditionRow]);
    pushToast('Edition I Seeded', 'Edition I — The Zero (शून्य) is now live in the CMS.');
    return { ok: true };
  };

  const handleSaveEditionSettings = async (published: boolean) => {
    if (!permissions.canManageControls) {
      pushToast('Permission Denied', 'Your current role does not have permission for this action.', 'maroon');
      return;
    }
    const safePdfUrl = editionPdfUrl.trim();
    const safeCoverUrl = editionCoverUrl.trim();
    const pageCount = editionPageCount.trim() ? Number(editionPageCount) : null;
    if (published && !safePdfUrl) {
      pushToast('PDF Required', 'Add a valid PDF URL before publishing the edition.', 'maroon');
      return;
    }
    if (safePdfUrl && !isSafeExternalResourceUrl(safePdfUrl)) {
      pushToast('Invalid PDF URL', 'Use https://, http://, or a /site path.', 'maroon');
      return;
    }
    if (safeCoverUrl && !isSafeExternalResourceUrl(safeCoverUrl)) {
      pushToast('Invalid Cover URL', 'Use https://, http://, or a /site path.', 'maroon');
      return;
    }
    if (
      pageCount !== null &&
      (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > 10000)
    ) {
      pushToast('Invalid Page Count', 'Enter a whole number between 1 and 10,000.', 'maroon');
      return;
    }

    setEditionSettingsSaving(true);
    try {
      const { error } = await supabase.from('portal_settings').upsert({
        id: 'sanrachna_2026',
        submissions_closed: submissionsClosed,
        guidelines_url: safeGuidelinesUrl,
        template_url: safeTemplateUrl,
        edition_published: published,
        edition_pdf_url: safePdfUrl || null,
        edition_cover_url: safeCoverUrl || null,
        edition_page_count: pageCount,
        submission_deadline: submissionDeadline,
        submission_closed_note: submissionClosedNote,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        pushToast('Edition Settings Failed', getMutationErrorMessage(error), 'maroon');
        return;
      }
      setEditionPublished(published);
      setEditionPdfUrl(safePdfUrl);
      setEditionCoverUrl(safeCoverUrl);
      setEditionPageCount(pageCount === null ? '' : String(pageCount));
      pushToast(
        published ? 'Edition Published' : 'Edition Settings Saved',
        published ? 'Volume 01 is now available in the public archive.' : 'Edition details have been saved.'
      );
    } catch (error) {
      pushToast(
        'Edition Settings Failed',
        error instanceof Error ? getMutationErrorMessage(error) : 'Unable to save edition settings.',
        'maroon'
      );
    } finally {
      setEditionSettingsSaving(false);
    }
  };

  const handleEditionsCmsPdfUploaded = useCallback(
    (info: { fileName: string; sizeBytes: number; publicUrl: string; editionTag: string }) => {
      pushToast(
        'PDF Uploaded Successfully',
        `${info.fileName} (${formatFileSizeMb(info.sizeBytes)}) is ready.`,
        'emerald'
      );
      audit(
        'edition.pdf_uploaded',
        'edition',
        `Uploaded ${info.editionTag} PDF (${info.fileName}, ${formatFileSizeMb(info.sizeBytes)})`,
        info.editionTag,
        { bucket: EDITION_PDF_BUCKET, size_bytes: info.sizeBytes }
      );
    },
    [pushToast, audit]
  );

  const handleExit = () => {
    if (onExit) onExit();
    else window.location.href = '/';
  };

  if (printMode !== 'none') {
    return (
      <PrintViews
        mode={printMode}
        entry={selectedEntry}
        allRows={submissions}
        onClose={() => setPrintMode('none')}
      />
    );
  }

  const bg = isDarkMode ? '#070B19' : '#FAF9F5';
  const textMain = isDarkMode ? '#FAF9F5' : '#152238';
  const textSub = isDarkMode ? '#A1A1AA' : '#4B5563';
  const hairline = isDarkMode ? 'rgba(212, 175, 55, 0.24)' : 'rgba(139, 30, 36, 0.16)';

  const sessionGoal = Math.max(1, pendingCount + reviewedInSession);
  const sessionPct = Math.min(100, Math.round((reviewedInSession / sessionGoal) * 100));

  const sharedStyles = (
    <>
      <style>{`
        /* Full-Screen Fixed Overlay so Studio cleanly covers main website & footer */
        .sx2-root.st-awwwards {
          position: fixed !important;
          inset: 0 !important;
          z-index: 9500 !important;
          display: block !important;
          width: 100vw !important;
          overflow-y: auto !important;
          overflow-x: hidden !important;
          scrollbar-width: none !important;
          -ms-overflow-style: none !important;
          margin: 0 !important;
          padding: 0 !important;
          background: ${bg} !important;
          color: ${textMain} !important;
          font-family: 'Plus Jakarta Sans', -apple-system, sans-serif !important;
          transition: background-color 0.65s cubic-bezier(0.16, 1, 0.3, 1), color 0.5s ease;
        }
        .sx2-root.st-awwwards::-webkit-scrollbar {
          display: none;
          width: 0;
          height: 0;
        }
        .sx2-root.st-awwwards.sx2-center {
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          padding: 24px 16px !important;
        }
        .sx2-root.st-awwwards * {
          box-sizing: border-box;
        }
        .sx2-root.st-awwwards .sx2-paper-grain,
        .sx2-root.st-awwwards .sx2-spotlight {
          position: fixed !important;
          inset: 0 !important;
          pointer-events: none !important;
          z-index: 2 !important;
        }
        .sx2-root.st-awwwards h1,
        .sx2-root.st-awwwards h2,
        .sx2-root.st-awwwards h3 {
          font-family: 'Cormorant Garamond', 'Playfair Display', 'Noto Serif Devanagari', serif;
          letter-spacing: -0.01em;
        }

        /* Harmonize child studio panels with GuidelinesPage royal glass palette */
        .sx2-root.st-awwwards[data-theme='espresso'] {
          --bg: #070B19;
          --surface: rgba(14, 21, 44, 0.84);
          --surface-2: rgba(18, 27, 54, 0.9);
          --card: rgba(14, 21, 44, 0.84);
          --ink: #FAF9F5;
          --muted: #A1A1AA;
          --border: rgba(212, 175, 55, 0.24);
          --accent: #D4AF37;
        }
        .sx2-root.st-awwwards[data-theme='parchment'] {
          --bg: #FAF9F5;
          --surface: rgba(255, 253, 249, 0.9);
          --surface-2: rgba(248, 242, 233, 0.92);
          --card: rgba(255, 253, 249, 0.92);
          --ink: #152238;
          --muted: #4B5563;
          --border: rgba(139, 30, 36, 0.16);
          --accent: #8B1E24;
        }

        .sx2-root.st-awwwards .sx2-panel {
          border-radius: 24px !important;
          border: 1px solid ${hairline} !important;
          background: ${isDarkMode
            ? 'linear-gradient(155deg, rgba(16, 24, 48, 0.84) 0%, rgba(9, 13, 28, 0.92) 100%)'
            : 'linear-gradient(155deg, rgba(255, 254, 250, 0.94) 0%, rgba(247, 241, 232, 0.9) 100%)'} !important;
          backdrop-filter: blur(20px) saturate(160%);
          -webkit-backdrop-filter: blur(20px) saturate(160%);
          box-shadow: ${isDarkMode
            ? '0 22px 54px rgba(0, 0, 0, 0.44), inset 0 1px 1px rgba(255,255,255,0.12)'
            : '0 16px 40px rgba(30, 58, 95, 0.09), inset 0 1px 2px rgba(255,255,255,0.95)'} !important;
        }

        .sx2-root.st-awwwards .sx2-input {
          border-radius: 14px !important;
          border: 1px solid ${hairline} !important;
          background: ${isDarkMode ? 'rgba(7, 11, 25, 0.78)' : 'rgba(255, 255, 255, 0.92)'} !important;
          color: ${textMain} !important;
          font-family: 'Plus Jakarta Sans', sans-serif !important;
          transition: border-color 0.25s ease, box-shadow 0.25s ease;
        }
        .sx2-root.st-awwwards .sx2-input:focus {
          outline: none !important;
          border-color: #D4AF37 !important;
          box-shadow: 0 0 0 3px rgba(212, 175, 55, 0.16) !important;
        }
        .sx2-root.st-awwwards .editions-admin-panel {
          margin-top: 24px;
          padding: clamp(18px, 3vw, 28px);
          color: ${textMain};
        }
        .sx2-root.st-awwwards .editions-admin-panel-heading,
        .sx2-root.st-awwwards .editions-admin-panel-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 18px;
        }
        .sx2-root.st-awwwards .editions-admin-eyebrow {
          color: ${isDarkMode ? '#D6C28F' : '#8B1E24'};
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.4px;
        }
        .sx2-root.st-awwwards .editions-admin-panel-heading h2 {
          margin: 7px 0 4px;
          color: ${textMain};
          font-family: 'Playfair Display', Georgia, serif;
          font-size: 22px;
        }
        .sx2-root.st-awwwards .editions-admin-panel-heading p,
        .sx2-root.st-awwwards .editions-admin-panel-footer p {
          margin: 0;
          color: ${textSub};
          font-size: 12px;
          line-height: 1.6;
        }
        .sx2-root.st-awwwards .editions-admin-publish {
          min-height: 42px;
          display: inline-flex;
          align-items: center;
          gap: 10px;
          padding: 8px 13px;
          border: 1px solid ${hairline};
          border-radius: 999px;
          background: transparent;
          color: ${textMain};
          font-size: 11px;
          font-weight: 700;
          white-space: nowrap;
          cursor: pointer;
        }
        .sx2-root.st-awwwards .editions-admin-publish:disabled {
          cursor: wait;
          opacity: 0.65;
        }
        .sx2-root.st-awwwards .editions-admin-switch {
          width: 31px;
          height: 18px;
          display: inline-flex;
          align-items: center;
          padding: 2px;
          border-radius: 999px;
          background: ${isDarkMode ? '#3A4052' : '#D8D5CF'};
          transition: background 180ms ease;
        }
        .sx2-root.st-awwwards .editions-admin-switch i {
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #FAF9F5;
          transition: transform 180ms ease;
        }
        .sx2-root.st-awwwards .editions-admin-publish.is-published .editions-admin-switch {
          background: #8B1E24;
        }
        .sx2-root.st-awwwards .editions-admin-publish.is-published .editions-admin-switch i {
          transform: translateX(13px);
        }
        .sx2-root.st-awwwards .editions-admin-fields {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 150px;
          gap: 14px;
          margin-top: 24px;
        }
        .sx2-root.st-awwwards .editions-admin-fields label {
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 8px;
          color: ${textMain};
          font-size: 11px;
          font-weight: 700;
        }
        .sx2-root.st-awwwards .editions-admin-fields label span {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
        }
        .sx2-root.st-awwwards .editions-admin-fields label b {
          color: ${textSub};
          font-size: 9px;
          font-weight: 500;
        }
        .sx2-root.st-awwwards .editions-admin-fields .sx2-input {
          width: 100%;
          min-height: 44px;
          padding: 10px 12px;
          font-size: 12px;
        }
        .sx2-root.st-awwwards .editions-admin-panel-footer {
          margin-top: 16px;
        }
        .sx2-root.st-awwwards .editions-admin-panel-footer p {
          max-width: 560px;
        }
        @media (max-width: 700px) {
          .sx2-root.st-awwwards .st-team-role-row {
            grid-template-columns: minmax(0, 1fr) !important;
          }
          .sx2-root.st-awwwards .st-team-role-row .sx2-select,
          .sx2-root.st-awwwards .st-team-role-row .sx2-btn-danger {
            width: 100%;
          }
          .sx2-root.st-awwwards .editions-admin-panel-heading {
            align-items: flex-start;
            flex-direction: column;
          }
          .sx2-root.st-awwwards .editions-admin-fields {
            grid-template-columns: minmax(0, 1fr);
          }
          .sx2-root.st-awwwards .editions-admin-page-count {
            max-width: 180px;
          }
          .sx2-root.st-awwwards .editions-admin-panel-footer {
            align-items: flex-start;
            flex-direction: column;
          }
        }

        .st-tabs-scroll-outer {
          max-width: 100%;
          overflow-x: auto;
          overflow-y: hidden;
          scrollbar-width: none;
          -webkit-overflow-scrolling: touch;
          padding-bottom: 2px;
        }
        .st-tabs-scroll-outer::-webkit-scrollbar {
          display: none;
        }

        @keyframes stThemeRadialWave {
          0% {
            opacity: 0.92;
            clip-path: circle(0% at calc(100% - 76px) 36px);
          }
          65% {
            opacity: 0.72;
            clip-path: circle(155% at calc(100% - 76px) 36px);
          }
          100% {
            opacity: 0;
            clip-path: circle(170% at calc(100% - 76px) 36px);
          }
        }
        .st-theme-curtain {
          position: fixed;
          inset: 0;
          z-index: 45;
          pointer-events: none;
          animation: stThemeRadialWave 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }

        @keyframes stLuxurySheetIn {
          0% {
            opacity: 0;
            transform: perspective(1200px) translate3d(0, 24px, -20px) rotateX(4deg) scale(0.98);
          }
          100% {
            opacity: 1;
            transform: perspective(1200px) translate3d(0, 0, 0) rotateX(0deg) scale(1);
          }
        }
        @keyframes stSheenSweep {
          0% { transform: translate3d(-135%, 0, 0) skewX(-22deg); opacity: 0; }
          25% { opacity: 0.52; }
          100% { transform: translate3d(260%, 0, 0) skewX(-22deg); opacity: 0; }
        }
        .st-luxury-sheet {
          position: relative;
          overflow: hidden;
          animation: stLuxurySheetIn 0.44s cubic-bezier(0.16, 1, 0.3, 1) both;
          will-change: transform, opacity;
        }
        .st-luxury-sheet::before {
          content: '';
          position: absolute;
          inset: 0;
          width: 46%;
          height: 100%;
          background: linear-gradient(
            90deg,
            transparent 0%,
            rgba(255, 255, 255, 0.14) 45%,
            rgba(212, 175, 55, 0.22) 55%,
            transparent 100%
          );
          pointer-events: none;
          z-index: 4;
          animation: stSheenSweep 1.05s cubic-bezier(0.16, 1, 0.3, 1) 0.12s both;
        }

        @keyframes stWorkspaceIn {
          0% { opacity: 0; transform: translate3d(0, 14px, 0) scale(0.992); }
          100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
        }
        .st-workspace-enter {
          animation: stWorkspaceIn 0.38s cubic-bezier(0.16, 1, 0.3, 1) both;
          will-change: transform, opacity;
        }

        @keyframes stRailToggleArcIn {
          0% {
            opacity: 0;
            transform: translate3d(28px, -24px, 0) scale(0.76) rotate(-8deg);
          }
          70% {
            opacity: 1;
            transform: translate3d(-2px, 2px, 0) scale(1.04) rotate(1deg);
          }
          100% {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale(1) rotate(0deg);
          }
        }
        .st-rail-item-docked {
          animation: stRailToggleArcIn 0.56s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @keyframes stRailActiveGlow {
          0%, 100% { box-shadow: 0 8px 20px rgba(139, 30, 36, 0.34), 0 0 0 0 rgba(212, 175, 55, 0.36); }
          50% { box-shadow: 0 10px 24px rgba(139, 30, 36, 0.46), 0 0 0 4px rgba(212, 175, 55, 0.14); }
        }
        .st-rail-btn-active {
          animation: stRailActiveGlow 2.8s ease-in-out infinite;
        }

        @keyframes stLiveDotPulse {
          0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.65); }
          50% { transform: scale(1.18); box-shadow: 0 0 0 6px rgba(34, 197, 94, 0); }
        }
        .st-live-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #22C55E;
          display: inline-block;
          animation: stLiveDotPulse 2.2s ease-in-out infinite;
        }

        @keyframes stIconPulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.12); }
        }
        .st-icon-pulse { animation: stIconPulse 2.6s ease-in-out infinite; }

        @keyframes stZeroOrbit {
          from { transform: translate(-50%, -50%) rotate(0deg); }
          to { transform: translate(-50%, -50%) rotate(360deg); }
        }
        @keyframes stRoyalFlow {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes stSheenPass {
          0% { transform: translateX(-140%) skewX(-24deg); }
          100% { transform: translateX(260%) skewX(-24deg); }
        }
        @keyframes stSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .st-spin { animation: stSpin 0.9s linear infinite; }
        .st-login-spinner {
          width: 14px;
          height: 14px;
          border: 2px solid currentColor;
          border-right-color: transparent;
          border-radius: 50%;
          animation: stSpin 0.75s linear infinite;
        }
        .st-password-eye {
          position: absolute;
          top: 50%;
          right: 5px;
          width: 42px;
          height: 42px;
          transform: translateY(-50%);
          display: inline-grid;
          place-items: center;
          padding: 0;
          border: 0;
          border-radius: 50%;
          background: transparent;
          color: var(--sx-muted);
          cursor: pointer;
          -webkit-tap-highlight-color: transparent;
          transition: color 180ms ease, background 180ms ease;
        }
        .st-password-eye:hover {
          color: var(--sx-accent);
          background: rgba(139, 30, 36, 0.06);
        }
        [data-theme='espresso'] .st-password-eye:hover {
          background: rgba(212, 175, 55, 0.08);
        }
        .st-password-eye:focus-visible {
          outline: 2px solid var(--sx-accent);
          outline-offset: 2px;
        }
        .st-eye-contour,
        .st-eye-pupil,
        .st-eye-slash {
          fill: none;
          stroke: currentColor;
          stroke-width: 1.55;
          stroke-linecap: round;
          stroke-linejoin: round;
          vector-effect: non-scaling-stroke;
        }
        .st-eye-pupil {
          fill: currentColor;
          stroke: none;
          transform-origin: 12px 12px;
          transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease;
        }
        .st-eye-contour {
          transform-origin: 12px 12px;
          transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease;
        }
        .st-eye-slash {
          stroke-dasharray: 22;
          stroke-dashoffset: 0;
          transition: stroke-dashoffset 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease;
        }
        .st-password-eye.is-visible .st-eye-slash {
          stroke-dashoffset: 22;
          opacity: 0;
        }
        .st-password-eye.is-visible .st-eye-contour {
          animation: stEyeBlink 280ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .st-password-eye.is-visible .st-eye-pupil {
          transform: scale(1.18);
        }
        .st-password-eye:not(.is-visible) .st-eye-pupil {
          transform: scale(0.82);
        }
        @keyframes stEyeBlink {
          0% { transform: scaleY(1); }
          45% { transform: scaleY(0.18); }
          100% { transform: scaleY(1); }
        }
        .st-skeleton-shimmer {
          background: linear-gradient(90deg,
            rgba(139, 30, 36, 0.07) 25%,
            rgba(212, 175, 55, 0.16) 50%,
            rgba(139, 30, 36, 0.07) 75%);
          background-size: 200% 100%;
          animation: stSkeletonShimmer 1.25s ease-in-out infinite;
          border-radius: 10px;
        }
        [data-theme='espresso'] .st-skeleton-shimmer {
          background: linear-gradient(90deg,
            rgba(235, 210, 140, 0.05) 25%,
            rgba(235, 210, 140, 0.12) 50%,
            rgba(235, 210, 140, 0.05) 75%);
          background-size: 200% 100%;
        }
        @keyframes stSkeletonShimmer {
          from { background-position: 200% 0; }
          to { background-position: -200% 0; }
        }

        .st-brand-wordmark {
          font-family: 'Noto Serif Devanagari', 'Rozha One', 'Playfair Display', serif;
          font-weight: 700;
          font-size: 18px;
          letter-spacing: 0.4px;
          color: ${isDarkMode ? '#EBD28C' : '#8B1E24'};
          line-height: 1.24;
          white-space: nowrap;
        }

        .st-glass-pill {
          position: relative;
          overflow: hidden;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          padding: 9px 15px;
          border-radius: 999px;
          border: 1px solid rgba(212, 175, 55, 0.44);
          background: ${isDarkMode ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.88)'};
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          color: ${textMain};
          font-size: 11.5px;
          font-weight: 800;
          letter-spacing: 0.6px;
          text-transform: uppercase;
          cursor: pointer;
          font-family: inherit;
          transition: all 0.32s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .st-glass-pill::after {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          width: 45%;
          height: 100%;
          background: linear-gradient(90deg, transparent, rgba(255,255,255,0.72), transparent);
          transform: translateX(-140%) skewX(-24deg);
        }
        .st-glass-pill:hover {
          transform: translateY(-2px);
          border-color: #EBD28C;
          background: linear-gradient(135deg, #8B1E24 0%, #4E1020 100%);
          color: #FFFFFF;
          box-shadow: 0 12px 26px rgba(139, 30, 36, 0.3);
        }
        .st-glass-pill:hover::after {
          animation: stSheenPass 0.78s ease;
        }

        .st-magnetic-cta {
          position: relative;
          overflow: hidden;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 12px 24px;
          border-radius: 999px;
          border: 1px solid #EBD28C;
          background: linear-gradient(135deg, #8B1E24 0%, #9F1239 46%, #1E3A5F 100%);
          background-size: 200% 200%;
          animation: stRoyalFlow 6s ease infinite;
          color: #FFFFFF;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 0.85px;
          text-transform: uppercase;
          cursor: pointer;
          font-family: inherit;
          box-shadow: 0 12px 28px rgba(139, 30, 36, 0.36), inset 0 1.5px 2px rgba(255,255,255,0.38);
          transition: all 0.32s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .st-magnetic-cta:hover:not(:disabled) {
          transform: translateY(-2px) scale(1.02);
          box-shadow: 0 16px 36px rgba(139, 30, 36, 0.46), 0 0 20px rgba(212, 175, 55, 0.24);
        }

        /* Top Capsule Header + Video-Style Left Rail Dock */
        .st-capsule-wrap {
          position: sticky;
          top: 12px;
          z-index: 30;
          padding: 12px 14px 0 14px;
          pointer-events: none;
          transform-origin: left center;
          transition: transform 0.6s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.42s ease;
        }
        @media (min-width: 1120px) {
          .st-capsule-wrap.is-docked {
            opacity: 0;
            transform: perspective(900px) translate3d(-135px, 115px, -56px) rotateZ(-6deg) scale(0.76);
            pointer-events: none;
          }
        }
        .st-capsule-nav {
          pointer-events: auto;
          max-width: 1360px;
          margin: 0 auto;
          padding: 8px 12px 8px 14px;
          border-radius: 999px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          background: ${isDarkMode ? 'rgba(9, 14, 30, 0.88)' : 'rgba(255, 253, 249, 0.94)'};
          backdrop-filter: blur(24px) saturate(190%);
          -webkit-backdrop-filter: blur(24px) saturate(190%);
          border: 1px solid rgba(212, 175, 55, 0.46);
          box-shadow: ${isDarkMode
            ? '0 18px 46px rgba(0, 0, 0, 0.56), inset 0 1px 1px rgba(255,255,255,0.14)'
            : '0 14px 36px rgba(30, 58, 95, 0.11), inset 0 1px 2px rgba(255,255,255,1)'};
        }

        .st-left-rail,
        .st-topright-dock {
          display: none;
        }

        @media (min-width: 1120px) {
          .st-left-rail {
            position: fixed !important;
            left: 16px !important;
            right: auto !important;
            top: 50% !important;
            bottom: auto !important;
            z-index: 35 !important;
            display: flex;
            flex-direction: column;
            gap: 7px;
            padding: 12px 10px;
            border-radius: 28px;
            background: ${isDarkMode ? 'rgba(9, 14, 30, 0.92)' : 'rgba(255, 253, 249, 0.96)'};
            backdrop-filter: blur(24px) saturate(190%);
            -webkit-backdrop-filter: blur(24px) saturate(190%);
            border: 1px solid rgba(212, 175, 55, 0.5);
            box-shadow: ${isDarkMode
              ? '0 22px 54px rgba(0, 0, 0, 0.6), inset 0 1px 1px rgba(255,255,255,0.14)'
              : '0 18px 44px rgba(30, 58, 95, 0.14), inset 0 1px 2px rgba(255,255,255,1)'};
            transform-origin: left center;
            transition: transform 0.6s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.42s ease, width 0.4s cubic-bezier(0.16, 1, 0.3, 1);
          }
          .st-topright-dock {
            position: fixed !important;
            top: 16px !important;
            right: 20px !important;
            left: auto !important;
            bottom: auto !important;
            z-index: 35 !important;
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 7px 10px;
            border-radius: 999px;
            background: ${isDarkMode ? 'rgba(9, 14, 30, 0.92)' : 'rgba(255, 253, 249, 0.96)'};
            backdrop-filter: blur(24px) saturate(190%);
            -webkit-backdrop-filter: blur(24px) saturate(190%);
            border: 1px solid rgba(212, 175, 55, 0.5);
            box-shadow: ${isDarkMode
              ? '0 18px 42px rgba(0, 0, 0, 0.56), inset 0 1px 1px rgba(255,255,255,0.14)'
              : '0 14px 36px rgba(30, 58, 95, 0.14), inset 0 1px 2px rgba(255,255,255,1)'};
            transition: transform 0.52s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.38s ease;
          }
        }

        .st-shell {
          position: relative;
          z-index: 5;
          max-width: 1360px;
          margin: 0 auto;
          padding: 18px 28px 48px 28px;
        }
        @media (min-width: 1120px) and (max-width: 1520px) {
          .st-shell {
            padding-left: 92px;
            padding-right: 28px;
          }
        }

        .st-pulse-strip {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          padding: 16px 22px;
          margin-bottom: 20px;
          border-radius: 24px;
          border: 1px solid ${hairline};
          background: ${isDarkMode
            ? 'linear-gradient(145deg, rgba(139, 30, 36, 0.22) 0%, rgba(15, 24, 50, 0.86) 55%, rgba(9, 14, 30, 0.92) 100%)'
            : 'linear-gradient(145deg, rgba(255, 253, 248, 0.96) 0%, rgba(246, 237, 224, 0.9) 55%, rgba(238, 242, 250, 0.88) 100%)'};
          backdrop-filter: blur(20px) saturate(160%);
          -webkit-backdrop-filter: blur(20px) saturate(160%);
          box-shadow: ${isDarkMode
            ? '0 18px 42px rgba(0, 0, 0, 0.38), inset 0 1px 1px rgba(255,255,255,0.14)'
            : '0 12px 32px rgba(30, 58, 95, 0.08), inset 0 1px 2px rgba(255,255,255,1)'};
        }

        .st-stats-row {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 18px;
        }

        .st-mobile-tabs {
          display: none;
          margin-bottom: 16px;
        }

        .sx2-root.st-awwwards .sx2-content {
          padding: 0 !important;
          margin: 0 !important;
          width: 100% !important;
          max-width: 100% !important;
          min-height: auto !important;
          background: transparent !important;
        }

        .sx2-root.st-awwwards.is-submissions-scroll {
          display: flex !important;
          flex-direction: column !important;
          overflow: hidden !important;
        }
        .sx2-root.st-awwwards.is-submissions-scroll .st-shell {
          display: flex;
          flex: 1 1 auto;
          flex-direction: column;
          min-height: 0;
          overflow: hidden;
        }
        .sx2-root.st-awwwards.is-submissions-scroll .st-mobile-tabs,
        .sx2-root.st-awwwards.is-submissions-scroll .st-pulse-strip {
          flex-shrink: 0;
        }
        .sx2-root.st-awwwards.is-submissions-scroll .sx2-content {
          display: flex;
          flex: 1 1 auto;
          flex-direction: column;
          min-height: 0 !important;
          overflow: hidden;
        }
        .sx2-root.st-awwwards.is-submissions-scroll .st-manuscript-workspace {
          flex: 1 1 auto;
          min-height: 0;
        }
        @media (max-width: 720px) {
          .sx2-root.st-awwwards.is-submissions-scroll .st-manuscript-split {
            grid-template-columns: minmax(0, 1fr) !important;
            grid-template-rows: minmax(140px, 38%) minmax(0, 1fr);
          }
          .sx2-root.st-awwwards.is-submissions-scroll .st-manuscript-list-scroll {
            border-right: 0 !important;
            border-bottom: 1px solid var(--sx-border);
          }
        }

        .sx2-root.st-awwwards .sx2-toast {
          border-radius: 18px !important;
          border: 1px solid rgba(212, 175, 55, 0.52) !important;
          border-left-width: 4px !important;
          border-left-style: solid !important;
          background: ${isDarkMode ? 'rgba(11, 18, 38, 0.94)' : 'rgba(255, 253, 248, 0.96)'} !important;
          color: ${textMain} !important;
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          box-shadow: 0 18px 40px rgba(0, 0, 0, 0.28) !important;
          animation: stWorkspaceIn 0.32s cubic-bezier(0.16, 1, 0.3, 1) both;
        }

        @media (max-width: 1119px) {
          .st-hide-md { display: none !important; }
          .st-mobile-tabs { display: block; }
        }

        @media (max-width: 720px) {
          .st-hide-sm { display: none !important; }
          .st-shell { padding: 14px 14px 36px 14px; }
          .st-capsule-wrap { top: 8px; padding: 8px 10px 0 10px; }
          .st-capsule-nav { padding: 7px 10px; gap: 7px; }
          .st-brand-wordmark { font-size: 16.5px; }
          .st-pulse-strip { padding: 14px 16px; gap: 12px; }
          .st-stats-row { gap: 14px; }
        }
        .st-capsule-nav {
          gap: 12px !important;
          max-width: min(1440px, calc(100vw - 24px)) !important;
          overflow: hidden !important;
        }
        .st-capsule-tabs-slot .st-tabs-scroll-outer {
          max-width: 100% !important;
          min-width: 0 !important;
          overflow-x: auto !important;
          overflow-y: hidden !important;
          scrollbar-width: none !important;
          -ms-overflow-style: none !important;
          -webkit-overflow-scrolling: touch;
        }
        .st-capsule-tabs-slot .st-tabs-scroll-outer::-webkit-scrollbar {
          display: none;
        }
        .st-capsule-tabs-slot button {
          white-space: nowrap !important;
          flex-shrink: 0 !important;
        }
      
        /* ===== Compact Bento Workspace Chrome ===== */
        .sx2-root.st-awwwards .st-shell {
          padding: 10px 18px 20px 18px !important;
        }
        .st-capsule-tabs-slot .st-tabs-scroll-outer {
          -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 14px, #000 calc(100% - 22px), transparent 100%);
          mask-image: linear-gradient(90deg, transparent 0, #000 14px, #000 calc(100% - 22px), transparent 100%);
        }

        .st-pulse-strip {
          padding: 7px 14px !important;
          margin-bottom: 8px !important;
          border-radius: 14px !important;
          gap: 10px !important;
          flex-wrap: nowrap !important;
          box-shadow: none !important;
        }
        .st-pulse-id {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
          flex: 1 1 auto;
        }
        .st-live-badge {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 2px 8px;
          border-radius: 999px;
          font-size: 9.5px;
          font-weight: 800;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          background: rgba(34, 197, 94, 0.14);
          color: #16A34A;
          border: 1px solid rgba(34, 197, 94, 0.3);
          white-space: nowrap;
          flex-shrink: 0;
        }
        .st-role-pill {
          display: inline-flex;
          align-items: center;
          padding: 2px 8px;
          border-radius: 999px;
          border: 1px solid ${isDarkMode ? 'rgba(212,175,55,0.28)' : 'rgba(139,30,36,0.18)'};
          background: ${isDarkMode ? 'rgba(212,175,55,0.08)' : 'rgba(139,30,36,0.05)'};
          color: ${isDarkMode ? '#EBD28C' : '#8B1E24'};
          font-size: 9.5px;
          font-weight: 800;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          white-space: nowrap;
          flex-shrink: 0;
        }
        .st-email-muted {
          font-size: 11px;
          color: ${textSub};
          font-weight: 500;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          min-width: 0;
        }
        .st-pulse-right {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-shrink: 0;
        }
        .st-pulse-mini-stats,
        .st-curated-inline,
        .st-pulse-actions {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          white-space: nowrap;
        }
        .st-mini-stat {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 10.5px;
          color: ${textSub};
          font-weight: 600;
        }
        .st-mini-stat strong {
          font-size: 12px;
          font-weight: 800;
          color: ${textMain};
          font-variant-numeric: tabular-nums;
        }
        .st-mini-sep {
          width: 1px;
          height: 14px;
          background: ${hairline};
        }
        .st-curated-inline {
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: ${textSub};
        }
        .st-curated-inline strong {
          font-size: 11.5px;
          font-variant-numeric: tabular-nums;
        }
        .st-curated-track {
          width: 48px;
          height: 4px;
          border-radius: 999px;
          background: ${isDarkMode ? 'rgba(255,255,255,0.12)' : 'rgba(139,30,36,0.12)'};
          overflow: hidden;
          display: inline-block;
        }
        .st-curated-fill {
          display: block;
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(90deg, #8B1E24, #D4AF37, #22C55E);
          transition: width 0.4s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .st-ghost-action {
          appearance: none;
          background: transparent;
          border: 1px solid transparent;
          border-radius: 8px;
          padding: 4px 8px;
          font-size: 11px;
          font-weight: 700;
          color: ${isDarkMode ? '#EBD28C' : '#8B1E24'};
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.16s ease, border-color 0.16s ease;
        }
        .st-ghost-action:hover {
          background: ${isDarkMode ? 'rgba(212,175,55,0.12)' : 'rgba(139,30,36,0.07)'};
          border-color: ${hairline};
        }
        .st-refresh-compact {
          padding: 5px 10px !important;
          font-size: 10.5px !important;
          gap: 5px !important;
        }

        /* Box-less inline SAM Tips strip */
        .st-sam-inline {
          margin: 0 2px 6px 2px !important;
          padding: 1px 0 !important;
          background: transparent !important;
          border: 0 !important;
          border-radius: 0 !important;
          box-shadow: none !important;
          flex-wrap: nowrap !important;
          overflow-x: auto !important;
          scrollbar-width: none !important;
        }
        .st-sam-inline::-webkit-scrollbar { display: none; }

        /* Compact 4-tile Bento KPI Grid */
        .st-bento-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px;
          margin: 0;
        }
        .st-bento-kpi-tile {
          appearance: none;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          height: 40px;
          padding: 0 13px;
          border-radius: 12px;
          border: 1px solid ${hairline};
          background: ${isDarkMode ? 'rgba(255,255,255,0.035)' : 'rgba(255,253,249,0.72)'};
          box-shadow: none;
          cursor: pointer;
          text-align: left;
          transition: border-color 0.16s ease, background 0.16s ease, transform 0.14s ease;
        }
        .st-bento-kpi-tile:hover {
          border-color: ${isDarkMode ? 'rgba(212,175,55,0.48)' : 'rgba(139,30,36,0.34)'};
          background: ${isDarkMode ? 'rgba(255,255,255,0.06)' : 'rgba(255,253,249,0.96)'};
        }
        .st-bento-kpi-tile.is-active {
          border-color: var(--sx-accent);
          background: ${isDarkMode ? 'rgba(212,175,55,0.12)' : 'rgba(139,30,36,0.065)'};
        }
        .st-bento-kpi-label {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.11em;
          text-transform: uppercase;
          color: var(--sx-muted);
          white-space: nowrap;
        }
        .st-bento-kpi-dot {
          width: 6px;
          height: 6px;
          border-radius: 999px;
          flex-shrink: 0;
        }
        .st-bento-kpi-val {
          font-family: 'Playfair Display', Georgia, serif;
          font-size: 19px;
          font-weight: 700;
          line-height: 1;
          font-variant-numeric: tabular-nums;
        }

        /* Single-line flat Bento Toolbar */
        .st-bento-toolbar {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: nowrap;
          overflow-x: auto;
          overflow-y: hidden;
          padding: 2px 0 7px 0;
          border-bottom: 1px solid ${hairline};
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .st-bento-toolbar::-webkit-scrollbar { display: none; }
        .sx2-root.st-awwwards .st-bento-toolbar .sx2-input,
        .sx2-root.st-awwwards .st-bento-toolbar .sx2-select,
        .sx2-root.st-awwwards .st-bento-toolbar .sx2-btn-ghost,
        .sx2-root.st-awwwards .st-bento-toolbar .sx2-btn-maroon {
          height: 32px !important;
          padding: 0 10px !important;
          font-size: 11.5px !important;
          border-radius: 9px !important;
          white-space: nowrap !important;
          flex-shrink: 0 !important;
          box-shadow: none !important;
          line-height: 30px !important;
        }
        .sx2-root.st-awwwards .st-bento-toolbar .sx2-input {
          flex: 1 1 155px !important;
          min-width: 135px !important;
          flex-shrink: 1 !important;
        }
        .sx2-root.st-awwwards .st-bento-toolbar .sx2-btn-ghost {
          background: transparent !important;
          border-color: ${hairline} !important;
        }
        .sx2-root.st-awwwards .st-bento-toolbar .sx2-btn-ghost:hover,
        .sx2-root.st-awwwards .st-bento-toolbar .sx2-btn-ghost.active-pill {
          background: ${isDarkMode ? 'rgba(212,175,55,0.14)' : 'rgba(139,30,36,0.08)'} !important;
          border-color: var(--sx-accent) !important;
        }

        @media (max-width: 960px) {
          .st-pulse-strip { flex-wrap: wrap !important; }
        }
        @media (max-width: 720px) {
          .st-bento-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .st-curated-inline { display: none; }
        }
      
        /* ===== Mobile Viewport Lock & Alignment ===== */
        .sx2-root.st-awwwards {
          width: 100% !important;
          max-width: 100% !important;
          box-sizing: border-box !important;
        }
        .sx2-root.st-awwwards .st-capsule-wrap {
          width: 100% !important;
          flex-shrink: 0 !important;
          box-sizing: border-box !important;
        }
        .sx2-root.st-awwwards .st-shell {
          width: 100% !important;
          max-width: 1360px !important;
          min-width: 0 !important;
          align-self: center !important;
          box-sizing: border-box !important;
        }
        .sx2-root.st-awwwards .st-mobile-tabs {
          width: 100% !important;
          max-width: 100% !important;
          min-width: 0 !important;
          overflow: hidden !important;
          margin-bottom: 8px !important;
          box-sizing: border-box !important;
        }
        .sx2-root.st-awwwards .st-mobile-tabs .st-tabs-scroll-outer {
          width: 100% !important;
          max-width: 100% !important;
          min-width: 0 !important;
          overflow-x: auto !important;
          overflow-y: hidden !important;
          scrollbar-width: none !important;
          -ms-overflow-style: none !important;
          -webkit-overflow-scrolling: touch;
          -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 22px), transparent 100%);
          mask-image: linear-gradient(90deg, #000 calc(100% - 22px), transparent 100%);
        }
        .sx2-root.st-awwwards .st-mobile-tabs .st-tabs-scroll-outer::-webkit-scrollbar {
          display: none;
        }
        .sx2-root.st-awwwards .st-mobile-tabs button {
          white-space: nowrap !important;
          flex-shrink: 0 !important;
        }
        .sx2-root.st-awwwards .st-pulse-strip,
        .sx2-root.st-awwwards .sx2-content,
        .sx2-root.st-awwwards .st-manuscript-workspace,
        .sx2-root.st-awwwards .st-sam-inline,
        .sx2-root.st-awwwards .st-bento-kpi-grid,
        .sx2-root.st-awwwards .st-bento-toolbar,
        .sx2-root.st-awwwards .st-manuscript-split {
          width: 100% !important;
          max-width: 100% !important;
          min-width: 0 !important;
          box-sizing: border-box !important;
        }
        .sx2-root.st-awwwards .st-manuscript-workspace > header {
          width: 100% !important;
          max-width: 100% !important;
          min-width: 0 !important;
          box-sizing: border-box !important;
          padding: 4px 0 8px 0 !important;
          gap: 8px !important;
        }
        .sx2-root.st-awwwards .st-bento-kpi-tile {
          width: 100% !important;
          min-width: 0 !important;
          box-sizing: border-box !important;
        }
        .sx2-root.st-awwwards .st-bento-toolbar {
          -webkit-overflow-scrolling: touch;
        }

        @media (max-width: 720px) {
          .sx2-root.st-awwwards .st-shell {
            padding: 8px 10px 10px 10px !important;
          }
          .sx2-root.st-awwwards .st-pulse-strip {
            padding: 7px 10px !important;
            gap: 6px !important;
            margin-bottom: 6px !important;
            flex-wrap: wrap !important;
          }
          .sx2-root.st-awwwards .st-pulse-id {
            flex: 1 1 100% !important;
            flex-wrap: wrap !important;
            gap: 6px !important;
          }
          .sx2-root.st-awwwards .st-pulse-right {
            width: 100% !important;
            flex-wrap: wrap !important;
            justify-content: space-between !important;
            gap: 6px !important;
          }
          .sx2-root.st-awwwards .st-pulse-actions {
            flex: 1 1 auto;
            justify-content: flex-start;
            flex-wrap: wrap;
            gap: 4px;
          }
          .sx2-root.st-awwwards .st-refresh-compact {
            margin-left: auto;
          }
          .sx2-root.st-awwwards .st-bento-kpi-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            gap: 6px !important;
          }
          .sx2-root.st-awwwards .st-bento-kpi-tile {
            height: 36px !important;
            padding: 0 10px !important;
            gap: 6px !important;
          }
          .sx2-root.st-awwwards .st-bento-kpi-label {
            font-size: 9px !important;
            letter-spacing: 0.06em !important;
            gap: 5px !important;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .sx2-root.st-awwwards .st-bento-kpi-val {
            font-size: 16.5px !important;
            flex-shrink: 0;
          }
          .sx2-root.st-awwwards .st-bento-toolbar .sx2-input {
            flex: 0 0 175px !important;
            min-width: 150px !important;
          }
          .sx2-root.st-awwwards.is-submissions-scroll .st-manuscript-split {
            grid-template-columns: minmax(0, 1fr) !important;
            grid-template-rows: minmax(150px, 46%) minmax(0, 1fr) !important;
          }
          .sx2-root.st-awwwards.is-submissions-scroll .st-manuscript-list-scroll {
            padding: 8px 0 14px 0 !important;
            width: 100% !important;
            box-sizing: border-box !important;
          }
          .sx2-root.st-awwwards.is-submissions-scroll .st-manuscript-list-scroll > div {
            max-width: 100%;
            box-sizing: border-box;
          }
          .sx2-root.st-awwwards.is-submissions-scroll .st-manuscript-split > div:nth-child(2) {
            padding: 12px 2px 84px 2px !important;
            width: 100% !important;
            min-width: 0 !important;
            box-sizing: border-box !important;
          }
          .sx2-root.st-awwwards.is-submissions-scroll .st-manuscript-split > div:nth-child(2) > div[style*="70px"] {
            padding: 28px 16px !important;
          }
        }
      `}</style>

      {/* Cinematic Radial Theme Curtain */}
      {themePulseKey > 0 && (
        <div
          key={themePulseKey}
          aria-hidden="true"
          className="st-theme-curtain no-print"
          style={{
            background:
              themePulseTarget === 'espresso'
                ? 'radial-gradient(circle at top right, rgba(7, 11, 25, 0.95) 0%, rgba(139, 30, 36, 0.34) 55%, rgba(7, 11, 25, 0.86) 100%)'
                : 'radial-gradient(circle at top right, rgba(250, 249, 245, 0.95) 0%, rgba(212, 175, 55, 0.32) 55%, rgba(250, 249, 245, 0.86) 100%)',
          }}
        />
      )}

      {/* Top Glowing Scroll Progress Thread */}
      <div
        aria-hidden="true"
        className="no-print"
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          height: '3px',
          width: `${scrollProgress}%`,
          background: 'linear-gradient(90deg, #8B1E24 0%, #D4AF37 55%, #1E3A5F 100%)',
          boxShadow: '0 0 14px rgba(212, 175, 55, 0.8)',
          zIndex: 48,
          transition: 'width 0.1s linear',
        }}
      />

      {/* Subtle Ambient Royal Auroras */}
      <div
        aria-hidden="true"
        className="no-print"
        style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 0, overflow: 'hidden' }}
      >
        <div
          style={{
            position: 'absolute',
            top: '-180px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '900px',
            height: '460px',
            borderRadius: '50%',
            background: isDarkMode
              ? 'radial-gradient(circle, rgba(139,30,36,0.28) 0%, rgba(30,58,95,0.22) 48%, transparent 74%)'
              : 'radial-gradient(circle, rgba(212,175,55,0.18) 0%, rgba(139,30,36,0.08) 48%, transparent 74%)',
            filter: 'blur(85px)',
          }}
        />
      </div>
    </>
  );

  // =========================================================================
  // AUTH CHECK LOADING SCREEN
  // =========================================================================
  if (!authChecked) {
    return (
      <div className="sx2-root st-awwwards sx2-center" data-theme={theme}>
        {sharedStyles}
        <div className="sx2-paper-grain no-print" />
        <div
          className="st-luxury-sheet"
          style={{
            position: 'relative',
            zIndex: 6,
            padding: '26px 34px',
            borderRadius: '24px',
            border: `1px solid ${hairline}`,
            background: isDarkMode ? 'rgba(13, 20, 42, 0.88)' : 'rgba(255, 253, 249, 0.94)',
            textAlign: 'center',
          }}
        >
          <div style={{ fontFamily: "'Noto Serif Devanagari', 'Playfair Display', serif", fontSize: '22px', fontWeight: 700, color: isDarkMode ? '#EBD28C' : '#8B1E24' }}>
            Opening संRACHNA Editorial Studio...
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // LUXURY GLASS EDITORIAL SIGN-IN SCREEN
  // =========================================================================
  if (!userEmail) {
    return (
      <div
        ref={rootRef}
        onMouseMove={handleMouseMove}
        className="sx2-root st-awwwards sx2-center"
        data-theme={theme}
      >
        {sharedStyles}
        <div className="sx2-paper-grain no-print" />
        <div className="sx2-spotlight no-print" />

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle Studio Theme"
          className="st-glass-pill no-print"
          style={{
            position: 'fixed',
            top: '18px',
            right: '18px',
            width: '40px',
            height: '40px',
            padding: 0,
            zIndex: 40,
          }}
          title={isDarkMode ? 'Switch to Parchment Light' : 'Switch to Royal Dark'}
        >
          <StudioThemeIcon isDark={isDarkMode} maskId="st-moon-login" />
        </button>

        <div
          aria-hidden="true"
          className="no-print"
          style={{
            position: 'fixed',
            top: '50%',
            left: '50%',
            width: 'min(540px, 92vw)',
            height: 'min(540px, 92vw)',
            borderRadius: '50%',
            border: `1px dashed ${isDarkMode ? 'rgba(212, 175, 55, 0.18)' : 'rgba(139, 30, 36, 0.15)'}`,
            pointerEvents: 'none',
            zIndex: 2,
            animation: 'stZeroOrbit 48s linear infinite',
          }}
        >
          <span
            style={{
              position: 'absolute',
              top: '-5px',
              left: '50%',
              width: '10px',
              height: '10px',
              borderRadius: '50%',
              background: '#D4AF37',
              boxShadow: '0 0 18px #D4AF37',
            }}
          />
        </div>

        <div
          className="sx2-panel st-luxury-sheet"
          style={{
            width: '100%',
            maxWidth: '440px',
            textAlign: 'center',
            padding: '36px 32px',
            position: 'relative',
            zIndex: 6,
            border: '1px solid rgba(212, 175, 55, 0.52)',
          }}
        >
          <div style={{ position: 'relative', zIndex: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <img
                src="/gec-logo.png"
                alt="GEC Godda"
                style={{
                  width: '50px',
                  height: '50px',
                  borderRadius: '50%',
                  objectFit: 'contain',
                  backgroundColor: '#FFFFFF',
                  padding: '4px',
                  border: '1px solid rgba(212, 175, 55, 0.55)',
                }}
              />
              <div style={{ width: '1.5px', height: '34px', background: 'rgba(212, 175, 55, 0.45)' }} />
              <img
                src="/sanrachna-official-logo.png"
                alt="संRACHNA"
                style={{
                  width: '50px',
                  height: '50px',
                  borderRadius: '50%',
                  objectFit: 'contain',
                  backgroundColor: '#FFFFFF',
                  padding: '5px',
                  border: '1px solid rgba(212, 175, 55, 0.72)',
                }}
              />
            </div>

            <span
              style={{
                display: 'inline-block',
                fontSize: '10.5px',
                fontWeight: 800,
                letterSpacing: '1.6px',
                textTransform: 'uppercase',
                color: '#D4AF37',
                marginBottom: '6px',
              }}
            >
              GOVERNMENT ENGINEERING COLLEGE, GODDA
            </span>

            <h1
              style={{
                fontFamily: "'Noto Serif Devanagari', 'Cormorant Garamond', 'Playfair Display', serif",
                fontSize: '30px',
                fontWeight: 700,
                lineHeight: 1.24,
                margin: '0 0 6px 0',
                color: textMain,
              }}
            >
              <span style={{ color: isDarkMode ? '#EBD28C' : '#8B1E24' }}>संRACHNA</span> Editorial Studio
            </h1>

            <p style={{ margin: '0 0 22px 0', fontSize: '13.5px', color: textSub }}>
              Editorial &amp; Review Board Sign-In
            </p>

            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input
                type="email"
                required
                className="sx2-input"
                placeholder="Editorial Email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                style={{ padding: '12px 14px', fontSize: '14px' }}
              />
              <div style={{ position: 'relative', width: '100%' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  className="sx2-input"
                  placeholder="Password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '12px 52px 12px 14px', fontSize: '14px' }}
                />
                <button
                  type="button"
                  className={`st-password-eye${showPassword ? ' is-visible' : ''}`}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                  data-theme-eye={isDarkMode ? 'dark' : 'light'}
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                    <path
                      className="st-eye-contour"
                      d="M3.2 12s3.3-5 8.8-5 8.8 5 8.8 5-3.3 5-8.8 5-8.8-5-8.8-5Z"
                    />
                    <circle className="st-eye-pupil" cx="12" cy="12" r="2.45" />
                    <line className="st-eye-slash" x1="4.2" y1="19" x2="19.8" y2="5" />
                  </svg>
                </button>
              </div>
              {loginError && (
                <div
                  style={{
                    color: '#E11D48',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    padding: '8px 12px',
                    borderRadius: '10px',
                    background: 'rgba(225, 29, 72, 0.1)',
                    border: '1px solid rgba(225, 29, 72, 0.3)',
                  }}
                >
                  {loginError}
                </div>
              )}
              <button
                type="submit"
                className="st-magnetic-cta"
                disabled={loginLoading}
                style={{ width: '100%', padding: '13px 20px', marginTop: '4px' }}
              >
                {loginLoading ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                    <span className="st-login-spinner" aria-hidden="true" />
                    Signing in...
                  </span>
                ) : 'Enter Studio →'}
              </button>
              <button
                type="button"
                className="st-glass-pill"
                onClick={handleExit}
                style={{ width: '100%', padding: '11px 18px' }}
              >
                <ArrowLeft size={14} />
                <span>Back to Website</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN AUTHENTICATED EDITORIAL STUDIO
  // =========================================================================
  return (
    <div
      ref={rootRef}
      onMouseMove={handleMouseMove}
      className={`sx2-root st-awwwards ${activeTab === 'submissions' ? 'is-submissions-scroll' : ''}`}
      data-theme={theme}
    >
      {sharedStyles}
      <div className="sx2-paper-grain no-print" />
      <div className="sx2-spotlight no-print" />

      {/* DESKTOP LEFT-SHIFT VERTICAL CAPSULE RAIL */}
      <aside
        className="st-left-rail no-print"
        onMouseEnter={() => setRailHovered(true)}
        onMouseLeave={() => setRailHovered(false)}
        style={{
          width: railHovered ? '216px' : '62px',
          opacity: isDocked ? 1 : 0,
          transform: isDocked
            ? 'translate3d(0, -50%, 0) scale(1)'
            : 'translate3d(34px, -72%, 0) scale(0.84)',
          pointerEvents: isDocked ? 'auto' : 'none',
        }}
      >
        <button
          type="button"
          onClick={handleExit}
          title="Exit to Main Website"
          className={isDocked ? 'st-rail-item-docked' : ''}
          style={{
            animationDelay: '0ms',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '6px',
            borderRadius: '18px',
            border: `1px solid ${hairline}`,
            background: isDarkMode ? 'rgba(255,255,255,0.05)' : 'rgba(139,30,36,0.05)',
            color: textMain,
            cursor: 'pointer',
            overflow: 'hidden',
            fontFamily: 'inherit',
            transition: 'all 0.28s ease',
          }}
        >
          <img
            src="/sanrachna-official-logo.png"
            alt="संRACHNA"
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '50%',
              objectFit: 'contain',
              backgroundColor: '#FFFFFF',
              padding: '3px',
              border: '1px solid rgba(212, 175, 55, 0.72)',
              flexShrink: 0,
            }}
          />
          <div
            style={{
              opacity: railHovered ? 1 : 0,
              transform: railHovered ? 'translateX(0)' : 'translateX(-8px)',
              transition: 'opacity 0.25s ease, transform 0.3s ease',
              whiteSpace: 'nowrap',
              textAlign: 'left',
            }}
          >
            <div style={{ fontFamily: "'Noto Serif Devanagari', serif", fontSize: '13px', fontWeight: 700, color: isDarkMode ? '#EBD28C' : '#8B1E24', lineHeight: 1.15 }}>
              संRACHNA
            </div>
            <div style={{ fontSize: '10px', fontWeight: 700, color: textSub }}>← Exit Studio</div>
          </div>
        </button>

        <div style={{ height: '1px', background: hairline, margin: '2px 4px' }} />

        {navItems.map((item, idx) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={`${item.id}-${isDocked ? 'docked' : 'top'}`}
              type="button"
              onClick={() => setActiveTab(item.id)}
              title={item.label}
              className={`${isDocked ? 'st-rail-item-docked' : ''} ${isActive ? 'st-rail-btn-active' : ''}`}
              style={{
                animationDelay: `${(idx + 1) * 60}ms`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                padding: '10px',
                borderRadius: '16px',
                border: isActive ? '1px solid rgba(212, 175, 55, 0.78)' : '1px solid transparent',
                background: isActive
                  ? 'linear-gradient(135deg, #8B1E24 0%, #5A1220 55%, #1E3A5F 100%)'
                  : 'transparent',
                color: isActive ? '#FAF9F5' : textSub,
                cursor: 'pointer',
                overflow: 'hidden',
                fontFamily: 'inherit',
                transition: 'background 0.28s ease, color 0.25s ease, border-color 0.28s ease',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '11px', minWidth: 0 }}>
                <span className={isActive ? 'st-icon-pulse' : ''} style={{ display: 'inline-flex', flexShrink: 0 }}>
                  <Icon size={18} />
                </span>
                <span
                  style={{
                    fontSize: '12.5px',
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    opacity: railHovered ? 1 : 0,
                    transform: railHovered ? 'translateX(0)' : 'translateX(-8px)',
                    transition: 'opacity 0.25s ease, transform 0.3s ease',
                  }}
                >
                  {item.label}
                </span>
              </span>

              {railHovered && typeof item.badge === 'number' && (
                <span
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 800,
                    fontVariantNumeric: 'tabular-nums',
                    padding: '1px 7px',
                    borderRadius: '999px',
                    background: isActive ? 'rgba(212, 175, 55, 0.25)' : 'rgba(212, 175, 55, 0.14)',
                    color: isActive ? '#F5E6B8' : '#D4AF37',
                    flexShrink: 0,
                  }}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        <div style={{ height: '1px', background: hairline, margin: '2px 4px' }} />

        <div style={{ padding: '4px 6px 2px 6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ flex: 1, height: '4px', borderRadius: '999px', background: isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(139,30,36,0.12)', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${sessionPct}%`,
                  background: 'linear-gradient(90deg, #8B1E24, #D4AF37)',
                  borderRadius: '999px',
                  transition: 'width 0.45s cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              />
            </div>
            {railHovered && (
              <span style={{ fontSize: '10px', fontWeight: 800, color: '#D4AF37', fontVariantNumeric: 'tabular-nums' }}>
                {reviewedInSession} done
              </span>
            )}
          </div>
        </div>
      </aside>

      {/* DESKTOP PERSISTENT TOP-RIGHT ACTION DOCK */}
      <div
        className="st-topright-dock no-print"
        style={{
          opacity: isDocked ? 1 : 0,
          transform: isDocked ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(20px, -16px, 0) scale(0.92)',
          pointerEvents: isDocked ? 'auto' : 'none',
        }}
      >
        <button
          type="button"
          onClick={() => setCmdOpen(true)}
          className="st-glass-pill"
          style={{ padding: '8px 13px', fontSize: '11px' }}
          title="Open Quick Command (Ctrl+K)"
        >
          <Command size={13} />
          <span>Ctrl+K</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle Theme"
          className="st-glass-pill"
          style={{ width: '36px', height: '36px', padding: 0 }}
          title={isDarkMode ? 'Switch to Parchment Light' : 'Switch to Royal Dark'}
        >
          <StudioThemeIcon isDark={isDarkMode} maskId="st-moon-dock" />
        </button>

        <button
          type="button"
          onClick={() => supabase.auth.signOut()}
          className="st-glass-pill"
          style={{ width: '36px', height: '36px', padding: 0 }}
          title="Sign Out"
          aria-label="Sign Out"
        >
          <LogOut size={14} />
        </button>
      </div>

      {/* TOP FLOATING CAPSULE HEADER */}
      <div className={`st-capsule-wrap no-print ${isDocked ? 'is-docked' : ''}`}>
        <header className="st-capsule-nav">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flexShrink: 0 }}>
            <button
              type="button"
              onClick={handleExit}
              className="st-glass-pill"
              style={{ padding: '7px 12px', fontSize: '11px', flexShrink: 0 }}
              title="Exit to Website"
            >
              <ArrowLeft size={14} />
              <span className="st-hide-sm">Site</span>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
              <img
                src="/sanrachna-official-logo.png"
                alt="संRACHNA"
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  objectFit: 'contain',
                  backgroundColor: '#FFFFFF',
                  padding: '3px',
                  border: '1px solid rgba(212, 175, 55, 0.72)',
                  flexShrink: 0,
                }}
              />
              <div style={{ lineHeight: 1.1, minWidth: 0 }}>
                <div className="st-brand-wordmark">संRACHNA</div>
                <div
                  className="st-hide-sm"
                  style={{
                    fontSize: '9.5px',
                    fontWeight: 800,
                    letterSpacing: '1.4px',
                    textTransform: 'uppercase',
                    color: '#D4AF37',
                  }}
                >
                  {permissions.studioTitle}
                </div>
              </div>
            </div>
          </div>

          <div className="st-hide-md st-capsule-tabs-slot" style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', display: 'flex', justifyContent: 'center' }}>
            <StudioSlidingPillTabs
              compact
              isDarkMode={isDarkMode}
              activeId={activeTab}
              onSelect={setActiveTab}
              items={navItems}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="st-glass-pill st-hide-sm"
              style={{ padding: '7px 12px', fontSize: '11px' }}
              title="Quick Command (Ctrl+K)"
            >
              <Command size={13} />
              <span>Ctrl+K</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle Theme"
              className="st-glass-pill"
              style={{ width: '36px', height: '36px', padding: 0 }}
              title={isDarkMode ? 'Switch to Parchment Light' : 'Switch to Royal Dark'}
            >
              <StudioThemeIcon isDark={isDarkMode} maskId="st-moon-top" />
            </button>

            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="st-glass-pill"
              style={{ padding: '7px 12px', fontSize: '11px' }}
              title="Sign Out"
            >
              <LogOut size={13} />
              <span className="st-hide-sm">Sign Out</span>
            </button>
          </div>
        </header>
      </div>

      {/* STUDIO SHELL */}
      <div className="st-shell">
        <div className="st-mobile-tabs no-print">
          <StudioSlidingPillTabs
            isDarkMode={isDarkMode}
            activeId={activeTab}
            onSelect={setActiveTab}
            items={navItems}
          />
        </div>

        <section className="st-pulse-strip no-print">
          <div className="st-pulse-id">
            <span className="st-live-badge">
              <span className="st-live-dot" />
              <span>Live</span>
            </span>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '11.5px',
                fontWeight: 700,
                color: isDarkMode ? '#EBD28C' : '#8B1E24',
                whiteSpace: 'nowrap',
              }}
            >
              <Sparkles size={12} />
              <span>{'Edition I \u2022 The Zero (\u0936\u0942\u0928\u094D\u092F)'}</span>
            </span>
            <span className="st-role-pill">{permissions.displayLabel}</span>
            <span className="st-email-muted st-hide-sm" title={userEmail}>
              {userEmail}
            </span>
          </div>

          <div className="st-pulse-right">
            {activeTab !== 'submissions' && (
              <div className="st-pulse-mini-stats">
                <span className="st-mini-stat">
                  <Inbox size={12} color="#D4AF37" />
                  <span>Total</span>
                  <strong>{submissions.length}</strong>
                </span>
                <span className="st-mini-sep" />
                <span className="st-mini-stat">
                  <Clock size={12} color="#E11D48" />
                  <span>Pending</span>
                  <strong style={{ color: isDarkMode ? '#FDA4AF' : '#9F1239' }}>{pendingCount}</strong>
                </span>
                <span className="st-mini-sep" />
              </div>
            )}

            <div className="st-curated-inline" title={`Session progress: ${sessionPct}%`}>
              <CheckCircle2 size={12} color="#22C55E" />
              <span>Curated</span>
              <strong style={{ color: '#22C55E' }}>{reviewedInSession}</strong>
              <span className="st-curated-track">
                <span className="st-curated-fill" style={{ width: `${sessionPct}%` }} />
              </span>
            </div>

            <div className="st-pulse-actions">
              <button
                type="button"
                onClick={() => void copyShareLink('/submit')}
                className="st-ghost-action"
                title="Copy public submission route"
              >
                /submit
              </button>
              <button
                type="button"
                onClick={() => void copyShareLink('/track')}
                className="st-ghost-action"
                title="Copy public tracking route"
              >
                /track
              </button>
              <button
                type="button"
                onClick={fetchSubmissions}
                className="st-glass-pill st-refresh-compact"
                title="Refresh Submissions"
              >
                <RefreshCw size={12} className={loadingSub ? 'st-spin' : ''} />
                <span className="st-hide-sm">{loadingSub ? 'Syncing' : 'Refresh'}</span>
              </button>
            </div>
          </div>
        </section>

        <main key={activeTab} className="sx2-content st-workspace-enter">
          <SamSuggestions
            variant="studio"
            role={editorialRole}
            pendingCount={
              activeSubmissions.filter((s) => (s.status || '').toLowerCase() === 'pending').length
            }
            activeTab={activeTab}
            className="st-sam-inline"
          />
          {loadingSub && submissions.length === 0 ? (
            <div style={{ flex: 1, minHeight: 0, padding: '28px 30px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="st-skeleton-shimmer" style={{ width: '220px', height: '28px' }} />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '12px', maxWidth: '760px' }}>
                {[0, 1, 2].map((item) => (
                  <div key={item} className="st-skeleton-shimmer" style={{ height: '88px' }} />
                ))}
              </div>
              <div className="st-skeleton-shimmer" style={{ height: '220px', maxWidth: '980px' }} />
            </div>
          ) : activeTab === 'submissions' ? (
            <ManuscriptWorkspace
              submissions={activeSubmissions}
              loading={loadingSub}
              error={subError}
              selectedRef={selectedRef}
              onSelectRef={setSelectedRef}
              metaMap={metaMap}
              onUpdateMeta={updateMeta}
              onUpdateEditorialScores={updateEditorialScores}
              onTogglePrepressChecklist={togglePrepressChecklist}
              canDeleteSubmissions={permissions.canDeleteSubmissions}
              canEditSubmissions={permissions.canEditSubmissions}
              canPrintCertificates={permissions.canPrintCertificates}
              onSaveSubmission={handleSaveSubmission}
              onDeleteSubmission={handleDeleteSubmission}
              onBulkStatusChange={handleBulkStatusChange}
              onRefresh={fetchSubmissions}
              onOpenPrint={(m) => setPrintMode(m)}
              blindReviewGlobal={blindReviewMode}
              canOverrideBlindReview={permissions.canManageSystemControls || editorialRole === 'chief_editor'}
              defaultCategoryFilter={permissions.defaultCategoryFilter}
              onOpenWorkbench={(refId) => setWorkbenchRefId(refId)}
              avgScoreMap={avgScoreMap}
              commentCountMap={commentCountMap}
              canExportPrintPack={permissions.canExportPrintPack}
              onOpenPrintPack={() => setPrintPackOpen(true)}
            />
          ) : activeTab === 'analytics' && permissions.canViewAnalytics ? (
            <AnalyticsDashboard
              submissions={activeSubmissions}
              waitlistEntries={waitlistEntries}
              boardMembers={boardMembers}
              editions={magazineEditions}
            />
          ) : activeTab === 'creative' && permissions.canAccessCreativeStudio ? (
            <CreativeStudioWorkspace
              submissions={activeSubmissions}
              initialRefId={selectedRef}
              isBlindViewer={
                blindReviewMode &&
                !(permissions.canManageSystemControls || editorialRole === 'chief_editor')
              }
              canSave={permissions.canUpdateSubmissionStatus}
              onNotify={handleWorkbenchNotify}
            />
          ) : activeTab === 'recycle_bin' && permissions.canAccessRecycleBin ? (
            <RecycleBinViewer
              trashedSubmissions={trashedSubmissions}
              softDeleteColumnsReady={softDeleteColumnsReady}
              blindReviewGlobal={blindReviewMode}
              canPermanentlyDelete={permissions.canPermanentDelete}
              onRestore={handleRestoreSubmission}
              onPermanentDelete={handlePermanentlyDeleteSubmission}
            />
          ) : activeTab === 'audit_log' && permissions.canViewAuditLog ? (
            <AuditLogViewer />
          ) : activeTab === 'waitlist' && permissions.canViewWaitlist ? (
            <WaitlistViewer
              entries={waitlistEntries}
              loading={waitlistLoading}
              error={waitlistError}
              canDelete={permissions.canDeleteWaitlist}
              deletingKey={waitlistDeletingKey}
              onRefresh={fetchWaitlist}
              onDeleteEntry={handleDeleteWaitlistEntry}
            />
          ) : activeTab === 'board' && permissions.canManageBoardCms ? (
            <EditorialBoardManager
              members={boardMembers}
              loading={boardLoading}
              error={boardError}
              canManage={permissions.canManageCms}
              onRefresh={fetchBoardMembers}
              onCreateMember={handleCreateBoardMember}
              onUpdateMember={handleUpdateBoardMember}
              onDeleteMember={handleDeleteBoardMember}
              onSwapOrder={handleSwapBoardOrder}
              onImportFallback={handleImportFallbackBoard}
              onNotify={pushToast}
            />
          ) : activeTab === 'editions' && permissions.canManageEditions ? (
            <EditionsManager
              editions={magazineEditions}
              loading={editionsLoading}
              error={editionsError}
              canManage={permissions.canManageCms}
              onRefresh={fetchMagazineEditions}
              onCreateEdition={handleCreateEdition}
              onUpdateEdition={handleUpdateEdition}
              onDeleteEdition={handleDeleteEdition}
              onSwapOrder={handleSwapEditionOrder}
              onSeedEditionOne={handleSeedEditionOne}
              onPdfUploaded={handleEditionsCmsPdfUploaded}
              onNotify={pushToast}
            />
          ) : activeTab === 'toc' ||
            activeTab === 'announcements' ||
            (activeTab === 'controls' && permissions.canManageSystemControls) ? (
            <>
              <IssuePlannerAndBroadcast
                activeTab={activeTab}
                submissions={activeSubmissions}
                metaMap={metaMap}
                onUpdateMeta={updateMeta}
                announcements={announcements}
                onSaveAnnouncement={handleSaveAnnouncement}
                onToggleAnnouncement={handleToggleAnnouncement}
                onDeleteAnnouncement={handleDeleteAnnouncement}
                submissionsClosed={submissionsClosed}
                onChangeSubmissionsClosed={setSubmissionsClosed}
                guidelinesUrl={safeGuidelinesUrl}
                onChangeGuidelinesUrl={setGuidelinesUrl}
                templateUrl={safeTemplateUrl}
                onChangeTemplateUrl={setTemplateUrl}
                onSavePortalControls={handleSavePortalControls}
                canManageAnnouncements={permissions.canManageAnnouncements}
                canManageControls={permissions.canManageControls}
                canManageRoles={permissions.canManageRoles}
                canAccessSecretPage={permissions.canAccessSecretPage}
                currentUserEmail={userEmail}
                secretPageEnabled={secretPageEnabled}
                secretPageSaving={secretPageSaving}
                onToggleSecretPage={(enabled) => void handleToggleSecretPage(enabled)}
                submissionDeadline={submissionDeadline}
                submissionClosedNote={submissionClosedNote}
                onSaveSubmissionSchedule={handleSaveSubmissionSchedule}
                publicCertificatesEnabled={publicCertificatesEnabled}
                publicCertificatesSaving={publicCertificatesSaving}
                onTogglePublicCertificates={(enabled) => void handleTogglePublicCertificates(enabled)}
                maintenanceMode={maintenanceMode}
                maintenanceTitle={maintenanceTitle}
                maintenanceMessage={maintenanceMessage}
                maintenanceEta={maintenanceEta}
                maintenanceSaving={maintenanceSaving}
                maintenanceColumnsReady={maintenanceColumnsReady}
                onToggleMaintenanceMode={handleToggleMaintenanceMode}
                onSaveMaintenanceCopy={handleSaveMaintenanceCopy}
                onNotify={pushToast}
              />
              {activeTab === 'controls' && permissions.canManageControls && (
                <BlindAndBackupControls
                  blindReviewMode={blindReviewMode}
                  blindReviewSaving={blindReviewSaving}
                  blindReviewColumnsReady={blindReviewColumnsReady}
                  currentUserEmail={userEmail}
                  onToggleBlindReviewMode={handleToggleBlindReviewMode}
                  onBackupComplete={handleBackupComplete}
                />
              )}
              {activeTab === 'controls' && (
                <section className="sx2-panel st-luxury-sheet editions-admin-panel">
                  <div className="editions-admin-panel-heading">
                    <div>
                      <span className="editions-admin-eyebrow">PUBLIC ARCHIVE</span>
                      <h2>Digital Edition • Volume 01</h2>
                      <p>Set the reader PDF and publish state for the /editions page.</p>
                    </div>
                    <button
                      type="button"
                      className={`editions-admin-publish ${editionPublished ? 'is-published' : ''}`}
                      aria-pressed={editionPublished}
                      disabled={editionSettingsSaving}
                      onClick={() => void handleSaveEditionSettings(!editionPublished)}
                    >
                      <span className="editions-admin-switch" aria-hidden="true"><i /></span>
                      {editionSettingsSaving ? 'Saving…' : editionPublished ? 'Published' : 'Publish edition'}
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '16px' }}>
                    <StudioMediaUpload
                      kind="pdf"
                      label="Reader PDF"
                      badge="Required to publish • Max 50 MB"
                      value={editionPdfUrl}
                      onChange={setEditionPdfUrl}
                      bucket="edition-pdfs"
                      folder="editions"
                      filePrefix="edition-01"
                      placeholder="https://… or upload a .pdf file (max 50 MB)"
                      hint='Click "Save edition details" or "Publish edition" to apply.'
                      canUpload={permissions.canManageSystemControls}
                      onNotify={pushToast}
                      onUploaded={(info) => {
                        audit(
                          'edition.pdf_uploaded',
                          'edition',
                          `Uploaded Volume 01 PDF (${info.fileName}, ${formatFileSizeMb(info.sizeBytes)})`,
                          'edition-01',
                          { bucket: EDITION_PDF_BUCKET, path: info.path, size_bytes: info.sizeBytes }
                        );
                      }}
                    />
                    <StudioMediaUpload
                      kind="image"
                      label="Edition Cover Image"
                      badge="Optional • Portrait Preview"
                      value={editionCoverUrl}
                      onChange={setEditionCoverUrl}
                      bucket="sanrachna-uploads"
                      folder="covers"
                      filePrefix="edition-01-cover"
                      previewShape="cover"
                      placeholder="https://… or /the-zero-poster.jpeg"
                      hint='Click "Save edition details" to apply cover image.'
                      canUpload={permissions.canManageSystemControls}
                      onNotify={pushToast}
                      onUploaded={(info) => {
                        audit(
                          'edition.saved',
                          'edition',
                          `Uploaded Volume 01 cover (${info.fileName}, ${formatFileSizeMb(info.sizeBytes)})`,
                          'edition-01',
                          { bucket: 'sanrachna-uploads', path: info.path, size_bytes: info.sizeBytes }
                        );
                      }}
                    />
                    <div className="editions-admin-fields" style={{ marginTop: 0 }}>
                      <label className="editions-admin-page-count">
                        <span>Page count <b>Optional</b></span>
                        <input
                          type="number"
                          min="1"
                          max="10000"
                          step="1"
                          className="sx2-input"
                          value={editionPageCount}
                          onChange={(event) => setEditionPageCount(event.target.value)}
                          placeholder="e.g. 64"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="editions-admin-panel-footer">
                    <p>Only HTTPS, HTTP, and root-relative URLs are accepted. Changes take effect on the public archive.</p>
                    <button
                      type="button"
                      className="st-glass-pill"
                      disabled={editionSettingsSaving}
                      onClick={() => void handleSaveEditionSettings(editionPublished)}
                    >
                      {editionSettingsSaving ? 'Saving…' : 'Save edition details'}
                    </button>
                  </div>
                </section>
              )}
            </>
          ) : null}
        </main>
      </div>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        submissions={activeSubmissions}
        onSelectSubmission={setSelectedRef}
        onSwitchTab={setActiveTab}
        onToggleTheme={toggleTheme}
        onOpenPrint={setPrintMode}
        selectedRef={selectedRef}
        canManageControls={permissions.canManageControls}
        canPrintCertificates={permissions.canPrintCertificates}
        allowedTabs={permissions.allowedTabs}
      />

      <ProReviewWorkbench
        open={Boolean(workbenchRefId)}
        submissions={activeSubmissions}
        activeReferenceId={workbenchRefId}
        onSelectReferenceId={(refId) => {
          setWorkbenchRefId(refId);
          setSelectedRef(refId);
        }}
        onClose={() => setWorkbenchRefId(null)}
        isBlindViewer={
          blindReviewMode &&
          !(permissions.canManageSystemControls || editorialRole === 'chief_editor')
        }
        canEditSubmissions={permissions.canEditSubmissions}
        onSaveSubmission={handleSaveSubmission}
        onSaveEditorialEdit={handleSaveEditorialEdit}
        onNotify={handleWorkbenchNotify}
        currentUserEmail={userEmail || ''}
        currentUserRole={editorialRole}
        scoresBySubKey={scoresBySubKey}
        commentsBySubKey={commentsBySubKey}
        onScoreSaved={handleScoreSaved}
        onCommentAdded={handleCommentAdded}
      />

      <PrintPackModal
        open={printPackOpen}
        onClose={() => setPrintPackOpen(false)}
        submissions={activeSubmissions}
        avgScoreMap={avgScoreMap}
        isBlindViewer={
          blindReviewMode &&
          !(permissions.canManageSystemControls || editorialRole === 'chief_editor')
        }
        onAuditExport={(count, filterMode) =>
          audit('print_pack.exported', 'backup', `Exported Print Pack (${count} works, filter: ${filterMode})`)
        }
        onNotify={handleWorkbenchNotify}
      />

      {toasts.length > 0 && (
        <div className="sx2-toast-stack no-print" role="region" aria-live="polite" aria-label="Studio notifications">
          {toasts.map((t) => {
            const accentColor =
              t.tone === 'emerald'
                ? '#15803D'
                : t.tone === 'maroon'
                  ? '#8B1E24'
                  : '#C8A24A';
            return (
              <div
                key={t.id}
                className="sx2-toast"
                style={{ borderLeftColor: accentColor }}
              >
                <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', minWidth: 0 }}>
                  {t.tone === 'emerald' ? (
                    <CheckCircle2 size={16} style={{ color: '#15803D', flexShrink: 0, marginTop: '2px' }} />
                  ) : t.tone === 'maroon' ? (
                    <AlertTriangle size={16} style={{ color: '#8B1E24', flexShrink: 0, marginTop: '2px' }} />
                  ) : (
                    <Sparkles size={16} style={{ color: '#C8A24A', flexShrink: 0, marginTop: '2px' }} />
                  )}
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ color: accentColor }}>{t.title}</strong>
                    <span>{t.subtitle}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  aria-label="Dismiss notification"
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--sx-muted)',
                    cursor: 'pointer',
                    padding: '2px',
                    flexShrink: 0,
                    display: 'inline-flex',
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
