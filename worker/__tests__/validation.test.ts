import { describe, expect, it } from 'vitest';
import {
  clampNumber,
  detectImageMime,
  isValidEmail,
  normalizeTransport,
  slugify,
  VALID_STORAGE_KEY_RE,
} from '../validation';

describe('worker validation', () => {
  it('slugifies Spanish accented titles cleanly', () => {
    expect(slugify('Japón 2027: Tokio & Kioto!')).toBe('japon-2027-tokio-kioto');
    expect(slugify('   ')).toBe('viaje');
  });

  it('validates emails and clamps coordinates', () => {
    expect(isValidEmail('sebo.iglesias96@gmail.com')).toBe(true);
    expect(isValidEmail('not-an-email')).toBe(false);
    expect(clampNumber('35.6895', -90, 90)).toBe(35.6895);
    expect(clampNumber(999, -90, 90)).toBe(90);
    expect(clampNumber('', -90, 90)).toBeNull();
  });

  it('normalizes transport modes with fallback', () => {
    expect(normalizeTransport('shinkansen')).toBe('shinkansen');
    expect(normalizeTransport('teleport', 'train')).toBe('train');
  });

  it('validates storage key format and real WebP magic bytes', () => {
    expect(VALID_STORAGE_KEY_RE.test('trips/trp_a1b2/day_c3d4/pht_e5f6.webp')).toBe(true);
    expect(VALID_STORAGE_KEY_RE.test('../../etc/passwd')).toBe(false);
    expect(VALID_STORAGE_KEY_RE.test('random-probe.jpg')).toBe(false);

    const webp = Buffer.from('UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=', 'base64');
    const ab = webp.buffer.slice(webp.byteOffset, webp.byteOffset + webp.byteLength);
    expect(detectImageMime(ab)).toBe('image/webp');

    const bogus = new TextEncoder().encode('<html>not an image</html>');
    expect(detectImageMime(bogus.buffer.slice(0) as ArrayBuffer)).toBeNull();
  });
});
