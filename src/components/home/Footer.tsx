import { prefetchSubmissionPage } from '../../lib/routePrefetch';
import { Link } from 'react-router-dom';

interface FooterProps {
  isDarkMode: boolean;
  handleSecretLogoTap: () => void;
  scrollToSection: (id: string) => void;
  setTeamOpen: (open: boolean) => void;
  setAnnouncementsOpen: (open: boolean) => void;
  setOpenSubmissionPortal: (open: boolean) => void;
}

export default function Footer({
  isDarkMode,
  handleSecretLogoTap,
  scrollToSection,
  setTeamOpen,
  setAnnouncementsOpen,
  setOpenSubmissionPortal,
}: FooterProps) {
  return (
    <footer
      style={{
        position: 'relative',
        overflow: 'hidden',
        background: isDarkMode ? '#050814' : 'linear-gradient(180deg, #FAF9F5 0%, #F5EFE6 45%, #EBE0D0 100%)',
        borderTop: '2px solid transparent',
        borderImage: 'linear-gradient(90deg, #8B1E24, #D4AF37, #1E3A5F, #8B1E24) 1',
        padding: '64px 0 0 0',
        margin: 0,
        zIndex: 10,
        isolation: 'isolate',
      }}
    >
      <style>{`
        .theme-footer-grid { max-width: 1280px; margin: 0 auto; padding: 0 40px 44px 40px; display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 40px; position: relative; z-index: 5; }
        .theme-footer-left { max-width: 540px; display: flex; flex-direction: column; align-items: flex-start; text-align: left; }
        .theme-footer-right { display: flex; flex-direction: column; align-items: flex-end; text-align: right; gap: 8px; }
        .theme-footer-link { background: transparent; border: none; padding: 4px 0; font-size: 15px; font-weight: 600; color: ${isDarkMode ? '#D4D4D8' : '#3F3F46'}; cursor: pointer; transition: all 0.25s ease; font-family: 'Plus Jakarta Sans', sans-serif; text-decoration: none; }
        .theme-footer-link:hover { color: #D4AF37; transform: translateX(-4px); }
        .theme-footer-legal { position: relative; z-index: 3; display: flex; flex-wrap: wrap; gap: 14px; align-items: center; }
        .theme-footer-legal a { color: ${isDarkMode ? '#D4AF37' : '#7A5A18'}; font-size: 12px; font-weight: 600; text-decoration: none; text-underline-offset: 4px; }
        .theme-footer-legal a:hover { text-decoration: underline; }
        @keyframes pulseCta { 0%, 100% { transform: translateY(0); box-shadow: 0 8px 25px rgba(212, 175, 55, 0.2); } 50% { transform: translateY(-4px); box-shadow: 0 16px 35px rgba(212, 175, 55, 0.4); } }
        .footer-cta-pulse { animation: pulseCta 4s ease-in-out infinite; }
        @media (max-width: 768px) {
          .theme-footer-grid { padding: 0 20px 32px 20px; flex-direction: column; align-items: center; text-align: center; gap: 28px; }
          .theme-footer-left { align-items: center; text-align: center; }
          .theme-footer-right { align-items: center; text-align: center; width: 100%; }
          .theme-footer-link:hover { transform: translateY(-2px); }
        }
      `}</style>

      {isDarkMode && <div className="footer-botanical-glow" aria-hidden="true" />}
      <img
        src="/footer-flower.png"
        alt=""
        aria-hidden="true"
        loading="lazy"
        className={`footer-botanical-flower ${isDarkMode ? 'footer-botanical-flower-dark' : 'footer-botanical-flower-light'}`}
      />

      <div className="theme-footer-grid">
        <div className="theme-footer-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: '20px', marginBottom: '16px' }}>
            <div style={{ width: '70px', height: '56px', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', mixBlendMode: 'multiply', background: 'transparent', flexShrink: 0 }}>
              <img src="/sanrachna-official-logo.png" alt="Sanrachna Official Logo" onClick={handleSecretLogoTap} style={{ width: '56px', height: '56px', objectFit: 'contain', borderRadius: '50%', backgroundColor: '#ffffff', padding: '6px', boxShadow: '0 2px 4px rgba(0,0,0,0.15)', cursor: 'pointer' }} />
            </div>
            <div style={{ width: '2px', height: '44px', background: 'rgba(212, 175, 55, 0.4)' }} />
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'left' }}>
              <span className="sanrachna-brown-brand" style={{ fontSize: '28px', lineHeight: 1.1 }}>संRACHNA</span>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#D4AF37', letterSpacing: '0.8px', marginTop: '3px' }}>सृजन से निर्माण तक</span>
            </div>
          </div>
          <h3 style={{ margin: '8px 0 20px 0', fontSize: 'clamp(23px, 3.2vw, 34px)', fontFamily: "'Rozha One', 'Playfair Display', serif", fontWeight: 500, lineHeight: 1.4, color: isDarkMode ? '#FAF9F5' : '#1E3A5F' }}>
            सृजन से विचार, विचारों से सपने,<br />
            <span style={{ color: '#8B1E24' }}>सपनों से निर्माण</span> <span style={{ color: '#D4AF37' }}>।</span>
          </h3>
          <button
            type="button"
            onMouseEnter={prefetchSubmissionPage}
            onFocus={prefetchSubmissionPage}
            onTouchStart={prefetchSubmissionPage}
            onClick={() => setOpenSubmissionPortal(true)}
            className="liquid-glass-btn footer-cta-pulse"
            style={{ background: '#D4AF37', color: '#070B19', borderColor: '#D4AF37' }}
          >
            <span>Submit Your Creation →</span>
          </button>
        </div>

        <div className="theme-footer-right">
          <button onClick={() => scrollToSection('home')} className="theme-footer-link">Home Overview</button>
          <button onClick={() => scrollToSection('about')} className="theme-footer-link">About संRACHNA</button>
          <button onClick={() => scrollToSection('objectives')} className="theme-footer-link">Objectives & Visions</button>
          <button onClick={() => scrollToSection('submissions')} className="theme-footer-link">Guidelines & Ethics</button>
          <button onClick={() => setTeamOpen(true)} className="theme-footer-link">Editorial Board & Teams</button>
          <button onClick={() => setAnnouncementsOpen(true)} className="theme-footer-link">Official Announcements</button>
          <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid rgba(212, 175, 55, 0.2)', fontSize: '13px', color: isDarkMode ? '#A1A1AA' : '#52525B', lineHeight: 1.7 }}>
            <div><strong style={{ color: isDarkMode ? '#FAF9F5' : '#111827' }}>Edition I (2026):</strong> Theme: The Zero (शून्य)</div>
            <div><strong style={{ color: isDarkMode ? '#FAF9F5' : '#111827' }}>Contributions:</strong> Open for all Students & Faculty</div>
            <div style={{ marginTop: '8px', display: 'flex', gap: '14px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <a href="/Guidelines.pdf" download="Sanrachna_Guidelines_2026.pdf" style={{ color: '#D4AF37', fontWeight: 700, textDecoration: 'none', borderBottom: '1px solid #D4AF37' }}>Guidelines PDF ↓</a>
              <a href="/Template for Submission.pdf" download="Sanrachna_Template_2026.pdf" style={{ color: isDarkMode ? '#FAF9F5' : '#1E3A5F', fontWeight: 700, textDecoration: 'none', borderBottom: `1px solid ${isDarkMode ? '#FAF9F5' : '#1E3A5F'}` }}>Template PDF ↓</a>
            </div>
          </div>
        </div>
      </div>

      <div style={{ position: 'relative', background: isDarkMode ? '#03050B' : 'rgba(235, 224, 208, 0.95)', borderTop: '1px solid rgba(212, 175, 55, 0.25)', padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', fontSize: '13px', fontWeight: 600, color: isDarkMode ? '#A1A1AA' : '#1E3A5F' }}>
        <div style={{ position: 'relative', zIndex: 3, maxWidth: '1280px', width: '100%', margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>© 2026 <strong style={{ color: '#D4AF37' }}>संRACHNA Magazine</strong>, Government Engineering College, Godda.</div>
          <nav className="theme-footer-legal" aria-label="Legal links">
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/terms">Terms &amp; Conditions</Link>
          </nav>
          <button aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="liquid-glass-btn" style={{ padding: '8px 22px', fontSize: '12px', background: isDarkMode ? 'rgba(255,255,255,0.1)' : '#FAF9F5', borderColor: '#D4AF37', color: isDarkMode ? '#FAF9F5' : '#1E3A5F' }}>Back to Top ↑</button>
        </div>
      </div>
    </footer>
  );
}
