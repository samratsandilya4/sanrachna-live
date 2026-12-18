import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import useSeasonalAmbiencePreference from '../hooks/useSeasonalAmbiencePreference';
import './SeasonalAmbience.css';

type Season = 'winter' | 'spring' | 'summer' | 'monsoon';
type SeasonMode = Season | 'off' | null;
type ParticleKind = 'bokeh' | 'speck' | 'blossom' | 'mote' | 'rain';

const PARTICLE_KINDS: ParticleKind[] = ['bokeh', 'speck', 'blossom', 'mote', 'rain'];

interface SeasonalParticle {
  kind: ParticleKind;
  x: number;
  y: number;
  size: number;
  speed: number;
  drift: number;
  phase: number;
  rotation: number;
  spin: number;
  opacity: number;
  fillOpacity: number;
  lineWidth: number;
  colorIndex: number;
}

const SEASON_CYCLE: SeasonMode[] = [null, 'winter', 'spring', 'summer', 'monsoon', 'off'];
const SEASON_LABELS: Record<Season | 'off' | 'auto', string> = {
  winter: 'Winter',
  spring: 'Spring',
  summer: 'Summer',
  monsoon: 'Monsoon',
  off: 'Off',
  auto: 'Auto',
};

function seasonForMonth(month: number): Season {
  if ([10, 11, 0, 1].includes(month)) return 'winter';
  if ([2, 3].includes(month)) return 'spring';
  if ([4, 5].includes(month)) return 'summer';
  return 'monsoon';
}

function seasonFromSearch(search: string): SeasonMode {
  const value = new URLSearchParams(search).get('season')?.toLowerCase();
  return value === 'winter' || value === 'spring' || value === 'summer' || value === 'monsoon' || value === 'off'
    ? value
    : null;
}

function isDarkTheme(): boolean {
  const declaredTheme = document.documentElement.dataset.theme ?? document.body.dataset.theme;
  if (declaredTheme === 'dark' || declaredTheme === 'light') return declaredTheme === 'dark';

  return [document.documentElement, document.body].some((element) =>
    element.classList.contains('dark') ||
    element.classList.contains('dark-mode') ||
    element.classList.contains('dark-theme')
  );
}

function spawnX(width: number): number {
  return Math.random() * width;
}

function getParticleCounts(season: Season, isMobile: boolean): Record<ParticleKind, number> {
  if (season === 'winter') {
    return {
      bokeh: isMobile ? 12 : 22,
      speck: isMobile ? 14 : 24,
      blossom: 0,
      mote: 0,
      rain: 0,
    };
  }
  if (season === 'spring') {
    return { bokeh: 0, speck: 0, blossom: isMobile ? 20 : 35, mote: 0, rain: 0 };
  }
  if (season === 'summer') {
    return { bokeh: 0, speck: 0, blossom: 0, mote: isMobile ? 18 : 33, rain: 0 };
  }
  return { bokeh: 0, speck: 0, blossom: 0, mote: 0, rain: isMobile ? 38 : 70 };
}

function getPalette(season: Season, isDarkMode: boolean): string[] {
  if (season === 'winter') {
    return isDarkMode ? ['#EBF5FF', '#F0D58C'] : ['#7891AF', '#FBF6EE'];
  }
  if (season === 'spring') {
    return isDarkMode ? ['#D88A97', '#FBF6EE', '#D4AF69'] : ['#D88A97', '#FBF6EE', '#A68032'];
  }
  if (season === 'summer') {
    return isDarkMode ? ['#F0D58C', '#F5DFA7'] : ['#A68032', '#B88E3E'];
  }
  return isDarkMode ? ['#D9E7F5', '#C6D9EB'] : ['#516B8A', '#7891AF'];
}

