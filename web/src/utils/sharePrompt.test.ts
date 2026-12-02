import { describe, expect, it } from 'vitest';
import { EMPTY_PROMPT, parsePromptState, shouldAskToShare } from './sharePrompt';

const DAY = 86_400_000;
const now = Date.parse('2026-12-02T10:00:00Z');

describe('share prompt after a trip', () => {
  it('waits for the second finished trip', () => {
    expect(shouldAskToShare({ ...EMPTY_PROMPT, arrivals: 1 }, now)).toBe(false);
    expect(shouldAskToShare({ ...EMPTY_PROMPT, arrivals: 2 }, now)).toBe(true);
  });
  it('asks at most once every 14 days', () => {
    expect(shouldAskToShare({ ...EMPTY_PROMPT, arrivals: 5, lastAskedAt: now - 13 * DAY }, now)).toBe(false);
    expect(shouldAskToShare({ ...EMPTY_PROMPT, arrivals: 5, lastAskedAt: now - 14 * DAY }, now)).toBe(true);
  });
  it('never again after sharing or "don’t ask again"', () => {
    expect(shouldAskToShare({ ...EMPTY_PROMPT, arrivals: 9, optedOut: true }, now)).toBe(false);
    expect(shouldAskToShare({ ...EMPTY_PROMPT, arrivals: 9, shared: true }, now)).toBe(false);
  });
  it('reads stored state safely', () => {
    expect(parsePromptState(null)).toEqual(EMPTY_PROMPT);
    expect(parsePromptState('not json')).toEqual(EMPTY_PROMPT);
    expect(parsePromptState('{"arrivals":3.7,"lastAskedAt":"x","optedOut":"yes","shared":true}')).toEqual({ arrivals: 3, lastAskedAt: null, optedOut: false, shared: true });
  });
});
