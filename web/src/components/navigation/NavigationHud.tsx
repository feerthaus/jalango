import { ChevronDown, ChevronUp, Flag, Loader2, SunDim, X } from 'lucide-react';
import { useRouteAlerts } from '@/hooks/useRouteAlerts';
import { useAccidentAlerts } from '@/hooks/useAccidentAlerts';
import { useTollAlerts } from '@/hooks/useTollAlerts';
import { laneSentence, usableLanes } from '@/utils/laneSentence';
import { RoadShields } from './RoadShields';
import { TollBanner } from './TollBanner';
import { AccidentAlertBanner } from '@/components/accidents/AccidentAlertBanner';
import { AreaAlertBanner } from '@/components/areaAlerts/AreaAlertBanner';
import { useAreaAlertsNav } from '@/hooks/useAreaAlertsNav';
import { useVoiceAlerts, useVoiceLang } from '@/hooks/useVoiceAlerts';
import { useSpeedAlert } from '@/hooks/useSpeedLimit';
import { displayInstruction, maneuverTarget, shortInstruction, turnAtSignal } from '@/utils/voiceInstructions';
import { TrafficLightIcon } from './TrafficLightIcon';
import { hasLanes, LaneGuide } from './LaneGuide';
import { LaneView3D } from './LaneView3D';
import { isIOSOtherBrowser, useWakeLock } from '@/hooks/useWakeLock';
import { useVoiceGuidance } from '@/hooks/useVoiceGuidance';
import { ResumeToast } from './ResumeToast';
import { TripSheet } from './TripSheet';
import { ShareAfterTrip } from '@/components/share/ShareAfterTrip';
import { ReporterThanks } from '@/components/reports/ReporterImpactCard';
import { RouteAlerts } from './RouteAlerts';
import { OncomingBanner } from './OncomingBanner';
import { useOncomingAlerts } from '@/hooks/useOncomingAlerts';
import { LiveShareBanner } from '@/components/live/LiveShareBanner';
import { ConvoyBanner } from '@/components/convoy/ConvoyBanner';
import { StopBanner } from '@/components/along/StopMarker';
import { OfflineBanner } from './OfflineBanner';
import { ItineraryChip } from '@/components/itinerary/ItineraryChip';
import { AlongLayerChip } from '@/components/along/AlongMarkers';
import { AlongRouteSheet } from '@/components/along/AlongRouteSheet';
import { useItinerary } from '@/contexts/ItineraryContext';
import { ShareLiveSheet } from '@/components/live/ShareLiveSheet';
import { RateTrip } from '@/components/trips/RateTrip';
import { useTrips } from '@/contexts/TripsContext';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { DemoBadge } from '@/components/ui/DemoBadge';
import { useRouting } from '@/contexts/RoutingContext';
import { cn } from '@/lib/cn';
import { formatDistance } from '@/utils/geo';
import { ManeuverIcon } from './ManeuverIcon';
import { useT } from '@/lib/i18n';

