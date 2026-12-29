export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'viaje';
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function clampNumber(val: unknown, min: number, max: number): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

export const TRANSPORT_MODES = [
  'flight',
  'shinkansen',
  'train',
  'bus',
  'ferry',
  'car',
  'walk',
] as const;

export type TransportMode = (typeof TRANSPORT_MODES)[number];

export function normalizeTransport(val: unknown, fallback: TransportMode = 'train'): TransportMode {
  if (typeof val === 'string' && (TRANSPORT_MODES as readonly string[]).includes(val)) {
    return val as TransportMode;
  }
  return fallback;
}

export const STOP_CATEGORIES = [
  'sight',
  'food',
  'hotel',
  'tcg',
  'transport',
  'nature',
  'shopping',
] as const;

export type StopCategory = (typeof STOP_CATEGORIES)[number];

export function normalizeCategory(val: unknown): StopCategory {
  if (typeof val === 'string' && (STOP_CATEGORIES as readonly string[]).includes(val)) {
    return val as StopCategory;
  }
  return 'sight';
}

export function randomId(prefix: string): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

export const VALID_STORAGE_KEY_RE =
  /^trips\/trp_[a-f0-9]+\/day_[a-f0-9]+\/pht_[a-f0-9]+\.(webp|jpg|png|avif)$/;

/**
 * Verifies the uploaded binary starts with real WebP, JPEG, PNG, or AVIF magic bytes.
 * Prevents uploading arbitrary non-image payloads to R2.
 */
export function detectImageMime(buffer: ArrayBuffer): string | null {
  if (buffer.byteLength < 12) return null;
  const b = new Uint8Array(buffer, 0, 12);
  // WebP: RIFF....WEBP
  if (
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50
  ) {
    return 'image/webp';
  }
  // JPEG: FF D8 FF
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return 'image/png';
  }
  // AVIF / ISO BMFF: ....ftyp
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    return 'image/avif';
  }
  return null;
}
