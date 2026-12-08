import { describe, expect, it } from 'vitest';
import { stateAt } from './malaysiaState';

describe('stateAt', () => {
  it('names the state of well-known places', () => {
    expect(stateAt({ lat: 3.158, lng: 101.712 })).toBe('kl'); // KLCC
    expect(stateAt({ lat: 3.073, lng: 101.518 })).toBe('selangor'); // Shah Alam
    expect(stateAt({ lat: 2.926, lng: 101.696 })).toBe('putrajaya');
    expect(stateAt({ lat: 2.522, lng: 101.796 })).toBe('ns'); // Port Dickson
    // Sepang border (owner, Dis 2026: a Putrajaya warning shown on Jalan Labohan Dagang)
    expect(stateAt({ lat: 2.806, lng: 101.755 })).toBe('selangor'); // Jalan Labohan Dagang
    expect(stateAt({ lat: 2.83, lng: 101.72 })).toBe('selangor'); // Salak Tinggi
    expect(stateAt({ lat: 2.745, lng: 101.709 })).toBe('selangor'); // KLIA
    expect(stateAt({ lat: 2.822, lng: 101.796 })).toBe('ns'); // Nilai
    expect(stateAt({ lat: 2.936, lng: 101.694 })).toBe('putrajaya'); // Presint 1
    expect(stateAt({ lat: 2.958, lng: 101.715 })).toBe('putrajaya'); // Presint 11
    expect(stateAt({ lat: 6.125, lng: 102.238 })).toBe('kelantan'); // Kota Bharu
    expect(stateAt({ lat: 5.329, lng: 103.137 })).toBe('terengganu');
    expect(stateAt({ lat: 1.465, lng: 103.758 })).toBe('johor'); // JB Sentral
    expect(stateAt({ lat: 5.98, lng: 116.07 })).toBe('sabah');
    expect(stateAt({ lat: 1.55, lng: 110.35 })).toBe('sarawak');
    expect(stateAt({ lat: 5.414, lng: 100.329 })).toBe('penang');
  });
  it('is null far outside Malaysia', () => {
    expect(stateAt({ lat: 13.75, lng: 100.5 })).toBeNull(); // Bangkok
  });
});
