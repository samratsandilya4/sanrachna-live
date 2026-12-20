import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import type { SubmissionRow } from '../studio/types';

export type CertificateCategoryVariant =
  | 'Published Author'
  | 'Selected Artist'
  | 'Reviewer'
  | 'Editorial Board'
  | 'Submission';

export function getCertificateCategoryVariant(entry: {
  submission_category?: string | null;
  contributed_by?: string | null;
}): CertificateCategoryVariant {
  const text = `${entry.submission_category || ''} ${entry.contributed_by || ''}`.toLowerCase();
  if (text.includes('published author') || text.includes('author')) return 'Published Author';
  if (text.includes('selected artist') || text.includes('artist')) return 'Selected Artist';
  if (text.includes('reviewer')) return 'Reviewer';
  if (text.includes('editorial board') || text.includes('editor')) return 'Editorial Board';
  return 'Submission';
}

export function getCertificateTitle(entry: {
  title_description?: string | null;
  submission_category?: string | null;
  submission_type?: string | null;
}): string {
  const title = entry.title_description?.trim();
  if (title) return title;
  return entry.submission_category?.trim() || entry.submission_type?.trim() || 'Sanrachna Submission';
}

export function getVerificationSerial(entry: {
  reference_id: string;
  full_name: string;
  title_description?: string | null;
  submission_category?: string | null;
  submission_type?: string | null;
  status: string;
}): string {
  const source = [
    entry.reference_id,
    entry.full_name,
    getCertificateTitle(entry),
    entry.status,
  ].join('|').toUpperCase();
  let hash = 2166136261;
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let checksum = (hash >>> 0).toString(36).toUpperCase();
  if (checksum.length < 6) checksum = checksum.padStart(6, '0');
  return `${entry.reference_id}-V1-${checksum.slice(-6)}`;
}

async function collectStyles(): Promise<string> {
  const parts: string[] = [];

  for (const style of Array.from(document.querySelectorAll('style'))) {
    if (style.textContent) parts.push(style.textContent);
  }

  for (const sheet of Array.from(document.styleSheets)) {
    try {
      if (sheet.href) {
        try {
          const response = await fetch(sheet.href);
          if (response.ok) parts.push(await response.text());
          continue;
        } catch {
          // Fall back to readable CSS rules below.
        }
      }
      parts.push(
        Array.from(sheet.cssRules, (rule) => rule.cssText).join('\n')
      );
    } catch {
      // Cross-origin or unavailable stylesheets are ignored safely.
    }
  }

  return parts.join('\n');
}

function waitForImages(container: HTMLElement, timeoutMs = 2500): Promise<void> {
  const images = Array.from(container.querySelectorAll('img'));
  if (images.length === 0) return Promise.resolve();

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timeout = window.setTimeout(finish, timeoutMs);
    Promise.all(
      images.map((image) =>
        image.complete
          ? Promise.resolve()
          : new Promise<void>((done) => {
              image.addEventListener('load', () => done(), { once: true });
              image.addEventListener('error', () => done(), { once: true });
            })
      )
    ).then(() => {
      window.clearTimeout(timeout);
      finish();
    });
  });
}

async function waitForExportAssets(container: HTMLElement): Promise<void> {
  if (document.fonts?.ready) await document.fonts.ready;

  await waitForImages(container, 4000);
  await Promise.all(
    Array.from(container.querySelectorAll('img')).map(async (image) => {
      image.crossOrigin = 'anonymous';
      try {
        if (typeof image.decode === 'function') await image.decode();
      } catch {
        // load/error is handled below; a failed asset is replaced safely.
      }
    })
  );
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Image encoding failed.'));
    reader.readAsDataURL(blob);
  });
}

let activeCreatePatternGuards = 0;
let savedCreatePattern: CanvasRenderingContext2D['createPattern'] | null = null;
let transparentPixelCanvas: HTMLCanvasElement | null = null;

