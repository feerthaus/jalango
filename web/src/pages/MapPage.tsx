import { usePageMeta } from '@/hooks/usePageMeta';
import { ListOrdered, Megaphone, Radio, Users, Utensils, WifiOff, LocateFixed } from 'lucide-react';
import { AlongRouteSheet } from '@/components/along/AlongRouteSheet';
import { AlongLayerChip, AlongPlaceCard } from '@/components/along/AlongMarkers';
import { ConvoyBanner } from '@/components/convoy/ConvoyBanner';
import { ConvoySheet } from '@/components/convoy/ConvoySheet';
import { normalizeConvoyCode } from '@/utils/convoy';
import { useConvoy } from '@/contexts/ConvoyContext';
import { useItinerary } from '@/contexts/ItineraryContext';
import { ItinerarySheet } from '@/components/itinerary/ItinerarySheet';
import { ItineraryChip } from '@/components/itinerary/ItineraryChip';
import { LiveShareBanner } from '@/components/live/LiveShareBanner';
import { ShareLiveSheet } from '@/components/live/ShareLiveSheet';
import { ShareSpotButton } from '@/components/live/ShareSpotButton';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { placeFromParams } from '@/utils/placeLink';
import { InstallBanner } from '@/components/pwa/InstallBanner';
import { InstallNudge } from '@/components/pwa/InstallNudge';
import { DemoModeBanner } from '@/components/layout/DemoModeBanner';
import { LocateButton, MapControls } from '@/components/map/MapControls';
import { MapModeToggle } from '@/components/map/MapModeToggle';
import { LocationStatusBanner } from '@/components/map/LocationStatusBanner';
import { SpeedIndicator } from '@/components/map/SpeedIndicator';
import { NavigationHud } from '@/components/navigation/NavigationHud';
import { RoutePanel } from '@/components/navigation/RoutePanel';
import { TransitTripPanel } from '@/components/navigation/TransitTripPanel';
import { useTransitTrip } from '@/lib/transitTrip';
import { PlaceCard } from '@/components/places/PlaceCard';
import { ReportDetailCard } from '@/components/reports/ReportDetailCard';
import { ReportSheet } from '@/components/reports/ReportSheet';
import { ShortcutCard } from '@/components/shortcuts/ShortcutCard';
import { useShortcuts } from '@/contexts/ShortcutsContext';
import { DestinationSearch } from '@/components/search/DestinationSearch';
import { IconButton } from '@/components/ui/IconButton';
import { useMapContext } from '@/contexts/MapContext';
import { useReports } from '@/contexts/ReportsContext';
import { useIsNavigating, useRouting } from '@/contexts/RoutingContext';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import { useLocation } from '@/contexts/LocationContext';
import { useWeatherWarnings } from '@/hooks/useWeatherWarnings';
import { stateAt } from '@/utils/malaysiaState';
import { WeatherWarningBanner } from '@/components/weather/WeatherWarningBanner';
import { NearbyCheckCard } from '@/components/search/NearbyCheckCard';
import { NearbyPoiCheckCard } from '@/components/places/NearbyPoiCheckCard';
import { FeedbackReplyCard } from '@/components/feedback/FeedbackReplyCard';

