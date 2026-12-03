import { supabase } from '@/lib/supabase';
import type { PilotInfo, PilotZone, PickupPoint } from '@/utils/pilotZones';
import { preparePhoto } from './accidentService';
import { adminChanged } from './adminCounts';
import { toReportError } from './reportsService';

export type PilotErrorCode = 'expired' | 'missing_docs' | 'missing_qr' | 'pilot_full' | 'outside_zone' | 'suspended' | 'invalid' | 'auth' | 'network' | 'other';
export class PilotError extends Error {
  constructor(message: string, public readonly code: PilotErrorCode) {
    super(message);
  }
}
/** Database error → a code the screens translate. */
export function pilotError(err: { message: string; code?: string; hint?: string }): PilotError {
  const hint = err.hint ?? '';
  if (['expired', 'missing_docs', 'missing_qr', 'pilot_full', 'outside_zone', 'suspended'].includes(hint)) return new PilotError(err.message, hint as PilotErrorCode);
  if (err.code === '23514' || err.code === '22007' || err.code === '22008' || hint === 'invalid') return new PilotError(err.message, 'invalid');
  const r = toReportError(err);
  return new PilotError(r.message, r.code === 'auth' || r.code === 'network' ? r.code : 'other');
}

/**
 * JalanGo Ride pilot (R1 zones, R2 drivers). Applications and documents are
 * visible to the applicant and to 2FA admins only (database RLS); documents
 * live in the private "driver-docs" bucket under driver/<application id>/.
 */

function client() {
  if (!supabase) throw new Error('Not connected.');
  return supabase;
}

/* ─── R1: zones (public) ─── */
let pilotCache: { at: number; info: PilotInfo } | null = null;
export async function fetchPilotInfo(force = false): Promise<PilotInfo> {
  if (!force && pilotCache && Date.now() - pilotCache.at < 5 * 60_000) return pilotCache.info;
  const { data, error } = await client().rpc('ride_pilot_public');
  if (error) throw pilotError(error);
  const info = data as PilotInfo;
  pilotCache = { at: Date.now(), info };
  return info;
}

/* ─── R2: driver applications ─── */
export type DriverStatus = 'pending' | 'needs_info' | 'approved' | 'rejected' | 'suspended';
export type DriverDocKind = 'ic' | 'licence' | 'psv' | 'evp' | 'vehicle_grant' | 'insurance' | 'puspakom' | 'other';
export const REQUIRED_DRIVER_DOCS: DriverDocKind[] = ['ic', 'licence', 'psv', 'evp', 'vehicle_grant', 'insurance'];
export const OPTIONAL_DRIVER_DOCS: DriverDocKind[] = ['puspakom', 'other'];

export interface DriverApplication {
  id: string;
  user_id: string;
  full_name: string;
  phone: string;
  home_area: string;
  category_code: string;
  vehicle_model: string;
  plate: string;
  vehicle_year: number;
  licence_expires_on: string;
  psv_expires_on: string;
  evp_expires_on: string;
  insurance_expires_on: string;
  puspakom_expires_on: string | null;
  /** R4: the driver's DuitNow QR text and the account name in it (passengers pay the driver) */
  duitnow_payload: string | null;
  duitnow_name: string | null;
  /** optional second DuitNow QR from an e-wallet (e.g. Touch 'n Go) */
  ewallet_payload: string | null;
  ewallet_name: string | null;
  status: DriverStatus;
  review_note: string | null;
  reviewed_at: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}
export type DriverApplicationInput = Omit<DriverApplication, 'id' | 'user_id' | 'status' | 'review_note' | 'reviewed_at' | 'approved_at' | 'created_at' | 'updated_at' | 'duitnow_payload' | 'duitnow_name' | 'ewallet_payload' | 'ewallet_name'>;

export interface DriverDocument {
  id: string;
  application_id: string;
  kind: DriverDocKind;
  path: string;
  created_at: string;
}

