import type { ShopType } from '@/services/listingService';
import type { OperatorKind } from '@/services/operatorService';
import type { Coordinates } from '@/types';

/**
 * "Ini bisnes saya": an owner taps it on a map place (a JalanGo POI). The place
 * is kept on this phone until their business is approved and they add the
 * listing, which then starts with its name and location and points at the POI.
 * The POI itself is never changed.
 */
export interface BusinessClaim {
  poiId: string;
  name: string;
  address: string;
  at: Coordinates;
  kind: OperatorKind;
  /** for a shop: what the map says it is (workshop, grocer, clinic) */
  shopType?: ShopType;
}

const KEY = 'jalango:business-claim';

/** The kind of business a POI category suggests (restaurants are food, hotels homestays, the rest shops). */
export function kindForCategory(category: string | undefined): OperatorKind {
  if (category === 'restaurant') return 'food';
  if (category === 'hotel') return 'homestay';
  return 'shop';
}

/** The shop type a POI category suggests, if any. */
export function shopTypeForCategory(category: string | undefined): ShopType | undefined {
  if (category === 'car_repair') return 'bengkel';
  if (category === 'grocery') return 'runcit';
  if (category === 'clinic') return 'kesihatan';
  return undefined;
}

export function saveClaim(c: BusinessClaim): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* storage blocked: the owner just fills the form by hand */
  }
}

export function readClaim(): BusinessClaim | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as BusinessClaim;
    return c && typeof c.poiId === 'string' && typeof c.name === 'string' && c.at && Number.isFinite(c.at.lat) && Number.isFinite(c.at.lng) ? c : null;
  } catch {
    return null;
  }
}

export function clearClaim(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
