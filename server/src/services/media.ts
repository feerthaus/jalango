import { supabaseAdmin } from '../lib/supabaseAdmin.js';

/**
 * Public photos through the API (P0 privacy fix). The browser asks for a photo
 * by its own id; the server checks with the database that it is approved and
 * still published (public.media_public_path, service role only), then streams
 * the image from the private bucket. No storage path (which can hold an
 * account id), signed URL or redirect ever reaches the browser.
 */

export type MediaKind = 'listing-photo' | 'accident-photo';

const BUCKET: Record<MediaKind, string> = { 'listing-photo': 'listing-photos', 'accident-photo': 'accident-photos' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/webp']);
/** Buckets take at most 3 MB per file */
export const MAX_BYTES = 3 * 1024 * 1024;

export type MediaResult = { ok: true; type: string; body: Buffer } | { ok: false };

export const isMediaKind = (k: string): k is MediaKind => k === 'listing-photo' || k === 'accident-photo';
export const isUuid = (id: string) => UUID.test(id);

/** The image, or { ok: false } for every reason (not found, not approved, withdrawn, error): callers answer 404. */
export async function loadPublicMedia(kind: MediaKind, id: string): Promise<MediaResult> {
  if (!supabaseAdmin || !isUuid(id)) return { ok: false };
  const { data: path, error } = await supabaseAdmin.rpc('media_public_path', { p_kind: kind, p_id: id });
  if (error || typeof path !== 'string' || !path) return { ok: false };
  const { data: blob, error: dlError } = await supabaseAdmin.storage.from(BUCKET[kind]).download(path);
  if (dlError || !blob) return { ok: false };
  const type = (blob.type || '').split(';')[0].trim();
  if (!IMAGE_TYPES.has(type) || blob.size > MAX_BYTES) return { ok: false };
  return { ok: true, type, body: Buffer.from(await blob.arrayBuffer()) };
}
