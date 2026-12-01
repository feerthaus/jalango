import 'mapbox-gl/dist/mapbox-gl.css';
import { Car, CarFront, CheckCircle2, Clock, Loader2, Navigation, Star, Trash2, Users, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { DemoHeader, DriverCard, PlaceSearchBox } from '@/components/rideDemo/RideDemoParts';
import { useRideMap } from '@/components/rideDemo/useRideMap';
import { useAuth } from '@/contexts/AuthContext';
import { useLocation } from '@/contexts/LocationContext';
import { usePageMeta } from '@/hooks/usePageMeta';
import { DEFAULT_CENTER } from '@/lib/config';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { cancelTrip, myTrip, requestTrip, type PassengerTrip, type TourStop, type TripKind } from '@/services/rideDemoService';
import { fetchRoutes } from '@/services/routingService';
import type { Coordinates, Place, Route } from '@/types';
import { formatDuration } from '@/utils/format';
import { formatDistance, haversineMeters } from '@/utils/geo';
import { buildTrack, fareQuote, nearbyStart, playbackMs, pointAt, tourQuote, type RideClass, type Track } from '@/utils/rideDemo';

type Phase = 'pick' | 'quote' | 'waiting' | 'approach' | 'arrived' | 'trip' | 'done' | 'cancelled';
type Mode = 'real' | 'sim';

const POLL_MS = 3000;
/** No demo driver after this long: offer the simulated driver */
const OFFER_SIM_AFTER_S = 45;
const MAX_STOPS = 8;
const rm = (n: number) => `RM ${n.toFixed(2)}`;
const SIM_DRIVER = { car: { vehicle: 'Perodua Bezza · Putih', plate: 'DEMO 1234' }, xl: { vehicle: 'Toyota Innova · Perak', plate: 'DEMO 5678' } } as const;

/**
 * JalanGo Ride DEMO, passenger side. Two kinds: a ride (A → B, like Grab) and
 * a tour (a driver for some hours with a list of stops, for tourists).
 * Signed in: a real booking that a demo driver on another phone can accept
 * (/demo/driver). Otherwise, or when no driver answers, a simulated driver.
 * Every screen says DEMO; no payment, no real service.
 */
export function RideDemoPage() {
  const [t] = useT();
  usePageMeta({ title: t('JalanGo Ride (demo)', 'JalanGo Ride (demo)'), noindex: true });
  const { user } = useAuth();
  const { fix, request } = useLocation();
  const containerRef = useRef<HTMLDivElement>(null);
  const pickup: Coordinates = fix?.coordinates ?? DEFAULT_CENTER;
  const map = useRideMap(containerRef, pickup);
  const frame = useRef<number | null>(null);

  const [kind, setKind] = useState<TripKind>('ride');
  const [phase, setPhase] = useState<Phase>('pick');
  const [mode, setMode] = useState<Mode>('real');
  const [ride, setRide] = useState<RideClass>('car');
  const [dest, setDest] = useState<Place | null>(null);
  const [route, setRoute] = useState<Route | null>(null);
  const [stops, setStops] = useState<TourStop[]>([]);
  const [hours, setHours] = useState(6);
  const [error, setError] = useState<string | null>(null);
  const [tripId, setTripId] = useState<string | null>(null);
  const [trip, setTrip] = useState<PassengerTrip | null>(null);
  const [waitedS, setWaitedS] = useState(0);
  const [remainingS, setRemainingS] = useState(0);
  const [stars, setStars] = useState(0);

  const canBookReal = Boolean(user && supabase);

  useEffect(() => request(), [request]);
  useEffect(() => {
    if (phase === 'pick' || phase === 'quote') map.setPickup(pickup);
    if (phase === 'pick' && kind === 'ride') map.centerOn(pickup);
  }, [pickup.lat, pickup.lng, phase, kind, map]);
  useEffect(() => () => void (frame.current && cancelAnimationFrame(frame.current)), []);

  // Tour stops on the map
  useEffect(() => {
    if (kind !== 'tour') return;
    map.setPins(
      stops.map((s) => ({ lat: s.lat, lng: s.lng })),
      true,
    );
    if (stops.length) map.fit([[pickup.lng, pickup.lat], ...stops.map((s) => [s.lng, s.lat] as [number, number])]);
  }, [stops, kind, map, pickup.lat, pickup.lng]);

  const quote = kind === 'tour' ? tourQuote(hours, ride) : route ? fareQuote(route.distanceMeters, route.durationSeconds, ride) : null;

  // ─── Ride: choose destination → real route + fare ───────────────────────
  const chooseDest = async (p: Place) => {
    setDest(p);
    setRoute(null);
    setError(null);
    setPhase('quote');
    map.setPins([p.coordinates], false);
    try {
      const res = await fetchRoutes(pickup, p.coordinates, { live: true, avoidTolls: false, destinationName: p.name });
      const best = [...res.routes].sort((a, b) => a.durationSeconds - b.durationSeconds)[0];
      setRoute(best);
      const coords = best.geometry.coordinates as [number, number][];
      map.drawLine(coords, 'trip');
      map.fit(coords);
    } catch {
      setError(t('Tak dapat kira laluan. Cuba destinasi lain.', 'Couldn’t calculate a route. Try another destination.'));
    }
  };

  // ─── Simulated driver (one phone) ────────────────────────────────────────
  const play = useCallback(
    (track: Track, durationS: number, onDone: () => void) => {
      if (frame.current) cancelAnimationFrame(frame.current);
      const ms = playbackMs(durationS);
      const start = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - start) / ms);
        const p = pointAt(track, k);
        map.showCar(p.at, p.bearing);
        setRemainingS(Math.round(durationS * (1 - k)));
        if (k < 1) frame.current = requestAnimationFrame(step);
        else onDone();
      };
      frame.current = requestAnimationFrame(step);
    },
    [map],
  );

  const runSimulation = async () => {
    if (tripId) void cancelTrip(tripId).catch(() => undefined);
    setTripId(null);
    setTrip(null);
    setMode('sim');
    setPhase('waiting');
    const start = nearbyStart(pickup);
    let approach: Route | null = null;
    try {
      const res = await fetchRoutes(start, pickup, { live: true, avoidTolls: false, destinationName: 'pickup' });
      approach = [...res.routes].sort((a, b) => a.durationSeconds - b.durationSeconds)[0];
    } catch {
      approach = null;
    }
    await new Promise((r) => setTimeout(r, 2000));
    const coords = (approach?.geometry.coordinates as [number, number][] | undefined) ?? [
      [start.lng, start.lat],
      [pickup.lng, pickup.lat],
    ];
    map.drawLine(coords, 'approach');
    map.fit(coords);
    setPhase('approach');
    play(buildTrack(coords), approach?.durationSeconds ?? 300, () => setPhase('arrived'));
  };

  const startSimTrip = () => {
    if (kind === 'tour' || !route) {
      setPhase('trip');
      return;
    }
    const coords = route.geometry.coordinates as [number, number][];
    map.drawLine(coords, 'trip');
    map.fit(coords);
    setPhase('trip');
    play(buildTrack(coords), route.durationSeconds, () => setPhase('done'));
  };

  // ─── Real booking (two phones) ───────────────────────────────────────────
  const book = async () => {
    if (!quote) return;
    if (!canBookReal) return void runSimulation();
    setError(null);
    try {
      const id = await requestTrip({
        kind,
        rideClass: ride,
        pickup,
        pickupName: t('Lokasi penumpang', 'Passenger location'),
        dest: kind === 'ride' ? dest?.coordinates : null,
        destName: kind === 'ride' ? dest?.name : null,
        stops: kind === 'tour' ? stops : [],
        hours: kind === 'tour' ? hours : null,
        fare: quote,
      });
      setMode('real');
      setTripId(id);
      setWaitedS(0);
      setPhase('waiting');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // Follow the real booking
  useEffect(() => {
    if (mode !== 'real' || !tripId) return;
    let alive = true;
    const load = async () => {
      const tr = await myTrip(tripId).catch(() => null);
      if (!alive || !tr) return;
      setTrip(tr);
      const driverAt = tr.driver_lat !== null && tr.driver_lng !== null ? { lat: tr.driver_lat, lng: tr.driver_lng } : null;
      if (driverAt) map.showCar(driverAt, tr.driver_heading ?? 0);
      const target = tr.status === 'in_trip' && tr.dest_lat !== null && tr.dest_lng !== null ? { lat: tr.dest_lat, lng: tr.dest_lng } : { lat: tr.pickup_lat, lng: tr.pickup_lng };
      // rough ETA: straight line at 25 km/h in town
      if (driverAt) setRemainingS(Math.round(haversineMeters(driverAt, target) / (25_000 / 3600)));
      const next: Phase =
        tr.status === 'accepted' ? 'approach' : tr.status === 'arrived' ? 'arrived' : tr.status === 'in_trip' ? 'trip' : tr.status === 'completed' ? 'done' : tr.status === 'cancelled' || tr.expired ? 'cancelled' : 'waiting';
      setPhase(next);
    };
    void load();
    const id = window.setInterval(load, POLL_MS);
    const clock = window.setInterval(() => setWaitedS((s) => s + 1), 1000);
    return () => {
      alive = false;
      window.clearInterval(id);
      window.clearInterval(clock);
    };
  }, [mode, tripId, map]);

  const reset = () => {
    if (frame.current) cancelAnimationFrame(frame.current);
    if (mode === 'real' && tripId && (phase === 'waiting' || phase === 'approach' || phase === 'arrived')) void cancelTrip(tripId).catch(() => undefined);
    map.showCar(null);
    map.drawLine([], 'trip');
    map.setPins([], false);
    setDest(null);
    setRoute(null);
    setStops([]);
    setTripId(null);
    setTrip(null);
    setStars(0);
    setError(null);
    setMode('real');
    setPhase('pick');
  };

  const switchKind = (k: TripKind) => {
    reset();
    setKind(k);
  };

  const driver =
    mode === 'sim'
      ? SIM_DRIVER[ride]
      : { vehicle: trip?.driver_vehicle ?? t('Kereta demo', 'Demo car'), plate: trip?.driver_plate ?? t('DEMO', 'DEMO') };
  const mins = Math.max(1, Math.round(remainingS / 60));
  const finalFare = quote ? (quote.min + quote.max) / 2 : 0;
  const tourStops: TourStop[] = mode === 'real' && trip ? trip.stops : stops;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-ink-100 dark:bg-ink-950">
      <div className="absolute inset-0">
        <div ref={containerRef} className="h-full w-full" />
      </div>
      <DemoHeader
        title={t('JalanGo Ride', 'JalanGo Ride')}
        right={
          <Link to="/demo/driver" className="rounded-full bg-ink-500/10 px-2 py-0.5 text-[11px] font-semibold">
            {t('Mod pemandu', 'Driver mode')}
          </Link>
        }
      />

      <section className="absolute inset-x-0 bottom-0 z-10 p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <div className="glass mx-auto max-h-[62dvh] max-w-md overflow-y-auto rounded-3xl p-4 shadow-float">
          {phase === 'pick' && (
            <div className="space-y-3">
              <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-ink-100 p-1 dark:bg-ink-900">
                {(['ride', 'tour'] as const).map((k) => (
                  <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => switchKind(k)} className={cn('rounded-lg py-2 text-sm font-semibold', kind === k ? 'bg-white shadow-sm dark:bg-ink-700' : 'text-ink-500')}>
                    {k === 'ride' ? t('Perjalanan', 'Ride') : t('Pelancong', 'Tour')}
                  </button>
                ))}
              </div>
              {!fix && <p className="text-[11px] text-amber-700 dark:text-amber-300">{t('Lokasi anda belum tersedia: titik ambil contoh di Kuala Lumpur.', 'Your location isn’t available yet: sample pickup in Kuala Lumpur.')}</p>}
              {kind === 'ride' ? (
                <>
                  <p className="text-lg font-black">{t('Nak ke mana?', 'Where to?')}</p>
                  <PlaceSearchBox placeholder={t('Cari destinasi', 'Search for a destination')} onPick={(p) => void chooseDest(p)} />
                </>
              ) : (
                <TourBuilder stops={stops} setStops={setStops} hours={hours} setHours={setHours} ride={ride} setRide={setRide} onBook={() => void book()} canBookReal={canBookReal} />
              )}
              {!canBookReal && <SignInNote />}
              {error && <p className="text-sm text-red-600">{error}</p>}
            </div>
          )}

          {phase === 'quote' && dest && (
            <div className="space-y-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-ink-500">{t('Dari lokasi anda ke', 'From your location to')}</p>
                  <p className="truncate font-bold">{dest.name}</p>
                </div>
                <button type="button" onClick={reset} aria-label={t('Tukar destinasi', 'Change destination')} className="grid size-8 place-items-center rounded-full hover:bg-ink-500/10">
                  <X className="size-4" />
                </button>
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              {!route && !error && (
                <p className="flex items-center gap-2 text-sm text-ink-500">
                  <Loader2 className="size-4 animate-spin" /> {t('Mengira laluan dan tambang…', 'Working out the route and fare…')}
                </p>
              )}
              {route && (
                <>
                  <p className="text-xs text-ink-500">
                    {formatDistance(route.distanceMeters)} · {formatDuration(route.durationSeconds)} {t('(laluan sebenar, trafik semasa)', '(real route, current traffic)')}
                  </p>
                  <ClassPicker ride={ride} setRide={setRide} price={(c) => fareQuote(route.distanceMeters, route.durationSeconds, c)} />
                  <p className="text-[11px] text-ink-500">{t('Tambang ialah anggaran demo (asas + per km + per minit), bukan tarif sebenar.', 'Fares are a demo estimate (base + per km + per minute), not a real tariff.')}</p>
                  <button type="button" onClick={() => void book()} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-jade-500 py-3 text-base font-bold text-ink-950">
                    <CarFront className="size-5" /> {canBookReal ? t('Tempah (demo)', 'Book (demo)') : t('Cuba dengan pemandu simulasi', 'Try with a simulated driver')}
                  </button>
                </>
              )}
            </div>
          )}

          {phase === 'waiting' && (
            <div className="space-y-3 text-center">
              <Loader2 className="mx-auto size-8 animate-spin text-jade-500" />
              <p className="font-bold">{t('Mencari pemandu demo berhampiran…', 'Finding a demo driver nearby…')}</p>
              {mode === 'real' && (
                <p className="text-xs text-ink-500">{t('Pemandu demo boleh terima dari telefon lain di /demo/driver.', 'A demo driver can accept from another phone at /demo/driver.')}</p>
              )}
              {mode === 'real' && waitedS >= OFFER_SIM_AFTER_S && (
                <button type="button" onClick={() => void runSimulation()} className="w-full rounded-2xl bg-ink-500/10 py-2.5 text-sm font-semibold">
                  {t('Tiada pemandu? Guna pemandu simulasi', 'No driver? Use a simulated driver')}
                </button>
              )}
              <button type="button" onClick={reset} className="text-sm font-semibold text-red-600">
                {t('Batal', 'Cancel')}
              </button>
            </div>
          )}

          {(phase === 'approach' || phase === 'arrived' || phase === 'trip') && (
            <div className="space-y-3">
              <p className="text-lg font-black">
                {phase === 'approach'
                  ? t(`Pemandu tiba dalam ~${mins} min`, `Driver arrives in ~${mins} min`)
                  : phase === 'arrived'
                    ? t('Pemandu sudah tiba', 'Your driver is here')
                    : kind === 'tour'
                      ? t('Lawatan sedang berjalan', 'Tour in progress')
                      : t(`Tiba di destinasi dalam ~${mins} min`, `Arriving in ~${mins} min`)}
              </p>
              <DriverCard vehicle={driver.vehicle} plate={driver.plate} simulated={mode === 'sim'} />
              {mode === 'real' && <p className="text-[11px] text-ink-500">{t('Kedudukan pemandu dikemas kini setiap 3 saat.', 'The driver’s position updates every 3 seconds.')}</p>}
              {kind === 'ride' && phase === 'trip' && dest && (
                <p className="flex items-center gap-1.5 text-sm text-ink-600 dark:text-ink-300">
                  <Navigation className="size-4" /> {dest.name}
                </p>
              )}
              {kind === 'tour' && (phase === 'trip' || phase === 'arrived') && <StopList stops={tourStops} />}
              {mode === 'sim' && phase === 'arrived' && (
                <button type="button" onClick={startSimTrip} className="w-full rounded-2xl bg-jade-500 py-3 text-base font-bold text-ink-950">
                  {kind === 'tour' ? t('Mula lawatan (demo)', 'Start tour (demo)') : t('Mula perjalanan (demo)', 'Start trip (demo)')}
                </button>
              )}
              {mode === 'sim' && kind === 'tour' && phase === 'trip' && (
                <button type="button" onClick={() => setPhase('done')} className="w-full rounded-2xl bg-jade-500 py-3 text-base font-bold text-ink-950">
                  {t('Tamat lawatan (demo)', 'End tour (demo)')}
                </button>
              )}
              {mode === 'real' && phase !== 'trip' && <p className="text-[11px] text-ink-500">{t('Pemandu akan tekan "Mula" bila anda sudah naik.', 'The driver taps "Start" once you are in the car.')}</p>}
              {phase !== 'trip' && (
                <button type="button" onClick={reset} className="w-full text-sm font-semibold text-red-600">
                  {t('Batal tempahan', 'Cancel booking')}
                </button>
              )}
            </div>
          )}

          {phase === 'done' && (
            <div className="space-y-3 text-center">
              <CheckCircle2 className="mx-auto size-10 text-jade-500" />
              <p className="text-lg font-black">{kind === 'tour' ? t('Lawatan selesai', 'Tour finished') : t('Anda telah tiba', 'You have arrived')}</p>
              {kind === 'ride' && dest && route && (
                <p className="text-sm text-ink-500">
                  {dest.name} · {formatDistance(route.distanceMeters)} · {formatDuration(route.durationSeconds)}
                </p>
              )}
              {kind === 'tour' && <p className="text-sm text-ink-500">{t(`${tourStops.length} hentian · ${trip?.hours ?? hours} jam`, `${tourStops.length} stops · ${trip?.hours ?? hours} hours`)}</p>}
              <p className="text-2xl font-black tabular-nums">{rm(trip?.fare_min != null && trip.fare_max != null ? (Number(trip.fare_min) + Number(trip.fare_max)) / 2 : finalFare)}</p>
              <p className="text-[11px] text-ink-500">{t('Tambang demo: tiada bayaran dikenakan.', 'Demo fare: nothing is charged.')}</p>
              <div className="flex justify-center gap-1" role="radiogroup" aria-label={t('Nilai pemandu (demo)', 'Rate the driver (demo)')}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={t(`${n} bintang`, `${n} stars`)} onClick={() => setStars(n)}>
                    <Star className={cn('size-7', n <= stars ? 'text-amber-400' : 'text-ink-300')} fill={n <= stars ? 'currentColor' : 'none'} />
                  </button>
                ))}
              </div>
              <button type="button" onClick={reset} className="w-full rounded-2xl bg-jade-500 py-3 text-base font-bold text-ink-950">
                {t('Tempah lagi', 'Book again')}
              </button>
            </div>
          )}

          {phase === 'cancelled' && (
            <div className="space-y-3 text-center">
              <p className="font-bold">{t('Tempahan dibatalkan atau tamat tempoh.', 'The booking was cancelled or expired.')}</p>
              <button type="button" onClick={reset} className="w-full rounded-2xl bg-jade-500 py-3 text-base font-bold text-ink-950">
                {t('Tempah lagi', 'Book again')}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function ClassPicker({ ride, setRide, price }: { ride: RideClass; setRide: (c: RideClass) => void; price: (c: RideClass) => { min: number; max: number } }) {
  const [t] = useT();
  return (
    <div className="grid grid-cols-2 gap-2">
      {(['car', 'xl'] as const).map((c) => {
        const q = price(c);
        return (
          <button key={c} type="button" onClick={() => setRide(c)} aria-pressed={ride === c} className={cn('rounded-2xl p-3 text-left ring-2', ride === c ? 'bg-jade-500/10 ring-jade-500' : 'ring-ink-200 dark:ring-ink-700')}>
            <span className="flex items-center gap-1.5 text-sm font-bold">
              {c === 'car' ? <Car className="size-4" /> : <Users className="size-4" />}
              {c === 'car' ? t('Kereta (4)', 'Car (4)') : t('XL (6)', 'XL (6)')}
            </span>
            <span className="mt-1 block text-base font-black tabular-nums">{q.min === q.max ? rm(q.min) : `${rm(q.min)} – ${q.max.toFixed(2)}`}</span>
          </button>
        );
      })}
    </div>
  );
}

function TourBuilder({
  stops,
  setStops,
  hours,
  setHours,
  ride,
  setRide,
  onBook,
  canBookReal,
}: {
  stops: TourStop[];
  setStops: (s: TourStop[]) => void;
  hours: number;
  setHours: (h: number) => void;
  ride: RideClass;
  setRide: (c: RideClass) => void;
  onBook: () => void;
  canBookReal: boolean;
}) {
  const [t] = useT();
  return (
    <div className="space-y-3">
      <p className="text-lg font-black">{t('Pemandu pelancong', 'Tour driver')}</p>
      <p className="text-xs text-ink-500">{t('Pemandu dan kereta untuk beberapa jam, mengikut senarai tempat lawatan anda.', 'A driver and car for some hours, following your list of places to visit.')}</p>
      {stops.length < MAX_STOPS && (
        <PlaceSearchBox
          placeholder={t('Tambah tempat lawatan', 'Add a place to visit')}
          onPick={(p) => setStops(stops.some((s) => s.name === p.name) ? stops : [...stops, { name: p.name, lat: p.coordinates.lat, lng: p.coordinates.lng }])}
        />
      )}
      {stops.length > 0 && (
        <ol className="divide-y divide-ink-100 rounded-2xl bg-ink-50 dark:divide-ink-800 dark:bg-ink-800/50">
          {stops.map((s, i) => (
            <li key={`${s.name}-${i}`} className="flex items-center gap-2 px-3 py-2">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-violet-600 text-[11px] font-black text-white">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{s.name}</span>
              <button type="button" onClick={() => setStops(stops.filter((_, j) => j !== i))} aria-label={t(`Buang: ${s.name}`, `Remove: ${s.name}`)} className="grid size-7 place-items-center rounded-full text-ink-500 hover:bg-ink-200 dark:hover:bg-ink-700">
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ol>
      )}
      <label className="flex items-center gap-2 text-sm font-semibold">
        <Clock className="size-4" /> {t('Berapa jam?', 'How many hours?')}
        <select value={hours} onChange={(e) => setHours(Number(e.target.value))} className="ml-auto rounded-xl bg-ink-50 px-2 py-1.5 ring-1 ring-ink-900/10 dark:bg-ink-800 dark:ring-white/10">
          {[2, 3, 4, 5, 6, 8, 10].map((h) => (
            <option key={h} value={h}>
              {t(`${h} jam`, `${h} hours`)}
            </option>
          ))}
        </select>
      </label>
      <ClassPicker ride={ride} setRide={setRide} price={(c) => tourQuote(hours, c)} />
      <p className="text-[11px] text-ink-500">{t('Kadar demo sejam (Kereta RM40, XL RM55), bukan tarif sebenar.', 'Demo hourly rate (Car RM40, XL RM55), not a real tariff.')}</p>
      <button type="button" disabled={stops.length === 0} onClick={onBook} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-jade-500 py-3 text-base font-bold text-ink-950 disabled:opacity-40">
        <CarFront className="size-5" /> {canBookReal ? t('Tempah pemandu pelancong (demo)', 'Book a tour driver (demo)') : t('Cuba dengan pemandu simulasi', 'Try with a simulated driver')}
      </button>
    </div>
  );
}

function StopList({ stops }: { stops: TourStop[] }) {
  const [t] = useT();
  if (!stops.length) return null;
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-ink-500">{t('Tempat lawatan', 'Places to visit')}</p>
      <ol className="space-y-1">
        {stops.map((s, i) => (
          <li key={`${s.name}-${i}`} className="flex items-center gap-2 text-sm">
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-violet-600 text-[10px] font-black text-white">{i + 1}</span>
            <span className="truncate">{s.name}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function SignInNote() {
  const [t] = useT();
  return (
    <p className="rounded-xl bg-ink-500/10 px-3 py-2 text-[11px] text-ink-600 dark:text-ink-300">
      {t('Log masuk untuk tempahan sebenar kepada pemandu demo di telefon lain. Tanpa log masuk, demo menggunakan pemandu simulasi.', 'Sign in to send a real booking to a demo driver on another phone. Without signing in, the demo uses a simulated driver.')}{' '}
      <Link to="/profile" className="font-semibold underline">
        {t('Log masuk', 'Sign in')}
      </Link>
    </p>
  );
}
