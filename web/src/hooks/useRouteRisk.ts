import { useEffect, useMemo, useState } from 'react';
import { loadAllCameras } from '@/contexts/CamerasContext';
import { fetchAccidentRecords } from '@/services/accidentService';
import { fetchAreaAlertsIn } from '@/services/areaAlertsService';
import { fetchActiveReportsIn } from '@/services/reportsService';
import type { WeatherWarning } from '@/services/weatherService';
import type { AreaAlert, Coordinates, Route, TrafficReport } from '@/types';
import { clusterAccidents, type Hotspot } from '@/utils/accidentHotspots';
import { buildRouteIndex } from '@/utils/routeProgress';
import { assessRouteRisk, RISK_REPORT_TYPES, routeBounds, type RouteRisk } from '@/utils/routeRisk';

interface Loaded {
  routeId: string;
  reports: TrafficReport[];
  hotspots: Hotspot[];
  cameras: Coordinates[];
  areas: AreaAlert[];
  /** some source could not be read: the summary may be missing things */
  partial: boolean;
}

export interface RouteRiskState {
  risk: RouteRisk | null;
  loading: boolean;
  partial: boolean;
}

/**
 * Route risk summary for the selected route (before Start). Reads only public
 * data near the route: active community reports, accident records and the
 * static camera list. Nothing is written or sent about the trip.
 */
export function useRouteRisk(route: Route | null, warnings: WeatherWarning[]): RouteRiskState {
  const usable = route && route.source !== 'demo' ? route : null;
  const index = useMemo(() => (usable ? buildRouteIndex(usable) : null), [usable]);
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!usable || !index || index.coords.length < 2) return;
    const controller = new AbortController();
    const box = routeBounds(index);
    const settle = <T,>(p: Promise<T>, fallback: T) => p.then((v) => ({ v, ok: true }), () => ({ v: fallback, ok: false }));
    void Promise.all([
      settle(fetchActiveReportsIn(box, RISK_REPORT_TYPES, controller.signal), [] as TrafficReport[]),
      settle(fetchAccidentRecords(box, controller.signal), []),
      settle(loadAllCameras(), []),
      settle(fetchAreaAlertsIn(box, controller.signal), [] as AreaAlert[]),
    ]).then(([r, a, c, z]) => {
      if (controller.signal.aborted) return;
      const cameras = c.v.filter((x) => x.lng >= box.minLng && x.lng <= box.maxLng && x.lat >= box.minLat && x.lat <= box.maxLat).map((x) => ({ lat: x.lat, lng: x.lng }));
      setLoaded({ routeId: usable.id, reports: r.v, hotspots: clusterAccidents(a.v), cameras, areas: z.v, partial: !r.ok || !a.ok });
    });
    return () => controller.abort();
  }, [usable, index]);

  const current = loaded && usable && loaded.routeId === usable.id ? loaded : null;
  const risk = useMemo(
    () => (index && current ? assessRouteRisk({ index, warnings, reports: current.reports, hotspots: current.hotspots, cameras: current.cameras, areas: current.areas }) : null),
    [index, current, warnings],
  );
  return { risk, loading: Boolean(usable) && !current, partial: Boolean(current?.partial) };
}
