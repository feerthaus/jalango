import { deviceId } from '@/lib/activity';
import { supabase } from '@/lib/supabase';
import { publicPhotoUrl } from '@/lib/mediaUrl';
import { PHOTO_COLS, type Listing } from './listingService';
import type { OperatorKind } from './operatorService';
import { toReportError } from './reportsService';
import { parseBusinessWeek, type BusinessWeek } from '@/lib/businessWeek';

/** What renters see about an operator (approved operators only). */
export interface PublicOperator {
  id: string;
  kind: OperatorKind;
  business_name: string;
  state: string;
  town: string;
  phone: string;
  description: string | null;
  ssm_verified: boolean;
  apad_licensed: boolean;
  insured: boolean;
  /** food: JAKIM halal certificate checked by an admin */
  halal_verified?: boolean;
  approved_at: string | null;
}

export interface PublicListing extends Listing {
  operator: PublicOperator;
  /** approved photos through the API image proxy (by photo id), cover first */
  photoUrls: string[];
}

export type ListingAction = 'view' | 'whatsapp' | 'call' | 'directions';

const COLS = 'id,operator_id,kind,title,description,price,weekend_price,deposit,latitude,longitude,area_label,service_radius_km,details,insurance_expires_on,status,review_note,reviewed_at,approved_hash,created_at,updated_at';

function client() {
  if (!supabase) throw new Error('Tidak bersambung.');
  return supabase;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

async function attach(rows: Listing[]): Promise<PublicListing[]> {
  if (rows.length === 0) return [];
  const ids = [...new Set(rows.map((l) => l.operator_id))];
  const { data: ops, error } = await client().rpc('listing_operators_v2', { p_ids: ids });
  if (error) throw toReportError(error);
  const byId = new Map(((ops ?? []) as PublicOperator[]).map((o) => [o.id, o]));
  const sorted = rows.map((l) => ({ ...l, photos: (l.photos ?? []).slice().sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at)) }));
  return sorted.flatMap((l) => {
    const operator = byId.get(l.operator_id);
    if (!operator) return [];
    return [{
      ...l,
      price: Number(l.price),
      weekend_price: num(l.weekend_price),
      deposit: num(l.deposit),
      operator,
      photoUrls: (l.photos ?? []).filter((p) => p.status === 'approved').map((p) => publicPhotoUrl('listing-photo', p.id)),
    }];
  });
}

/** Live listings from approved operators (RLS only returns those), optionally one kind. */
export async function fetchPublicListings(kind?: OperatorKind): Promise<PublicListing[]> {
  let q = client().from('listings').select(`${COLS},photos:listing_photos(${PHOTO_COLS})`).eq('status', 'live');
  if (kind) q = q.eq('kind', kind);
  const { data, error } = await q.order('updated_at', { ascending: false }).limit(300);
  if (error) throw toReportError(error);
  return attach((data ?? []) as Listing[]);
}

/** Just enough to pin a business on the map (live listings of approved businesses; RLS returns only those). */
export interface BusinessPin {
  id: string;
  kind: OperatorKind;
  title: string;
  area_label: string;
  latitude: number;
  longitude: number;
}

export async function fetchBusinessPins(): Promise<BusinessPin[]> {
  const { data, error } = await client().from('listings').select('id,kind,title,area_label,latitude,longitude').eq('status', 'live').limit(1000);
  if (error) throw toReportError(error);
  return ((data ?? []) as BusinessPin[]).map((p) => ({ ...p, latitude: Number(p.latitude), longitude: Number(p.longitude) }));
}

export async function fetchPublicListing(id: string): Promise<PublicListing | null> {
  const { data, error } = await client()
    .from('listings')
    .select(`${COLS},photos:listing_photos(${PHOTO_COLS}),blocks:listing_blocks(day)`)
    .eq('id', id)
    .eq('status', 'live')
    .maybeSingle();
  if (error) throw toReportError(error);
  if (!data) return null;
  return (await attach([data as Listing]))[0] ?? null;
}

/**
 * Local Discovery reach: businesses shown in search, or a map pin tapped.
 * Counted once per phone, listing, kind and day; never blocks the UI.
 * Only the listing IDs and the random device ID are sent, never the search text.
 */
export function logListingReach(listingIds: string[], action: 'search' | 'pin'): void {
  const id = deviceId();
  const ids = [...new Set(listingIds)].slice(0, 10);
  if (!supabase || !id || ids.length === 0) return;
  void supabase.rpc('log_listing_reach', { p_listings: ids, p_action: action, p_device: id }).then(
    () => undefined,
    () => undefined,
  );
}

/** Counted once per phone, listing, action and day. Never blocks the UI. */
export function logListingEvent(listingId: string, action: ListingAction): void {
  const id = deviceId();
  if (!supabase || !id) return;
  void supabase.rpc('log_listing_event', { p_listing: listingId, p_action: action, p_device: id }).then(
    () => undefined,
    () => undefined,
  );
}

export interface ListingStats {
  views: number;
  whatsapp: number;
  calls: number;
  directions: number;
  /** shown in JalanGo search (once a day per phone) */
  searches: number;
  /** map pin tapped */
  pins: number;
}

/** The signed-in owner's numbers for the last 30 days, by listing. */
export async function fetchMyListingStats(): Promise<Record<string, ListingStats>> {
  const [{ data, error }, reach] = await Promise.all([
    client().rpc('my_listing_stats'),
    // search & pin reach is a separate count; missing it only hides those two numbers
    client().rpc('my_listing_reach').then(
      (r) => (r.error ? [] : ((r.data ?? []) as { listing_id: string; searches: number | string; pins: number | string }[])),
      () => [],
    ),
  ]);
  if (error) throw toReportError(error);
  const byId = new Map(reach.map((r) => [r.listing_id, r]));
  return Object.fromEntries(
    ((data ?? []) as ({ listing_id: string } & Record<'views' | 'whatsapp' | 'calls' | 'directions', number | string>)[]).map((r) => [
      r.listing_id,
      {
        views: Number(r.views),
        whatsapp: Number(r.whatsapp),
        calls: Number(r.calls),
        directions: Number(r.directions),
        searches: Number(byId.get(r.listing_id)?.searches ?? 0),
        pins: Number(byId.get(r.listing_id)?.pins ?? 0),
      },
    ]),
  );
}

/** One of the owner's businesses: last 7 days against the 7 before. Null when it has no listings yet. */
export async function fetchBusinessWeek(operatorId: string): Promise<BusinessWeek | null> {
  const { data, error } = await client().rpc('my_business_week', { p_operator: operatorId });
  if (error) throw toReportError(error);
  return parseBusinessWeek(data);
}
