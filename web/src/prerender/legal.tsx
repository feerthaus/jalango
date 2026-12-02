import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { GuideArticle } from '@/components/guides/GuideArticle';
import { GUIDES, type GuideSlug } from '@/lib/guides';
import { LEGAL } from '@/lib/legal';
import type { Lang, LegalSection } from '@/pages/legal/LegalPage';
import { PRIVACY_CONTENT, PRIVACY_TITLE } from '@/pages/legal/PrivacyPage';
import { TERMS_CONTENT, TERMS_TITLE } from '@/pages/legal/TermsPage';

/**
 * The Privacy Policy and Terms as plain HTML, rendered at build time into the
 * static privacy.html / terms.html. Reviewers that don't run JavaScript (e.g.
 * Google's OAuth brand verification) and search engines then read the full
 * text; when the app starts, React replaces it with the interactive page.
 */
function StaticLegal({ title, content }: { title: Record<Lang, string>; content: Record<Lang, LegalSection[]> }) {
  return (
    <main className="mx-auto max-w-3xl px-5 pb-16 pt-8">
      {(['ms', 'en'] as const).map((lang) => (
        <article key={lang} lang={lang} className="pb-10">
          <h1 className="text-3xl font-black tracking-tight">{title[lang]}</h1>
          <p className="mt-2 text-sm text-ink-500">
            {lang === 'ms' ? 'Dikemas kini' : 'Last updated'}: {LEGAL.lastUpdated} · {LEGAL.operator}
          </p>
          {content[lang].map((s, i) => (
            <section key={i} className="pt-8">
              <h2 className="text-xl font-bold">
                {i + 1}. {s.title}
              </h2>
              <div className="mt-2 space-y-3 text-[15px] leading-relaxed">{s.body}</div>
            </section>
          ))}
        </article>
      ))}
    </main>
  );
}

export function legalMarkup(which: 'privacy' | 'terms'): string {
  const props = which === 'privacy' ? { title: PRIVACY_TITLE, content: PRIVACY_CONTENT } : { title: TERMS_TITLE, content: TERMS_CONTENT };
  return renderToStaticMarkup(
    <MemoryRouter>
      <StaticLegal {...props} />
    </MemoryRouter>,
  );
}

/** A guide (/cuti-sekolah, /banjir) in Malay, the site's language, for its static HTML. */
export function guideMarkup(slug: GuideSlug): string {
  return renderToStaticMarkup(
    <main className="mx-auto max-w-3xl px-5 pb-16 pt-8">
      <GuideArticle guide={GUIDES[slug]} lang="ms" />
    </main>,
  );
}
