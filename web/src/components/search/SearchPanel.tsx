import { AlertTriangle, Clock, ExternalLink, Flag, Link2, SearchX, Star, Trash2, X, Sparkles } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { PlaceRow } from '@/components/places/PlaceRow';
import { AiAutoFind } from './AiAutoFind';
import { DemoBadge } from '@/components/ui/DemoBadge';
import { DEMO_PLACES } from '@/data/demoPlaces';
import { useSavedPlaces } from '@/contexts/SavedPlacesContext';
import type { PlaceSearchState } from '@/hooks/usePlaceSearch';
import type { Place } from '@/types';
import { useT } from '@/lib/i18n';
import { LINK_UNREADABLE, looksLikeLinkOrCoords } from '@/services/geocodingService';
import { looksLikeQuestion } from '@/utils/questionLike';
import { logListingReach } from '@/services/marketService';

const QUICK_CITIES = ['demo:kl', 'demo:johor-bahru', 'demo:george-town', 'demo:ipoh', 'demo:melaka', 'demo:kota-kinabalu', 'demo:kuching']
  .map((id) => DEMO_PLACES.find((p) => p.id === id))
  .filter((p): p is Place => Boolean(p));

interface SearchPanelProps {
  query: string;
  search: PlaceSearchState;
  activeIndex: number;
  onSelect: (place: Place) => void;
  /** "Tak jumpa?": tell JalanGo this search went wrong */
  onReport: (query: string) => void;
  /** Open the trip assistant (AI), with this text to start from; absent when it's off */
  onAsk?: (text: string) => void;
  /** "Cari alamat dengan AI": web + map lookup for an address the search can't find; absent when AI is off */
  onFind?: (text: string) => void;
}

export function optionId(index: number) {
  return `search-option-${index}`;
}

export function SearchPanel({ query, search, activeIndex, onSelect, onReport, onAsk, onFind }: SearchPanelProps) {
  const [t] = useT();
  const { recents, favourites, removeRecent, clearRecents } = useSavedPlaces();
  const typing = query.trim().length >= 2;

  return (
    <div
      id="search-results"
      className="pointer-events-auto mt-2 max-h-[calc(100dvh-10rem)] overflow-y-auto overscroll-contain rounded-2xl bg-white p-2 shadow-float ring-1 ring-ink-900/5 md:max-h-[70vh] dark:bg-ink-900 dark:ring-white/10"
    >
      {typing && onAsk && looksLikeQuestion(query) && (
        <button
          type="button"
          onClick={() => onAsk(query.trim())}
          className="mb-2 flex w-full items-center gap-3 rounded-xl bg-violet-500/10 p-3 text-left hover:bg-violet-500/15"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-500 text-white">
            <Sparkles className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="block font-semibold">{t('Tanya pembantu AI', 'Ask the AI assistant')}</span>
            <span className="block truncate text-xs text-ink-500 dark:text-ink-400">“{query.trim()}”</span>
          </span>
        </button>
      )}
      {typing ? (
        <Results search={search} activeIndex={activeIndex} onSelect={onSelect} onReport={onReport} onAsk={onAsk} onFind={onFind} pending={search.query !== query.trim()} />
      ) : (
        <>
          {onAsk && (
            <button
              type="button"
              onClick={() => onAsk('')}
              className="mb-2 flex w-full items-center gap-3 rounded-xl bg-violet-500/10 p-3 text-left hover:bg-violet-500/15"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-500 text-white">
                <Sparkles className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold">{t('Rancang perjalanan dengan AI', 'Plan a trip with AI')}</span>
                <span className="block text-xs text-ink-500 dark:text-ink-400">{t('“Esok 7 pagi ke KLIA, paling murah?”', '“Tomorrow 7am to KLIA, cheapest?”')}</span>
              </span>
            </button>
          )}
          <Section title={t('Bandar', 'Cities')}>
            <div className="flex flex-wrap gap-2 px-2 pb-2">
              {QUICK_CITIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelect(c)}
                  className="rounded-full bg-ink-100 px-3 py-1.5 text-sm font-medium hover:bg-ink-200 dark:bg-ink-800 dark:hover:bg-ink-700"
                >
                  {c.name}
                </button>
              ))}
            </div>
          </Section>

          {favourites.length > 0 && (
            <Section title={t('Kegemaran', 'Favourites')}>
              <ul role="listbox" aria-label={t('Kegemaran', 'Favourites')}>
                {favourites.slice(0, 5).map((p) => (
                  <PlaceRow key={p.id} place={p} onSelect={onSelect} leadingIcon={<Star className="size-5 text-amber-500" fill="currentColor" />} />
                ))}
              </ul>
            </Section>
          )}

          <Section
            title={t('Terkini', 'Recent')}
            action={
              recents.length > 0 && (
                <button type="button" onClick={clearRecents} className="flex items-center gap-1 text-xs font-medium text-ink-500 hover:text-red-500">
                  <Trash2 className="size-3.5" /> {t('Padam', 'Clear')}
                </button>
              )
            }
          >
            {recents.length === 0 ? (
              <p className="px-3 pb-3 text-sm text-ink-500 dark:text-ink-400">{t('Destinasi yang anda pilih akan dipaparkan di sini.', 'Destinations you pick will appear here.')}</p>
            ) : (
              <ul role="listbox" aria-label={t('Destinasi terkini', 'Recent destinations')}>
                {recents.map((p) => (
                  <PlaceRow
                    key={p.id}
                    place={p}
                    onSelect={onSelect}
                    leadingIcon={<Clock className="size-5" />}
                    trailing={
                      <button
                        type="button"
                        onClick={() => removeRecent(p.id)}
                        aria-label={t(`Buang ${p.name} dari terkini`, `Remove ${p.name} from recent`)}
                        className="grid size-9 shrink-0 place-items-center rounded-full text-ink-400 hover:bg-ink-100 hover:text-ink-700 dark:hover:bg-ink-800"
                      >
                        <X className="size-4" />
                      </button>
                    }
                  />
                ))}
              </ul>
            )}
          </Section>
        </>
      )}
    </div>
  );
}

