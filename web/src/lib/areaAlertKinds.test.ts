import { describe, expect, it } from 'vitest';
import { areaPhrase, areaTitle } from './areaAlertKinds';

describe('area alert text', () => {
  const a = { kind: 'blackspot' as const, title_ms: 'Lebuhraya Karak', title_en: 'Karak Highway' };
  it('speaks only the kind, short', () => {
    expect(areaPhrase(a, 'ms')).toBe('Kawasan kerap kemalangan di hadapan. Pandu berhati-hati.');
    expect(areaPhrase(a, 'en')).toBe('Accident black spot ahead. Drive carefully.');
  });
  it('falls back to the BM title when there is no English one', () => {
    expect(areaTitle({ title_ms: 'Jalan Ipoh–Lumut', title_en: null }, 'en')).toBe('Jalan Ipoh–Lumut');
  });
});
