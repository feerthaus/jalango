import type { GeoFix } from '@/types';
import { bearingDeg, routeSegment, type RouteIndex } from './routeProgress';

/**
 * Is this GPS fix off the route? Two signals, so a missed small junction in town
 * is caught in ~2 seconds instead of ~10 (owner, Dis 2026: "terlepas simpang kecil
 * tapi masih tunjuk laluan asal"):
 *  - distance: further from the line than the tolerance (tighter when GPS is good);
 *  - heading: driving clearly another way than the road just ahead on the route
 *    (went straight where the route turns), once a little off the line.
 */
export const OFF_ROUTE_FAR_M = 60;
/** with good GPS (accuracy ≤ 15 m) side streets 40 m away are told apart */
export const OFF_ROUTE_NEAR_M = 35;
const GOOD_ACCURACY_M = 15;
/** heading only counts when moving (GPS heading is noise when slow) and a little off the line */
const HEADING_MIN_SPEED = 4; // m/s, ~15 km/h
const HEADING_MIN_OFFSET_M = 20;
const HEADING_MAX_DIFF = 60; // degrees
const LOOKAHEAD_M = 30;

export function offRouteTolerance(accuracy: number): number {
  return accuracy <= GOOD_ACCURACY_M ? OFF_ROUTE_NEAR_M : Math.max(OFF_ROUTE_FAR_M, accuracy * 1.5);
}

/** Smallest angle between two bearings (0–180). */
export function angleDiff(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
}

/** Direction of the route over the next few metres from `along`. Null at the very end. */
export function bearingAhead(index: RouteIndex, along: number, ahead = LOOKAHEAD_M): number | null {
  const seg = routeSegment(index, along, along + ahead);
  if (seg.length < 2) return null;
  const a = seg[0];
  const b = seg[seg.length - 1];
  if (a[0] === b[0] && a[1] === b[1]) return null;
  return bearingDeg(a, b);
}

export function isOffRoute(index: RouteIndex, p: { along: number; offset: number }, fix: Pick<GeoFix, 'accuracy' | 'speed' | 'heading'>): boolean {
  if (p.offset > offRouteTolerance(fix.accuracy)) return true;
  if (fix.heading === null || (fix.speed ?? 0) < HEADING_MIN_SPEED || p.offset < HEADING_MIN_OFFSET_M) return false;
  const road = bearingAhead(index, p.along);
  return road !== null && angleDiff(road, fix.heading) > HEADING_MAX_DIFF;
}
