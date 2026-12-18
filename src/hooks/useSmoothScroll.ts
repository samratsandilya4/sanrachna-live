import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

let activeLenis: Lenis | null = null;
let scrollLockCount = 0;
let originalBodyPaddingRight = '';

export function lockSmoothScroll() {
  scrollLockCount += 1;
  if (scrollLockCount > 1) return;

  const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
  const bodyPaddingRight = Number.parseFloat(getComputedStyle(document.body).paddingRight) || 0;
  originalBodyPaddingRight = document.body.style.paddingRight;
  document.documentElement.style.overflow = 'hidden';
  document.body.style.overflow = 'hidden';
  if (scrollbarWidth > 0) {
    document.body.style.paddingRight = `${bodyPaddingRight + scrollbarWidth}px`;
  }
  activeLenis?.stop();
}

export function unlockSmoothScroll() {
  if (scrollLockCount === 0) return;
  scrollLockCount -= 1;
  if (scrollLockCount > 0) return;

  document.documentElement.style.overflow = '';
  document.body.style.overflow = '';
  document.body.style.paddingRight = originalBodyPaddingRight;
  activeLenis?.start();
}

export default function useSmoothScroll(): Lenis | null {
  const { pathname } = useLocation();
  const isScrollIsolatedRoute = pathname.startsWith('/review') || pathname.startsWith('/studio');
  const [lenis, setLenis] = useState<Lenis | null>(null);
  const previousPathRef = useRef(pathname);

  useLayoutEffect(() => {
    const finePointer = window.matchMedia('(pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let ownedLenis: Lenis | null = null;
    let tickerCallback: ((time: number) => void) | null = null;
    let onLenisScroll: (() => void) | null = null;
    let previousScrollBehavior = '';

    const clearLenisPageState = () => {
      const lenisClasses = [
        'lenis',
        'lenis-smooth',
        'lenis-scrolling',
        'lenis-stopped',
        'lenis-scrolling-up',
        'lenis-scrolling-down',
      ];
      document.documentElement.classList.remove(...lenisClasses);
      document.body.classList.remove(...lenisClasses);
      if (scrollLockCount === 0) {
        if (document.documentElement.style.overflow === 'hidden') {
          document.documentElement.style.removeProperty('overflow');
        }
        if (document.body.style.overflow === 'hidden') {
          document.body.style.removeProperty('overflow');
        }
      }
    };

    const destroyLenis = () => {
      if (ownedLenis) {
        if (tickerCallback) {
          gsap.ticker.remove(tickerCallback);
          tickerCallback = null;
        }
        if (onLenisScroll) {
          ownedLenis.off('scroll', onLenisScroll);
          onLenisScroll = null;
        }
        ownedLenis.destroy();
        if (activeLenis === ownedLenis) activeLenis = null;
        ownedLenis = null;
        document.documentElement.style.scrollBehavior = previousScrollBehavior;
      }
      if (isScrollIsolatedRoute) clearLenisPageState();
      setLenis(null);
    };

    const syncLenis = () => {
      const shouldEnable =
        !isScrollIsolatedRoute &&
        finePointer.matches &&
        window.innerWidth >= 1024 &&
        !reducedMotion.matches;

      if (!shouldEnable) {
        destroyLenis();
        return;
      }
      if (activeLenis) return;

      const instance = new Lenis({
        duration: 1.05,
        smoothWheel: true,
        syncTouch: false,
        prevent: (node) => Boolean(node.closest('[data-lenis-prevent], [role="dialog"], [aria-modal="true"]')),
      });
      activeLenis = instance;
      ownedLenis = instance;
      if (scrollLockCount > 0) instance.stop();
      previousScrollBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'auto';
      onLenisScroll = () => ScrollTrigger.update();
      instance.on('scroll', onLenisScroll);
      gsap.ticker.lagSmoothing(0);
      tickerCallback = (time) => instance.raf(time * 1000);
      gsap.ticker.add(tickerCallback);
      setLenis(instance);
    };

    syncLenis();
    window.addEventListener('resize', syncLenis);
    finePointer.addEventListener('change', syncLenis);
    reducedMotion.addEventListener('change', syncLenis);

    return () => {
      window.removeEventListener('resize', syncLenis);
      finePointer.removeEventListener('change', syncLenis);
      reducedMotion.removeEventListener('change', syncLenis);
      destroyLenis();
    };
  }, [isScrollIsolatedRoute]);

  useEffect(() => {
    if (previousPathRef.current === pathname) return;
    previousPathRef.current = pathname;
    if (lenis) lenis.scrollTo(0, { immediate: true });
    else window.scrollTo(0, 0);
  }, [lenis, pathname]);

  return lenis;
}
