import { supabase } from '@/lib/supabase';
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

export class RideDemoError extends Error {}

function client() {
  if (!supabase) throw new RideDemoError('The demo needs the JalanGo server, which is not connected here.');
  return supabase;
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await client().rpc(fn, args);
  if (error) throw new RideDemoError(error.hint === 'rate_limited' ? 'Too many demo bookings today.' : error.hint === 'busy' ? 'Finish your current trip first.' : error.hint === 'offline' ? 'Go online first.' : error.message);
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
