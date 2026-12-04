import { ArrowLeft, BadgeCheck, CalendarClock, ChevronRight, Clock, History, Loader2, LocateFixed, MapPin, Plane, Plus, Route as RouteIcon, X, Zap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AiAutoFind } from '@/components/search/AiAutoFind';
import { GoogleMapsHelp } from '@/components/search/SearchPanel';
import { useServiceStatus } from '@/contexts/ServiceStatusContext';
import { usePlaceSearch } from '@/hooks/usePlaceSearch';
import { looksLikeLinkOrCoords } from '@/services/geocodingService';
import type { Place } from '@/types';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import type { TourStop } from '@/services/rideDemoService';
import { fetchPilotInfo } from '@/services/ridePilotService';
import { matchPinned, pinnedPlaces } from '@/utils/pinnedPlaces';
import type { PickupPoint } from '@/utils/pilotZones';
import { AIRPORTS } from '@/utils/rideDemo';

type Field = 'pickup' | 'dest';
type Tab = 'recent' | 'airports';

/**
 * JalanGo Ride (DEMO): the full-screen "Ke mana?" search. Now/Later at the
 * top, pickup and destination stacked, then the passenger's recent places and
 * one-tap airports (tourist-first), and shortcuts to hourly hire / multi-stop.
 */
export type SearchField = Field;

