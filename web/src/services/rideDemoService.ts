import { supabase } from '@/lib/supabase';
import { apiPost } from '@/services/apiClient';
import type { Coordinates } from '@/types';
import type { RideClass, ServiceType, VehicleCategory } from '@/utils/rideDemo';

/**
 * JalanGo Ride DEMO (phase 2): real bookings between two phones, for investor
 * demos only. Every call is a database function; the tables are not readable
 * directly, and neither side ever gets the other's account id.
 */

export type TripKind = 'ride' | 'tour';
export type TripStatus = 'requested' | 'accepted' | 'arrived' | 'in_trip' | 'completed' | 'cancelled';
export interface TourStop {
  name: string;
  lat: number;
  lng: number;
}

export interface PassengerTrip {
  id: string;
  kind: TripKind;
  status: TripStatus;
  expired: boolean;
  ride_class: RideClass;
  pickup_lat: number;
  pickup_lng: number;
  pickup_name: string | null;
  dest_lat: number | null;
  dest_lng: number | null;
  dest_name: string | null;
  stops: TourStop[];
  hours: number | null;
  fare_min: number | null;
  fare_max: number | null;
  driver_vehicle: string | null;
  driver_plate: string | null;
  driver_lat: number | null;
  driver_lng: number | null;
  driver_heading: number | null;
  driver_position_at: string | null;
}

export interface OpenRequest {
  id: string;
  kind: TripKind;
  ride_class: RideClass;
  pickup_lat: number;
  pickup_lng: number;
  pickup_name: string | null;
  dest_lat: number | null;
  dest_lng: number | null;
  dest_name: string | null;
  stop_count: number;
  hours: number | null;
  fare_min: number | null;
  fare_max: number | null;
  created_at: string;
  distance_m: number;
}

export interface DriverTrip {
  id: string;
  kind: TripKind;
  status: TripStatus;
  ride_class: RideClass;
  pickup_lat: number;
  pickup_lng: number;
  pickup_name: string | null;
  dest_lat: number | null;
  dest_lng: number | null;
  dest_name: string | null;
  stops: TourStop[];
  hours: number | null;
  fare_min: number | null;
  fare_max: number | null;
}

export interface DriverProfile {
  online: boolean;
  vehicle: string;
  plate: string;
  seats: 4 | 6;
}

export class RideDemoError extends Error {
  constructor(
    message: string,
    /** the server's hint (e.g. "max_rounds"), for a translated message */
    public readonly hint?: string,
  ) {
    super(message);
  }
}

function client() {
  if (!supabase) throw new RideDemoError('The demo needs the JalanGo server, which is not connected here.');
  return supabase;
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await client().rpc(fn, args);
  if (error) throw new RideDemoError(error.hint === 'rate_limited' ? 'Too many demo bookings today.' : error.hint === 'busy' ? 'Finish your current trip first.' : error.hint === 'offline' ? 'Go online first.' : error.message, error.hint || undefined);
  return data as T;
}

const one = <T,>(rows: T[] | null): T | null => (rows && rows.length ? rows[0] : null);

export function requestTrip(input: {
  kind: TripKind;
  rideClass: RideClass;
  pickup: Coordinates;
  pickupName: string;
  dest?: Coordinates | null;
  destName?: string | null;
  stops?: TourStop[];
  hours?: number | null;
  fare: { min: number; max: number };
}): Promise<string> {
  return rpc<string>('ride_demo_request', {
    p_kind: input.kind,
    p_class: input.rideClass,
    p_pickup_lat: input.pickup.lat,
    p_pickup_lng: input.pickup.lng,
    p_pickup_name: input.pickupName,
    p_dest_lat: input.dest?.lat ?? null,
    p_dest_lng: input.dest?.lng ?? null,
    p_dest_name: input.destName ?? null,
    p_stops: input.stops ?? [],
    p_hours: input.hours ?? null,
    p_fare_min: input.fare.min,
    p_fare_max: input.fare.max,
  });
}

export async function myTrip(id: string): Promise<PassengerTrip | null> {
  return one(await rpc<PassengerTrip[]>('ride_demo_my_trip', { p_id: id }));
}

export function cancelTrip(id: string): Promise<boolean> {
  return rpc<boolean>('ride_demo_cancel', { p_id: id });
}

export async function myDriverProfile(): Promise<DriverProfile | null> {
  return one(await rpc<DriverProfile[]>('ride_demo_my_driver'));
}

export function setDriver(p: DriverProfile): Promise<void> {
  return rpc<void>('ride_demo_set_driver', { p_online: p.online, p_vehicle: p.vehicle, p_plate: p.plate, p_seats: p.seats });
}

