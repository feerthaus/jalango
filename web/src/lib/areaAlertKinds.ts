import type { AreaAlert, AreaAlertKind } from '@/types';

/** Names for area alert kinds, in BM and English. */
export const AREA_KIND_LABEL: Record<AreaAlertKind, { ms: string; en: string }> = {
  blackspot: { ms: 'Kawasan kerap kemalangan', en: 'Accident black spot' },
  incident: { ms: 'Kejadian dilaporkan', en: 'Reported incident' },
  road_closure: { ms: 'Jalan ditutup', en: 'Road closed' },
  flood: { ms: 'Kawasan banjir', en: 'Flood area' },
  landslide: { ms: 'Tanah runtuh', en: 'Landslide' },
  roadworks: { ms: 'Kerja jalan', en: 'Roadworks' },
};

export const AREA_KINDS = Object.keys(AREA_KIND_LABEL) as AreaAlertKind[];

/** The alert's title in the app language (English falls back to BM). */
export const areaTitle = (a: Pick<AreaAlert, 'title_ms' | 'title_en'>, lang: 'ms' | 'en') => (lang === 'en' && a.title_en ? a.title_en : a.title_ms);

/** What to say on the road, kept short: "Kawasan kerap kemalangan di hadapan. Pandu berhati-hati." */
export function areaPhrase(a: Pick<AreaAlert, 'kind'>, lang: 'ms' | 'en'): string {
  const kind = AREA_KIND_LABEL[a.kind][lang];
  return lang === 'ms' ? `${kind} di hadapan. Pandu berhati-hati.` : `${kind} ahead. Drive carefully.`;
}