export function RideSearchScreen({
  pickupLabel,
  pickupIsMine,
  when,
  onWhen,
  recents,
  onClose,
  onPickDest,
  onPickPickup,
  onUseMyLocation,
  onMultiStop,
  onHourly,
  startOn = 'dest',
}: {
  pickupLabel: string;
  /** the pickup is the phone's own location */
  pickupIsMine: boolean;
  /** '' = now; else a datetime-local value */
  when: string;
  onWhen: (v: string) => void;
  /** names of the passenger's recent destinations (their own history) */
  recents: string[];
  onClose: () => void;
  onPickDest: (p: TourStop) => void;
  onPickPickup: (p: TourStop) => void;
  onUseMyLocation: () => void;
  onMultiStop: () => void;
  onHourly: () => void;
  /** which field is active when the screen opens ("Tukar" opens on the pickup) */
  startOn?: Field;
}) {
  const [t, lang] = useT();
  const [field, setField] = useState<Field>(startOn);
  const [qDest, setQDest] = useState('');
  const [qPick, setQPick] = useState('');
  const [tab, setTab] = useState<Tab>('recent');
  const [later, setLater] = useState(Boolean(when));
  const destRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);
  const q = field === 'dest' ? qDest : qPick;
  const search = usePlaceSearch(q);
  const results = q.trim().length >= 2 ? search.results.slice(0, 6) : [];
  // Pilot pickup points and airport terminals JalanGo has checked, above the map results
  const [pickups, setPickups] = useState<PickupPoint[]>([]);
  useEffect(() => {
    void fetchPilotInfo()
      .then((i) => setPickups(i.pickup_points))
      .catch(() => undefined);
  }, []);
  const known = useMemo(() => pinnedPlaces(pickups, AIRPORTS, lang === 'en' ? 'en' : 'ms'), [pickups, lang]);
  const pinned = matchPinned(q, known);
  const pinnedNames = new Set(pinned.map((p) => p.name.toLowerCase()));
  const mapResults = results.filter((r) => !pinnedNames.has(r.name.toLowerCase()));
  // JalanGo, Mapbox and OpenStreetMap (and the smart rewrite) found nothing: the AI searches the internet
  const { server } = useServiceStatus();
  const aiOn = Boolean(server?.ai);
  const nothingFound = q.trim().length >= 3 && search.query === q.trim() && search.mode === 'live' && !search.loading && !search.aiTrying && !search.error && results.length === 0 && pinned.length === 0 && !looksLikeLinkOrCoords(q);

  useEffect(() => (startOn === 'pickup' ? pickRef : destRef).current?.focus(), [startOn]);

  const pick = (p: TourStop) => {
    if (field === 'dest') onPickDest(p);
    else {
      onPickPickup(p);
      setQPick('');
      setField('dest');
      destRef.current?.focus();
    }
  };

  const input = 'w-full rounded-2xl bg-ink-50 px-3.5 py-3 text-base ring-1 ring-ink-900/10 outline-none focus:ring-2 focus:ring-jade-500 dark:bg-ink-900 dark:ring-white/10';

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-white dark:bg-ink-950" role="dialog" aria-modal="true" aria-label={t('Ke mana?', 'Where to?')}>
      <div className="safe-top mx-auto w-full max-w-md flex-1 overflow-y-auto px-4 pb-6">
        {/* Now / Later */}
        <div className="flex items-center gap-2 py-3">
          <button type="button" onClick={onClose} aria-label={t('Kembali', 'Back')} className="grid size-9 place-items-center rounded-full hover:bg-ink-500/10">
            <ArrowLeft className="size-5" />
          </button>
          <div role="radiogroup" aria-label={t('Bila?', 'When?')} className="mx-auto flex rounded-full bg-ink-100 p-1 text-sm font-bold dark:bg-ink-900">
            <button
              type="button"
              role="radio"
              aria-checked={!later}
              onClick={() => {
                setLater(false);
                onWhen('');
              }}
              className={cn('flex items-center gap-1.5 rounded-full px-4 py-1.5', !later ? 'bg-white text-jade-700 shadow-sm dark:bg-ink-700 dark:text-jade-300' : 'text-ink-500')}
            >
              <Zap className="size-4" /> {t('Sekarang', 'Now')}
            </button>
            <button type="button" role="radio" aria-checked={later} onClick={() => setLater(true)} className={cn('flex items-center gap-1.5 rounded-full px-4 py-1.5', later ? 'bg-white text-jade-700 shadow-sm dark:bg-ink-700 dark:text-jade-300' : 'text-ink-500')}>
              <CalendarClock className="size-4" /> {t('Nanti', 'Later')}
            </button>
          </div>
          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-black text-ink-950">{t('DEMO', 'DEMO')}</span>
        </div>
        {later && (
          <label className="mb-3 flex items-center gap-2 rounded-2xl bg-jade-500/10 px-3 py-2 text-sm">
            <CalendarClock className="size-4 shrink-0 text-jade-700 dark:text-jade-300" />
            <span className="font-semibold">{t('Masa ambil', 'Pickup time')}</span>
            <input type="datetime-local" value={when} onChange={(e) => onWhen(e.target.value)} aria-label={t('Masa ambil', 'Pickup time')} className="ml-auto min-w-0 rounded-xl bg-white px-2 py-1 text-base ring-1 ring-ink-900/10 dark:bg-ink-800 dark:ring-white/10" />
          </label>
        )}

        {/* Pickup and destination */}
        <div className="flex gap-3">
          <div className="flex w-5 flex-col items-center pt-4" aria-hidden>
            <span className="size-3.5 rounded-full border-[3px] border-jade-500 bg-white dark:bg-ink-950" />
            <span className="my-1 w-0 flex-1 border-l-2 border-dotted border-ink-300 dark:border-ink-600" />
            <MapPin className="mb-3.5 size-5 text-red-500" fill="currentColor" stroke="white" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <input
              ref={pickRef}
              value={field === 'pickup' ? qPick : pickupLabel}
              onFocus={() => {
                setField('pickup');
                setQPick('');
              }}
              onChange={(e) => setQPick(e.target.value)}
              placeholder={t('Titik ambil', 'Pickup point')}
              aria-label={t('Titik ambil', 'Pickup point')}
              className={cn(input, field !== 'pickup' && 'text-ink-600 dark:text-ink-300')}
            />
            <div className="flex items-center gap-2">
              <input
                ref={destRef}
                value={qDest}
                onFocus={() => setField('dest')}
                onChange={(e) => setQDest(e.target.value)}
                placeholder={t('Ke mana? Hotel, tempat, lapangan terbang', 'Where to? Hotel, place, airport')}
                aria-label={t('Ke mana?', 'Where to?')}
                className={input}
              />
              {qDest ? (
                <button type="button" onClick={() => setQDest('')} aria-label={t('Kosongkan', 'Clear')} className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-ink-500/10">
                  <X className="size-4" />
                </button>
              ) : (
                <button type="button" onClick={onMultiStop} aria-label={t('Tambah hentian', 'Add a stop')} className="grid size-10 shrink-0 place-items-center rounded-full bg-ink-500/10">
                  <Plus className="size-5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Results while typing */}
        {(field === 'pickup' || q.trim().length >= 2) && (
          <ul className="mt-3 divide-y divide-ink-100 dark:divide-ink-800" aria-label={t('Hasil carian', 'Search results')}>
            {field === 'pickup' && !pickupIsMine && (
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onUseMyLocation();
                    setField('dest');
                    destRef.current?.focus();
                  }}
                  className="flex w-full items-center gap-3 py-3 text-left"
                >
                  <LocateFixed className="size-5 shrink-0 text-jade-600" /> <span className="font-semibold">{t('Guna lokasi saya', 'Use my location')}</span>
                </button>
              </li>
            )}
            {pinned.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => pick({ name: p.name, lat: p.lat, lng: p.lng })} className="flex w-full items-center gap-3 py-3 text-left">
                  {p.kind === 'airport' ? <Plane className="size-5 shrink-0 text-jade-600" /> : <BadgeCheck className="size-5 shrink-0 text-jade-600" />}
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="block truncate text-xs text-jade-700 dark:text-jade-300">
                      {p.kind === 'pickup' ? t('Titik ambil rasmi JalanGo', 'Official JalanGo pickup point') : t('Lapangan terbang', 'Airport')}
                      {p.note ? ` · ${p.note}` : ''}
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {search.loading && results.length === 0 && pinned.length === 0 && (
              <li className="flex items-center gap-2 py-3 text-sm text-ink-500">
                <Loader2 className="size-4 animate-spin" /> {t('Mencari…', 'Searching…')}
              </li>
            )}
            {mapResults.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => pick({ name: p.name, lat: p.coordinates.lat, lng: p.coordinates.lng })} className="flex w-full items-center gap-3 py-3 text-left">
                  <MapPin className="size-5 shrink-0 text-ink-400" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{p.name}</span>
                    {p.address && <span className="block truncate text-xs text-ink-500">{p.address}</span>}
                  </span>
                </button>
              </li>
            ))}
            {nothingFound && (
              <li className="py-3">
                <AiOrGoogle query={q.trim()} aiOn={aiOn} onPick={(p) => pick({ name: p.name, lat: p.coordinates.lat, lng: p.coordinates.lng })} />
              </li>
            )}
          </ul>
        )}

        {/* Recent / airports, and help */}
        {field === 'dest' && q.trim().length < 2 && (
          <>
            <div role="tablist" aria-label={t('Cadangan tempat', 'Place suggestions')} className="mt-4 flex gap-2">
              {(
                [
                  ['recent', t('Terkini', 'Recent')],
                  ['airports', t('Lapangan terbang', 'Airports')],
                ] as const
              ).map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn('rounded-full px-4 py-1.5 text-sm font-bold', tab === id ? 'bg-jade-500/15 text-jade-800 dark:text-jade-200' : 'text-ink-500')}>
                  {label}
                </button>
              ))}
            </div>
            <ul className="mt-1 divide-y divide-ink-100 dark:divide-ink-800">
              {tab === 'recent' &&
                (recents.length ? (
                  recents.map((n) => (
                    <li key={n}>
                      <button type="button" onClick={() => setQDest(n)} className="flex w-full items-center gap-3 py-3 text-left">
                        <History className="size-5 shrink-0 text-ink-400" />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{n}</span>
                          <span className="block text-xs text-ink-500">{t('Daripada sejarah tempahan anda', 'From your booking history')}</span>
                        </span>
                      </button>
                    </li>
                  ))
                ) : (
                  <li className="py-3 text-sm text-ink-500">{t('Belum ada tempat terkini. Cari destinasi di atas.', 'No recent places yet. Search for a destination above.')}</li>
                ))}
              {tab === 'airports' &&
                AIRPORTS.map((a) => (
                  <li key={a.code}>
                    <button type="button" onClick={() => onPickDest({ name: a.name, lat: a.lat, lng: a.lng })} className="flex w-full items-center gap-3 py-3 text-left">
                      <Plane className="size-5 shrink-0 text-sky-600" />
                      <span className="min-w-0 flex-1 truncate font-semibold">{a.name}</span>
                      <span className="text-xs font-bold text-ink-400">{a.code.slice(0, 3)}</span>
                    </button>
                  </li>
                ))}
            </ul>

            <p className="mt-5 text-sm font-black">{t('Perlu bantuan?', 'Need help?')}</p>
            <ul className="divide-y divide-ink-100 dark:divide-ink-800">
              <li>
                <button type="button" onClick={onHourly} className="flex w-full items-center gap-3 py-3 text-left text-sm">
                  <Clock className="size-5 shrink-0 text-jade-600" />
                  <span className="flex-1">{t('Belum pasti destinasi? Sewa pemandu ikut jam.', 'Not sure where to go? Hire a driver by the hour.')}</span>
                  <ChevronRight className="size-4 text-ink-400" />
                </button>
              </li>
              <li>
                <button type="button" onClick={onMultiStop} className="flex w-full items-center gap-3 py-3 text-left text-sm">
                  <RouteIcon className="size-5 shrink-0 text-jade-600" />
                  <span className="flex-1">{t('Banyak tempat untuk dilawati? Tambah hentian.', 'Several places to visit? Add stops.')}</span>
                  <ChevronRight className="size-4 text-ink-400" />
                </button>
              </li>
            </ul>
            <p className="mt-4 text-center text-[11px] text-ink-500">{t('JalanGo Tourist Mobility · DEMO: tiada perkhidmatan sebenar, tiada bayaran.', 'JalanGo Tourist Mobility · DEMO: no real service, no payment.')}</p>
          </>
        )}
      </div>
    </div>
  );
}

/** Nothing on our map: the AI looks online (signed in), and the last resort is pasting a Google Maps link. */
function AiOrGoogle({ query, aiOn, onPick }: { query: string; aiOn: boolean; onPick: (p: Place) => void }) {
  const [t] = useT();
  const google = (
    <div className="pt-1">
      <p className="mb-2 text-sm text-ink-500">
        {t('Tiada tempat ditemui untuk', 'No places found for')} “{query}”.
      </p>
      <GoogleMapsHelp query={query} />
    </div>
  );
  if (!aiOn) return google;
  return <AiAutoFind query={query} onPick={onPick} fallback={google} />;
}
