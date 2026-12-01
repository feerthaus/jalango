import { supabase } from '@/lib/supabase';
import type { Coordinates } from '@/types';
import type { RideClass } from '@/utils/rideDemo';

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
