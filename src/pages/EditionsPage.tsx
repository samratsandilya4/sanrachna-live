import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type Lenis from 'lenis';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  Expand,
  FileText,
  List,
  Mail,
  Menu,
  Moon,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { lockSmoothScroll, unlockSmoothScroll } from '../hooks/useSmoothScroll';
import { prefetchGuidelinesPage, prefetchSubmissionPage } from '../lib/routePrefetch';
import { isSafeExternalResourceUrl } from '../lib/utils';
import './EditionsPage.css';

interface EditionPublication {
  published: boolean;
  pdfUrl: string;
  coverUrl: string;
}

interface ReaderResume {
  zoom: number;
  tone: ReaderTone;
  updatedAt: number;
}

type ReaderTone = 'original' | 'sepia' | 'night';
type ActiveSection = 'top' | 'poster' | 'chapters';

const EMPTY_PUBLICATION: EditionPublication = { published: false, pdfUrl: '', coverUrl: '' };
const READER_STORAGE_KEY = 'sanrachna_edition_reading_vol_01';
const THEME_STORAGE_KEY = 'sanrachna_theme';
const THEME_SYNC_EVENT = 'sanrachna-theme-change';
const OFFICIAL_EMAIL = 'sanrachna.gecgodda@gmail.com';
const LOGO_SRC = '/sanrachna-official-logo.png';
const DEFAULT_POSTER_SRC = '/the-zero-poster.jpeg';
const SEAL_CIRCUMFERENCE = 2 * Math.PI * 108;

const chapters = [
  {
    number: '01',
    title: 'Perspectives & Essays',
    description: 'Sharp takes, quiet reflections, and arguments that stay with you long after the page turns.',
  },
  {
    number: '02',
    title: 'Verse & Short Fiction',
    description: 'Poems written past midnight and short stories built from half-remembered moments.',
  },
  {
    number: '03',
    title: 'Fine Arts & Lens',
    description: 'Graphite strokes, bold ink, and photographs that hold still what everyone else walked past.',
  },
  {
    number: '04',
    title: 'Campus Chronicles',
    description: 'The corridors, the chaos, the friendships, and the ordinary days that quietly become memory.',
  },
];

function getReaderUrl(rawUrl: string): string {
  if (!isSafeExternalResourceUrl(rawUrl)) return '';
  if (rawUrl.startsWith('/')) return rawUrl.trim();
  try {
    const url = new URL(rawUrl.trim());
    if (url.hostname === 'drive.google.com') {
      const fileId = url.pathname.match(/^\/file\/d\/([^/]+)(?:\/view)?\/?$/)?.[1];
      if (fileId) return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
      if (url.pathname === '/open') {
        const openFileId = url.searchParams.get('id');
        if (openFileId) return `https://drive.google.com/file/d/${encodeURIComponent(openFileId)}/preview`;
      }
    }
    return url.toString();
  } catch {
    return '';
  }
}

