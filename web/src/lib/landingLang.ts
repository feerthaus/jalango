/**
 * Posters for business owners come in BM, English and Chinese, each with its
 * own QR campaign (rekrut_peniaga_en, rekrut_peniaga_zh…). Someone who scans
 * the English or Chinese poster should land on /business in English, not
 * Malay. The app has no Chinese yet, so the Chinese poster lands in English
 * with a short Chinese welcome on top.
 *
 * Only applied when the visitor has never picked a language themselves.
 */
export interface LandingLang {
  lang: 'ms' | 'en' | null;
  /** show the short Chinese welcome */
  zh: boolean;
}

export function landingLang(search: string): LandingLang {
  const q = new URLSearchParams(search);
  const explicit = (q.get('lang') ?? '').toLowerCase();
  const campaign = (q.get('utm_campaign') ?? '').toLowerCase();
  const zh = explicit === 'zh' || /(^|_)zh$/.test(campaign);
  if (explicit === 'ms' || explicit === 'en') return { lang: explicit, zh: false };
  if (zh || explicit === 'zh' || /(^|_)en$/.test(campaign)) return { lang: 'en', zh };
  return { lang: null, zh: false };
}

/** The short Chinese welcome (simplified Chinese, Malaysian usage). */
export const ZH_WELCOME = {
  title: '欢迎！在 JalanGo 登记您的生意',
  body: '首 6 个月免费。登入后填写下面的表格（英文），上传店面照片，我们审核后您的店就会出现在地图和搜索上。需要帮助？请在 WhatsApp 联系我们。',
};
