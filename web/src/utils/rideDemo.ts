import type { Coordinates } from '@/types';
import { haversineMeters } from './geo';

/**
 * Ride-hailing DEMO (investor prototype): pure helpers. Nothing here is a real
 * fare or a real driver; the page labels everything "DEMO".
 */

export type RideClass = 'car' | 'xl';

/** Demo fare model (illustrative, not a tariff): base + per km + per minute, XL ×1.4, minimum RM6. */
export const FARE = { base: 3, perKm: 0.8, perMin: 0.2, min: 6, xl: 1.4 } as const;

const toHalf = (rm: number) => Math.round(rm * 2) / 2;

/** A fare range ("RM 18.50 – 21.00"): the estimate ±7% for traffic, rounded to 50 sen. */
export function fareQuote(distanceMeters: number, durationSeconds: number, ride: RideClass = 'car'): { min: number; max: number } {
  const raw = FARE.base + (distanceMeters / 1000) * FARE.perKm + (durationSeconds / 60) * FARE.perMin;
  const mid = Math.max(FARE.min, raw) * (ride === 'xl' ? FARE.xl : 1);
  return { min: toHalf(mid * 0.93), max: toHalf(mid * 1.07) };
}

export interface Track {
  coords: [number, number][];
  cum: number[];
  total: number;
}

/** Cumulative distance along a [lng, lat] line. */
export function buildTrack(coords: [number, number][]): Track {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) {
    cum.push(cum[i - 1] + haversineMeters({ lng: coords[i - 1][0], lat: coords[i - 1][1] }, { lng: coords[i][0], lat: coords[i][1] }));
  }
  return { coords, cum, total: cum[cum.length - 1] ?? 0 };
}

const bearingOf = (a: [number, number], b: [number, number]) => {
  const toRad = Math.PI / 180;
  const y = Math.sin((b[0] - a[0]) * toRad) * Math.cos(b[1] * toRad);
  const x = Math.cos(a[1] * toRad) * Math.sin(b[1] * toRad) - Math.sin(a[1] * toRad) * Math.cos(b[1] * toRad) * Math.cos((b[0] - a[0]) * toRad);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
};

/** Where the car is after `fraction` (0–1) of the track, and which way it faces. */
export function pointAt(track: Track, fraction: number): { at: Coordinates; bearing: number } {
  const { coords, cum, total } = track;
  if (coords.length === 0) return { at: { lng: 0, lat: 0 }, bearing: 0 };
  if (coords.length === 1 || total === 0) return { at: { lng: coords[0][0], lat: coords[0][1] }, bearing: 0 };
  const d = Math.min(1, Math.max(0, fraction)) * total;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < d) i++;
  const seg = cum[i] - cum[i - 1] || 1;
  const k = (d - cum[i - 1]) / seg;
  const a = coords[i - 1];
  const b = coords[i];
  return { at: { lng: a[0] + (b[0] - a[0]) * k, lat: a[1] + (b[1] - a[1]) * k }, bearing: bearingOf(a, b) };
}

/** A starting point ~`meters` from the pickup, so the demo driver has somewhere to come from. */
export function nearbyStart(pickup: Coordinates, meters = 1200, angleDeg = 135): Coordinates {
  const r = meters / 111_320;
  const a = (angleDeg * Math.PI) / 180;
  return { lat: pickup.lat + r * Math.cos(a), lng: pickup.lng + (r * Math.sin(a)) / Math.cos((pickup.lat * Math.PI) / 180) };
}

/** Demo playback length: real trips are shown fast (10–30 s), longer trips a little longer. */
export function playbackMs(durationSeconds: number): number {
  return Math.round(Math.min(30_000, Math.max(10_000, durationSeconds * 15)));
}

/** Demo hourly rates for a tour (driver and car for the day). Illustrative, not a tariff. */
export const TOUR_RATE = { car: 40, xl: 55 } as const;

export function tourQuote(hours: number, ride: RideClass = 'car'): { min: number; max: number } {
  const total = Math.max(1, Math.round(hours)) * TOUR_RATE[ride];
  return { min: total, max: total };
}

// ─── Tourist Mobility (Investor Demo 2.0) ─────────────────────────────────

export type ServiceType = 'airport' | 'p2p' | 'hourly' | 'multi';

/** A vehicle category from the database (vehicle_categories). */
export interface VehicleCategory {
  code: string;
  name_ms: string;
  name_en: string;
  seats: number;
  luggage: number;
  features: string[];
  base: number;
  per_km: number;
  per_min: number;
  per_hour: number;
  min_fare: number;
  sort: number;
}

/**
 * The same demo fare the server computes (ride_demo_request_v2), for showing
 * before booking: hourly = hours × rate; otherwise base + km + minutes; never
 * below the minimum; ±7% in 50 sen steps.
 */
export function categoryQuote(
  c: Pick<VehicleCategory, 'base' | 'per_km' | 'per_min' | 'per_hour' | 'min_fare'>,
  service: ServiceType,
  trip: { distanceMeters?: number; durationSeconds?: number; hours?: number },
): { min: number; max: number } {
  const n = (x: number | string) => Number(x);
  const fare =
    service === 'hourly'
      ? Math.max(n(c.min_fare), Math.max(1, trip.hours ?? 1) * n(c.per_hour))
      : Math.max(n(c.min_fare), n(c.base) + ((trip.distanceMeters ?? 0) / 1000) * n(c.per_km) + ((trip.durationSeconds ?? 0) / 60) * n(c.per_min));
  return { min: Math.round(fare * 0.93 * 2) / 2, max: Math.round(fare * 1.07 * 2) / 2 };
}

/**
 * Main airports for airport transfers: a point on the landside road at each
 * terminal (must be routable by car; airside points such as the KLIA satellite
 * building give "no route").
 */
export const AIRPORTS: { code: string; name: string; lat: number; lng: number }[] = [
  { code: 'KUL1', name: 'KLIA Terminal 1', lat: 2.7527, lng: 101.7055 },
  { code: 'KUL2', name: 'KLIA Terminal 2', lat: 2.7429, lng: 101.6857 },
  { code: 'SZB', name: 'Subang (Sultan Abdul Aziz Shah)', lat: 3.1306, lng: 101.5494 },
  { code: 'PEN', name: 'Penang International', lat: 5.2971, lng: 100.2769 },
  { code: 'LGK', name: 'Langkawi International', lat: 6.3297, lng: 99.7287 },
  { code: 'BKI', name: 'Kota Kinabalu International', lat: 5.9372, lng: 116.0515 },
  { code: 'KCH', name: 'Kuching International', lat: 1.4847, lng: 110.3469 },
  { code: 'JHB', name: 'Senai (Johor Bahru)', lat: 1.6413, lng: 103.6697 },
  { code: 'MKZ', name: 'Melaka International', lat: 2.2656, lng: 102.2523 },
  { code: 'KBR', name: 'Sultan Ismail Petra (Kota Bharu)', lat: 6.1669, lng: 102.2931 },
];

/** "MH 123" → "MH123"; null when it doesn't look like a flight number. */
export function cleanFlightNo(s: string): string | null {
  const v = s.replace(/\s+/g, '').toUpperCase();
  return /^[A-Z0-9]{2,8}$/.test(v) ? v : null;
}
