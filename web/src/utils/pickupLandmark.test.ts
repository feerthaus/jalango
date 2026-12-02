import { describe, expect, it } from 'vitest';
import { landmarkDistance, nearestLandmark, streetLabel } from './pickupLandmark';

const here = { lat: 2.9001, lng: 101.7001 };
const place = (name: string, dLat: number) => ({ name, coordinates: { lat: here.lat + dLat, lng: here.lng } });

describe('nearestLandmark', () => {
  it('picks the closest premises within 300 m', () => {
    expect(nearestLandmark([place('KK Mart', 0.002), place('7-Eleven Taman Langat Murni', 0.0007)], here)).toEqual({ name: '7-Eleven Taman Langat Murni', meters: 78 });
  });
  it('ignores far or nameless places', () => {
    expect(nearestLandmark([place('Petronas', 0.01)], here)).toBeNull();
    expect(nearestLandmark([place('  ', 0.0001)], here)).toBeNull();
    expect(nearestLandmark([], here)).toBeNull();
  });
});

describe('streetLabel', () => {
  it('keeps a real street name', () => expect(streetLabel({ name: 'Jalan TM 3', address: '42700 Banting' })).toBe('Jalan TM 3'));
  it('replaces a bare postcode with the first part of the address', () => {
    expect(streetLabel({ name: '42700', address: 'Jalan Sempadan RTB, 42700 Banting, Selangor' })).toBe('Jalan Sempadan RTB');
    expect(streetLabel({ name: '42700', address: '42700 Banting, Selangor' })).toBe('Selangor');
  });
  it('nothing useful → null', () => {
    expect(streetLabel({ name: '42700', address: '' })).toBeNull();
    expect(streetLabel(null)).toBeNull();
  });
});

describe('landmarkDistance', () => {
  it('rounds to 10 m, at least 10 m', () => {
    expect(landmarkDistance(78)).toBe('80 m');
    expect(landmarkDistance(3)).toBe('10 m');
  });
});
