import { memo, useState } from 'react';
import { Database, Download, EyeOff, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { isMissingTableError, isPermissionDeniedError } from '../lib/maintenance';

interface BlindAndBackupControlsProps {
  blindReviewMode: boolean;
  blindReviewSaving: boolean;
  blindReviewColumnsReady: boolean;
  currentUserEmail: string | null;
  onToggleBlindReviewMode: (nextEnabled: boolean) => Promise<{ ok: boolean; error?: string }>;
  onBackupComplete: (summary: string, details?: { totalRecords: number; counts: Record<string, number> }) => void;
}

const BACKUP_TABLES = [
  'submissions',
  'edition_waitlist',
  'editorial_board_members',
  'magazine_editions',
  'editorial_audit_logs',
  'portal_settings',
  'editorial_roles',
] as const;

function getBackupTimestampFilename(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `sanrachna-full-backup-${yyyy}-${mm}-${dd}-${hh}${min}.json`;
}

const BlindAndBackupControls = memo(function BlindAndBackupControls({
  blindReviewMode,
  blindReviewSaving,
  blindReviewColumnsReady,
  currentUserEmail,
  onToggleBlindReviewMode,
  onBackupComplete,
}: BlindAndBackupControlsProps) {
  const [blindMsg, setBlindMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [backingUp, setBackingUp] = useState(false);
  const [backupMsg, setBackupMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleToggleBlind = async () => {
    const next = !blindReviewMode;
    const res = await onToggleBlindReviewMode(next);
    setBlindMsg(
      res.ok
        ? {
            type: 'ok',
            text: next
              ? '✓ Blind Review Mode enabled for reviewers.'
              : '✓ Blind Review Mode turned off.',
          }
        : { type: 'err', text: res.error || 'Unable to update Blind Review Mode.' }
    );
    window.setTimeout(() => setBlindMsg(null), 4000);
  };

  const handleDownloadBackup = async () => {
    if (backingUp) return;
    setBackingUp(true);
    setBackupMsg(null);
    try {
      const results = await Promise.all(
        BACKUP_TABLES.map(async (table) => {
          try {
            const { data, error } = await supabase.from(table).select('*');
            if (error) {
              if (isMissingTableError(error) || isPermissionDeniedError(error)) {
                return { table, rows: null, skippedReason: error.message };
              }
              return { table, rows: null, skippedReason: error.message };
            }
            return { table, rows: Array.isArray(data) ? data : [], skippedReason: null };
          } catch (err) {
            return {
              table,
              rows: null,
              skippedReason: err instanceof Error ? err.message : 'Unavailable',
            };
          }
        })
      );

      const snapshot: Record<string, unknown[]> = {};
      const counts: Record<string, number> = {};
      const skippedTables: Record<string, string> = {};
      let totalRecords = 0;

      for (const item of results) {
        if (item.rows !== null) {
          snapshot[item.table] = item.rows;
          counts[item.table] = item.rows.length;
          totalRecords += item.rows.length;
        } else {
          skippedTables[item.table] = item.skippedReason || 'Skipped';
        }
      }

      const payload = {
        metadata: {
          exported_at: new Date().toISOString(),
          exported_by: currentUserEmail || 'studio-admin',
          portal: 'Sanrachna GEC Godda',
          schema_version: 1,
          total_records: totalRecords,
          counts,
          skipped_tables: skippedTables,
        },
        data: snapshot,
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = getBackupTimestampFilename();
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      const skippedCount = Object.keys(skippedTables).length;
      const summary =
        skippedCount > 0
          ? `Backed up ${totalRecords} records (${skippedCount} table${skippedCount === 1 ? '' : 's'} skipped).`
          : `Backed up ${totalRecords} total records across ${Object.keys(counts).length} tables.`;
      setBackupMsg({ type: 'ok', text: `✓ ${summary}` });
      onBackupComplete(summary, { totalRecords, counts });
    } catch (err) {
      setBackupMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to generate portal backup.',
      });
    } finally {
      setBackingUp(false);
    }
  };

  return (
    <div style={{ padding: '0 30px 26px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Blind Review Mode Card */}
      <section
        className="sx2-panel"
        style={{
          maxWidth: '980px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          borderColor: blindReviewMode ? 'rgba(200, 162, 74, 0.55)' : undefined,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ minWidth: '220px', flex: '1 1 420px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <EyeOff size={14} style={{ color: '#C8A24A' }} />
              <span className="sx2-kicker">UNBIASED JUDGING</span>
              <span
                style={{
                  fontSize: '9.5px',
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  padding: '3px 9px',
                  borderRadius: '999px',
                  color: blindReviewMode ? '#7A540E' : 'var(--sx-muted)',
                  border: `1px solid ${blindReviewMode ? 'rgba(182,134,33,0.45)' : 'var(--sx-border)'}`,
                  background: blindReviewMode ? 'rgba(212,175,55,0.14)' : 'var(--sx-panel-solid)',
                }}
              >
                {blindReviewMode ? 'BLIND ON' : 'OFF'}
              </span>
            </div>
            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '22px', margin: '5px 0 4px' }}>
              Blind Review Mode
            </h2>
            <p className="sx2-muted" style={{ margin: 0, fontSize: '12.5px', lineHeight: 1.55 }}>
              Masks contributor names, portraits, email, phone, and personal identifiers inside Studio so reviewers judge manuscripts strictly on merit. Server-side status email notifications remain fully intact.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={blindReviewMode}
            aria-label="Toggle Blind Review Mode"
            disabled={blindReviewSaving}
            onClick={() => void handleToggleBlind()}
            style={{
              width: '54px',
              height: '30px',
              flexShrink: 0,
              borderRadius: '999px',
              border: `1px solid ${blindReviewMode ? 'rgba(182,134,33,0.55)' : 'var(--sx-border)'}`,
              background: blindReviewMode ? '#5C0F1B' : 'var(--sx-muted)',
              position: 'relative',
              cursor: blindReviewSaving ? 'wait' : 'pointer',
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
                left: blindReviewMode ? '27px' : '3px',
                borderRadius: '50%',
                background: blindReviewMode ? '#F6DD8B' : '#fff',
                boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                transition: 'left 220ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          </button>
        </div>

        {!blindReviewColumnsReady && (
          <div
            style={{
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1px solid rgba(182, 134, 33, 0.45)',
              background: 'rgba(212, 175, 55, 0.1)',
              fontSize: '12px',
              lineHeight: 1.5,
            }}
          >
            <strong>Setup note:</strong> <code>blind_review_mode</code> column not detected in <code>portal_settings</code> yet. Run the Phase D SQL migration in Supabase SQL Editor to persist this toggle.
          </div>
        )}

        {blindMsg && (
          <span style={{ fontSize: '12.5px', fontWeight: 700, color: blindMsg.type === 'ok' ? '#15803D' : '#B91C1C' }}>
            {blindMsg.text}
          </span>
        )}
      </section>

      {/* Full Portal Backup Card */}
      <section
        className="sx2-panel"
        style={{
          maxWidth: '980px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ minWidth: '240px', flex: '1 1 420px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Database size={14} style={{ color: '#C8A24A' }} />
            <span className="sx2-kicker">DISASTER RECOVERY • WEB MASTER &amp; CHIEF EDITOR</span>
          </div>
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '22px', margin: '5px 0 4px' }}>
            Data Backup &amp; Export
          </h2>
          <p className="sx2-muted" style={{ margin: 0, fontSize: '12.5px', lineHeight: 1.55 }}>
            Downloads a fresh JSON snapshot of submissions, waitlist, editorial board, editions, portal settings, and team roles. Never includes auth tokens, secrets, or environment variables.
          </p>
          {backupMsg && (
            <div style={{ marginTop: '8px', fontSize: '12.5px', fontWeight: 700, color: backupMsg.type === 'ok' ? '#15803D' : '#B91C1C' }}>
              {backupMsg.text}
            </div>
          )}
        </div>

        <button
          type="button"
          className="sx2-btn-maroon"
          disabled={backingUp}
          onClick={() => void handleDownloadBackup()}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}
        >
          {backingUp ? <Loader2 size={15} className="st-spin" /> : <Download size={15} />}
          <span>{backingUp ? 'Exporting Backup...' : 'Download Full Backup (.json)'}</span>
        </button>
      </section>
    </div>
  );
});

export default BlindAndBackupControls;
