import { classifyVisit } from '@/utils/attribution';
import type { Coordinates } from '@/types';
import { stateAt } from '@/utils/malaysiaState';
import { supabase } from './supabase';

const DEVICE_KEY = 'jalango:device-id';
const DAY_KEY = 'jalango:active-day';
const ATTRIBUTION_KEY = 'jalango:attribution-sent';
const NO_STATS_KEY = 'jalango:no-stats';
const SIGNUP_KEY = 'jalango:growth-signup:';
/** Set once this phone has been signed in as an admin: the admin's own phone is never counted */
const ADMIN_DEVICE_KEY = 'jalango:admin-device';
let sending = false;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage blocked */
  }
}

/**
 * The very first page of this visit, read when the app loads (before any page
 * tidies its URL, e.g. the map removing ?tempat= or ?convoy=). A device that
 * already had an ID before growth tracking existed is "known": its first visit
 * was long ago, so no channel is recorded for it.
 */
const LANDING =
  typeof window === 'undefined'
    ? null
    : { search: window.location.search, path: window.location.pathname, referrer: document.referrer, known: read(DEVICE_KEY) !== null };

/** "Jangan kira peranti ini": Profil switch; skips the daily count and growth tracking. */
export function statsOptedOut(): boolean {
  return read(NO_STATS_KEY) === '1' || read(ADMIN_DEVICE_KEY) === '1' || isLikelyBot();
}

/**
 * Search engines, link previews (WhatsApp, Facebook, Telegram…) and test tools
 * run the app like a browser but start with empty storage every time, so each
 * visit would count as a new device. They are never counted.
 */
const BOT_UA = /bot\b|bot\/|crawl|spider|slurp|mediapartners|google-inspectiontool|googleother|lighthouse|chrome-lighthouse|pagespeed|headlesschrome|phantomjs|facebookexternalhit|facebookcatalog|meta-externalagent|whatsapp|telegrambot|twitterbot|linkedinbot|slackbot|discordbot|skypeuripreview|bingpreview|embedly|quora link preview|pinterest|vkshare|w3c_validator|python-requests|curl\/|wget\//i;
export function isLikelyBot(nav: Pick<Navigator, 'userAgent'> & { webdriver?: boolean } | undefined = typeof navigator === 'undefined' ? undefined : navigator): boolean {
  if (!nav) return true;
  return nav.webdriver === true || BOT_UA.test(nav.userAgent ?? '');
}

/** An admin signed in on this phone: stop counting it (daily count and "Sekarang"). */
export function markAdminDevice(): void {
  write(ADMIN_DEVICE_KEY, '1');
}
export function setStatsOptOut(out: boolean) {
  write(NO_STATS_KEY, out ? '1' : null);
  // switched back on by hand: count it again (until an admin signs in on it again)
  if (!out) write(ADMIN_DEVICE_KEY, null);
}

/** Today in Malaysia (YYYY-MM-DD). */
const todayMY = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);

/** This phone's random ID (made here, never linked to an account). Null if storage is blocked. */
export function deviceId(): string | null {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

/**
 * Count this device once a day for the admin statistics. The ID is random,
 * made on this phone, and never linked to an account, IP or location.
 */
export function pingActivity(): void {
  if (!supabase || statsOptedOut()) return;
  recordFirstVisit();
  try {
    const today = todayMY();
    if (sending || localStorage.getItem(DAY_KEY) === today) return;
    sending = true;
    const id = deviceId();
    if (!id) return;
    const installed = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    void supabase.rpc('ping_activity', { p_device: id, p_installed: Boolean(installed) }).then(({ error }) => {
      if (!error) localStorage.setItem(DAY_KEY, today);
      sending = false;
    }, () => {
      sending = false;
    });
  } catch {
    /* private mode / storage blocked: skip */
  }
}

/**
 * Once per new device: where its first visit came from (channel, campaign,
 * referring site, first page). Only for devices first seen now; never again.
 */
function recordFirstVisit(): void {
  if (!supabase || !LANDING || LANDING.known || read(ATTRIBUTION_KEY)) return;
  const id = deviceId();
  if (!id) return;
  const a = classifyVisit({ ...LANDING, ownHost: window.location.host });
  write(ATTRIBUTION_KEY, '1'); // one try: a failure just leaves this device uncounted
  void supabase
    .rpc('record_attribution', { p_device: id, p_source: a.source, p_medium: a.medium, p_campaign: a.campaign, p_ref_domain: a.refDomain, p_landing: a.landing })
    .then(undefined, () => undefined);
}

/**
 * A new account or business: counted once per channel on the server (only if
 * it was created in the last 24 hours). The device ID just picks the channel;
 * no link between device and account is stored.
 */
export function recordConversion(event: 'signup' | 'business_registered', userId?: string): void {
  if (!supabase || statsOptedOut()) return;
  if (event === 'signup' && userId) {
    if (read(SIGNUP_KEY + userId)) return; // asked already on this phone
    write(SIGNUP_KEY + userId, '1');
  }
  void supabase.rpc('record_conversion', { p_device: deviceId(), p_event: event }).then(undefined, () => undefined);
}

/**
 * "Sekarang" (Admin › Statistik): while the app is open it checks in every
 * ~2 minutes as "open" or "navigating", with the same random device ID.
 * No location, account or destination is sent; only the latest state is kept.
 */
type Presence = 'open' | 'navigating';
let presence: Presence = 'open';
let presenceSent: { state: Presence; at: number } | null = null;
export const PRESENCE_EVERY_MS = 120_000;

export function pingPresence(): void {
  if (!supabase || statsOptedOut()) return;
  // A phone that is navigating keeps counting while its timers run; just browsing counts only while shown
  if (presence === 'open' && typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
  const now = Date.now();
  if (presenceSent && presenceSent.state === presence && now - presenceSent.at < PRESENCE_EVERY_MS - 10_000) return;
  const id = deviceId();
  if (!id) return;
  presenceSent = { state: presence, at: now };
  void supabase.rpc('ping_presence', { p_device: id, p_state: presence }).then(
    ({ error }) => {
      if (error) presenceSent = null;
    },
    () => {
      presenceSent = null;
    },
  );
}

/** Navigation started or ended: tell the server straight away. */
export function setNavigatingPresence(on: boolean): void {
  const next: Presence = on ? 'navigating' : 'open';
  if (next === presence) return;
  presence = next;
  pingPresence();
}

/**
 * Admin › Statistik "Navigasi": a navigation started or arrived. Only the event
 * and the destination's state (negeri, worked out here on the phone) are sent:
 * no device ID, account, coordinates or place name.
 */
export function countNavigation(event: 'start' | 'arrive', destination: Coordinates | null | undefined): void {
  if (!supabase || statsOptedOut()) return;
  const state = destination ? stateAt(destination) : null;
  void supabase.rpc('count_nav', { p_event: event, p_state: state ?? 'other' }).then(undefined, () => undefined);
}
