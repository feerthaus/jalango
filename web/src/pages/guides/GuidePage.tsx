import { ArrowLeft, Map, MessageSquareWarning, Share2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Wordmark } from '@/components/brand/LogoMark';
import { GuideArticle } from '@/components/guides/GuideArticle';
import { ShareSheet } from '@/components/share/ShareSheet';
import { usePageMeta } from '@/hooks/usePageMeta';
import { useVoiceLang } from '@/hooks/useVoiceAlerts';
import { cn } from '@/lib/cn';
import { GUIDE_LIST, GUIDES, type GuideSlug } from '@/lib/guides';
import { useT } from '@/lib/i18n';
import { SITE_URL } from '@/lib/site';
import { PAGE_TEXT } from '@/lib/sitePaths';

const LANG_LABEL = { ms: 'BM', en: 'EN' } as const;

/** /cuti-sekolah and /banjir: readable guides (no map), linking into the app. */
function GuidePage({ slug }: { slug: GuideSlug }) {
  const [t, lang] = useT();
  const [, setLang] = useVoiceLang();
  const [sharing, setSharing] = useState(false);
  const guide = GUIDES[slug];
  const meta = PAGE_TEXT[slug === 'banjir' ? 'banjir' : 'cutiSekolah'];
  usePageMeta({ title: t(meta.title), description: t(meta.description), canonicalPath: guide.path });
  const other = GUIDE_LIST.filter((g) => g.slug !== slug);

  return (
    <div className="min-h-dvh overflow-y-auto bg-ink-50 dark:bg-ink-950">
      <header className="safe-top sticky top-0 z-10 border-b border-ink-200 bg-white/95 backdrop-blur dark:border-ink-800 dark:bg-ink-950/95">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <Link to="/home" aria-label={t('Kembali ke laman utama', 'Back to the homepage')} className="grid size-10 place-items-center rounded-xl hover:bg-ink-100 dark:hover:bg-ink-800">
            <ArrowLeft className="size-5" />
          </Link>
          <Wordmark className="flex-1" />
          <div role="radiogroup" aria-label={t('Bahasa', 'Language')} className="flex rounded-xl bg-ink-100 p-1 text-sm font-semibold dark:bg-ink-800">
            {(['ms', 'en'] as const).map((l) => (
              <button key={l} type="button" role="radio" aria-checked={lang === l} onClick={() => setLang(l)} className={cn('rounded-lg px-3 py-1', lang === l ? 'bg-white shadow-sm dark:bg-ink-600' : 'text-ink-500')}>
                {LANG_LABEL[l]}
              </button>
            ))}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-16 pt-8">
        <GuideArticle guide={guide} lang={lang} />
        <div className="mt-10 grid gap-2 sm:grid-cols-3">
          <Link to="/" className="inline-flex items-center justify-center gap-2 rounded-xl bg-jade-500 px-4 py-3 text-sm font-bold text-ink-950 hover:bg-jade-400">
            <Map className="size-4" /> {t(guide.cta)}
          </Link>
          <Link to="/reports" className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold ring-1 ring-ink-200 hover:bg-ink-100 dark:bg-ink-900 dark:ring-ink-800">
            <MessageSquareWarning className="size-4" /> {t('Laporan jalan terkini', 'Latest road reports')}
          </Link>
          <button type="button" onClick={() => setSharing(true)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold ring-1 ring-ink-200 hover:bg-ink-100 dark:bg-ink-900 dark:ring-ink-800">
            <Share2 className="size-4" /> {t('Kongsi panduan ini', 'Share this guide')}
          </button>
        </div>
        <nav aria-label={t('Panduan lain', 'Other guides')} className="mt-10 border-t border-ink-200 pt-6 text-sm dark:border-ink-800">
          <p className="font-semibold text-ink-500">{t('Panduan lain', 'Other guides')}</p>
          <ul className="mt-2 space-y-1">
            {other.map((g) => (
              <li key={g.slug}>
                <Link to={g.path} className="font-semibold text-jade-700 hover:underline dark:text-jade-400">
                  {t(g.title)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </main>
      {sharing && (
        <ShareSheet
          heading={t('Kongsi panduan ini', 'Share this guide')}
          content={{ title: t(guide.title), text: t(guide.title), url: `${SITE_URL}${guide.path}?utm_campaign=${guide.slug}` }}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  );
}

export const CutiSekolahPage = () => <GuidePage slug="cuti-sekolah" />;
export const BanjirPage = () => <GuidePage slug="banjir" />;
