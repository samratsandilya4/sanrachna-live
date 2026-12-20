import type { EditorialRole, StudioTab } from './types';

export const ASSIGNABLE_ROLES: ReadonlyArray<{
  key: EditorialRole;
  label: string;
}> = [
  { key: 'webmaster', label: 'Webmaster' },
  { key: 'chief_editor', label: 'Chief Editor' },
  { key: 'editor', label: 'Editor' },
  { key: 'reviewer', label: 'Reviewer' },
  { key: 'photography', label: 'Photography' },
  { key: 'design', label: 'Design' },
  { key: 'pr', label: 'PR & Outreach' },
];

export interface StudioRoleMeta {
  roleKey: string;
  displayLabel: string;
  studioTitle: string;
}

export interface StudioPermissions extends StudioRoleMeta {
  // Webmaster-only infrastructure & governance powers
  canAccessSecretPage: boolean;
  canManageTeamAuth: boolean;
  canManageSystemControls: boolean;
  canExportFullBackup: boolean;
  canViewAuditLog: boolean;
  canAccessRecycleBin: boolean;
  canPermanentDelete: boolean;
  canDeleteWaitlist: boolean;

  // Editorial & CMS capabilities
  canManageBoardCms: boolean;
  canManageEditions: boolean;
  canViewWaitlist: boolean;
  canViewAnalytics: boolean;
  canViewSubmissions: boolean;
  canUpdateSubmissionStatus: boolean;
  canSoftDeleteSubmission: boolean;
  canManageAnnouncements: boolean;
  canPrintCertificates: boolean;
  canAccessCreativeStudio: boolean;
  canExportPrintPack: boolean;

  // Specialized desk default filter
  defaultCategoryFilter: 'PHOTOGRAPHY' | 'DESIGN' | null;

  // Exact ordered list of Studio tabs visible to this role
  allowedTabs: StudioTab[];

  // Backward-compatible aliases used by existing Studio components
  canManageControls: boolean;
  canManageCms: boolean;
  canViewAuditAndRecycle: boolean;
  canPermanentlyDelete: boolean;
  canDeleteSubmissions: boolean;
  canEditSubmissions: boolean;
  canManageRoles: boolean;
}

