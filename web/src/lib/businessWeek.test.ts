import { describe, expect, it } from 'vitest';
import { contacts, isEmptyWeek, parseBusinessWeek, pctChange, seen, trend } from './businessWeek';

describe('businessWeek', () => {
  it('parses server JSON with string numbers', () => {
    const w = parseBusinessWeek({ this_week: { views: '5', whatsapp: 2, calls: '1', directions: 0, searches: 30, pins: 4 }, last_week: { views: 3 } });
    expect(w?.thisWeek).toEqual({ views: 5, whatsapp: 2, calls: 1, directions: 0, searches: 30, pins: 4 });
    expect(w?.lastWeek).toEqual({ views: 3, whatsapp: 0, calls: 0, directions: 0, searches: 0, pins: 0 });
    expect(seen(w!.thisWeek)).toBe(39);
    expect(contacts(w!.thisWeek)).toBe(3);
  });
  it('returns null when the business has no listings', () => {
    expect(parseBusinessWeek(null)).toBeNull();
  });
  it('gives a direction and percentage against last week', () => {
    expect(trend(10, 5)).toBe('up');
    expect(trend(2, 5)).toBe('down');
    expect(trend(3, 3)).toBe('same');
    expect(trend(4, 0)).toBe('new');
    expect(pctChange(15, 10)).toBe(50);
    expect(pctChange(5, 10)).toBe(-50);
    expect(pctChange(5, 0)).toBeNull();
  });
  it('knows an empty fortnight', () => {
    expect(isEmptyWeek(parseBusinessWeek({})!)).toBe(true);
    expect(isEmptyWeek(parseBusinessWeek({ last_week: { pins: 1 } })!)).toBe(false);
  });
});
