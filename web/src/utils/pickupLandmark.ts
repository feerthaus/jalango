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

/** Within this distance the passenger is most likely AT the place (inside the restaurant, at the shop). */
export const AT_PLACE_M = 50;

export type LandmarkKind = 'shop' | 'petrol' | 'food';
/** Beyond AT_PLACE_M a shop or petrol station is easier to spot from the road than a restaurant. */
const KIND_PENALTY_M: Record<LandmarkKind, number> = { shop: 0, petrol: 20, food: 60 };

/**
 * Pickup landmark choices around the passenger, best first: any place within
 * AT_PLACE_M (they are probably there), then the closest ones, preferring
 * shops and petrol stations over restaurants. Same names are kept once.
 */
export function landmarkCandidates(
  groups: { kind: LandmarkKind; places: Pick<Place, 'name' | 'coordinates'>[] }[],
  from: Coordinates,
  limit = 4,
  maxM = LANDMARK_MAX_M,
): (Landmark & { kind: LandmarkKind; at: Coordinates })[] {
  const byName = new Map<string, Landmark & { kind: LandmarkKind; at: Coordinates; score: number }>();
  for (const g of groups)
    for (const p of g.places) {
      const name = p.name?.trim();
      if (!name) continue;
      const meters = Math.round(haversineMeters(from, p.coordinates));
      if (meters > maxM) continue;
      const score = meters <= AT_PLACE_M ? meters - 1000 : meters + KIND_PENALTY_M[g.kind];
      const key = name.toLowerCase();
      const old = byName.get(key);
      if (!old || score < old.score) byName.set(key, { name, meters, kind: g.kind, at: p.coordinates, score });
    }
  return [...byName.values()]
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map(({ score: _score, ...l }) => l);
}

/** Rounded for display: "80 m", "250 m". */
export const landmarkDistance = (m: number) => `${Math.max(10, Math.round(m / 10) * 10)} m`;
