import type { RouteStep } from '@/types';

export type VoiceLang = 'ms' | 'en';
export type VoiceStage = 'far' | 'near' | 'now';

/** Spoken distance, rounded the way people say it. */
export function spokenDistance(m: number, lang: VoiceLang): string {
  if (m >= 950) {
    const km = Math.round(m / 500) / 2; // nearest 0.5 km
    const n = Number.isInteger(km) ? String(km) : km.toFixed(1).replace('.', lang === 'ms' ? ' perpuluhan ' : ' point ');
    return lang === 'ms' ? `${n} kilometer` : `${n} kilometre${km === 1 ? '' : 's'}`;
  }
  const r = m >= 300 ? Math.round(m / 100) * 100 : Math.max(50, Math.round(m / 50) * 50);
  return lang === 'ms' ? `${r} meter` : `${r} metres`;
}

const ORDINAL_MS = ['pertama', 'kedua', 'ketiga', 'keempat', 'kelima', 'keenam'];
const ORDINAL_EN = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];

/** First two signposted destinations of a ramp ("Johor Bahru, Kuala Lumpur"). */
function towards(step: RouteStep): string | null {
  if (!step.destinations) return null;
  // Mapbox format: "E37, E2: KLIA, Puchong, Putrajaya" — road numbers before the colon, places after it
  const places = step.destinations.includes(':') ? step.destinations.slice(step.destinations.indexOf(':') + 1) : step.destinations;
  const t = places.split(/[,;]/).map((s) => s.trim()).filter(Boolean).slice(0, 2);
  return t.length ? t.join(' / ') : null;
}

function road(step: RouteStep): string | null {
  if (step.roadRef && step.roadName) return `${step.roadName}`;
  return step.roadName ?? step.roadRef ?? null;
}

/** A turn at a junction with traffic lights (not a roundabout, ramp, fork or the start/end). */
export function turnAtSignal(step: RouteStep): boolean {
  if (!step.atSignal) return false;
  const { type, modifier } = step.maneuver;
  if (!['turn', 'continue', 'end of road', 'new name'].includes(type)) return false;
  return Boolean(modifier && modifier !== 'straight');
}

/**
 * How much to say about where a maneuver goes:
 *  full: road and signposted places (the screen)
 *  road: the road, or the places only when the road has no name (spoken "near")
 *  bare: just the action (spoken "far" and "now", where the road was already said or is on screen)
 */
export type ActionDetail = 'full' | 'road' | 'bare';

/** What to do at a maneuver, in Malay (generated from the maneuver, not the provider's English text). */
export function malayAction(step: RouteStep, detail: ActionDetail = 'full'): string {
  const { type, modifier, exit } = step.maneuver;
  const side = modifier?.includes('left') ? 'kiri' : modifier?.includes('right') ? 'kanan' : null;
  const name = detail === 'bare' ? null : road(step);
  const toward = detail === 'bare' || (detail === 'road' && name) ? null : towards(step);
  const onto = (name ? ` ke ${name}` : '') + (toward ? ` menghala ${toward}` : '');

  if (type === 'arrive') return 'anda akan sampai ke destinasi';
  if (type === 'roundabout' || type === 'rotary' || type === 'roundabout turn') {
    const nth = exit ? ORDINAL_MS[exit - 1] ?? `ke-${exit}` : null;
    return nth ? `di bulatan, ambil jalan keluar ${nth}${onto}` : `masuk bulatan${onto}`;
  }
  if (type === 'off ramp') return `ambil susur keluar${side ? ` di sebelah ${side}` : ''}${onto}`;
  if (type === 'on ramp') return `masuk susur${side ? ` di sebelah ${side}` : ''}${onto}`;
  if (type === 'fork') return `di simpang, ikut sebelah ${side ?? 'kiri'}${onto}`;
  if (type === 'merge') return `masuk ke laluan${side ? ` sebelah ${side}` : ''}${onto}`;
  // "di lampu isyarat, belok kiri ke …": the easiest way to tell which junction
  const at = detail !== 'bare' && turnAtSignal(step) ? 'di lampu isyarat, ' : '';
  switch (modifier) {
    case 'uturn':
      return `${at}buat pusingan U${onto}`;
    case 'sharp left':
    case 'sharp right':
      return `${at}belok tajam ke ${side}${onto}`;
    case 'slight left':
    case 'slight right':
      return `${at}condong ke ${side}${onto}`;
    case 'left':
    case 'right':
      return `${at}belok ${side}${onto}`;
    default:
      return name ? `teruskan ke ${name}` : 'teruskan lurus';
  }
}

function englishAction(step: RouteStep, detail: ActionDetail = 'full'): string {
  const { type, modifier, exit } = step.maneuver;
  if (type === 'arrive') return 'you will arrive at your destination';
  if (detail === 'bare') return englishBare(step);
  if ((type === 'roundabout' || type === 'rotary') && exit) {
    const name = road(step);
    return `at the roundabout, take the ${ORDINAL_EN[exit - 1] ?? `exit ${exit}`} exit${name ? ` onto ${name}` : ''}`;
  }
  // Provider text is already good English ("Turn right onto Jalan Ampang")
  let t = step.instruction.replace(/\.$/, '');
  // Spoken: the road is enough, drop the signposted places after it
  if (detail === 'road' && step.roadName) t = t.replace(/,?\s+towards?\s+.*$/i, '') || t;
  const text = t ? t.charAt(0).toLowerCase() + t.slice(1) : modifier ? englishBare(step) : 'continue';
  return turnAtSignal(step) ? `at the traffic lights, ${text}` : text;
}

