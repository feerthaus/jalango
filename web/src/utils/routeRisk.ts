import type { Coordinates, ReportType, TrafficReport } from '@/types';
import type { WeatherWarning } from '@/services/weatherService';
import { hotspotsOnRoute, type Hotspot } from './accidentHotspots';
import { stateAt, type StateCode } from './malaysiaState';
import { projectOnRoute, type RouteIndex } from './routeProgress';
import { reportsOnRoute } from './routeAlerts';

/**
 * Route risk summary (Safety & Alert, phase 1): what the data we already have
 * says about the whole trip before you start. Sources: MetMalaysia warnings for
 * the states the route passes, active community reports on the route, accident
 * black spots and fixed AWAS/AES cameras (OpenStreetMap). It never claims a road
 * is safe: "clear" only means no known warning.
 */
export type RiskLevel = 'clear' | 'caution' | 'high';

/** Report types that are a safety risk on the road (jams, police and cameras are not). */
export const RISK_REPORT_TYPES: ReportType[] = ['road_closure', 'flood', 'accident', 'hazard', 'construction', 'breakdown'];

/** How far apart to sample the route when finding the states it passes. */
const STATE_STEP_M = 5_000;
/** Cameras sit at the roadside: tight match so the other carriageway rarely counts. */
const CAMERA_ON_ROUTE_M = 35;

/** States the route passes, in driving order (sampled every ~5 km, plus both ends). */
export function statesAlongRoute(index: RouteIndex, step = STATE_STEP_M): StateCode[] {
  const out: StateCode[] = [];
  const { coords, cum, total } = index;
  if (!coords.length) return out;
  const add = (c: [number, number]) => {
    const s = stateAt({ lng: c[0], lat: c[1] });
    if (s && !out.includes(s)) out.push(s);
  };
  let next = 0;
  for (let i = 0; i < coords.length; i++) {
    if (cum[i] >= next || i === coords.length - 1) {
      add(coords[i]);
      next = Math.min(cum[i] + step, total);
    }
  }
  return out;
}

export interface RiskReportGroup {
  type: ReportType;
  count: number;
  /** floods only: how many are reported impassable */
  impassable: number;
  /** metres from the start to the first one */
  firstAlong: number;
}

export interface RouteRisk {
  level: RiskLevel;
  states: StateCode[];
  /** warnings for states on the route, most serious first */
  weather: { warning: WeatherWarning; states: StateCode[] }[];
  /** community reports on the route, grouped by type, most serious first */
  reports: RiskReportGroup[];
  hotspots: { count: number; fatal: number };
  cameras: number;
}

const WEATHER_ORDER = { bad_weather: 0, rain: 1, thunderstorm: 2 } as const;

export interface RiskInput {
  index: RouteIndex;
  warnings: WeatherWarning[];
  reports: TrafficReport[];
  hotspots: Hotspot[];
  cameras: Coordinates[];
  now?: number;
}

export function assessRouteRisk({ index, warnings, reports, hotspots, cameras, now = Date.now() }: RiskInput): RouteRisk {
  const states = statesAlongRoute(index);

  const weather = warnings
    .filter((w) => !w.valid_to || Date.parse(w.valid_to) > now)
    .map((warning) => ({ warning, states: warning.states.filter((s) => states.includes(s)) }))
    .filter((w) => w.states.length > 0)
    .sort((a, b) => WEATHER_ORDER[a.warning.kind] - WEATHER_ORDER[b.warning.kind]);

  const live = reports.filter((r) => r.status === 'active' && Date.parse(r.expires_at) > now && RISK_REPORT_TYPES.includes(r.report_type));
  const groups = new Map<ReportType, RiskReportGroup>();
  for (const { report, along } of reportsOnRoute(index, live)) {
    const g = groups.get(report.report_type) ?? { type: report.report_type, count: 0, impassable: 0, firstAlong: along };
    g.count++;
    if (report.report_type === 'flood' && report.flood_passable === false) g.impassable++;
    groups.set(report.report_type, g);
  }
  const grouped = [...groups.values()].sort((a, b) => RISK_REPORT_TYPES.indexOf(a.type) - RISK_REPORT_TYPES.indexOf(b.type));

  const spots = index.coords.length >= 2 ? hotspotsOnRoute(index, hotspots) : [];
  const hot = { count: spots.length, fatal: spots.reduce((n, s) => n + (s.spot.fatal > 0 ? 1 : 0), 0) };

  const cams = index.coords.length >= 2 ? cameras.filter((c) => projectOnRoute(index, c).offset <= CAMERA_ON_ROUTE_M).length : 0;

  const high =
    weather.some((w) => w.warning.kind === 'bad_weather') ||
    grouped.some((g) => g.type === 'road_closure' || (g.type === 'flood' && g.impassable > 0));
  const caution = weather.length > 0 || grouped.length > 0 || hot.count > 0;

  return { level: high ? 'high' : caution ? 'caution' : 'clear', states, weather, reports: grouped, hotspots: hot, cameras: cams };
}

/** A route's bounding box plus a margin (km), to fetch only the data near it. */
export function routeBounds(index: RouteIndex, marginKm = 1) {
  const lngs = index.coords.map((c) => c[0]);
  const lats = index.coords.map((c) => c[1]);
  const dLat = marginKm / 111;
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const dLng = marginKm / (111 * Math.cos((midLat * Math.PI) / 180));
  return { minLat: Math.min(...lats) - dLat, maxLat: Math.max(...lats) + dLat, minLng: Math.min(...lngs) - dLng, maxLng: Math.max(...lngs) + dLng };
}
