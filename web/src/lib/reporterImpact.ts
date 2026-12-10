import { supabase } from '@/lib/supabase';
import { statsOptedOut } from '@/lib/activity';

/** The signed-in person's road reports and what they did for other drivers (real counts from the database). */
export interface ReportImpact {
  reports: number;
  reports_30d: number;
  /** "masih ada" votes from other drivers */
  confirms: number;
  /** navigating drivers who were warned of these reports */
  alerted: number;
  alerted_30d: number;
}

export async function fetchMyReportImpact(): Promise<ReportImpact | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('my_report_impact');
  if (error || !data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  const n = (k: string) => (typeof d[k] === 'number' ? (d[k] as number) : 0);
  return { reports: n('reports'), reports_30d: n('reports_30d'), confirms: n('confirms'), alerted: n('alerted'), alerted_30d: n('alerted_30d') };
}

/**
 * This phone just warned its driver of a report ahead: +1 on that report's count.
 * Sends only the report id (no device, account or location). Skipped on devices
 * that opted out of stats, admin devices and bots.
 */
export function countReportAlert(reportId: string): void {
  if (!supabase || statsOptedOut()) return;
  void Promise.resolve(supabase.rpc('count_report_alert', { p_report: reportId })).then(undefined, () => undefined);
}

export type ReporterLevel = 'none' | 'reporter' | 'active' | 'hero';

/** Badge levels: 1 report, 10 reports, then 50 reports that other drivers confirmed at least 25 times. */
export const LEVELS: { level: Exclude<ReporterLevel, 'none'>; reports: number; confirms: number }[] = [
  { level: 'reporter', reports: 1, confirms: 0 },
  { level: 'active', reports: 10, confirms: 0 },
  { level: 'hero', reports: 50, confirms: 25 },
];

export function reporterLevel(i: Pick<ReportImpact, 'reports' | 'confirms'>): ReporterLevel {
  let level: ReporterLevel = 'none';
  for (const l of LEVELS) if (i.reports >= l.reports && i.confirms >= l.confirms) level = l.level;
  return level;
}

/** What's still needed for the next badge, or null at the top. */
export function nextLevel(i: Pick<ReportImpact, 'reports' | 'confirms'>): { level: Exclude<ReporterLevel, 'none'>; reports: number; confirms: number } | null {
  const next = LEVELS.find((l) => i.reports < l.reports || i.confirms < l.confirms);
  if (!next) return null;
  return { level: next.level, reports: Math.max(0, next.reports - i.reports), confirms: Math.max(0, next.confirms - i.confirms) };
}
