import type { TransportMode, TripDay } from '../types';

export interface GeocodeResult {
  name: string;
  label: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
}

export async function searchPlaces(query: string): Promise<GeocodeResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = (await res.json()) as {
    features?: Array<{
      geometry?: { coordinates?: [number, number] };
      properties?: {
        name?: string;
        city?: string;
        state?: string;
        country?: string;
        street?: string;
      };
    }>;
  };

  return (data.features || [])
    .filter((f) => f.geometry?.coordinates && f.geometry.coordinates.length === 2)
    .map((f) => {
      const [lng, lat] = f.geometry!.coordinates!;
      const p = f.properties || {};
      const name = p.name || p.city || p.street || q;
      const parts = [p.name, p.city, p.state, p.country].filter(Boolean);
      const uniqueParts = [...new Set(parts)];
      return {
        name,
        label: uniqueParts.join(', '),
        city: p.city || p.name || '',
        country: p.country || '',
        lat,
        lng,
      };
    });
}

/**
 * Generates curved great-circle / elevated arc coordinates between two [lng, lat] points.
 * Handles trans-Pacific / antimeridian flights cleanly by unwrapping longitudes.
 */
export function buildCurvedArc(
  from: [number, number],
  to: [number, number],
  steps = 48
): [number, number][] {
  const [lng1, lat1] = from;
  let [lng2, lat2] = to;

  // Shortest longitudinal path (e.g., Toronto -79.6 -> Tokyo 139.8 crosses Pacific/Arctic smoothly)
  let dLng = lng2 - lng1;
  if (dLng > 180) lng2 -= 360;
  else if (dLng < -180) lng2 += 360;
  dLng = lng2 - lng1;

  const dLat = lat2 - lat1;
  const dist = Math.hypot(dLng, dLat);
  if (dist < 0.01) return [from, to];

  // Subtle northward/perpendicular bow for visual clarity on Web Mercator
  const bow = Math.min(18, dist * 0.16);
  const midLng = (lng1 + lng2) / 2;
  const midLat = Math.min(78, Math.max(-78, (lat1 + lat2) / 2 + bow * 0.65));

  const coords: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const lng = inv * inv * lng1 + 2 * inv * t * midLng + t * t * lng2;
    const lat = inv * inv * lat1 + 2 * inv * t * midLat + t * t * lat2;
    coords.push([lng, lat]);
  }
  return coords;
}

export interface RouteFeature {
  type: 'Feature';
  properties: {
    mode: TransportMode;
    fromDay: number;
    toDay: number;
    kind: 'flight' | 'shinkansen' | 'ground';
  };
  geometry: {
    type: 'LineString';
    coordinates: [number, number][];
  };
}

export interface RouteFeatureCollection {
  type: 'FeatureCollection';
  features: RouteFeature[];
}

export function buildRouteGeoJSON(days: TripDay[]): RouteFeatureCollection {
  const located = days.filter((d) => d.lat != null && d.lng != null);
  const features: RouteFeature[] = [];

  for (let i = 1; i < located.length; i++) {
    const prev = located[i - 1];
    const curr = located[i];
    const from: [number, number] = [prev.lng!, prev.lat!];
    const to: [number, number] = [curr.lng!, curr.lat!];

    // Skip zero-length legs (same hotel/city multiple days unless stops differ)
    if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.002) continue;

    const mode: TransportMode = curr.transport_mode || 'train';
    const isFlight = mode === 'flight';
    const coords = isFlight ? buildCurvedArc(from, to, 56) : buildCurvedArc(from, to, 12);

    features.push({
      type: 'Feature',
      properties: {
        mode,
        fromDay: prev.day_number,
        toDay: curr.day_number,
        kind: isFlight ? 'flight' : mode === 'shinkansen' ? 'shinkansen' : 'ground',
      },
      geometry: {
        type: 'LineString',
        coordinates: coords,
      },
    });
  }

  return {
    type: 'FeatureCollection',
    features,
  };
}

export function haversineKm(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

export function totalTripKm(days: TripDay[]): number {
  const located = days.filter((d) => d.lat != null && d.lng != null);
  let km = 0;
  for (let i = 1; i < located.length; i++) {
    km += haversineKm([located[i - 1].lng!, located[i - 1].lat!], [located[i].lng!, located[i].lat!]);
  }
  return Math.round(km);
}

export const TRANSPORT_META: Record<
  TransportMode,
  { label: string; color: string; emoji: string }
> = {
  flight: { label: 'Vuelo', color: '#6366f1', emoji: '✈️' },
  shinkansen: { label: 'Shinkansen', color: '#dc2626', emoji: '🚄' },
  train: { label: 'Tren / Metro', color: '#2563eb', emoji: '🚃' },
  bus: { label: 'Bus', color: '#d97706', emoji: '🚌' },
  ferry: { label: 'Ferry / Barco', color: '#0891b2', emoji: '⛴️' },
  car: { label: 'Auto', color: '#475569', emoji: '🚗' },
  walk: { label: 'A pie', color: '#059669', emoji: '🚶' },
};

export const STOP_CATEGORY_META: Record<string, { label: string; emoji: string }> = {
  sight: { label: 'Imperdible', emoji: '⛩️' },
  food: { label: 'Gastronomía', emoji: '🍜' },
  hotel: { label: 'Alojamiento', emoji: '🏨' },
  tcg: { label: 'TCG / Tienda', emoji: '🃏' },
  transport: { label: 'Estación / Vuelo', emoji: '🚉' },
  nature: { label: 'Naturaleza', emoji: '🏔️' },
  shopping: { label: 'Compras', emoji: '🛍️' },
};
