import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { MapStyleId, Stop, TripDay } from '../types';
import { buildRouteGeoJSON, STOP_CATEGORY_META, TRANSPORT_META } from '../lib/geo';

interface MapCanvasProps {
  days: TripDay[];
  selectedDayId: string | null;
  focusStop: Stop | null;
  accentColor: string;
  resolvedTheme: 'light' | 'dark';
  mapStyle: MapStyleId;
  pickingLocation: boolean;
  fitTrigger: number;
  onSelectDay: (dayId: string) => void;
  onPickLocation: (coords: { lat: number; lng: number }) => void;
  onCancelPick: () => void;
}

function resolveStyleUrl(mapStyle: MapStyleId, resolvedTheme: 'light' | 'dark'): string {
  const chosen = mapStyle === 'auto' ? (resolvedTheme === 'dark' ? 'dark' : 'liberty') : mapStyle;
  return `https://tiles.openfreemap.org/styles/${chosen}`;
}

export function MapCanvas({
  days,
  selectedDayId,
  focusStop,
  accentColor,
  resolvedTheme,
  mapStyle,
  pickingLocation,
  fitTrigger,
  onSelectDay,
  onPickLocation,
  onCancelPick,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const stopMarkersRef = useRef<maplibregl.Marker[]>([]);
  const currentStyleUrlRef = useRef<string>('');
  const pickingRef = useRef(pickingLocation);
  const onPickRef = useRef(onPickLocation);
  const onSelectDayRef = useRef(onSelectDay);

  pickingRef.current = pickingLocation;
  onPickRef.current = onPickLocation;
  onSelectDayRef.current = onSelectDay;

  const styleUrl = resolveStyleUrl(mapStyle, resolvedTheme);

  const syncRouteLayers = (map: maplibregl.Map, list: TripDay[], accent: string) => {
    const geojson = buildRouteGeoJSON(list);
    const existing = map.getSource('trip-route') as maplibregl.GeoJSONSource | undefined;
    if (existing) {
      existing.setData(geojson);
      return;
    }

    map.addSource('trip-route', {
      type: 'geojson',
      data: geojson,
    });

    // Soft glow under route
    map.addLayer({
      id: 'trip-route-glow',
      type: 'line',
      source: 'trip-route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-width': ['match', ['get', 'kind'], 'flight', 6, 8],
        'line-opacity': 0.22,
        'line-color': [
          'match',
          ['get', 'mode'],
          'flight',
          '#6366f1',
          'shinkansen',
          accent || '#dc2626',
          'train',
          '#2563eb',
          'bus',
          '#d97706',
          'ferry',
          '#0891b2',
          accent || '#dc2626',
        ],
      },
    });

    // Curved dashed flight arcs
    map.addLayer({
      id: 'trip-route-flights',
      type: 'line',
      source: 'trip-route',
      filter: ['==', ['get', 'kind'], 'flight'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-width': 2.8,
        'line-color': '#6366f1',
        'line-dasharray': [2.2, 2.2],
        'line-opacity': 0.92,
      },
    });

    // Ground & Shinkansen transit lines
    map.addLayer({
      id: 'trip-route-ground',
      type: 'line',
      source: 'trip-route',
      filter: ['!=', ['get', 'kind'], 'flight'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-width': ['match', ['get', 'mode'], 'shinkansen', 4, 3.2],
        'line-color': [
          'match',
          ['get', 'mode'],
          'shinkansen',
          accent || '#dc2626',
          'train',
          '#2563eb',
          'bus',
          '#d97706',
          'ferry',
          '#0891b2',
          'walk',
          '#059669',
          accent || '#dc2626',
        ],
        'line-opacity': 0.92,
      },
    });
  };

  // Initialize MapLibre once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    currentStyleUrlRef.current = styleUrl;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: styleUrl,
      center: [137.5, 35.8], // Japan center default
      zoom: 5.2,
      pitch: 32,
      bearing: 0,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

    map.on('load', () => {
      syncRouteLayers(map, days, accentColor);
    });

    map.on('click', (e) => {
      if (pickingRef.current) {
        onPickRef.current({
          lat: Number(e.lngLat.lat.toFixed(6)),
          lng: Number(e.lngLat.lng.toFixed(6)),
        });
      }
    });

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      stopMarkersRef.current.forEach((m) => m.remove());
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch map style cleanly when theme or user style preference changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || currentStyleUrlRef.current === styleUrl) return;
    currentStyleUrlRef.current = styleUrl;
    map.setStyle(styleUrl);
    map.once('style.load', () => {
      syncRouteLayers(map, days, accentColor);
    });
  }, [styleUrl, days, accentColor]);

  // Keep route source & day/stop markers synchronized
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const update = () => {
      if (map.isStyleLoaded()) {
        syncRouteLayers(map, days, accentColor);
      }
    };
    update();
    map.once('styledata', update);

    // Rebuild day markers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    for (const day of days) {
      if (day.lat == null || day.lng == null) continue;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `td-day-marker${day.id === selectedDayId ? ' active' : ''}`;
      el.textContent = String(day.day_number);
      const color = TRANSPORT_META[day.transport_mode]?.color || accentColor;
      el.style.setProperty('--marker-color', day.id === selectedDayId ? accentColor : color);
      el.title = `Día ${day.day_number}: ${day.title}`;
      el.setAttribute('aria-label', `Día ${day.day_number}: ${day.title}`);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!pickingRef.current) onSelectDayRef.current(day.id);
      });

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([day.lng, day.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }

    // Rebuild stop pins for active day
    stopMarkersRef.current.forEach((m) => m.remove());
    stopMarkersRef.current = [];

    const activeDay = days.find((d) => d.id === selectedDayId);
    if (activeDay) {
      for (const stop of activeDay.stops) {
        const el = document.createElement('div');
        el.className = 'td-stop-marker';
        el.textContent = STOP_CATEGORY_META[stop.category]?.emoji || '📍';
        el.title = stop.name;

        const popup = new maplibregl.Popup({ offset: 18, closeButton: false }).setHTML(
          `<strong>${stop.name.replace(/</g, '&lt;')}</strong>${
            stop.notes ? `<div style="font-size:12px;margin-top:2px">${stop.notes.replace(/</g, '&lt;')}</div>` : ''
          }`
        );

        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([stop.lng, stop.lat])
          .setPopup(popup)
          .addTo(map);
        stopMarkersRef.current.push(marker);
      }
    }
  }, [days, selectedDayId, accentColor]);

  // Smooth flyTo when selected day changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedDayId) return;
    const day = days.find((d) => d.id === selectedDayId);
    if (!day || day.lat == null || day.lng == null) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isDesktop = window.innerWidth >= 900;

    map.flyTo({
      center: [day.lng, day.lat],
      zoom: day.zoom || (day.transport_mode === 'flight' ? 5.6 : 12.2),
      pitch: day.pitch ?? 45,
      bearing: day.bearing ?? 0,
      padding: isDesktop ? { left: 420, top: 60, right: 40, bottom: 40 } : { top: 60, bottom: 260 },
      duration: prefersReduced ? 0 : 1700,
      essential: true,
    });
  }, [selectedDayId, days]);

  // Smooth flyTo when user clicks a specific stop
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusStop) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isDesktop = window.innerWidth >= 900;
    map.flyTo({
      center: [focusStop.lng, focusStop.lat],
      zoom: 15.2,
      pitch: 52,
      padding: isDesktop ? { left: 420, top: 60, right: 40, bottom: 40 } : { top: 60, bottom: 260 },
      duration: prefersReduced ? 0 : 1300,
      essential: true,
    });
  }, [focusStop]);

  // Fit full route (focusing Japan legs if trans-oceanic, or full bounds)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || fitTrigger === 0) return;
    const located = days.filter((d) => d.lat != null && d.lng != null);
    if (located.length === 0) return;

    // If trip has >4 non-flight days (like Japan internal route), fit those nicely unless only 1-3 days
    const nonFlight = located.filter((d) => d.transport_mode !== 'flight');
    const targetDays = nonFlight.length >= 2 ? nonFlight : located;

    const bounds = new maplibregl.LngLatBounds();
    for (const d of targetDays) {
      bounds.extend([d.lng!, d.lat!]);
    }
    const isDesktop = window.innerWidth >= 900;
    map.fitBounds(bounds, {
      padding: isDesktop
        ? { left: 450, top: 80, right: 70, bottom: 70 }
        : { top: 80, bottom: 280, left: 40, right: 40 },
      pitch: 24,
      bearing: 0,
      duration: 1400,
      maxZoom: 12,
    });
  }, [fitTrigger, days]);

  return (
    <>
      <div
        ref={containerRef}
        className={`map-container${pickingLocation ? ' picking-mode' : ''}`}
        aria-label="Mapa interactivo del viaje"
      />
      {pickingLocation && (
        <div className="map-picking-banner" role="status">
          <span>Tocá en el mapa para fijar la ubicación</span>
          <button type="button" className="btn btn-sm" onClick={onCancelPick}>
            Cancelar
          </button>
        </div>
      )}
    </>
  );
}
