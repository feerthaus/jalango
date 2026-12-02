/**
 * JalanGo Ride pilot zones (R1): where a ride may start. The database holds
 * the zones and checks every quote and booking; this copy of the test lets the
 * app say so before the passenger asks for a price.
 */

export type LatLng = { lat: number; lng: number };

export interface PilotZone {
  id: string;
  name_ms: string;
  name_en: string;
  /** [[lat, lng], ...] */
  polygon: [number, number][];
}

export interface PickupPoint {
  id: string;
  zone_id: string;
  name_ms: string;
  name_en: string;
  note_ms: string | null;
  note_en: string | null;
  lat: number;
  lng: number;
}

export interface PilotInfo {
  live: boolean;
  enforce_pickup_zones: boolean;
  zones: PilotZone[];
  pickup_points: PickupPoint[];
}

/** Ray casting, same as public.ride_point_in_polygon. */
export function inPolygon(p: LatLng, poly: [number, number][]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i];
    const [yj, xj] = poly[j];
    if (yi > p.lat !== yj > p.lat && p.lng < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const zoneAt = (zones: PilotZone[], p: LatLng): PilotZone | null => zones.find((z) => inPolygon(p, z.polygon)) ?? null;

/** True when a ride may start at p (enforcement off, or inside a zone). */
export const pickupAllowed = (info: Pick<PilotInfo, 'enforce_pickup_zones' | 'zones'> | null, p: LatLng): boolean =>
  !info || !info.enforce_pickup_zones || zoneAt(info.zones, p) !== null;

/** "KLIA, KLIA2, Cyberjaya dan Putrajaya" */
export function zoneList(zones: PilotZone[], lang: 'ms' | 'en'): string {
  const names = zones.map((z) => (lang === 'en' ? z.name_en : z.name_ms).replace(/\s*\(.*\)$/, ''));
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} ${lang === 'en' ? 'and' : 'dan'} ${names[names.length - 1]}`;
}

/** "lat, lng" (a pasted Google Maps pair) → point, or null. */
export function parseLatLng(text: string): LatLng | null {
  const m = text.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return lat >= 0.8 && lat <= 7.5 && lng >= 99.5 && lng <= 119.5 ? { lat, lng } : null;
}

/** One corner per line "lat, lng" ↔ polygon. */
export const polygonToText = (poly: [number, number][]) => poly.map(([a, b]) => `${a}, ${b}`).join('\n');
export function textToPolygon(text: string): [number, number][] | null {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const pts = lines.map(parseLatLng);
  if (pts.length < 3 || pts.length > 200 || pts.some((p) => !p)) return null;
  return pts.map((p) => [p!.lat, p!.lng]);
}
