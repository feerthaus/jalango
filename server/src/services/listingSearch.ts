import { supabaseAdmin } from '../lib/supabaseAdmin.js';
import type { Coordinates, Place } from '../types.js';
import { distinctWords, wordHits } from './poiSearch.js';

/**
 * Local Discovery: businesses registered with JalanGo (live listings from
 * approved operators, checked by an admin) in the main search. Found by name
 * or business name, or by kind ("homestay", "kereta sewa", "kedai makan")
 * when nearby. Never sponsored: no business pays to come first.
 */

function distance(a: Coordinates, b: Coordinates): number {
  const r = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(x));
}

export type ListingKind = 'homestay' | 'car_rental' | 'food' | 'shop';
export type ShopType = 'bengkel' | 'runcit' | 'dobi' | 'gunting' | 'kecantikan' | 'telefon' | 'kesihatan' | 'servis' | 'lain';

export interface ListingRow {
  id: string;
  kind: ListingKind;
  title: string;
  area_label: string;
  latitude: number;
  longitude: number;
  business_name: string;
  /** shops only: what kind of shop */
  shop_type?: ShopType | null;
}

const KIND_LABEL: Record<ListingKind, string> = {
  homestay: 'Homestay',
  car_rental: 'Kereta sewa',
  food: 'Kedai makan',
  shop: 'Kedai & servis',
};
const SHOP_LABEL: Record<ShopType, string> = {
  bengkel: 'Bengkel',
  runcit: 'Kedai runcit',
  dobi: 'Dobi',
  gunting: 'Kedai gunting',
  kecantikan: 'Salun',
  telefon: 'Kedai telefon',
  kesihatan: 'Farmasi / kesihatan',
  servis: 'Servis',
  lain: 'Kedai & servis',
};

/** What a search asks for: a kind of business, and for shops which kind of shop. */
interface Asked {
  kind: ListingKind;
  shop?: ShopType;
}

/** Words that ask for a kind of business. Longest first. */
const KIND_WORDS: [string, Asked][] = [
  ['kereta sewa', { kind: 'car_rental' }],
  ['sewa kereta', { kind: 'car_rental' }],
  ['car rental', { kind: 'car_rental' }],
  ['kedai makan', { kind: 'food' }],
  ['tempat makan', { kind: 'food' }],
  ['kedai runcit', { kind: 'shop', shop: 'runcit' }],
  ['mini market', { kind: 'shop', shop: 'runcit' }],
  ['kedai gunting', { kind: 'shop', shop: 'gunting' }],
  ['gunting rambut', { kind: 'shop', shop: 'gunting' }],
  ['kedai telefon', { kind: 'shop', shop: 'telefon' }],
  ['servis kereta', { kind: 'shop', shop: 'bengkel' }],
  ['homestay', { kind: 'homestay' }],
  ['penginapan', { kind: 'homestay' }],
  ['restoran', { kind: 'food' }],
  ['warung', { kind: 'food' }],
  ['gerai', { kind: 'food' }],
  ['makan', { kind: 'food' }],
  ['bengkel', { kind: 'shop', shop: 'bengkel' }],
  ['workshop', { kind: 'shop', shop: 'bengkel' }],
  ['runcit', { kind: 'shop', shop: 'runcit' }],
  ['minimarket', { kind: 'shop', shop: 'runcit' }],
  ['dobi', { kind: 'shop', shop: 'dobi' }],
  ['laundry', { kind: 'shop', shop: 'dobi' }],
  ['barber', { kind: 'shop', shop: 'gunting' }],
  ['salun', { kind: 'shop', shop: 'kecantikan' }],
  ['salon', { kind: 'shop', shop: 'kecantikan' }],
  ['farmasi', { kind: 'shop', shop: 'kesihatan' }],
  ['pharmacy', { kind: 'shop', shop: 'kesihatan' }],
];
/** A kind search only shows businesses this close */
const KIND_RADIUS_M: Record<ListingKind, number> = {
  food: 15_000,
  shop: 15_000,
  homestay: 50_000,
  car_rental: 50_000,
};
const FILLER = new Set(['dekat', 'sini', 'berhampiran', 'nearby', 'near', 'me', 'di', 'yang', 'area', 'kawasan']);