function getTransparentPixelCanvas(): HTMLCanvasElement {
  if (!transparentPixelCanvas) {
    transparentPixelCanvas = document.createElement('canvas');
    transparentPixelCanvas.width = 1;
    transparentPixelCanvas.height = 1;
  }
  return transparentPixelCanvas;
}

function isZeroSizedPatternSource(image: CanvasImageSource | null | undefined): boolean {
  if (!image || typeof image !== 'object') return true;
  if (typeof HTMLCanvasElement !== 'undefined' && image instanceof HTMLCanvasElement) {
    return image.width === 0 || image.height === 0;
  }
  if (typeof HTMLImageElement !== 'undefined' && image instanceof HTMLImageElement) {
    return (
      image.naturalWidth === 0 ||
      image.naturalHeight === 0 ||
      image.width === 0 ||
      image.height === 0
    );
  }
  if (typeof SVGImageElement !== 'undefined' && image instanceof SVGImageElement) {
    return image.width.baseVal.value === 0 || image.height.baseVal.value === 0;
  }
  if (typeof OffscreenCanvas !== 'undefined' && image instanceof OffscreenCanvas) {
    return image.width === 0 || image.height === 0;
  }
  if (typeof HTMLVideoElement !== 'undefined' && image instanceof HTMLVideoElement) {
    return image.videoWidth === 0 || image.videoHeight === 0;
  }
  if ('width' in image && 'height' in image) {
    const w = (image as { width?: unknown }).width;
    const h = (image as { height?: unknown }).height;
    if (typeof w === 'number' && typeof h === 'number') {
      return w === 0 || h === 0 || !Number.isFinite(w) || !Number.isFinite(h);
    }
  }
  return false;
}

async function withSafeCreatePattern<T>(fn: () => Promise<T>): Promise<T> {
  const proto =
    typeof CanvasRenderingContext2D !== 'undefined'
      ? CanvasRenderingContext2D.prototype
      : null;

  if (!proto) {
    return await fn();
  }

  if (activeCreatePatternGuards === 0) {
    savedCreatePattern = proto.createPattern;
    const originalCreatePattern = savedCreatePattern;

    proto.createPattern = function safeCreatePattern(
      this: CanvasRenderingContext2D,
      image: CanvasImageSource,
      repetition: string | null
    ): CanvasPattern | null {
      const safeImage = isZeroSizedPatternSource(image)
        ? getTransparentPixelCanvas()
        : image;
      try {
        return originalCreatePattern.call(this, safeImage, repetition);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (
          (error instanceof DOMException && error.name === 'InvalidStateError') ||
          /width or height of 0|createPattern/i.test(message)
        ) {
          return originalCreatePattern.call(this, getTransparentPixelCanvas(), repetition);
        }
        throw error;
      }
    };
  }

  activeCreatePatternGuards += 1;
  try {
    return await fn();
  } finally {
    activeCreatePatternGuards = Math.max(0, activeCreatePatternGuards - 1);
    if (activeCreatePatternGuards === 0 && savedCreatePattern) {
      proto.createPattern = savedCreatePattern;
      savedCreatePattern = null;
    }
  }
}

async function waitForTwoFrames(): Promise<void> {
  await new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => resolve());
    });
  });
}

function hasZeroBackgroundSize(backgroundSize: string): boolean {
  if (!backgroundSize || backgroundSize === 'auto' || backgroundSize === 'cover' || backgroundSize === 'contain') {
    return false;
  }
  return backgroundSize
    .split(',')
    .some((layer) =>
      layer
        .trim()
        .split(/\s+/)
        .some((token) => /^0+(?:\.0+)?(?:px|%|em|rem|vw|vh|mm|cm|pt)?$/i.test(token))
    );
}