export const DRIVER_DOCS_BUCKET = 'driver-docs';
const COLS =
  'id,user_id,full_name,phone,home_area,category_code,vehicle_model,plate,vehicle_year,licence_expires_on,psv_expires_on,evp_expires_on,insurance_expires_on,puspakom_expires_on,duitnow_payload,duitnow_name,ewallet_payload,ewallet_name,status,review_note,reviewed_at,approved_at,created_at,updated_at';
const DOC_COLS = 'id,application_id,kind,path,created_at';

export const missingDriverDocs = (docs: Pick<DriverDocument, 'kind'>[]): DriverDocKind[] => REQUIRED_DRIVER_DOCS.filter((k) => !docs.some((d) => d.kind === k));

/** Dates that have passed (or are today), by field. */
export function expiredFields(a: Pick<DriverApplication, 'licence_expires_on' | 'psv_expires_on' | 'evp_expires_on' | 'insurance_expires_on' | 'puspakom_expires_on'>, today = new Date().toISOString().slice(0, 10)) {
  const f = ['licence_expires_on', 'psv_expires_on', 'evp_expires_on', 'insurance_expires_on', 'puspakom_expires_on'] as const;
  return f.filter((k) => a[k] !== null && (a[k] as string) <= today);
}

export async function fetchMyApplication(userId: string): Promise<{ application: DriverApplication | null; docs: DriverDocument[] }> {
  const { data, error } = await client().from('ride_driver_applications').select(COLS).eq('user_id', userId).maybeSingle();
  if (error) throw pilotError(error);
  if (!data) return { application: null, docs: [] };
  const { data: docs, error: e2 } = await client().from('ride_driver_documents').select(DOC_COLS).eq('application_id', data.id).order('created_at');
  if (e2) throw pilotError(e2);
  return { application: data as DriverApplication, docs: (docs ?? []) as DriverDocument[] };
}

/** Create or update the application. Any change sends it (back) to review. */
export async function saveApplication(userId: string, input: DriverApplicationInput, existingId?: string): Promise<DriverApplication> {
  const row = { ...input, user_id: userId };
  const q = existingId ? client().from('ride_driver_applications').update(row).eq('id', existingId) : client().from('ride_driver_applications').insert(row);
  const { data, error } = await q.select(COLS).single();
  if (error) throw pilotError(error);
  return data as DriverApplication;
}

/** Upload a document to driver/<application id>/<random>.(jpg|pdf): photos shrunk and EXIF removed. */
export async function uploadDriverDoc(applicationId: string, kind: DriverDocKind, file: File): Promise<DriverDocument> {
  const pdf = file.type === 'application/pdf';
  if (pdf && file.size > 5 * 1024 * 1024) throw new Error('PDF > 5 MB');
  const body: Blob = pdf ? file : await preparePhoto(file, 1600);
  const path = `driver/${applicationId}/${crypto.randomUUID()}.${pdf ? 'pdf' : 'jpg'}`;
  const up = await client().storage.from(DRIVER_DOCS_BUCKET).upload(path, body, { contentType: pdf ? 'application/pdf' : 'image/jpeg', upsert: false });
  if (up.error) throw new Error(up.error.message);
  const { data, error } = await client().from('ride_driver_documents').insert({ application_id: applicationId, kind, path }).select(DOC_COLS).single();
  if (error) {
    await client().storage.from(DRIVER_DOCS_BUCKET).remove([path]);
    throw pilotError(error);
  }
  return data as DriverDocument;
}

/** Save the driver's DuitNow QR (already checked with utils/duitnow). Sends the application back to review. */
export async function saveDuitNow(applicationId: string, payload: string | null, name: string | null, slot: 'bank' | 'ewallet' = 'bank'): Promise<DriverApplication> {
  const row = slot === 'bank' ? { duitnow_payload: payload, duitnow_name: name } : { ewallet_payload: payload, ewallet_name: name };
  const { data, error } = await client().from('ride_driver_applications').update(row).eq('id', applicationId).select(COLS).single();
  if (error) throw pilotError(error);
  return data as DriverApplication;
}

