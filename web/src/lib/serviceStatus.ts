import { useEffect, useState } from 'react';

/**
 * Service notice the owner controls without code: edit web/public/status.json.
 *
 *   { "state": "ok" }                         normal (default)
 *   { "state": "notice", "ms": "…", "en": "…" } a dismissible banner (e.g. "JalanGo may stop on 31 Jan")
 *   { "state": "paused", "ms": "…", "en": "…" } a full-screen notice: the service is stopped
 *
 * "down" is never written in the file: it means status.json itself answers 5xx,
 * i.e. the hosting is paused or down while the app is still open on the phone.
 * Every notice offers the "Sokong JalanGo" (DuitNow QR) sheet.
 */
export type ServiceState = 'ok' | 'notice' | 'paused' | 'down';

export interface ServiceStatus {
  state: ServiceState;
  /** owner's own text; the app has a default for each state */
  message?: { ms: string; en: string };
}

export const OK: ServiceStatus = { state: 'ok' };

const clean = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 600) : '');

/** status.json → status. Anything unknown or broken reads as "ok", so a typo never blocks the app. */
export function parseServiceStatus(raw: unknown): ServiceStatus {
  if (!raw || typeof raw !== 'object') return OK;
  const r = raw as Record<string, unknown>;
  const state = r.state === 'notice' || r.state === 'paused' ? r.state : 'ok';
  if (state === 'ok') return OK;
  const ms = clean(r.ms);
  const en = clean(r.en);
  return ms || en ? { state, message: { ms: ms || en, en: en || ms } } : { state };
}

/** What the site says now. A 5xx means the hosting is down; no connection at all is left to the offline banner. */
export async function fetchServiceStatus(signal?: AbortSignal): Promise<ServiceStatus> {
  try {
    const res = await fetch(`/status.json?t=${Date.now()}`, { cache: 'no-store', signal });
    if (res.status >= 500) return { state: 'down' };
    if (!res.ok) return OK;
    return parseServiceStatus(await res.json());
  } catch {
    return OK;
  }
}

const EVERY_MS = 15 * 60_000;

/** Checked on start, every 15 minutes and when the app comes back to the screen. */
export function useServiceStatus(): ServiceStatus {
  const [status, setStatus] = useState<ServiceStatus>(OK);
  useEffect(() => {
    const ctrl = new AbortController();
    const check = () => void fetchServiceStatus(ctrl.signal).then(setStatus);
    check();
    const timer = window.setInterval(check, EVERY_MS);
    const onVisible = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      ctrl.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return status;
}

/** Key for "closed for this visit", so a new message shows again. */
export const dismissKey = (s: ServiceStatus) => `jalango:notice:${s.state}:${s.message?.ms.slice(0, 80) ?? ''}`;
