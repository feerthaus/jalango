import Anthropic from '@anthropic-ai/sdk';
import { config } from '../../config.js';
import type { Coordinates } from '../../types.js';
import { withUsagePolicy } from '../../lib/usageGuard.js';
import type { Place } from '../../types.js';
import { geocodeStreets, mergePlaces, searchOsm } from '../mapbox.js';
import { logMiss } from '../searchLearning.js';
import { runTool, TOOLS, type FoundPlace } from './tools.js';

/**
 * AI address finder: for an address our map search can't find ("Jalan P9C/1"),
 * Claude looks it up on the web (never Google Maps) to learn the area and a
 * landmark next to it, then finds that landmark with JalanGo's own search.
 * A business our map doesn't have (e.g. a small workshop) can still be pinned
 * from the street address a web page gives: that address is looked up on
 * Mapbox / OpenStreetMap and pinned as "approx" (on that street, not the door).
 * The pin always comes from our search, never from a web page or the model.
 */
const MODEL = 'claude-sonnet-5-5';
const MAX_ROUNDS = 6;
const SOFT_DEADLINE_MS = 22_000;

/** Google's map content may not feed a non-Google map: keep its pages out of the web search. */
const BLOCKED = ['google.com', 'google.com.my', 'goo.gl', 'g.page', 'g.co'];

const SYSTEM = `You help a Malaysian navigation app find a place or address its map search could not find. Drivers will go exactly where you pin, and people may be waiting there, so a wrong pin is worse than no pin.
1. Use web_search (at most a couple of searches) to learn where it is: the business's or building's own street address (lot/no., jalan, taman, postcode, town) if a page states it, otherwise the town/area.
2. Use search_place to look for the place itself on our map.
3. If search_place doesn't have the place but a web page gives its street address, use find_address with that address (e.g. "Jalan Warisan Sentral 2, Kota Warisan, 43900 Sepang"). It returns streets/addresses from our map.
4. Call report_location once:
   - precision "exact" ONLY if a search_place result IS the asked place or the premises at the asked address. A landmark merely nearby or a guess is NOT exact.
   - precision "approx" if a find_address result is the street (or address) a web page gives for this very place: same road name AND same town/postcode. Set place_name to the place's name.
   - otherwise precision "area" with place_id null, and say the area (e.g. "Presint 9, Putrajaya") — or "not_found" if even the area is unclear.
Only ids returned by search_place or find_address can be pinned. Never invent coordinates, addresses or places. Never pin a nearby landmark as if it were the place.
Write "note" in the app language given, one short sentence, e.g. "Jalan P9C/1 di Presint 9, Putrajaya, bersebelahan NADI Presint 9 Fasa 10." Keep "landmark_query" to the words to search for the chosen place.`;

const REPORT: Anthropic.Beta.BetaTool = {
  name: 'report_location',
  description: 'Give the final answer: which search_place result to pin, and how close it is to the asked address.',
  strict: true,
  input_schema: {
    type: 'object',
    properties: {
      place_id: { type: ['string', 'null'], description: 'id of a search_place result to pin; null if none fits' },
      precision: { type: 'string', enum: ['exact', 'approx', 'area', 'not_found'], description: 'exact: a search_place result IS the place; approx: a find_address result is the street/address the web gives for it; area: only the town/area is known (no pin); not_found' },
      place_name: { type: ['string', 'null'], description: 'the place’s own name as the web gives it (for approx), e.g. "KSS Service Proton Kota Warisan"' },
      area: { type: 'string', description: 'Town/area and state, e.g. "Presint 9, Putrajaya"' },
      landmark_query: { type: ['string', 'null'], description: 'search text that finds the pinned place on the map' },
      note: { type: 'string', description: 'one short sentence for the person, in the app language' },
    },
    required: ['place_id', 'precision', 'place_name', 'area', 'landmark_query', 'note'],
    additionalProperties: false,
  },
};

const FIND_ADDRESS: Anthropic.Beta.BetaTool = {
  name: 'find_address',
  description: 'Look up a street address (from a web page) on our map: Mapbox and OpenStreetMap streets and addresses in Malaysia. Returns up to 5 matches with ids you can pin as "approx".',
  strict: true,
  input_schema: {
    type: 'object',
    properties: { address: { type: 'string', description: 'street address as the web gives it, e.g. "Lot 5, Jalan Warisan Sentral 2, Kota Warisan, 43900 Sepang"' } },
    required: ['address'],
    additionalProperties: false,
  },
};

const isStreetLike = (p: Place) => p.kind === 'street' || p.kind === 'address';

/** A street address from the web → streets/addresses on our map (Mapbox first, then OpenStreetMap). */
export async function findAddress(address: string, near: Coordinates | undefined, found: Map<string, FoundPlace>, addressIds: Set<string>): Promise<unknown> {
  const q = address.trim().slice(0, 160);
  if (q.length < 5) throw new Error('address too short');
  const [mb, osm] = await Promise.all([geocodeStreets(q, near, 5).catch(() => [] as Place[]), searchOsm(q, near, 5)]);
  const hits = mergePlaces(mb.filter(isStreetLike), osm.filter(isStreetLike), 5);
  return {
    results: hits.map((p) => {
      const f: FoundPlace = { id: p.id, name: p.name, address: p.address, lat: p.coordinates.lat, lng: p.coordinates.lng };
      found.set(p.id, f);
      addressIds.add(p.id);
      return { id: p.id, name: p.name, address: p.address, kind: p.kind };
    }),
  };
}

export type Precision = 'exact' | 'approx' | 'area' | 'not_found';

