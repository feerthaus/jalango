import { createHash } from 'node:crypto';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { HttpError } from '../lib/errors.js';
import { supabaseAdmin } from '../lib/supabaseAdmin.js';

/** Resolve the signed-in user from the Supabase access token in the Authorization header. */
export async function userFromRequest(req: Request): Promise<{ id: string; email?: string } | null> {
  const header = req.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || !supabaseAdmin) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? undefined };
}

function requireAdminClient() {
  if (!supabaseAdmin) throw new HttpError(503, 'not_configured', 'Accounts are not configured on the server');
  return supabaseAdmin;
}

export const accountRouter = Router();

/**
 * JalanGo Ride pilot: remove the files of the caller's driver application
 * (driver/<application id>/…) from the private bucket. The rows go with the
 * account (cascade); files in Storage don't, so they are removed here first.
 */
export async function removeDriverDocs(admin: NonNullable<typeof supabaseAdmin>, userId: string): Promise<number> {
  const { data: app } = await admin.from('ride_driver_applications').select('id').eq('user_id', userId).maybeSingle();
  if (!app) return 0;
  const folder = `driver/${app.id as string}`;
  const { data: files } = await admin.storage.from('driver-docs').list(folder, { limit: 100 });
  const paths = (files ?? []).map((f) => `${folder}/${f.name}`);
  if (paths.length) {
    const { error } = await admin.storage.from('driver-docs').remove(paths);
    if (error) console.error('[jalango] driver docs cleanup failed', error.message);
  }
  return paths.length;
}

/**
 * Business (operator) verification documents live in the private
 * "operator-docs" bucket under <user id>/…; like driver files they don't go
 * with the account, so they are removed here first (folder listing plus any
 * path recorded in operator_documents).
 */
export async function removeOperatorDocs(admin: NonNullable<typeof supabaseAdmin>, userId: string): Promise<number> {
  const { data: files } = await admin.storage.from('operator-docs').list(userId, { limit: 1000 });
  const { data: rows } = await admin.from('operator_documents').select('path').eq('user_id', userId);
  const paths = [...new Set([...(files ?? []).map((f) => `${userId}/${f.name}`), ...((rows ?? []) as { path: string }[]).map((r) => r.path)])];
  if (paths.length) {
    const { error } = await admin.storage.from('operator-docs').remove(paths);
    if (error) console.error('[jalango] operator docs cleanup failed', error.message);
  }
  return paths.length;
}

/**
 * Permanently delete the caller's account. Deleting the auth user cascades
 * to public.users and every row that references it (reports, votes, trips,
 * shortcuts, places, flags…). Feedback is kept but unlinked. Driver
 * application and business verification files are removed from Storage first.
 */
accountRouter.post('/delete', async (req, res) => {
  const admin = requireAdminClient();
  const user = await userFromRequest(req);
  if (!user) throw new HttpError(401, 'unauthorized', 'Please sign in again to delete your account');
  await removeDriverDocs(admin, user.id).catch((e: Error) => console.error('[jalango] driver docs cleanup failed', e.message));
  await removeOperatorDocs(admin, user.id).catch((e: Error) => console.error('[jalango] operator docs cleanup failed', e.message));
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error('[jalango] account delete failed', error.message);
    throw new HttpError(502, 'delete_failed', 'Could not delete the account. Please try again.');
  }
  res.json({ deleted: true });
});

export const feedbackSchema = z.object({
  category: z.enum(['bug', 'idea', 'map_data', 'other']),
  message: z.string().trim().min(3).max(2000),
  contact: z.string().trim().max(120).optional(),
  page: z.string().trim().max(200).optional(),
  /** random code kept on the sender's device, so a guest can read the reply there (only its hash is stored) */
  replyToken: z.string().regex(/^[A-Za-z0-9_-]{20,100}$/).optional(),
});

export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export const feedbackRouter = Router();

/** In-app feedback; works for guests too (IP rate-limited). */
feedbackRouter.post('/', async (req, res) => {
  const admin = requireAdminClient();
  const body = feedbackSchema.parse(req.body);
  const user = await userFromRequest(req);
  const { error } = await admin.from('feedback').insert({
    user_id: user?.id ?? null,
    category: body.category,
    message: body.message,
    contact: body.contact || user?.email || null,
    page: body.page || null,
    user_agent: (req.get('user-agent') ?? '').slice(0, 300) || null,
    device_token_hash: body.replyToken ? tokenHash(body.replyToken) : null,
  });
  if (error) {
    console.error('[jalango] feedback insert failed', error.message);
    throw new HttpError(502, 'storage_error', 'Could not send feedback');
  }
  res.status(201).json({ ok: true });
});
