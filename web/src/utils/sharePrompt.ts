/**
 * "Kongsi JalanGo" after a trip: asked rarely and politely. Only after the
 * second finished trip, at most once every 14 days, never again once the
 * person shared or said "don't ask again". Kept on this device only.
 */

export interface SharePromptState {
  /** finished navigations on this device */
  arrivals: number;
  /** when the prompt was last shown (ms) */
  lastAskedAt: number | null;
  /** "Jangan tanya lagi" */
  optedOut: boolean;
  /** shared from the prompt once */
  shared: boolean;
}

export const SHARE_PROMPT = { minArrivals: 2, gapDays: 14 } as const;
/** "Sokong JalanGo" after a trip: later and rarer than the share prompt (5th trip, at most monthly). */
export const SUPPORT_PROMPT = { minArrivals: 5, gapDays: 30 } as const;
const KEY = 'jalango:share-prompt';
const SUPPORT_KEY = 'jalango:support-prompt';
const DAY = 86_400_000;

export const EMPTY_PROMPT: SharePromptState = { arrivals: 0, lastAskedAt: null, optedOut: false, shared: false };

export function shouldAskToShare(s: SharePromptState, now: number, rule: { minArrivals: number; gapDays: number } = SHARE_PROMPT): boolean {
  if (s.optedOut || s.shared || s.arrivals < rule.minArrivals) return false;
  return s.lastAskedAt === null || now - s.lastAskedAt >= rule.gapDays * DAY;
}

export function parsePromptState(raw: string | null): SharePromptState {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<SharePromptState> | null;
    if (!v || typeof v !== 'object') return EMPTY_PROMPT;
    return {
      arrivals: Number.isFinite(v.arrivals) ? Math.max(0, Math.floor(v.arrivals as number)) : 0,
      lastAskedAt: Number.isFinite(v.lastAskedAt) ? (v.lastAskedAt as number) : null,
      optedOut: v.optedOut === true,
      shared: v.shared === true,
    };
  } catch {
    return EMPTY_PROMPT;
  }
}

export function loadPromptState(key: 'share' | 'support' = 'share'): SharePromptState {
  try {
    return parsePromptState(localStorage.getItem(key === 'share' ? KEY : SUPPORT_KEY));
  } catch {
    return EMPTY_PROMPT;
  }
}

export function savePromptState(s: SharePromptState, key: 'share' | 'support' = 'share'): void {
  try {
    localStorage.setItem(key === 'share' ? KEY : SUPPORT_KEY, JSON.stringify(s));
  } catch {
    /* private mode: the prompt just won't remember */
  }
}
