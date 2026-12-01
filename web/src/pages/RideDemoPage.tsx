import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { Car, CarFront, CheckCircle2, Loader2, MapPin, Navigation, Phone, Search, Star, Users, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LogoMark } from '@/components/brand/LogoMark';
import { CAR_SVG } from '@/components/map/UserLocationMarker';
import { useLocation } from '@/contexts/LocationContext';
import { useTheme } from '@/contexts/ThemeContext';
import { usePageMeta } from '@/hooks/usePageMeta';
import { usePlaceSearch } from '@/hooks/usePlaceSearch';
import { DEFAULT_CENTER, env, features } from '@/lib/config';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { styleFor } from '@/lib/mapStyles';
import { fetchRoutes } from '@/services/routingService';
import type { Coordinates, Place, Route } from '@/types';
import { formatDuration } from '@/utils/format';
import { formatDistance } from '@/utils/geo';
import { buildTrack, fareQuote, nearbyStart, playbackMs, pointAt, type RideClass, type Track } from '@/utils/rideDemo';

if (env.mapboxToken) mapboxgl.accessToken = env.mapboxToken;

type Phase = 'pick' | 'quote' | 'searching' | 'approach' | 'arrived' | 'trip' | 'done';

const SOURCE = 'ride-demo-route';
const rm = (n: number) => `RM ${n.toFixed(2)}`;

/**
 * Ride-hailing DEMO for investors (phase 1, one phone): book a ride to a real
 * destination with a real route and an illustrative fare, then watch a DEMO
 * driver come to you and take you there. Nothing is booked, stored or sent to
 * a driver; every screen says DEMO.
 */
