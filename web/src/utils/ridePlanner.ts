import type { Coordinates } from '@/types';
import { haversineMeters } from './geo';
import { AIRPORTS, type VehicleCategory } from './rideDemo';

/**
 * JalanGo Ride (DEMO): passenger planning helpers for the "Ke mana?" screen.
 * Display and suggestion only: prices, routes and bookings stay on the server.
 */

export type Airport = (typeof AIRPORTS)[number];

const AIRPORT_NAME = /airport|lapangan terbang|\bklia2?\b|terminal|bandara/i;

/**
 * The airport a picked place is at, if any: within 2 km of a terminal and
 * named like an airport, or within 500 m whatever its name. Nearby hotels and
 * towns (e.g. around Subang) are not mistaken for the airport.
 */
export function airportAt(p: Coordinates & { name?: string | null }, airports: readonly Airport[] = AIRPORTS): Airport | null {
  let best: Airport | null = null;
  let bestM = Infinity;
  for (const a of airports) {
    const m = haversineMeters(p, a);
    if (m < bestM) {
      best = a;
      bestM = m;
    }
  }
  if (!best) return null;
  if (bestM <= 500) return best;
  return bestM <= 2000 && AIRPORT_NAME.test(p.name ?? '') ? best : null;
}

export interface CategoryGroups {
  /** everyday choices shown first (e.g. Sedan, MPV, Van) */
  primary: VehicleCategory[];
  /** under "More vehicles" (e.g. Premium) */
  more: VehicleCategory[];
  /** behind the accessibility option (e.g. wheelchair-friendly) */
  accessible: VehicleCategory[];
}

/** Groups categories by their features (data, not codes), keeping their order. */
export function groupCategories(cats: VehicleCategory[]): CategoryGroups {
  const accessible = cats.filter((c) => c.features.includes('wheelchair'));
  const more = cats.filter((c) => !c.features.includes('wheelchair') && c.features.includes('premium'));
  const primary = cats.filter((c) => !accessible.includes(c) && !more.includes(c));
  return { primary, more, accessible };
}

/** Enough seats and luggage space for the party. */
export const fitsParty = (c: Pick<VehicleCategory, 'seats' | 'luggage'>, passengers: number, bags: number) => c.seats >= passengers && c.luggage >= bags;

/** The smallest everyday vehicle that fits; the biggest one if none does. A suggestion only. */
export function recommendCategory(primary: VehicleCategory[], passengers: number, bags: number): VehicleCategory | null {
  if (!primary.length) return null;
  const bySize = [...primary].sort((a, b) => a.seats - b.seats || a.luggage - b.luggage || a.sort - b.sort);
  return bySize.find((c) => fitsParty(c, passengers, bags)) ?? bySize[bySize.length - 1];
}

/** Places the passenger went to recently (their own history, newest first), without repeats. */
export function recentDestinations(rows: { dest_name: string | null }[], limit = 4): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of rows) {
    const name = r.dest_name?.trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
    if (out.length >= limit) break;
  }
  return out;
}
