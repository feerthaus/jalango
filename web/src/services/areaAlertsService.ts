import { supabase } from '@/lib/supabase';
import type { AreaAlert } from '@/types';
import { toReportError, type Bounds } from './reportsService';

/**
 * "Peringatan kawasan": approximate risky areas from public sources (police,
 * JKR, news), entered by admins with their source. Anyone can read active
 * ones; signed-in users confirm or deny them (only totals are public).
 */
const COLUMNS =
  'id,kind,title_ms,title_en,note,latitude,longitude,radius_m,source_name,source_url,source_date,incidents,fatal,valid_until,status,confirm_count,deny_count,last_confirmed_at,created_at';
/** The biggest radius allowed (20 km): areas centred this far outside a box can still reach into it. */
export const MAX_RADIUS_M = 20_000;

function client() {
  if (!supabase) throw new Error('Community features are not connected yet.');
  return supabase;
}

/** Active alerts whose area may reach into the box. */
export async function fetchAreaAlertsIn(bounds: Bounds, signal?: AbortSignal): Promise<AreaAlert[]> {
  const dLat = MAX_RADIUS_M / 111_000;
  const dLng = MAX_RADIUS_M / (111_000 * Math.cos((((bounds.minLat + bounds.maxLat) / 2) * Math.PI) / 180));
  let q = client()
    .from('area_alerts')
    .select(COLUMNS)
    .eq('status', 'active')
    .gte('latitude', bounds.minLat - dLat)
    .lte('latitude', bounds.maxLat + dLat)
    .gte('longitude', bounds.minLng - dLng)
    .lte('longitude', bounds.maxLng + dLng)
    .limit(500);
  if (signal) q = q.abortSignal(signal);
  const { data, error } = await q;
  if (error) throw toReportError(error);
  return (data ?? []) as AreaAlert[];
}

/** My own votes on these alerts (1 = still risky, -1 = not any more). */
export async function fetchMyAreaVotes(ids: string[]): Promise<Record<string, 1 | -1>> {
  if (!ids.length || !supabase) return {};
  const { data, error } = await supabase.from('area_alert_votes').select('alert_id,vote').in('alert_id', ids);
  if (error) return {};
  return Object.fromEntries((data ?? []).map((v) => [v.alert_id as string, v.vote as 1 | -1]));
}

/** Confirm (1) or deny (-1) an alert; voting again changes the vote. */
export async function voteAreaAlert(alertId: string, userId: string, vote: 1 | -1): Promise<void> {
  const { error } = await client().from('area_alert_votes').upsert({ alert_id: alertId, user_id: userId, vote }, { onConflict: 'alert_id,user_id' });
  if (error) throw toReportError(error);
}

// ─── Admin ──────────────────────────────────────────────────────────────

export type AreaAlertInput = Pick<
  AreaAlert,
  'kind' | 'title_ms' | 'title_en' | 'note' | 'latitude' | 'longitude' | 'radius_m' | 'source_name' | 'source_url' | 'source_date' | 'incidents' | 'fatal' | 'valid_until'
>;

/** All alerts, hidden and expired too (admins only; the database refuses others). */
export async function fetchAllAreaAlerts(): Promise<AreaAlert[]> {
  const { data, error } = await client().from('area_alerts').select(COLUMNS).order('created_at', { ascending: false }).limit(1000);
  if (error) throw toReportError(error);
  return (data ?? []) as AreaAlert[];
}

export async function createAreaAlert(input: AreaAlertInput): Promise<void> {
  const { error } = await client().from('area_alerts').insert(input);
  if (error) throw toReportError(error);
}

export async function updateAreaAlert(id: string, patch: Partial<AreaAlertInput> & { status?: AreaAlert['status'] }): Promise<void> {
  const { error } = await client().from('area_alerts').update(patch).eq('id', id);
  if (error) throw toReportError(error);
}

export async function deleteAreaAlert(id: string): Promise<void> {
  const { error } = await client().from('area_alerts').delete().eq('id', id);
  if (error) throw toReportError(error);
}
