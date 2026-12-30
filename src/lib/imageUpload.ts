import { isValidProductImageUrl, LIMITS } from './validation';

export interface CompressedProductImage {
  dataUrl: string;
  width: number;
  height: number;
  approxBytes: number;
  format: 'webp' | 'jpeg';
}

const MAX_RAW_FILE_BYTES = 20 * 1024 * 1024; // 20 MB safety cap
const TARGET_DATA_URL_MAX_CHARS = Math.min(112000, LIMITS.productImageUrl - 4000);
const DIMENSION_STEPS = [480, 360, 280];
const QUALITY_STEPS = [0.82, 0.72, 0.6, 0.48, 0.36];

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read that image file. Try a standard JPG, PNG, or WebP photo.'));
    };
    img.src = objectUrl;
  });
}

function isSupportedImageFile(file: File): boolean {
  if (file.type) {
    return file.type.startsWith('image/') && file.type !== 'image/svg+xml';
  }
  return /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name);
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  return Math.round((b64.length * 3) / 4);
}

export function formatImageByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb} KB`;
}

export async function compressProductImage(file: File): Promise<CompressedProductImage> {
  if (!file || file.size <= 0) {
    throw new Error('Please choose a valid image file.');
  }
  if (!isSupportedImageFile(file)) {
    throw new Error('Unsupported file format. Please upload a JPG, PNG, or WebP image.');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Image file is too large (max 20 MB).');
  }

  const img = await loadImageElement(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (!srcWidth || !srcHeight) {
    throw new Error('Image dimensions could not be determined.');
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser image compression is unavailable.');
  }

  for (const maxEdge of DIMENSION_STEPS) {
    const scale = Math.min(1, maxEdge / Math.max(srcWidth, srcHeight));
    const width = Math.max(1, Math.round(srcWidth * scale));
    const height = Math.max(1, Math.round(srcHeight * scale));
    canvas.width = width;
    canvas.height = height;

    // Try WebP first (supports transparency & compact file size)
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    for (const q of QUALITY_STEPS) {
      const webpUrl = canvas.toDataURL('image/webp', q);
      if (
        webpUrl.startsWith('data:image/webp;base64,') &&
        webpUrl.length <= TARGET_DATA_URL_MAX_CHARS &&
        isValidProductImageUrl(webpUrl)
      ) {
        return {
          dataUrl: webpUrl,
          width,
          height,
          approxBytes: estimateDataUrlBytes(webpUrl),
          format: 'webp',
        };
      }
    }

    // Fallback to JPEG on clean white surface (flattens transparency safely)
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    for (const q of QUALITY_STEPS) {
      const jpegUrl = canvas.toDataURL('image/jpeg', q);
      if (
        jpegUrl.startsWith('data:image/jpeg;base64,') &&
        jpegUrl.length <= TARGET_DATA_URL_MAX_CHARS &&
        isValidProductImageUrl(jpegUrl)
      ) {
        return {
          dataUrl: jpegUrl,
          width,
          height,
          approxBytes: estimateDataUrlBytes(jpegUrl),
          format: 'jpeg',
        };
      }
    }
  }

  throw new Error('Unable to compress this image under 90 KB. Please choose a simpler or smaller photo.');
}
