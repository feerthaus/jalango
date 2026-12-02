import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../lib/errors.js';
import { supabaseAdmin } from '../lib/supabaseAdmin.js';
import { withUsagePolicy } from '../lib/usageGuard.js';
import { getDirections } from '../services/directions.js';
import type { Coordinates, Route } from '../types.js';
import { userFromRequest } from './account.js';

/**
 * JalanGo Ride (DEMO): server-side price quotes for Smart Negotiation.
 *
 * The phone sends where the trip goes; the server routes it itself (Mapbox),
 * so the distance and duration a fare is based on never come from the phone.
 * The quote is stored in the database (single use, expires) together with the
 * recommended fare and offer bounds per vehicle category.
 */

/** A point in Malaysia (same bounds as the booking tables). */
const point = z.object({
  lat: z.number().min(0.8).max(7.5),
  lng: z.number().min(99.5).max(119.5),
});

export const quoteSchema = z
  .object({
    service_type: z.enum(['airport', 'p2p', 'hourly', 'multi']),
    pickup: point,
    dest: point.nullish(),
    stops: z.array(point).max(10).default([]),
    hours: z.number().int().min(1).max(12).nullish(),
  })
  .superRefine((q, ctx) => {
    if ((q.service_type === 'airport' || q.service_type === 'p2p') && !q.dest) ctx.addIssue({ code: 'custom', message: 'dest is required' });
    if (q.service_type === 'multi' && q.stops.length < 2) ctx.addIssue({ code: 'custom', message: 'at least 2 stops' });
    if (q.service_type === 'hourly' && (q.stops.length < 1 || !q.hours)) ctx.addIssue({ code: 'custom', message: 'hours and at least 1 stop' });
  });
export type QuoteInput = z.infer<typeof quoteSchema>;

/** What to route: none for hourly (priced by the hour); multi-stop ends at its last stop. */
export function quoteLeg(q: QuoteInput): { from: Coordinates; to: Coordinates; via: Coordinates[] } | null {
  if (q.service_type === 'hourly') return null;
  if (q.service_type === 'multi') return { from: q.pickup, to: q.stops[q.stops.length - 1], via: q.stops.slice(0, -1) };
  return { from: q.pickup, to: q.dest!, via: [] };
}

/** Toll range for a car, RM per km on toll roads (same as the app's "~RM" estimate). */
const TOLL_PER_KM = { min: 0.09, max: 0.14 } as const;

/**
 * Toll passed through to the passenger (never part of the commission): the
 * official fare when every plaza on the route has one, else the middle of the
 * app's estimate, marked as an estimate.
 */
export function quoteToll(r: Pick<Route, 'hasTolls' | 'tollMeters' | 'tollFare' | 'distanceMeters'>): { amount: number; exact: boolean } {
  if (!r.hasTolls) return { amount: 0, exact: true };
  if (typeof r.tollFare === 'number') return { amount: Math.round(r.tollFare * 100) / 100, exact: true };
  const km = (r.tollMeters && r.tollMeters > 0 ? r.tollMeters : r.distanceMeters) / 1000;
  const min = Math.max(1, Math.round(km * TOLL_PER_KM.min));
  const max = Math.max(min + 1, Math.round(km * TOLL_PER_KM.max));
  return { amount: Math.min(1000, Math.round(((min + max) / 2) * 2) / 2), exact: false };
}

export const rideRouter = Router();

rideRouter.post('/quote', async (req, res) => {
  const admin = supabaseAdmin;
  if (!admin) throw new HttpError(503, 'not_configured', 'Bookings are not configured on the server');
  const user = await userFromRequest(req);
  if (!user) throw new HttpError(401, 'unauthorized', 'Sign in to get a price');
  const q = quoteSchema.parse(req.body);

  // JalanGo Ride pilot: refuse pickups outside the zones before routing (saves a Mapbox call)
  const { data: allowed, error: zoneError } = await admin.rpc('ride_pickup_allowed', { p_lat: q.pickup.lat, p_lng: q.pickup.lng });
  if (!zoneError && allowed === false) throw new HttpError(422, 'outside_zone', 'Pickup is outside the pilot area');

  const leg = quoteLeg(q);
  let route: Route | null = null;
  if (leg) {
    // the demo is optional: when the shared usage counter is down, fail closed
    const routes = await withUsagePolicy('optional', () => getDirections(leg.from, leg.to, { via: leg.via.length ? leg.via : undefined }));
    route = [...routes].sort((a, b) => a.durationSeconds - b.durationSeconds)[0] ?? null;
    if (!route) throw new HttpError(422, 'no_route', 'No route found for this trip');
  }
  const toll = route ? quoteToll(route) : { amount: 0, exact: true };

  const { data, error } = await admin.rpc('ride_demo_quote_create', {
    p_user: user.id,
    p: {
      service_type: q.service_type,
      pickup_lat: q.pickup.lat,
      pickup_lng: q.pickup.lng,
      dest_lat: leg?.to.lat ?? null,
      dest_lng: leg?.to.lng ?? null,
      stops: q.stops.map((s) => ({ lat: s.lat, lng: s.lng })),
      hours: q.service_type === 'hourly' ? q.hours : null,
      distance_m: route ? Math.min(2_000_000, Math.round(route.distanceMeters)) : 0,
      duration_s: route ? Math.min(200_000, Math.round(route.durationSeconds)) : 0,
      toll_amount: toll.amount,
      toll_exact: toll.exact,
    },
  });
  if (error) {
    if (error.hint === 'rate_limited') throw new HttpError(429, 'rate_limited', error.message);
    if (error.hint === 'outside_zone') throw new HttpError(422, 'outside_zone', 'Pickup is outside the pilot area');
    console.error('[jalango] ride quote failed', error.code);
    throw new HttpError(502, 'quote_failed', 'Could not get a price. Please try again.');
  }
  res.json({
    quote: data,
    route: route
      ? { geometry: route.geometry, distanceMeters: route.distanceMeters, durationSeconds: route.durationSeconds, summary: route.summary, hasTolls: route.hasTolls }
      : null,
  });
});
