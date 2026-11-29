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

/** What to say on the road: "Peringatan: kawasan kerap kemalangan di hadapan, Lebuhraya Karak. Pandu berhati-hati." */
export function areaPhrase(a: Pick<AreaAlert, 'kind' | 'title_ms' | 'title_en'>, lang: 'ms' | 'en'): string {
  const kind = AREA_KIND_LABEL[a.kind][lang].toLowerCase();
  return lang === 'ms'
    ? `Peringatan: ${kind} di hadapan, ${areaTitle(a, lang)}. Pandu berhati-hati.`
    : `Warning: ${kind} ahead, ${areaTitle(a, lang)}. Drive carefully.`;
}