export function RideDemoPage() {
  const [t] = useT();
  usePageMeta({ title: t('JalanGo Ride (demo)', 'JalanGo Ride (demo)'), noindex: true });
  const { theme } = useTheme();
  const { fix, request } = useLocation();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const carRef = useRef<mapboxgl.Marker | null>(null);
  const pickupRef = useRef<mapboxgl.Marker | null>(null);
  const destRef = useRef<mapboxgl.Marker | null>(null);
  const frame = useRef<number | null>(null);

  const [phase, setPhase] = useState<Phase>('pick');
  const [dest, setDest] = useState<Place | null>(null);
  const [trip, setTrip] = useState<Route | null>(null);
  const [ride, setRide] = useState<RideClass>('car');
  const [error, setError] = useState<string | null>(null);
  const [remainingS, setRemainingS] = useState(0);
  const [stars, setStars] = useState(0);

  const pickup: Coordinates = fix?.coordinates ?? DEFAULT_CENTER;
  const usingDefault = !fix;

  useEffect(() => request(), [request]);

  // Map
  useEffect(() => {
    if (!containerRef.current) return;
    const map = new mapboxgl.Map({ container: containerRef.current, style: styleFor(theme, features.mapboxTiles), center: [pickup.lng, pickup.lat], zoom: 13, attributionControl: false });
    map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right');
    map.on('load', () => {
      map.addSource(SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: `${SOURCE}-casing`, type: 'line', source: SOURCE, paint: { 'line-color': '#0b1220', 'line-width': 8, 'line-opacity': 0.35 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
      map.addLayer({
        id: SOURCE,
        type: 'line',
        source: SOURCE,
        paint: { 'line-color': ['match', ['get', 'kind'], 'approach', '#94a3b8', '#10b981'], 'line-width': 5 },
        layout: { 'line-cap': 'round', 'line-join': 'round' },
      });
    });
    mapRef.current = map;
    return () => {
      if (frame.current) cancelAnimationFrame(frame.current);
      map.remove();
      mapRef.current = null;
    };
    // created once; the theme at open time is enough for a demo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pickup marker follows the GPS until a ride is booked
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!pickupRef.current) {
      const el = document.createElement('div');
      el.className = 'size-5 rounded-full border-4 border-white bg-jade-500 shadow-lg';
      pickupRef.current = new mapboxgl.Marker({ element: el }).setLngLat([pickup.lng, pickup.lat]).addTo(map);
    }
    if (phase === 'pick') {
      pickupRef.current.setLngLat([pickup.lng, pickup.lat]);
      map.easeTo({ center: [pickup.lng, pickup.lat] });
    }
  }, [pickup.lat, pickup.lng, phase]);

  const drawLine = useCallback((coords: [number, number][], kind: 'approach' | 'trip') => {
    const src = mapRef.current?.getSource(SOURCE) as mapboxgl.GeoJSONSource | undefined;
    src?.setData({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { kind }, geometry: { type: 'LineString', coordinates: coords } }] });
  }, []);

  const fit = useCallback((coords: [number, number][]) => {
    const map = mapRef.current;
    if (!map || coords.length < 2) return;
    const b = coords.reduce((acc, c) => acc.extend(c), new mapboxgl.LngLatBounds(coords[0], coords[0]));
    map.fitBounds(b, { padding: { top: 90, bottom: 320, left: 40, right: 40 }, duration: 600 });
  }, []);

  const showCar = useCallback((at: Coordinates, bearing: number) => {
    const map = mapRef.current;
    if (!map) return;
    if (!carRef.current) {
      const el = document.createElement('div');
      el.innerHTML = CAR_SVG;
      carRef.current = new mapboxgl.Marker({ element: el, rotationAlignment: 'map' });
    }
    carRef.current.setLngLat([at.lng, at.lat]).setRotation(bearing);
    if (!carRef.current.getElement().isConnected) carRef.current.addTo(map);
  }, []);

  /** Drive the car along a track in `ms`, counting the real duration down. */
  const play = useCallback(
    (track: Track, durationS: number, onDone: () => void) => {
      if (frame.current) cancelAnimationFrame(frame.current);
      const ms = playbackMs(durationS);
      const start = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - start) / ms);
        const p = pointAt(track, k);
        showCar(p.at, p.bearing);
        setRemainingS(Math.round(durationS * (1 - k)));
        if (k < 1) frame.current = requestAnimationFrame(step);
        else onDone();
      };
      frame.current = requestAnimationFrame(step);
    },
    [showCar],
  );

  const choose = async (place: Place) => {
    setDest(place);
    setError(null);
    setPhase('quote');
    setTrip(null);
    const map = mapRef.current;
    if (map) {
      if (!destRef.current) {
        const el = document.createElement('div');
        el.innerHTML = `<svg width="30" height="38" viewBox="0 0 36 46"><path d="M18 45s15-15.2 15-27A15 15 0 0 0 3 18c0 11.8 15 27 15 27Z" fill="#ef4444" stroke="white" stroke-width="2.5"/><circle cx="18" cy="18" r="5.5" fill="white"/></svg>`;
        destRef.current = new mapboxgl.Marker({ element: el, anchor: 'bottom' });
      }
      destRef.current.setLngLat([place.coordinates.lng, place.coordinates.lat]).addTo(map);
    }
    try {
      const res = await fetchRoutes(pickup, place.coordinates, { live: true, avoidTolls: false, destinationName: place.name });
      const best = [...res.routes].sort((a, b) => a.durationSeconds - b.durationSeconds)[0];
      setTrip(best);
      const coords = best.geometry.coordinates as [number, number][];
      drawLine(coords, 'trip');
      fit(coords);
    } catch {
      setError(t('Tak dapat kira laluan. Cuba destinasi lain.', 'Couldn’t calculate a route. Try another destination.'));
    }
  };

  const book = async () => {
    if (!trip) return;
    setPhase('searching');
    const start = nearbyStart(pickup);
    let approach: Route | null = null;
    try {
      const res = await fetchRoutes(start, pickup, { live: true, avoidTolls: false, destinationName: 'pickup' });
      approach = [...res.routes].sort((a, b) => a.durationSeconds - b.durationSeconds)[0];
    } catch {
      approach = null;
    }
    // a short "finding a driver" moment, as a real app would have
    await new Promise((r) => setTimeout(r, 2500));
    const coords = (approach?.geometry.coordinates as [number, number][] | undefined) ?? [
      [start.lng, start.lat],
      [pickup.lng, pickup.lat],
    ];
    drawLine(coords, 'approach');
    fit(coords);
    setPhase('approach');
    play(buildTrack(coords), approach?.durationSeconds ?? 300, () => setPhase('arrived'));
  };

  const startTrip = () => {
    if (!trip) return;
    const coords = trip.geometry.coordinates as [number, number][];
    drawLine(coords, 'trip');
    fit(coords);
    setPhase('trip');
    play(buildTrack(coords), trip.durationSeconds, () => setPhase('done'));
  };

  const reset = () => {
    if (frame.current) cancelAnimationFrame(frame.current);
    carRef.current?.remove();
    destRef.current?.remove();
    drawLine([], 'trip');
    setDest(null);
    setTrip(null);
    setStars(0);
    setError(null);
    setPhase('pick');
  };

  const quote = trip ? fareQuote(trip.distanceMeters, trip.durationSeconds, ride) : null;
  const finalFare = quote ? (quote.min + quote.max) / 2 : 0;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-ink-100 dark:bg-ink-950">
      <div className="absolute inset-0">
        <div ref={containerRef} className="h-full w-full" />
      </div>

      <header className="safe-top absolute inset-x-0 top-0 z-10 p-3">
        <div className="glass mx-auto flex max-w-md items-center gap-2 rounded-2xl p-2 pr-3 shadow-float">
          <LogoMark className="size-9" />
          <p className="flex-1 text-sm font-bold">{t('JalanGo Ride', 'JalanGo Ride')}</p>
          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-black text-ink-950">{t('DEMO', 'DEMO')}</span>
        </div>
        <p className="mx-auto mt-1.5 max-w-md rounded-xl bg-ink-950/70 px-3 py-1.5 text-center text-[11px] text-white">
          {t('Prototaip untuk demonstrasi sahaja: tiada tempahan sebenar, tiada pemandu sebenar, tiada bayaran.', 'Prototype for demonstration only: no real booking, no real driver, no payment.')}
        </p>
      </header>

      <section className="absolute inset-x-0 bottom-0 z-10 p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <div className="glass mx-auto max-w-md rounded-3xl p-4 shadow-float">
          {phase === 'pick' && <PickDestination usingDefault={usingDefault} onPick={(p) => void choose(p)} />}

          {phase === 'quote' && dest && (
            <div className="space-y-3">
              <TripHeader dest={dest} onClose={reset} />
              {error && <p className="text-sm text-red-600">{error}</p>}
              {!trip && !error && (
                <p className="flex items-center gap-2 text-sm text-ink-500">
                  <Loader2 className="size-4 animate-spin" /> {t('Mengira laluan dan tambang…', 'Working out the route and fare…')}
                </p>
              )}
              {trip && (
                <>
                  <p className="text-xs text-ink-500">
                    {formatDistance(trip.distanceMeters)} · {formatDuration(trip.durationSeconds)} {t('(laluan sebenar, trafik semasa)', '(real route, current traffic)')}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {(['car', 'xl'] as const).map((c) => {
                      const q = fareQuote(trip.distanceMeters, trip.durationSeconds, c);
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setRide(c)}
                          aria-pressed={ride === c}
                          className={cn('rounded-2xl p-3 text-left ring-2', ride === c ? 'bg-jade-500/10 ring-jade-500' : 'ring-ink-200 dark:ring-ink-700')}
                        >
                          <span className="flex items-center gap-1.5 text-sm font-bold">
                            {c === 'car' ? <Car className="size-4" /> : <Users className="size-4" />}
                            {c === 'car' ? t('Kereta (4)', 'Car (4)') : t('XL (6)', 'XL (6)')}
                          </span>
                          <span className="mt-1 block text-base font-black tabular-nums">
                            {rm(q.min)} – {q.max.toFixed(2)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-ink-500">{t('Tambang ialah anggaran demo (asas + per km + per minit), bukan tarif sebenar.', 'Fares are a demo estimate (base + per km + per minute), not a real tariff.')}</p>
                  <button type="button" onClick={() => void book()} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-jade-500 py-3 text-base font-bold text-ink-950">
                    <CarFront className="size-5" /> {t('Tempah (demo)', 'Book (demo)')}
                  </button>
                </>
              )}
            </div>
          )}

          {phase === 'searching' && (
            <div className="space-y-3 text-center">
              <Loader2 className="mx-auto size-8 animate-spin text-jade-500" />
              <p className="font-bold">{t('Mencari pemandu berhampiran…', 'Finding a driver nearby…')}</p>
              <button type="button" onClick={reset} className="text-sm font-semibold text-red-600">
                {t('Batal', 'Cancel')}
              </button>
            </div>
          )}

          {(phase === 'approach' || phase === 'arrived' || phase === 'trip') && dest && (
            <div className="space-y-3">
              <p className="text-lg font-black">
                {phase === 'approach'
                  ? t(`Pemandu tiba dalam ${Math.max(1, Math.round(remainingS / 60))} min`, `Driver arrives in ${Math.max(1, Math.round(remainingS / 60))} min`)
                  : phase === 'arrived'
                    ? t('Pemandu sudah tiba', 'Your driver is here')
                    : t(`Tiba di destinasi dalam ${Math.max(1, Math.round(remainingS / 60))} min`, `Arriving in ${Math.max(1, Math.round(remainingS / 60))} min`)}
              </p>
              <DriverCard ride={ride} />
              {phase === 'trip' && (
                <p className="flex items-center gap-1.5 text-sm text-ink-600 dark:text-ink-300">
                  <Navigation className="size-4" /> {dest.name}
                </p>
              )}
              {phase === 'arrived' && (
                <button type="button" onClick={startTrip} className="w-full rounded-2xl bg-jade-500 py-3 text-base font-bold text-ink-950">
                  {t('Mula perjalanan (demo)', 'Start trip (demo)')}
                </button>
              )}
              {phase === 'approach' && (
                <button type="button" onClick={reset} className="w-full text-sm font-semibold text-red-600">
                  {t('Batal tempahan', 'Cancel booking')}
                </button>
              )}
            </div>
          )}

          {phase === 'done' && dest && trip && (
            <div className="space-y-3 text-center">
              <CheckCircle2 className="mx-auto size-10 text-jade-500" />
              <p className="text-lg font-black">{t('Anda telah tiba', 'You have arrived')}</p>
              <p className="text-sm text-ink-500">
                {dest.name} · {formatDistance(trip.distanceMeters)} · {formatDuration(trip.durationSeconds)}
              </p>
              <p className="text-2xl font-black tabular-nums">{rm(finalFare)}</p>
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
        </div>
      </section>
    </div>
  );
}

function PickDestination({ usingDefault, onPick }: { usingDefault: boolean; onPick: (p: Place) => void }) {
  const [t] = useT();
  const [q, setQ] = useState('');
  const search = usePlaceSearch(q);
  const shown = q.trim().length >= 2 ? search.results.slice(0, 5) : [];
  return (
    <div className="space-y-2">
      <p className="text-lg font-black">{t('Nak ke mana?', 'Where to?')}</p>
      {usingDefault && <p className="text-[11px] text-amber-700 dark:text-amber-300">{t('Lokasi anda belum tersedia: titik ambil contoh di Kuala Lumpur.', 'Your location isn’t available yet: sample pickup in Kuala Lumpur.')}</p>}
      <label className="flex items-center gap-2 rounded-2xl bg-ink-50 px-3 py-2.5 ring-1 ring-ink-900/10 dark:bg-ink-800/60 dark:ring-white/10">
        <Search className="size-4 text-ink-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('Cari destinasi', 'Search for a destination')}
          aria-label={t('Cari destinasi', 'Search for a destination')}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
        {search.loading && <Loader2 className="size-4 animate-spin text-ink-400" />}
      </label>
      {shown.length > 0 && (
        <ul className="divide-y divide-ink-100 overflow-hidden rounded-2xl bg-white dark:divide-ink-800 dark:bg-ink-900">
          {shown.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onPick(p)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-ink-50 dark:hover:bg-ink-800">
                <MapPin className="size-4 shrink-0 text-ink-400" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{p.name}</span>
                  {p.address && <span className="block truncate text-xs text-ink-500">{p.address}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TripHeader({ dest, onClose }: { dest: Place; onClose: () => void }) {
  const [t] = useT();
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-ink-500">{t('Dari lokasi anda ke', 'From your location to')}</p>
        <p className="truncate font-bold">{dest.name}</p>
      </div>
      <button type="button" onClick={onClose} aria-label={t('Tukar destinasi', 'Change destination')} className="grid size-8 place-items-center rounded-full hover:bg-ink-500/10">
        <X className="size-4" />
      </button>
    </div>
  );
}

/** The demo driver: clearly fictional, never a real person. */
function DriverCard({ ride }: { ride: RideClass }) {
  const [t] = useT();
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-ink-50 p-3 dark:bg-ink-800/60">
      <span className="grid size-11 place-items-center rounded-full bg-jade-500/20 text-lg font-black text-jade-700">D</span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">
          {t('Pemandu Demo', 'Demo Driver')} <span className="rounded bg-amber-400 px-1 text-[10px] font-black text-ink-950">{t('DEMO', 'DEMO')}</span>
        </p>
        <p className="text-xs text-ink-500">{ride === 'car' ? t('Perodua Bezza · Putih', 'Perodua Bezza · White') : t('Toyota Innova · Perak', 'Toyota Innova · Silver')}</p>
        <p className="font-mono text-sm font-bold">{t('DEMO 1234', 'DEMO 1234')}</p>
      </div>
      <span className="grid size-10 place-items-center rounded-full bg-ink-200 text-ink-400 dark:bg-ink-700" title={t('Panggilan tidak tersedia dalam demo', 'Calls are not available in the demo')}>
        <Phone className="size-4" />
      </span>
    </div>
  );
}
