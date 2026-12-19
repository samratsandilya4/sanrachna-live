import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { SubmissionRow } from '../studio/types';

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
        position: absolute !important;
        left: 50% !important;
        top: 50% !important;
        width: max-content !important;
        max-width: none !important;
        overflow: visible !important;
        line-height: 1.4 !important;
        padding: 4px 0 !important;
        transform: translate(-50%, -50%) rotate(-90deg) !important;
        writing-mode: horizontal-tb !important;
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