export function pingDriver(at: Coordinates, heading: number | null): Promise<void> {
  return rpc<void>('ride_demo_driver_ping', { p_lat: at.lat, p_lng: at.lng, p_heading: heading });
}

export function openRequests(near: Coordinates): Promise<OpenRequest[]> {
  return rpc<OpenRequest[]>('ride_demo_open_requests', { p_lat: near.lat, p_lng: near.lng });
}

export function acceptTrip(id: string): Promise<boolean> {
  return rpc<boolean>('ride_demo_accept', { p_id: id });
}

export async function driverTrip(): Promise<DriverTrip | null> {
  return one(await rpc<DriverTrip[]>('ride_demo_driver_trip'));
}

/** Move the trip on (arrived / in_trip / completed), or give it back ('requested'). */
export function advanceTrip(id: string, status: 'requested' | 'arrived' | 'in_trip' | 'completed'): Promise<boolean> {
  return rpc<boolean>('ride_demo_advance', { p_id: id, p_status: status });
}

// ─── Tourist Mobility v2 (Investor Demo 2.0) ───────────────────────────────


export interface TripV2 {
  id: string;
  service_type: ServiceType;
  status: TripStatus;
  expired: boolean;
  /** while requested: 'scheduled' (not due yet), 'offered' (a driver is deciding), 'searching' */
  searching_for: 'scheduled' | 'offered' | 'searching' | null;
  category_code: string | null;
  category_name_ms: string | null;
  category_name_en: string | null;
  pickup_lat: number;
  pickup_lng: number;
  pickup_name: string | null;
  dest_lat: number | null;
  dest_lng: number | null;
  dest_name: string | null;
  stops: TourStop[];
  hours: number | null;
  scheduled_at: string | null;
  flight_no: string | null;
  luggage: number | null;
  fare_min: number | null;
  fare_max: number | null;
  pin: string | null;
  rating: number | null;
  driver_vehicle: string | null;
  driver_plate: string | null;
  driver_operator: string | null;
  driver_rating: number | null;
  driver_trips: number | null;
  driver_lat: number | null;
  driver_lng: number | null;
  driver_heading: number | null;
}

export interface HistoryRow {
  id: string;
  service_type: ServiceType;
  status: TripStatus;
  category_code: string | null;
  pickup_name: string | null;
  dest_name: string | null;
  hours: number | null;
  fare_min: number | null;
  fare_max: number | null;
  rating: number | null;
  created_at?: string;
  accepted_at?: string | null;
  ended_at: string | null;
}

export interface Offer {
  id: string;
  service_type: ServiceType;
  category_code: string;
  pickup_lat: number;
  pickup_lng: number;
  pickup_name: string | null;
  dest_lat: number | null;
  dest_lng: number | null;
  dest_name: string | null;
  stop_count: number;
  hours: number | null;
  scheduled_at: string | null;
  flight_no: string | null;
  luggage: number | null;
  fare_min: number | null;
  fare_max: number | null;
  offer_expires_at: string;
  distance_m: number;
}

export interface DriverTripV2 {
  id: string;
  service_type: ServiceType;
  status: TripStatus;
  category_code: string | null;
  pickup_lat: number;
  pickup_lng: number;
  pickup_name: string | null;
  dest_lat: number | null;
  dest_lng: number | null;
  dest_name: string | null;
  stops: TourStop[];
  hours: number | null;
  scheduled_at: string | null;
  flight_no: string | null;
  luggage: number | null;
  fare_min: number | null;
  fare_max: number | null;
}

export interface DriverProfileV2 {
  online: boolean;
  vehicle: string;
  plate: string;
  category_code: string | null;
  operator_name: string | null;
  rating?: number | null;
  completed?: number;
}

/** Active vehicle categories (public configuration), in display order. */
export async function fetchCategories(): Promise<VehicleCategory[]> {
  const { data, error } = await client().from('vehicle_categories').select('code,name_ms,name_en,seats,luggage,features,base,per_km,per_min,per_hour,min_fare,sort').order('sort');
  if (error) throw new RideDemoError(error.message);
  return (data ?? []) as VehicleCategory[];
}

export function requestTripV2(p: {
  service_type: ServiceType;
  category: string;
  pickup: Coordinates;
  pickup_name: string;
  dest?: Coordinates | null;
  dest_name?: string | null;
  stops?: TourStop[];
  hours?: number | null;
  scheduled_at?: string | null;
  flight_no?: string | null;
  luggage?: number | null;
  distance_m?: number;
  duration_s?: number;
}): Promise<string> {
  return rpc<string>('ride_demo_request_v2', {
    p: {
      service_type: p.service_type,
      category: p.category,
      pickup_lat: p.pickup.lat,
      pickup_lng: p.pickup.lng,
      pickup_name: p.pickup_name,
      dest_lat: p.dest?.lat ?? null,
      dest_lng: p.dest?.lng ?? null,
      dest_name: p.dest_name ?? null,
      stops: p.stops ?? [],
      hours: p.hours ?? null,
      scheduled_at: p.scheduled_at ?? null,
      flight_no: p.flight_no ?? null,
      luggage: p.luggage ?? null,
      distance_m: Math.round(p.distance_m ?? 0),
      duration_s: Math.round(p.duration_s ?? 0),
    },
  });
}

