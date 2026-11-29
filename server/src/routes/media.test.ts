import express from 'express';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
const download = vi.hoisted(() => vi.fn());
vi.mock('../lib/supabaseAdmin.js', () => ({ supabaseAdmin: { rpc, storage: { from: () => ({ download }) } } }));

import { mediaRouter } from './media.js';

const PHOTO = '3f1c2b9a-1d2e-4f5a-8b6c-7d8e9f0a1b2c';
const OWNER = '54d4671d-233f-48ae-bf52-dd660f62723c';
const PATH = `${OWNER}/listing/old.jpg`;
const JPEG = new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], { type: 'image/jpeg' });

let base = '';
let server: ReturnType<express.Express['listen']>;
beforeAll(async () => {
  const app = express();
  app.use('/api/media', mediaRouter);
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/media`;
});
afterAll(() => server.close());
beforeEach(() => {
  rpc.mockReset();
  download.mockReset();
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});

const get = async (p: string) => {
  const r = await fetch(`${base}/${p}`, { redirect: 'manual' });
  return { status: r.status, headers: Object.fromEntries(r.headers), body: Buffer.from(await r.arrayBuffer()) };
};
const leaks = (r: { headers: Record<string, string>; body: Buffer }) =>
  [OWNER, PATH, 'listing-photos', '/storage/v1', 'token='].filter((s) => r.body.includes(Buffer.from(s)) || JSON.stringify(r.headers).includes(s));

describe('image proxy (P0 privacy)', () => {
  it('streams an approved photo by id: no redirect, no path, our headers only, cached 1 hour (shared)', async () => {
    rpc.mockResolvedValue({ data: PATH, error: null });
    download.mockResolvedValue({ data: JPEG, error: null });
    const r = await get(`listing-photo/${PHOTO}`);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('image/jpeg');
    expect(r.headers.location).toBeUndefined();
    expect(r.headers.etag).toBeUndefined();
    expect(r.headers['cache-control']).toBe('public, max-age=3600');
    expect(r.headers['netlify-cdn-cache-control']).toBe('public, durable, s-maxage=3600');
    expect(leaks(r)).toEqual([]);
    expect(rpc).toHaveBeenCalledWith('media_public_path', { p_kind: 'listing-photo', p_id: PHOTO });
    expect(download).toHaveBeenCalledWith(PATH);
  });

  it('answers the same uncached 404 for not approved, withdrawn, missing or failing (no enumeration)', async () => {
    const answers = [];
    rpc.mockResolvedValue({ data: null, error: null }); // pending, rejected, paused listing, unknown id
    answers.push(await get(`listing-photo/${PHOTO}`));
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    answers.push(await get(`accident-photo/${PHOTO}`));
    rpc.mockResolvedValue({ data: PATH, error: null });
    download.mockResolvedValue({ data: null, error: { message: 'not found' } });
    answers.push(await get(`listing-photo/${PHOTO}`));
    download.mockResolvedValue({ data: new Blob(['<svg/>'], { type: 'image/svg+xml' }), error: null });
    answers.push(await get(`listing-photo/${PHOTO}`));
    for (const a of answers) {
      expect(a.status).toBe(404);
      expect(a.headers['cache-control']).toBe('no-store');
      expect(a.body.toString()).toBe('Not found');
      expect(leaks(a)).toEqual([]);
    }
  });

  it('never looks up anything for a bad id or kind: storage paths, traversal and other buckets are refused', async () => {
    for (const p of ['listing-photo/abc', `listing-photo/${encodeURIComponent(PATH)}`, `listing-photo/${encodeURIComponent('../../' + PATH)}`, `operator-doc/${PHOTO}`, `listing-photo/${PHOTO.toUpperCase()}x`]) {
      const r = await get(p);
      expect(r.status).toBe(404);
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it('logs the kind and status only: never the path or what the caller typed', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    rpc.mockResolvedValue({ data: null, error: null });
    await get(`listing-photo/${PHOTO}`);
    await get(`listing-photo/${encodeURIComponent(PATH)}`);
    const logged = info.mock.calls.flat().join(' ');
    expect(logged).not.toContain(OWNER);
    expect(logged).not.toContain(PHOTO);
  });
});