/** Just the action, no road: "turn left", "take the second exit". */
function englishBare(step: RouteStep): string {
  const { type, modifier, exit } = step.maneuver;
  const side = modifier?.includes('left') ? 'left' : modifier?.includes('right') ? 'right' : null;
  if (type === 'roundabout' || type === 'rotary' || type === 'roundabout turn') {
    return exit ? `at the roundabout, take the ${ORDINAL_EN[exit - 1] ?? `exit ${exit}`} exit` : 'enter the roundabout';
  }
  if (type === 'off ramp') return `take the exit${side ? ` on the ${side}` : ''}`;
  if (type === 'on ramp') return `take the ramp${side ? ` on the ${side}` : ''}`;
  if (type === 'fork') return `keep ${side ?? 'left'}`;
  if (type === 'merge') return 'merge';
  switch (modifier) {
    case 'uturn':
      return 'make a U-turn';
    case 'sharp left':
    case 'sharp right':
      return `turn sharp ${side}`;
    case 'slight left':
    case 'slight right':
      return `bear ${side}`;
    case 'left':
    case 'right':
      return `turn ${side}`;
    default:
      return 'continue straight';
  }
}

/**
 * The sentence to speak for the upcoming maneuver, kept short (drivers said the
 * voice talked too much): the road is named once, at "near".
 *  far:  "Dalam 2 kilometer, belok kanan"
 *  near: "Dalam 300 meter, belok kanan ke Jalan Ampang"
 *  now:  "Belok kanan"
 */
export function maneuverPhrase(step: RouteStep, distanceM: number, lang: VoiceLang, stage: VoiceStage): string {
  const ms = lang === 'ms';
  if (step.maneuver.type === 'arrive') {
    if (stage === 'now' || distanceM < 60) return ms ? 'Anda telah sampai' : 'You have arrived';
    return ms ? `Destinasi dalam ${spokenDistance(distanceM, lang)}` : `Destination in ${spokenDistance(distanceM, lang)}`;
  }
  const detail: ActionDetail = stage === 'near' ? 'road' : 'bare';
  const action = ms ? malayAction(step, detail) : englishAction(step, detail);
  if (stage === 'now') return capitalise(action);
  const d = spokenDistance(distanceM, lang);
  return ms ? `Dalam ${d}, ${action}` : `In ${d}, ${action}`;
}

export const PHRASES = {
  start: { ms: 'Memulakan navigasi.', en: 'Starting navigation.' },
  reroute: { ms: 'Mengira semula laluan.', en: 'Recalculating.' },
  arrived: { ms: 'Anda telah sampai.', en: 'You have arrived.' },
} as const;

/** Distances at which to announce, scaled up at highway speed. */
export function stageThresholds(speedMps: number | null): Record<VoiceStage, number> {
  const fast = (speedMps ?? 0) > 20; // ~72 km/h
  return fast ? { far: 2000, near: 600, now: 120 } : { far: 1000, near: 300, now: 60 };
}

/** Instruction text for the screen: Malay generated from the maneuver, or the provider's English. */
export function displayInstruction(step: RouteStep, lang: VoiceLang): string {
  if (lang === 'en') return step.instruction && !turnAtSignal(step) ? step.instruction : capitalise(englishAction(step));
  if (step.maneuver.type === 'arrive') return 'Sampai di destinasi';
  if (step.maneuver.type === 'depart') return road(step) ? `Mula di ${road(step)}` : 'Mula perjalanan';
  return capitalise(malayAction(step));
}

function capitalise(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * The short action for the banner, read at a glance while driving: "Belok kiri",
 * "Bulatan: keluar ke-2", "Ikut kanan". The road goes on its own line under it.
 */
export function shortInstruction(step: RouteStep, lang: VoiceLang): string {
  const { type, modifier, exit } = step.maneuver;
  const ms = lang === 'ms';
  const side = modifier?.includes('left') ? (ms ? 'kiri' : 'left') : modifier?.includes('right') ? (ms ? 'kanan' : 'right') : null;
  if (type === 'arrive') return ms ? 'Sampai' : 'Arrive';
  if (type === 'depart') return ms ? 'Mula' : 'Start';
  if (type === 'roundabout' || type === 'rotary' || type === 'roundabout turn') {
    if (!exit) return ms ? 'Masuk bulatan' : 'Enter the roundabout';
    return ms ? `Bulatan: keluar ke-${exit}` : `Roundabout: exit ${exit}`;
  }
  if (type === 'off ramp') return ms ? `Keluar${side ? ` ${side}` : ''}` : `Exit${side ? ` ${side}` : ''}`;
  if (type === 'on ramp') return ms ? `Masuk susur${side ? ` ${side}` : ''}` : `Take the ramp${side ? ` ${side}` : ''}`;
  if (type === 'fork') return ms ? `Ikut ${side ?? 'kiri'}` : `Keep ${side ?? 'left'}`;
  if (type === 'merge') return ms ? 'Masuk laluan' : 'Merge';
  switch (modifier) {
    case 'uturn':
      return ms ? 'Pusingan U' : 'U-turn';
    case 'sharp left':
    case 'sharp right':
      return ms ? `Belok tajam ${side}` : `Sharp ${side}`;
    case 'slight left':
    case 'slight right':
      return ms ? `Condong ${side}` : `Bear ${side}`;
    case 'left':
    case 'right':
      return ms ? `Belok ${side}` : `Turn ${side}`;
    default:
      return ms ? 'Terus' : 'Continue';
  }
}

/** Where the maneuver takes you, for the line under the short action: the road, else the signposted places. */
export function maneuverTarget(step: RouteStep): string | null {
  if (step.roadName) return step.roadName;
  // No name: the signposted places, else the road numbers ("142; M1" → "142 / M1")
  return towards(step) ?? (step.roadRef ? step.roadRef.split(/\s*;\s*/).join(' / ') : null);
}
