export interface CompressionResult {
  file: File;
  originalSize: number;
  compressedSize: number;
  wasCompressed: boolean;
}

const rasterTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export async function compressImage(file: File): Promise<CompressionResult> {
  const originalSize = file.size;
  if (
    !rasterTypes.has(file.type) ||
    originalSize <= 350 * 1024
  ) {
    return { file, originalSize, compressedSize: originalSize, wasCompressed: false };
  }

  try {
    const bitmap =
      typeof createImageBitmap === 'function'
        ? await createImageBitmap(file)
        : await new Promise<ImageBitmap>((resolve, reject) => {
            const image = new Image();
            const objectUrl = URL.createObjectURL(file);
            image.onload = () => {
              const canvas = document.createElement('canvas');
              canvas.width = image.naturalWidth;
              canvas.height = image.naturalHeight;
              const context = canvas.getContext('2d');
              if (!context) {
                URL.revokeObjectURL(objectUrl);
                reject(new Error('Canvas is unavailable.'));
                return;
              }
              context.drawImage(image, 0, 0);
              canvas.toBlob(
                (blob) => {
                  URL.revokeObjectURL(objectUrl);
                  if (!blob) {
                    reject(new Error('Unable to encode image.'));
                    return;
                  }
                  resolve(blob as unknown as ImageBitmap);
                },
                'image/webp',
                0.8
              );
            };
            image.onerror = () => {
              URL.revokeObjectURL(objectUrl);
              reject(new Error('Unable to decode image.'));
            };
            image.src = objectUrl;
          });

    const width = 'width' in bitmap ? bitmap.width : 0;
    const height = 'height' in bitmap ? bitmap.height : 0;
    if (!width || !height) {
      if ('close' in bitmap) bitmap.close();
      return { file, originalSize, compressedSize: originalSize, wasCompressed: false };
    }

    const scale = Math.min(1, 1600 / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      if ('close' in bitmap) bitmap.close();
      return { file, originalSize, compressedSize: originalSize, wasCompressed: false };
    }
    context.drawImage(bitmap as CanvasImageSource, 0, 0, targetWidth, targetHeight);
    if ('close' in bitmap) bitmap.close();

    const encodeAsWebp = async () =>
      new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', 0.8)
      );
    let encoded = await encodeAsWebp();
    if (!encoded) {
      encoded = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.8)
      );
    }
    if (!encoded || encoded.size >= originalSize) {
      return { file, originalSize, compressedSize: originalSize, wasCompressed: false };
    }

    const baseName = file.name.replace(/\.[^.]+$/, '');
    const extension = encoded.type === 'image/webp' ? 'webp' : 'jpg';
    const compressed = new File([encoded], `${baseName}.${extension}`, {
      type: encoded.type,
      lastModified: Date.now(),
    });
    return {
      file: compressed,
      originalSize,
      compressedSize: compressed.size,
      wasCompressed: true,
    };
  } catch {
    return { file, originalSize, compressedSize: originalSize, wasCompressed: false };
  }
}
