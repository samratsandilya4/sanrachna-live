import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, History, RefreshCw, Search } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { isMissingTableError, isPermissionDeniedError } from '../lib/maintenance';
import { exportAuditLogsCsv, type AuditLogRow } from '../utils/auditLog';

const PAGE_SIZE = 50;

function formatIst(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return date.toLocaleString();
  }
}

function getActionBadgeStyle(action: string): { color: string; bg: string; border: string } {
  const lower = action.toLowerCase();
  if (lower.includes('permanently_deleted') || lower.includes('deleted')) {
    return { color: '#991B1B', bg: 'rgba(185,28,28,0.1)', border: 'rgba(185,28,28,0.32)' };
  }
  if (lower.includes('restored')) {
    return { color: '#15803D', bg: 'rgba(21,128,61,0.1)', border: 'rgba(21,128,61,0.35)' };
  }
  if (lower.includes('backup')) {
    return { color: '#7A540E', bg: 'rgba(200,162,74,0.16)', border: 'rgba(200,162,74,0.45)' };
  }
  return { color: '#5C0F1B', bg: 'rgba(92,15,27,0.08)', border: 'rgba(92,15,27,0.28)' };
}

const AuditLogViewer = memo(function AuditLogViewer() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [targetFilter, setTargetFilter] = useState('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const fetchLogs = useCallback(async (offset = 0, append = false) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError('');
    try {
      const { data, error: queryError } = await supabase
        .from('editorial_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);

      if (queryError) {
        if (!append) setLogs([]);
        if (isMissingTableError(queryError)) {
          setError(
            'The editorial_audit_logs table was not found yet. Run the Phase D (Part 2) SQL migration in Supabase SQL Editor.'
          );
        } else if (isPermissionDeniedError(queryError)) {
          setError(
            'Permission denied reading editorial_audit_logs. Only Web Master and Chief Editor can view audit trails.'
          );
        } else {
          setError(queryError.message || 'Unable to load audit logs.');
        }
        setHasMore(false);
        return;
      }

      const rows = (data as AuditLogRow[]) || [];
      setHasMore(rows.length === PAGE_SIZE);
      setLogs((prev) => (append ? [...prev, ...rows] : rows));
    } catch (err) {
      if (!append) setLogs([]);
      setHasMore(false);
      setError(err instanceof Error ? err.message : 'Unable to load audit logs.');
    } finally {
      if (append) setLoadingMore(false);
      else setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLogs(0, false);
  }, [fetchLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((row) => {
      if (targetFilter !== 'all' && row.target_type !== targetFilter) return false;
      if (!q) return true;
      return (
        row.actor_email.toLowerCase().includes(q) ||
        (row.target_id || '').toLowerCase().includes(q) ||
        row.summary.toLowerCase().includes(q) ||
        row.action.toLowerCase().includes(q)
      );
    });
  }, [logs, searchQuery, targetFilter]);

  const toggleDetails = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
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
          <span className="sx2-kicker">TAMPER-EVIDENT TRAIL • APPEND-ONLY</span>
          <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: '30px', margin: '4px 0 6px' }}>
            Editorial Audit Log
          </h1>
          <p className="sx2-muted" style={{ margin: 0, fontSize: '13px', maxWidth: '600px' }}>
            Chronological record of status updates, recycle bin actions, portal setting toggles, CMS edits, waitlist removals, and full backups.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="sx2-btn-ghost"
            onClick={() => void fetchLogs(0, false)}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={14} className={loading ? 'st-spin' : ''} />
            <span>{loading ? 'Syncing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            className="sx2-btn-maroon"
            disabled={filteredLogs.length === 0}
            onClick={() => exportAuditLogsCsv(filteredLogs)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Download size={14} />
            <span>Export Audit CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="sx2-panel"
          style={{
            maxWidth: '1120px',
            marginBottom: '18px',
            padding: '16px 18px',
            borderColor: 'rgba(185,28,28,0.38)',
            background: 'rgba(185,28,28,0.07)',
          }}
        >
          <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.14em', color: '#B91C1C', marginBottom: '4px' }}>
            AUDIT LOG NOTICE
          </div>
          <p style={{ margin: '0 0 10px', fontSize: '13px', lineHeight: 1.55 }}>{error}</p>
          <button type="button" className="sx2-btn-ghost" onClick={() => void fetchLogs(0, false)}>
            Retry
          </button>
        </div>
      )}

      <div className="sx2-panel" style={{ maxWidth: '1120px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '460px' }}>
            <Search
              size={14}
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--sx-muted)',
                pointerEvents: 'none',
              }}
            />
            <input
              type="search"
              className="sx2-input"
              style={{ width: '100%', paddingLeft: '36px' }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search actor email, reference ID, or summary..."
              aria-label="Search audit log"
            />
          </div>

          <select
            className="sx2-select"
            value={targetFilter}
            onChange={(e) => setTargetFilter(e.target.value)}
            aria-label="Filter by target type"
          >
            <option value="all">All Categories</option>
            <option value="submission">Submissions</option>
            <option value="settings">Portal Settings</option>
            <option value="board">Editorial Board</option>
            <option value="edition">Editions</option>
            <option value="waitlist">Waitlist</option>
            <option value="backup">Backups</option>
            <option value="team">Team Roles</option>
          </select>
        </div>

        {loading && logs.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px 0' }}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="st-skeleton-shimmer" style={{ height: '54px', borderRadius: '10px' }} />
            ))}
          </div>
        ) : filteredLogs.length === 0 ? (
          <div
            style={{
              padding: '40px 20px',
              textAlign: 'center',
              borderRadius: '12px',
              border: '1px dashed var(--sx-border)',
              background: 'var(--sx-panel-solid)',
            }}
          >
            <History size={26} style={{ color: '#C8A24A', marginBottom: '8px' }} />
            <div style={{ fontFamily: "'Playfair Display', serif", fontSize: '19px', fontWeight: 700, marginBottom: '4px' }}>
              {logs.length === 0 ? 'No audit events recorded yet' : 'No matching audit entries'}
            </div>
            <p className="sx2-muted" style={{ margin: 0, fontSize: '12.5px' }}>
              Actions performed in Studio will automatically appear here in reverse chronological order.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {filteredLogs.map((row) => {
              const badge = getActionBadgeStyle(row.action);
              const hasDetails = Boolean(row.details && Object.keys(row.details).length > 0);
              const isExpanded = Boolean(expandedIds[row.id]);
              return (
                <article
                  key={row.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: '12px',
                    border: '1px solid var(--sx-border)',
                    background: 'var(--sx-panel-solid)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          fontFamily: 'monospace',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          color: badge.color,
                          background: badge.bg,
                          border: `1px solid ${badge.border}`,
                        }}
                      >
                        {row.action}
                      </span>
                      {row.target_id && (
                        <span style={{ fontFamily: 'monospace', fontSize: '11px', fontWeight: 700, color: 'var(--sx-accent)' }}>
                          {row.target_id}
                        </span>
                      )}
                      <span style={{ fontSize: '11px', color: 'var(--sx-muted)', fontWeight: 600 }}>
                        {row.actor_email}
                        {row.actor_role ? ` (${row.actor_role})` : ''}
                      </span>
                    </div>

                    <span style={{ fontSize: '11px', color: 'var(--sx-muted)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                      {formatIst(row.created_at)}
                    </span>
                  </div>

                  <div style={{ fontSize: '13.5px', fontWeight: 600, lineHeight: 1.45 }}>
                    {row.summary}
                  </div>

                  {hasDetails && (
                    <div>
                      <button
                        type="button"
                        onClick={() => toggleDetails(row.id)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          padding: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '11px',
                          fontWeight: 700,
                          color: 'var(--sx-accent)',
                          cursor: 'pointer',
                        }}
                      >
                        {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                        <span>{isExpanded ? 'Hide Details' : 'Details'}</span>
                      </button>
                      {isExpanded && (
                        <pre
                          style={{
                            margin: '6px 0 0',
                            padding: '10px 12px',
                            borderRadius: '8px',
                            background: 'var(--sx-bg)',
                            border: '1px solid var(--sx-border)',
                            fontSize: '11px',
                            overflowX: 'auto',
                            lineHeight: 1.5,
                          }}
                        >
                          {JSON.stringify(row.details, null, 2)}
                        </pre>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {hasMore && (
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '6px' }}>
            <button
              type="button"
              className="sx2-btn-ghost"
              disabled={loadingMore}
              onClick={() => void fetchLogs(logs.length, true)}
            >
              {loadingMore ? 'Loading more...' : `Load More (${PAGE_SIZE})`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

export default AuditLogViewer;
