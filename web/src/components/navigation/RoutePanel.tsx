import { AlertTriangle, ArrowLeft, BadgeCheck, Car, Construction, ChevronDown, ChevronUp, Coins, Footprints, Megaphone, Waves, Gauge, LocateFixed, Navigation, RefreshCw, Route as RouteIcon, ShieldCheck, TrainFront, Utensils } from 'lucide-react';
import { useMyVehicle } from '@/lib/vehicle';
import { compareToFastest, tollEstimate } from '@/utils/tripCost';
import { useWeatherWarnings } from '@/hooks/useWeatherWarnings';
import { useRouteRisk } from '@/hooks/useRouteRisk';
import { RouteRiskCard } from './RouteRiskCard';
import { ROUTE_PANEL_EVENT } from '@/components/map/RouteLayer';
import { Button } from '@/components/ui/Button';
import { DemoBadge } from '@/components/ui/DemoBadge';
import { useReports } from '@/contexts/ReportsContext';
import { useRouting } from '@/contexts/RoutingContext';
import { ResumeToast } from './ResumeToast';
import { CommunityRouteSuggestions } from '@/components/communityRoutes/CommunityRouteSuggestions';
import { ShortcutSuggestions } from '@/components/shortcuts/ShortcutSuggestions';
import { reportsOnRoute } from '@/utils/routeAlerts';
import { buildRouteIndex } from '@/utils/routeProgress';
import { useEffect, useMemo, useState } from 'react';
import { AlongRouteSheet } from '@/components/along/AlongRouteSheet';
import { useAlong } from '@/contexts/AlongContext';
import { useVerifiedFoodOnRoute } from '@/hooks/useVerifiedFoodOnRoute';
import { useProbeConsent } from '@/hooks/useProbeConsent';
import { primeSpeech } from '@/hooks/useVoiceAlerts';
import { cn } from '@/lib/cn';
import type { Route } from '@/types';
import { formatDuration } from '@/utils/format';
import { formatDistance } from '@/utils/geo';
import { arrivalClock } from '@/utils/time';
import { useT } from '@/lib/i18n';
import { useLocation } from '@/contexts/LocationContext';
import { haversineMeters } from '@/utils/geo';
import { TransitOptions } from './TransitOptions';
import { fetchTransitOptions } from '@/services/transitService';

/** Trips at least this long (straight line) also offer public transport. */
const TRAIN_FROM_M = 2_000;

