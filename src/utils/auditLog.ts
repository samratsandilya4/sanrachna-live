import { supabase } from '../lib/supabase';

export type AuditTargetType =
  | 'submission'
  | 'settings'
  | 'board'
  | 'edition'
  | 'waitlist'
  | 'backup'
  | 'team';

export interface AuditLogRow {
  id: string;
  actor_email: string;
  actor_role: string | null;
  action: string;
  target_type: AuditTargetType | string;
  target_id: string | null;
  summary: string;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface LogAuditParams {
  actorEmail: string | null | undefined;
  actorRole?: string | null;
  action: string;
  targetType: AuditTargetType;
  targetId?: string | null;
  summary: string;
  details?: Record<string, unknown> | null;
}

const REDACTED_KEY_PATTERN = /password|secret|token|key|authorization|cookie|service_role/i;

function sanitizeDetails(raw: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (REDACTED_KEY_PATTERN.test(key)) continue;
    clean[key] = value;
  }
  return Object.keys(clean).length > 0 ? clean : null;
}

/**
 * Non-blocking, fail-safe audit logger.
 * Never throws or blocks primary Studio mutations if the audit table is missing or unavailable.
 */
export async function logAuditEvent(params: LogAuditParams): Promise<void> {
  try {
    const email = (params.actorEmail || '').trim();
    const summary = (params.summary || '').trim();
    if (!email || !summary) return;

    await supabase.from('editorial_audit_logs').insert({
      actor_email: email,
      actor_role: params.actorRole || null,
      action: params.action,
      target_type: params.targetType,
      target_id: params.targetId ? String(params.targetId) : null,
      summary,
      details: sanitizeDetails(params.details),
    });
  } catch {
    // Intentionally silent so missing table / transient logging error never blocks Studio work.
  }
}

export function exportAuditLogsCsv(rows: AuditLogRow[]): void {
  const headers = [
    'Timestamp',
    'Actor Email',
    'Actor Role',
    'Action',
    'Target Type',
    'Target ID',
    'Summary',
    'Details JSON',
  ];
  const esc = (v: unknown) => {
    const str =
      v === null || v === undefined
        ? ''
        : typeof v === 'object'
          ? JSON.stringify(v)
          : String(v);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const lines = [
    headers.map(esc).join(','),
    ...rows.map((r) =>
      [
        r.created_at,
        r.actor_email,
        r.actor_role || '',
        r.action,
        r.target_type,
        r.target_id || '',
        r.summary,
        r.details ? JSON.stringify(r.details) : '',
      ]
        .map(esc)
        .join(',')
    ),
  ];

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sanrachna-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
