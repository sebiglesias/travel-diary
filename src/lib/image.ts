export interface CompressedPhoto {
  blob: Blob;
  mimeType: string;
  filename: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mimeType, quality));
}

/**
 * Compresses any browser-decodable photo to WebP (~180–350 KB) with max 1600px edge.
 * Falls back gracefully to JPEG if the browser does not support WebP canvas encoding.
 */
export async function compressPhotoToWebP(
  file: File,
  maxEdge = 1600,
  targetBytes = 340_000
): Promise<CompressedPhoto> {
  const img = await loadImage(file);
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar canvas 2D.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  let mimeType = 'image/webp';
  let quality = 0.82;
  let blob = await canvasToBlob(canvas, mimeType, quality);

  // Some older Safari versions return image/png when asked for image/webp
  if (!blob || blob.type !== 'image/webp') {
    mimeType = 'image/jpeg';
    blob = await canvasToBlob(canvas, mimeType, quality);
  }

  // Adaptive step-down if image is unusually detailed/large
  while (blob && blob.size > targetBytes && quality > 0.45) {
    quality -= 0.1;
    const next = await canvasToBlob(canvas, mimeType, quality);
    if (next) blob = next;
  }

  if (!blob) throw new Error('No se pudo comprimir la imagen.');

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
  const ext = mimeType === 'image/webp' ? 'webp' : 'jpg';
  return {
    blob,
    mimeType,
    filename: `${baseName}.${ext}`,
    width,
    height,
    originalBytes: file.size,
    compressedBytes: blob.size,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