/** Turn-by-turn banner (top) and trip bar (bottom) while navigating. */
export function NavigationHud() {
  const [t] = useT();
  const { status, selectedRoute: route, progress, destination, endNavigation, rerouting, finishedTripId } = useRouting();
  const { getTrip } = useTrips();
  const itinerary = useItinerary();
  const nextStop = itinerary.nextIndex !== -1 ? itinerary.stops[itinerary.nextIndex] : null;
  const finishedTrip = finishedTripId ? getTrip(finishedTripId) : undefined;
  const [showSteps, setShowSteps] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [alongOpen, setAlongOpen] = useState(false);
  const alerts = useRouteAlerts();
  const accidentAlert = useAccidentAlerts();
  const areaAlert = useAreaAlertsNav();
  const tollAlert = useTollAlerts();
  const wake = useWakeLock(status === 'navigating');
  useVoiceGuidance();
  const oncoming = useOncomingAlerts();
  const [voiceOn, setVoiceOn] = useVoiceAlerts();
  const [lang] = useVoiceLang();
  useSpeedAlert();
  if (!route || !destination) return null;

  if (status === 'arrived') {
    return (
      <div className="absolute inset-x-0 bottom-0 z-30 p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem+var(--host-badge-h))] md:w-[420px] md:p-4">
        <div className="glass pointer-events-auto animate-slide-up rounded-3xl p-5 text-center shadow-float ring-1 ring-ink-900/5 dark:ring-white/10">
          <span className="mx-auto mb-2 grid size-14 place-items-center rounded-full bg-jade-500 text-ink-950">
            <Flag className="size-7" />
          </span>
          <h2 className="text-xl font-bold">{lang === 'ms' ? 'Anda telah sampai' : 'You’ve arrived'}</h2>
          <p className="mt-1 text-sm text-ink-500 dark:text-ink-300">{destination.name}</p>
          <ReporterThanks />
          {finishedTrip && (
            <div className="mt-4 border-t border-ink-100 pt-4 dark:border-ink-800">
              <p className="mb-2 text-sm font-semibold">{lang === 'ms' ? 'Bagaimana perjalanan ini?' : 'How was this trip?'}</p>
              <RateTrip trip={finishedTrip} compact />
            </div>
          )}
          <ShareAfterTrip />
          {nextStop && (
            <Button className="mt-4 w-full py-3" onClick={itinerary.goNext}>
              {lang === 'ms' ? 'Seterusnya' : 'Next'}: {nextStop.place.name.slice(0, 26)}
            </Button>
          )}
          <Button variant={nextStop ? 'ghost' : finishedTrip?.rating ? 'primary' : 'secondary'} className={nextStop ? 'mt-2 w-full' : 'mt-4 w-full py-3'} onClick={endNavigation}>
            {nextStop ? (lang === 'ms' ? 'Berhenti di sini' : 'Stop here') : lang === 'ms' ? 'Selesai' : 'Done'}
          </Button>
        </div>
      </div>
    );
  }

  // Clamp: right after a reroute the progress may still describe the previous route
  const stepIndex = Math.min(progress?.stepIndex ?? 0, Math.max(0, route.steps.length - 1));
  const next = route.steps[stepIndex + 1] ?? route.steps[stepIndex];
  if (!next) return null;
  const after = route.steps[stepIndex + 2];
  const remainingSeconds = progress?.remainingSeconds ?? route.durationSeconds;
  const remainingMeters = progress?.remainingMeters ?? route.distanceMeters;
  const demo = route.source === 'demo';
  const target = maneuverTarget(next);
  const lanesText = progress && progress.distanceToManeuver < 2000 ? laneSentence(usableLanes(next), lang) : null;

  return (
    <>
      {/* Maneuver banner */}
      <div className="absolute inset-x-0 top-0 z-30 space-y-2 p-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] md:w-[420px] md:p-4 short:max-h-[calc(100dvh-5rem-env(safe-area-inset-bottom))] short:w-[400px] short:overflow-y-auto short:p-2 short:pl-[calc(env(safe-area-inset-left)+0.5rem)] short:pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <div className="pointer-events-auto overflow-hidden rounded-3xl bg-ink-950 text-white shadow-float">
          <button type="button" onClick={() => setShowSteps((s) => !s)} className="flex w-full items-center gap-3 p-4 text-left short:p-3" aria-expanded={showSteps} aria-controls="nav-steps">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-jade-500 text-ink-950 short:size-11">
              <ManeuverIcon step={next} className="size-9 short:size-7" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-3xl font-black tabular-nums leading-none short:text-2xl">{progress ? formatDistance(progress.distanceToManeuver) : '–'}</span>
              {/* Short, glanceable: "Belok kiri" then the road; the full sentence is in the step list */}
              <span className="mt-1 block text-xl font-bold leading-tight short:text-base" aria-label={displayInstruction(next, lang)}>{shortInstruction(next, lang)}</span>
              {turnAtSignal(next) && (
                <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2 py-0.5 text-sm font-bold text-amber-300 short:text-xs">
                  <TrafficLightIcon className="h-4 w-2" /> {t('Di lampu isyarat', 'At the traffic lights')}
                </span>
              )}
              {(next.roadRef || next.exits || target) && (
                <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-base font-semibold text-ink-200 short:text-sm">
                  <RoadShields roadRef={next.roadRef} exits={next.exits} className="shrink-0" large />
                  {target && <span className="truncate">{target}</span>}
                </span>
              )}
              {lanesText && <span className="mt-1 block text-sm font-bold short:mt-0.5 short:text-xs text-jade-300">{lanesText}</span>}
            </span>
            {showSteps ? <ChevronUp className="size-5 text-ink-300" /> : <ChevronDown className="size-5 text-ink-300" />}
          </button>
          {!showSteps && progress && progress.distanceToManeuver < 2000 && hasLanes(next) && (
            progress.distanceToManeuver < 800 ? <LaneView3D step={next} lang={lang} /> : <LaneGuide step={next} />
          )}
          {after && !showSteps && (
            <div className="flex items-center gap-2 border-t border-white/10 px-4 py-2 text-sm text-ink-300 short:py-1.5 short:text-xs">
              {lang === 'ms' ? 'Kemudian' : 'Then'} <ManeuverIcon step={after} className="size-4 text-white" />
              <span className="truncate">{[shortInstruction(after, lang), maneuverTarget(after)].filter(Boolean).join(' · ')}</span>
            </div>
          )}
          {rerouting && (
            <div className="flex items-center gap-2 border-t border-white/10 px-4 py-2 text-sm text-amber-300">
              <Loader2 className="size-4 animate-spin" /> {lang === 'ms' ? 'Mencari laluan baharu…' : 'Finding a new route…'}
            </div>
          )}
          {demo && (
            <div className="flex items-center gap-2 border-t border-white/10 px-4 py-2 text-xs text-ink-300">
              <DemoBadge label="Demo" /> {t('Panduan garis lurus sahaja — ikut papan tanda jalan.', 'Straight-line guidance only — follow road signs.')}
            </div>
          )}
          {showSteps && (
            <ol id="nav-steps" aria-label={t('Arahan langkah demi langkah', 'Turn-by-turn directions')} className="max-h-[45dvh] overflow-y-auto border-t border-white/10 py-1">
              {route.steps.map((s, i) => (
                <li key={i} className={cn('flex items-center gap-3 px-4 py-2.5 text-sm', i <= stepIndex ? 'opacity-40' : i === stepIndex + 1 && 'bg-white/5')}>
                  <ManeuverIcon step={s} className="size-5 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block">{displayInstruction(s, lang)}</span>
                    {(s.roadRef || s.roadName || s.exits) && (
                      <span className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-ink-400">
                        <RoadShields roadRef={s.roadRef} exits={s.exits} className="shrink-0" />
                        {s.roadName && <span className="truncate">{s.roadName}</span>}
                      </span>
                    )}
                  </span>
                  {s.distanceMeters > 0 && <span className="shrink-0 text-xs tabular-nums text-ink-400">{formatDistance(s.distanceMeters)}</span>}
                </li>
              ))}
            </ol>
          )}
        </div>
        {oncoming && <OncomingBanner threat={oncoming} />}
        {!showSteps && <OfflineBanner />}
        {!showSteps && wake === 'blocked' && <ScreenOffBanner />}
        {!showSteps && wake !== 'blocked' && isIOSOtherBrowser() && <IOSBrowserTip />}
        {!showSteps && <ConvoyBanner />}
        {!showSteps && <StopBanner />}
        {!showSteps && (
          <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
            <LiveShareBanner compact />
            <ItineraryChip compact />
          </div>
        )}
        {!showSteps && <AlongLayerChip onOpen={() => setAlongOpen(true)} />}
        {!showSteps && <ResumeToast />}
        {!showSteps && accidentAlert && <AccidentAlertBanner alert={accidentAlert} />}
        {!showSteps && (areaAlert.next || areaAlert.ask) && <AreaAlertBanner state={areaAlert} />}
        {!showSteps && tollAlert && <TollBanner alert={tollAlert} />}
        {!showSteps && <RouteAlerts alerts={alerts} />}
      </div>

      {/* Trip bar */}
      <div className="absolute inset-x-0 bottom-0 z-30 space-y-3 p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem+var(--host-badge-h))] md:w-[420px] md:p-4 short:w-[400px] short:p-2 short:pb-[calc(env(safe-area-inset-bottom)+0.5rem)] short:pl-[calc(env(safe-area-inset-left)+0.5rem)]">
        <TripSheet
          remainingSeconds={remainingSeconds}
          remainingMeters={remainingMeters}
          demo={demo}
          showSteps={showSteps}
          onToggleSteps={() => setShowSteps((s) => !s)}
          voiceOn={voiceOn}
          onToggleVoice={() => setVoiceOn(!voiceOn)}
          onShare={() => setShareOpen(true)}
          onAlong={() => setAlongOpen(true)}
        />
      </div>
      {shareOpen && <ShareLiveSheet onClose={() => setShareOpen(false)} />}
      {alongOpen && <AlongRouteSheet onClose={() => setAlongOpen(false)} />}
    </>
  );
}