function hasExplicitSvgDimensions(uri: string): boolean {
  let decoded = uri;
  try {
    decoded = decodeURIComponent(uri);
  } catch {
    // Keep raw string if URI decoding fails.
  }
  const openTag = decoded.match(/<svg\b[^>]*>/i)?.[0] ?? '';
  if (!openTag) return false;
  const hasPositiveWidth = /\swidth\s*=\s*["']?[1-9]\d*(?:\.\d+)?(?:px)?["']?(?=[\s/>])/i.test(openTag);
  const hasPositiveHeight = /\sheight\s*=\s*["']?[1-9]\d*(?:\.\d+)?(?:px)?["']?(?=[\s/>])/i.test(openTag);
  return hasPositiveWidth && hasPositiveHeight;
}

function isFragileBackgroundImage(backgroundImage: string): boolean {
  if (!backgroundImage || backgroundImage === 'none') return false;
  const lower = backgroundImage.toLowerCase();
  if (
    lower.includes('repeating-linear-gradient') ||
    lower.includes('repeating-radial-gradient') ||
    lower.includes('repeating-conic-gradient')
  ) {
    return true;
  }
  if (lower.includes('data:image/svg+xml') && !hasExplicitSvgDimensions(backgroundImage)) {
    return true;
  }
  return false;
}

function hideBrokenImage(image: HTMLImageElement): void {
  image.dataset.brokenCertImg = 'true';
  image.style.display = 'none';
  image.style.visibility = 'hidden';
  image.removeAttribute('crossorigin');
  image.removeAttribute('src');
}

async function embedImageAsDataUrl(image: HTMLImageElement): Promise<void> {
  if (!image.getAttribute('src') || !image.src) {
    hideBrokenImage(image);
    return;
  }
  if (image.src.startsWith('data:')) {
    if (
      image.src.toLowerCase().startsWith('data:image/svg+xml') &&
      !hasExplicitSvgDimensions(image.src)
    ) {
      hideBrokenImage(image);
      return;
    }
    if (image.complete && (image.naturalWidth === 0 || image.naturalHeight === 0)) {
      hideBrokenImage(image);
    }
    return;
  }

  image.crossOrigin = 'anonymous';
  try {
    const response = await fetch(image.currentSrc || image.src, {
      mode: 'cors',
      credentials: 'omit',
    });
    if (!response.ok) throw new Error(`Image request failed (${response.status}).`);
    const dataUrl = await blobToDataUrl(await response.blob());
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      image.addEventListener('load', done, { once: true });
      image.addEventListener('error', done, { once: true });
      image.src = dataUrl;
      window.setTimeout(done, 2500);
    });
    if (!image.complete || image.naturalWidth === 0 || image.naturalHeight === 0) {
      hideBrokenImage(image);
    }
  } catch {
    hideBrokenImage(image);
  }
}

