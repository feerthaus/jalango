/**
 * Places JalanGo knows for sure (pilot pickup points, airport terminals),
 * shown above map search results in the Ride search. Map providers' data is
 * thin for terminals and pickup bays; ours is checked on site.
 */

export interface PinnedPlace {
  id: string;
  kind: 'pickup' | 'airport';
  name: string;
  note: string | null;
  lat: number;
  lng: number;
}

/** Extra words a terminal is searched by (BM and EN). */
const AIRPORT_ALIASES: Record<string, string> = {
  KUL1: 'klia klia1 klia t1 terminal 1 t1 kuala lumpur international airport',
  KUL2: 'klia2 klia 2 klia t2 terminal 2 t2 kuala lumpur international airport',
  SZB: 'subang skypark',
};
const COMMON = 'lapangan terbang airport pelepasan departure ketibaan arrival';

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Every word typed must appear (as a word start) in the place's name or aliases; "klia2" also matches "klia 2". */
export function matchPinned(query: string, places: (PinnedPlace & { aliases?: string })[], limit = 4): PinnedPlace[] {
  const words = norm(query).split(' ').filter(Boolean);
  if (words.length === 0 || norm(query).length < 2) return [];
  const hits = places.filter((p) => {
    const hay = ` ${norm(`${p.name} ${p.note ?? ''} ${p.aliases ?? ''}`)} `;
    const compact = hay.replace(/ /g, '');
    return words.every((w) => hay.includes(` ${w}`) || compact.includes(w));
  });
  // pickup points first (they are the exact spot), then airports
  return hits.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'pickup' ? -1 : 1)).slice(0, limit);
}

/** Build the list from the pilot's pickup points and the airport list. */
export function pinnedPlaces(
  pickups: { id: string; name_ms: string; name_en: string; note_ms: string | null; note_en: string | null; lat: number; lng: number }[],
  airports: { code: string; name: string; lat: number; lng: number }[],
  lang: 'ms' | 'en',
): (PinnedPlace & { aliases?: string })[] {
  return [
    ...pickups.map((p) => ({
      id: `pp-${p.id}`,
      kind: 'pickup' as const,
      name: lang === 'en' ? p.name_en : p.name_ms,
      note: lang === 'en' ? p.note_en : p.note_ms,
      lat: p.lat,
      lng: p.lng,
      aliases: `${p.name_ms} ${p.name_en} e hailing ehailing grab pickup ambil ${COMMON}`,
    })),
    ...airports.map((a) => ({ id: `ap-${a.code}`, kind: 'airport' as const, name: a.name, note: null, lat: a.lat, lng: a.lng, aliases: `${AIRPORT_ALIASES[a.code] ?? ''} ${COMMON}` })),
  ];
}