/** The kind of business asked for, only when the search is just that ("homestay", "kedai makan dekat sini"). */
export function kindAsked(q: string): Asked | null {
  const text = ` ${q
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;
  for (const [w, k] of KIND_WORDS) {
    if (!text.includes(` ${w} `)) continue;
    const rest = text
      .replace(` ${w} `, ' ')
      .trim()
      .split(' ')
      .filter((x) => x && !FILLER.has(x));
    return rest.length === 0 ? k : null;
  }
  return null;
}

/** Listings that answer this search, best first (name matches, then nearest). */
export function matchListings(rows: ListingRow[], q: string, near: Coordinates | undefined, limit: number): Place[] {
  const words = distinctWords(q);
  const kind = kindAsked(q);
  const scored = rows.flatMap((r) => {
    const at = { lat: r.latitude, lng: r.longitude };
    const d = near ? distance(near, at) : undefined;
    const named = words.length > 0 && Math.max(wordHits(r.title, words), wordHits(r.business_name, words)) === words.length;
    const byKind = !named && kind !== null && kind.kind === r.kind && (!kind.shop || kind.shop === r.shop_type) && d !== undefined && d <= KIND_RADIUS_M[r.kind];
    if (!named && !byKind) return [];
    return [{ r, d, named }];
  });
  scored.sort((a, b) => Number(b.named) - Number(a.named) || (a.d ?? 0) - (b.d ?? 0));
  return scored.slice(0, limit).map(({ r, d }) => ({
    id: `listing:${r.id}`,
    listingId: r.id,
    name: r.title,
    address: [r.business_name !== r.title ? r.business_name : null, r.area_label].filter(Boolean).join(' · '),
    coordinates: { lat: r.latitude, lng: r.longitude },
    kind: 'poi',
    category: r.kind === 'shop' && r.shop_type ? SHOP_LABEL[r.shop_type] : KIND_LABEL[r.kind],
    source: 'jalango',
    ...(d !== undefined ? { distanceMeters: Math.round(d) } : {}),
  }));
}

let cache: { at: number; rows: Promise<ListingRow[]> } | null = null;
const CACHE_MS = 60_000;

/** All live listings of approved businesses (few for now), kept for a minute. */
function liveListings(): Promise<ListingRow[]> {
  if (!supabaseAdmin) return Promise.resolve([]);
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.rows;
  const rows: Promise<ListingRow[]> = Promise.resolve(
    supabaseAdmin
      .from('listings')
      .select('id, kind, title, area_label, latitude, longitude, details, operators!inner(business_name, status)')
      .eq('status', 'live')
      .eq('operators.status', 'approved')
      .limit(1000)
      .then(({ data, error }) => {
        if (error) throw new Error(error.message);
        return (
          (data ?? []) as unknown as (Omit<ListingRow, 'business_name' | 'shop_type'> & {
            details: { shop_type?: ShopType } | null;
            operators: { business_name: string } | { business_name: string }[];
          })[]
        ).map((r) => {
          const op = Array.isArray(r.operators) ? r.operators[0] : r.operators;
          return {
            id: r.id,
            kind: r.kind,
            title: r.title,
            area_label: r.area_label,
            latitude: Number(r.latitude),
            longitude: Number(r.longitude),
            business_name: op?.business_name ?? r.title,
            shop_type: r.details?.shop_type ?? null,
          };
        });
      }),
  );
  cache = { at: Date.now(), rows };
  rows.catch(() => {
    cache = null;
  });
  return rows;
}

/** Registered businesses for this search, or [] when none match or the database fails. */
export async function searchListings(q: string, near: Coordinates | undefined, limit: number): Promise<Place[]> {
  try {
    return matchListings(await liveListings(), q, near, Math.min(limit, 3));
  } catch (err) {
    console.warn('[listing_search] skipped:', err instanceof Error ? err.message : err);
    return [];
  }
}