const TIP_KEY = 'jalango:ios-browser-tip-hidden';

/**
 * Chrome / Firefox / Edge on iPhone: iOS may still auto-lock the screen there
 * even though nothing reports a problem. Say what works, once (until dismissed).
 */
function IOSBrowserTip() {
  const [t] = useT();
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(TIP_KEY) === '1';
    } catch {
      return false;
    }
  });
  if (hidden) return null;
  const hide = () => {
    setHidden(true);
    try {
      localStorage.setItem(TIP_KEY, '1');
    } catch {
      /* ignore */
    }
  };
  return (
    <div role="status" className="pointer-events-auto flex items-start gap-2 rounded-2xl bg-ink-900/95 px-3 py-2 text-xs text-white shadow-float">
      <SunDim className="mt-0.5 size-4 shrink-0 text-amber-400" />
      <span className="min-w-0 flex-1">
        {t(
          'Di iPhone, Chrome tak dapat pastikan skrin kekal hidup. Buka JalanGo dalam Safari → Kongsi → Tambah ke Skrin Utama, atau set Tetapan → Paparan → Kunci Auto: Jangan semasa memandu.',
          'On iPhone, Chrome can’t make sure the screen stays on. Open JalanGo in Safari → Share → Add to Home Screen, or set Settings → Display → Auto-Lock: Never while driving.',
        )}
      </span>
      <button type="button" onClick={hide} className="-my-0.5 shrink-0 rounded-full bg-white/15 px-2 py-1 font-semibold">
        {t('Faham', 'Got it')}
      </button>
    </div>
  );
}

/** The phone refused to keep the screen on (usually Low Power Mode): say how to fix it. */
function ScreenOffBanner() {
  const [t] = useT();
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <div role="status" className="pointer-events-auto flex items-start gap-2 rounded-2xl bg-ink-900/95 px-3 py-2 text-xs text-white shadow-float">
      <SunDim className="mt-0.5 size-4 shrink-0 text-amber-400" />
      <span className="min-w-0 flex-1">
        {t(
          'Telefon tidak benarkan skrin kekal hidup, jadi skrin mungkin malap. Matikan Mod Kuasa Rendah, atau set Tetapan → Paparan → Kunci Auto: Jangan.',
          'Your phone won’t keep the screen on, so it may dim. Turn off Low Power Mode, or set Settings → Display → Auto-Lock: Never.',
        )}
      </span>
      <button type="button" onClick={() => setHidden(true)} aria-label={t('Tutup', 'Close')} className="-m-1 grid size-6 shrink-0 place-items-center rounded-full text-ink-300">
        <X className="size-3.5" />
      </button>
    </div>
  );
}