export function MapPage() {
  const [t] = useT();
  usePageMeta({ title: null, description: t('JalanGo: navigasi percuma untuk jalan Malaysia. Panduan suara BM, laporan trafik komuniti, laluan elak jem dan harga minyak.', 'JalanGo: free navigation for Malaysian roads. Malay voice guidance, community traffic reports, jam-beating routes and fuel prices.'), canonicalPath: '/' });
  // MetMalaysia warnings for the state you're in
  const weather = useWeatherWarnings();
  const { fix } = useLocation();
  const hereState = fix ? stateAt(fix.coordinates) : null;
  const { selectedPlace, clearSelection, tileError, following, setFollowing } = useMapContext();
  const { status, destination } = useRouting();
  const { selectedReport, selectReport } = useReports();
  const { selectedShortcut, selectShortcut } = useShortcuts();
  const navigating = useIsNavigating();
  // Planning needs a destination: without one the route panel shows nothing, so
  // never hide the search bar for it
  const planning = !navigating && status !== 'idle' && Boolean(destination);
  // Following a train/bus trip (Awam → Mula): its panel takes the bottom of the map
  const transitTrip = useTransitTrip();
  const [searchOpen, setSearchOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [alongOpen, setAlongOpen] = useState(false);
  const [itineraryOpen, setItineraryOpen] = useState(false);
  const [convoyOpen, setConvoyOpen] = useState<{ code: string | null } | null>(null);
  const [params, setParams] = useSearchParams();
  // Home-screen shortcut "Report" opens /?report=1
  useEffect(() => {
    if (params.get('report') === '1') {
      setReportOpen(true);
      setParams({}, { replace: true });
    }
    // Convoy invite links (/convoy/CODE) land here as /?convoy=CODE
    const code = params.get('convoy');
    if (code !== null) {
      setConvoyOpen({ code: normalizeConvoyCode(code) });
      setParams({}, { replace: true });
    }
  }, [params, setParams]);
  // Shared place links (/?tempat=lat,lng&n=name&a=address): select it once the map is ready
  const { map: mapReady, selectPlace: selectShared } = useMapContext();
  useEffect(() => {
    if (!mapReady || !params.get('tempat')) return;
    const shared = placeFromParams(params);
    setParams({}, { replace: true });
    if (shared) selectShared(shared);
  }, [params, setParams, mapReady, selectShared]);
  const onSearchOpenChange = useCallback((open: boolean) => setSearchOpen(open), []);

  const reportButton = (
    <IconButton label={t('Lapor insiden jalan', 'Report a road incident')} size="lg" onClick={() => setReportOpen(true)} className="!bg-amber-400 !text-ink-950 hover:!bg-amber-300">
      <Megaphone className="size-6" />
    </IconButton>
  );

  if (navigating) {
    return (
      <>
        <NavigationHud />
        {status === 'navigating' && (
          <div className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+6.5rem+var(--host-badge-h))] z-20 space-y-3 p-3 md:bottom-28 md:w-[420px] md:p-4 short:inset-x-auto short:bottom-0 short:right-0 short:w-[360px] short:p-2 short:pb-[calc(env(safe-area-inset-bottom)+0.5rem)] short:pr-[calc(env(safe-area-inset-right)+2.25rem)]">
            {/* Sideways phone: the panel fills the left, so these sit at the bottom right */}
            <div className="flex items-end justify-between gap-3">
              {/* Re-centre sits right above the speed circle, same round shape */}
              <div className="flex flex-col items-start gap-3">
                {!following && (
                  <button
                    type="button"
                    onClick={() => setFollowing(true)}
                    aria-label={t('Ke tengah', 'Re-centre')}
                    title={t('Ke tengah', 'Re-centre')}
                    className="pointer-events-auto grid size-16 place-items-center rounded-full bg-white text-ink-900 shadow-float ring-1 ring-ink-900/5 transition active:scale-95 dark:bg-ink-800 dark:text-white dark:ring-white/10"
                  >
                    <span className="flex flex-col items-center gap-0.5">
                      <LocateFixed className="size-6 text-jade-600 dark:text-jade-400" />
                      <span className="text-[9px] font-bold uppercase tracking-wide">{t('Tengah', 'Centre')}</span>
                    </span>
                  </button>
                )}
                <SpeedIndicator />
              </div>
              <div className="ml-auto flex flex-col items-end gap-3">
                <MapModeToggle />
                <ConvoyButton onOpen={() => setConvoyOpen({ code: null })} />
                <IconButton label={t('Tempat makan & menarik sepanjang laluan', 'Food & sights along the route')} onClick={() => setAlongOpen(true)}>
                  <Utensils className="size-5 text-violet-600 dark:text-violet-400" />
                </IconButton>
                {reportButton}
              </div>
            </div>
            <AlongPlaceCard />
            {selectedReport && <ReportDetailCard report={selectedReport} onClose={() => selectReport(null)} />}
          </div>
        )}
        {reportOpen && <ReportSheet onClose={() => setReportOpen(false)} />}
        {alongOpen && <AlongRouteSheet onClose={() => setAlongOpen(false)} />}
        {convoyOpen && <ConvoySheet joinCode={convoyOpen.code} onClose={() => setConvoyOpen(null)} />}
      </>
    );
  }

  const cardOpen = !planning && Boolean(selectedPlace || selectedReport || selectedShortcut);

  return (
    <>
      {/* Top: search + status (hidden on mobile while choosing a route) */}
      <div className={planning ? 'absolute inset-x-0 top-0 z-30 space-y-2 p-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] max-md:hidden md:w-[420px] md:p-4' : 'absolute inset-x-0 top-0 z-30 space-y-2 p-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] md:w-[420px] md:p-4'}>
        {!planning && <DestinationSearch onOpenChange={onSearchOpenChange} />}
        {planning && <RoutePanel />}
        {!searchOpen && !planning && (
          <div className="space-y-2 max-md:mr-14">
            <LiveShareBanner />
            <WeatherWarningBanner warnings={weather} states={[hereState]} />
            {!transitTrip && <FeedbackReplyCard />}
            {/* Questions and "Sekitar sini" wait while a place, report or shortcut card is open: they would cover it on a phone */}
            {!transitTrip && !cardOpen && <NearbyCheckCard />}
            {!transitTrip && !cardOpen && <NearbyPoiCheckCard />}
            {/* During a train/bus trip, only what matters on the way: the trip panel has the room */}
            {!transitTrip && <ConvoyBanner />}
            {!transitTrip && <ItineraryChip />}
            {!transitTrip && <DemoModeBanner />}
            {tileError && !transitTrip && (
              <div role="status" className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-full bg-ink-900/90 px-3 py-1.5 text-xs text-white shadow-float">
                <WifiOff className="size-3.5 shrink-0" /> {t('Sebahagian peta gagal dimuat — semak sambungan anda', 'Some map tiles failed to load — check your connection')}
              </div>
            )}
            <LocationStatusBanner />
            {!selectedPlace && !selectedReport && !selectedShortcut && !transitTrip && <InstallBanner />}
          </div>
        )}
      </div>

      {/* Right: map controls */}
      {/* With a card open on a short phone there is no room: the card comes first */}
      <div className={cn('absolute right-3 top-[calc(env(safe-area-inset-top)+5.25rem)] z-10 md:right-4 md:top-4', cardOpen && '[@media(max-width:767px)_and_(max-height:760px)]:hidden')}>
        <MapControls />
      </div>

      {/* Bottom area (above nav on mobile) */}
      <div className="absolute inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 space-y-3 p-3 md:bottom-0 md:p-4">
        {!planning && transitTrip && !cardOpen && (
          <div className="space-y-3 md:max-w-[420px]">
            <div className="flex justify-end">
              <LocateButton />
            </div>
            <TransitTripPanel />
          </div>
        )}
        {!planning && (!transitTrip || cardOpen) && (
          <div className={cn('flex items-end justify-between gap-3', cardOpen && '[@media(max-width:767px)_and_(max-height:760px)]:hidden')}>
            <SpeedIndicator />
            {/* With a card open the tall stack would climb into the top controls:
                keep only Report and Locate, side by side */}
            <div className={cardOpen ? 'ml-auto flex items-end gap-3' : 'ml-auto flex flex-col items-end gap-3'}>
              {!cardOpen && (
                <>
                  <ItineraryButton onOpen={() => setItineraryOpen(true)} />
                  <ShareSpotButton />
                  <ConvoyButton onOpen={() => setConvoyOpen({ code: null })} />
                  <IconButton label={t('Kongsi lokasi live', 'Share live location')} onClick={() => setShareOpen(true)}>
                    <Radio className="size-5 text-jade-600 dark:text-jade-400" />
                  </IconButton>
                </>
              )}
              {reportButton}
              <LocateButton />
            </div>
          </div>
        )}
        {planning && (
          <div className="flex flex-col gap-2 md:max-w-[400px]">
            <AlongLayerChip onOpen={() => {}} />
            <AlongPlaceCard />
          </div>
        )}
        {planning && (
          <div className="md:hidden">
            <RoutePanel />
          </div>
        )}
        {!planning && selectedShortcut && !selectedPlace && (
          <div className="md:max-w-[400px]">
            <ShortcutCard shortcut={selectedShortcut} onClose={() => selectShortcut(null)} />
          </div>
        )}
        {!planning && selectedReport && !selectedPlace && !selectedShortcut && (
          <div className="md:max-w-[400px]">
            <ReportDetailCard report={selectedReport} onClose={() => selectReport(null)} />
          </div>
        )}
        {!planning && selectedPlace && (
          <div className="md:max-w-[400px]">
            <PlaceCard place={selectedPlace} onClose={clearSelection} />
          </div>
        )}
      </div>

      <InstallNudge />
      {reportOpen && <ReportSheet onClose={() => setReportOpen(false)} />}
      {shareOpen && <ShareLiveSheet onClose={() => setShareOpen(false)} />}
      {convoyOpen && <ConvoySheet joinCode={convoyOpen.code} onClose={() => setConvoyOpen(null)} />}
      {itineraryOpen && <ItinerarySheet onClose={() => setItineraryOpen(false)} />}
    </>
  );
}