export async function deleteDriverDoc(doc: DriverDocument): Promise<void> {
  const { error } = await client().from('ride_driver_documents').delete().eq('id', doc.id);
  if (error) throw pilotError(error);
  await client().storage.from(DRIVER_DOCS_BUCKET).remove([doc.path]);
}

/** Withdraw: documents (files and rows) and the application are deleted. */
export async function withdrawApplication(application: DriverApplication, docs: DriverDocument[]): Promise<void> {
  if (docs.length) await client().storage.from(DRIVER_DOCS_BUCKET).remove(docs.map((d) => d.path));
  const { error } = await client().from('ride_driver_applications').delete().eq('id', application.id);
  if (error) throw pilotError(error);
}

export async function driverDocUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await client().storage.from(DRIVER_DOCS_BUCKET).createSignedUrls(paths, 600);
  if (error || !data) return {};
  return Object.fromEntries(data.flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl] as const] : [])));
}

/* ─── admin ─── */
export interface ApplicationWithDocs extends DriverApplication {
  documents: DriverDocument[];
}
export interface AdminPilot {
  live: boolean;
  enforce_pickup_zones: boolean;
  max_drivers: number;
  approved_drivers: number;
  updated_at: string;
  zones: (PilotZone & { active: boolean; sort: number })[];
  pickup_points: (Omit<PickupPoint, 'lat' | 'lng'> & { latitude: number; longitude: number; active: boolean; sort: number })[];
}

export async function fetchApplicationsForReview(): Promise<ApplicationWithDocs[]> {
  const { data, error } = await client()
    .from('ride_driver_applications')
    .select(`${COLS},documents:ride_driver_documents(${DOC_COLS})`)
    .order('updated_at', { ascending: false })
    .limit(300);
  if (error) throw pilotError(error);
  return (data ?? []) as ApplicationWithDocs[];
}

export async function reviewDriver(id: string, decision: 'approved' | 'needs_info' | 'rejected' | 'suspended', note?: string): Promise<void> {
  const { error } = await client().rpc('admin_review_driver', { p_id: id, p_decision: decision, p_note: note ?? null });
  if (error) throw pilotError(error);
  adminChanged();
}

export async function fetchAdminPilot(): Promise<AdminPilot> {
  const { data, error } = await client().rpc('admin_ride_pilot');
  if (error) throw pilotError(error);
  return data as AdminPilot;
}

export async function setPilotSettings(p: { live?: boolean; enforce?: boolean; max?: number }): Promise<void> {
  const { error } = await client().rpc('admin_set_ride_settings', { p_live: p.live ?? null, p_enforce: p.enforce ?? null, p_max: p.max ?? null });
  if (error) throw pilotError(error);
  pilotCache = null;
}

export async function saveZone(z: { id: string; name_ms: string; name_en: string; polygon: [number, number][]; active: boolean; sort: number }): Promise<void> {
  const { error } = await client().rpc('admin_save_ride_zone', { p_id: z.id, p_name_ms: z.name_ms, p_name_en: z.name_en, p_polygon: z.polygon, p_active: z.active, p_sort: z.sort });
  if (error) throw pilotError(error);
  pilotCache = null;
}

export async function savePickupPoint(p: { id: string | null; zone_id: string; name_ms: string; name_en: string; note_ms: string; note_en: string; lat: number; lng: number; active: boolean; sort: number }): Promise<void> {
  const { error } = await client().rpc('admin_save_pickup_point', {
    p_id: p.id, p_zone: p.zone_id, p_name_ms: p.name_ms, p_name_en: p.name_en, p_note_ms: p.note_ms, p_note_en: p.note_en, p_lat: p.lat, p_lng: p.lng, p_active: p.active, p_sort: p.sort,
  });
  if (error) throw pilotError(error);
  pilotCache = null;
}

