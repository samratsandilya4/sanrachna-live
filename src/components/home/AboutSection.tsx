import React from 'react';

interface AboutSectionProps {
  themeSubText: string;
  sectionHeading: (kicker: string, title: string, align: 'left' | 'right') => React.ReactNode;
  reveal: (children: React.ReactNode, delay?: number) => React.ReactNode;
  objectivesCarousel: React.ReactNode;
}

export default function AboutSection({
  themeSubText,
  sectionHeading,
  reveal,
  objectivesCarousel,
}: AboutSectionProps) {
  return (
    <>
      <section id="about" className="page-section" style={{ paddingBottom: '28px', background: 'transparent' }}>
        {sectionHeading('Institutional Identity', 'About संRACHNA', 'left')}
        <div className="about-body-wrap">
          {reveal(
            <p style={{ marginBottom: '18px', color: themeSubText }}>
              संRACHNA brings student, faculty, staff, and alumni work together at GEC Godda.
            </p>,
            100
          )}
          {reveal(
            <p style={{ marginBottom: '18px', color: themeSubText }}>
              As GEC Godda's <strong style={{ color: '#8B1E24' }}>official college magazine</strong>, it presents original articles, poetry, artwork, and research from our community.
            </p>,
            200
          )}
          {reveal(
            <p style={{ fontWeight: 650, fontStyle: 'italic', color: '#152238', fontSize: 'clamp(18px, 2.2vw, 24px)', margin: 0 }}>
              More than an annual publication, it is a living archive of GEC Godda's voices, ideas, and milestones.
            </p>,
            300
          )}
        </div>
      </section>

      <section id="objectives" className="page-section" style={{ overflow: 'hidden', paddingTop: '36px', background: 'transparent' }}>
        {sectionHeading('Our Core Pillars', 'Objectives & Visions', 'right')}
        {reveal(objectivesCarousel, 100)}
      </section>
    </>
  );
}