function Results({ search, activeIndex, onSelect, onReport, onAsk, onFind, pending }: { search: PlaceSearchState; activeIndex: number; onSelect: (p: Place) => void; onReport: (q: string) => void; onAsk?: (text: string) => void; onFind?: (text: string) => void; pending: boolean }) {
  const [t] = useT();
  // Local Discovery: registered businesses shown in these results count towards their owner's reach (IDs only, never the search text)
  const listingKey = search.loading ? '' : search.results.flatMap((p) => (p.listingId ? [p.listingId] : [])).join(',');
  useEffect(() => {
    if (listingKey) logListingReach(listingKey.split(','), 'search');
  }, [listingKey]);
  if (search.error) {
    return (
      <div className="flex items-start gap-3 p-3 text-sm">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-500" />
        <div>
          <p className="font-medium">{t('Carian gagal', 'Search failed')}</p>
          <p className="text-ink-500 dark:text-ink-300">{search.error}</p>
        </div>
      </div>
    );
  }

  if ((search.loading || pending) && search.results.length === 0) {
    return (
      <ul aria-busy className="space-y-1 p-1">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex animate-pulse items-center gap-3 p-2">
            <span className="size-10 rounded-xl bg-ink-100 dark:bg-ink-800" />
            <span className="flex-1 space-y-2">
              <span className="block h-3 w-2/3 rounded bg-ink-100 dark:bg-ink-800" />
              <span className="block h-2.5 w-1/2 rounded bg-ink-100 dark:bg-ink-800" />
            </span>
          </li>
        ))}
      </ul>
    );
  }

  if (search.results.length === 0 && search.aiTrying) {
    return (
      <p role="status" className="flex items-center justify-center gap-2 px-4 py-6 text-sm text-ink-500 dark:text-ink-300">
        <Sparkles className="size-4 animate-pulse text-violet-500" /> {t('Tiada padanan tepat. Mencuba carian pintar…', 'No exact match. Trying smart search…')}
      </p>
    );
  }

  if (search.results.length === 0) {
    const link = looksLikeLinkOrCoords(search.query);
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-6 text-center text-sm text-ink-500 dark:text-ink-300">
        <SearchX className="size-8 text-ink-300" />
        {link || search.notice === LINK_UNREADABLE ? (
          <p>{t('Tak dapat baca lokasi dari pautan ini. Pastikan ia pautan Google Maps ke tempat di Malaysia.', 'Couldn’t read a location from this link. Make sure it’s a Google Maps link to a place in Malaysia.')}</p>
        ) : (
          <p>
            {t('Tiada tempat ditemui untuk', 'No places found for')} “<span className="font-medium text-ink-800 dark:text-ink-100">{search.query}</span>”.
          </p>
        )}
        {search.mode === 'demo' && <p className="text-xs">{t('Data contoh luar talian hanya meliputi bandar dan mercu tanda utama Malaysia.', 'Offline sample data only covers major Malaysian cities and landmarks.')}</p>}
        {!link && search.mode !== 'demo' && (() => {
          const findButton = onFind && (
            <button type="button" onClick={() => onFind(search.query)} className="flex items-center gap-1.5 rounded-full bg-violet-600 px-4 py-2 text-sm font-bold text-white">
              <Sparkles className="size-4" /> {t('Cari alamat dengan AI', 'Find the address with AI')}
            </button>
          );
          const rest = (
            <div className="flex flex-col items-center gap-2">
              {onAsk && (
                <button type="button" onClick={() => onAsk(search.query)} className="flex items-center gap-1.5 rounded-full bg-violet-500/10 px-3 py-1.5 text-sm font-semibold text-violet-700 dark:text-violet-300">
                  <Sparkles className="size-4" /> {t('Tanya pembantu AI', 'Ask the AI assistant')}
                </button>
              )}
              <ReportButton onClick={() => onReport(search.query)} />
              {/* last resort, after JalanGo, Mapbox, OpenStreetMap and the AI web search */}
              <GoogleMapsHelp query={search.query} />
            </div>
          );
          // AI on: it searches the internet by itself; signed-out people get the button (it asks them to sign in)
          return onFind ? (
            <AiAutoFind query={search.query} onPick={onSelect} signedOut={findButton} fallback={rest} />
          ) : (
            rest
          );
        })()}
      </div>
    );
  }

  return (
    <>
      {search.mode === 'demo' && (
        <div className="mx-1 mb-1 flex items-start gap-2 rounded-xl bg-amber-400/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          <DemoBadge label="Demo" className="shrink-0" />
          <span>{search.notice ?? t('Carian langsung tidak tersedia — hasil daripada sampel kecil tempat di Malaysia.', 'Live search not configured — results come from a small offline sample of Malaysian places.')}</span>
        </div>
      )}
      {search.rewrittenTo && (
        <p className="mx-1 mb-1 flex items-start gap-2 rounded-xl bg-violet-500/10 px-3 py-2 text-xs text-violet-800 dark:text-violet-200">
          <Sparkles className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {t('Tiada hasil untuk', 'Nothing found for')} “{search.query}”. {t('Carian pintar menunjukkan hasil untuk', 'Smart search is showing results for')} <strong>“{search.rewrittenTo}”</strong>.
          </span>
        </p>
      )}
      <ul role="listbox" aria-label={t('Hasil carian', 'Search results')}>
        {search.results.map((p, i) => (
          <PlaceRow key={p.id} id={optionId(i)} place={p} onSelect={onSelect} active={i === activeIndex} />
        ))}
      </ul>
      {search.results.some((p) => p.source === 'osm') && <p className="px-2 pb-1 pt-1 text-[11px] text-ink-400">{t('Sebahagian data © penyumbang OpenStreetMap', 'Some data © OpenStreetMap contributors')}</p>}
      {search.mode === 'live' && !looksLikeLinkOrCoords(search.query) && (
        <div className="mt-1 flex items-center gap-2 border-t border-ink-100 px-2 pt-2 text-xs text-ink-500 dark:border-ink-800">
          <span className="min-w-0 flex-1">{t('Tak jumpa tempat yang betul?', 'Not the right place?')}</span>
          {onFind && (
            <button type="button" onClick={() => onFind(search.query)} className="flex items-center gap-1 rounded-full bg-violet-500/10 px-2.5 py-1 font-semibold text-violet-700 dark:text-violet-300">
              <Sparkles className="size-3.5" /> {t('Cari dengan AI', 'Find with AI')}
            </button>
          )}
          <ReportButton onClick={() => onReport(search.query)} compact />
          <GoogleMapsHelp query={search.query} compact />
        </div>
      )}
    </>
  );
}

