import { describe, expect, it } from 'vitest';
import { areaPhrase, areaTitle } from './areaAlertKinds';

describe('area alert text', () => {
  const a = { kind: 'blackspot' as const, title_ms: 'Lebuhraya Karak', title_en: 'Karak Highway' };
  it('speaks the kind and the place', () => {
    expect(areaPhrase(a, 'ms')).toBe('Peringatan: kawasan kerap kemalangan di hadapan, Lebuhraya Karak. Pandu berhati-hati.');
    expect(areaPhrase(a, 'en')).toBe('Warning: accident black spot ahead, Karak Highway. Drive carefully.');
  });
  it('falls back to the BM title when there is no English one', () => {
    expect(areaTitle({ title_ms: 'Jalan Ipoh–Lumut', title_en: null }, 'en')).toBe('Jalan Ipoh–Lumut');
  });
});