function spawnParticle(
  width: number,
  height: number,
  kind: ParticleKind,
  paletteLength: number,
): SeasonalParticle {
  let size = 1;
  let opacity = 0.5;
  let speed = 0.2;
  let drift = 0.05;
  let spin = 0;
  let lineWidth = 1;

  switch (kind) {
    case 'bokeh':
      size = 4 + Math.random() * 5;
      opacity = 0.24 + Math.random() * 0.24;
      speed = 0.12 + Math.random() * 0.22;
      drift = 0.02 + Math.random() * 0.1;
      spin = (Math.random() - 0.5) * 0.002;
      lineWidth = 1;
      break;
    case 'speck':
      size = 1.25 + Math.random() * 1.5;
      opacity = 0.24 + Math.random() * 0.24;
      speed = 0.24 + Math.random() * 0.35;
      drift = 0.02 + Math.random() * 0.1;
      spin = (Math.random() - 0.5) * 0.002;
      lineWidth = 1;
      break;
    case 'blossom':
      size = 5 + Math.random() * 4;
      opacity = 0.24 + Math.random() * 0.22;
      speed = 0.18 + Math.random() * 0.35;
      drift = 0.08 + Math.random() * 0.17;
      spin = (Math.random() - 0.5) * 0.006;
      lineWidth = 1;
      break;
    case 'mote':
      size = 2 + Math.random() * 4;
      opacity = 0.2 + Math.random() * 0.2;
      speed = 0.1 + Math.random() * 0.22;
      drift = 0.02 + Math.random() * 0.1;
      spin = (Math.random() - 0.5) * 0.002;
      lineWidth = 1;
      break;
    case 'rain':
      size = 14 + Math.random() * 12;
      opacity = 0.16 + Math.random() * 0.14;
      speed = 0.75 + Math.random() * 0.75;
      drift = 0.35 + Math.random() * 0.45;
      spin = (Math.random() - 0.5) * 0.002;
      lineWidth = 0.8 + Math.random() * 0.45;
      break;
  }

  const fillOpacity = kind === 'blossom' ? 0.42 + Math.random() * 0.22 : opacity;

  return {
    kind,
    x: spawnX(width),
    y: Math.random() * height,
    size,
    speed,
    drift,
    phase: Math.random() * Math.PI * 2,
    rotation: Math.random() * Math.PI * 2,
    spin,
    opacity,
    fillOpacity,
    lineWidth,
    colorIndex: Math.floor(Math.random() * paletteLength),
  };
}

function drawBokeh(context: CanvasRenderingContext2D, size: number, isDarkMode: boolean, isSummer: boolean) {
  const glow = context.createRadialGradient(-size * 0.25, -size * 0.25, size * 0.05, 0, 0, size);
  if (isSummer) {
    glow.addColorStop(0, 'rgba(255, 246, 220, 0.62)');
    glow.addColorStop(0.35, isDarkMode ? 'rgba(240, 213, 140, 0.48)' : 'rgba(166, 128, 50, 0.34)');
    glow.addColorStop(1, 'rgba(197, 160, 89, 0)');
  } else if (isDarkMode) {
    glow.addColorStop(0, 'rgba(255, 249, 232, 0.34)');
    glow.addColorStop(0.38, 'rgba(235, 245, 255, 0.55)');
    glow.addColorStop(1, 'rgba(235, 245, 255, 0)');
  } else {
    glow.addColorStop(0, 'rgba(251, 246, 238, 0.58)');
    glow.addColorStop(0.4, 'rgba(120, 145, 175, 0.35)');
    glow.addColorStop(1, 'rgba(120, 145, 175, 0)');
  }
  context.beginPath();
  context.arc(0, 0, size, 0, Math.PI * 2);
  context.fillStyle = glow;
  context.fill();
}

function drawSoftSpeck(context: CanvasRenderingContext2D, size: number, isDarkMode: boolean) {
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, size);
  glow.addColorStop(0, isDarkMode ? 'rgba(235, 245, 255, 0.72)' : 'rgba(120, 145, 175, 0.48)');
  glow.addColorStop(0.45, isDarkMode ? 'rgba(235, 245, 255, 0.45)' : 'rgba(120, 145, 175, 0.3)');
  glow.addColorStop(1, isDarkMode ? 'rgba(235, 245, 255, 0)' : 'rgba(120, 145, 175, 0)');
  context.beginPath();
  context.arc(0, 0, size, 0, Math.PI * 2);
  context.fillStyle = glow;
  context.fill();
}

