import { describe, expect, it } from 'vitest';
import { buildCurvedArc, buildRouteGeoJSON, haversineKm, totalTripKm } from '../geo';
import type { TripDay } from '../../types';

function makeDay(partial: Partial<TripDay>): TripDay {
  return {
    id: 'd1',
    trip_id: 't1',
    day_number: 1,
    date: '2027-01-30',
    title: 'Test',
    summary: '',
    chronicle: '',
    base_city: '',
    hotel: '',
    transport_mode: 'train',
    lat: 35.68,
    lng: 139.76,
    zoom: 12,
    pitch: 45,
    bearing: 0,
    stops: [],
    photos: [],
    ...partial,
  };
}

describe('geo utilities', () => {
  it('builds smooth curved arc unwrapping antimeridian between Toronto and Tokyo', () => {
    const arc = buildCurvedArc([-79.6248, 43.6777], [139.7798, 35.5494], 20);
    expect(arc.length).toBe(21);
    // Unwrapped shortest path goes westward from -79.6 toward -220.2 (which equals +139.8)
    expect(arc[0][0]).toBeCloseTo(-79.6248, 3);
    expect(arc[20][0]).toBeCloseTo(139.7798 - 360, 2);
  });

  it('builds route GeoJSON separating flights and ground legs', () => {
    const days = [
      makeDay({ id: '1', day_number: 1, lat: -34.8222, lng: -58.5358, transport_mode: 'flight' }),
      makeDay({ id: '2', day_number: 2, lat: 43.6777, lng: -79.6248, transport_mode: 'flight' }),
      makeDay({ id: '3', day_number: 3, lat: 35.6895, lng: 139.6917, transport_mode: 'flight' }),
      makeDay({ id: '4', day_number: 4, lat: 35.0116, lng: 135.7681, transport_mode: 'shinkansen' }),
    ];
    const fc = buildRouteGeoJSON(days);
    expect(fc.features.length).toBe(3);
    expect(fc.features[0].properties?.kind).toBe('flight');
    expect(fc.features[2].properties?.kind).toBe('shinkansen');
  });

  it('computes Tokyo -> Kyoto distance accurately', () => {
    const km = haversineKm([139.6917, 35.6895], [135.7681, 35.0116]);
    expect(km).toBeGreaterThan(350);
    expect(km).toBeLessThan(390);
    expect(
      totalTripKm([
        makeDay({ lat: 35.6895, lng: 139.6917 }),
        makeDay({ lat: 35.0116, lng: 135.7681 }),
      ])
    ).toBeGreaterThan(350);
  });
});
