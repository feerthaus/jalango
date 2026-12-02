import type { AreaAlert, ReportType, TrafficReport } from '@/types';

/**
 * Share cards: an image (for WhatsApp, Facebook, Instagram) warning friends
 * and family about a community report or a warning area, with a link that
 * opens the spot in JalanGo. This file builds the card's words; the drawing
 * is in components/share/shareCardImage.ts.
 */

export type Lang = 'ms' | 'en';
export type CardTone = 'red' | 'amber' | 'sky' | 'orange' | 'blue' | 'ink';

export interface ShareCardSpec {
  tone: CardTone;
  /** small label above the title, e.g. "LAPORAN KOMUNITI" */
  badge: string;
  title: string;
  /** up to 3 short lines */
  lines: string[];
  /** footer line under the site name */
  tagline: string;
  /** always shown: community data, not official */
  disclaimer: string;
  /** opens the spot in JalanGo (with utm tags) */
  url: string;
  /** message that goes with the image */
  text: string;
  fileName: string;
}

/**
 * Reports that may be shared as a card: every type, police and roadblocks
 * (SJR) included, since warning other drivers is what JalanGo is for (owner's
 * decision, 2 Dec 2026). Those expire after 2 hours, and the card says how old
 * the report is.
 */
export const CARD_REPORT_TYPES: ReportType[] = ['accident', 'congestion', 'road_closure', 'hazard', 'flood', 'breakdown', 'construction', 'police', 'roadblock', 'speed_camera'];
export const canShareReportCard = (type: ReportType) => CARD_REPORT_TYPES.includes(type);

const REPORT_LABEL: Record<string, { ms: string; en: string; tone: CardTone }> = {
  accident: { ms: 'Kemalangan', en: 'Accident', tone: 'red' },
  congestion: { ms: 'Kesesakan', en: 'Traffic jam', tone: 'orange' },
  road_closure: { ms: 'Jalan ditutup', en: 'Road closed', tone: 'red' },
  hazard: { ms: 'Bahaya di jalan', en: 'Road hazard', tone: 'amber' },
  flood: { ms: 'Banjir', en: 'Flood', tone: 'sky' },
  breakdown: { ms: 'Kenderaan rosak', en: 'Broken-down vehicle', tone: 'amber' },
  construction: { ms: 'Kerja jalan', en: 'Roadworks', tone: 'amber' },
  police: { ms: 'Polis', en: 'Police', tone: 'blue' },
  roadblock: { ms: 'Sekatan jalan raya (SJR)', en: 'Police roadblock', tone: 'blue' },
  speed_camera: { ms: 'Kamera AWAS', en: 'AWAS camera', tone: 'amber' },
};

const AREA_LABEL: Record<AreaAlert['kind'], { ms: string; en: string; tone: CardTone }> = {
  blackspot: { ms: 'Kawasan kerap kemalangan', en: 'Accident black spot', tone: 'red' },
  incident: { ms: 'Kejadian dilaporkan', en: 'Reported incident', tone: 'amber' },
  road_closure: { ms: 'Jalan ditutup', en: 'Road closed', tone: 'red' },
  flood: { ms: 'Kawasan banjir', en: 'Flood area', tone: 'sky' },
  landslide: { ms: 'Tanah runtuh', en: 'Landslide', tone: 'orange' },
  roadworks: { ms: 'Kerja jalan', en: 'Roadworks', tone: 'amber' },
};

/** "/?tempat=lat,lng&utm_campaign=…" on our site: opens the spot on the map. */
export function spotUrl(site: string, lat: number, lng: number, campaign: string): string {
  const p = new URLSearchParams({ tempat: `${lat.toFixed(6)},${lng.toFixed(6)}`, utm_campaign: campaign });
  return `${site}/?${p.toString()}`;
}