function drawBlossom(context: CanvasRenderingContext2D, size: number, opacity: number, fillOpacity: number) {
  const halo = context.createRadialGradient(0, 0, size * 0.1, 0, 0, size * 1.65);
  halo.addColorStop(0, 'rgba(216, 138, 151, 0.2)');
  halo.addColorStop(1, 'rgba(216, 138, 151, 0)');
  context.beginPath();
  context.arc(0, 0, size * 1.65, 0, Math.PI * 2);
  context.fillStyle = halo;
  context.globalAlpha = opacity * 0.6;
  context.fill();

  for (let petal = 0; petal < 5; petal += 1) {
    context.save();
    context.rotate((Math.PI * 2 * petal) / 5);
    context.beginPath();
    context.moveTo(0, 0);
    context.bezierCurveTo(-size * 0.42, -size * 0.28, -size * 0.34, -size * 0.9, 0, -size);
    context.bezierCurveTo(size * 0.34, -size * 0.9, size * 0.42, -size * 0.28, 0, 0);
    context.closePath();
    context.fillStyle = petal % 2 === 0 ? '#D88A97' : '#FBF6EE';
    context.globalAlpha = opacity * fillOpacity;
    context.fill();
    context.globalAlpha = opacity * 0.55;
    context.strokeStyle = '#D88A97';
    context.lineWidth = 0.7;
    context.stroke();
    context.restore();
  }
  context.beginPath();
  context.arc(0, 0, Math.max(1, size * 0.17), 0, Math.PI * 2);
  context.fillStyle = '#A68032';
  context.globalAlpha = opacity * 0.85;
  context.fill();
}

