import exifr from 'exifr';
import type { TripDay } from '../types';

export interface PhotoExif {
  lat: number | null;
  lng: number | null;
  takenAt: string | null; // ISO string
  takenDate: string | null; // YYYY-MM-DD
}

export async function extractPhotoExif(file: File): Promise<PhotoExif> {
  try {
    const parsed = await exifr.parse(file, {
      gps: true,
      pick: ['DateTimeOriginal', 'CreateDate', 'ModifyDate', 'latitude', 'longitude'],
    });

    const lat =
      typeof parsed?.latitude === 'number' && Number.isFinite(parsed.latitude)
        ? Number(parsed.latitude.toFixed(6))
        : null;
    const lng =
      typeof parsed?.longitude === 'number' && Number.isFinite(parsed.longitude)
        ? Number(parsed.longitude.toFixed(6))
        : null;

    const rawDate = parsed?.DateTimeOriginal || parsed?.CreateDate || parsed?.ModifyDate;
    let takenAt: string | null = null;
    let takenDate: string | null = null;
    if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
      takenAt = rawDate.toISOString();
      const y = rawDate.getFullYear();
      const m = String(rawDate.getMonth() + 1).padStart(2, '0');
      const d = String(rawDate.getDate()).padStart(2, '0');
      takenDate = `${y}-${m}-${d}`;
    }

    return { lat, lng, takenAt, takenDate };
  } catch {
    return { lat: null, lng: null, takenAt: null, takenDate: null };
  }
}

export function matchDayByDate(days: TripDay[], takenDate: string | null): TripDay | null {
  if (!takenDate) return null;
  return days.find((d) => d.date === takenDate) || null;
}