export async function printCertificate(
  entry: SubmissionRow
): Promise<void> {
  const [{ default: PrintViews }, React] = await Promise.all([
    import('../studio/PrintViews'),
    import('react'),
  ]);

  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText =
    'position:fixed;left:-100000px;top:0;width:1188px;height:840px;overflow:hidden;pointer-events:none;';
  document.body.appendChild(host);

  const root = createRoot(host);
  try {
    flushSync(() => {
      root.render(
        React.createElement(PrintViews, {
          mode: 'certificate',
          entry,
          allRows: [entry],
          onClose: () => undefined,
        })
      );
    });

    const stage = host.querySelector<HTMLElement>('.lux-stage');
    if (!stage) throw new Error('Certificate template could not be rendered.');

    await waitForImages(stage);

    const styles = await collectStyles();
    const certificateHtml = stage.outerHTML;
    const doc = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Sanrachna E-Certificate - ${entry.reference_id}</title>
    <style>
      ${styles}
      @page { size: A4 landscape; margin: 0; }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        width: 297mm !important;
        height: 210mm !important;
        overflow: hidden !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      body { background: #fff !important; }
      .lux-stage {
        position: relative !important;
        width: 297mm !important;
        height: 210mm !important;
        max-width: none !important;
        margin: 0 !important;
        padding: 0 !important;
        border-radius: 0 !important;
        box-sizing: border-box !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
        overflow: hidden !important;
      }
      .lux-sheet {
        height: 210mm !important;
        min-height: 210mm !important;
        box-sizing: border-box !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
      .lux-canvas {
        padding: 10mm 14mm 6mm !important;
        justify-content: space-between !important;
        gap: 1mm !important;
      }
      .lux-header {
        padding-bottom: 10px !important;
        margin: 0 4px !important;
      }
      .lux-hero,
      .lux-recipient,
      .lux-citation,
      .lux-footer {
        margin-top: 0 !important;
      }
      .lux-title {
        font-size: 42pt !important;
      }
      .lux-presented {
        margin: 12px 0 14px !important;
      }
      .lux-name {
        font-size: 46pt !important;
        line-height: 1.25 !important;
        margin: 0 !important;
        padding-top: 2px !important;
        padding-bottom: 2px !important;
      }
      .lux-name-flourish {
        margin-top: 4px !important;
      }
      .lux-citation {
        margin: 0 auto 2mm !important;
      }
      .lux-citation-text {
        font-size: 11pt !important;
        line-height: 1.38 !important;
      }
      .lux-footer {
        display: grid !important;
        grid-template-columns: 1fr auto 1fr !important;
        align-items: center !important;
        padding: 3mm 24px 0 !important;
      }
      .lux-stamp-wrap svg {
        width: 96px !important;
        height: 96px !important;
        max-width: 96px !important;
        max-height: 96px !important;
      }
      .lux-qr-shell > svg {
        width: 78px !important;
        height: 78px !important;
        max-width: 78px !important;
        max-height: 78px !important;
      }
      .lux-spine-label {
        position: static !important;
        width: max-content !important;
        max-width: none !important;
        overflow: visible !important;
        line-height: 1.4 !important;
        padding: 4px 0 !important;
        transform: rotate(-90deg) !important;
        writing-mode: horizontal-tb !important;
      }
      .lux-spine-center-box {
        position: absolute !important;
        left: 50% !important;
        top: 50% !important;
        width: 44px !important;
        height: 470px !important;
        transform: translate(-50%, -50%) !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        overflow: hidden !important;
      }
      .sx2-print-wrap, .sx2-print-bar { display: none !important; }
    </style>
  </head>
  <body>${certificateHtml}</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.setAttribute('title', 'Sanrachna E-Certificate Print');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText =
      'position:fixed;left:-100000px;top:0;width:297mm;height:210mm;border:0;';
    document.body.appendChild(iframe);

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      iframe.onload = finish;
      iframe.srcdoc = doc;
      window.setTimeout(finish, 2500);
    });

    const frameWindow = iframe.contentWindow;
    if (!frameWindow) throw new Error('Certificate print window is unavailable.');

    await waitForImages(iframe.contentDocument?.body as HTMLElement);

    frameWindow.focus();
    frameWindow.print();

    const cleanup = () => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    };
    frameWindow.addEventListener('afterprint', cleanup, { once: true });
    window.setTimeout(cleanup, 10000);
  } finally {
    root.unmount();
    if (host.parentNode) host.parentNode.removeChild(host);
  }
}

