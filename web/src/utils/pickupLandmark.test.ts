import { describe, expect, it } from 'vitest';
import { landmarkDistance, nearestLandmark, streetLabel, landmarkCandidates } from './pickupLandmark';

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

describe('landmarkCandidates (pickup "my location")', () => {
  const from = { lat: 2.8, lng: 101.5 };
  const at = (m: number) => ({ lat: 2.8 + m / 111_320, lng: 101.5 });
  it('puts the restaurant the passenger is in first', () => {
    const r = landmarkCandidates(
      [
        { kind: 'shop', places: [{ name: '7-Eleven Banting', coordinates: at(120) }] },
        { kind: 'food', places: [{ name: 'Vicmoro Restaurant', coordinates: at(15) }] },
      ],
      from,
    );
    expect(r.map((l) => l.name)).toEqual(['Vicmoro Restaurant', '7-Eleven Banting']);
    expect(r[0].meters).toBe(15);
  });
  it('prefers a shop over a slightly closer restaurant when neither is right here', () => {
    const r = landmarkCandidates(
      [
        { kind: 'food', places: [{ name: 'Kedai Makan A', coordinates: at(100) }] },
        { kind: 'shop', places: [{ name: 'KK Mart', coordinates: at(130) }] },
      ],
      from,
    );
    expect(r[0].name).toBe('KK Mart');
  });
  it('drops far, nameless and repeated places, and limits the list', () => {
    const r = landmarkCandidates(
      [
        { kind: 'food', places: [{ name: 'Jauh', coordinates: at(400) }, { name: ' ', coordinates: at(10) }, { name: 'Kafe B', coordinates: at(60) }, { name: 'kafe b', coordinates: at(90) }] },
        { kind: 'petrol', places: [{ name: 'Petronas', coordinates: at(200) }] },
      ],
      from,
      4,
    );
    expect(r.map((l) => l.name)).toEqual(['Kafe B', 'Petronas']);
    expect(landmarkCandidates([], from)).toEqual([]);
  });
});
