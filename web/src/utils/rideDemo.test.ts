import { describe, expect, it } from 'vitest';
import { haversineMeters } from './geo';
import { buildTrack, fareQuote, nearbyStart, playbackMs, pointAt, tourQuote } from './rideDemo';

describe('fareQuote (demo model)', () => {
  it('base + per km + per minute, as a ±7% range in 50 sen steps', () => {
    // 10 km, 20 min: 3 + 8 + 4 = RM15 → 13.95–16.05 → 14.00–16.00
    expect(fareQuote(10_000, 1200)).toEqual({ min: 14, max: 16 });
  });
  it('has a minimum fare', () => {
    expect(fareQuote(500, 60)).toEqual({ min: 5.5, max: 6.5 });
  });
  it('XL costs 1.4× car', () => {
    expect(fareQuote(10_000, 1200, 'xl')).toEqual({ min: 19.5, max: 22.5 });
  });
});

describe('track playback', () => {
  const track = buildTrack([
    [101.0, 3.0],
    [101.0, 3.01],
    [101.01, 3.01],
  ]);
  it('measures the track', () => {
    expect(track.total).toBeGreaterThan(2100);
    expect(track.total).toBeLessThan(2250);
  });
  it('starts at the start, ends at the end, and faces the way it drives', () => {
    expect(pointAt(track, 0).at).toEqual({ lng: 101.0, lat: 3.0 });
    expect(pointAt(track, 1).at.lng).toBeCloseTo(101.01, 6);
    expect(pointAt(track, 0.25).bearing).toBeCloseTo(0, 0); // north on the first leg
    expect(pointAt(track, 0.75).bearing).toBeCloseTo(90, 0); // east on the second
  });
  it('clamps outside 0–1', () => {
    expect(pointAt(track, -1).at).toEqual(pointAt(track, 0).at);
    expect(pointAt(track, 2).at).toEqual(pointAt(track, 1).at);
  });
});

describe('nearbyStart / playbackMs', () => {
  it('puts the demo driver ~1.2 km away', () => {
    const p = { lat: 3.1, lng: 101.6 };
    expect(haversineMeters(p, nearbyStart(p))).toBeGreaterThan(1150);
    expect(haversineMeters(p, nearbyStart(p))).toBeLessThan(1250);
  });
  it('plays 10–30 s', () => {
    expect(playbackMs(60)).toBe(10_000);
    expect(playbackMs(1200)).toBe(18_000);
    expect(playbackMs(5000)).toBe(30_000);
  });
});

describe('tourQuote', () => {
  it('is hours × the hourly demo rate', () => {
    expect(tourQuote(6, 'car')).toEqual({ min: 240, max: 240 });
    expect(tourQuote(4, 'xl')).toEqual({ min: 220, max: 220 });
  });
});
