import { describe, expect, it } from 'vitest';
import type { VehicleCategory } from './rideDemo';
import { airportAt, fitsParty, groupCategories, recentDestinations, recommendCategory } from './ridePlanner';

const cat = (code: string, seats: number, luggage: number, features: string[] = [], sort = 10): VehicleCategory => ({
  code,
  name_ms: code,
  name_en: code,
  seats,
  luggage,
  features,
  base: 3,
  per_km: 1,
  per_min: 0.2,
  per_hour: 40,
  min_fare: 6,
  sort,
});
const CATS = [cat('sedan', 4, 2, [], 10), cat('mpv', 6, 4, [], 20), cat('van10', 10, 8, [], 30), cat('premium', 4, 3, ['premium'], 40), cat('wheelchair', 4, 2, ['wheelchair'], 50)];

describe('airportAt', () => {
  it('finds KLIA from a search result named like an airport', () => {
    expect(airportAt({ lat: 2.7448, lng: 101.7074, name: 'Lapangan Terbang Antarabangsa Kuala Lumpur' })?.code).toBe('KUL1');
    expect(airportAt({ lat: 2.7431, lng: 101.6858, name: 'KLIA2' })?.code).toBe('KUL2');
  });
  it('a point right at a terminal counts, whatever its name', () => {
    expect(airportAt({ lat: 2.7527, lng: 101.7055, name: 'Lokasi anda' })?.code).toBe('KUL1');
  });
  it('does not mistake nearby hotels or towns for the airport', () => {
    expect(airportAt({ lat: 3.1421, lng: 101.5560, name: 'Hotel Subang Jaya' })).toBeNull();
    expect(airportAt({ lat: 3.1579, lng: 101.7116, name: 'Suria KLCC' })).toBeNull();
  });
});

describe('vehicle choices', () => {
  it('groups by features: Sedan/MPV/Van first, Premium under more, OKU behind accessibility', () => {
    const g = groupCategories(CATS);
    expect(g.primary.map((c) => c.code)).toEqual(['sedan', 'mpv', 'van10']);
    expect(g.more.map((c) => c.code)).toEqual(['premium']);
    expect(g.accessible.map((c) => c.code)).toEqual(['wheelchair']);
  });
  it('recommends the smallest vehicle that fits the party', () => {
    const { primary } = groupCategories(CATS);
    expect(recommendCategory(primary, 1, 0)?.code).toBe('sedan');
    expect(recommendCategory(primary, 2, 3)?.code).toBe('mpv');
    expect(recommendCategory(primary, 7, 2)?.code).toBe('van10');
    expect(recommendCategory(primary, 14, 2)?.code).toBe('van10');
    expect(recommendCategory([], 1, 0)).toBeNull();
  });
  it('fitsParty checks seats and bags', () => {
    expect(fitsParty({ seats: 4, luggage: 2 }, 4, 2)).toBe(true);
    expect(fitsParty({ seats: 4, luggage: 2 }, 5, 0)).toBe(false);
    expect(fitsParty({ seats: 4, luggage: 2 }, 1, 3)).toBe(false);
  });
});

describe('recentDestinations', () => {
  it('newest first, no repeats or blanks, at most 4', () => {
    const rows = ['KLCC', 'TRX', 'klcc', null, ' ', 'KLIA Terminal 1', 'Batu Caves', 'Genting'].map((dest_name) => ({ dest_name }));
    expect(recentDestinations(rows)).toEqual(['KLCC', 'TRX', 'KLIA Terminal 1', 'Batu Caves']);
  });
});
