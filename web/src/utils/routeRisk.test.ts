import { describe, expect, it } from 'vitest';
import type { AccidentRecord, ReportType, Route, TrafficReport } from '@/types';
import type { WeatherWarning } from '@/services/weatherService';
import { clusterAccidents } from './accidentHotspots';
import { buildRouteIndex } from './routeProgress';
import { assessRouteRisk, routeBounds, statesAlongRoute } from './routeRisk';

const NOW = Date.parse('2026-11-30T04:00:00Z');
const LATER = '2026-11-30T12:00:00Z';
const EARLIER = '2026-11-30T01:00:00Z';

const routeOf = (coordinates: [number, number][]): Route => ({
  id: 'r',
  geometry: { type: 'LineString', coordinates },
  distanceMeters: 0,
  durationSeconds: 0,
  summary: '',
  hasTolls: false,
  hasMotorway: false,
  source: 'mapbox',
  steps: [],
});

// Kuala Lumpur (3.14, 101.69) south to Putrajaya (2.93, 101.69): ~23 km
const local = buildRouteIndex(routeOf([[101.69, 3.14], [101.69, 2.93]]));

const report = (id: string, type: ReportType, lat: number, extra: Partial<TrafficReport> = {}): TrafficReport => ({
  id,
  is_mine: false,
  report_type: type,
  description: null,
  latitude: lat,
  longitude: 101.69,
  status: 'active',
  confirm_count: 0,
  resolve_count: 0,
  expires_at: LATER,
  created_at: '',
  updated_at: '',
  ...extra,
});

const warning = (id: string, kind: WeatherWarning['kind'], states: WeatherWarning['states'], valid_to: string | null = LATER): WeatherWarning => ({
  id,
  kind,
  title_bm: id,
  title_en: id,
  text_bm: '',
  text_en: '',
  issued: '',
  valid_from: null,
  valid_to,
  states,
});

const accident = (id: string, lat: number, outcome: AccidentRecord['outcome'] = 'injured') =>
  ({ id, latitude: lat, longitude: 101.69, occurred_on: '2026-11-01', created_at: '', outcome }) as AccidentRecord;

const base = { index: local, warnings: [], reports: [], hotspots: [], cameras: [], now: NOW };

describe('statesAlongRoute', () => {
  it('lists the states the route passes, in driving order', () => {
    expect(statesAlongRoute(local)).toEqual(['kl', 'putrajaya']);
  });

  it('samples long routes so middle states are found (KL → Melaka passes Negeri Sembilan)', () => {
    const long = buildRouteIndex(routeOf([[101.69, 3.14], [101.94, 2.73], [102.25, 2.19]]));
    expect(statesAlongRoute(long)).toEqual(expect.arrayContaining(['kl', 'ns', 'melaka']));
    expect(statesAlongRoute(long)[0]).toBe('kl');
    expect(statesAlongRoute(long).at(-1)).toBe('melaka');
  });
});

