import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouting } from '@/contexts/RoutingContext';
import { areaPhrase } from '@/lib/areaAlertKinds';
import { fetchAreaAlertsIn } from '@/services/areaAlertsService';
import type { AreaAlert } from '@/types';
import { buildRouteIndex } from '@/utils/routeProgress';
import { areasOnRoute, routeBounds, type AreaOnRoute } from '@/utils/routeRisk';
import { speak, useVoiceAlerts, useVoiceLang, vibrate } from './useVoiceAlerts';

const SHOW_WITHIN_M = 1500;
/** Areas wider than this (a whole district, a long road) are too vague to warn about on the move: the route card lists them. */
export const NAV_MAX_RADIUS_M = 5000;
const ANNOUNCE_AT_M = 700;
/** after leaving an area, ask "still happening?" for this long */
const ASK_FOR_MS = 20_000;

export interface AreaNavState {
  /** the next warning area ahead (or the one we are in) */
  next: { hit: AreaOnRoute; distance: number; inside: boolean } | null;
  /** an area just driven through: ask the user to confirm it */
  ask: AreaAlert | null;
  dismissAsk: () => void;
}

/**
 * While navigating: warning areas (from public sources) on the route. Spoken
 * once ~700 m before entering; after driving through, a short "Masih berlaku?"
 * question so users can confirm or deny (passengers, or when stopped).
 */
export function useAreaAlertsNav(): AreaNavState {
  const { status, selectedRoute, progress } = useRouting();
  const [voiceOn] = useVoiceAlerts();
  const [lang] = useVoiceLang();
  const [areas, setAreas] = useState<AreaAlert[]>([]);
  const [ask, setAsk] = useState<AreaAlert | null>(null);
  const announced = useRef(new Set<string>());
  const asked = useRef(new Set<string>());
  const navigating = status === 'navigating' && Boolean(selectedRoute) && selectedRoute?.source !== 'demo';
  const index = useMemo(() => (navigating && selectedRoute ? buildRouteIndex(selectedRoute) : null), [navigating, selectedRoute]);

  useEffect(() => {
    if (!index || index.coords.length < 2) {
      setAreas([]);
      return;
    }
    const controller = new AbortController();
    fetchAreaAlertsIn(routeBounds(index), controller.signal).then(setAreas, () => setAreas([]));
    return () => controller.abort();
  }, [index]);

  const onRoute = useMemo(() => (index && areas.length ? areasOnRoute(index, areas.filter((a) => a.radius_m <= NAV_MAX_RADIUS_M)) : []), [index, areas]);
  const along = progress?.along ?? 0;

  const next = useMemo(() => {
    const hit = onRoute.find((a) => a.exit >= along);
    if (!hit) return null;
    const distance = Math.max(0, hit.enter - along);
    return distance <= SHOW_WITHIN_M ? { hit, distance, inside: along >= hit.enter } : null;
  }, [onRoute, along]);

  useEffect(() => {
    if (!next || next.distance > ANNOUNCE_AT_M) return;
    const id = next.hit.area.id;
    if (announced.current.has(id)) return;
    announced.current.add(id);
    vibrate([200, 100, 200]);
    if (voiceOn) speak(areaPhrase(next.hit.area, lang), lang);
  }, [next, voiceOn, lang]);

  // just left an area we announced: ask once
  useEffect(() => {
    const passed = onRoute.find((a) => announced.current.has(a.area.id) && !asked.current.has(a.area.id) && along > a.exit + 100 && along < a.exit + 2000);
    if (!passed) return;
    asked.current.add(passed.area.id);
    setAsk(passed.area);
  }, [onRoute, along]);

  useEffect(() => {
    if (!ask) return;
    const id = window.setTimeout(() => setAsk(null), ASK_FOR_MS);
    return () => window.clearTimeout(id);
  }, [ask]);

  useEffect(() => {
    if (status !== 'navigating') {
      announced.current.clear();
      asked.current.clear();
      setAsk(null);
    }
  }, [status]);

  return { next, ask, dismissAsk: () => setAsk(null) };
}
