import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import {
  prefetchEditionsPage,
  prefetchGuidelinesPage,
  prefetchSubmissionPage,
} from '../../lib/routePrefetch';

interface NavbarProps {
  isDarkMode: boolean;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  setAnnouncementsOpen: (open: boolean) => void;
  setTeamOpen: (open: boolean) => void;
  setOpenSubmissionPortal: (open: boolean) => void;
  toggleTheme: () => void;
  navigateToGuidelines: () => void;
  scrollToSection: (id: string) => void;
  handleSecretLogoTap: () => void;
  themeIcon: React.ReactNode;
  creatorChargeRatio: number;
  startCreatorHold: () => void;
  cancelCreatorHold: () => void;
  themeText: string;
  themeSubText: string;
  showHeader?: boolean;
  showSidebar?: boolean;
  ambienceEnabled: boolean;
  toggleAmbience: () => void;
  secretPageEnabled: boolean;
}

export default function Navbar({
  isDarkMode,
  menuOpen,
  setMenuOpen,
  setAnnouncementsOpen,
  setTeamOpen,
  setOpenSubmissionPortal,
  toggleTheme,
  navigateToGuidelines,
  scrollToSection,
  handleSecretLogoTap,
  themeIcon,
  creatorChargeRatio,
  startCreatorHold,
  cancelCreatorHold,
  themeText,
  themeSubText,
  showHeader = true,
  showSidebar = true,
  ambienceEnabled,
  toggleAmbience,
  secretPageEnabled,
}: NavbarProps) {
  const navigate = useNavigate();

  return (
    <>
      {showHeader && <header className="editorial-header">
        <div className="header-content-wrapper">
          <div className="header-logos">
            <img src="/gec-logo.png" alt="GEC Godda Logo" className="header-logo-img" />
            <div className="header-separator" />
            <div className="sanrachna-logo-wrapper">
              <img src="/sanrachna-official-logo.png" alt="Sanrachna Logo" onClick={handleSecretLogoTap} style={{ height: '95px', width: 'auto', objectFit: 'contain', cursor: 'pointer' }} />
            </div>
          </div>
          <div className="header-text">
            <div className="desktop-header-grid">
              <h2 className="header-title" style={{ color: isDarkMode ? '#FAF9F5' : '#1E3A5F' }}>Government Engineering College, Godda</h2>
              <div className="desktop-sanrachna-cell"><span className="desktop-v-divider">|</span><span className="sanrachna-brown-brand">संRACHNA</span></div>
              <p className="header-subtitle" style={{ color: isDarkMode ? '#A1A1AA' : '#52525B' }}>Department of Higher, Technical Education and Skill Development</p>
              <div className="desktop-slogan-cell"><span className="desktop-v-divider-sub">|</span><span className="header-slogan-text">सृजन से निर्माण तक</span></div>
            </div>
            <div className="mobile-header-stack">
              <h2 className="mobile-college-title" style={{ color: isDarkMode ? '#FAF9F5' : '#1E3A5F' }}>Government Engineering College, Godda</h2>
              <div className="mobile-animated-line" />
              <span className="mobile-sanrachna-brown">संRACHNA</span>
            </div>
          </div>
        </div>
        <div className="nav-container">
          <button
            type="button"
            aria-label="Toggle seasonal ambience"
            aria-pressed={ambienceEnabled}
            onClick={toggleAmbience}
            className={`ambience-toggle-btn${ambienceEnabled ? '' : ' ambience-toggle-off'}`}
            title={ambienceEnabled ? 'Turn seasonal ambience off' : 'Turn seasonal ambience on'}
          >
            <Sparkles size={18} strokeWidth={1.8} aria-hidden="true" />
            {!ambienceEnabled && <span className="ambience-toggle-slash" aria-hidden="true" />}
          </button>
          <button aria-label={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'} onClick={toggleTheme} className="theme-toggle-btn" title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}>{themeIcon}</button>
          <button aria-label="Open Announcements" onClick={() => setAnnouncementsOpen(true)} className="announcements-btn" title="Announcements">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ overflow: 'visible' }}>
              <path className="animated-draw-path" d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
              <path className="animated-draw-path" d="M13.73 21a2 2 0 0 1-3.46 0"></path>
              <circle cx="18" cy="6" r="3" fill="#8B1E24" stroke="#FAF9F5" strokeWidth="1"></circle>
            </svg>
          </button>
          <button aria-label="Toggle Navigation Menu" onClick={() => setMenuOpen(!menuOpen)} className="glass-icon-btn" title="Toggle Menu">
            <span className="hamburger-line" style={{ transform: menuOpen ? 'translateY(7px) rotate(45deg)' : 'none' }} />
            <span className="hamburger-line" style={{ opacity: menuOpen ? 0 : 1 }} />
            <span className="hamburger-line" style={{ transform: menuOpen ? 'translateY(-7px) rotate(-45deg)' : 'none' }} />
          </button>
        </div>
      </header>}

      {showSidebar && <>
      <div data-lenis-prevent data-lenis-prevent-wheel data-lenis-prevent-touch className="sidebar-overlay" onClick={() => setMenuOpen(false)} style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(17, 24, 39, 0.4)', backdropFilter: 'blur(4px)', zIndex: 190, opacity: menuOpen ? 1 : 0, visibility: menuOpen ? 'visible' : 'hidden', transition: 'all 0.4s ease', overscrollBehavior: 'contain' }} />
      <div data-lenis-prevent data-lenis-prevent-wheel data-lenis-prevent-touch className={`sidebar-panel ${menuOpen ? 'open' : ''}`} style={{ position: 'fixed', top: 0, right: 0, height: '100dvh', maxHeight: '100dvh', width: '100%', maxWidth: '420px', backgroundColor: isDarkMode ? 'rgba(7, 11, 25, 0.98)' : 'rgba(250, 249, 245, 0.95)', backdropFilter: 'blur(25px)', zIndex: 200, borderLeft: '1px solid rgba(229, 228, 223, 0.8)', boxShadow: '-10px 0 50px rgba(0,0,0,0.1)', transform: menuOpen ? 'translateX(0)' : 'translateX(100%)', transition: 'transform 0.5s cubic-bezier(0.16, 1, 0.3, 1)', display: 'flex', flexDirection: 'column', padding: '40px', overflowY: 'auto', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', color: themeText }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '40px' }}>
          {secretPageEnabled ? (
            <span
              onPointerDown={startCreatorHold}
              onPointerUp={cancelCreatorHold}
              onPointerCancel={cancelCreatorHold}
              onPointerLeave={cancelCreatorHold}
              className="explore-text-shine"
              style={{ position: 'relative', display: 'inline-block', userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'none', paddingBottom: '5px' }}
            >
              Explore संRACHNA
              {creatorChargeRatio > 0 && (
                <span aria-hidden="true" style={{ position: 'absolute', left: 0, bottom: 0, height: '2px', width: `${Math.round(creatorChargeRatio * 100)}%`, borderRadius: '999px', background: 'linear-gradient(90deg, #A81D32, #D4AF37)', boxShadow: '0 0 10px rgba(212, 175, 55, 0.85)' }} />
              )}
            </span>
          ) : (
            <span aria-hidden="true" />
          )}
          <button aria-label="Close Sidebar" onClick={() => setMenuOpen(false)} className="animated-close-btn">✕</button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div
            className="sidebar-item"
            role="button"
            tabIndex={0}
            onMouseEnter={prefetchGuidelinesPage}
            onFocus={prefetchGuidelinesPage}
            onTouchStart={prefetchGuidelinesPage}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                navigateToGuidelines();
                setMenuOpen(false);
              }
            }}
            onClick={() => { navigateToGuidelines(); setMenuOpen(false); }}
          >
            <h4 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: 700, color: themeText, fontFamily: "'Playfair Display', serif" }}>Guidelines & Rules</h4>
            <p style={{ margin: 0, fontSize: '13px', color: themeSubText }}>Review submission criteria, fonts, and ethics.</p>
          </div>
          <div className="sidebar-item" onClick={() => { setTeamOpen(true); setMenuOpen(false); }}>
            <h4 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: 700, color: themeText, fontFamily: "'Playfair Display', serif" }}>Editorial Board</h4>
            <p style={{ margin: 0, fontSize: '13px', color: themeSubText }}>Meet the faculty and student team.</p>
          </div>
          <div
            className="sidebar-item"
            role="button"
            tabIndex={0}
            onMouseEnter={prefetchSubmissionPage}
            onFocus={prefetchSubmissionPage}
            onTouchStart={prefetchSubmissionPage}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setOpenSubmissionPortal(true);
                setMenuOpen(false);
              }
            }}
            onClick={() => { setOpenSubmissionPortal(true); setMenuOpen(false); }}
          >
            <h4 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: 700, color: themeText, fontFamily: "'Playfair Display', serif" }}>Submit Contribution</h4>
            <p style={{ margin: 0, fontSize: '13px', color: themeSubText }}>Send your entries through the editorial portal.</p>
          </div>
          <div
            className="sidebar-item"
            role="button"
            tabIndex={0}
            onMouseEnter={prefetchEditionsPage}
            onFocus={prefetchEditionsPage}
            onTouchStart={prefetchEditionsPage}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setMenuOpen(false);
                navigate('/editions');
              }
            }}
            onClick={() => { setMenuOpen(false); navigate('/editions'); }}
          >
            <h4 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: 700, color: isDarkMode ? '#D6C28F' : '#8B1E24', fontFamily: "'Playfair Display', serif" }}>Download Digital Editions</h4>
            <p style={{ margin: 0, fontSize: '13px', color: themeSubText }}>Browse the college magazine archive.</p>
          </div>
          <div className="sidebar-item" onClick={() => scrollToSection('contact')}>
            <h4 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: 700, color: themeText, fontFamily: "'Playfair Display', serif" }}>Contact Us</h4>
            <p style={{ margin: 0, fontSize: '13px', color: themeSubText }}>Get in touch with the editorial team.</p>
          </div>
        </div>
        <div style={{ marginTop: 'auto', paddingTop: '40px' }}>
          <div style={{ padding: '20px', background: 'linear-gradient(135deg, rgba(139,30,36,0.1), rgba(212,175,55,0.1))', borderRadius: '12px', border: '1px solid rgba(229, 228, 223, 0.8)' }}>
            <strong style={{ display: 'block', fontSize: '14px', color: themeText, marginBottom: '4px' }}>Edition I • 2026</strong>
            <span style={{ fontSize: '12px', color: '#D4AF37', fontWeight: 600 }}>Theme: The Zero (शून्य)</span>
          </div>
        </div>
      </div>
      </>}
    </>
  );
}
