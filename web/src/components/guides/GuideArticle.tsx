import { ExternalLink, ShieldAlert } from 'lucide-react';
import { tr, type Lang } from '@/lib/i18n';
import type { Guide } from '@/lib/guides';

/**
 * A guide's text, with no hooks or router, so the same markup is rendered into
 * the static HTML at build time (src/prerender/legal.tsx) and in the app.
 */
export function GuideArticle({ guide, lang }: { guide: Guide; lang: Lang }) {
  return (
    <article lang={lang} className="space-y-8">
      <header>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{tr(guide.title, lang)}</h1>
        <p className="mt-3 text-[17px] leading-relaxed text-ink-700 dark:text-ink-200">{tr(guide.intro, lang)}</p>
      </header>
      {guide.sections.map((s, i) => (
        <section key={i}>
          <h2 className="text-xl font-bold">{tr(s.heading, lang)}</h2>
          {s.paragraphs?.map((p, j) => (
            <p key={j} className="mt-2 text-[15px] leading-relaxed">
              {tr(p, lang)}
            </p>
          ))}
          {s.points && (
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed">
              {s.points.map((p, j) => (
                <li key={j}>{tr(p, lang)}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
      {guide.callout && (
        <aside className="rounded-2xl bg-red-500/10 p-4 ring-1 ring-red-500/20">
          <h2 className="flex items-center gap-2 text-lg font-bold text-red-700 dark:text-red-300">
            <ShieldAlert className="size-5" /> {tr(guide.callout.heading, lang)}
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed">
            {guide.callout.points.map((p, j) => (
              <li key={j}>{tr(p, lang)}</li>
            ))}
          </ul>
          <ul className="mt-3 space-y-1 text-sm font-semibold">
            {guide.callout.links.map((l) => (
              <li key={l.href}>
                <a href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-jade-700 underline dark:text-jade-400">
                  {tr(l.label, lang)} <ExternalLink className="size-3.5" />
                </a>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </article>
  );
}
