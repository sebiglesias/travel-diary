import { describe, expect, it } from 'vitest';
import { clampNumber, isValidEmail, normalizeTransport, slugify } from '../validation';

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
});
