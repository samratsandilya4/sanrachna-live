import { memo, useState } from 'react';
import { AlertTriangle, RotateCcw, Trash2, X } from 'lucide-react';
import type { SubmissionRow } from './types';

interface RecycleBinViewerProps {
  trashedSubmissions: SubmissionRow[];
  softDeleteColumnsReady: boolean;
  blindReviewGlobal: boolean;
  canPermanentlyDelete: boolean;
  onRestore: (refId: string) => Promise<{ ok: boolean; error?: string }>;
  onPermanentDelete: (refId: string) => Promise<{ ok: boolean; error?: string }>;
}

const maskAuthor = (refId: string): string => {
  const clean = (refId || '').trim();
  const last4 = clean.length >= 4 ? clean.slice(-4).toUpperCase() : clean.toUpperCase() || 'ANON';
  return `Anonymous Contributor (#${last4})`;
};

function formatDeletedAt(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  try {
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return d.toLocaleString();
  }
}

const RecycleBinViewer = memo(function RecycleBinViewer({
  trashedSubmissions,
  softDeleteColumnsReady,
  blindReviewGlobal,
  canPermanentlyDelete,
  onRestore,
  onPermanentDelete,
}: RecycleBinViewerProps) {
  const [busyRef, setBusyRef] = useState<string | null>(null);
  const [permTarget, setPermTarget] = useState<SubmissionRow | null>(null);
  const [confirmInput, setConfirmInput] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const flash = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const handleRestoreClick = async (row: SubmissionRow) => {
    setBusyRef(row.reference_id);
    const res = await onRestore(row.reference_id);
    setBusyRef(null);
    if (!res.ok) flash('err', res.error || 'Could not restore submission.');
    else flash('ok', `Restored ${row.reference_id} back to active Manuscripts.`);
  };

  const handleConfirmPermanentDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permTarget) return;
    if (confirmInput.trim().toUpperCase() !== permTarget.reference_id.toUpperCase()) return;
    setBusyRef(permTarget.reference_id);
    const res = await onPermanentDelete(permTarget.reference_id);
    setBusyRef(null);
    if (!res.ok) {
      flash('err', res.error || 'Permanent delete failed.');
      return;
    }
    const deletedRef = permTarget.reference_id;
    setPermTarget(null);
    setConfirmInput('');
    flash('ok', `Permanently deleted ${deletedRef}.`);
  };

  const sorted = [...trashedSubmissions].sort((a, b) => {
    const aMs = a.deleted_at ? new Date(a.deleted_at).getTime() : 0;
    const bMs = b.deleted_at ? new Date(b.deleted_at).getTime() : 0;
    return bMs - aMs;
  });

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '26px 30px' }}>
      <div style={{ marginBottom: '20px' }}>
        <span className="sx2-kicker">SOFT-DELETED SUBMISSIONS • RECOVERY VAULT</span>
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: '30px', margin: '4px 0 6px' }}>
          Recycle Bin
        </h1>
        <p className="sx2-muted" style={{ margin: 0, fontSize: '13px', maxWidth: '620px' }}>
          Trashed submissions are hidden from the active Manuscripts list, Analytics, public Tracker, and Certificate Verification. Restore them anytime in 1 click. Only Web Master can permanently delete items.
        </p>
      </div>

      {!softDeleteColumnsReady && (
        <div
          className="sx2-panel"
          style={{
            maxWidth: '1080px',
            marginBottom: '18px',
            padding: '12px 15px',
            borderColor: 'rgba(182, 134, 33, 0.45)',
            background: 'rgba(212, 175, 55, 0.1)',
            fontSize: '12.5px',
            lineHeight: 1.5,
          }}
        >
          <strong>Setup note:</strong> <code>deleted_at</code> and <code>deleted_by</code> columns were not detected on <code>submissions</code> yet. Run the Phase D (Part 2) SQL migration in Supabase SQL Editor to enable Recycle Bin soft-delete &amp; restore.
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

      <div className="sx2-panel" style={{ maxWidth: '1080px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {sorted.length === 0 ? (
          <div
            style={{
              padding: '44px 20px',
              textAlign: 'center',
              borderRadius: '12px',
              border: '1px dashed var(--sx-border)',
              background: 'var(--sx-panel-solid)',
            }}
          >
            <Trash2 size={26} style={{ color: '#C8A24A', marginBottom: '8px', opacity: 0.85 }} />
            <div style={{ fontFamily: "'Playfair Display', serif", fontSize: '19px', fontWeight: 700, marginBottom: '4px' }}>
              Recycle Bin is empty
            </div>
            <p className="sx2-muted" style={{ margin: 0, fontSize: '12.5px' }}>
              Deleted manuscripts will appear here for safe recovery.
            </p>
          </div>
        ) : (
          sorted.map((row) => {
            const isBusy = busyRef === row.reference_id;
            const contributorLabel = blindReviewGlobal ? maskAuthor(row.reference_id) : row.full_name;
            return (
              <div
                key={row.reference_id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '14px',
                  flexWrap: 'wrap',
                  padding: '13px 15px',
                  borderRadius: '12px',
                  border: '1px solid var(--sx-border)',
                  background: 'var(--sx-panel-solid)',
                }}
              >
                <div style={{ minWidth: 0, flex: '1 1 300px' }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '3px' }}>
                    <span style={{ fontFamily: 'monospace', fontSize: '11.5px', fontWeight: 800, color: 'var(--sx-accent)' }}>
                      {row.reference_id}
                    </span>
                    <span className="sx2-muted" style={{ fontSize: '11.5px' }}>
                      Deleted {formatDeletedAt(row.deleted_at)}
                      {row.deleted_by ? ` by ${row.deleted_by}` : ''}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '14.5px' }}>{row.title_description}</div>
                  <div className="sx2-muted" style={{ fontSize: '12px', marginTop: '2px' }}>
                    {contributorLabel} • {row.submission_type}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="sx2-btn-maroon"
                    disabled={isBusy}
                    onClick={() => void handleRestoreClick(row)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', fontSize: '12px' }}
                  >
                    <RotateCcw size={13} />
                    <span>{isBusy ? 'Working...' : 'Restore'}</span>
                  </button>

                  {canPermanentlyDelete && (
                    <button
                      type="button"
                      className="sx2-btn-danger"
                      disabled={isBusy}
                      onClick={() => {
                        setPermTarget(row);
                        setConfirmInput('');
                      }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 11px', fontSize: '12px' }}
                    >
                      <Trash2 size={13} />
                      <span>Delete Permanently</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Strict Permanent Delete Confirmation Modal (Web Master only) */}
      {permTarget && canPermanentlyDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm permanent deletion"
          onClick={() => {
            if (!busyRef) setPermTarget(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9995,
            background: 'rgba(18, 12, 13, 0.62)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '18px',
          }}
        >
          <form
            onSubmit={(e) => void handleConfirmPermanentDelete(e)}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '460px',
              background: 'var(--sx-panel-solid)',
              border: '1px solid rgba(185,28,28,0.5)',
              borderRadius: '16px',
              padding: '22px',
              boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#B91C1C' }}>
                <AlertTriangle size={18} />
                <strong style={{ fontSize: '15px' }}>Permanent Delete — Cannot Be Undone</strong>
              </div>
              <button
                type="button"
                className="sx2-btn-ghost"
                style={{ padding: '4px' }}
                disabled={Boolean(busyRef)}
                onClick={() => setPermTarget(null)}
              >
                <X size={15} />
              </button>
            </div>
            <p className="sx2-muted" style={{ margin: 0, fontSize: '13px', lineHeight: 1.55 }}>
              This will permanently remove <strong>{permTarget.reference_id}</strong> from the Supabase database. Type{' '}
              <code style={{ fontWeight: 800, color: '#B91C1C' }}>{permTarget.reference_id}</code> below to confirm.
            </p>
            <input
              autoFocus
              type="text"
              className="sx2-input"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              placeholder={permTarget.reference_id}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '4px' }}>
              <button type="button" className="sx2-btn-ghost" disabled={Boolean(busyRef)} onClick={() => setPermTarget(null)}>
                Cancel
              </button>
              <button
                type="submit"
                className="sx2-btn-danger"
                disabled={
                  Boolean(busyRef) ||
                  confirmInput.trim().toUpperCase() !== permTarget.reference_id.toUpperCase()
                }
                style={{
                  background:
                    confirmInput.trim().toUpperCase() === permTarget.reference_id.toUpperCase()
                      ? '#B91C1C'
                      : undefined,
                  color:
                    confirmInput.trim().toUpperCase() === permTarget.reference_id.toUpperCase()
                      ? '#FFFFFF'
                      : undefined,
                }}
              >
                {busyRef ? 'Deleting...' : 'Permanently Delete'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
});

export default RecycleBinViewer;
