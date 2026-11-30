import { describe, expect, it } from 'vitest';
import type { OpenPeriod } from '@/types';
import { clockAt, placeOpenState } from './placeHours';

/** A Malaysia-time instant: 2026-11-30 is a Monday. */
const my = (iso: string) => new Date(`${iso}+08:00`);
const daily = (open: string, close: string, days = [0, 1, 2, 3, 4, 5, 6]): OpenPeriod[] =>
  days.map((d) => ({ open: { day: d, time: open }, close: { day: close <= open ? (d + 1) % 7 : d, time: close } }));

describe('placeOpenState', () => {
  it('is null without hours', () => {
    expect(placeOpenState(undefined)).toBeNull();
    expect(placeOpenState([])).toBeNull();
  });

  it('open: closes later today', () => {
    const s = placeOpenState(daily('1100', '2230'), my('2026-11-30T13:00:00'));
    expect(s).toMatchObject({ kind: 'open', closesInMin: 570 });
    expect(clockAt((s as { closesAt: number }).closesAt, 'ms', false)).toBe('10:30 PM');
  });

  it('closed: opens later today', () => {
    expect(placeOpenState(daily('1100', '2230'), my('2026-11-30T09:00:00'))).toMatchObject({ kind: 'closed', opensInMin: 120 });
  });

  it('a bank (Mon–Fri) on Saturday afternoon opens on Monday', () => {
    const s = placeOpenState(daily('0930', '1600', [1, 2, 3, 4, 5]), my('2026-12-05T15:00:00'));
    expect(s?.kind).toBe('closed');
    expect(clockAt((s as { opensAt: number }).opensAt, 'ms', true)).toBe('Isnin 9:30 AM');
  });

  it('a late-night place is still open after midnight', () => {
    const s = placeOpenState(daily('0600', '0100'), my('2026-11-30T00:30:00'));
    expect(s).toMatchObject({ kind: 'open', closesInMin: 30 });
  });

  it('a place open on Saturday night is open on Sunday 00:30 (week wrap)', () => {
    const s = placeOpenState([{ open: { day: 6, time: '1800' }, close: { day: 0, time: '0200' } }], my('2026-11-29T00:30:00'));
    expect(s).toMatchObject({ kind: 'open', closesInMin: 90 });
  });

  it('24 hours every day', () => {
    expect(placeOpenState(daily('0000', '0000'), my('2026-11-30T03:00:00'))).toEqual({ kind: 'always' });
  });
});