export default function SeasonalAmbience({ introActive = false }: { introActive?: boolean }) {
  const location = useLocation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const { enabled } = useSeasonalAmbiencePreference();
  const [seasonOverride, setSeasonOverride] = useState<SeasonMode>(
    () => seasonFromSearch(window.location.search)
  );
  const seasonOverrideRef = useRef(seasonOverride);
  seasonOverrideRef.current = seasonOverride;
  const [darkMode, setDarkMode] = useState(isDarkTheme);
  const [toast, setToast] = useState('');
  const season = seasonOverride ?? seasonForMonth(new Date().getMonth());
  const isVisible = enabled && !introActive && season !== 'off';

  useEffect(() => {
    const override = seasonFromSearch(location.search);
    seasonOverrideRef.current = override;
    setSeasonOverride(override);
  }, [location.search]);

  useEffect(() => {
    const observer = new MutationObserver(() => setDarkMode(isDarkTheme()));
    const options: MutationObserverInit = { attributes: true, attributeFilter: ['class', 'data-theme'] };
    observer.observe(document.documentElement, options);
    observer.observe(document.body, options);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !context || !enabled || introActive || season === 'off') return;

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionPreference.matches;
    let width = 1;
    let height = 1;
    let isMobile = window.innerWidth < 768;
    let frameId = 0;
    let particles: SeasonalParticle[] = [];
    const palette = getPalette(season, darkMode);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      isMobile = width < 768;
      const counts = getParticleCounts(season, isMobile);
      particles = PARTICLE_KINDS.flatMap((kind) =>
        Array.from(
          { length: counts[kind] },
          () => spawnParticle(width, height, kind, palette.length)
        )
      );
      drawFrame(0, false);
    };

    const drawWash = (time: number) => {
      if (season === 'winter') {
        const topMist = context.createLinearGradient(0, 0, 0, Math.min(height * 0.18, 180));
        topMist.addColorStop(0, darkMode ? 'rgba(235, 245, 255, 0.075)' : 'rgba(251, 246, 238, 0.16)');
        topMist.addColorStop(0.45, darkMode ? 'rgba(235, 245, 255, 0.03)' : 'rgba(120, 145, 175, 0.045)');
        topMist.addColorStop(1, 'rgba(255, 255, 255, 0)');
        context.fillStyle = topMist;
        context.fillRect(0, 0, width, Math.min(height * 0.18, 180));

        const bottomMist = context.createLinearGradient(0, height, 0, height - Math.min(height * 0.12, 120));
        bottomMist.addColorStop(0, darkMode ? 'rgba(235, 245, 255, 0.055)' : 'rgba(251, 246, 238, 0.12)');
        bottomMist.addColorStop(0.5, darkMode ? 'rgba(235, 245, 255, 0.02)' : 'rgba(120, 145, 175, 0.035)');
        bottomMist.addColorStop(1, 'rgba(255, 255, 255, 0)');
        context.fillStyle = bottomMist;
        context.fillRect(0, height - Math.min(height * 0.12, 120), width, Math.min(height * 0.12, 120));
      } else if (season === 'summer') {
        const pulse = reducedMotion ? 1 : 0.96 + Math.sin(time * 0.00012) * 0.04;
        const beam = context.createRadialGradient(width * 0.96, height * 0.02, 0, width * 0.84, height * 0.12, Math.max(width, height) * 0.82 * pulse);
        beam.addColorStop(0, darkMode ? 'rgba(240, 213, 140, 0.11)' : 'rgba(197, 160, 89, 0.1)');
        beam.addColorStop(0.3, darkMode ? 'rgba(240, 213, 140, 0.055)' : 'rgba(197, 160, 89, 0.05)');
        beam.addColorStop(0.62, darkMode ? 'rgba(240, 213, 140, 0.018)' : 'rgba(197, 160, 89, 0.02)');
        beam.addColorStop(1, 'rgba(255, 255, 255, 0)');
        context.fillStyle = beam;
        context.fillRect(0, 0, width, height);

        const shaftColor = darkMode ? '240, 213, 140' : '166, 128, 50';
        for (let index = 0; index < 2; index += 1) {
          const topX = width * (0.62 + index * 0.13);
          const bottomX = width * (0.18 + index * 0.17);
          const shaft = context.createLinearGradient(topX, 0, bottomX, height);
          shaft.addColorStop(0, `rgba(${shaftColor}, ${0.055 * pulse})`);
          shaft.addColorStop(0.55, `rgba(${shaftColor}, ${0.024 * pulse})`);
          shaft.addColorStop(1, `rgba(${shaftColor}, 0)`);
          context.fillStyle = shaft;
          context.beginPath();
          context.moveTo(topX, 0);
          context.lineTo(topX + width * 0.055, 0);
          context.lineTo(bottomX + width * 0.12, height);
          context.lineTo(bottomX, height);
          context.closePath();
          context.fill();
        }
      } else if (season === 'monsoon') {
        const edgeMist = context.createLinearGradient(0, 0, 0, Math.min(height * 0.22, 200));
        edgeMist.addColorStop(0, darkMode ? 'rgba(217, 231, 245, 0.045)' : 'rgba(81, 107, 138, 0.05)');
        edgeMist.addColorStop(1, 'rgba(255, 255, 255, 0)');
        context.fillStyle = edgeMist;
        context.fillRect(0, 0, width, Math.min(height * 0.22, 200));

        const lowerMist = context.createLinearGradient(0, height, 0, height - Math.min(height * 0.18, 160));
        lowerMist.addColorStop(0, darkMode ? 'rgba(217, 231, 245, 0.035)' : 'rgba(81, 107, 138, 0.04)');
        lowerMist.addColorStop(1, 'rgba(255, 255, 255, 0)');
        context.fillStyle = lowerMist;
        context.fillRect(0, height - Math.min(height * 0.18, 160), width, Math.min(height * 0.18, 160));
      }
    };

    const drawFrame = (time: number, advance: boolean) => {
      context.clearRect(0, 0, width, height);
      drawWash(time);

      for (const particle of particles) {
        if (advance) {
          particle.phase += particle.kind === 'blossom' ? 0.012 : 0.008;
          particle.rotation += particle.spin;
          particle.y += particle.kind === 'mote' ? -particle.speed : particle.speed;
          particle.x += (particle.kind === 'rain' ? -particle.drift : particle.drift) +
            Math.sin(particle.phase) * (particle.kind === 'bokeh' ? 0.12 : 0.24);
          if (particle.y > height + particle.size * 3) {
            particle.y = -particle.size * 3;
            particle.x = spawnX(width);
          }
          if (particle.y < -particle.size * 3) {
            particle.y = height + particle.size * 3;
            particle.x = spawnX(width);
          }
          if (particle.x > width + particle.size * 3) particle.x = -particle.size * 3;
          if (particle.x < -particle.size * 3) particle.x = width + particle.size * 3;
        }

        context.save();
        context.translate(particle.x, particle.y + Math.sin(particle.phase) * (particle.kind === 'bokeh' ? 1.2 : 2));
        context.rotate(particle.rotation);
        context.globalAlpha = particle.opacity;
        context.strokeStyle = palette[particle.colorIndex];
        context.fillStyle = palette[particle.colorIndex];
        context.lineWidth = particle.lineWidth;
        context.lineCap = 'round';

        if (particle.kind === 'bokeh') {
          drawBokeh(context, particle.size, darkMode, false);
        } else if (particle.kind === 'speck') {
          drawSoftSpeck(context, particle.size, darkMode);
        } else if (particle.kind === 'blossom') {
          drawBlossom(context, particle.size, particle.opacity, particle.fillOpacity);
        } else if (particle.kind === 'mote') {
          drawBokeh(context, particle.size, darkMode, true);
        } else {
          context.beginPath();
          context.moveTo(0, 0);
          context.lineTo(-particle.size * 0.34, particle.size * 0.94);
          context.stroke();
        }
        context.restore();
      }
      context.globalAlpha = 1;
    };

    const animate = (time: number) => {
      frameId = 0;
      drawFrame(time, true);
      if (!reducedMotion && !document.hidden) frameId = window.requestAnimationFrame(animate);
    };
    const startAnimation = () => {
      if (reducedMotion || document.hidden) {
        drawFrame(0, false);
        return;
      }
      if (!frameId) frameId = window.requestAnimationFrame(animate);
    };
    const handleVisibility = () => {
      if (document.hidden && frameId) {
        window.cancelAnimationFrame(frameId);
        frameId = 0;
      } else {
        startAnimation();
      }
    };
    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion && frameId) {
        window.cancelAnimationFrame(frameId);
        frameId = 0;
      }
      startAnimation();
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    motionPreference.addEventListener('change', handleMotionChange);
    startAnimation();

    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibility);
      motionPreference.removeEventListener('change', handleMotionChange);
    };
  }, [darkMode, enabled, introActive, season]);

  useEffect(() => {
    const isDesktop = window.matchMedia('(pointer: fine)').matches;
    if (!isDesktop || introActive) return;

    const handlePreview = (event: KeyboardEvent) => {
      if (!event.altKey || !event.shiftKey || event.key.toLowerCase() !== 's' || event.repeat) return;
      event.preventDefault();
      const currentIndex = SEASON_CYCLE.indexOf(seasonOverrideRef.current);
      const next = SEASON_CYCLE[(currentIndex + 1) % SEASON_CYCLE.length] ?? null;
      seasonOverrideRef.current = next;
      setSeasonOverride(next);
      setToast(`Ambience: ${SEASON_LABELS[next ?? 'auto']}`);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(''), 1500);
    };

    window.addEventListener('keydown', handlePreview);
    return () => {
      window.removeEventListener('keydown', handlePreview);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, [introActive]);

  if (location.pathname.startsWith('/review') || location.pathname.startsWith('/studio')) return null;

  return (
    <>
      {season !== 'off' && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={`seasonal-ambience-canvas${isVisible ? ' seasonal-ambience-visible' : ''}`}
          data-season={season}
          data-theme={darkMode ? 'dark' : 'light'}
          data-enabled={enabled}
          data-intro-active={introActive}
        />
      )}
      {toast && <div className="seasonal-ambience-toast" role="status">{toast}</div>}
    </>
  );
}
