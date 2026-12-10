/** "Minggu ini": a business owner's last 7 days against the 7 before. */

export const WEEK_KEYS = ['views', 'whatsapp', 'calls', 'directions', 'searches', 'pins'] as const;
export type WeekKey = (typeof WEEK_KEYS)[number];
export type WeekCounts = Record<WeekKey, number>;
export interface BusinessWeek {
  thisWeek: WeekCounts;
  lastWeek: WeekCounts;
}

const ZERO: WeekCounts = { views: 0, whatsapp: 0, calls: 0, directions: 0, searches: 0, pins: 0 };

/** Server JSON (numbers may come back as strings) → counts; null when the business has no listings. */
export function parseBusinessWeek(raw: unknown): BusinessWeek | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const counts = (v: unknown): WeekCounts => {
    const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
    return Object.fromEntries(WEEK_KEYS.map((k) => [k, Math.max(0, Number(o[k]) || 0)])) as WeekCounts;
  };
  return { thisWeek: counts(r.this_week ?? ZERO), lastWeek: counts(r.last_week ?? ZERO) };
}

/** People who reached out: WhatsApp, calls and directions taps. */
export const contacts = (c: WeekCounts) => c.whatsapp + c.calls + c.directions;
/** Times the business was seen: listing opened, shown in search, pin tapped. */
export const seen = (c: WeekCounts) => c.views + c.searches + c.pins;

export type Trend = 'up' | 'down' | 'same' | 'new';

/** Direction against last week; "new" when last week was zero and this week is not. */
export function trend(cur: number, prev: number): Trend {
  if (cur === prev) return 'same';
  if (prev === 0) return 'new';
  return cur > prev ? 'up' : 'down';
}

/** Percentage change, rounded; null when last week was zero. */
export function pctChange(cur: number, prev: number): number | null {
  return prev === 0 ? null : Math.round(((cur - prev) / prev) * 100);
}

/** Whether there is anything to show at all (both weeks empty → a tip instead). */
export const isEmptyWeek = (w: BusinessWeek) => seen(w.thisWeek) + contacts(w.thisWeek) + seen(w.lastWeek) + contacts(w.lastWeek) === 0;
