import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

export const SCROLL_LOCK_EVENT = 'sanrachna:scroll-lock';

export function dispatchScrollLock(locked: boolean) {
  window.dispatchEvent(new CustomEvent(SCROLL_LOCK_EVENT, { detail: { locked } }));
}

export default function useSmoothScroll(): Lenis | null {
  const { pathname } = useLocation();
  const isScrollIsolatedRoute = pathname.startsWith('/review') || pathname.startsWith('/studio');
  const [lenis, setLenis] = useState<Lenis | null>(null);
  const previousPathRef = useRef(pathname);

  useLayoutEffect(() => {
    const finePointer = window.matchMedia('(pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let activeLenis: Lenis | null = null;
    let tickerCallback: ((time: number) => void) | null = null;
    let onLenisScroll: (() => void) | null = null;
    let previousScrollBehavior = '';
    let scrollLocked = false;
    let originalScrollStyles: {
      htmlOverflow: string;
      bodyOverflow: string;
      bodyPaddingRight: string;
    } | null = null;

    const setScrollLocked = (locked: boolean) => {
      if (scrollLocked === locked) return;
      scrollLocked = locked;

      if (locked) {
        originalScrollStyles = {
          htmlOverflow: document.documentElement.style.overflow,
          bodyOverflow: document.body.style.overflow,
          bodyPaddingRight: document.body.style.paddingRight,
        };
        const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
        const bodyPaddingRight = Number.parseFloat(getComputedStyle(document.body).paddingRight) || 0;
        document.documentElement.style.overflow = 'hidden';
        document.body.style.overflow = 'hidden';
        if (scrollbarWidth > 0) {
          document.body.style.paddingRight = `${bodyPaddingRight + scrollbarWidth}px`;
        }
        activeLenis?.stop();
        return;
      }

      if (originalScrollStyles) {
        document.documentElement.style.overflow = originalScrollStyles.htmlOverflow;
        document.body.style.overflow = originalScrollStyles.bodyOverflow;
        document.body.style.paddingRight = originalScrollStyles.bodyPaddingRight;
        originalScrollStyles = null;
      }
      activeLenis?.start();
    };

    const handleScrollLock = (event: Event) => {
      const { detail } = event as CustomEvent<{ locked: boolean }>;
      if (typeof detail?.locked === 'boolean') setScrollLocked(detail.locked);
    };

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
      if (document.documentElement.style.overflow === 'hidden') {
        document.documentElement.style.removeProperty('overflow');
      }
      if (document.body.style.overflow === 'hidden') {
        document.body.style.removeProperty('overflow');
      }
    };

    const destroyLenis = () => {
      if (activeLenis) {
        if (tickerCallback) {
          gsap.ticker.remove(tickerCallback);
          tickerCallback = null;
        }
        if (onLenisScroll) {
          activeLenis.off('scroll', onLenisScroll);
          onLenisScroll = null;
        }
        activeLenis.destroy();
        activeLenis = null;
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
      });
      activeLenis = instance;
      if (scrollLocked) instance.stop();
      previousScrollBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'auto';
      onLenisScroll = () => ScrollTrigger.update();
      instance.on('scroll', onLenisScroll);
      gsap.ticker.lagSmoothing(0);
      tickerCallback = (time) => instance.raf(time * 1000);
      gsap.ticker.add(tickerCallback);
      setLenis(instance);
    };

    window.addEventListener(SCROLL_LOCK_EVENT, handleScrollLock);
    syncLenis();
    window.addEventListener('resize', syncLenis);
    finePointer.addEventListener('change', syncLenis);
    reducedMotion.addEventListener('change', syncLenis);

    return () => {
      window.removeEventListener('resize', syncLenis);
      finePointer.removeEventListener('change', syncLenis);
      reducedMotion.removeEventListener('change', syncLenis);
      window.removeEventListener(SCROLL_LOCK_EVENT, handleScrollLock);
      setScrollLocked(false);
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
