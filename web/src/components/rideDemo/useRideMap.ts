import mapboxgl from 'mapbox-gl';
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import { CAR_SVG } from '@/components/map/UserLocationMarker';
import { useTheme } from '@/contexts/ThemeContext';
import { env, features } from '@/lib/config';
import { styleFor } from '@/lib/mapStyles';
import type { Coordinates } from '@/types';

if (env.mapboxToken) mapboxgl.accessToken = env.mapboxToken;

const SOURCE = 'ride-demo-route';
const PIN = (color: string, label = '') =>
  `<svg width="30" height="38" viewBox="0 0 36 46"><path d="M18 45s15-15.2 15-27A15 15 0 0 0 3 18c0 11.8 15 27 15 27Z" fill="${color}" stroke="white" stroke-width="2.5"/>${
    label ? `<text x="18" y="23" text-anchor="middle" font-size="14" font-weight="800" fill="white" font-family="sans-serif">${label}</text>` : '<circle cx="18" cy="18" r="5.5" fill="white"/>'
  }</svg>`;

/** The map for the ride demo pages: a route line, the pickup, destination/stops and the car. */
export function useRideMap(container: RefObject<HTMLDivElement | null>, center: Coordinates) {
  const { theme } = useTheme();
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const car = useRef<mapboxgl.Marker | null>(null);
  const pickup = useRef<mapboxgl.Marker | null>(null);
  const pins = useRef<mapboxgl.Marker[]>([]);
  const pending = useRef<{ coords: [number, number][]; kind: string } | null>(null);

  useEffect(() => {
    if (!container.current) return;
    const map = new mapboxgl.Map({ container: container.current, style: styleFor(theme, features.mapboxTiles), center: [center.lng, center.lat], zoom: 13, attributionControl: false });
    map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right');
    map.on('load', () => {
      map.addSource(SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: `${SOURCE}-casing`, type: 'line', source: SOURCE, paint: { 'line-color': '#0b1220', 'line-width': 8, 'line-opacity': 0.35 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
      map.addLayer({
        id: SOURCE,
        type: 'line',
        source: SOURCE,
        paint: { 'line-color': ['match', ['get', 'kind'], 'approach', '#94a3b8', '#10b981'], 'line-width': 5 },
        layout: { 'line-cap': 'round', 'line-join': 'round' },
      });
      if (pending.current) drawLineNow(map, pending.current.coords, pending.current.kind);
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // created once per page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const drawLine = useCallback((coords: [number, number][], kind: 'approach' | 'trip') => {
    pending.current = { coords, kind };
    const map = mapRef.current;
    if (map?.isStyleLoaded()) drawLineNow(map, coords, kind);
  }, []);

  const fit = useCallback((points: [number, number][]) => {
    const map = mapRef.current;
    if (!map || points.length === 0) return;
    if (points.length === 1) return void map.easeTo({ center: points[0], zoom: 14 });
    const b = points.reduce((acc, c) => acc.extend(c), new mapboxgl.LngLatBounds(points[0], points[0]));
    map.fitBounds(b, { padding: { top: 110, bottom: 340, left: 40, right: 40 }, duration: 600, maxZoom: 16 });
  }, []);

  const showCar = useCallback((at: Coordinates | null, bearing = 0) => {
    const map = mapRef.current;
    if (!map) return;
    if (!at) return void car.current?.remove();
    if (!car.current) {
      const el = document.createElement('div');
      el.innerHTML = CAR_SVG;
      car.current = new mapboxgl.Marker({ element: el, rotationAlignment: 'map' });
    }
    car.current.setLngLat([at.lng, at.lat]).setRotation(bearing);
    if (!car.current.getElement().isConnected) car.current.addTo(map);
  }, []);

  const setPickup = useCallback((at: Coordinates) => {
    const map = mapRef.current;
    if (!map) return;
    if (!pickup.current) {
      const el = document.createElement('div');
      el.className = 'size-5 rounded-full border-4 border-white bg-jade-500 shadow-lg';
      pickup.current = new mapboxgl.Marker({ element: el });
    }
    pickup.current.setLngLat([at.lng, at.lat]).addTo(map);
  }, []);

  /** Destination (one red pin) or tour stops (numbered violet pins). */
  const setPins = useCallback((points: Coordinates[], numbered: boolean) => {
    const map = mapRef.current;
    pins.current.forEach((m) => m.remove());
    pins.current = [];
    if (!map) return;
    points.forEach((p, i) => {
      const el = document.createElement('div');
      el.innerHTML = numbered ? PIN('#7c3aed', String(i + 1)) : PIN('#ef4444');
      pins.current.push(new mapboxgl.Marker({ element: el, anchor: 'bottom' }).setLngLat([p.lng, p.lat]).addTo(map));
    });
  }, []);

  const centerOn = useCallback((at: Coordinates) => mapRef.current?.easeTo({ center: [at.lng, at.lat] }), []);

  return useMemo(() => ({ drawLine, fit, showCar, setPickup, setPins, centerOn }), [drawLine, fit, showCar, setPickup, setPins, centerOn]);
}

function drawLineNow(map: mapboxgl.Map, coords: [number, number][], kind: string) {
  const src = map.getSource(SOURCE) as mapboxgl.GeoJSONSource | undefined;
  src?.setData({ type: 'FeatureCollection', features: coords.length > 1 ? [{ type: 'Feature', properties: { kind }, geometry: { type: 'LineString', coordinates: coords } }] : [] });
}
