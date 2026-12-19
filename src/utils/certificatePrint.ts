import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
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

async function embedImageAsDataUrl(image: HTMLImageElement): Promise<void> {
  if (!image.src) {
    image.src = 'data:image/svg+xml;charset=utf-8,%3Csvg xmlns="http://www.w3.org/2000/svg"/%3E';
    return;
  }
  if (image.src.startsWith('data:')) return;

  image.crossOrigin = 'anonymous';
  try {
    const response = await fetch(image.currentSrc || image.src, {
      mode: 'cors',
      credentials: 'omit',
    });
    if (!response.ok) throw new Error(`Image request failed (${response.status}).`);
    image.src = await blobToDataUrl(await response.blob());
  } catch {
    image.removeAttribute('crossorigin');
    image.src = 'data:image/svg+xml;charset=utf-8,%3Csvg xmlns="http://www.w3.org/2000/svg"/%3E';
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

export async function downloadCertificatePng(entry: SubmissionRow): Promise<void> {
  const [{ default: PrintViews }, React] = await Promise.all([
    import('../studio/PrintViews'),
    import('react'),
  ]);

  const host = document.createElement('div');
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
    await waitForExportAssets(stage);

    const clone = stage.cloneNode(true) as HTMLElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    clone.style.width = '1188px';
    clone.style.height = '840px';
    clone.style.maxWidth = '1188px';
    clone.style.height = '840px';
    clone.style.aspectRatio = '297 / 210';

    const images = Array.from(clone.querySelectorAll<HTMLImageElement>('img'));
    await Promise.all(images.map(embedImageAsDataUrl));

    const styles = await collectStyles();
    const svg = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="2376" height="1680" viewBox="0 0 1188 840">',
      '<foreignObject width="1188" height="840">',
      '<div xmlns="http://www.w3.org/1999/xhtml">',
      `<style>${styles.replace(/<\/style/gi, '<\\/style')}</style>`,
      clone.outerHTML,
      '</div></foreignObject></svg>',
    ].join('');

    const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const raster = new Image();
        raster.onload = () => resolve(raster);
        raster.onerror = () => reject(new Error('Certificate rasterization failed.'));
        raster.src = svgUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = 2376;
      canvas.height = 1680;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas export is unavailable.');
      context.drawImage(image, 0, 0, 2376, 1680);
      const blob = await new Promise<Blob>((resolve, reject) => {
        try {
          canvas.toBlob(
            (result) => result ? resolve(result) : reject(new Error('PNG encoding failed.')),
            'image/png',
            1
          );
        } catch (error) {
          reject(error);
        }
      }).catch((error) => {
        if (error instanceof DOMException && error.name === 'SecurityError') throw error;
        throw error;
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
    } finally {
      URL.revokeObjectURL(svgUrl);
    }
  } catch (error) {
    const isSecurityError =
      error instanceof DOMException
      && error.name === 'SecurityError';
    const isCorsError =
      error instanceof Error
      && /cors|taint|tained|origin|security|PNG encoding|rasterization|canvas/i.test(error.message);

    if (isSecurityError || isCorsError) {
      await printCertificate(entry);
      throw new Error(
        'PNG export was blocked by browser CORS/tainted-canvas security. The 1-page A4 Landscape Print/PDF dialog was opened instead.'
      );
    }
    throw error;
  } finally {
    root.unmount();
    if (host.parentNode) host.parentNode.removeChild(host);
  }
}
