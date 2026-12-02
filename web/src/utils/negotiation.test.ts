import { describe, expect, it } from 'vitest';
import { clampOffer, fareSplit, hintMessage, roundsLeft, secondsLeft, stepOffer } from './negotiation';

const B = { floor: 70, ceiling: 150, roundTo: 0.5 };

describe('offers', () => {
  it('round to the step and stay within the bounds', () => {
    expect(clampOffer(85.3, B)).toBe(85.5);
    expect(clampOffer(10, B)).toBe(70);
    expect(clampOffer(999, B)).toBe(150);
  });
  it('−/+ move by RM1 and stop at the bounds', () => {
    expect(stepOffer(85, -1, B)).toBe(84);
    expect(stepOffer(70, -1, B)).toBe(70);
    expect(stepOffer(149.5, 1, B)).toBe(150);
    expect(stepOffer(20, 1, { floor: 10, ceiling: 50, roundTo: 5 })).toBe(25);
  });
});

describe('fareSplit', () => {
  it('9% of RM90 = RM8.10; tolls are passed through, not commissioned', () => {
    expect(fareSplit(90, 12.5, 0.09)).toEqual({ commission: 8.1, driverNet: 81.9, driverTotal: 94.4, passengerTotal: 102.5 });
  });
  it('uses the server’s stored values when there are some', () => {
    expect(fareSplit(90, 0, 0.09, { commission: 8, driverNet: 82 })).toMatchObject({ commission: 8, driverNet: 82, passengerTotal: 90 });
  });
});

describe('timers and rounds', () => {
  it('seconds left never go negative', () => {
    expect(secondsLeft('2026-12-02T10:00:30Z', Date.parse('2026-12-02T10:00:00Z'))).toBe(30);
    expect(secondsLeft('2026-12-02T09:59:00Z', Date.parse('2026-12-02T10:00:00Z'))).toBe(0);
    expect(secondsLeft(null)).toBe(0);
  });
  it('rounds left after the current offer', () => {
    expect(roundsLeft(1, 4)).toBe(3);
    expect(roundsLeft(4, 4)).toBe(0);
  });
});

describe('hintMessage', () => {
  it('explains known server hints in both languages', () => {
    expect(hintMessage('max_rounds')).toMatchObject({ ms: expect.any(String), en: expect.any(String) });
    expect(hintMessage('nope')).toBeNull();
    expect(hintMessage(undefined)).toBeNull();
  });
});