/**
 * Not here? Look it up in Google Maps (a plain link: no API, no Google data in JalanGo),
 * then share or copy the place's link and paste it into our search.
 */
export function GoogleMapsHelp({ query, compact }: { query: string; compact?: boolean }) {
  const [t] = useT();
  const href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${query}, Malaysia`)}`;
  return (
    <div className={compact ? 'flex shrink-0 items-center text-xs text-ink-500' : 'mt-1 flex w-full flex-col items-center gap-2'}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={compact ? 'flex shrink-0 items-center gap-1 rounded-lg bg-ink-100 px-2.5 py-1.5 font-semibold text-ink-700 dark:bg-ink-800 dark:text-ink-200' : 'flex items-center gap-1.5 rounded-xl bg-ink-100 px-3 py-2 font-semibold text-ink-800 dark:bg-ink-800 dark:text-ink-100'}
      >
        <ExternalLink className="size-3.5" /> {compact ? 'Google Maps' : t('Cari di Google Maps', 'Search in Google Maps')}
      </a>
      {!compact && (
        <p className="flex items-start gap-1.5 text-left text-xs">
          <Link2 className="mt-0.5 size-3.5 shrink-0" />
          {t('Jumpa di sana? Tekan Kongsi → Salin pautan, kemudian tampal pautan itu di kotak carian ini.', 'Found it there? Tap Share → Copy link, then paste the link into this search box.')}
        </p>
      )}
    </div>
  );
}

/** "Tak jumpa?" — opens SearchMissSheet. */
function ReportButton({ onClick, compact }: { onClick: () => void; compact?: boolean }) {
  const [t] = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      className={compact ? 'flex shrink-0 items-center gap-1 rounded-lg bg-jade-500/15 px-2.5 py-1.5 font-semibold text-jade-800 dark:text-jade-200' : 'flex items-center gap-1.5 rounded-xl bg-jade-500 px-3 py-2 font-semibold text-ink-950'}
    >
      <Flag className="size-3.5" /> {compact ? t('Laporkan', 'Report') : t('Laporkan carian ini', 'Report this search')}
    </button>
  );
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="py-1">
      <div className="flex items-center justify-between px-3 pb-1 pt-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-400">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}
