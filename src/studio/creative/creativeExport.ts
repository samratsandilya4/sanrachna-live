import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { embedImageAsDataUrl, withSafeCreatePattern } from '../../utils/certificatePrint';

export type MotifType =
  | 'zero_rings'
  | 'botanical_ink'
  | 'celestial_dust'
  | 'architectural_lines'
  | 'watercolor_horizon'
  | 'geometric_heritage';

export interface ArtDirection {
  moodLabel: string;
  palette: {
    baseIvory: string;
    washPrimary: string;
    washSecondary: string;
    accentLine: string;
    borderTint: string;
  };
  motifType: MotifType;
  imagePrompt?: string;
}

export const DEFAULT_ART_DIRECTION: ArtDirection = {
  moodLabel: 'Editorial Ivory Heritage',
  palette: {
    baseIvory: '#FBF7EE',
    washPrimary: '#F3E5CA',
    washSecondary: '#EBD5C8',
    accentLine: '#C8A24A',
    borderTint: '#B9924A',
  },
  motifType: 'zero_rings',
};

export async function captureElementToCanvas(
  element: HTMLElement,
  width: number,
  height: number,
  scale = 2
): Promise<HTMLCanvasElement> {
  if ('fonts' in document) {
    await document.fonts.ready;
  }

  const images = Array.from(element.querySelectorAll('img'));
  await Promise.all(images.map((img) => embedImageAsDataUrl(img)));

  return await withSafeCreatePattern(() =>
    html2canvas(element, {
      scale,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#FBF7EE',
      logging: false,
      width,
      height,
      windowWidth: width,
      windowHeight: height,
      onclone: (clonedDoc) => {
        clonedDoc.querySelectorAll('img').forEach((img) => {
          if (img.complete && (img.naturalWidth === 0 || img.naturalHeight === 0)) {
            img.style.display = 'none';
          }
        });
        clonedDoc.querySelectorAll('canvas').forEach((c) => {
          if (c.width === 0 || c.height === 0) {
            c.style.display = 'none';
          }
        });
      },
    })
  );
}

export async function downloadElementAsPng(
  element: HTMLElement,
  filename: string,
  width: number,
  height: number,
  scale = 2
): Promise<Blob> {
  const canvas = await captureElementToCanvas(element, width, height, scale);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 1)
  );
  if (!blob) throw new Error('Failed to encode PNG image.');

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return blob;
}

export async function downloadElementAsA4Pdf(
  element: HTMLElement,
  filename: string,
  width: number,
  height: number
): Promise<void> {
  const canvas = await captureElementToCanvas(element, width, height, 2);
  const dataUrl = canvas.toDataURL('image/png', 1);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  pdf.addImage(dataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  pdf.save(filename);
}
