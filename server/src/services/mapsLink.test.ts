import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Place } from '../types.js';

const mapbox = vi.hoisted(() => ({ search: vi.fn(), streets: vi.fn(async () => [] as unknown[]), osm: vi.fn(async () => [] as unknown[]) }));
vi.mock('./mapbox.js', async (orig) => ({ ...(await orig<typeof import('./mapbox.js')>()), searchPlaces: mapbox.search, geocodeStreets: mapbox.streets, searchOsm: mapbox.osm }));

import { coreName, isMapsLink, parseGoogleMapsUrl, parseLatLng, placeFromMapsLink, placeName } from './mapsLink.js';

afterEach(() => {
  vi.unstubAllGlobals();
  mapbox.search.mockReset();
  mapbox.streets.mockReset().mockResolvedValue([]);
  mapbox.osm.mockReset().mockResolvedValue([]);
});

const place = (name: string, lat: number, lng: number, source: Place['source'] = 'mapbox'): Place => ({ id: name, name, address: '', coordinates: { lat, lng }, kind: 'poi', source });
// What an iPhone "Share" link from Google Maps expands to: name and address, no coordinates
const SHARE = 'https://maps.google.com/?q=Celik+Mata+Optometry+HQ,+No+19+G,+Jalan+CyberSouth+1,+Cybersouth,+43800+Dengkil,+Selangor&ftid=0x31cdb5:0x1&entry=gps&g_st=ic';
const shortTo = (location: string) => vi.stubGlobal('fetch', async () => new Response(null, { status: 302, headers: { location } }));

