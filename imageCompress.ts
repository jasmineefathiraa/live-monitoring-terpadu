import { APP_CONFIG } from '../config';

export interface CompressedImageResult {
  dataUrl: string;
  base64: string;
  width: number;
  height: number;
}

/**
 * Mengompres foto dari kamera/galeri di browser:
 * sisi terpanjang maks 1280 px, format JPEG kualitas ~0.7.
 */
export async function compressImageToJpeg(
  file: File
): Promise<CompressedImageResult> {
  const maxDim = APP_CONFIG.PHOTO_MAX_DIMENSION;
  const quality = APP_CONFIG.PHOTO_JPEG_QUALITY;

  let source: CanvasImageSource;
  let origWidth: number;
  let origHeight: number;
  let cleanup: () => void = () => {};

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      });
      source = bitmap;
      origWidth = bitmap.width;
      origHeight = bitmap.height;
      cleanup = () => bitmap.close();
    } catch {
      const loaded = await loadHtmlImage(file);
      source = loaded.img;
      origWidth = loaded.width;
      origHeight = loaded.height;
      cleanup = loaded.cleanup;
    }
  } else {
    const loaded = await loadHtmlImage(file);
    source = loaded.img;
    origWidth = loaded.width;
    origHeight = loaded.height;
    cleanup = loaded.cleanup;
  }

  try {
    const longest = Math.max(origWidth, origHeight);
    const scale = longest > maxDim ? maxDim / longest : 1;
    const targetWidth = Math.max(1, Math.round(origWidth * scale));
    const targetHeight = Math.max(1, Math.round(origHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar Canvas.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');

    return {
      dataUrl,
      base64,
      width: targetWidth,
      height: targetHeight,
    };
  } finally {
    cleanup();
  }
}

function loadHtmlImage(
  file: File
): Promise<{
  img: HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gagal membaca file gambar.'));
    };
    img.src = url;
  });
}
