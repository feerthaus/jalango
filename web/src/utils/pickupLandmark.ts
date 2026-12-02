import type { Coordinates, Place } from '@/types';
import { haversineMeters } from './geo';

/**
 * JalanGo Ride (DEMO): describe "my location" so a driver can find the
 * passenger: the nearest well-known premises (7-Eleven, KK Mart, a petrol
 * station…) plus the street, instead of a bare postcode.
 */

/** A landmark only helps when it is close: further than this, it misleads. */
export const LANDMARK_MAX_M = 300;

export interface Landmark {
  name: string;
  meters: number;
}

/** The nearest place within `maxM`, if any. */
export function nearestLandmark(places: Pick<Place, 'name' | 'coordinates'>[], from: Coordinates, maxM = LANDMARK_MAX_M): Landmark | null {
  let best: Landmark | null = null;
  for (const p of places) {
    if (!p.name?.trim()) continue;
    const meters = Math.round(haversineMeters(from, p.coordinates));
    if (meters <= maxM && (!best || meters < best.meters)) best = { name: p.name.trim(), meters };
  }
  return best;
}

const POSTCODE = /^\d{5}$/;

/**
 * The street (or area) from a reverse-geocoded place. A bare postcode such as
 * "42700" says nothing to a driver: use the first part of the address instead,
 * or nothing.
 */
export function streetLabel(p: Pick<Place, 'name' | 'address'> | null | undefined): string | null {
  if (!p) return null;
  const name = p.name?.trim() ?? '';
  if (name && !POSTCODE.test(name)) return name;
  const part = (p.address ?? '')
    .split(',')
    .map((s) => s.trim())
    .find((s) => s && !POSTCODE.test(s) && !/^\d{5}\s/.test(s));
  return part ?? null;
}

/** Rounded for display: "80 m", "250 m". */
export const landmarkDistance = (m: number) => `${Math.max(10, Math.round(m / 10) * 10)} m`;
