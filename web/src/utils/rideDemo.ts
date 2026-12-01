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