/** "baru tadi", "12 minit lalu", "3 jam lalu", "2 hari lalu" (and English). */
export function ago(iso: string, lang: Lang, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (m < 2) return lang === 'ms' ? 'baru tadi' : 'just now';
  if (m < 60) return lang === 'ms' ? `${m} minit lalu` : `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return lang === 'ms' ? `${h} jam lalu` : `${h} h ago`;
  const d = Math.round(h / 24);
  return lang === 'ms' ? `${d} hari lalu` : `${d} day${d > 1 ? 's' : ''} ago`;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export function reportCard(r: Pick<TrafficReport, 'report_type' | 'description' | 'latitude' | 'longitude' | 'created_at' | 'confirm_count' | 'flood_passable'>, lang: Lang, site: string, now = Date.now()): ShareCardSpec | null {
  if (!canShareReportCard(r.report_type)) return null;
  const label = REPORT_LABEL[r.report_type];
  const lines: string[] = [];
  if (r.report_type === 'flood' && typeof r.flood_passable === 'boolean') {
    lines.push(r.flood_passable ? (lang === 'ms' ? 'Kereta masih boleh lalu, perlahan' : 'Cars can still pass, slowly') : lang === 'ms' ? 'TAK BOLEH LALU' : 'IMPASSABLE');
  }
  if (r.description?.trim()) lines.push(clip(r.description.trim(), 90));
  lines.push(
    lang === 'ms'
      ? `Dilaporkan ${ago(r.created_at, lang, now)}${r.confirm_count > 0 ? ` · ${r.confirm_count} pengesahan` : ''}`
      : `Reported ${ago(r.created_at, lang, now)}${r.confirm_count > 0 ? ` · confirmed ${r.confirm_count}×` : ''}`,
  );
  const title = label[lang];
  const url = spotUrl(site, r.latitude, r.longitude, `report-card-${r.report_type}`);
  return {
    tone: label.tone,
    badge: lang === 'ms' ? 'LAPORAN KOMUNITI' : 'COMMUNITY REPORT',
    title,
    lines: lines.slice(0, 3),
    tagline: lang === 'ms' ? 'Navigasi percuma untuk jalan Malaysia' : 'Free navigation for Malaysian roads',
    disclaimer: lang === 'ms' ? 'Laporan pengguna JalanGo, belum disahkan pihak berkuasa.' : 'Reported by JalanGo users, not verified by the authorities.',
    url,
    text: lang === 'ms' ? `⚠️ ${title} dilaporkan di sini. Lihat lokasi dan elak di JalanGo:` : `⚠️ ${title} reported here. See the spot and avoid it on JalanGo:`,
    fileName: `jalango-${r.report_type}.png`,
  };
}

export function areaCard(a: Pick<AreaAlert, 'kind' | 'title_ms' | 'title_en' | 'latitude' | 'longitude' | 'incidents' | 'fatal' | 'source_name' | 'source_date'>, lang: Lang, site: string): ShareCardSpec {
  const label = AREA_LABEL[a.kind];
  const place = lang === 'en' && a.title_en ? a.title_en : a.title_ms;
  const lines = [
    clip(place, 70),
    a.incidents > 0
      ? lang === 'ms'
        ? `${a.incidents} kejadian dilaporkan${a.fatal > 0 ? ` · ${a.fatal} maut` : ''}`
        : `${a.incidents} incident${a.incidents > 1 ? 's' : ''} reported${a.fatal > 0 ? ` · ${a.fatal} fatal` : ''}`
      : '',
    lang === 'ms' ? `Sumber: ${clip(a.source_name, 40)} · ${a.source_date}` : `Source: ${clip(a.source_name, 40)} · ${a.source_date}`,
  ].filter(Boolean);
  return {
    tone: label.tone,
    badge: lang === 'ms' ? 'AMARAN KAWASAN' : 'AREA WARNING',
    title: label[lang],
    lines,
    tagline: lang === 'ms' ? 'Navigasi percuma untuk jalan Malaysia' : 'Free navigation for Malaysian roads',
    disclaimer: lang === 'ms' ? 'Anggaran daripada sumber awam. Pandu berhati-hati.' : 'Estimated from public sources. Drive carefully.',
    url: spotUrl(site, a.latitude, a.longitude, `area-card-${a.kind}`),
    text: lang === 'ms' ? `⚠️ ${label.ms}: ${place}. Pandu berhati-hati. Lihat di JalanGo:` : `⚠️ ${label.en}: ${place}. Drive carefully. See it on JalanGo:`,
    fileName: `jalango-${a.kind}.png`,
  };
}
