import { describe, expect, it } from 'vitest';
import { pageTitle } from '@/hooks/usePageMeta';
import { DEFAULT_SITE_URL, normaliseSiteUrl, PAGE_TEXT, pageHtml, robotsTxt, siteJsonLd, sitemapXml, SITEMAP_PATHS, STATIC_PAGES } from './sitePaths';

describe('site address', () => {
  it('normalises VITE_SITE_URL and falls back to the Netlify address', () => {
    expect(normaliseSiteUrl('https://jalango.my/')).toBe('https://jalango.my');
    expect(normaliseSiteUrl('  https://jalango.my  ')).toBe('https://jalango.my');
    expect(normaliseSiteUrl(undefined)).toBe(DEFAULT_SITE_URL);
    expect(normaliseSiteUrl('javascript:alert(1)')).toBe(DEFAULT_SITE_URL);
    expect(normaliseSiteUrl('https://jalango.my/path')).toBe(DEFAULT_SITE_URL);
  });
});

describe('robots.txt and sitemap.xml', () => {
  it('lets crawlers in, keeps private pages out, points at the sitemap', () => {
    const r = robotsTxt('https://jalango.my');
    expect(r).toContain('User-agent: *\nAllow: /');
    for (const p of ['/admin', '/api/', '/live/', '/business/listings/', '/profile', '/saved']) expect(r).toContain(`Disallow: ${p}`);
    expect(r).toContain('Sitemap: https://jalango.my/sitemap.xml');
  });
  it('lists the public pages with absolute URLs, the homepage first', () => {
    const x = sitemapXml('https://jalango.my', '2026-11-21');
    expect(x.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(x.match(/<loc>/g)).toHaveLength(SITEMAP_PATHS.length);
    expect(x.indexOf('<loc>https://jalango.my/home</loc>')).toBeLessThan(x.indexOf('<loc>https://jalango.my/</loc>'));
    expect(x).toContain('<lastmod>2026-11-21</lastmod>');
    expect(x).not.toContain('/admin');
  });
});

describe('page titles', () => {
  it('adds the app name after the page name', () => {
    expect(pageTitle('Sewa & Makan')).toBe('Sewa & Makan · JalanGo');
    expect(pageTitle(null)).toBe('JalanGo: navigasi untuk jalan Malaysia');
    expect(pageTitle('  ')).toBe('JalanGo: navigasi untuk jalan Malaysia');
  });
});

const INDEX = `<html><head>
    <meta name="description" content="Default" />
    <meta property="og:title" content="JalanGo" />
    <meta property="og:description" content="Default" />
    <meta property="og:url" content="https://jalango.my/" />
    <title>JalanGo</title>
  </head><body><div id="root"></div></body></html>`;

describe('static HTML per public page', () => {
  it('gives a page its own title, description, link-preview tags and canonical URL', () => {
    const h = pageHtml(INDEX, 'https://jalango.my', '/sewa', 'Sewa & Makan · JalanGo', 'Homestay "terbaik" <semak>');
    expect(h).toContain('<title>Sewa &amp; Makan · JalanGo</title>');
    expect(h).toContain('<meta name="description" content="Homestay &quot;terbaik&quot; &lt;semak&gt;" />');
    expect(h).toContain('<meta property="og:title" content="Sewa &amp; Makan · JalanGo" />');
    expect(h).toContain('<meta property="og:url" content="https://jalango.my/sewa" />');
    expect(h).toContain('<link rel="canonical" href="https://jalango.my/sewa" />');
    expect(h.match(/<title>/g)).toHaveLength(1);
  });
  it('covers the public pages, each with a Malay title and description', () => {
    expect(STATIC_PAGES.map((p) => p.path)).toEqual(['/home', '/explore', '/sewa', '/business', '/reports', '/cuti-sekolah', '/banjir', '/privacy', '/terms']);
    for (const p of STATIC_PAGES) expect(p.text.title.ms.length * p.text.description.ms.length).toBeGreaterThan(0);
    expect(PAGE_TEXT.home.title.ms).toBe('Navigasi, tempat menarik & bisnes tempatan Malaysia');
  });
});

describe('structured data', () => {
  it('describes the website and the organisation with absolute URLs, safely embedded', () => {
    const s = siteJsonLd('https://jalango.my');
    const json = JSON.parse(s.replace(/^<script type="application\/ld\+json">/, '').replace(/<\/script>$/, ''));
    const [site, org] = json['@graph'];
    expect(site).toMatchObject({ '@type': 'WebSite', name: 'JalanGo', url: 'https://jalango.my/', inLanguage: 'ms-MY' });
    expect(org).toMatchObject({ '@type': 'Organization', name: 'JalanGo', logo: { url: 'https://jalango.my/icons/icon-512.png' } });
    expect(s.slice(1)).not.toContain('<s');
  });
  it('names the registered business behind the brand', () => {
    const s = siteJsonLd('https://jalango.my', { name: 'Circuit Tree Labs Services', registration: '202603106227 (JM1043289-W)' });
    expect(s).toContain('"parentOrganization":{"@type":"Organization","name":"Circuit Tree Labs Services","identifier":"202603106227 (JM1043289-W)"}');
  });
});

describe('sitemap extras', () => {
  it('adds live listings after the fixed pages', () => {
    const x = sitemapXml('https://jalango.my', '2026-12-02', [{ path: '/sewa/075e8369-6d64-460a-8f73-266af2278f0b', lastmod: '2026-11-29' }]);
    expect(x.match(/<loc>/g)).toHaveLength(SITEMAP_PATHS.length + 1);
    expect(x).toContain('<loc>https://jalango.my/sewa/075e8369-6d64-460a-8f73-266af2278f0b</loc>\n    <lastmod>2026-11-29</lastmod>');
  });
});
