import { describe, expect, it } from 'vitest';
import { quoteLeg, quoteSchema, quoteToll } from './ride.js';

const KL = { lat: 3.134, lng: 101.686 };
const KLIA = { lat: 2.745, lng: 101.707 };

describe('quoteSchema', () => {
  it('needs a destination for airport and point-to-point', () => {
    expect(quoteSchema.safeParse({ service_type: 'p2p', pickup: KL }).success).toBe(false);
    expect(quoteSchema.safeParse({ service_type: 'airport', pickup: KL, dest: KLIA }).success).toBe(true);
  });
  it('needs 2 stops for multi-stop and hours + a stop for hourly', () => {
    expect(quoteSchema.safeParse({ service_type: 'multi', pickup: KL, stops: [KLIA] }).success).toBe(false);
    expect(quoteSchema.safeParse({ service_type: 'multi', pickup: KL, stops: [KLIA, KL] }).success).toBe(true);
    expect(quoteSchema.safeParse({ service_type: 'hourly', pickup: KL, stops: [KLIA] }).success).toBe(false);
    expect(quoteSchema.safeParse({ service_type: 'hourly', pickup: KL, stops: [KLIA], hours: 6 }).success).toBe(true);
  });
  it('only takes points in Malaysia, at most 10 stops, and never a distance from the phone', () => {
    expect(quoteSchema.safeParse({ service_type: 'p2p', pickup: { lat: 51.5, lng: -0.1 }, dest: KLIA }).success).toBe(false);
    expect(quoteSchema.safeParse({ service_type: 'multi', pickup: KL, stops: Array(11).fill(KL) }).success).toBe(false);
    const parsed = quoteSchema.parse({ service_type: 'p2p', pickup: KL, dest: KLIA, distance_m: 0, duration_s: 0 });
    expect(parsed).not.toHaveProperty('distance_m');
    expect(parsed).not.toHaveProperty('duration_s');
  });
});

describe('quoteLeg', () => {
  it('routes pickup → destination, multi-stop through its stops, hourly not at all', () => {
    expect(quoteLeg(quoteSchema.parse({ service_type: 'p2p', pickup: KL, dest: KLIA }))).toEqual({ from: KL, to: KLIA, via: [] });
    const a = { lat: 3.2, lng: 101.7 };
    expect(quoteLeg(quoteSchema.parse({ service_type: 'multi', pickup: KL, stops: [a, KLIA] }))).toEqual({ from: KL, to: KLIA, via: [a] });
    expect(quoteLeg(quoteSchema.parse({ service_type: 'hourly', pickup: KL, stops: [a], hours: 4 }))).toBeNull();
  });
});

describe('quoteToll', () => {
  it('no tolls → 0, exact', () => expect(quoteToll({ hasTolls: false, distanceMeters: 50_000 })).toEqual({ amount: 0, exact: true }));
  it('official fare when known', () => expect(quoteToll({ hasTolls: true, tollFare: 12.87, distanceMeters: 50_000 })).toEqual({ amount: 12.87, exact: true }));
  it('otherwise the middle of the estimate, marked as an estimate', () => {
    // 50 km on toll roads: RM5–7 → RM6
    expect(quoteToll({ hasTolls: true, tollMeters: 50_000, distanceMeters: 60_000 })).toEqual({ amount: 6, exact: false });
  });
});
