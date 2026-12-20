import { useState, useEffect, useMemo } from 'react';
import type { PrintMode, StudioTab, SubmissionRow } from './types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  submissions: SubmissionRow[];
  onSelectSubmission: (refId: string) => void;
  onSwitchTab: (tab: StudioTab) => void;
  onToggleTheme: () => void;
  onOpenPrint: (mode: PrintMode) => void;
  selectedRef: string | null;
  canManageControls: boolean;
  canPrintCertificates: boolean;
  allowedTabs?: StudioTab[];
}

export default function CommandPalette({
  open,
  onClose,
  submissions,
  onSelectSubmission,
  onSwitchTab,
  onToggleTheme,
  onOpenPrint,
  selectedRef,
  canManageControls,
  canPrintCertificates,
  allowedTabs,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const actions = useMemo(() => {
    const canGo = (tab: StudioTab) =>
      allowedTabs ? allowedTabs.includes(tab) : true;

    const base: { id: string; label: string; tag: string; run: () => void }[] = [
      { id: 'theme', label: 'Switch Parchment / Espresso Theme', tag: 'Appearance', run: onToggleTheme },
    ];

    if (canGo('submissions')) {
      base.unshift(
        { id: 'tab-sub', label: 'Go to Manuscripts', tag: 'Navigation', run: () => onSwitchTab('submissions') },
        { id: 'dir', label: 'Print Full Submission Directory', tag: 'Export', run: () => onOpenPrint('shortlist') }
      );
    }
    if (canGo('toc')) {
      base.push({ id: 'tab-toc', label: 'Go to Issue Planner (TOC)', tag: 'Navigation', run: () => onSwitchTab('toc') });
    }
    if (canGo('announcements')) {
      base.push({ id: 'tab-ann', label: 'Go to Marquee & Notice Board', tag: 'Navigation', run: () => onSwitchTab('announcements') });
    }
    if (canGo('waitlist')) {
      base.push({ id: 'tab-wait', label: 'Go to Edition Waitlist', tag: 'Navigation', run: () => onSwitchTab('waitlist') });
    }
    if (canGo('board')) {
      base.push({ id: 'tab-board', label: 'Go to Editorial Board CMS', tag: 'Navigation', run: () => onSwitchTab('board') });
    }
    if (canGo('editions')) {
      base.push({ id: 'tab-editions', label: 'Go to Editions Archive CMS', tag: 'Navigation', run: () => onSwitchTab('editions') });
    }
    if (canGo('analytics')) {
      base.push({ id: 'tab-ana', label: 'Go to Issue Insights & Analytics', tag: 'Navigation', run: () => onSwitchTab('analytics') });
    }
    if (canGo('recycle_bin')) {
      base.push({ id: 'tab-bin', label: 'Go to Recycle Bin', tag: 'Navigation', run: () => onSwitchTab('recycle_bin') });
    }
    if (canGo('audit_log')) {
      base.push({ id: 'tab-audit', label: 'Go to Editorial Audit Log', tag: 'Navigation', run: () => onSwitchTab('audit_log') });
    }
    if (canManageControls && canGo('controls')) {
      base.push({ id: 'tab-ctl', label: 'Go to Portal Controls', tag: 'Navigation', run: () => onSwitchTab('controls') });
    }

    if (selectedRef && canPrintCertificates) {
      base.unshift(
        { id: 'cert', label: `Generate E-Certificate (${selectedRef})`, tag: 'Print', run: () => onOpenPrint('certificate') },
        { id: 'card', label: `Print Author Card (${selectedRef})`, tag: 'Print', run: () => onOpenPrint('author_card') }
      );
    }

    const q = query.trim().toLowerCase();
    const matchedEntries = canGo('submissions')
      ? submissions
          .filter(
            (s) =>
              !q ||
              s.full_name.toLowerCase().includes(q) ||
              s.reference_id.toLowerCase().includes(q) ||
              (s.title_description || '').toLowerCase().includes(q)
          )
          .slice(0, 6)
          .map((s) => ({
            id: `sub-${s.reference_id}`,
            label: `${s.full_name} — ${s.title_description}`,
            tag: s.reference_id,
            run: () => {
              onSwitchTab('submissions');
              onSelectSubmission(s.reference_id);
            },
          }))
      : [];

    const filteredActions = q
      ? base.filter((a) => a.label.toLowerCase().includes(q) || a.tag.toLowerCase().includes(q))
      : base;

    return [...matchedEntries, ...filteredActions];
  }, [query, submissions, selectedRef, canManageControls, canPrintCertificates, allowedTabs, onSwitchTab, onSelectSubmission, onToggleTheme, onOpenPrint]);

  if (!open) return null;

  return (
    <div className="sx2-cmd-backdrop" onClick={onClose}>
      <div className="sx2-cmd-box sx2-fade" onClick={(e) => e.stopPropagation()}>
        <input
          autoFocus
          type="text"
          className="sx2-cmd-input"
          placeholder="Type a command, author name, or SAN-2026 ID..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="sx2-cmd-list">
          {actions.length === 0 ? (
            <div className="sx2-muted" style={{ padding: '16px', textAlign: 'center' }}>
              No matching commands or entries.
            </div>
          ) : (
            actions.map((act) => (
              <button
                key={act.id}
                type="button"
                className="sx2-cmd-item"
                onClick={() => {
                  act.run();
                  onClose();
                }}
              >
                <span>{act.label}</span>
                <span style={{ fontSize: '11px', fontFamily: 'monospace', color: 'var(--sx-accent)' }}>
                  {act.tag}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}