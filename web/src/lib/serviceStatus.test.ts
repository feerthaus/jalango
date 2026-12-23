import { afterEach, describe, expect, it, vi } from 'vitest';
import { dismissKey, fetchServiceStatus, parseServiceStatus } from './serviceStatus';

describe('parseServiceStatus', () => {
  it('reads the owner file', () => {
    expect(parseServiceStatus({ state: 'ok' })).toEqual({ state: 'ok' });
    expect(parseServiceStatus({ state: 'paused' })).toEqual({ state: 'paused' });
    expect(parseServiceStatus({ state: 'notice', ms: ' JalanGo mungkin berhenti ', en: 'JalanGo may stop' })).toEqual({
      state: 'notice',
      message: { ms: 'JalanGo mungkin berhenti', en: 'JalanGo may stop' },
    });
  });
  it('fills a missing language from the other', () => {
    expect(parseServiceStatus({ state: 'paused', ms: 'Berhenti' }).message).toEqual({ ms: 'Berhenti', en: 'Berhenti' });
  });
  it('treats typos and junk as ok, never as down', () => {
    expect(parseServiceStatus({ state: 'pause' })).toEqual({ state: 'ok' });
    expect(parseServiceStatus({ state: 'down' })).toEqual({ state: 'ok' });
    expect(parseServiceStatus(null)).toEqual({ state: 'ok' });
    expect(parseServiceStatus('paused')).toEqual({ state: 'ok' });
  });
  it('keys a dismissal to the message', () => {
    expect(dismissKey({ state: 'notice', message: { ms: 'A', en: 'A' } })).not.toBe(dismissKey({ state: 'notice', message: { ms: 'B', en: 'B' } }));
  });
});

describe('fetchServiceStatus', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (r: Partial<Response> | Error) =>
    vi.stubGlobal('fetch', vi.fn(() => (r instanceof Error ? Promise.reject(r) : Promise.resolve(r as Response))));

  it('says down when the hosting answers 5xx', async () => {
    stub({ status: 503, ok: false });
    expect(await fetchServiceStatus()).toEqual({ state: 'down' });
  });
  it('says ok when there is no connection or no file', async () => {
    stub(new TypeError('Failed to fetch'));
    expect(await fetchServiceStatus()).toEqual({ state: 'ok' });
    stub({ status: 404, ok: false });
    expect(await fetchServiceStatus()).toEqual({ state: 'ok' });
  });
  it('reads the file', async () => {
    stub({ status: 200, ok: true, json: () => Promise.resolve({ state: 'paused' }) });
    expect(await fetchServiceStatus()).toEqual({ state: 'paused' });
  });
});