function getDownloadUrl(rawUrl: string): string {
  if (!isSafeExternalResourceUrl(rawUrl)) return '';
  if (rawUrl.startsWith('/')) return rawUrl.trim();
  try {
    const url = new URL(rawUrl.trim());
    if (url.hostname === 'drive.google.com') {
      const fileId = url.pathname.match(/^\/file\/d\/([^/]+)(?:\/view)?\/?$/)?.[1];
      if (fileId) return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
      if (url.pathname === '/open') {
        const openFileId = url.searchParams.get('id');
        if (openFileId) return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(openFileId)}`;
      }
    }
    return url.toString();
  } catch {
    return '';
  }
}

function readStoredTheme(): boolean {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
  } catch (error) {
    console.error('Unable to read the saved theme.', error);
    return false;
  }
}

function readReaderResume(): ReaderResume | null {
  try {
    const raw = localStorage.getItem(READER_STORAGE_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const candidate = value as Partial<ReaderResume>;
    if (
      typeof candidate.zoom !== 'number' ||
      candidate.zoom < 0.75 ||
      candidate.zoom > 1.6 ||
      (candidate.tone !== 'original' && candidate.tone !== 'sepia' && candidate.tone !== 'night')
    ) return null;
    return {
      zoom: candidate.zoom,
      tone: candidate.tone,
      updatedAt: Number(candidate.updatedAt) || Date.now(),
    };
  } catch (error) {
    console.error('Unable to restore the saved reading settings.', error);
    return null;
  }
}

function getThemeFromEvent(event: Event): boolean | null {
  const detail = (event as CustomEvent<{ isDarkMode?: unknown }>).detail;
  return typeof detail?.isDarkMode === 'boolean' ? detail.isDarkMode : null;
}

function AmbientInkCanvas({ isDarkMode, paused }: { isDarkMode: boolean; paused: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !context || paused) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointer = { x: 0.5, y: 0.5, active: false };
    const tilt = { x: 0, y: 0 };
    let width = 1;
    let height = 1;
    let frameId = 0;
    let particles: Array<{ x: number; y: number; vx: number; vy: number; radius: number; tone: number }> = [];
    const tones = isDarkMode
      ? ['rgba(107, 15, 26, ', 'rgba(58, 8, 16, ']
      : ['rgba(122, 19, 24, ', 'rgba(21, 34, 56, '];

    const paint = (time: number) => {
      context.clearRect(0, 0, width, height);
      const pointerX = pointer.active ? (pointer.x - 0.5) * width * 0.12 : 0;
      const pointerY = pointer.active ? (pointer.y - 0.5) * height * 0.12 : 0;
      particles.forEach((particle) => {
        if (!reducedMotion) {
          particle.x += particle.vx;
          particle.y += particle.vy;
          if (particle.x < -particle.radius) particle.x = width + particle.radius;
          if (particle.x > width + particle.radius) particle.x = -particle.radius;
          if (particle.y < -particle.radius) particle.y = height + particle.radius;
          if (particle.y > height + particle.radius) particle.y = -particle.radius;
        }
        const drift = Math.sin(time * 0.00012 + particle.tone) * 8;
        const x = particle.x + pointerX + tilt.x * 16;
        const y = particle.y + pointerY + tilt.y * 16 + drift;
        const gradient = context.createRadialGradient(x, y, 0, x, y, particle.radius);
        const alpha = isDarkMode ? '0.14' : particle.tone === 0 ? '0.08' : '0.07';
        gradient.addColorStop(0, `${tones[particle.tone]}${alpha})`);
        gradient.addColorStop(1, `${tones[particle.tone]}0)`);
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(x, y, particle.radius, 0, Math.PI * 2);
        context.fill();
      });
      if (!reducedMotion && !document.hidden) frameId = window.requestAnimationFrame(paint);
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = window.matchMedia('(max-width: 767px)').matches ? 24 : 46;
      particles = Array.from({ length: count }, (_, index) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.14,
        vy: (Math.random() - 0.5) * 0.1,
        radius: 24 + Math.random() * 72,
        tone: index % tones.length,
      }));
      paint(0);
    };

    const handlePointerMove = (event: globalThis.PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = (event.clientX - rect.left) / Math.max(1, rect.width);
      pointer.y = (event.clientY - rect.top) / Math.max(1, rect.height);
      pointer.active = true;
      if (reducedMotion) paint(0);
    };
    const handlePointerLeave = () => { pointer.active = false; };
    const handleOrientation = (event: DeviceOrientationEvent) => {
      tilt.x = Math.max(-1, Math.min(1, (event.gamma ?? 0) / 45));
      tilt.y = Math.max(-1, Math.min(1, (event.beta ?? 0) / 60));
    };
    const handleVisibility = () => {
      if (document.hidden) window.cancelAnimationFrame(frameId);
      else if (!reducedMotion) frameId = window.requestAnimationFrame(paint);
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('deviceorientation', handleOrientation, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('deviceorientation', handleOrientation);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isDarkMode, paused]);

  return <canvas ref={canvasRef} className="edition-ink-canvas" aria-hidden="true" />;
}

export default function EditionsPage({ lenis }: { lenis: Lenis | null }) {
  const navigate = useNavigate();
  const pageRef = useRef<HTMLDivElement>(null);
  const posterRef = useRef<HTMLElement>(null);
  const chapterRef = useRef<HTMLElement>(null);
  const chapterRowRefs = useRef<Array<HTMLElement | null>>([]);
  const manualChapterScrollYRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);

  const [isDarkMode, setIsDarkMode] = useState(readStoredTheme);
  const [publication, setPublication] = useState<EditionPublication>(EMPTY_PUBLICATION);
  const [dockVisible, setDockVisible] = useState(false);
  const [mobileDockOpen, setMobileDockOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  const [activeSection, setActiveSection] = useState<ActiveSection>('top');
  const [activeChapter, setActiveChapter] = useState(0);
  const [isHoldingSeal, setIsHoldingSeal] = useState(false);
  const [manifestoOpen, setManifestoOpen] = useState(false);
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [waitlistName, setWaitlistName] = useState('');
  const [waitlistEmail, setWaitlistEmail] = useState('');
  const [waitlistError, setWaitlistError] = useState('');
  const [waitlistSuccess, setWaitlistSuccess] = useState(false);
  const [waitlistSaving, setWaitlistSaving] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerTone, setReaderTone] = useState<ReaderTone>(() => readReaderResume()?.tone ?? 'original');
  const [readerZoom, setReaderZoom] = useState(() => readReaderResume()?.zoom ?? 1);
  const [hasResume, setHasResume] = useState(() => readReaderResume() !== null);
  const [focusDimmer, setFocusDimmer] = useState(false);
  const [readerError, setReaderError] = useState('');
  const [emailCopied, setEmailCopied] = useState(false);
  const readerRef = useRef<HTMLElement>(null);

  const readerUrl = publication.published ? getReaderUrl(publication.pdfUrl) : '';
  const downloadUrl = publication.published ? getDownloadUrl(publication.pdfUrl) : '';
  const editionCoverUrl = isSafeExternalResourceUrl(publication.coverUrl) ? publication.coverUrl.trim() : '';
  const posterSrc = editionCoverUrl || DEFAULT_POSTER_SRC;
  const isPublished = publication.published && Boolean(readerUrl && downloadUrl);
  const isOverlayOpen = waitlistOpen || readerOpen || manifestoOpen;

  const updatePublication = useCallback((data: Record<string, unknown> | null) => {
    if (!data) {
      setPublication(EMPTY_PUBLICATION);
      return;
    }
    const pdfUrl = typeof data.edition_pdf_url === 'string' && isSafeExternalResourceUrl(data.edition_pdf_url)
      ? data.edition_pdf_url.trim()
      : '';
    const coverUrl = typeof data.edition_cover_url === 'string' && isSafeExternalResourceUrl(data.edition_cover_url)
      ? data.edition_cover_url.trim()
      : '';
    setPublication({
      published: data.edition_published === true && Boolean(pdfUrl),
      pdfUrl,
      coverUrl,
    });
  }, []);

  useEffect(() => {
    let active = true;
    const loadPublication = async () => {
      const { data, error } = await supabase
        .from('portal_settings')
        .select('edition_published, edition_pdf_url, edition_cover_url')
        .eq('id', 'sanrachna_2026')
        .maybeSingle();
      if (!active) return;
      if (error) {
        updatePublication(null);
        console.error('Unable to load edition publication settings.', error);
        return;
      }
      updatePublication(data as Record<string, unknown> | null);
    };

    void loadPublication();
    const channel = supabase
      .channel('public-edition-publication')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'portal_settings',
        filter: 'id=eq.sanrachna_2026',
      }, (payload) => {
        updatePublication(payload.new as Record<string, unknown>);
      })
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [updatePublication]);

  useEffect(() => {
    const previousBodyBackground = document.body.style.background;
    const previousDocumentBackground = document.documentElement.style.background;
    const background = isDarkMode ? '#0A0908' : '#F4F0E6';
    document.body.style.background = background;
    document.documentElement.style.background = background;
    document.documentElement.dataset.theme = isDarkMode ? 'dark' : 'light';
    document.documentElement.style.colorScheme = isDarkMode ? 'dark' : 'light';
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDarkMode ? 'dark' : 'light');
    } catch (error) {
      console.error('Unable to save the selected theme.', error);
    }
    window.dispatchEvent(new CustomEvent(THEME_SYNC_EVENT, { detail: { isDarkMode } }));
    return () => {
      document.body.style.background = previousBodyBackground;
      document.documentElement.style.background = previousDocumentBackground;
    };
  }, [isDarkMode]);

  useEffect(() => {
    const handleThemeChange = (event: Event) => {
      const value = getThemeFromEvent(event);
      if (value !== null) setIsDarkMode(value);
    };
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY && (event.newValue === 'dark' || event.newValue === 'light')) {
        setIsDarkMode(event.newValue === 'dark');
      }
    };
    window.addEventListener(THEME_SYNC_EVENT, handleThemeChange);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(THEME_SYNC_EVENT, handleThemeChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;
    const reveals = root.querySelectorAll<HTMLElement>('[data-reveal]');
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.setAttribute('data-revealed', 'true');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach((item) => revealObserver.observe(item));

    const sectionObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        if (entry.target === posterRef.current) setActiveSection('poster');
        if (entry.target === chapterRef.current) setActiveSection('chapters');
      });
    }, { rootMargin: '-40% 0px -40% 0px' });
    if (posterRef.current) sectionObserver.observe(posterRef.current);
    if (chapterRef.current) sectionObserver.observe(chapterRef.current);

    const updateDockVisibility = () => {
      const visible = window.scrollY > 140;
      setDockVisible(visible);
      if (!visible) setMobileDockOpen(false);
    };
    const updateActiveChapter = () => {
      const section = chapterRef.current;
      if (!section) return;

      const scrollY = window.scrollY;
      const manualScrollY = manualChapterScrollYRef.current;
      if (manualScrollY !== null) {
        if (Math.abs(scrollY - manualScrollY) <= 60) return;
        manualChapterScrollYRef.current = null;
      }

      const sectionRect = section.getBoundingClientRect();
      const focalLine = window.innerHeight * 0.48;
      let nextChapter = 0;

      if (sectionRect.top > focalLine) {
        nextChapter = 0;
      } else if (sectionRect.bottom < focalLine) {
        nextChapter = chapters.length - 1;
      } else {
        let closestDistance = Number.POSITIVE_INFINITY;
        chapterRowRefs.current.forEach((row, index) => {
          if (!row) return;
          const rowRect = row.getBoundingClientRect();
          const distance = Math.abs(rowRect.top + rowRect.height / 2 - focalLine);
          if (distance < closestDistance) {
            closestDistance = distance;
            nextChapter = index;
          }
        });
      }

      setActiveChapter((current) => current === nextChapter ? current : nextChapter);
    };
    let scrollFrame = 0;
    const handleScroll = () => {
      if (scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = 0;
        updateDockVisibility();
        updateActiveChapter();
      });
    };
    updateDockVisibility();
    updateActiveChapter();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      revealObserver.disconnect();
      sectionObserver.disconnect();
      window.removeEventListener('scroll', handleScroll);
      if (scrollFrame) window.cancelAnimationFrame(scrollFrame);
    };
  }, []);

  useEffect(() => {
    if (!isOverlayOpen) return;
    lockSmoothScroll();
    return unlockSmoothScroll;
  }, [isOverlayOpen]);

  useEffect(() => {
    if (!readerOpen) return;
    try {
      localStorage.setItem(READER_STORAGE_KEY, JSON.stringify({
        zoom: readerZoom,
        tone: readerTone,
        updatedAt: Date.now(),
      } satisfies ReaderResume));
    } catch (error) {
      console.error('Unable to save reading progress.', error);
    }
  }, [readerOpen, readerTone, readerZoom]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setReaderOpen(false);
        setWaitlistOpen(false);
        setManifestoOpen(false);
        setMobileDockOpen(false);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, []);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
    };
  }, []);

  const scrollToSection = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    if (lenis) lenis.scrollTo(target, { offset: -84, duration: 0.95 });
    else target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setMobileDockOpen(false);
  };

  const openWaitlist = () => {
    setWaitlistOpen(true);
    setWaitlistSuccess(false);
    setWaitlistError('');
    setMobileDockOpen(false);
  };

  const openReader = (withHaptic = true) => {
    if (!readerUrl) return;
    setReaderError('');
    try {
      localStorage.setItem(READER_STORAGE_KEY, JSON.stringify({
        zoom: readerZoom,
        tone: readerTone,
        updatedAt: Date.now(),
      } satisfies ReaderResume));
      setHasResume(true);
    } catch (error) {
      console.error('Unable to save reading progress.', error);
    }
    setReaderOpen(true);
    if (withHaptic && typeof navigator.vibrate === 'function') navigator.vibrate(10);
  };

  const navigateToSubmission = () => navigate('/', { state: { openSubmissionPortal: true } });

  const handleWaitlistSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = waitlistName.trim();
    const email = waitlistEmail.trim().toLowerCase();
    if (!name || name.length > 120) {
      setWaitlistError('Enter your name (up to 120 characters).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setWaitlistError('Enter a valid email address.');
      return;
    }

    setWaitlistSaving(true);
    setWaitlistError('');
    try {
      const { error } = await supabase.from('edition_waitlist').insert({
        name,
        email,
        edition: 'vol-01-2026',
      });
      if (error && error.code !== '23505') throw error;
      setWaitlistSuccess(true);
    } catch (error) {
      console.error('Unable to register the edition waitlist entry.', error);
      setWaitlistError('We could not register your details right now. Please try again.');
    } finally {
      setWaitlistSaving(false);
    }
  };

  const beginSealHold = () => {
    if (holdTimerRef.current !== null) return;
    setIsHoldingSeal(true);
    navigator.vibrate?.(10);
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      setIsHoldingSeal(false);
      setManifestoOpen(true);
      navigator.vibrate?.(10);
    }, 700);
  };

  const endSealHold = () => {
    if (holdTimerRef.current === null) {
      setIsHoldingSeal(false);
      return;
    }
    window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = null;
    setIsHoldingSeal(false);
  };

  const handleSealKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (!event.repeat) beginSealHold();
  };

  const handleMagneticMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return;
    const target = event.target instanceof HTMLElement
      ? event.target.closest<HTMLElement>('.edition-magnetic')
      : null;
    if (!target) return;
    const bounds = target.getBoundingClientRect();
    const x = event.clientX - bounds.left - bounds.width / 2;
    const y = event.clientY - bounds.top - bounds.height / 2;
    target.style.setProperty('translate', `${x * 0.07}px ${y * 0.05 - 1}px`);
  };

  const handleMagneticLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target instanceof HTMLElement
      ? event.target.closest<HTMLElement>('.edition-magnetic')
      : null;
    const next = event.relatedTarget;
    if (target && (!(next instanceof Node) || !target.contains(next))) {
      target.style.removeProperty('translate');
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await readerRef.current?.requestFullscreen();
    } catch (error) {
      console.error('Unable to change reader fullscreen mode.', error);
      setReaderError('Fullscreen could not be opened in this browser.');
    }
  };

  const copyOfficialEmail = async () => {
    try {
      await navigator.clipboard.writeText(OFFICIAL_EMAIL);
      setEmailCopied(true);
      window.setTimeout(() => setEmailCopied(false), 1800);
    } catch (error) {
      console.error('Unable to copy the editorial email address.', error);
    }
  };

  const toggleTheme = () => setIsDarkMode((dark) => !dark);

  const dockAction = (action: ActiveSection | 'home' | 'guidelines' | 'notify' | 'theme') => {
    if (action === 'home') navigate('/');
    else if (action === 'top') scrollToSection('edition-top');
    else if (action === 'poster') scrollToSection('edition-poster');
    else if (action === 'chapters') scrollToSection('edition-chapters');
    else if (action === 'guidelines') navigate('/guidelines');
    else if (action === 'notify') {
      if (isPublished) openReader();
      else openWaitlist();
    }
    else toggleTheme();
  };

  const renderDockActions = () => (
    <>
      <button type="button" className="edition-pill-logo edition-magnetic edition-pill-item" onClick={() => dockAction('top')} aria-label="Sanrachna, back to top" data-tip="Top">
        <img src={LOGO_SRC} alt="Sanrachna" />
      </button>
      <a className="edition-pill-link edition-magnetic edition-pill-item" href="/" aria-label="Main Site" onClick={(event) => { event.preventDefault(); dockAction('home'); }} data-tip="Main Site">
        <ArrowLeft size={15} /><span>Main Site</span>
      </a>
      <button type="button" className={`edition-pill-action edition-magnetic edition-pill-item ${activeSection === 'poster' ? 'is-active' : ''}`} onClick={() => dockAction('poster')} aria-label="Volume 01" data-tip="Vol. 01">
        <BookOpen size={17} />
        <span>Vol. 01</span>
        {activeSection === 'poster' && <i className="edition-pill-dot" aria-hidden="true" />}
      </button>
      <button type="button" className={`edition-pill-action edition-magnetic edition-pill-item ${activeSection === 'chapters' ? 'is-active' : ''}`} onClick={() => dockAction('chapters')} aria-label="Chapters" data-tip="Chapters">
        <List size={17} />
        <span>Chapters</span>
        {activeSection === 'chapters' && <i className="edition-pill-dot" aria-hidden="true" />}
      </button>
      <button
        type="button"
        className="edition-pill-action edition-magnetic edition-pill-item"
        onMouseEnter={prefetchGuidelinesPage}
        onFocus={prefetchGuidelinesPage}
        onTouchStart={prefetchGuidelinesPage}
        onClick={() => dockAction('guidelines')}
        aria-label="Guidelines"
        data-tip="Guidelines"
      >
        <FileText size={17} /><span>Guidelines</span>
      </button>
      <button type="button" className="edition-pill-action edition-magnetic edition-pill-item" onClick={() => dockAction('notify')} aria-label={isPublished ? 'Read the edition' : 'Notify me'} data-tip={isPublished ? 'Read' : 'Notify'}>
        {isPublished ? <BookOpen size={17} /> : <Mail size={17} />}
        <span>{isPublished ? 'Read' : 'Notify'}</span>
      </button>
      <button type="button" className="edition-pill-action edition-theme-pill edition-magnetic edition-pill-item" onClick={() => dockAction('theme')} aria-label={isDarkMode ? 'Switch to light theme' : 'Switch to dark theme'} data-tip="Theme">
        {isDarkMode ? <Sun size={17} /> : <Moon size={17} />}
        <span>{isDarkMode ? 'Light' : 'Dark'}</span>
      </button>
    </>
  );

  return (
    <div
      className={`edition-page ${isDarkMode ? 'edition-dark' : 'edition-light'}`}
      ref={pageRef}
      onPointerMove={handleMagneticMove}
      onPointerOut={handleMagneticLeave}
    >
      <div className="edition-background-layers" aria-hidden="true">
        <AmbientInkCanvas isDarkMode={isDarkMode} paused={readerOpen} />
        <svg className="edition-film-grain">
          <filter id="edition-grain-filter">
            <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
          </filter>
          <rect width="100%" height="100%" filter="url(#edition-grain-filter)" />
        </svg>
      </div>

      <nav
        className={`edition-top-pill ${dockVisible && !isMobile ? 'is-docked' : ''} ${dockVisible && isMobile ? 'is-mobile-hidden' : ''}`}
        aria-label="Edition navigation"
      >
          {renderDockActions()}
      </nav>

      {isMobile && dockVisible && (
        <div className={`edition-mobile-dock ${mobileDockOpen ? 'is-open' : ''}`}>
          {mobileDockOpen && (
            <nav className="edition-mobile-dock-menu" aria-label="Quick edition links">
              {renderDockActions()}
            </nav>
          )}
          <button
            type="button"
            className="edition-mobile-dock-toggle edition-magnetic"
            onClick={() => setMobileDockOpen((open) => !open)}
            aria-label={mobileDockOpen ? 'Close quick links' : 'Open quick links'}
            aria-expanded={mobileDockOpen}
          >
            {mobileDockOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      )}

      <main className="edition-main">
        <section className="edition-hero" id="edition-top" aria-labelledby="edition-title">
          <div className="edition-hero-copy">
            <p className="edition-status-pill">
              <i aria-hidden="true" /> VOLUME 01 <span>•</span> {isPublished ? 'OUT NOW' : 'AVAILABLE SOON'}
            </p>
            <p className="edition-kicker edition-line-mask"><span>SANRACHNA</span></p>
            <h1 className="edition-line-mask" id="edition-title"><span>The Zero</span></h1>
            <p className="edition-hero-lead edition-line-mask">
              <span>Before the first word hits paper, there is silence. Volume 01 begins right there.</span>
            </p>
            <p className="edition-hero-description edition-line-mask">
              <span>Every story on campus starts as an unfinished thought in a notebook margin, a late-night hostel conversation, or a frame caught between lectures. Volume 01 gathers the voices that chose to begin.</span>
            </p>
            <div className="edition-hero-actions">
              {isPublished ? (
                <>
                  <button type="button" className="edition-button edition-button-primary edition-magnetic" onClick={() => openReader()}>
                    <BookOpen size={16} /> {hasResume ? 'Resume Reading' : 'Read in Cinema Mode'}
                  </button>
                  <a className="edition-button edition-button-secondary edition-magnetic" href={downloadUrl} target="_blank" rel="noreferrer" download>
                    <Download size={15} /> Download HD PDF
                  </a>
                </>
              ) : (
                <>
                  <button type="button" className="edition-button edition-button-primary edition-magnetic" onClick={openWaitlist}>
                    <Mail size={16} /> Notify Me on Release
                  </button>
                  <button
                    type="button"
                    className="edition-button edition-button-secondary edition-magnetic"
                    onMouseEnter={prefetchSubmissionPage}
                    onFocus={prefetchSubmissionPage}
                    onTouchStart={prefetchSubmissionPage}
                    onClick={navigateToSubmission}
                  >
                    Submit Your Work <ArrowRight size={15} />
                  </button>
                </>
              )}
            </div>
          </div>

          <figure
            className="edition-poster-frame"
            id="edition-poster"
            ref={posterRef}
          >
            <div className="edition-poster-artwork">
              <img
                className="edition-poster-image"
                src={posterSrc}
                alt="The Zero Volume 01 edition poster"
                loading="eager"
                fetchPriority="high"
                decoding="async"
              />
              <span className="edition-poster-sheen" aria-hidden="true" />
            </div>
          </figure>
        </section>

        <section className="edition-press-band" aria-labelledby="press-band-title">
          <div className="edition-press-inner">
            <div className="edition-press-note">
              <p className="edition-kicker" data-reveal="">THE EDITORIAL DESK</p>
              <h2 data-reveal="" id="press-band-title">A beginning made<br />by many hands.</h2>
              <p data-reveal="">
                A page is only the start. The voices inside it make the record, and the record makes room for what comes next.
              </p>
              <dl className="edition-metadata-strip" data-reveal="">
                <div><dt>Status</dt><dd>{isPublished ? 'Published' : 'Available Soon'}</dd></div>
                <div><dt>Format</dt><dd>Digital &amp; Print</dd></div>
                <div><dt>Languages</dt><dd>Hindi &amp; English</dd></div>
              </dl>
            </div>
            <div className="edition-seal-column" data-reveal="">
              <button
                type="button"
                className={`edition-press-seal ${isHoldingSeal ? 'is-holding' : ''}`}
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  beginSealHold();
                }}
                onPointerUp={endSealHold}
                onPointerLeave={endSealHold}
                onPointerCancel={endSealHold}
                onKeyDown={handleSealKeyDown}
                onKeyUp={endSealHold}
                onBlur={endSealHold}
                aria-label="Press and hold the seal for 700 milliseconds to read the manifesto"
                aria-keyshortcuts="Space Enter"
                title="Hold to read the manifesto"
              >
                <div className="seal-layer-outer">
                  <svg className="edition-seal-svg" viewBox="0 0 240 240" width="100%" height="100%" aria-hidden="true">
                    <defs>
                      <path id="edition-seal-type-path" d="M120,120 m-110,0 a110,110 0 1,1 220,0 a110,110 0 1,1 -220,0" />
                    </defs>
                    <circle cx="120" cy="120" r="117" />
                    <circle cx="120" cy="120" r="112" />
                    <text>
                      <textPath href="#edition-seal-type-path" startOffset="50%" textAnchor="middle">
                        SANRACHNA • VOLUME ONE • THE ZERO • MMXXVI •
                      </textPath>
                    </text>
                  </svg>
                </div>
                <div className="seal-layer-inner">
                  <svg className="edition-seal-svg" viewBox="0 0 240 240" width="100%" height="100%" aria-hidden="true">
                    <circle cx="120" cy="120" r="79" />
                    <circle cx="120" cy="120" r="70" />
                  </svg>
                </div>
                <div className="seal-layer-progress">
                  <svg className="edition-seal-svg" viewBox="0 0 240 240" width="100%" height="100%" aria-hidden="true">
                    <defs>
                      <linearGradient id="edition-seal-progress-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="var(--edition-accent)" />
                        <stop offset="100%" stopColor="var(--edition-secondary)" />
                      </linearGradient>
                    </defs>
                    <circle
                      className="edition-seal-progress"
                      cx="120"
                      cy="120"
                      r="108"
                      strokeDasharray={SEAL_CIRCUMFERENCE}
                      style={{ strokeDashoffset: isHoldingSeal ? 0 : SEAL_CIRCUMFERENCE }}
                    />
                  </svg>
                </div>
                <div className="seal-layer-logo">
                  <span className="edition-seal-logo"><img src={LOGO_SRC} alt="" /></span>
                </div>
              </button>
              <p className="edition-press-hold-cue">Hold seal to read the manifesto</p>
            </div>
          </div>
        </section>

        <section className="edition-chapters-section" id="edition-chapters" ref={chapterRef} aria-labelledby="chapters-title">
          <div className="edition-chapters-inner">
            <div className="edition-chapters-heading" data-reveal="">
              <p className="edition-kicker">INSIDE THE VOLUME</p>
              <h2 id="chapters-title">Four chapters,<br />one shared beginning.</h2>
            </div>
            <div className="edition-chapter-list">
              {chapters.map((chapter, index) => (
                <article
                  className={`edition-chapter ${activeChapter === index ? 'is-active' : ''}`}
                  key={chapter.number}
                  ref={(element) => { chapterRowRefs.current[index] = element; }}
                >
                  <button
                    type="button"
                    className="edition-chapter-trigger"
                    aria-expanded={activeChapter === index}
                    onClick={() => {
                      manualChapterScrollYRef.current = window.scrollY;
                      setActiveChapter((current) => current === index ? -1 : index);
                    }}
                    onMouseEnter={() => {
                      if (!window.matchMedia('(pointer: fine)').matches) return;
                      manualChapterScrollYRef.current = window.scrollY;
                      setActiveChapter(index);
                    }}
                  >
                    <span className="edition-chapter-number">{chapter.number}</span>
                    <span className="edition-chapter-title">{chapter.title}</span>
                    <span className="edition-chapter-toggle" aria-hidden="true"><ChevronDown size={17} /></span>
                  </button>
                  <div className="edition-chapter-preview" aria-hidden={activeChapter !== index}>
                    <div className="edition-chapter-preview-inner">
                      <p>{chapter.description}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="edition-footer">
        <div className="footer-botanical-glow" aria-hidden="true" />
        <img
          src="/footer-flower.png"
          alt=""
          aria-hidden="true"
          loading="lazy"
          className="footer-botanical-flower footer-botanical-flower-dark"
        />
        <div className="edition-footer-inner">
          <div className="edition-footer-top">
            <div className="edition-footer-brand">
              <span className="edition-footer-logo"><img src={LOGO_SRC} alt="Sanrachna" /></span>
              <div>
                <p className="edition-footer-brand-title">SANRACHNA</p>
                <p className="edition-footer-eyebrow">The Annual Literary &amp; Visual Press</p>
              </div>
            </div>
            <nav className="edition-footer-links" aria-label="Footer links">
              <p>QUICK LINKS</p>
              <a href="/" onClick={(event) => { event.preventDefault(); navigate('/'); }}>
                Main Website
              </a>
              <a href="/guidelines" onClick={(event) => { event.preventDefault(); navigate('/guidelines'); }}>
                Guidelines
              </a>
              <button type="button" onClick={() => scrollToSection('edition-poster')}>
                Volume 01
              </button>
              <button type="button" onClick={() => scrollToSection('edition-chapters')}>
                Chapters
              </button>
            </nav>
            <div className="edition-footer-contact">
              <p>THE PRESSROOM</p>
              <button type="button" className="edition-email-pill edition-magnetic" onClick={() => void copyOfficialEmail()} aria-label={`Copy ${OFFICIAL_EMAIL}`}>
                <Mail size={16} />
                <span>{OFFICIAL_EMAIL}</span>
                {emailCopied ? <Check size={15} /> : <Copy size={14} />}
              </button>
              <button type="button" className="edition-footer-notify" onClick={isPublished ? () => openReader() : openWaitlist}>
                {isPublished ? 'Read the edition' : 'Notify Me'} <ArrowRight size={14} />
              </button>
            </div>
          </div>
          <div className="edition-footer-bottom">
            <span>© 2026 SANRACHNA. ALL RIGHTS RESERVED.</span>
            <span className="edition-footer-wordmark" aria-label="Sanrachna">संRACHNA</span>
          </div>
        </div>
      </footer>

      {manifestoOpen && (
        <div className="edition-modal-scrim" data-lenis-prevent data-lenis-prevent-wheel data-lenis-prevent-touch onClick={() => setManifestoOpen(false)}>
          <section className="edition-manifesto-sheet" data-lenis-prevent data-lenis-prevent-wheel data-lenis-prevent-touch role="dialog" aria-modal="true" aria-labelledby="manifesto-title" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="edition-modal-close" onClick={() => setManifestoOpen(false)} aria-label="Close pressroom manifesto"><X size={18} /></button>
            <p className="edition-kicker">THE PRESSROOM OPENS <span>•</span> VOLUME 01</p>
            <h2 id="manifesto-title">Before Anything Else,<br /><em>The Zero.</em></h2>
            <div className="edition-manifesto-copy">
              <p>Nothing great arrives fully formed. It starts on an empty sheet, in the quiet moment before someone decides their voice deserves to be heard.</p>
              <p>Sanrachna was never meant to be a noticeboard of achievements. It is a home for raw sketches, honest verses, midnight essays, and the unspoken pulse of campus life.</p>
              <p>Volume 01 is currently on the editorial desk. The pages are taking shape. Leave your email and be the first to hold it when the press opens.</p>
            </div>
            <button type="button" className="edition-button edition-button-primary" onClick={() => { setManifestoOpen(false); openWaitlist(); }}>
              Notify Me on Release <ArrowRight size={14} />
            </button>
          </section>
        </div>
      )}

      {waitlistOpen && (
        <div className="edition-modal-scrim" data-lenis-prevent data-lenis-prevent-wheel data-lenis-prevent-touch onClick={() => setWaitlistOpen(false)}>
          <section className="edition-waitlist-sheet" data-lenis-prevent data-lenis-prevent-wheel data-lenis-prevent-touch role="dialog" aria-modal="true" aria-labelledby="waitlist-title" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="edition-modal-close" onClick={() => setWaitlistOpen(false)} aria-label="Close waitlist"><X size={18} /></button>
            {waitlistSuccess ? (
              <div className="edition-success-stamp" role="status">
                <span><Check size={17} /></span>
                <p>DISPATCH REGISTERED <i>•</i> VOLUME 01</p>
                <small>We’ll write when the edition is ready.</small>
              </div>
            ) : (
              <>
                <p className="edition-kicker">PRESSROOM DISPATCH <span>•</span> VOLUME 01</p>
                <h2 id="waitlist-title">A note when<br /><em>it’s ready.</em></h2>
                <p className="edition-sheet-copy">Leave your name and email. We’ll send one message when the first edition is released.</p>
                <form className="edition-waitlist-form" onSubmit={(event) => void handleWaitlistSubmit(event)} noValidate>
                  <label htmlFor="edition-name">NAME</label>
                  <input id="edition-name" name="name" autoComplete="name" maxLength={120} value={waitlistName} onChange={(event) => setWaitlistName(event.target.value)} required />
                  <label htmlFor="edition-email">EMAIL ADDRESS</label>
                  <input id="edition-email" name="email" type="email" autoComplete="email" value={waitlistEmail} onChange={(event) => setWaitlistEmail(event.target.value)} required />
                  {waitlistError && <p className="edition-form-error" role="alert">{waitlistError}</p>}
                  <button type="submit" className="edition-button edition-button-primary" disabled={waitlistSaving}>
                    {waitlistSaving ? 'REGISTERING…' : 'REGISTER DISPATCH'} <ArrowRight size={14} />
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}

      {readerOpen && readerUrl && (
        <div className={`edition-reader-overlay ${focusDimmer ? 'is-dimmed' : ''}`} data-lenis-prevent data-lenis-prevent-wheel data-lenis-prevent-touch onClick={() => setReaderOpen(false)}>
          <section
            className={`edition-reader edition-reader-${readerTone}`}
            data-lenis-prevent
            data-lenis-prevent-wheel
            data-lenis-prevent-touch
            ref={readerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Cinema Mode reader for Sanrachna Volume 01"
            onClick={(event) => event.stopPropagation()}
          >
            <header className={`edition-reader-toolbar ${focusDimmer ? 'is-hidden' : ''}`}>
              <div className="edition-reader-name">
                <img src={LOGO_SRC} alt="" />
                <span>SANRACHNA <i>•</i> VOLUME 01</span>
              </div>
              <div className="edition-reader-controls">
                <div className="edition-reader-tones" role="group" aria-label="Page appearance">
                  {(['original', 'sepia', 'night'] as ReaderTone[]).map((tone) => (
                    <button type="button" key={tone} className={readerTone === tone ? 'is-selected' : ''} aria-pressed={readerTone === tone} onClick={() => setReaderTone(tone)}>
                      {tone === 'original' ? 'Original' : tone === 'sepia' ? 'Sepia' : 'Night'}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => setReaderZoom((zoom) => Math.max(0.75, Math.round((zoom - 0.1) * 10) / 10))} aria-label="Zoom out"><ZoomOut size={16} /></button>
                <span className="edition-reader-zoom">{Math.round(readerZoom * 100)}%</span>
                <button type="button" onClick={() => setReaderZoom((zoom) => Math.min(1.6, Math.round((zoom + 0.1) * 10) / 10))} aria-label="Zoom in"><ZoomIn size={16} /></button>
                <button type="button" onClick={() => void toggleFullscreen()} aria-label="Toggle fullscreen"><Expand size={16} /></button>
                <button type="button" className={focusDimmer ? 'is-selected' : ''} onClick={() => setFocusDimmer((dimmed) => !dimmed)} aria-pressed={focusDimmer}>FOCUS</button>
                <a href={downloadUrl} target="_blank" rel="noreferrer" download aria-label="Download HD PDF"><Download size={16} /></a>
                <button type="button" onClick={() => setReaderOpen(false)} aria-label="Close reader"><X size={18} /></button>
              </div>
            </header>
            {focusDimmer && (
              <button type="button" className="edition-reader-reveal" onClick={() => setFocusDimmer(false)} aria-label="Show reader controls">
                <span /> SHOW CONTROLS
              </button>
            )}
            {readerError && <p className="edition-reader-error" role="alert">{readerError}</p>}
            <div className="edition-reader-view">
              <iframe
                title="Sanrachna Volume 01 digital edition"
                src={readerUrl}
                style={{ transform: `scale(${readerZoom})` }}
                allow="fullscreen"
              />
            </div>
            <a className={`edition-reader-download ${focusDimmer ? 'is-hidden' : ''}`} href={downloadUrl} target="_blank" rel="noreferrer" download>
              DOWNLOAD HD PDF <Download size={13} />
            </a>
          </section>
        </div>
      )}
    </div>
  );
}