describe('assessRouteRisk', () => {
  it('is clear when no data says otherwise', () => {
    const r = assessRouteRisk(base);
    expect(r.level).toBe('clear');
    expect(r.weather).toEqual([]);
    expect(r.reports).toEqual([]);
  });

  it('matches weather warnings to states on the route only, and drops ended ones', () => {
    const r = assessRouteRisk({
      ...base,
      warnings: [warning('kl-storm', 'thunderstorm', ['kl', 'selangor']), warning('johor-rain', 'rain', ['johor']), warning('ended', 'rain', ['kl'], EARLIER)],
    });
    expect(r.weather.map((w) => w.warning.id)).toEqual(['kl-storm']);
    expect(r.weather[0].states).toEqual(['kl']);
    expect(r.level).toBe('caution');
  });

  it('bad weather on the route is high risk', () => {
    expect(assessRouteRisk({ ...base, warnings: [warning('bad', 'bad_weather', ['putrajaya'])] }).level).toBe('high');
  });

  it('groups active community reports on the route, safety types only', () => {
    const r = assessRouteRisk({
      ...base,
      reports: [
        report('a1', 'accident', 3.1),
        report('a2', 'accident', 3.0),
        report('jam', 'congestion', 3.05),
        report('cop', 'police', 3.05),
        report('off', 'hazard', 3.05, { longitude: 101.75 }),
        report('old', 'hazard', 3.05, { expires_at: EARLIER }),
        report('gone', 'hazard', 3.05, { status: 'resolved' }),
      ],
    });
    expect(r.reports).toEqual([expect.objectContaining({ type: 'accident', count: 2 })]);
    expect(r.level).toBe('caution');
  });

  it('a road closure or an impassable flood on the route is high risk; a passable flood is caution', () => {
    expect(assessRouteRisk({ ...base, reports: [report('c', 'road_closure', 3.05)] }).level).toBe('high');
    const flood = assessRouteRisk({ ...base, reports: [report('f', 'flood', 3.05, { flood_passable: false }), report('g', 'flood', 3.0, { flood_passable: true })] });
    expect(flood.level).toBe('high');
    expect(flood.reports[0]).toMatchObject({ type: 'flood', count: 2, impassable: 1 });
    expect(assessRouteRisk({ ...base, reports: [report('g', 'flood', 3.0, { flood_passable: true })] }).level).toBe('caution');
  });

  it('orders report groups by seriousness: closure, flood, accident…', () => {
    const r = assessRouteRisk({ ...base, reports: [report('a', 'accident', 3.1), report('h', 'hazard', 3.0), report('c', 'road_closure', 2.95)] });
    expect(r.reports.map((g) => g.type)).toEqual(['road_closure', 'accident', 'hazard']);
  });

  it('counts black spots (2+ records) on the route and the fatal ones', () => {
    const spots = clusterAccidents([accident('1', 3.05), accident('2', 3.0501, 'fatal'), accident('3', 3.0), accident('off1', 3.05), accident('off2', 3.05)].map((a) => (a.id.startsWith('off') ? { ...a, longitude: 101.8 } : a)));
    const r = assessRouteRisk({ ...base, hotspots: spots });
    expect(r.hotspots).toEqual({ count: 1, fatal: 1 });
    expect(r.level).toBe('caution');
  });

  it('counts AWAS cameras at the roadside but cameras alone are not a risk', () => {
    const r = assessRouteRisk({ ...base, cameras: [{ lat: 3.05, lng: 101.69 }, { lat: 3.05, lng: 101.6903 }, { lat: 3.05, lng: 101.7 }] });
    expect(r.cameras).toBe(2);
    expect(r.level).toBe('clear');
  });
});

describe('routeBounds', () => {
  it('covers the route plus a margin', () => {
    const b = routeBounds(local, 1);
    expect(b.minLat).toBeLessThan(2.93);
    expect(b.maxLat).toBeGreaterThan(3.14);
    expect(b.minLng).toBeLessThan(101.69);
    expect(b.maxLng).toBeGreaterThan(101.69);
    expect(b.maxLat - 3.14).toBeCloseTo(1 / 111, 3);
  });
});

describe('area alerts on the route', () => {
  const area = (id: string, lat: number, lng: number, radius_m: number, extra: Partial<import('@/types').AreaAlert> = {}): import('@/types').AreaAlert => ({
    id,
    kind: 'blackspot',
    title_ms: id,
    title_en: null,
    note: null,
    latitude: lat,
    longitude: lng,
    radius_m,
    source_name: 'Test',
    source_url: null,
    source_date: '2026-11-01',
    incidents: 3,
    fatal: 0,
    valid_until: null,
    status: 'active',
    confirm_count: 0,
    deny_count: 0,
    last_confirmed_at: null,
    created_at: '',
    ...extra,
  });

  it('finds areas the route passes through, with where it enters and leaves, in driving order', () => {
    const r = assessRouteRisk({ ...base, areas: [area('south', 2.95, 101.69, 2000), area('north', 3.1, 101.7, 3000), area('far', 3.05, 101.9, 2000)] });
    expect(r.areas.map((a) => a.area.id)).toEqual(['north', 'south']);
    expect(r.areas[0].enter).toBeLessThan(r.areas[0].exit);
    expect(r.level).toBe('caution');
  });

  it('catches a small area crossed by a long segment with no route point inside it', () => {
    const r = assessRouteRisk({ ...base, areas: [area('mid', 3.035, 101.6905, 300)] });
    expect(r.areas.map((a) => a.area.id)).toEqual(['mid']);
  });

  it('closures and landslides are high risk; hidden or ended areas are ignored', () => {
    expect(assessRouteRisk({ ...base, areas: [area('ls', 3.05, 101.69, 1000, { kind: 'landslide' })] }).level).toBe('high');
    const r = assessRouteRisk({ ...base, areas: [area('h', 3.05, 101.69, 1000, { status: 'hidden' }), area('old', 3.05, 101.69, 1000, { valid_until: EARLIER })] });
    expect(r.areas).toEqual([]);
    expect(r.level).toBe('clear');
  });
});
