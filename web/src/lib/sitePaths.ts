/**
 * The public website's address and what search engines may index. Plain
 * TypeScript with no imports, so both the app and vite.config.ts (robots.txt,
 * sitemap.xml, index.html) use the same values.
 *
 * Change the address in one place: set VITE_SITE_URL (e.g. https://jalango.my)
 * in the build environment. Without it, the Netlify address is used.
 */
export const DEFAULT_SITE_URL = 'https://jalango.netlify.app';

/** "https://x.my/" or " https://x.my " → "https://x.my"; anything that isn't http(s) falls back to the default. */
export function normaliseSiteUrl(raw: string | null | undefined): string {
  const s = (raw ?? '').trim().replace(/\/+$/, '');
  return /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(s) ? s : DEFAULT_SITE_URL;
}

/** Public pages listed in sitemap.xml (the map app is "/", the homepage "/home"). */
export const SITEMAP_PATHS: { path: string; priority: string; changefreq: 'daily' | 'weekly' | 'monthly' }[] = [
  { path: '/home', priority: '1.0', changefreq: 'weekly' },
  { path: '/', priority: '0.9', changefreq: 'weekly' },
  { path: '/sewa', priority: '0.8', changefreq: 'daily' },
  { path: '/explore', priority: '0.6', changefreq: 'weekly' },
  { path: '/business', priority: '0.6', changefreq: 'monthly' },
  { path: '/reports', priority: '0.5', changefreq: 'daily' },
  { path: '/cuti-sekolah', priority: '0.7', changefreq: 'monthly' },
  { path: '/banjir', priority: '0.7', changefreq: 'monthly' },
  { path: '/privacy', priority: '0.3', changefreq: 'monthly' },
  { path: '/terms', priority: '0.3', changefreq: 'monthly' },
];

/** The registered business behind JalanGo (SSM, Registration of Businesses Act 1956). Public information. */
export const OPERATOR = {
  name: 'Circuit Tree Labs Services',
  /** new format (old format) */
  registration: '202603106227 (JM1043289-W)',
  address: 'A-2-3AB, Ostia Bangi Business Avenue, 43650 Bandar Baru Bangi, Selangor',
} as const;

/** "/": the app's own title (search results show it for jalango.my). */
export const HOME_TITLE = 'JalanGo: navigasi untuk jalan Malaysia';
export const DEFAULT_DESCRIPTION = 'JalanGo: navigasi untuk jalan Malaysia. Panduan suara BM, laporan trafik, laluan elak jem dari komuniti dan harga minyak. Percuma.';

/** Text in Malay and English (same shape as the app's Msg). */
export type MetaText = { ms: string; en: string };
export interface PageText {
  title: MetaText;
  description: MetaText;
}

/**
 * Titles and descriptions of the public pages, in one place: the pages use them
 * (usePageMeta) and the build writes them into each page's static HTML, so
 * search engines and link previews see the right page before any script runs.
 */
export const PAGE_TEXT = {
  home: {
    title: { ms: 'Navigasi, tempat menarik & bisnes tempatan Malaysia', en: 'Navigation, places & local businesses in Malaysia' },
    description: {
      ms: 'JalanGo: navigasi percuma untuk jalan Malaysia dengan panduan suara BM. Cari homestay, kereta sewa dan makan, cuba demo e-hailing JalanGo Ride, atau daftar bisnes anda.',
      en: 'JalanGo: free navigation for Malaysian roads with Malay voice guidance. Find homestays, rental cars and food, try the JalanGo Ride ride-hailing demo, or list your business.',
    },
  },
  explore: {
    title: { ms: 'Teroka', en: 'Explore' },
    description: {
      ms: 'Cari stesen minyak, R&R, homestay, kereta sewa, makan, cas EV, parkir dan hospital berdekatan di Malaysia.',
      en: 'Find nearby petrol stations, R&R stops, homestays, rental cars, food, EV charging, parking and hospitals in Malaysia.',
    },
  },
  sewa: {
    title: { ms: 'Sewa & Makan', en: 'Rent & Food' },
    description: {
      ms: 'Homestay, kereta sewa dan kedai makan yang pemiliknya disemak JalanGo. Hubungi terus melalui WhatsApp.',
      en: 'Homestays, rental cars and food businesses whose owners JalanGo has checked. Contact them directly on WhatsApp.',
    },
  },
  business: {
    title: { ms: 'Daftar bisnes', en: 'List your business' },
    description: {
      ms: 'Senaraikan homestay, kereta sewa atau kedai makan anda di JalanGo. Percuma untuk bermula, disemak oleh pasukan JalanGo.',
      en: 'List your homestay, rental car or food business on JalanGo. Free to start, checked by the JalanGo team.',
    },
  },
  reports: {
    title: { ms: 'Laporan jalan', en: 'Road reports' },
    description: {
      ms: 'Laporan komuniti terkini: kemalangan, kesesakan, polis, banjir dan kerja jalan di Malaysia.',
      en: 'Latest community reports: accidents, jams, police, floods and roadworks in Malaysia.',
    },
  },
  cutiSekolah: {
    title: { ms: 'Panduan memandu cuti sekolah & balik kampung', en: 'School holiday & balik kampung driving guide' },
    description: {
      ms: 'Cara elak jem cuti sekolah dan balik kampung: bandingkan laluan dan tol, semak risiko laluan, amaran polis, SJR dan kamera AWAS, R&R sepanjang jalan, konvoi dan kongsi lokasi live dengan keluarga. Percuma di JalanGo.',
      en: 'Beat the school holiday and balik kampung jams: compare routes and tolls, check route risks, police, roadblock and AWAS camera alerts, R&R stops along the way, convoys and live location for family. Free on JalanGo.',
    },
  },
  banjir: {
    title: { ms: 'Musim banjir: elak jalan banjir', en: 'Flood season: avoid flooded roads' },
    description: {
      ms: 'Laporan banjir daripada pemandu: boleh lalu atau tidak, laluan yang mengelak jalan banjir, amaran cuaca MetMalaysia dan cara kongsi amaran dengan keluarga. Jangan redah air banjir.',
      en: 'Flood reports from drivers: passable or not, routes that avoid flooded roads, MetMalaysia weather warnings and how to share warnings with family. Never drive through floodwater.',
    },
  },
  privacy: { title: { ms: 'Dasar Privasi', en: 'Privacy Policy' }, description: { ms: DEFAULT_DESCRIPTION, en: DEFAULT_DESCRIPTION } },
  terms: { title: { ms: 'Terma Penggunaan', en: 'Terms of Use' }, description: { ms: DEFAULT_DESCRIPTION, en: DEFAULT_DESCRIPTION } },
} satisfies Record<string, PageText>;

