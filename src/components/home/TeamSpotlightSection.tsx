import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { lockSmoothScroll, unlockSmoothScroll } from '../../hooks/useSmoothScroll';

interface TeamGroup {
  id: string;
  category: string;
  subtitle: string;
  members: Array<{ name: string; role: string; badge: string; bio: string; avatarVariant: number }>;
}

interface TeamSpotlightSectionProps {
  open: boolean;
  onClose: () => void;
  filteredTeamGroups: TeamGroup[];
  selectedTeamFilter: string;
  setSelectedTeamFilter: (id: string) => void;
  isDarkMode: boolean;
  themeSubText: string;
  renderTeamStack: (group: TeamGroup) => React.ReactNode;
}

export default function TeamSpotlightSection({
  open,
  onClose,
  filteredTeamGroups,
  selectedTeamFilter,
  setSelectedTeamFilter,
  isDarkMode,
  themeSubText,
  renderTeamStack,
}: TeamSpotlightSectionProps) {
  useEffect(() => {
    if (!open) return;
    lockSmoothScroll();
    return unlockSmoothScroll;
  }, [open]);

  if (!open) return null;
  return createPortal((
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Editorial Board and Committees"
      data-lenis-prevent
      data-lenis-prevent-wheel
      data-lenis-prevent-touch
      style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', width: '100%', height: '100dvh', backgroundColor: 'rgba(30, 15, 18, 0.55)', backdropFilter: 'blur(12px)', padding: '20px', boxSizing: 'border-box', overscrollBehavior: 'contain' }}
      onClick={onClose}
    >
      <div
        className="glass-modal"
        data-lenis-prevent
        data-lenis-prevent-wheel
        data-lenis-prevent-touch
        style={{ display: 'flex', flexDirection: 'column', maxHeight: '88dvh', width: '100%', maxWidth: '1120px', minHeight: 0, overflow: 'hidden', padding: 'clamp(24px, 4vw, 48px)', boxSizing: 'border-box', position: 'relative' }}
        onClick={(event) => event.stopPropagation()}
      >
        <button aria-label="Close Team Modal" onClick={onClose} className="animated-close-btn" style={{ position: 'absolute', top: '24px', right: '24px', background: 'transparent', border: 'none', cursor: 'pointer', flexShrink: 0 }}>✕</button>
        <div style={{ flexShrink: 0, textAlign: 'center', marginBottom: '28px' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: isDarkMode ? '#D4AF37' : '#8B1E24', letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '6px' }}>The Faces Behind The Pages</div>
          <h2 className="elegant-heading" style={{ fontSize: 'clamp(28px, 4vw, 38px)', margin: '0 0 12px 0', color: isDarkMode ? '#FAF9F5' : '#152238' }}>Editorial Board & Committees</h2>
          <p style={{ margin: '0 auto', maxWidth: '640px', fontSize: '14.5px', color: themeSubText, lineHeight: 1.6 }}>Official Student & Faculty Committee of Sanrachna at Government Engineering College, Godda. Hover or tap on any team stack below to fan out the cards.</p>
        </div>
        <div style={{ flexShrink: 0, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px', marginBottom: '20px' }}>
          {[
            { id: 'all', label: 'All Teams' },
            { id: 'faculty', label: 'Faculty In-Charge' },
            { id: 'editor', label: 'Chief Editor' },
            { id: 'review', label: 'Review Team' },
            { id: 'photography', label: 'Photography Team' },
            { id: 'fine-arts', label: 'Fine Arts Team' },
            { id: 'graphic-content', label: 'Graphic Content Team' },
            { id: 'public-relations', label: 'Public Relations Team' },
          ].map((tab) => (
            <button key={tab.id} aria-label={`Filter by ${tab.label}`} onClick={() => setSelectedTeamFilter(tab.id)} className={`team-filter-pill ${selectedTeamFilter === tab.id ? 'active' : ''}`}>{tab.label}</button>
          ))}
        </div>
        <div
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', touchAction: 'pan-y', display: 'block', padding: '20px 24px 40px', boxSizing: 'border-box' }}
          onWheel={(event) => event.stopPropagation()}
          onTouchMove={(event) => event.stopPropagation()}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '40px' }}>
            {filteredTeamGroups.map((group) => (
              <div key={group.id} style={{ flexShrink: 0 }}>
                {renderTeamStack(group)}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  ), document.body);
}
