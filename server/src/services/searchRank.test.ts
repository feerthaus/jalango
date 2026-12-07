import { describe, expect, it } from 'vitest';
import type { Place } from '../types.js';
import { coverage, rankByMatch, withoutFacility } from './mapbox.js';

const p = (name: string, address: string): Place => ({ id: name, name, address, coordinates: { lat: 3, lng: 101.5 }, kind: 'poi', source: 'mapbox' });

describe('ranking a search no place fully matches', () => {
  // What jalango.my returned for "Park and ride ktm rawang" (7 Dec 2026), plus the station found by the "ktm rawang" variant
  const found = [
    p('Park and Ride', '47, Jalan Budiman 26/17a, Kuala Lumpur, 56000, Malaysia'),
    p('KTM/LRT Subang Jaya Park&Ride', 'Jalan SS 16/1, Subang Jaya, 47500, Malaysia'),
    p('Park and Ride Klang', 'Jalan Raya Timur, Klang, 41000, Malaysia'),
    p('Park & Ride KTM Seremban', '155C, Seremban, 70000, Malaysia'),
    p('Rawang', 'Selangor, Malaysia'),
    p('Rawang Park', '42, Jalan 2c, Rawang, 48000, Malaysia'),
    p('Stesen KTMB Rawang', 'Rawang, 48000, Malaysia'),
  ];

  it('puts places in the named town first, the station on top', () => {
    const names = rankByMatch(found, 'Park and ride ktm rawang').map((x) => x.name);
    expect(names[0]).toBe('Stesen KTMB Rawang');
    expect(names.slice(0, 3)).toEqual(expect.arrayContaining(['Rawang Park', 'Rawang']));
    expect(names.indexOf('Park and Ride')).toBeGreaterThan(names.indexOf('Rawang'));
  });

  it('a place holding every word still comes first', () => {
    const exact = p('Park & Ride KTM Rawang', 'Rawang, 48000');
    expect(rankByMatch([...found, exact], 'park ride ktm rawang')[0].name).toBe('Park & Ride KTM Rawang');
  });

  it('weights a place name over kinds of place', () => {
    expect(coverage(p('Rawang', 'Selangor'), 'park and ride rawang')).toBeGreaterThan(coverage(p('Park and Ride', 'Kuala Lumpur'), 'park and ride rawang'));
  });
});

describe('facility words', () => {
  it('drops them to look for the place itself', () => {
    expect(withoutFacility('Park and ride ktm rawang')).toBe('ktm rawang');
    expect(withoutFacility('park & ride MRT Kajang')).toBe('MRT Kajang');
    expect(withoutFacility('parking KLCC')).toBe('KLCC');
    expect(withoutFacility('ktm rawang')).toBeNull();
    expect(withoutFacility('park and ride')).toBeNull();
  });
});