export async function myTripV2(id: string): Promise<TripV2 | null> {
  return one(await rpc<TripV2[]>('ride_demo_my_trip_v2', { p_id: id }));
}
export const myHistory = () => rpc<HistoryRow[]>('ride_demo_my_history');
export const rateTrip = (id: string, stars: number) => rpc<boolean>('ride_demo_rate', { p_id: id, p_stars: stars });

export function setDriverV2(p: DriverProfileV2): Promise<void> {
  return rpc<void>('ride_demo_set_driver_v2', { p_online: p.online, p_vehicle: p.vehicle, p_plate: p.plate, p_category: p.category_code, p_operator: p.operator_name });
}
export async function myDriverV2(): Promise<DriverProfileV2 | null> {
  return one(await rpc<DriverProfileV2[]>('ride_demo_my_driver_v2'));
}
export const myOffers = () => rpc<Offer[]>('ride_demo_my_offers');
export const declineOffer = (id: string) => rpc<boolean>('ride_demo_decline', { p_id: id });
export const acceptOffer = (id: string) => rpc<boolean>('ride_demo_accept_v2', { p_id: id });
export async function driverTripV2(): Promise<DriverTripV2 | null> {
  return one(await rpc<DriverTripV2[]>('ride_demo_driver_trip_v2'));
}
export const startWithPin = (id: string, pin: string) => rpc<boolean>('ride_demo_start_with_pin', { p_id: id, p_pin: pin });
export const driverHistory = () => rpc<HistoryRow[]>('ride_demo_driver_history');

// ─── Smart Negotiation (DEMO) ──────────────────────────────────────────────

export interface QuotePrice {
  code: string;
  recommended: number;
  floor: number;
  ceiling: number;
}
export interface RideQuote {
  quote_id: string;
  expires_at: string;
  service_type: ServiceType;
  distance_m: number;
  duration_s: number;
  hours: number | null;
  /** passed through to the passenger; never part of the commission */
  toll_amount: number;
  /** false = an estimate ("~") */
  toll_exact: boolean;
  prices: QuotePrice[];
  rules: { max_rounds: number; offer_ttl_s: number; round_to: number; commission_rate: number };
}
export interface QuoteRoute {
  geometry: { type: 'LineString'; coordinates: [number, number][] };
  distanceMeters: number;
  durationSeconds: number;
  summary: string;
  hasTolls: boolean;
}

/** A price from the JalanGo server, which routes the trip itself (the phone's distance is never used). */
export async function requestQuote(input: {
  service_type: ServiceType;
  pickup: Coordinates;
  dest: Coordinates | null;
  stops: Coordinates[];
  hours: number | null;
}): Promise<{ quote: RideQuote; route: QuoteRoute | null }> {
  const { data } = await client().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new RideDemoError('Sign in first.');
  return apiPost('/ride/quote', { ...input, stops: input.stops.map((s) => ({ lat: s.lat, lng: s.lng })) }, token);
}

/** Book with a quote and an opening offer (null = accept the recommended fare). */
export function requestTripV3(p: {
  quote_id: string;
  category: string;
  pickup_name: string;
  dest_name: string | null;
  stop_names: string[];
  scheduled_at: string | null;
  flight_no: string | null;
  luggage: number | null;
  offer: number | null;
}): Promise<string> {
  return rpc<string>('ride_demo_request_v3', { p });
}

export type OfferStatus = 'pending' | 'countered' | 'accepted' | 'rejected' | 'expired' | 'cancelled';
export type Side = 'passenger' | 'driver';
export interface NegotiationOffer {
  id: string;
  by: Side;
  amount: number;
  round: number;
  expires_at: string;
}
export interface Negotiation {
  status: TripStatus;
  negotiation: boolean;
  role: Side;
  recommended: number | null;
  floor: number | null;
  ceiling: number | null;
  passenger_offer: number | null;
  max_rounds: number;
  round_to: number;
  offer_ttl_s: number;
  current: NegotiationOffer | null;
  history: { by: Side; amount: number; round: number; status: OfferStatus; at: string }[];
  agreed_fare: number | null;
  agreed_at: string | null;
  toll_amount: number | null;
  toll_exact: boolean | null;
  commission_rate: number;
  commission_amount: number | null;
  driver_net: number | null;
}
export const negotiation = (tripId: string) => rpc<Negotiation | null>('ride_demo_negotiation', { p_trip: tripId });
export const fareAccept = (tripId: string, offerId: string) => rpc<boolean>('ride_demo_fare_accept', { p_trip: tripId, p_offer: offerId });
export const fareCounter = (tripId: string, offerId: string, amount: number) => rpc<string>('ride_demo_fare_counter', { p_trip: tripId, p_offer: offerId, p_amount: amount });
export const fareReject = (tripId: string, offerId: string) => rpc<boolean>('ride_demo_fare_reject', { p_trip: tripId, p_offer: offerId });

