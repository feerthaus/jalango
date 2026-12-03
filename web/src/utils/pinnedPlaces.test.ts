import { describe, expect, it } from 'vitest';
import { matchPinned, pinnedPlaces } from './pinnedPlaces';
import { AIRPORTS } from './rideDemo';

const pickups = [{ id: '1', name_ms: 'Lorong e-hailing KLIA (Terminal 1)', name_en: 'KLIA e-hailing pickup (Terminal 1)', note_ms: 'Ikut papan tanda e-hailing.', note_en: null, lat: 2.7553, lng: 101.7046 }];
const all = pinnedPlaces(pickups, AIRPORTS, 'ms');

describe('pinned places in the Ride search', () => {
  it('finds KLIA2 for "klia2 departure" and "klia 2"', () => {
    expect(matchPinned('klia2 departure', all).map((p) => p.name)).toEqual(['KLIA Terminal 2']);
    expect(matchPinned('klia 2', all).map((p) => p.name)).toContain('KLIA Terminal 2');
  });
  it('puts the e-hailing pickup point first for "klia"', () => {
    const r = matchPinned('klia', all);
    expect(r[0].kind).toBe('pickup');
    expect(r.map((p) => p.name)).toContain('KLIA Terminal 1');
  });
  it('matches "terminal 1" and "ehailing", ignores unrelated words', () => {
    expect(matchPinned('terminal 1', all).map((p) => p.name)).toContain('KLIA Terminal 1');
    expect(matchPinned('ehailing', all)[0].kind).toBe('pickup');
    expect(matchPinned('mid valley', all)).toEqual([]);
    expect(matchPinned('k', all)).toEqual([]);
  });
});
