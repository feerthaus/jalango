import { describe, expect, it } from 'vitest';
import type { Route } from '@/types';
import { confirmedAccidents, pickAvoidPoints, pickClearRoute, tripBounds } from './floodAvoid';

const from = { lat: 3.0, lng: 101.5 };
const to = { lat: 3.0, lng: 101.7 };
const flood = (lat: number, lng: number, passable: boolean | null = false, status = 'active') =>
  ({ report_type: 'flood' as const, flood_passable: passable, status: status as 'active', latitude: lat, longitude: lng });

describe('pickAvoidPoints', () => {
  it('keeps only active floods reported impassable', () => {
    const pts = pickAvoidPoints([flood(3.0, 101.6), flood(3.0, 101.61, true), flood(3.0, 101.62, null), flood(3.0, 101.63, false, 'resolved')], from, to);
    expect(pts).toEqual([{ kind: 'flood', lat: 3.0, lng: 101.6 }]);
  });

  it('never excludes the start or the destination itself', () => {
    expect(pickAvoidPoints([flood(3.0, 101.5005), flood(3.0, 101.6995)], from, to)).toEqual([]);
  });

  it('keeps the floods nearest the trip, at most the limit', () => {
    const far = flood(3.2, 101.6);
    const near = Array.from({ length: 12 }, (_, i) => flood(3.0 + i * 0.001, 101.55 + i * 0.005));
    const pts = pickAvoidPoints([far, ...near], from, to);
    expect(pts).toHaveLength(10);
    expect(pts).not.toContainEqual({ kind: 'flood', lat: 3.2, lng: 101.6 });
  });

  it('looks in the trip box plus a margin', () => {
    const b = tripBounds(from, to, 15);
    expect(b.minLat).toBeLessThan(2.9);
    expect(b.maxLng).toBeGreaterThan(101.8);
  });
});

const report = (report_type: 'road_closure' | 'accident', lat: number, lng: number, confirm_count = 0, resolve_count = 0, status = 'active') =>
  ({ report_type, flood_passable: null, status: status as 'active', latitude: lat, longitude: lng, confirm_count, resolve_count });

describe('road closures', () => {
  it('routes around closures nobody has said are open again', () => {
    const pts = pickAvoidPoints([report('road_closure', 3.0, 101.6), report('road_closure', 3.0, 101.62, 2, 1)], from, to);
    expect(pts).toEqual([
      { kind: 'closure', lat: 3.0, lng: 101.6 },
      { kind: 'closure', lat: 3.0, lng: 101.62 },
    ]);
  });
  it('stops avoiding a closure once more people say it is open than closed', () => {
    expect(pickAvoidPoints([report('road_closure', 3.0, 101.6, 0, 1), report('road_closure', 3.0, 101.61, 1, 2)], from, to)).toEqual([]);
  });
  it('never excludes accidents outright', () => {
    expect(pickAvoidPoints([report('accident', 3.0, 101.6, 5)], from, to)).toEqual([]);
  });
});

const line = (coords: [number, number][], durationSeconds: number) => ({ geometry: { type: 'LineString', coordinates: coords }, durationSeconds, steps: [] }) as unknown as Route;

describe('confirmed accidents', () => {
  // fast: straight along lat 3.0; slow: a detour through lat 3.02
  const fast = line([[101.5, 3.0], [101.6, 3.0], [101.7, 3.0]], 1200);
  const slow = line([[101.5, 3.0], [101.6, 3.02], [101.7, 3.0]], 1500);
  const crash = report('accident', 3.0, 101.6, 1);

  it('counts only accidents someone else confirmed and nobody outvoted', () => {
    expect(confirmedAccidents([report('accident', 3.0, 101.6), crash, report('accident', 3.0, 101.61, 1, 2), report('road_closure', 3.0, 101.62, 3)])).toEqual([{ lat: 3.0, lng: 101.6 }]);
  });
  it('opens on a clear route when the fastest drives into a confirmed accident', () => {
    expect(pickClearRoute([fast, slow], confirmedAccidents([crash]))).toEqual({ index: 1, avoided: 1 });
  });
  it('keeps the fastest when the clear one is much slower, or there is no accident on it', () => {
    expect(pickClearRoute([fast, line([[101.5, 3.0], [101.6, 3.02], [101.7, 3.0]], 2400)], confirmedAccidents([crash]))).toEqual({ index: 0, avoided: 0 });
    expect(pickClearRoute([slow, fast], [])).toEqual({ index: 1, avoided: 0 });
    expect(pickClearRoute([fast, slow], [{ lat: 3.01, lng: 101.6 }])).toEqual({ index: 0, avoided: 0 }); // ~1 km off the road
  });
});