export interface LocateResult {
  precision: Precision;
  place: FoundPlace | null;
  area: string;
  note: string;
  /** search text that finds the pinned place again (for a text-only saved redirect) */
  landmarkQuery: string | null;
  sources: { title: string; url: string }[];
}

let client: Anthropic | null = null;
export function setLocateClient(c: Anthropic | null): void {
  client = c;
}

export async function locateAddress(query: string, opts: { near?: Coordinates; lang: 'ms' | 'en'; now?: number }): Promise<LocateResult> {
  if (!config.anthropicKey) throw new Error('assistant not configured');
  const now = opts.now ?? Date.now();
  const started = Date.now();
  client ??= new Anthropic({ apiKey: config.anthropicKey, timeout: 20_000, maxRetries: 1 });
  const searchPlace = TOOLS.find((t) => t.name === 'search_place')!;
  const tools: Anthropic.Beta.BetaToolUnion[] = [
    { type: 'web_search_20260209', name: 'web_search', max_uses: 3, blocked_domains: BLOCKED, user_location: { type: 'approximate', country: 'MY', timezone: 'Asia/Kuala_Lumpur' } },
    searchPlace,
    FIND_ADDRESS,
    REPORT,
  ];
  const where = opts.near ? `${opts.near.lat.toFixed(2)}, ${opts.near.lng.toFixed(2)}` : 'unknown';
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    { role: 'user', content: `Address to find: "${query.slice(0, 120)}"\nPerson's approximate location: ${where}\nApp language: ${opts.lang === 'ms' ? 'Bahasa Melayu' : 'English'}` },
  ];
  const places = new Map<string, FoundPlace>();
  // ids that came from find_address (a street, not the place itself)
  const addressIds = new Set<string>();
  const sources = new Map<string, string>();
  const empty = (note: string): LocateResult => ({ precision: 'not_found', place: null, area: '', note, landmarkQuery: null, sources: [...sources].slice(0, 3).map(([url, title]) => ({ url, title })) });

  for (let round = 0; round < MAX_ROUNDS; round++) {
    if (round > 0 && Date.now() - started > SOFT_DEADLINE_MS) break;
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4096,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system: SYSTEM,
      tools,
      messages,
    });
    // Web pages it read, for "Sumber" links
    for (const b of res.content) {
      if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
        for (const r of b.content) if (r.type === 'web_search_result' && sources.size < 6) sources.set(r.url, r.title);
      }
    }
    if (res.stop_reason === 'refusal') return empty(opts.lang === 'ms' ? 'Maaf, alamat ini tak dapat dicari.' : 'Sorry, this address can’t be looked up.');
    if (res.stop_reason === 'pause_turn') {
      // the server-side search loop paused: resend as is to let it carry on
      messages.push({ role: 'assistant', content: res.content });
      continue;
    }
    const calls = res.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
    const report = calls.find((c) => c.name === 'report_location');
    if (report) {
      const r = report.input as { place_id: string | null; precision: Precision; place_name?: string | null; area: string; landmark_query: string | null; note: string };
      // Only a match gets a pin: a nearby landmark would send drivers to the wrong place.
      // A street from find_address is never "exact": it is the right street, not the door.
      const found = r.place_id ? places.get(r.place_id) ?? null : null;
      const fromAddress = found ? addressIds.has(found.id) : false;
      const pinned = found && (r.precision === 'exact' || r.precision === 'approx') ? found : null;
      let precision: Precision = pinned ? (fromAddress || r.precision === 'approx' ? 'approx' : 'exact') : r.precision === 'not_found' || !r.area ? 'not_found' : 'area';
      // "approx" needs a street from find_address; a POI the model only calls approx is not pinned
      let place = pinned;
      if (precision === 'approx' && !fromAddress) {
        place = null;
        precision = r.area ? 'area' : 'not_found';
      }
      const name = String(r.place_name ?? '').trim().slice(0, 120);
      if (place && precision === 'approx') place = { ...place, name: name || query.slice(0, 120), address: [place.name, place.address].filter(Boolean).join(', ') };
      const list = [...sources].slice(0, 3).map(([url, title]) => ({ url, title }));
      // Found on the web: show it to the admin (Admin › Carian) to add for everyone
      if (place) void logMiss(query, 'no_results', { note: `AI web (${precision}): ${list[0]?.url ?? ''}`.slice(0, 280), hint: { name: place.name, lat: place.lat, lng: place.lng } });
      return {
        precision,
        place,
        area: String(r.area ?? '').slice(0, 120),
        note: String(r.note ?? '').slice(0, 300),
        landmarkQuery: place && precision === 'exact' && r.landmark_query ? String(r.landmark_query).slice(0, 200) : null,
        sources: list,
      };
    }
    if (res.stop_reason !== 'tool_use' || !calls.length) break;
    messages.push({ role: 'assistant', content: res.content });
    const results = await Promise.all(
      calls.map(async (c): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
        try {
          const input = c.input as Record<string, unknown>;
          const out = await withUsagePolicy('optional', () => (c.name === 'find_address' ? findAddress(String(input.address ?? ''), opts.near, places, addressIds) : runTool(c.name, input, { near: opts.near, now, places })));
          return { type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(out) };
        } catch (err) {
          return { type: 'tool_result', tool_use_id: c.id, is_error: true, content: err instanceof Error ? err.message : 'tool failed' };
        }
      }),
    );
    messages.push({ role: 'user', content: results });
  }
  return empty(opts.lang === 'ms' ? 'Tak dapat pastikan lokasi alamat ini.' : 'Couldn’t pin down this address.');
}
