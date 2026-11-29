import { adminChanged } from './adminCounts';
import { supabase } from '@/lib/supabase';
import type { AccidentOutcome, AccidentRecord, AccidentVehicle } from '@/types';
import { publicPhotoUrl } from '@/lib/mediaUrl';
import { toReportError, type Bounds } from './reportsService';

/** Base columns: never the author's account id or the photo's storage path (P0 privacy fix). */
const BASE_COLUMNS = 'id,latitude,longitude,occurred_on,time_of_day,vehicles,outcome,note,source,photo_status,upvotes,downvotes,created_at';
/** Read from the view: same rows, plus has_photo and is_mine. */
const VIEW = 'accident_records_public';
const COLUMNS = `${BASE_COLUMNS},has_photo,is_mine`;
export const PHOTO_BUCKET = 'accident-photos';

function client() {
  if (!supabase) throw new Error('Community features are not connected yet.');
  return supabase;
}

export async function fetchAccidentRecords(bounds: Bounds, signal?: AbortSignal): Promise<AccidentRecord[]> {
  let q = client()
    .from(VIEW)
    .select(COLUMNS)
    .eq('status', 'active')
    .gte('latitude', bounds.minLat)
    .lte('latitude', bounds.maxLat)
    .gte('longitude', bounds.minLng)
    .lte('longitude', bounds.maxLng)
    .order('occurred_on', { ascending: false })
    .limit(800);
  if (signal) q = q.abortSignal(signal);
  const { data, error } = await q;
  if (error) throw toReportError(error);
  return (data ?? []) as AccidentRecord[];
}

/**
 * Shrink and re-encode a photo on the phone before upload: max 1280 px, JPEG.
 * Re-encoding through a canvas also drops EXIF (incl. the camera's GPS and time).
 */
export async function preparePhoto(file: File, max = 1280): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read the photo.'))), 'image/jpeg', 0.8));
}

/** Upload to accident/<random>.jpg: the path never holds the account id (the database checks you uploaded it). */
export async function uploadAccidentPhoto(photo: Blob): Promise<string> {
  const path = `accident/${crypto.randomUUID()}.jpg`;
  const { error } = await client().storage.from(PHOTO_BUCKET).upload(path, photo, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

export interface NewAccidentRecord {
  latitude: number;
  longitude: number;
  occurredOn: string;
  timeOfDay: 'day' | 'night' | null;
  vehicles: AccidentVehicle[];
  outcome: AccidentOutcome;
  note: string;
  photoPath: string | null;
}

export async function createAccidentRecord(r: NewAccidentRecord, userId: string): Promise<AccidentRecord> {
  const { data, error } = await client()
    .from('accident_records')
    .insert({
      user_id: userId,
      latitude: r.latitude,
      longitude: r.longitude,
      occurred_on: r.occurredOn,
      time_of_day: r.timeOfDay,
      vehicles: r.vehicles,
      outcome: r.outcome,
      note: r.note.trim() || null,
      photo_path: r.photoPath,
    })
    .select(BASE_COLUMNS)
    .single();
  if (error) throw toReportError(error);
  return { ...(data as Omit<AccidentRecord, 'is_mine' | 'has_photo'>), has_photo: false, is_mine: true };
}

export async function voteAccidentRecord(recordId: string, userId: string, vote: 1 | -1): Promise<void> {
  const { error } = await client().from('accident_record_votes').upsert({ record_id: recordId, user_id: userId, vote }, { onConflict: 'record_id,user_id' });
  if (error) throw toReportError(error);
}

export async function fetchMyAccidentVotes(ids: string[], userId: string): Promise<Record<string, 1 | -1>> {
  if (ids.length === 0) return {};
  const { data, error } = await client().from('accident_record_votes').select('record_id,vote').eq('user_id', userId).in('record_id', ids.slice(0, 100));
  if (error) return {};
  return Object.fromEntries((data ?? []).map((r) => [r.record_id as string, r.vote as 1 | -1]));
}

export async function deleteAccidentRecord(id: string): Promise<void> {
  const { error } = await client().from('accident_records').delete().eq('id', id);
  if (error) throw toReportError(error);
}

/** Sign storage paths the viewer may read (own uploads, or admin). */
async function signPaths(rows: { id: string; path: string }[]): Promise<Record<string, string>> {
  if (rows.length === 0) return {};
  const { data, error } = await client().storage.from(PHOTO_BUCKET).createSignedUrls(rows.map((r) => r.path), 3600);
  if (error || !data) return {};
  const byPath = new Map(data.flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl] as const] : [])));
  return Object.fromEntries(rows.flatMap((r) => (byPath.has(r.path) ? [[r.id, byPath.get(r.path)!] as const] : [])));
}

/**
 * Photo links by record id: approved photos through the API proxy (anyone),
 * your own photo still waiting for review through a short-lived link (you only).
 */
export async function photoUrls(records: Pick<AccidentRecord, 'id' | 'photo_status' | 'has_photo' | 'is_mine'>[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const r of records) if (r.has_photo) out[r.id] = publicPhotoUrl('accident-photo', r.id);
  const own = records.filter((r) => !r.has_photo && r.is_mine && r.photo_status === 'pending').map((r) => r.id);
  if (own.length) {
    const { data } = await client().rpc('my_accident_photo_paths', { p_ids: own });
    Object.assign(out, await signPaths((data ?? []) as { id: string; path: string }[]));
  }
  return out;
}

/* ─── admin ─── */
export async function fetchPendingPhotos(): Promise<AccidentRecord[]> {
  const { data, error } = await client().from(VIEW).select(COLUMNS).eq('photo_status', 'pending').order('created_at').limit(50);
  if (error) throw toReportError(error);
  return (data ?? []) as AccidentRecord[];
}

/** Admin: links to photos waiting for review (paths come from an admin-only function). */
export async function adminPhotoUrls(ids: string[]): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  const { data, error } = await client().rpc('admin_media_paths', { p_kind: 'accident', p_ids: ids });
  if (error) throw toReportError(error);
  return signPaths((data ?? []) as { id: string; path: string }[]);
}

export async function reviewAccidentPhoto(id: string, approve: boolean): Promise<void> {
  const { error } = await client().rpc('review_accident_photo', { p_record: id, p_approve: approve });
  if (error) throw toReportError(error);
  adminChanged();
}