/** Pages that get their own static HTML at build time (Malay: the site's language). */
export const STATIC_PAGES: { path: string; text: PageText }[] = [
  { path: '/home', text: PAGE_TEXT.home },
  { path: '/explore', text: PAGE_TEXT.explore },
  { path: '/sewa', text: PAGE_TEXT.sewa },
  { path: '/business', text: PAGE_TEXT.business },
  { path: '/reports', text: PAGE_TEXT.reports },
  { path: '/cuti-sekolah', text: PAGE_TEXT.cutiSekolah },
  { path: '/banjir', text: PAGE_TEXT.banjir },
  { path: '/privacy', text: PAGE_TEXT.privacy },
  { path: '/terms', text: PAGE_TEXT.terms },
];

const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The built index.html with one page's title, description, canonical URL and
 * link-preview tags, so it can be served as that page's own HTML.
 */
export function pageHtml(indexHtml: string, site: string, path: string, title: string, description: string): string {
  const url = `${site}${path}`;
  let html = indexHtml.replace(/<title>[^<]*<\/title>/, `<title>${escHtml(title)}</title>`);
  html = html.replace(/(<meta name="description" content=")[^"]*(")/, `$1${escHtml(description)}$2`);
  html = html.replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${escHtml(title)}$2`);
  html = html.replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${escHtml(description)}$2`);
  html = html.replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${escHtml(url)}$2`);
  return html.replace('</head>', `    <link rel="canonical" href="${escHtml(url)}" />\n  </head>`);
}

/**
 * Structured data for search engines: the site (name, address) and the
 * organisation behind it (name, logo), so Google can show the JalanGo brand.
 */
export function siteJsonLd(site: string, operator?: { name: string; registration: string }): string {
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${site}/#website`,
        name: 'JalanGo',
        alternateName: ['JalanGo Malaysia', site.replace(/^https?:\/\//, '')],
        url: `${site}/`,
        inLanguage: 'ms-MY',
        publisher: { '@id': `${site}/#organization` },
      },
      {
        '@type': 'Organization',
        '@id': `${site}/#organization`,
        name: 'JalanGo',
        url: `${site}/`,
        logo: { '@type': 'ImageObject', url: `${site}/icons/icon-512.png`, width: 512, height: 512 },
        description: DEFAULT_DESCRIPTION,
        ...(operator ? { parentOrganization: { '@type': 'Organization', name: operator.name, identifier: operator.registration } } : {}),
      },
    ],
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

/** Private or per-person pages search engines must not crawl. */
export const ROBOTS_DISALLOW = ['/admin', '/api/', '/live/', '/business/listings/', '/profile', '/saved'];

export function robotsTxt(site: string): string {
  return ['User-agent: *', 'Allow: /', ...ROBOTS_DISALLOW.map((p) => `Disallow: ${p}`), '', `Sitemap: ${site}/sitemap.xml`, ''].join('\n');
}

/** Extra URLs for the sitemap, e.g. live listings (/sewa/<id>) read at build time. */
export interface SitemapExtra {
  path: string;
  /** YYYY-MM-DD */
  lastmod?: string;
}

export function sitemapXml(site: string, lastmod: string, extra: SitemapExtra[] = []): string {
  const entries = [
    ...SITEMAP_PATHS.map((u) => ({ path: u.path, lastmod, changefreq: u.changefreq, priority: u.priority })),
    ...extra.map((e) => ({ path: e.path, lastmod: e.lastmod ?? lastmod, changefreq: 'weekly' as const, priority: '0.6' })),
  ];
  const urls = entries
    .map((u) => `  <url>\n    <loc>${site}${u.path}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
