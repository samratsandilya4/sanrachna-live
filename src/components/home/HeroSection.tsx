import React from 'react';
import { EditorialHairline } from '../EditorialAtmosphere';

interface HeroSectionProps {
  themeText: string;
  themeSubText: string;
  reveal: (children: React.ReactNode, delay?: number) => React.ReactNode;
  liveTickerText: string;
  setAnnouncementsOpen: (open: boolean) => void;
  placement: 'marquee' | 'content';
  isDarkMode: boolean;
}

export default function HeroSection({ themeText, themeSubText, reveal, liveTickerText, setAnnouncementsOpen, placement, isDarkMode }: HeroSectionProps) {
  if (placement === 'marquee') {
    return (
      <div className="marquee-bar" onClick={() => setAnnouncementsOpen(true)} title="Click to view all announcements">
        <div className="marquee-track">
          <span>
            📢{' '}
            {liveTickerText ||
              'OFFICIAL ANNOUNCEMENT: Submissions Open for Inaugural Edition 2026 • Theme: The Zero (शून्य) • Send your original articles, poetry, and artwork to sanrachna.gecgodda@gmail.com • Click here for complete details & guidelines'}{' '}
            &nbsp;&bull;&nbsp;{' '}
          </span>
          <span>
            📢{' '}
            {liveTickerText ||
              'OFFICIAL ANNOUNCEMENT: Submissions Open for Inaugural Edition 2026 • Theme: The Zero (शून्य) • Send your original articles, poetry, and artwork to sanrachna.gecgodda@gmail.com • Click here for complete details & guidelines'}{' '}
            &nbsp;&bull;&nbsp;{' '}
          </span>
        </div>
      </div>
    );
  }

  return (
    <>
      <section id="home" className="page-section hero-editorial-section" style={{ borderTop: 'none', textAlign: 'center', maxWidth: '1100px' }}>
        <div className="hero-editorial-sunlight" aria-hidden="true" />
        <img
          src="/footer-flower.png"
          alt=""
          aria-hidden="true"
          className={`hero-botanical-watermark ${isDarkMode ? 'hero-botanical-watermark-dark' : 'hero-botanical-watermark-light'}`}
        />
        <div className="hero-editorial-content">
          {reveal(
            <h1 style={{ fontSize: 'clamp(34px, 5vw, 64px)', fontWeight: 700, lineHeight: 1.2, margin: '0 0 24px 0', color: themeText }}>
              Welcome to <span className="theme-welcome-text">संRACHNA !</span>
            </h1>,
            0
          )}
          {reveal(
            <p style={{ fontSize: 'clamp(17px, 2.2vw, 24px)', fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 500, lineHeight: 1.7, margin: '0 0 28px 0', color: themeSubText }}>
              Sanrachna is the official college magazine of Government Engineering College, Godda. Preserving academic achievements, creative writing, and institutional milestones across physical and digital editions.
            </p>,
            120
          )}
          {reveal(
            <p style={{ fontSize: 'clamp(15.5px, 2vw, 21px)', lineHeight: 1.85, color: themeSubText, margin: '0', fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
              <strong style={{ color: '#8B1E24' }}>Theme for Inaugural Edition 2026:</strong> <span style={{ fontStyle: 'italic', color: themeText }}>The Zero (शून्य)</span>. Write on origin, reset, silence, or new beginnings in science, culture, and campus life.
            </p>,
            240
          )}
        </div>
      </section>
      <EditorialHairline />
    </>
  );
}
