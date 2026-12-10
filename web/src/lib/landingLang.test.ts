import { describe, expect, it } from 'vitest';
import { landingLang } from './landingLang';

describe('landingLang', () => {
  it('reads the poster campaign', () => {
    expect(landingLang('?utm_source=poster&utm_campaign=rekrut_peniaga_en')).toEqual({ lang: 'en', zh: false });
    expect(landingLang('?utm_campaign=rekrut_peniaga_zh')).toEqual({ lang: 'en', zh: true });
    expect(landingLang('?utm_campaign=rekrut_peniaga')).toEqual({ lang: null, zh: false });
    expect(landingLang('?utm_campaign=rekrut_homestay_sewa')).toEqual({ lang: null, zh: false });
  });
  it('lets ?lang= win', () => {
    expect(landingLang('?lang=ms&utm_campaign=rekrut_peniaga_en')).toEqual({ lang: 'ms', zh: false });
    expect(landingLang('?lang=EN')).toEqual({ lang: 'en', zh: false });
    expect(landingLang('?lang=zh')).toEqual({ lang: 'en', zh: true });
  });
  it('ignores campaigns that only contain the letters', () => {
    expect(landingLang('?utm_campaign=zhafran_promo')).toEqual({ lang: null, zh: false });
    expect(landingLang('?utm_campaign=green')).toEqual({ lang: null, zh: false });
    expect(landingLang('')).toEqual({ lang: null, zh: false });
  });
});
