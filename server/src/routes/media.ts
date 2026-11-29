import { Router, type Response } from 'express';
import { isMediaKind, isUuid, loadPublicMedia } from '../services/media.js';

export const mediaRouter = Router();

/** One answer for every refusal (missing, not approved, withdrawn, bad id): nothing to tell them apart, never cached. */
function notFound(res: Response) {
  res.status(404).set({ 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' }).send('Not found');
}

/**
 * GET /api/media/listing-photo/:photoId · GET /api/media/accident-photo/:recordId
 * Streams an approved public photo. Approved photos are cached for 1 hour at
 * most (owner's choice B, 29 Nov 2026: speed over withdrawal time), in the
 * browser and in Netlify's shared (durable) cache, so a withdrawn photo stops
 * being served within 1 hour. Refusals are never cached.
 */
mediaRouter.get('/:kind/:id', async (req, res) => {
  const { kind, id } = req.params;
  if (!isMediaKind(kind) || !isUuid(id)) return notFound(res);
  const media = await loadPublicMedia(kind, id).catch(() => ({ ok: false as const }));
  // log the kind and status only: never a path, and never what the caller typed
  if (!media.ok) {
    console.info(`[media] ${kind} 404`);
    return notFound(res);
  }
  // end(), not send(): our headers only (no ETag or other storage-derived headers)
  res.writeHead(200, {
    'Content-Type': media.type,
    'Content-Length': String(media.body.length),
    'Cache-Control': 'public, max-age=3600',
    'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=3600',
    'X-Content-Type-Options': 'nosniff',
    // the web app and the API share a site (same origin in production; localhost ports in development)
    'Cross-Origin-Resource-Policy': 'same-site',
  });
  res.end(media.body);
});
