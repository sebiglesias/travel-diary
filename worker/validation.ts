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
