import { supabase } from '@/lib/supabase';

export interface DailyStat {
  day: string;
  active: number;
  new: number;
  searches: number;
  routes: number;
}

export interface AdminStats {
  today: string;
  active_today: number;
  active_7d: number;
  active_30d: number;
  devices_total: number;
  installed_7d: number;
  daily: DailyStat[];
  accounts_total: number;
  accounts_7d: number;
  reports_7d: number;
  reports_total: number;
  accident_records: number;
  photos_pending: number;
  community_routes: number;
  shortcuts: number;
  convoys_7d: number;
  live_shares_7d: number;
  trips_synced: number;
}

export async function fetchAdminStats(): Promise<AdminStats> {
  if (!supabase) throw new Error('Not connected.');
  const { data, error } = await supabase.rpc('admin_stats');
  if (error) throw new Error(error.message);
  const s = data as AdminStats | null;
  if (!s || !Array.isArray(s.daily) || s.daily.length === 0) throw new Error('Statistik tidak dapat dibaca. Cuba muat semula.');
  return s;
}

/** Admin "Sekarang": devices with the app open / navigating in the last 5 minutes. */
export interface Presence {
  open_now: number;
  navigating_now: number;
  drivers_online: number;
}

export async function fetchPresence(): Promise<Presence> {
  if (!supabase) throw new Error('Not connected.');
  const { data, error } = await supabase.rpc('admin_presence');
  if (error) throw new Error(error.message);
  return data as Presence;
}

/** Admin "Navigasi": anonymous daily counts and destination states (3+ only). */
export interface NavDay {
  day: string;
  starts: number;
  arrivals: number;
  saved_trips: number;
}
export interface NavState {
  state: string;
  starts: number;
  arrivals: number;
}
export interface NavStats {
  daily: NavDay[];
  states: NavState[];
  starts_30d: number;
  arrivals_30d: number;
}

export async function fetchNavStats(): Promise<NavStats> {
  if (!supabase) throw new Error('Not connected.');
  const { data, error } = await supabase.rpc('admin_nav_stats');
  if (error) throw new Error(error.message);
  const s = data as NavStats | null;
  if (!s || !Array.isArray(s.daily)) throw new Error('Statistik navigasi tidak dapat dibaca.');
  return s;
}
