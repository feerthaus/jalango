import express from 'express';
import serverless from 'serverless-http';
import { describe, expect, it } from 'vitest';
import { BINARY_CONTENT_TYPES } from './serverless.js';

const BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x80, 0xfe, 0x01]);

describe('Netlify Function wrapper', () => {
  it('sends image bytes base64-encoded and intact (image proxy), JSON as text', async () => {
    const app = express();
    app.get('/img', (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': String(BYTES.length) });
      res.end(BYTES);
    });
    app.get('/json', (_req, res) => res.json({ ok: true }));
    const handler = serverless(app, { binary: BINARY_CONTENT_TYPES }) as (e: unknown, c: unknown) => Promise<{ statusCode: number; body: string; isBase64Encoded: boolean }>;
    const event = (path: string) => ({ httpMethod: 'GET', path, headers: {}, queryStringParameters: null, body: null, isBase64Encoded: false });
    const img = await handler(event('/img'), {});
    expect(img.isBase64Encoded).toBe(true);
    expect(Buffer.from(img.body, 'base64').equals(BYTES)).toBe(true);
    const json = await handler(event('/json'), {});
    expect(json.isBase64Encoded).toBe(false);
    expect(JSON.parse(json.body)).toEqual({ ok: true });
  });

  it('without the option the bytes would be corrupted (why the option exists)', async () => {
    const app = express();
    app.get('/img', (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'image/jpeg' });
      res.end(BYTES);
    });
    const handler = serverless(app) as (e: unknown, c: unknown) => Promise<{ body: string; isBase64Encoded: boolean }>;
    const r = await handler({ httpMethod: 'GET', path: '/img', headers: {}, queryStringParameters: null, body: null, isBase64Encoded: false }, {});
    expect(r.isBase64Encoded).toBe(false);
    expect(Buffer.from(r.body).equals(BYTES)).toBe(false);
  });
});
