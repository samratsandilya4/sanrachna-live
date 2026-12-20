import { useMemo, useState } from 'react';
import { Download, Mail, RefreshCw, Search, Trash2, Users } from 'lucide-react';
import type { WaitlistEntry } from './types';
import { exportWaitlistCsv } from './helpers';

interface WaitlistViewerProps {
  entries: WaitlistEntry[];
  loading: boolean;
  error: string;
  canDelete: boolean;
  deletingKey: string | null;
  onRefresh: () => void | Promise<void>;
  onDeleteEntry: (entry: WaitlistEntry) => Promise<{ ok: boolean; error?: string }>;
}

const RESERVED_KEYS = new Set(['id', 'name', 'email', 'edition', 'department', 'created_at']);

export const getWaitlistEntryKey = (entry: WaitlistEntry, index = 0): string => {
  if (entry.id !== undefined && entry.id !== null && String(entry.id).trim() !== '') {
    return `id:${String(entry.id)}`;
  }
  return `row:${String(entry.email ?? '').toLowerCase()}::${String(entry.edition ?? '')}::${String(entry.created_at ?? index)}`;
};

function formatTimestamp(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  try {
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return date.toLocaleString();
  }
}

function formatHeaderLabel(key: string): string {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatCellValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export default function WaitlistViewer({
  entries,
  loading,
  error,
  canDelete,
  deletingKey,
  onRefresh,
  onDeleteEntry,
}: WaitlistViewerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editionFilter, setEditionFilter] = useState<string>('all');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const hasDepartment = useMemo(
    () => entries.some((entry) => typeof entry.department === 'string' && entry.department.trim().length > 0),
    [entries]
  );

  const extraColumns = useMemo(() => {
    const keys = new Set<string>();
    for (const entry of entries) {
      for (const key of Object.keys(entry)) {
        if (!RESERVED_KEYS.has(key) && entry[key] !== undefined && entry[key] !== null) {
          keys.add(key);
        }
      }
    }
    return Array.from(keys).sort();
  }, [entries]);

  const editions = useMemo(() => {
    const set = new Set<string>();
    for (const entry of entries) {
      if (typeof entry.edition === 'string' && entry.edition.trim()) {
        set.add(entry.edition.trim());
      }
    }
    return Array.from(set).sort();
  }, [entries]);

  const sortedEntries = useMemo(() => {
    return [...entries].sort((a, b) => {
      const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
      const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
      const safeA = Number.isFinite(aTime) ? aTime : 0;
      const safeB = Number.isFinite(bTime) ? bTime : 0;
      return safeB - safeA;
    });
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedEntries.filter((entry) => {
      if (editionFilter !== 'all') {
        const rowEdition = (entry.edition || '').trim();
        if (rowEdition !== editionFilter) return false;
      }
      if (!q) return true;
      const haystackParts = [
        entry.name,
        entry.email,
        entry.department,
        entry.edition,
        ...extraColumns.map((k) => entry[k]),
      ];
      return haystackParts.some((val) => formatCellValue(val).toLowerCase().includes(q));
    });
  }, [sortedEntries, searchQuery, editionFilter, extraColumns]);

  const handleExport = () => {
    const exportRows = filteredEntries.length > 0 ? filteredEntries : sortedEntries;
    if (exportRows.length === 0) return;
    exportWaitlistCsv(exportRows);
    setActionMsg({
      type: 'ok',
      text: `Exported ${exportRows.length} subscriber${exportRows.length === 1 ? '' : 's'} to CSV.`,
    });
    window.setTimeout(() => setActionMsg(null), 3200);
  };

  const handleConfirmDelete = async (entry: WaitlistEntry) => {
    const result = await onDeleteEntry(entry);
    setConfirmDeleteKey(null);
    if (result.ok) {
      setActionMsg({ type: 'ok', text: `Removed ${entry.email} from waitlist.` });
    } else {
      setActionMsg({ type: 'err', text: result.error || 'Could not remove waitlist entry.' });
    }
    window.setTimeout(() => setActionMsg(null), 3600);
  };

  const isFiltered = searchQuery.trim().length > 0 || editionFilter !== 'all';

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
          <span className="sx2-kicker">PRESSROOM DISPATCH • EDITION SUBSCRIBERS</span>
          <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: '30px', margin: '4px 0 6px' }}>
            Edition Waitlist
          </h1>
          <p className="sx2-muted" style={{ margin: 0, fontSize: '13px', maxWidth: '580px' }}>
            Readers who registered for release notifications via the Editions archive. Sorted newest first.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div
            className="sx2-panel"
            style={{
              padding: '8px 14px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              borderRadius: '999px',
            }}
          >
            <Users size={15} style={{ color: 'var(--sx-accent)' }} />
            <span style={{ fontSize: '12px', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
              {isFiltered ? `${filteredEntries.length} / ${entries.length}` : entries.length}
            </span>
            <span className="sx2-muted" style={{ fontSize: '11.5px', fontWeight: 600 }}>
              {entries.length === 1 ? 'Subscriber' : 'Subscribers'}
            </span>
          </div>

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

          <button
            type="button"
            className="sx2-btn-maroon"
            onClick={handleExport}
            disabled={loading || entries.length === 0}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}
          >
            <Download size={14} />
            <span>
              Export CSV{isFiltered && filteredEntries.length !== entries.length ? ` (${filteredEntries.length})` : ''}
            </span>
          </button>
        </div>
      </div>

      {actionMsg && (
        <div
          role={actionMsg.type === 'err' ? 'alert' : 'status'}
          className="sx2-panel"
          style={{
            maxWidth: '1080px',
            marginBottom: '16px',
            padding: '10px 14px',
            borderColor: actionMsg.type === 'ok' ? 'rgba(21,128,61,0.4)' : 'rgba(185,28,28,0.4)',
            background: actionMsg.type === 'ok' ? 'rgba(21,128,61,0.08)' : 'rgba(185,28,28,0.08)',
            color: actionMsg.type === 'ok' ? '#15803D' : '#B91C1C',
            fontSize: '12.5px',
            fontWeight: 700,
          }}
        >
          {actionMsg.text}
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
            UNABLE TO LOAD WAITLIST
          </div>
          <p style={{ margin: '0 0 10px', fontSize: '13px', lineHeight: 1.55 }}>{error}</p>
          <button
            type="button"
            className="sx2-btn-ghost"
            onClick={() => void onRefresh()}
            disabled={loading}
          >
            Try Again
          </button>
        </div>
      )}

      <div
        className="sx2-panel"
        style={{
          maxWidth: '1080px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '460px' }}>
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
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={
                hasDepartment
                  ? 'Search by name, email, department, or edition...'
                  : 'Search by name, email, or edition...'
              }
              aria-label="Filter waitlist subscribers"
            />
          </div>

          {editions.length > 1 && (
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className={editionFilter === 'all' ? 'sx2-btn-maroon' : 'sx2-btn-ghost'}
                style={{ padding: '6px 11px', fontSize: '11.5px' }}
                onClick={() => setEditionFilter('all')}
              >
                All ({entries.length})
              </button>
              {editions.map((ed) => {
                const count = entries.filter((e) => (e.edition || '').trim() === ed).length;
                return (
                  <button
                    key={ed}
                    type="button"
                    className={editionFilter === ed ? 'sx2-btn-maroon' : 'sx2-btn-ghost'}
                    style={{ padding: '6px 11px', fontSize: '11.5px' }}
                    onClick={() => setEditionFilter(ed)}
                  >
                    {ed} ({count})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {loading && entries.length === 0 ? (
          <div style={{ padding: '24px 0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="st-skeleton-shimmer" style={{ height: '48px', borderRadius: '10px' }} />
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div
            style={{
              padding: '44px 20px',
              textAlign: 'center',
              borderRadius: '12px',
              border: '1px dashed var(--sx-border)',
              background: 'var(--sx-panel-solid)',
            }}
          >
            <Mail size={28} style={{ color: 'var(--sx-gold)', marginBottom: '10px', opacity: 0.85 }} />
            <div style={{ fontFamily: "'Playfair Display', serif", fontSize: '20px', fontWeight: 700, marginBottom: '6px' }}>
              {entries.length === 0 ? 'No waitlist signups yet' : 'No matching subscribers'}
            </div>
            <p className="sx2-muted" style={{ margin: '0 auto', fontSize: '13px', maxWidth: '400px' }}>
              {entries.length === 0
                ? error
                  ? 'Fix the database access notice above and refresh to view subscribers.'
                  : 'When readers register on the /editions page, their details will appear here automatically.'
                : 'Try adjusting your search query or clearing the edition filter.'}
            </p>
            {isFiltered && (
              <button
                type="button"
                className="sx2-btn-ghost"
                style={{ marginTop: '14px' }}
                onClick={() => {
                  setSearchQuery('');
                  setEditionFilter('all');
                }}
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div style={{ overflowX: 'auto', borderRadius: '12px', border: '1px solid var(--sx-border)', background: 'var(--sx-panel-solid)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '640px', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--sx-border)', textAlign: 'left' }}>
                  <th style={{ padding: '12px 14px', fontSize: '10px', fontWeight: 800, letterSpacing: '0.14em', color: 'var(--sx-muted)' }}>
                    #
                  </th>
                  <th style={{ padding: '12px 14px', fontSize: '10px', fontWeight: 800, letterSpacing: '0.14em', color: 'var(--sx-muted)' }}>
                    NAME
                  </th>
                  <th style={{ padding: '12px 14px', fontSize: '10px', fontWeight: 800, letterSpacing: '0.14em', color: 'var(--sx-muted)' }}>
                    EMAIL
                  </th>
                  <th style={{ padding: '12px 14px', fontSize: '10px', fontWeight: 800, letterSpacing: '0.14em', color: 'var(--sx-muted)' }}>
                    EDITION
                  </th>
                  {hasDepartment && (
                    <th style={{ padding: '12px 14px', fontSize: '10px', fontWeight: 800, letterSpacing: '0.14em', color: 'var(--sx-muted)' }}>
                      DEPARTMENT
                    </th>
                  )}
                  {extraColumns.map((key) => (
                    <th
                      key={key}
                      style={{ padding: '12px 14px', fontSize: '10px', fontWeight: 800, letterSpacing: '0.14em', color: 'var(--sx-muted)' }}
                    >
                      {formatHeaderLabel(key).toUpperCase()}
                    </th>
                  ))}
                  <th style={{ padding: '12px 14px', fontSize: '10px', fontWeight: 800, letterSpacing: '0.14em', color: 'var(--sx-muted)' }}>
                    JOINED
                  </th>
                  {canDelete && (
                    <th style={{ padding: '12px 14px', fontSize: '10px', fontWeight: 800, letterSpacing: '0.14em', color: 'var(--sx-muted)', textAlign: 'right' }}>
                      ACTION
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((entry, idx) => {
                  const key = getWaitlistEntryKey(entry, idx);
                  const isConfirming = confirmDeleteKey === key;
                  const isDeleting = deletingKey === key;
                  return (
                    <tr
                      key={key}
                      style={{
                        borderBottom: idx === filteredEntries.length - 1 ? 'none' : '1px solid var(--sx-border)',
                        transition: 'background 140ms ease',
                      }}
                    >
                      <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontSize: '11.5px', color: 'var(--sx-muted)' }}>
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {entry.name?.trim() || '—'}
                      </td>
                      <td style={{ padding: '12px 14px', overflowWrap: 'anywhere' }}>
                        <a
                          href={`mailto:${entry.email}`}
                          style={{ color: 'var(--sx-accent)', textDecoration: 'none', fontWeight: 600 }}
                        >
                          {entry.email}
                        </a>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            fontSize: '10.5px',
                            fontWeight: 700,
                            letterSpacing: '0.04em',
                            padding: '3px 8px',
                            borderRadius: '999px',
                            border: '1px solid var(--sx-border)',
                            color: 'var(--sx-muted)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {entry.edition?.trim() || 'vol-01-2026'}
                        </span>
                      </td>
                      {hasDepartment && (
                        <td style={{ padding: '12px 14px' }}>{entry.department?.trim() || '—'}</td>
                      )}
                      {extraColumns.map((col) => (
                        <td key={col} style={{ padding: '12px 14px', overflowWrap: 'anywhere' }}>
                          {formatCellValue(entry[col])}
                        </td>
                      ))}
                      <td style={{ padding: '12px 14px', color: 'var(--sx-muted)', fontSize: '12px', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        {formatTimestamp(entry.created_at)}
                      </td>
                      {canDelete && (
                        <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {isConfirming ? (
                            <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                              <button
                                type="button"
                                className="sx2-btn-danger"
                                disabled={isDeleting}
                                style={{ padding: '5px 9px', fontSize: '11px' }}
                                onClick={() => void handleConfirmDelete(entry)}
                              >
                                {isDeleting ? 'Removing...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                className="sx2-btn-ghost"
                                disabled={isDeleting}
                                style={{ padding: '5px 9px', fontSize: '11px' }}
                                onClick={() => setConfirmDeleteKey(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="sx2-btn-ghost"
                              disabled={isDeleting}
                              aria-label={`Remove ${entry.email} from waitlist`}
                              onClick={() => setConfirmDeleteKey(key)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                padding: '5px 9px',
                                fontSize: '11.5px',
                                color: '#B91C1C',
                              }}
                            >
                              <Trash2 size={13} />
                              <span>Remove</span>
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
