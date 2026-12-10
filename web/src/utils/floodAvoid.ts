import type { Coordinates, Route, TrafficReport } from '@/types';
import { haversineMeters } from './geo';
import { buildRouteIndex, projectOnRoute } from './routeProgress';

/**
 * Community reports that change the route itself (not just warn):
 *  - floods reported "tak boleh lalu" and road closures are excluded from the route (Mapbox exclude=point);
 *  - confirmed accidents make us open on an alternative that misses them, if it isn't much slower.
 *    Accidents aren't excluded outright: one side of a highway is usually still open, and the
 *    excluded point could also close the other carriageway.
 */
export const MAX_AVOID = 10;
const NEAR_END_M = 300;

export type AvoidKind = 'flood' | 'closure';
export interface AvoidPoint extends Coordinates {
  kind: AvoidKind;
}

type ReportLike = Pick<TrafficReport, 'report_type' | 'flood_passable' | 'status' | 'latitude' | 'longitude'> & Partial<Pick<TrafficReport, 'confirm_count' | 'resolve_count'>>;

/** More people said it's still there than said it's gone (a fresh report with no votes counts). */
const stillThere = (r: ReportLike) => (r.resolve_count ?? 0) <= (r.confirm_count ?? 0);

/** Whether to route around a report: impassable floods, and road closures nobody has said are open again. */
export function avoidKind(r: ReportLike): AvoidKind | null {
  if (r.status !== 'active') return null;
  if (r.report_type === 'flood' && r.flood_passable === false) return 'flood';
  if (r.report_type === 'road_closure' && stillThere(r)) return 'closure';
  return null;
}

/** Distance (m) from p to the straight line a→b, in a local flat projection (fine at trip scale). */
function offLine(p: Coordinates, a: Coordinates, b: Coordinates): number {
  const k = Math.cos((a.lat * Math.PI) / 180);
  const ax = a.lng * k, ay = a.lat, bx = b.lng * k, by = b.lat, px = p.lng * k, py = p.lat;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1e-12;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy)) * 111_320;
}

/**
 * Points to exclude from the route. Skips ones right at the start or the destination
 * (excluding those would leave no route) and keeps the ones closest to the trip,
 * at most `max` (Mapbox takes a few).
 */
export function pickAvoidPoints(reports: ReportLike[], from: Coordinates, to: Coordinates, max = MAX_AVOID): AvoidPoint[] {
  return reports
    .map((r) => ({ kind: avoidKind(r), lat: r.latitude, lng: r.longitude }))
    .filter((p): p is AvoidPoint => p.kind !== null)
    .filter((p) => haversineMeters(p, from) > NEAR_END_M && haversineMeters(p, to) > NEAR_END_M)
    .sort((a, b) => offLine(a, from, to) - offLine(b, from, to))
    .slice(0, max);
}

/** The area to look for reports in: the trip's box plus a margin (detours can leave the straight line). */
export function tripBounds(from: Coordinates, to: Coordinates, marginKm = 15) {
  const dLat = marginKm / 111;
  const dLng = marginKm / (111 * Math.cos((((from.lat + to.lat) / 2) * Math.PI) / 180));
  return {
    minLat: Math.min(from.lat, to.lat) - dLat,
    maxLat: Math.max(from.lat, to.lat) + dLat,
    minLng: Math.min(from.lng, to.lng) - dLng,
    maxLng: Math.max(from.lng, to.lng) + dLng,
  };
}

/** How close (m) to the line a report must be to count as "on" the route: about one carriageway. */
const ON_ROUTE_M = 25;
/** An accident-free alternative is preferred when it's at most this much slower… */
const MAX_EXTRA_S = 10 * 60;
/** …and at most this fraction slower. */
const MAX_EXTRA_FRACTION = 0.25;

/** Accidents at least one other driver confirmed, and nobody has outvoted as cleared. */
export function confirmedAccidents(reports: ReportLike[]): Coordinates[] {
  return reports
    .filter((r) => r.report_type === 'accident' && r.status === 'active' && (r.confirm_count ?? 0) >= 1 && stillThere(r))
    .map((r) => ({ lat: r.latitude, lng: r.longitude }));
}

function accidentsOn(route: Route, accidents: Coordinates[]): number {
  const coords = route.geometry.coordinates;
  if (coords.length < 2 || accidents.length === 0) return 0;
  const start = { lng: coords[0][0], lat: coords[0][1] };
  const end = { lng: coords[coords.length - 1][0], lat: coords[coords.length - 1][1] };
  const index = buildRouteIndex(route);
  return accidents.filter((a) => haversineMeters(a, start) > NEAR_END_M && haversineMeters(a, end) > NEAR_END_M && projectOnRoute(index, a).offset <= ON_ROUTE_M).length;
}

/**
 * Which route to open on: the fastest, unless it goes through a confirmed accident and
 * another route doesn't and is at most 10 minutes / 25% slower (Mapbox traffic may not
 * show the jam yet). `avoided` is how many accidents that choice misses.
 */
export function pickClearRoute(routes: Route[], accidents: Coordinates[]): { index: number; avoided: number } {
  if (routes.length === 0) return { index: 0, avoided: 0 };
  let fastest = 0;
  for (let i = 1; i < routes.length; i++) if (routes[i].durationSeconds < routes[fastest].durationSeconds) fastest = i;
  const hits = accidentsOn(routes[fastest], accidents);
  if (hits === 0) return { index: fastest, avoided: 0 };
  const limit = routes[fastest].durationSeconds + Math.min(MAX_EXTRA_S, routes[fastest].durationSeconds * MAX_EXTRA_FRACTION);
  let best: number | null = null;
  routes.forEach((r, i) => {
    if (i === fastest || r.durationSeconds > limit || accidentsOn(r, accidents) > 0) return;
    if (best === null || r.durationSeconds < routes[best].durationSeconds) best = i;
  });
  return best === null ? { index: fastest, avoided: 0 } : { index: best, avoided: hits };
}