export function normalizeRoleKey(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function toTitleCaseFromKey(key: string): string {
  if (!key) return 'Reviewer';
  return key
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function getRoleDisplayMeta(rawRole: unknown): StudioRoleMeta {
  const key = normalizeRoleKey(rawRole) || 'reviewer';

  switch (key) {
    case 'webmaster':
      return { roleKey: key, displayLabel: 'Webmaster', studioTitle: 'Webmaster Studio' };
    case 'chief_editor':
      return { roleKey: key, displayLabel: 'Chief Editor', studioTitle: 'Editorial Studio' };
    case 'editor':
      return { roleKey: key, displayLabel: 'Editor', studioTitle: 'Editorial Studio' };
    case 'photography':
      return { roleKey: key, displayLabel: 'Photography', studioTitle: 'Photography Desk' };
    case 'design':
      return { roleKey: key, displayLabel: 'Design', studioTitle: 'Design Desk' };
    case 'reviewer':
      return { roleKey: key, displayLabel: 'Reviewer', studioTitle: 'Review Desk' };
    case 'pr':
      return { roleKey: key, displayLabel: 'PR & Outreach', studioTitle: 'PR & Outreach Desk' };
    default: {
      const label = toTitleCaseFromKey(key);
      return { roleKey: key, displayLabel: label, studioTitle: `${label} Desk` };
    }
  }
}

export function getRoleLabel(rawRole: unknown): string {
  return getRoleDisplayMeta(rawRole).displayLabel;
}

export function getStudioPermissions(rawRole: unknown): StudioPermissions {
  const meta = getRoleDisplayMeta(rawRole);
  const key = meta.roleKey;

  const isWebmaster = key === 'webmaster';
  const isChiefEditor = key === 'chief_editor';
  const isEditor = key === 'editor';
  const isReviewer = key === 'reviewer';
  const isPhotography = key === 'photography';
  const isDesign = key === 'design';
  const isPr = key === 'pr';

  // Strict webmaster-only capabilities
  const canAccessSecretPage = isWebmaster;
  const canManageTeamAuth = isWebmaster;
  const canManageSystemControls = isWebmaster;
  const canExportFullBackup = isWebmaster;
  const canViewAuditLog = isWebmaster;
  const canAccessRecycleBin = isWebmaster;
  const canPermanentDelete = isWebmaster;
  const canDeleteWaitlist = isWebmaster;

  // Editorial & CMS capabilities
  const canManageBoardCms = isWebmaster || isChiefEditor;
  const canManageEditions = isWebmaster || isChiefEditor;
  const canViewWaitlist = isWebmaster || isChiefEditor || isPr;
  const canViewAnalytics = isWebmaster || isChiefEditor || isEditor || isPr;
  const canViewSubmissions =
    isWebmaster || isChiefEditor || isEditor || isReviewer || isPhotography || isDesign || !isPr;
  const canUpdateSubmissionStatus =
    isWebmaster || isChiefEditor || isEditor || isReviewer || isPhotography || isDesign;
  const canSoftDeleteSubmission = isWebmaster || isChiefEditor;
  const canManageAnnouncements = isWebmaster || isChiefEditor || isPr;
  const canPrintCertificates = isWebmaster || isChiefEditor;
  const canAccessCreativeStudio =
    isWebmaster || isChiefEditor || isEditor || isDesign || isPhotography || isPr;
  const canExportPrintPack = isWebmaster || isChiefEditor || isDesign;

  const defaultCategoryFilter: StudioPermissions['defaultCategoryFilter'] = isPhotography
    ? 'PHOTOGRAPHY'
    : isDesign
      ? 'DESIGN'
      : null;

  const allowedTabs: StudioTab[] = [];
  if (canViewSubmissions) allowedTabs.push('submissions');
  if (isWebmaster || isChiefEditor || isEditor) allowedTabs.push('toc');
  if (canManageAnnouncements) allowedTabs.push('announcements');
  if (canViewWaitlist) allowedTabs.push('waitlist');
  if (canManageBoardCms) allowedTabs.push('board');
  if (canManageEditions) allowedTabs.push('editions');
  if (canViewAnalytics) allowedTabs.push('analytics');
  if (canAccessCreativeStudio) allowedTabs.push('creative');
  if (canAccessRecycleBin) allowedTabs.push('recycle_bin');
  if (canViewAuditLog) allowedTabs.push('audit_log');
  if (canManageSystemControls) allowedTabs.push('controls');

  // Ensure allowedTabs is never empty for any custom role.
  if (allowedTabs.length === 0) allowedTabs.push('submissions');

  return {
    ...meta,
    canAccessSecretPage,
    canManageTeamAuth,
    canManageSystemControls,
    canExportFullBackup,
    canViewAuditLog,
    canAccessRecycleBin,
    canPermanentDelete,
    canDeleteWaitlist,
    canManageBoardCms,
    canManageEditions,
    canViewWaitlist,
    canViewAnalytics,
    canViewSubmissions,
    canUpdateSubmissionStatus,
    canSoftDeleteSubmission,
    canManageAnnouncements,
    canPrintCertificates,
    canAccessCreativeStudio,
    canExportPrintPack,
    defaultCategoryFilter,
    allowedTabs,

    // Backward-compatible aliases
    canManageControls: canManageSystemControls,
    canManageCms: canManageBoardCms,
    canViewAuditAndRecycle: canViewAuditLog || canAccessRecycleBin,
    canPermanentlyDelete: canPermanentDelete,
    canDeleteSubmissions: canSoftDeleteSubmission,
    canEditSubmissions: canUpdateSubmissionStatus,
    canManageRoles: canManageTeamAuth,
  };
}
