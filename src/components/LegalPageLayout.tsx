import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import './LegalPageLayout.css';

export interface LegalSection {
  number: string;
  title: string;
  paragraphs: ReactNode[];
}

interface LegalPageLayoutProps {
  title: string;
  eyebrow: string;
  introduction: string;
  sections: LegalSection[];
  relatedPath: string;
  relatedTitle: string;
}

const THEME_STORAGE_KEY = 'sanrachna_theme';
const THEME_SYNC_EVENT = 'sanrachna-theme-change';
const OFFICIAL_EMAIL = 'sanrachna.gecgodda@gmail.com';

function readDocumentTheme(): boolean {
  return document.documentElement.dataset.theme === 'dark'
    || document.body.dataset.theme === 'dark'
    || document.documentElement.classList.contains('dark')
    || document.body.classList.contains('dark');
}

function readInitialTheme(): boolean {
  try {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (storedTheme === 'dark' || storedTheme === 'light') return storedTheme === 'dark';
  } catch (error) {
    console.error('Unable to read the selected theme.', error);
  }
  return readDocumentTheme();
}

function applyTheme(isDark: boolean): void {
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
  } catch (error) {
    console.error('Unable to save the selected theme.', error);
  }
  window.dispatchEvent(new CustomEvent(THEME_SYNC_EVENT, { detail: { isDarkMode: isDark } }));
}

export default function LegalPageLayout({
  title,
  eyebrow,
  introduction,
  sections,
  relatedPath,
  relatedTitle,
}: LegalPageLayoutProps) {
  const [isDark, setIsDark] = useState(readInitialTheme);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${title} | संRACHNA`;
    window.scrollTo(0, 0);

    const syncTheme = () => setIsDark(readDocumentTheme());
    const handleThemeEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ isDarkMode?: boolean }>).detail;
      if (typeof detail?.isDarkMode === 'boolean') setIsDark(detail.isDarkMode);
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY && (event.newValue === 'dark' || event.newValue === 'light')) {
        setIsDark(event.newValue === 'dark');
      }
    };

    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    observer.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    window.addEventListener(THEME_SYNC_EVENT, handleThemeEvent);
    window.addEventListener('storage', handleStorage);

    return () => {
      document.title = previousTitle;
      observer.disconnect();
      window.removeEventListener(THEME_SYNC_EVENT, handleThemeEvent);
      window.removeEventListener('storage', handleStorage);
    };
  }, [title]);

  return (
    <div className={`legal-page ${isDark ? 'legal-page-dark' : 'legal-page-light'}`}>
      <header className="legal-page-nav">
        <Link className="legal-back-link" to="/">← Back to Home</Link>
        <div className="legal-nav-meta">
          <span className="legal-updated">Last Updated: December 2026</span>
          <button
            type="button"
            className="legal-theme-toggle"
            onClick={() => {
              const nextTheme = !isDark;
              setIsDark(nextTheme);
              applyTheme(nextTheme);
            }}
            aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
          >
            {isDark ? 'Light Mode' : 'Dark Mode'}
          </button>
        </div>
      </header>

      <main className="legal-page-main">
        <article className="legal-document">
          <p className="legal-eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p className="legal-introduction">{introduction}</p>

          <div className="legal-opening-rule" aria-hidden="true" />
          <div className="legal-sections">
            {sections.map((section) => (
              <section className="legal-section" key={section.number}>
                <div className="legal-section-heading">
                  <span>{section.number}</span>
                  <h2>{section.title}</h2>
                </div>
                <div className="legal-section-copy">
                  {section.paragraphs.map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <footer className="legal-page-footer">
            <p>Questions about this document or editorial matters? Write to the Editorial Board.</p>
            <a href={`mailto:${OFFICIAL_EMAIL}`}>{OFFICIAL_EMAIL}</a>
            <div className="legal-related">
              <span>Related document</span>
              <Link to={relatedPath}>{relatedTitle} <span aria-hidden="true">→</span></Link>
            </div>
          </footer>
        </article>
      </main>
    </div>
  );
}