export async function renderCertificateToCanvas(entry: SubmissionRow): Promise<HTMLCanvasElement> {
  const [{ default: PrintViews }, React] = await Promise.all([
    import('../studio/PrintViews'),
    import('react'),
  ]);

  const host = document.createElement('div');
  host.style.cssText =
    'position:fixed;left:-10000px;top:0;width:1122px;height:793px;overflow:hidden;pointer-events:none;';
  document.body.appendChild(host);

  const root = createRoot(host);
  try {
    flushSync(() => {
      root.render(
        React.createElement(PrintViews, {
          mode: 'certificate',
          entry,
          allRows: [entry],
          onClose: () => undefined,
        })
      );
    });

    const stage = host.querySelector<HTMLElement>('.lux-stage');
    if (!stage) throw new Error('Certificate template could not be rendered.');
    stage.style.width = '1122px';
    stage.style.height = '793px';
    stage.style.maxWidth = '1122px';
    stage.style.aspectRatio = '297 / 210';
    stage.style.margin = '0';
    stage.style.borderRadius = '0';
    await waitForExportAssets(stage);

    const images = Array.from(stage.querySelectorAll<HTMLImageElement>('img'));
    await Promise.all(images.map((image) => embedImageAsDataUrl(image)));

    // Verify all remaining images have non-zero intrinsic dimensions; hide any broken ones.
    for (const image of Array.from(stage.querySelectorAll<HTMLImageElement>('img'))) {
      if (image.dataset.brokenCertImg === 'true') continue;
      if (!image.complete || image.naturalWidth === 0 || image.naturalHeight === 0) {
        hideBrokenImage(image);
      }
    }

    // Ensure layout & fonts are fully painted before html2canvas measures elements.
    await waitForTwoFrames();

    try {
      return await withSafeCreatePattern(() =>
        html2canvas(stage, {
          scale: 2,
          width: 1122,
          height: 793,
          windowWidth: 1122,
          windowHeight: 793,
          backgroundColor: '#FFFDF7',
          useCORS: true,
          allowTaint: false,
          logging: false,
          imageTimeout: 15000,
          onclone: (clonedDocument) => {
            const captureOverrides = clonedDocument.createElement('style');
            captureOverrides.textContent = `
              .lux-stage {
                width: 1122px !important;
                height: 793px !important;
                max-width: 1122px !important;
                margin: 0 !important;
                border-radius: 0 !important;
                overflow: hidden !important;
              }
              .lux-sheet {
                width: 1122px !important;
                height: 793px !important;
                background-color: #FAF5EB !important;
              }
              /* Prevent 0x0 createPattern crashes from SVG noise data-URIs & repeating gradients */
              .lux-grain,
              .lux-qr-texture,
              .sx2-paper-grain {
                background: none !important;
                background-image: none !important;
              }
              .lux-stage::before,
              .lux-stage::after,
              .lux-stage *::before,
              .lux-stage *::after {
                background-image: none !important;
                border-image: none !important;
              }
              [data-cert-clean-before="true"]::before {
                background-image: none !important;
                content: none !important;
              }
              [data-cert-clean-after="true"]::after {
                background-image: none !important;
                content: none !important;
              }
              /* Solid border fallbacks to avoid border-image pattern canvas bugs */
              .lux-spine {
                border-image: none !important;
                border-right: 3px solid #D4A437 !important;
              }
              .lux-border-outer {
                border-image: none !important;
                border: 2px solid #9E6B24 !important;
              }
              /* Preserve solid maroon text fix (no gradient-text boxes in html2canvas) */
              .lux-college,
              .lux-title,
              .lux-name {
                background: none !important;
                background-image: none !important;
                background-clip: border-box !important;
                -webkit-background-clip: border-box !important;
                -webkit-text-fill-color: initial !important;
                color: #5A0E19 !important;
              }
              .lux-name {
                color: #6B1220 !important;
              }
              /* Ensure decorative dividers have explicit integer >= 1px dimensions & solid fallback */
              .lux-ribbon-line {
                width: 72px !important;
                min-width: 72px !important;
                height: 1px !important;
                min-height: 1px !important;
                background: #B88622 !important;
                background-image: none !important;
              }
              .lux-sub-bar {
                width: 64px !important;
                min-width: 64px !important;
                height: 2px !important;
                min-height: 2px !important;
                background: #B88622 !important;
                background-image: none !important;
              }
              .lux-nf-line {
                width: 120px !important;
                min-width: 120px !important;
                height: 2px !important;
                min-height: 2px !important;
                background: #C4962C !important;
                background-image: none !important;
              }
              .lux-spine-vline {
                width: 2px !important;
                min-width: 2px !important;
                height: 44px !important;
                min-height: 44px !important;
                background: #E6C364 !important;
                background-image: none !important;
              }
              .lux-meta-bar {
                width: 3px !important;
                min-width: 3px !important;
                min-height: 28px !important;
                background: #B88622 !important;
                background-image: none !important;
              }
              .lux-canvas {
                padding-bottom: 18px !important;
              }
              .lux-footer {
                min-height: 112px !important;
                padding-bottom: 8px !important;
              }
            `;
            clonedDocument.head.appendChild(captureOverrides);

            const clonedView = clonedDocument.defaultView;
            const clonedRoot = clonedDocument.querySelector<HTMLElement>('.lux-stage') || clonedDocument.body;
            const allElements = [
              clonedRoot,
              ...Array.from(clonedRoot.querySelectorAll<HTMLElement>('*')),
            ];

            for (const el of allElements) {
              if (el.tagName === 'CANVAS') {
                const canvasEl = el as HTMLCanvasElement;
                if (canvasEl.width === 0 || canvasEl.height === 0) {
                  canvasEl.style.display = 'none';
                  canvasEl.remove();
                }
                continue;
              }

              if (el.tagName === 'IMG') {
                const imgEl = el as HTMLImageElement;
                imgEl.crossOrigin = 'anonymous';
                if (
                  imgEl.dataset.brokenCertImg === 'true' ||
                  !imgEl.getAttribute('src') ||
                  (imgEl.complete && (imgEl.naturalWidth === 0 || imgEl.naturalHeight === 0))
                ) {
                  imgEl.style.display = 'none';
                  imgEl.style.visibility = 'hidden';
                  imgEl.removeAttribute('src');
                }
                continue;
              }

              if (!clonedView) continue;
              const computed = clonedView.getComputedStyle(el);
              const bgImage = computed.backgroundImage;
              if (bgImage && bgImage !== 'none') {
                const rect = el.getBoundingClientRect();
                if (
                  rect.width <= 0 ||
                  rect.height <= 0 ||
                  hasZeroBackgroundSize(computed.backgroundSize) ||
                  isFragileBackgroundImage(bgImage)
                ) {
                  el.style.backgroundImage = 'none';
                }
              }

              for (const pseudo of ['::before', '::after'] as const) {
                const pseudoStyle = clonedView.getComputedStyle(el, pseudo);
                if (pseudoStyle.content && pseudoStyle.content !== 'none' && pseudoStyle.content !== 'normal') {
                  if (
                    isFragileBackgroundImage(pseudoStyle.backgroundImage) ||
                    hasZeroBackgroundSize(pseudoStyle.backgroundSize)
                  ) {
                    el.setAttribute(
                      pseudo === '::before' ? 'data-cert-clean-before' : 'data-cert-clean-after',
                      'true'
                    );
                  }
                }
              }
            }
          },
        })
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === 'SecurityError') {
        throw new Error('Direct PNG/PDF export was blocked by browser CORS security.');
      }
      throw error instanceof Error
        ? error
        : new Error('The certificate could not be captured for export.');
    }
  } finally {
    root.unmount();
    if (host.parentNode) host.parentNode.removeChild(host);
  }
}

export async function downloadCertificatePng(entry: SubmissionRow): Promise<void> {
  const canvas = await renderCertificateToCanvas(entry);
  const blob = await new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob(
        (result) => result
          ? resolve(result)
          : reject(new Error('PNG encoding failed. Browser canvas export returned no data.')),
        'image/png',
        1
      );
    } catch (error) {
      reject(error);
    }
  });

  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = `Sanrachna-Certificate-${entry.reference_id}.png`;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
}

export async function downloadCertificatePdf(entry: SubmissionRow): Promise<void> {
  const canvas = await renderCertificateToCanvas(entry);
  let imgData: string;
  try {
    imgData = canvas.toDataURL('image/png', 1);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'SecurityError') {
      throw new Error('Direct PDF export was blocked by browser CORS/tainted-canvas security.');
    }
    throw error instanceof Error
      ? error
      : new Error('The PDF image could not be encoded.');
  }
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  pdf.addImage(imgData, 'PNG', 0, 0, 297, 210);
  pdf.save(`Sanrachna-Certificate-${entry.reference_id}.pdf`);
}