describe('Google Maps links', () => {
  it('prefers the place pin over the map centre, and reads the name', () => {
    const r = parseGoogleMapsUrl('https://www.google.com/maps/place/Awana+SkyWay/@3.4036,101.7829,17z/data=!3m1!4b1!4m6!3m5!1s0x31cc:0x1!8m2!3d3.4035612!4d101.7832231!16s%2Fg%2F11');
    expect(r).toEqual({ coordinates: { lat: 3.4035612, lng: 101.7832231 }, name: 'Awana SkyWay' });
  });
  it('reads ?q=lat,lng and ?query=name', () => {
    expect(parseGoogleMapsUrl('https://maps.google.com/?q=3.1579,101.7116')?.coordinates).toEqual({ lat: 3.1579, lng: 101.7116 });
    expect(parseGoogleMapsUrl('https://www.google.com/maps/search/?api=1&query=Awana+Skyway%2C+Genting')).toEqual({ name: 'Awana Skyway', query: 'Awana Skyway, Genting' });
  });
  it('unwraps the consent page', () => {
    const inner = encodeURIComponent('https://www.google.com/maps/place/KLCC/@3.1579,101.7116,15z');
    expect(parseGoogleMapsUrl(`https://consent.google.com/m?continue=${inner}`)?.coordinates).toEqual({ lat: 3.1579, lng: 101.7116 });
  });
  it('recognises links and typed coordinates only', () => {
    expect(isMapsLink('https://maps.app.goo.gl/abc123')).toBe(true);
    expect(isMapsLink('https://www.google.com/maps/place/X/@3.1,101.7,15z')).toBe(true);
    expect(isMapsLink('https://evil.example.com/maps')).toBe(false);
    expect(isMapsLink('Awana Skyway')).toBe(false);
    expect(parseLatLng('3.4036, 101.7829')).toEqual({ lat: 3.4036, lng: 101.7829 });
    expect(parseLatLng('KL 3')).toBeNull();
  });
  it('follows a short link through Google redirects only', async () => {
    const seen: string[] = [];
    vi.stubGlobal('fetch', async (input: string | URL) => {
      seen.push(String(input));
      return new Response(null, { status: 302, headers: { location: 'https://www.google.com/maps/place/Awana+SkyWay/@3.40,101.78,17z/data=!3d3.4035612!4d101.7832231' } });
    });
    const p = await placeFromMapsLink('https://maps.app.goo.gl/abc123');
    expect(seen).toEqual(['https://maps.app.goo.gl/abc123']);
    expect(p).toMatchObject({ name: 'Awana SkyWay', coordinates: { lat: 3.403561, lng: 101.783223 }, source: 'link' });
  });
  it('refuses redirects that leave Google', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest' } }));
    expect(await placeFromMapsLink('https://maps.app.goo.gl/abc123')).toBeNull();
  });
  it('ignores places outside Malaysia', async () => {
    expect(await placeFromMapsLink('https://www.google.com/maps/place/Eiffel/@48.858,2.294,17z')).toBeNull();
  });

  it('finds the name when the share link puts the unit number first', () => {
    // the owner's real link (17 Nov 2026), trimmed
    const real = 'https://maps.google.com/?q=No+19+G,+Celik+Mata+Optometry+HQ,+Park+Place+1+Cybersouth,+Park+Place+1,+43800+Dengkil,+Selangor&ftid=0x31cc9f7db32da8fb:0xd6ed70dfe05e4080&entry=gps&g_st=ic';
    expect(parseGoogleMapsUrl(real)).toEqual({ name: 'Celik Mata Optometry HQ', query: 'No 19 G, Celik Mata Optometry HQ, Park Place 1 Cybersouth, Park Place 1, 43800 Dengkil, Selangor' });
    expect(placeName('Lot 5, Jalan Ampang, KLCC')).toBe('KLCC');
    expect(placeName('Awana SkyWay')).toBe('Awana SkyWay');
    expect(placeName('No 3, Jalan 1')).toBe('No 3');
  });
  it('keeps the full place text of a share link without coordinates', () => {
    expect(parseGoogleMapsUrl(SHARE)).toEqual({ name: 'Celik Mata Optometry HQ', query: 'Celik Mata Optometry HQ, No 19 G, Jalan CyberSouth 1, Cybersouth, 43800 Dengkil, Selangor' });
  });
  it('places a name-only share link by its name, without calling Google', async () => {
    const seen: string[] = [];
    vi.stubGlobal('fetch', async (input: string | URL) => (seen.push(String(input)), new Response(null, { status: 302, headers: { location: SHARE } })));
    mapbox.search.mockResolvedValue([place('Celik Mata Optometry HQ', 2.8692, 101.66)]);
    const p = await placeFromMapsLink('https://maps.app.goo.gl/Xh97?g_st=ic', { lat: 5.47, lng: 100.49 });
    expect(mapbox.search).toHaveBeenCalledWith('Celik Mata Optometry HQ', { lat: 5.47, lng: 100.49 }, 5);
    expect(p).toMatchObject({ name: 'Celik Mata Optometry HQ', source: 'mapbox' });
    expect(seen.every((u) => !u.includes('googleapis'))).toBe(true);
  });
  it('never returns a lookalike: a street named "Lorong 19" is not the shop', async () => {
    shortTo(SHARE);
    mapbox.search.mockResolvedValue([place('Lorong 19', 5.478, 100.488, 'osm')]);
    expect(await placeFromMapsLink('https://maps.app.goo.gl/Xh97')).toBeNull();
  });
  it('tries the full name and address when the name alone finds nothing', async () => {
    shortTo(SHARE);
    mapbox.search.mockResolvedValueOnce([place('Kacha Mata Optometry', 2.92, 101.68)]).mockResolvedValueOnce([place('Celik Mata Optometry HQ', 2.8692, 101.66)]);
    expect(await placeFromMapsLink('https://maps.app.goo.gl/Xh97')).toMatchObject({ name: 'Celik Mata Optometry HQ' });
    expect(mapbox.search).toHaveBeenLastCalledWith(expect.stringContaining('43800 Dengkil'), undefined, 5);
  });

  // A real iPhone share link (5 Dec 2026): branch tags in the name, no coordinates, a shop Mapbox doesn't have
  const BREW = 'https://maps.google.com?q=The+Brew+House+%7C+Kuchai+Lama+%E2%80%A2+KL,+7+%26+9,+Jalan+Kuchai+Maju+11,+Kuchai+Entrepreneurs+Park,+58200+Kuala+Lumpur,+Federal+Territory+of+Kuala+Lumpur&ftid=0x31cc4ba2d83df9dd:0xb513d4d20836fe78&entry=gps&g_st=ic';
  const street = (name: string, lat: number, lng: number): Place => ({ id: `s-${name}`, name, address: '58200 Kuala Lumpur', coordinates: { lat, lng }, kind: 'street', source: 'mapbox' });

  it('drops the branch tags Google adds to a name', () => {
    expect(coreName('The Brew House | Kuchai Lama • KL')).toBe('The Brew House');
    expect(coreName('Nasi Lemak Antarabangsa - Kampung Baru')).toBe('Nasi Lemak Antarabangsa');
    expect(coreName('KLCC')).toBe('KLCC');
  });

  it('finds the place by its plain name', async () => {
    shortTo(BREW);
    mapbox.search.mockImplementation(async (q: string) => (q === 'The Brew House' ? [place('The Brew House', 3.0905, 101.6872)] : []));
    expect(await placeFromMapsLink('https://maps.app.goo.gl/SiBtj8erjUfLcxCd7?g_st=ic')).toMatchObject({ name: 'The Brew House', coordinates: { lat: 3.0905 } });
  });

  it('not on our map: pins the street of its address, never another street', async () => {
    shortTo(BREW);
    mapbox.search.mockResolvedValue([place('Brewster Cafe', 3.2, 101.6)]);
    mapbox.streets.mockResolvedValue([street('Jalan Kuchai Maju 1', 3.09, 101.69), street('Jalan Kuchai Maju 11', 3.0903, 101.6871)]);
    const r = await placeFromMapsLink('https://maps.app.goo.gl/SiBtj8erjUfLcxCd7?g_st=ic');
    expect(r).toMatchObject({ name: 'The Brew House', kind: 'address', source: 'link', coordinates: { lat: 3.0903, lng: 101.6871 } });
    expect(r?.address).toMatch(/^Jalan Kuchai Maju 11, Kuchai Entrepreneurs Park, 58200 Kuala Lumpur/);
    expect(mapbox.streets).toHaveBeenCalledWith(expect.stringMatching(/^Jalan Kuchai Maju 11, /), undefined, 5);
  });

  it('no matching street either: nothing rather than a guess', async () => {
    shortTo(BREW);
    mapbox.search.mockResolvedValue([]);
    mapbox.streets.mockResolvedValue([street('Jalan Kuchai Lama', 3.09, 101.69)]);
    expect(await placeFromMapsLink('https://maps.app.goo.gl/SiBtj8erjUfLcxCd7')).toBeNull();
  });
});
