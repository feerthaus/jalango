import { describe, expect, it } from 'vitest';
import type { Route } from '@/types';
import { angleDiff, bearingAhead, isOffRoute, offRouteTolerance } from './offRoute';
import { buildRouteIndex, projectOnRoute } from './routeProgress';

// East along lat 3.0 for ~1.1 km, then a left turn north at lng 101.51
const route = {
  geometry: { type: 'LineString', coordinates: [[101.5, 3.0], [101.51, 3.0], [101.51, 3.01]] },
  steps: [],
} as unknown as Route;
const index = buildRouteIndex(route);
const at = (lat: number, lng: number) => projectOnRoute(index, { lat, lng });

describe('off-route detection', () => {
  it('uses a tighter distance when GPS is good', () => {
    expect(offRouteTolerance(8)).toBe(35);
    expect(offRouteTolerance(30)).toBe(60);
    expect(offRouteTolerance(60)).toBe(90);
  });

  it('measures angles the short way round', () => {
    expect(angleDiff(350, 10)).toBe(20);
    expect(angleDiff(90, 270)).toBe(180);
  });

  it('knows which way the route goes just ahead', () => {
    expect(bearingAhead(index, 200)).toBeCloseTo(90, 0); // east
    expect(bearingAhead(index, index.total - 200)).toBeCloseTo(0, 0); // north after the turn
  });

  it('catches a missed turn by heading before the distance limit', () => {
    // went straight (east) past the left turn: ~25 m past the junction, still under 35 m off the line
    const p = at(3.0, 101.51025);
    expect(p.offset).toBeLessThan(35);
    expect(isOffRoute(index, p, { accuracy: 8, speed: 11, heading: 90 })).toBe(true);
  });

  it('stays on route when driving the route, slow, or when heading is unknown', () => {
    const onRoad = at(3.0001, 101.505); // ~11 m beside the road, heading east
    expect(isOffRoute(index, onRoad, { accuracy: 8, speed: 11, heading: 92 })).toBe(false);
    const past = at(3.0, 101.51025);
    expect(isOffRoute(index, past, { accuracy: 8, speed: 2, heading: 90 })).toBe(false); // crawling: heading is noise
    expect(isOffRoute(index, past, { accuracy: 8, speed: 11, heading: null })).toBe(false);
  });

  it('still uses distance alone when far off', () => {
    expect(isOffRoute(index, at(3.0006, 101.505), { accuracy: 8, speed: null, heading: null })).toBe(true); // ~66 m
    expect(isOffRoute(index, at(3.0004, 101.505), { accuracy: 40, speed: null, heading: null })).toBe(false); // ~44 m, weak GPS
  });
});