export async function deletePickupPoint(id: string): Promise<void> {
  const { error } = await client().rpc('admin_delete_pickup_point', { p_id: id });
  if (error) throw pilotError(error);
  pilotCache = null;
}

/* ─── R4: commission owed by drivers (admin) ─── */
export interface DriverCommission {
  application_id: string;
  full_name: string;
  plate: string;
  phone: string;
  owed: number;
  owed_trips: number;
  gross: number;
  last_settled_at: string | null;
}
export async function fetchCommissions(): Promise<DriverCommission[]> {
  const { data, error } = await client().rpc('admin_ride_commissions');
  if (error) throw pilotError(error);
  return (data ?? []) as DriverCommission[];
}
export async function settleCommission(applicationId: string, note?: string): Promise<number> {
  const { data, error } = await client().rpc('admin_settle_commission', { p_application: applicationId, p_note: note ?? null });
  if (error) throw pilotError(error);
  return Number(data);
}

/* ─── R5/R6: incidents and live operations (admin) ─── */
export interface RideIncident {
  id: string;
  trip_id: string | null;
  reporter_role: 'passenger' | 'driver';
  kind: 'sos' | 'safety' | 'harassment' | 'accident' | 'vehicle' | 'payment' | 'other';
  note: string | null;
  latitude: number | null;
  longitude: number | null;
  driver_name: string | null;
  driver_phone: string | null;
  vehicle: string | null;
  plate: string | null;
  pickup_name: string | null;
  dest_name: string | null;
  status: 'open' | 'handled';
  admin_note: string | null;
  handled_at: string | null;
  created_at: string;
}
export interface LiveDriver {
  application_id: string | null;
  name: string;
  phone: string | null;
  approved: boolean;
  vehicle: string;
  plate: string;
  category: string | null;
  lat: number | null;
  lng: number | null;
  position_at: string | null;
  busy: boolean;
}
export interface LiveTrip {
  id: string;
  status: 'requested' | 'accepted' | 'arrived' | 'in_trip';
  service_type: string;
  category: string | null;
  pickup_name: string | null;
  pickup_lat: number;
  pickup_lng: number;
  dest_name: string | null;
  fare: number | null;
  created_at: string;
  scheduled_at: string | null;
  driver_name: string | null;
  driver_plate: string | null;
  offered_to: string | null;
  offer_expires_at: string | null;
}
export interface RideLive {
  drivers: LiveDriver[];
  trips: LiveTrip[];
  incidents_open: number;
}
export async function fetchIncidents(): Promise<RideIncident[]> {
  const { data, error } = await client().rpc('admin_ride_incidents');
  if (error) throw pilotError(error);
  return (data ?? []) as RideIncident[];
}
export async function handleIncident(id: string, note: string): Promise<void> {
  const { error } = await client().rpc('admin_handle_incident', { p_id: id, p_note: note });
  if (error) throw pilotError(error);
  adminChanged();
}
export async function fetchRideLive(): Promise<RideLive> {
  const { data, error } = await client().rpc('admin_ride_live');
  if (error) throw pilotError(error);
  return data as RideLive;
}
export async function assignTrip(tripId: string, applicationId: string): Promise<void> {
  const { error } = await client().rpc('admin_assign_trip', { p_trip: tripId, p_application: applicationId });
  if (error) throw new Error(error.hint === 'busy' ? 'Pemandu sedang dalam perjalanan lain.' : error.hint === 'offline' ? 'Pemandu offline.' : error.hint === 'closed' ? 'Tempahan sudah tidak menunggu.' : error.message);
}
export async function forceDriverOffline(applicationId: string): Promise<void> {
  const { error } = await client().rpc('admin_driver_offline', { p_application: applicationId });
  if (error) throw pilotError(error);
}