/** Konvoi button; shows how many cars are in your convoy. */
function ConvoyButton({ onOpen }: { onOpen: () => void }) {
  const [t] = useT();
  const { convoy, members } = useConvoy();
  return (
    <div className="relative">
      <IconButton label={t('Konvoi (group travel)', 'Convoy (group travel)')} onClick={onOpen} active={Boolean(convoy)}>
        <Users className="size-5 text-violet-600 dark:text-violet-400" />
      </IconButton>
      {convoy && (
        <span className="pointer-events-none absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-violet-600 px-1 text-[11px] font-bold text-white ring-2 ring-white dark:ring-ink-900">
          {members.length}
        </span>
      )}
    </div>
  );
}

/** Itinerary button; shows how many stops are left. */
function ItineraryButton({ onOpen }: { onOpen: () => void }) {
  const [t] = useT();
  const { stops } = useItinerary();
  const left = stops.filter((s) => !s.done).length;
  return (
    <div className="relative">
      <IconButton label={t('Itinerari (senarai hentian)', 'Itinerary (list of stops)')} onClick={onOpen} active={left > 0}>
        <ListOrdered className="size-5 text-violet-700 dark:text-violet-300" />
      </IconButton>
      {left > 0 && (
        <span className="pointer-events-none absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-violet-700 px-1 text-[11px] font-bold text-white ring-2 ring-white dark:ring-ink-900">
          {left}
        </span>
      )}
    </div>
  );
}
