import { describe, expect, it } from 'vitest';
import { kindAsked, matchListings, type ListingRow } from './listingSearch.js';

const rows: ListingRow[] = [
  { id: 'a', kind: 'car_rental', title: 'Perodua Myvi 1.5 Auto', area_label: 'Rawang', latitude: 3.32, longitude: 101.58, business_name: 'Putra Auto Rental' },
  { id: 'b', kind: 'food', title: 'Warung Pak Ali', area_label: 'Kuala Selangor', latitude: 3.34, longitude: 101.25, business_name: 'Warung Pak Ali' },
  { id: 'd', kind: 'shop', title: 'Bengkel Motor Ah Seng', area_label: 'Rawang', latitude: 3.33, longitude: 101.58, business_name: 'Ah Seng Motor', shop_type: 'bengkel' },
  { id: 'e', kind: 'shop', title: 'Dobi Ceria', area_label: 'Rawang', latitude: 3.31, longitude: 101.57, business_name: 'Dobi Ceria', shop_type: 'dobi' },
  { id: 'c', kind: 'homestay', title: 'Homestay Seri Dagang', area_label: 'Banting', latitude: 2.81, longitude: 101.5, business_name: 'Seri Dagang Stay' },
];
const rawang = { lat: 3.32, lng: 101.57 };

describe('registered businesses in search', () => {
  it('finds a business by its listing or business name', () => {
    expect(matchListings(rows, 'putra auto', rawang, 3).map((p) => p.listingId)).toEqual(['a']);
    expect(matchListings(rows, 'pak ali', undefined, 3)[0]).toMatchObject({ id: 'listing:b', name: 'Warung Pak Ali', source: 'jalango', category: 'Kedai makan' });
  });

  it('does not show businesses for unrelated words', () => {
    expect(matchListings(rows, 'ktm rawang', rawang, 3)).toEqual([]);
    expect(matchListings(rows, 'nasi kandar', rawang, 3)).toEqual([]);
  });

  it('answers a kind search with nearby businesses only', () => {
    expect(kindAsked('kereta sewa')).toEqual({ kind: 'car_rental' });
    expect(kindAsked('kedai makan dekat sini')).toEqual({ kind: 'food' });
    expect(kindAsked('nasi kandar makan')).toBeNull();
    expect(matchListings(rows, 'kereta sewa', rawang, 3).map((p) => p.listingId)).toEqual(['a']);
    // Banting is ~57 km from Rawang: too far for a homestay search there
    expect(matchListings(rows, 'homestay', rawang, 3)).toEqual([]);
    expect(matchListings(rows, 'homestay', { lat: 2.82, lng: 101.5 }, 3).map((p) => p.listingId)).toEqual(['c']);
    // a shop search only finds that kind of shop
    expect(matchListings(rows, 'bengkel', rawang, 3).map((p) => p.listingId)).toEqual(['d']);
    expect(matchListings(rows, 'dobi dekat sini', rawang, 3)[0]).toMatchObject({ listingId: 'e', category: 'Dobi' });
    expect(matchListings(rows, 'ah seng', undefined, 3).map((p) => p.listingId)).toEqual(['d']);
    // no location: a kind search can't say what is near
    expect(matchListings(rows, 'homestay', undefined, 3)).toEqual([]);
  });
});
