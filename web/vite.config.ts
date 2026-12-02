import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { HOME_TITLE, normaliseSiteUrl, OPERATOR, pageHtml, robotsTxt, siteJsonLd, sitemapXml, STATIC_PAGES, type SitemapExtra } from './src/lib/sitePaths';

/**
 * Live listings (/sewa/<id>) for the sitemap, read with the public key the app
 * uses (row-level security returns only live listings of approved operators).
 * Best effort: without the keys or the network, the sitemap has no listings.
 */
async function liveListings(supabaseUrl?: string, anonKey?: string): Promise<SitemapExtra[]> {
  if (!supabaseUrl || !anonKey) return [];
  try {
    const res = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/rest/v1/listings?select=id,updated_at&status=eq.live&order=updated_at.desc&limit=500`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = (await res.json()) as { id: string; updated_at: string | null }[];
    return rows.filter((r) => /^[0-9a-f-]{36}$/i.test(r.id)).map((r) => ({ path: `/sewa/${r.id}`, lastmod: r.updated_at?.slice(0, 10) }));
  } catch (err) {
    console.warn(`[jalango] sitemap: listings skipped (${(err as Error).message})`);
    return [];
  }
}

/**
 * The Privacy Policy, Terms and guides as HTML (src/prerender/legal.tsx), rendered with
 * a throwaway Vite server so the app's own components and LEGAL values are used.
 * Best effort: on failure the pages keep an empty root (the app still renders them).
 */
type Prerendered = Partial<Record<string, string>>;
async function prerenderMarkup(root: string, mode: string): Promise<Prerendered> {
  const { createServer } = await import('vite');
  const server = await createServer({
    configFile: false,
    root,
    mode,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    esbuild: { jsx: 'automatic' },
  });
  try {
    const mod = (await server.ssrLoadModule('/src/prerender/legal.tsx')) as {
      legalMarkup: (w: 'privacy' | 'terms') => string;
      guideMarkup: (slug: 'cuti-sekolah' | 'banjir') => string;
    };
    return {
      '/privacy': mod.legalMarkup('privacy'),
      '/terms': mod.legalMarkup('terms'),
      '/cuti-sekolah': mod.guideMarkup('cuti-sekolah'),
      '/banjir': mod.guideMarkup('banjir'),
    };
  } catch (err) {
    console.warn(`[jalango] pages not prerendered (${(err as Error).message})`);
    return {};
  } finally {
    await server.close();
  }
}

/**
 * One site address for the whole build (VITE_SITE_URL, else the Netlify one):
 * fills __SITE_URL__ in index.html, gives "/" its title and the site's
 * structured data, writes robots.txt and sitemap.xml (with live listings), and
 * a static HTML per public page with its own title, description and canonical
 * URL (search engines and link previews read these before any script runs).
 */
function siteFiles(site: string, env: Record<string, string>): Plugin {
  const today = () => new Date().toISOString().slice(0, 10);
  let outDir = '';
  let root = '';
  let mode = 'production';
  let building = false;
  return {
    name: 'jalango-site-files',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
      root = config.root;
      mode = config.mode;
      building = config.command === 'build';
    },
    transformIndexHtml: (html) =>
      html
        .replaceAll('__SITE_URL__', site)
        .replace(/<title>[^<]*<\/title>/, `<title>${HOME_TITLE}</title>`)
        .replace('</head>', `    ${siteJsonLd(site, OPERATOR)}\n  </head>`),
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/robots.txt') {
          res.setHeader('Content-Type', 'text/plain');
          return res.end(robotsTxt(site));
        }
        if (req.url === '/sitemap.xml') {
          res.setHeader('Content-Type', 'application/xml');
          return res.end(sitemapXml(site, today()));
        }
        next();
      });
    },
    async closeBundle() {
      if (!building || !outDir) return;
      await writeFile(join(outDir, 'robots.txt'), robotsTxt(site));
      const listings = await liveListings(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
      await writeFile(join(outDir, 'sitemap.xml'), sitemapXml(site, today(), listings));
      const index = await readFile(join(outDir, 'index.html'), 'utf8');
      const prerendered = await prerenderMarkup(root, mode);
      // "/home" → home.html: Netlify serves it at /home as is (a home/index.html would 301 to /home/)
      for (const { path, text } of STATIC_PAGES) {
        let html = pageHtml(index, site, path, `${text.title.ms} · JalanGo`, text.description.ms);
        const body = prerendered[path];
        if (body) html = html.replace('<div id="root"></div>', `<div id="root">${body}</div>`);
        await writeFile(join(outDir, `${path.slice(1)}.html`), html);
      }
      console.log(`[jalango] static pages: ${STATIC_PAGES.length}, sitemap listings: ${listings.length}, prerendered: ${Object.keys(prerendered).join(' ') || 'none'}`);
    },
  };
}

/**
 * Which commit this build is. Netlify sets COMMIT_REF (and CONTEXT) while building;
 * locally it is "local". The app knows it (__APP_COMMIT__) and /version.json says it,
 * so "merged" and "live" can be told apart (main is not live until this matches).
 */
function buildVersion(): Plugin {
  const commit = process.env.COMMIT_REF?.trim() || 'local';
  const builtAt = new Date().toISOString();
  return {
    name: 'jalango-version',
    config: () => ({ define: { __APP_COMMIT__: JSON.stringify(commit), __APP_BUILT_AT__: JSON.stringify(builtAt) } }),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify({ commit, builtAt, context: process.env.CONTEXT ?? null })}\n` });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), buildVersion(), siteFiles(normaliseSiteUrl(loadEnv(mode, process.cwd(), 'VITE_').VITE_SITE_URL), loadEnv(mode, process.cwd(), 'VITE_'))],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    // Allow quick phone testing through a Cloudflare quick tunnel (see README)
    allowedHosts: ['.trycloudflare.com'],
    // In development the Express API runs separately; proxy /api to it.
    proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: true } },
  },
  build: {
    // mapbox-gl alone is ~1.6 MB minified; keep it (and React) in long-cached vendor chunks.
    chunkSizeWarningLimit: 2000,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'mapbox', test: /node_modules[\\/]mapbox-gl/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node',
  },
}));
