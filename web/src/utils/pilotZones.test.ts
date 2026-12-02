import { describe, expect, it } from 'vitest';
import { inPolygon, parseLatLng, pickupAllowed, textToPolygon, zoneAt, zoneList, type PilotZone } from './pilotZones';

// the first outlines seeded by the migration
const zones: PilotZone[] = [
  { id: 'klia', name_ms: 'KLIA (Terminal 1)', name_en: 'KLIA (Terminal 1)', polygon: [[2.765, 101.696], [2.765, 101.725], [2.733, 101.725], [2.733, 101.696]] },
  { id: 'klia2', name_ms: 'KLIA2 (Terminal 2)', name_en: 'KLIA2 (Terminal 2)', polygon: [[2.756, 101.673], [2.756, 101.6955], [2.73, 101.6955], [2.73, 101.673]] },
  { id: 'cyberjaya', name_ms: 'Cyberjaya', name_en: 'Cyberjaya', polygon: [[2.956, 101.615], [2.956, 101.67], [2.895, 101.67], [2.895, 101.615]] },
  { id: 'putrajaya', name_ms: 'Putrajaya', name_en: 'Putrajaya', polygon: [[3.0, 101.66], [3.0, 101.74], [2.865, 101.74], [2.865, 101.66]] },
];

describe('pilot zones', () => {
  it('finds the zone of known places (same answers as the database)', () => {
    expect(zoneAt(zones, { lat: 2.7456, lng: 101.7072 })?.id).toBe('klia');
    expect(zoneAt(zones, { lat: 2.7438, lng: 101.6857 })?.id).toBe('klia2');
    expect(zoneAt(zones, { lat: 2.9234, lng: 101.6365 })?.id).toBe('cyberjaya');
    expect(zoneAt(zones, { lat: 2.942, lng: 101.714 })?.id).toBe('putrajaya');
    expect(zoneAt(zones, { lat: 2.929, lng: 101.778 })).toBeNull(); // Bangi
    expect(zoneAt(zones, { lat: 3.1478, lng: 101.6953 })).toBeNull(); // KL
  });
  it('enforcement off allows anywhere', () => {
    expect(pickupAllowed({ enforce_pickup_zones: true, zones }, { lat: 3.1478, lng: 101.6953 })).toBe(false);
    expect(pickupAllowed({ enforce_pickup_zones: false, zones }, { lat: 3.1478, lng: 101.6953 })).toBe(true);
    expect(inPolygon({ lat: 1, lng: 1 }, [[0, 0], [1, 1]])).toBe(false);
  });
  it('names the zones in a sentence', () => {
    expect(zoneList(zones, 'ms')).toBe('KLIA, KLIA2, Cyberjaya dan Putrajaya');
    expect(zoneList(zones.slice(2), 'en')).toBe('Cyberjaya and Putrajaya');
  });
  it('reads pasted coordinates and outlines', () => {
    expect(parseLatLng(' 2.7527, 101.7055 ')).toEqual({ lat: 2.7527, lng: 101.7055 });
    expect(parseLatLng('51.5, -0.12')).toBeNull();
    expect(textToPolygon('2.7, 101.6\n2.8, 101.6\n2.8, 101.7')).toEqual([[2.7, 101.6], [2.8, 101.6], [2.8, 101.7]]);
    expect(textToPolygon('2.7, 101.6\nrosak\n2.8, 101.7')).toBeNull();
  });
});