/** Route preview: alternatives, ETA, tolls, avoid-tolls and Start. */
export function RoutePanel() {
  const [t] = useT();
  const [alongOpen, setAlongOpen] = useState(false);
  // Minimise the panel to look at the route on the map before starting
  const [collapsed, setCollapsed] = useState(false);
  const collapse = (on: boolean) => {
    setCollapsed(on);
    window.dispatchEvent(new CustomEvent(ROUTE_PANEL_EVENT, { detail: { collapsed: on } }));
  };
  const verifiedFood = useVerifiedFoodOnRoute();
  const { setCategory: setAlongCategory } = useAlong();
  const { status, destination, routes, selectedIndex, selectRoute, mode, notice, avoided, error, avoidTolls, avoidMotorways, setAvoidMotorways, walking, setAvoidTolls, startNavigation, clearRoute, retry } = useRouting();
  const { fix } = useLocation();
  const weather = useWeatherWarnings();
  // Route risk summary for the selected driving route (before Start)
  const routeRisk = useRouteRisk(status === 'ready' ? (routes[selectedIndex] ?? null) : null, weather);
  const [travel, setTravel] = useState<'car' | 'train'>('car');
  // Ask for trains as soon as a long trip is planned, so the "Tren" tab opens instantly
  const far = Boolean(!walking && fix && destination && mode !== 'demo' && haversineMeters(fix.coordinates, destination.coordinates) >= TRAIN_FROM_M);
  const prefetchKey = far && fix && destination ? `${fix.coordinates.lat.toFixed(2)},${fix.coordinates.lng.toFixed(2)}|${destination.coordinates.lat},${destination.coordinates.lng}` : '';
  useEffect(() => {
    if (prefetchKey && fix && destination) void fetchTransitOptions(fix.coordinates, destination.coordinates).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefetchKey]);
  if (!destination) return null;
  const longTrip = Boolean(!walking && fix && mode !== 'demo' && haversineMeters(fix.coordinates, destination.coordinates) >= TRAIN_FROM_M);
  const showTrain = longTrip && travel === 'train';

  const { reports } = useReports();
  // community reports lying on each route option
  const reportCounts = useMemo(
    () => routes.map((r) => (reports.length && r.source !== 'demo' ? reportsOnRoute(buildRouteIndex(r), reports).length : 0)),
    [routes, reports],
  );
  const fastest = routes.reduce((min, r, i) => (r.durationSeconds < routes[min].durationSeconds ? i : min), 0);

  const start = () => {
    primeSpeech();
    startNavigation();
  };
  const chosen = status === 'ready' ? routes[selectedIndex] : undefined;

  if (collapsed && chosen && !showTrain) {
    return (
      <section aria-label={t('Pilihan laluan (diringkaskan)', 'Route options (minimised)')} className="glass pointer-events-auto flex animate-slide-up items-center gap-2 rounded-3xl p-2.5 shadow-float ring-1 ring-ink-900/5 dark:ring-white/10">
        <button type="button" onClick={() => collapse(false)} aria-expanded={false} aria-label={t('Tunjuk pilihan laluan', 'Show route options')} className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl px-2 py-1 text-left hover:bg-ink-500/10">
          <ChevronUp className="size-5 shrink-0 text-ink-500" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold">
              {formatDuration(chosen.durationSeconds)} · {formatDistance(chosen.distanceMeters)}
            </span>
            <span className="block truncate text-xs text-ink-500">{destination.name}</span>
          </span>
        </button>
        <Button className="shrink-0 px-5 py-3 text-base" onClick={start}>
          <Navigation className="size-5" fill="currentColor" /> {t('Mula', 'Start')}
        </Button>
      </section>
    );
  }

  return (
    <section
      aria-label={t('Pilihan laluan', 'Route options')}
      className="glass pointer-events-auto flex max-h-[65dvh] animate-slide-up flex-col rounded-3xl shadow-float ring-1 ring-ink-900/5 md:max-h-[calc(100dvh-2rem)] dark:ring-white/10"
    >
      <header className="flex items-center gap-2 p-3 pb-2">
        <button type="button" onClick={clearRoute} aria-label={t('Tutup arahan', 'Close directions')} className="grid size-10 place-items-center rounded-xl hover:bg-ink-100 dark:hover:bg-ink-800">
          <ArrowLeft className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-ink-500 dark:text-ink-400">{walking ? t('Jalan kaki dari lokasi anda ke', 'Walk from your location to') : t('Dari lokasi anda ke', 'From your location to')}</p>
          <h2 className="truncate font-bold">{destination.name}</h2>
        </div>
        {chosen && !showTrain && (
          <button type="button" onClick={() => collapse(true)} aria-expanded aria-label={t('Ringkaskan untuk lihat laluan di peta', 'Minimise to see the route on the map')} title={t('Lihat peta', 'See map')} className="grid size-10 shrink-0 place-items-center rounded-xl hover:bg-ink-100 dark:hover:bg-ink-800">
            <ChevronDown className="size-5" />
          </button>
        )}
        {walking ? (
          <span className="flex items-center gap-1.5 rounded-xl bg-jade-500/10 px-2 py-1.5 text-xs font-semibold text-jade-700 dark:text-jade-300">
            <Footprints className="size-4" /> {t('Jalan kaki', 'Walking')}
          </span>
        ) : null}
      </header>
      {!walking && !showTrain && (
        <div className="mx-3 mb-2 flex flex-wrap items-center gap-1.5">
          <OptionToggle on={avoidTolls} onChange={setAvoidTolls} disabled={status === 'loading' || mode === 'demo'} label={t('Elak tol', 'Avoid tolls')} />
          <OptionToggle on={avoidMotorways} onChange={setAvoidMotorways} disabled={status === 'loading' || mode === 'demo'} label={t('Elak lebuh raya', 'Avoid highways')} />
          {(avoidTolls || avoidMotorways) && <span className="text-[11px] text-ink-500">{t('Diingat untuk perjalanan seterusnya', 'Remembered for next trips')}</span>}
        </div>
      )}

      {longTrip && (
        <div role="tablist" aria-label={t('Cara perjalanan', 'How to travel')} className="mx-3 mb-2 grid grid-cols-2 gap-1 rounded-xl bg-ink-100 p-1 dark:bg-ink-900">
          {(['car', 'train'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={travel === m}
              onClick={() => setTravel(m)}
              className={cn('flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-semibold', travel === m ? 'bg-white shadow-sm dark:bg-ink-700' : 'text-ink-500')}
            >
              {m === 'car' ? <Car className="size-4" /> : <TrainFront className="size-4" />}
              {m === 'car' ? t('Memandu', 'Drive') : t('Awam', 'Transit')}
            </button>
          ))}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-3">
        {showTrain && <TransitOptions />}
        {!showTrain && <ResumeToast className="mb-2" />}
        {!showTrain && status === 'needs-location' && (
          <Message icon={LocateFixed} title={t('Menunggu lokasi anda', 'Waiting for your location')}>
            {t('Laluan bermula dari lokasi anda. Benarkan akses lokasi, atau ke kawasan terbuka untuk isyarat GPS.', 'Directions start from where you are. Allow location access, or move to an open area for a GPS fix.')}
          </Message>
        )}
        {!showTrain && status === 'loading' && (
          <ul aria-busy className="space-y-2 pb-2">
            {[0, 1].map((i) => (
              <li key={i} className="h-20 animate-pulse rounded-2xl bg-ink-100 dark:bg-ink-800" />
            ))}
          </ul>
        )}
        {!showTrain && status === 'error' && (
          <Message icon={AlertTriangle} title={t('Tak dapat kira laluan', 'Couldn’t calculate a route')}>
            <p>{error}</p>
            <Button variant="secondary" className="mt-3" onClick={retry}>
              <RefreshCw className="size-4" /> {t('Cuba lagi', 'Try again')}
            </Button>
          </Message>
        )}
        {!showTrain && status === 'ready' && (
          <>
            {mode === 'demo' && (
              <div className="mb-2 flex items-start gap-2 rounded-xl bg-amber-400/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                <DemoBadge label="Demo" className="shrink-0" />
                <span>
                  {notice ??
                    (walking
                      ? t('Laluan jalan tidak tersedia, jadi ini garis lurus, bukan laluan sebenar. Masa ialah anggaran kasar pada 4.5 km/j.', 'Routing isn’t connected, so this is a straight line, not a real path. The time is a rough estimate at 4.5 km/h.')
                      : t('Laluan jalan tidak tersedia, jadi ini garis lurus, bukan jalan sebenar. Masa ialah anggaran kasar pada 50 km/j.', 'Routing isn’t connected, so this is a straight line, not a road route. The time is a rough estimate at 50 km/h.'))}
                </span>
              </div>
            )}
            <RouteRiskCard className="mb-2" state={routeRisk} />
            {avoided.floods > 0 && (
              <p className="mb-2 flex items-start gap-2 rounded-xl bg-sky-500/10 px-3 py-2 text-xs text-sky-800 dark:text-sky-200">
                <Waves className="mt-0.5 size-4 shrink-0" />
                <span>{t(`Laluan mengelak ${avoided.floods} kawasan banjir yang dilaporkan tak boleh lalu.`, `Routes avoid ${avoided.floods} flooded spot${avoided.floods > 1 ? 's' : ''} reported impassable.`)}</span>
              </p>
            )}
            {avoided.closures > 0 && (
              <p className="mb-2 flex items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                <Construction className="mt-0.5 size-4 shrink-0" />
                <span>{t(`Laluan mengelak ${avoided.closures} jalan yang dilaporkan ditutup.`, `Routes avoid ${avoided.closures} road${avoided.closures > 1 ? 's' : ''} reported closed.`)}</span>
              </p>
            )}
            {avoided.accidents > 0 && selectedIndex === avoided.clearIndex && (
              <p className="mb-2 flex items-start gap-2 rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>{t('Laluan ini mengelak kemalangan yang disahkan pemandu lain. Laluan terpantas melaluinya.', 'This route avoids an accident confirmed by other drivers. The fastest route goes through it.')}</span>
              </p>
            )}
            {/* driver shortcuts don't apply on foot */}
            {!walking && <ShortcutSuggestions />}
            {!walking && <CommunityRouteSuggestions />}
            <ul role="radiogroup" aria-label={t('Laluan', 'Routes')} className="space-y-2 pb-2">
              {routes.map((r, i) => (
                <RouteOption key={r.id} route={r} fastestRoute={routes[fastest]} reportCount={reportCounts[i] ?? 0} selected={i === selectedIndex} fastest={routes.length > 1 && i === fastest} onSelect={() => selectRoute(i)} />
              ))}
            </ul>
          </>
        )}
      </div>

      {!showTrain && status === 'ready' && (
        <footer className="space-y-2 p-3 pt-1">
          {!walking && <ProbeConsentPrompt />}
          {verifiedFood.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setAlongCategory('food');
                setAlongOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-xl bg-jade-500/10 px-3 py-2 text-left text-sm font-semibold text-jade-800 dark:text-jade-200"
            >
              <BadgeCheck className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">
                {t(`${verifiedFood.length} kedai makan disemak JalanGo sepanjang laluan`, `${verifiedFood.length} JalanGo-checked food spots on this route`)}
              </span>
              <span className="shrink-0 text-xs">{t('Lihat', 'See')}</span>
            </button>
          )}
          <Button variant="secondary" className="w-full" onClick={() => setAlongOpen(true)}>
            <Utensils className="size-4" /> {t('Tempat makan & menarik sepanjang laluan', 'Food & sights along the route')}
          </Button>
          <Button
            className="w-full py-3 text-base"
            onClick={start}
          >
            <Navigation className="size-5" fill="currentColor" /> {t('Mula', 'Start')}
          </Button>
        </footer>
      )}
      {alongOpen && <AlongRouteSheet onClose={() => setAlongOpen(false)} />}
    </section>
  );
}

function RouteOption({ route, fastestRoute, reportCount, selected, fastest, onSelect }: { route: Route; fastestRoute?: Route; reportCount: number; selected: boolean; fastest: boolean; onSelect: () => void }) {
  const [t] = useT();
  const [vehicle] = useMyVehicle();
  // "Tol ~RM12–19": an estimate from the distance on toll roads (cars only)
  const toll = tollEstimate(route, vehicle);
  const delay = route.typicalDurationSeconds ? route.durationSeconds - route.typicalDurationSeconds : 0;
  const heavy = delay > 300;
  const demo = route.source === 'demo';
  // "+6 min · jimat tol ~RM8" against the fastest option
  const vs = fastestRoute && !fastest ? compareToFastest(route, fastestRoute, vehicle) : null;
  return (
    <li>
      <button
        type="button"
        role="radio"
        aria-checked={selected}
        onClick={onSelect}
        className={cn(
          'w-full rounded-2xl p-3 text-left ring-2 transition',
          selected ? 'bg-jade-500/10 ring-jade-500' : 'bg-white ring-transparent hover:ring-ink-200 dark:bg-ink-800 dark:hover:ring-ink-700',
        )}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className={cn('text-xl font-black tabular-nums', heavy ? 'text-red-500' : delay > 120 ? 'text-amber-500' : '')}>
            {demo && '~'}
            {formatDuration(route.durationSeconds)}
          </span>
          <span className="text-sm text-ink-500 dark:text-ink-300">
            {formatDistance(route.distanceMeters)} {t('· tiba', '· arrive')} {arrivalClock(route.durationSeconds)}
          </span>
        </div>
        <p className="mt-0.5 truncate text-sm text-ink-600 dark:text-ink-300">{route.summary ? `${t('melalui', 'via')} ${route.summary}` : t('Laluan', 'Route')}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {fastest && <Chip className="bg-jade-500/15 text-jade-700 dark:text-jade-300">{t('Terpantas', 'Fastest')}</Chip>}
          {vs && (
            <Chip className="bg-ink-500/10 text-ink-700 dark:text-ink-200">
              {vs.extraMin > 0 ? t(`+${vs.extraMin} min`, `+${vs.extraMin} min`) : t('Sama pantas', 'As fast')}
              {vs.tollSaving > 0 && t(` · jimat tol ~RM${vs.tollSaving}`, ` · saves ~RM${vs.tollSaving} toll`)}
            </Chip>
          )}
          {route.hasTolls && (
            <Chip className="bg-amber-400/15 text-amber-700 dark:text-amber-300">
              <Coins className="size-3" /> {toll && toll.min === toll.max ? t(`Tol RM${toll.min.toFixed(2)}`, `Toll RM${toll.min.toFixed(2)}`) : toll ? t(`Tol ~RM${toll.min}–${toll.max}`, `Toll ~RM${toll.min}–${toll.max}`) : t('Bertol', 'Toll road')}
            </Chip>
          )}
          {route.hasMotorway && (
            <Chip className="bg-sky-500/15 text-sky-700 dark:text-sky-300">
              <RouteIcon className="size-3" /> {t('Lebuh raya', 'Highway')}
            </Chip>
          )}
          {reportCount > 0 && (
            <Chip className="bg-red-500/15 text-red-600 dark:text-red-300">
              <Megaphone className="size-3" /> {reportCount} {t('laporan di laluan', reportCount === 1 ? 'report on route' : 'reports on route')}
            </Chip>
          )}
          {delay > 120 && (
            <Chip className={heavy ? 'bg-red-500/15 text-red-600 dark:text-red-300' : 'bg-amber-400/15 text-amber-700 dark:text-amber-300'}>
              <Gauge className="size-3" /> +{formatDuration(delay)} {t('trafik', 'traffic')}
            </Chip>
          )}
        </div>
      </button>
    </li>
  );
}

function OptionToggle({ on, onChange, disabled, label }: { on: boolean; onChange: (on: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn(
        'rounded-full px-3 py-1 text-xs font-semibold ring-1 transition disabled:opacity-50',
        on ? 'bg-jade-500 text-ink-950 ring-jade-500' : 'bg-transparent text-ink-600 ring-ink-300 dark:text-ink-300 dark:ring-ink-600',
      )}
    >
      {on ? '✓ ' : ''}
      {label}
    </button>
  );
}

function Chip({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', className)}>{children}</span>;
}

function Message({ icon: Icon, title, children }: { icon: typeof AlertTriangle; title: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-white p-3 text-sm dark:bg-ink-800">
      <Icon className="mt-0.5 size-5 shrink-0 text-amber-500" />
      <div>
        <p className="font-semibold">{title}</p>
        <div className="text-ink-500 dark:text-ink-300">{children}</div>
      </div>
    </div>
  );
}

/** One-time opt-in for anonymous traffic data. Default is off. */
function ProbeConsentPrompt() {
  const [t] = useT();
  const [consent, setConsent] = useProbeConsent();
  if (consent !== null) return null;
  return (
    <div className="rounded-2xl bg-ink-100 p-3 text-xs dark:bg-ink-800">
      <p className="flex items-start gap-2">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-jade-500" />
        <span>
          <strong className="font-semibold">{t('Bantu bina data trafik JalanGo?', 'Help build JalanGo traffic?')}</strong>{' '}
          {t('Semasa navigasi, kongsi kelajuan dan kedudukan anda tanpa nama. Tiada akaun dikaitkan, dan tiada apa-apa berhampiran titik mula atau destinasi dihantar. Boleh ditukar di Profil.', 'While you navigate, share your speed and position anonymously. No account is linked, and nothing near your start or destination is sent. You can change this in Profile.')}{' '}
          <a href="/privacy#s2" className="underline">{t('Butiran', 'Details')}</a>
        </span>
      </p>
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="ghost" className="px-3 py-1.5 text-xs" onClick={() => setConsent('denied')}>
          {t('Tak mengapa', 'No thanks')}
        </Button>
        <Button className="px-3 py-1.5 text-xs" onClick={() => setConsent('granted')}>
          {t('Kongsi tanpa nama', 'Share anonymously')}
        </Button>
      </div>
    </div>
  );
}
