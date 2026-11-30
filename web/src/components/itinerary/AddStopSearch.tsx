import { Check, Loader2, MapPin, Plus, Search, X } from 'lucide-react';
import { useState } from 'react';
import { useItinerary } from '@/contexts/ItineraryContext';
import { usePlaceSearch } from '@/hooks/usePlaceSearch';
import { useT } from '@/lib/i18n';

/** Results shown under the box: enough to pick from, short enough to keep the list visible. */
const MAX_RESULTS = 6;

/**
 * Add stops to the itinerary right here, one after another, before driving
 * (tour guides plan the whole day first). Same search as the main box: names,
 * addresses, postcodes, pasted Google Maps links or "lat, lng".
 */
export function AddStopSearch({ full }: { full: boolean }) {
  const [t] = useT();
  const { add, has } = useItinerary();
  const [query, setQuery] = useState('');
  const search = usePlaceSearch(query);
  const shown = query.trim().length >= 2 ? search.results.slice(0, MAX_RESULTS) : [];

  return (
    <div className="mb-3">
      <label className="flex items-center gap-2 rounded-2xl bg-ink-50 px-3 py-2.5 ring-1 ring-ink-900/10 focus-within:ring-2 focus-within:ring-violet-500 dark:bg-ink-800/60 dark:ring-white/10">
        <Search className="size-4 shrink-0 text-ink-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={full}
          placeholder={full ? t('Had 20 hentian dicapai', 'Limit of 20 stops reached') : t('Tambah hentian: nama tempat atau link', 'Add a stop: place name or link')}
          aria-label={t('Cari tempat untuk ditambah ke itinerari', 'Search for a place to add to the itinerary')}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-400"
        />
        {search.loading && <Loader2 className="size-4 shrink-0 animate-spin text-ink-400" />}
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label={t('Kosongkan carian', 'Clear search')} className="grid size-6 place-items-center rounded-full text-ink-400 hover:bg-ink-200 dark:hover:bg-ink-700">
            <X className="size-3.5" />
          </button>
        )}
      </label>

      {shown.length > 0 && (
        <ul className="mt-1.5 divide-y divide-ink-100 overflow-hidden rounded-2xl bg-white ring-1 ring-ink-900/10 dark:divide-ink-800 dark:bg-ink-900 dark:ring-white/10">
          {shown.map((p) => {
            const added = has(p);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={added || full}
                  onClick={() => add(p)}
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-ink-50 disabled:cursor-default dark:hover:bg-ink-800"
                >
                  <MapPin className="size-4 shrink-0 text-ink-400" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{p.name}</span>
                    {p.address && <span className="block truncate text-xs text-ink-500">{p.address}</span>}
                  </span>
                  <span className={added ? 'flex shrink-0 items-center gap-1 text-xs font-semibold text-jade-600' : 'flex shrink-0 items-center gap-1 rounded-full bg-violet-600 px-2.5 py-1 text-xs font-bold text-white'}>
                    {added ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
                    {added ? t('Ditambah', 'Added') : t('Tambah', 'Add')}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {query.trim().length >= 2 && !search.loading && shown.length === 0 && !search.aiTrying && (
        <p className="mt-1.5 px-1 text-xs text-ink-500">{t('Tiada hasil. Cuba nama lain, atau tampal link Google Maps.', 'No results. Try another name, or paste a Google Maps link.')}</p>
      )}
    </div>
  );
}
