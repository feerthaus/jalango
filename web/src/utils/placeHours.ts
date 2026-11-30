import type { OpenPeriod } from '@/types';
import { myNow } from './openingHours';

/**
 * "Buka / Tutup" for a place from its weekly periods (Mapbox: day 0 = Sunday,
 * checked against banks open only 1–5). Works in minutes of the week, so a
 * period that closes after midnight (or on the next day) is handled.
 */
const WEEK = 7 * 1440;
const toMin = (day: number, hhmm: string) => day * 1440 + Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2, 4));

export type PlaceOpenState =
  | { kind: 'always' }
  | { kind: 'open'; closesAt: number; closesInMin: number }
  | { kind: 'closed'; opensAt: number; opensInMin: number };

/** Week-minute of "now" in Malaysia. */
export function weekMinute(at: Date = new Date()): number {
  const { day, min } = myNow(at);
  return day * 1440 + min;
}

export function placeOpenState(periods: OpenPeriod[] | undefined, at: Date = new Date()): PlaceOpenState | null {
  if (!periods?.length) return null;
  const now = weekMinute(at);
  const spans = periods.map((p) => {
    const start = toMin(p.open.day, p.open.time);
    let end = toMin(p.close.day, p.close.time);
    if (end <= start) end += WEEK;
    return { start, end };
  });
  const covered = spans.reduce((n, s) => n + (s.end - s.start), 0);
  if (covered >= WEEK - 7) return { kind: 'always' };
  // a span may be "last week's" (started before Sunday 00:00 and still running)
  for (const s of spans) {
    for (const shift of [0, -WEEK]) {
      if (now >= s.start + shift && now < s.end + shift) {
        // merge back-to-back spans (e.g. 0000–2359 then 0000 next day)
        let end = s.end + shift;
        for (let guard = 0; guard < 14; guard++) {
          const next = spans.find((x) => [0, WEEK, -WEEK].some((k) => Math.abs(x.start + k - end) <= 1));
          if (!next) break;
          const k = [0, WEEK, -WEEK].find((kk) => Math.abs(next.start + kk - end) <= 1)!;
          if (next.end + k <= end) break;
          end = next.end + k;
        }
        return { kind: 'open', closesAt: ((end % WEEK) + WEEK) % WEEK, closesInMin: end - now };
      }
    }
  }
  let best = Infinity;
  for (const s of spans) {
    const d = (((s.start - now) % WEEK) + WEEK) % WEEK;
    if (d < best) best = d;
  }
  return { kind: 'closed', opensAt: (now + best) % WEEK, opensInMin: best };
}

const DAYS_MS = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
const DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "10:30 PM", "8:00 AM"; with the day ("Isnin 9:30 AM") when it is not today or tomorrow's early hours. */
export function clockAt(weekMin: number, lang: 'ms' | 'en', withDay: boolean): string {
  const day = Math.floor(weekMin / 1440) % 7;
  const m = weekMin % 1440;
  const h24 = Math.floor(m / 60);
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  const time = `${h}:${String(m % 60).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
  return withDay ? `${(lang === 'ms' ? DAYS_MS : DAYS_EN)[day]} ${time}` : time;
}
