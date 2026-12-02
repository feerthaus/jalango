import type { Msg } from '@/lib/i18n';

/**
 * JalanGo Smart Negotiation (DEMO): display helpers. The server decides every
 * price (recommended fare, bounds, agreed fare, commission); these only help
 * the screens step an offer and explain the numbers.
 */

export interface FareBounds {
  floor: number;
  ceiling: number;
  /** offers are multiples of this (RM) */
  roundTo: number;
}

/** Rounded to the bounds' step and kept inside them. */
export function clampOffer(amount: number, b: FareBounds): number {
  const step = b.roundTo > 0 ? b.roundTo : 0.5;
  const rounded = Math.round(amount / step) * step;
  return Math.round(Math.min(b.ceiling, Math.max(b.floor, rounded)) * 100) / 100;
}

/** The −/+ buttons move by RM1 (or the step, if larger). */
export function stepOffer(amount: number, direction: 1 | -1, b: FareBounds): number {
  return clampOffer(amount + direction * Math.max(1, b.roundTo), b);
}

export interface FareSplit {
  /** JalanGo commission on the agreed fare (tolls excluded) */
  commission: number;
  /** what the driver keeps from the fare */
  driverNet: number;
  /** driver's total incl. tolls passed through */
  driverTotal: number;
  /** passenger pays: agreed fare + tolls */
  passengerTotal: number;
}

/** The breakdown shown on screen; the server's stored values win when present. */
export function fareSplit(agreed: number, toll: number, rate: number, stored?: { commission?: number | null; driverNet?: number | null }): FareSplit {
  const commission = stored?.commission != null ? Number(stored.commission) : Math.round(agreed * rate * 100) / 100;
  const driverNet = stored?.driverNet != null ? Number(stored.driverNet) : Math.round((agreed - commission) * 100) / 100;
  return { commission, driverNet, driverTotal: Math.round((driverNet + toll) * 100) / 100, passengerTotal: Math.round((agreed + toll) * 100) / 100 };
}

/** Seconds left on an offer (never negative). */
export function secondsLeft(expiresAt: string | null | undefined, now = Date.now()): number {
  if (!expiresAt) return 0;
  return Math.max(0, Math.round((Date.parse(expiresAt) - now) / 1000));
}

/** Counter-offers still possible after the current one (the opening offer is round 1). */
export function roundsLeft(currentRound: number, maxRounds: number): number {
  return Math.max(0, maxRounds - currentRound);
}

/** What went wrong, from the server's hint, in the user's language. */
const HINTS: Record<string, Msg> = {
  quote_missing: { ms: 'Sila semak harga semula.', en: 'Please check the price again.' },
  quote_used: { ms: 'Harga ini sudah digunakan. Semak harga semula.', en: 'This price was already used. Check the price again.' },
  quote_expired: { ms: 'Harga sudah tamat tempoh. Semak harga semula.', en: 'The price has expired. Check the price again.' },
  fare_out_of_range: { ms: 'Tawaran di luar had yang dibenarkan.', en: 'The offer is outside the allowed range.' },
  stale: { ms: 'Tawaran itu sudah berubah. Lihat tawaran terkini.', en: 'That offer has changed. See the latest one.' },
  expired: { ms: 'Tawaran sudah tamat masa.', en: 'The offer has expired.' },
  not_your_turn: { ms: 'Tunggu jawapan pihak satu lagi.', en: 'Wait for the other side to answer.' },
  max_rounds: { ms: 'Tiada lagi tawaran balas: terima atau tolak.', en: 'No more counter-offers: accept or reject.' },
  same_amount: { ms: 'Sama dengan tawaran semasa: tekan Terima.', en: 'Same as the current offer: tap Accept.' },
  closed: { ms: 'Tempahan ini sudah tidak terbuka untuk rundingan.', en: 'This booking is no longer open for negotiation.' },
  busy: { ms: 'Pemandu sedang dalam perjalanan lain.', en: 'The driver is on another trip.' },
  rate_limited: { ms: 'Terlalu banyak cubaan. Cuba sebentar lagi.', en: 'Too many attempts. Try again shortly.' },
  fare_locked: { ms: 'Harga yang dipersetujui sudah dikunci.', en: 'The agreed fare is locked.' },
  outside_zone: { ms: 'Buat masa ini, penumpang hanya boleh diambil di KLIA, KLIA2, Cyberjaya dan Putrajaya (rintis). Destinasi boleh di mana-mana.', en: 'For now, pickups are only at KLIA, KLIA2, Cyberjaya and Putrajaya (pilot). You can go anywhere.' },
  too_early: { ms: 'Tunggu 5 minit di titik ambil dahulu.', en: 'Wait 5 minutes at the pickup first.' },
  not_approved: { ms: 'Hanya pemandu rintis yang diluluskan boleh online. Daftar di jalango.my/pemandu.', en: 'Only approved pilot drivers can go online. Apply at jalango.my/pemandu.' },
};
export function hintMessage(hint: string | null | undefined): Msg | null {
  return hint && HINTS[hint] ? HINTS[hint] : null;
}
