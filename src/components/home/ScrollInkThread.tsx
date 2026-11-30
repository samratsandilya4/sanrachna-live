import { useEffect, useRef, useState } from 'react';

export default function ScrollInkThread({ active }: { active: boolean }) {
  const mainPathRef = useRef<SVGPathElement>(null);
  const goldRibbonRef = useRef<SVGPathElement>(null);
  const navyRibbonRef = useRef<SVGPathElement>(null);
  const glowPathRef = useRef<SVGPathElement>(null);
  const nibOuterRef = useRef<SVGCircleElement>(null);
  const nibInnerRef = useRef<SVGCircleElement>(null);

  const [docHeight, setDocHeight] = useState(0);
  const [docWidth, setDocWidth] = useState(0);
  const [paths, setPaths] = useState({ main: '', gold: '', navy: '' });

  useEffect(() => {
    if (!active) return;
    const generateSmoothSilkPaths = () => {
      const w = document.documentElement.clientWidth || window.innerWidth;
      const h = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
      if (h < 200) return;
      setDocWidth(w);
      setDocHeight(h);
      const isMobile = w < 768;
      const leftMargin = isMobile ? w * 0.07 : w * 0.08;
      const rightMargin = isMobile ? w * 0.93 : w * 0.92;
      const buildRibbon = (ox: number, oy: number) => {
        const sx = rightMargin + ox;
        const sy = Math.min(40 + oy, h * 0.02);
        let d = `M ${sx} ${sy} `;
        const usableHeight = Math.max(120, h - sy - 40);
        const stepY = usableHeight / 6;
        let currX = sx;
        let currY = sy;
        for (let i = 0; i < 6; i++) {
          const nextY = currY + stepY;
          const nextX = (i % 2 === 0 ? leftMargin : rightMargin) + ox;
          d += `C ${currX} ${currY + stepY * 0.48}, ${nextX} ${currY + stepY * 0.52}, ${nextX} ${nextY} `;
          currX = nextX;
          currY = nextY;
        }
        return d;
      };
      setPaths({ main: buildRibbon(0, 0), gold: buildRibbon(14, 10), navy: buildRibbon(-12, 18) });
    };
    const timer = setTimeout(generateSmoothSilkPaths, 150);
    window.addEventListener('resize', generateSmoothSilkPaths);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(generateSmoothSilkPaths) : null;
    if (ro && document.body) ro.observe(document.body);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', generateSmoothSilkPaths);
      ro?.disconnect();
    };
  }, [active]);

  useEffect(() => {
    if (!active || !paths.main) return;
    const mainEl = mainPathRef.current;
    const goldEl = goldRibbonRef.current;
    const navyEl = navyRibbonRef.current;
    const glowEl = glowPathRef.current;
    if (!mainEl) return;
    const mainLen = mainEl.getTotalLength();
    const goldLen = goldEl?.getTotalLength() ?? mainLen;
    const navyLen = navyEl?.getTotalLength() ?? mainLen;
    mainEl.style.strokeDasharray = `${mainLen}`;
    if (glowEl) glowEl.style.strokeDasharray = `${mainLen}`;
    if (goldEl) goldEl.style.strokeDasharray = `${goldLen}`;
    if (navyEl) navyEl.style.strokeDasharray = `${navyLen}`;
    let rafId: number | null = null;
    let smoothProgress = 0.02;
    const renderFrame = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const targetProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      smoothProgress += (targetProgress - smoothProgress) * 0.15;
      const mainDraw = mainLen * smoothProgress;
      const mainOffset = Math.max(0, mainLen - mainDraw);
      mainEl.style.strokeDashoffset = `${mainOffset}`;
      if (glowEl) glowEl.style.strokeDashoffset = `${mainOffset}`;
      if (goldEl) goldEl.style.strokeDashoffset = `${Math.max(0, goldLen - goldLen * Math.min(1, smoothProgress * 0.985))}`;
      if (navyEl) navyEl.style.strokeDashoffset = `${Math.max(0, navyLen - navyLen * Math.min(1, smoothProgress * 0.97))}`;
      if (mainDraw > 0 && mainDraw <= mainLen) {
        const pt = mainEl.getPointAtLength(mainDraw);
        nibOuterRef.current?.setAttribute('cx', `${pt.x}`);
        nibOuterRef.current?.setAttribute('cy', `${pt.y}`);
        nibInnerRef.current?.setAttribute('cx', `${pt.x}`);
        nibInnerRef.current?.setAttribute('cy', `${pt.y}`);
      }
      rafId = Math.abs(targetProgress - smoothProgress) > 0.0003 ? requestAnimationFrame(renderFrame) : null;
    };
    const handleScroll = () => {
      if (rafId === null) rafId = requestAnimationFrame(renderFrame);
    };
    renderFrame();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [active, paths]);

  if (!active || !paths.main || docHeight <= 0) return null;
  return (
    <svg width={docWidth} height={docHeight} viewBox={`0 0 ${docWidth} ${docHeight}`} fill="none" aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: `${docHeight}px`, pointerEvents: 'none', zIndex: 0, overflow: 'hidden' }}>
      <defs>
        <linearGradient id="triColorInkFlow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#8B1E24" /><stop offset="28%" stopColor="#D4AF37" /><stop offset="55%" stopColor="#1E3A5F" /><stop offset="80%" stopColor="#D4AF37" /><stop offset="100%" stopColor="#8B1E24" />
        </linearGradient>
        <linearGradient id="goldSilkGrad" x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#D4AF37" /><stop offset="50%" stopColor="#8B1E24" /><stop offset="100%" stopColor="#1E3A5F" />
        </linearGradient>
      </defs>
      <path ref={glowPathRef} d={paths.main} stroke="url(#triColorInkFlow)" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" opacity="0.13" style={{ filter: 'blur(14px)' }} />
      <path ref={navyRibbonRef} d={paths.navy} stroke="#1E3A5F" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.22" />
      <path ref={goldRibbonRef} d={paths.gold} stroke="url(#goldSilkGrad)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.32" />
      <path ref={mainPathRef} d={paths.main} stroke="url(#triColorInkFlow)" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.48" style={{ filter: 'drop-shadow(0 4px 12px rgba(139, 30, 36, 0.18))' }} />
      <circle ref={nibOuterRef} r="11" fill="#D4AF37" opacity="0.32" style={{ filter: 'blur(6px)' }} />
      <circle ref={nibInnerRef} r="5" fill="#8B1E24" stroke="#D4AF37" strokeWidth="2" style={{ filter: 'drop-shadow(0 0 8px rgba(212, 175, 55, 0.8))' }} />
    </svg>
  );
}