export interface OfferV2 extends Offer {
  negotiation: boolean;
  offer_id: string | null;
  offer_by: Side | null;
  offer_amount: number | null;
  offer_round: number | null;
  max_rounds: number;
  offer_ttl_s: number;
  recommended_fare: number | null;
  fare_floor: number | null;
  fare_ceiling: number | null;
  toll_amount: number | null;
  toll_exact: boolean | null;
  round_to: number;
}
export const myOffersV2 = () => rpc<OfferV2[]>('ride_demo_my_offers_v2');

/* ─── R3: cancellations with a reason, trip chat ─── */
export type PassengerCancelReason = 'changed_mind' | 'driver_late' | 'wrong_pickup' | 'found_other' | 'other';
export type DriverCancelReason = 'no_show' | 'passenger_asked' | 'vehicle_problem' | 'safety' | 'other';
export interface TripOutcome {
  status: TripStatus;
  cancelled_by: 'passenger' | 'driver' | 'system' | null;
  cancel_reason: string | null;
  ended_at: string | null;
}
export interface TripMessage {
  id: number;
  sender: 'passenger' | 'driver';
  body: string;
  created_at: string;
  mine: boolean;
}
export const cancelTripV2 = (id: string, reason: PassengerCancelReason) => rpc<boolean>('ride_cancel_v2', { p_id: id, p_reason: reason });
export const driverCancel = (id: string, reason: DriverCancelReason) => rpc<boolean>('ride_driver_cancel', { p_id: id, p_reason: reason });
export async function tripOutcome(id: string): Promise<TripOutcome | null> {
  return (await rpc<TripOutcome[]>('ride_trip_outcome', { p_id: id }))[0] ?? null;
}
export const sendTripMessage = (tripId: string, body: string) => rpc<number>('ride_trip_send', { p_trip: tripId, p_body: body });
export const tripMessagesSince = (tripId: string, after: number) => rpc<TripMessage[]>('ride_trip_messages_since', { p_trip: tripId, p_after: after });

/* ─── R4: pay the driver at the end (DuitNow QR or cash) ─── */
export interface TripPayment {
  fare: number | null;
  commission_rate: number;
  commission: number | null;
  driver_net: number | null;
  payment_method: 'qr' | 'cash' | null;
  paid_amount: number | null;
  paid_at: string | null;
  status: TripStatus;
  /** the driver's DuitNow QR text (only once the trip has started) */
  duitnow_payload: string | null;
  duitnow_name: string | null;
  /** optional second QR from the driver's e-wallet (e.g. Touch 'n Go) */
  ewallet_payload: string | null;
  ewallet_name: string | null;
  vehicle: string | null;
  plate: string | null;
  ended_at: string | null;
  created_at: string;
  pickup_name: string | null;
  dest_name: string | null;
}
export interface DriverEarnings {
  paid_trips: number;
  gross: number;
  commission_total: number;
  commission_owed: number;
  owed_trips: number;
  last_settled_at: string | null;
}
export async function tripPayment(tripId: string): Promise<TripPayment | null> {
  return (await rpc<TripPayment[]>('ride_trip_payment', { p_trip: tripId }))[0] ?? null;
}
export const markPaid = (tripId: string, method: 'qr' | 'cash') => rpc<boolean>('ride_mark_paid', { p_trip: tripId, p_method: method });
export async function driverEarnings(): Promise<DriverEarnings | null> {
  return (await rpc<DriverEarnings[]>('ride_driver_earnings'))[0] ?? null;
}

/* ─── R5: safety ─── */
export type IncidentKind = 'sos' | 'safety' | 'harassment' | 'accident' | 'vehicle' | 'payment' | 'other';
export const reportIncident = (tripId: string, kind: IncidentKind, note: string | null, at: Coordinates | null) =>
  rpc<string>('ride_report_incident', { p_trip: tripId, p_kind: kind, p_note: note, p_lat: at?.lat ?? null, p_lng: at?.lng ?? null });
export const ratePassenger = (tripId: string, stars: number) => rpc<boolean>('ride_rate_passenger', { p_trip: tripId, p_stars: stars });
