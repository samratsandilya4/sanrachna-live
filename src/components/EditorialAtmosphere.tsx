import { useEffect, useRef } from 'react';
import './EditorialAtmosphere.css';

export function EditorialHairline() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') {
      element.setAttribute('data-drawn', 'true');
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          element.setAttribute('data-drawn', 'true');
          observer.unobserve(element);
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return <div ref={ref} className="editorial-hairline" aria-hidden="true" />;
}

export default function EditorialAtmosphere() {
  const spotlightRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const spotlight = spotlightRef.current;
    const progress = progressRef.current;
    if (!spotlight || !progress) return;

    let scrollFrame = 0;
    const updateProgress = () => {
      scrollFrame = 0;
      const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = scrollableHeight > 0 ? window.scrollY / scrollableHeight : 0;
      progress.style.transform = `scaleX(${Math.max(0, Math.min(1, ratio))})`;
    };
    const scheduleProgress = () => {
      if (!scrollFrame) scrollFrame = window.requestAnimationFrame(updateProgress);
    };

    updateProgress();
    window.addEventListener('scroll', scheduleProgress, { passive: true });
    window.addEventListener('resize', scheduleProgress, { passive: true });

    const finePointer = window.matchMedia('(pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const target = { x: 0, y: 0, opacity: 0 };
    const current = { x: 0, y: 0, opacity: 0 };
    let spotlightFrame = 0;

    const animateSpotlight = () => {
      spotlightFrame = 0;
      current.x += (target.x - current.x) * 0.12;
      current.y += (target.y - current.y) * 0.12;
      current.opacity += (target.opacity - current.opacity) * 0.12;
      spotlight.style.setProperty('--spot-x', `${current.x}px`);
      spotlight.style.setProperty('--spot-y', `${current.y}px`);
      spotlight.style.opacity = `${current.opacity}`;

      if (
        Math.abs(target.x - current.x) > 0.2 ||
        Math.abs(target.y - current.y) > 0.2 ||
        Math.abs(target.opacity - current.opacity) > 0.002
      ) {
        spotlightFrame = window.requestAnimationFrame(animateSpotlight);
      }
    };
    const scheduleSpotlight = () => {
      if (!spotlightFrame) spotlightFrame = window.requestAnimationFrame(animateSpotlight);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      target.x = event.clientX;
      target.y = event.clientY;
      target.opacity = 1;
      scheduleSpotlight();
    };
    const onPointerLeave = () => {
      target.opacity = 0;
      scheduleSpotlight();
    };
    const setSpotlightActive = () => {
      const active = finePointer.matches && !reducedMotion.matches;
      if (active) {
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('pointerleave', onPointerLeave, { passive: true });
      } else {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerleave', onPointerLeave);
        target.opacity = 0;
        scheduleSpotlight();
      }
    };

    setSpotlightActive();
    finePointer.addEventListener('change', setSpotlightActive);
    reducedMotion.addEventListener('change', setSpotlightActive);

    return () => {
      window.removeEventListener('scroll', scheduleProgress);
      window.removeEventListener('resize', scheduleProgress);
      finePointer.removeEventListener('change', setSpotlightActive);
      reducedMotion.removeEventListener('change', setSpotlightActive);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      if (scrollFrame) window.cancelAnimationFrame(scrollFrame);
      if (spotlightFrame) window.cancelAnimationFrame(spotlightFrame);
    };
  }, []);

  return (
    <>
      <div className="editorial-paper-grain" aria-hidden="true" />
      <div ref={spotlightRef} className="editorial-cursor-spotlight" aria-hidden="true" />
      <div ref={progressRef} className="editorial-reading-progress" aria-hidden="true" />
    </>
  );
}
