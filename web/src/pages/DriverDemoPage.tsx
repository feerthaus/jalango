import 'mapbox-gl/dist/mapbox-gl.css';
import { CheckCircle2, Clock, Loader2, MapPin, Navigation, Power, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { DemoHeader } from '@/components/rideDemo/RideDemoParts';
import { useRideMap } from '@/components/rideDemo/useRideMap';
import { useAuth } from '@/contexts/AuthContext';
import { useLocation } from '@/contexts/LocationContext';
import { usePageMeta } from '@/hooks/usePageMeta';
import { DEFAULT_CENTER } from '@/lib/config';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { acceptTrip, advanceTrip, driverTrip, myDriverProfile, openRequests, pingDriver, setDriver, type DriverProfile, type DriverTrip, type OpenRequest } from '@/services/rideDemoService';
import type { Coordinates } from '@/types';
import { formatDistance } from '@/utils/geo';

const POLL_MS = 4000;
const PING_MS = 5000;
const rm = (n: number | null) => (n === null ? '' : `RM ${Number(n).toFixed(2)}`);

/** Google Maps directions link (works on any phone; JalanGo navigation stays in the main app). */
const navLink = (to: Coordinates) => `/?tempat=${to.lat.toFixed(6)}%2C${to.lng.toFixed(6)}`;

/**
 * JalanGo Ride DEMO, driver side: go online, see demo bookings nearby, accept
 * one and move it on (arrived → start → finish). While online, this phone's
 * position is sent every 5 s so the passenger can follow it. DEMO only.
 */
export function DriverDemoPage() {
  const [t] = useT();
  usePageMeta({ title: t('Mod pemandu (demo)', 'Driver mode (demo)'), noindex: true });
  const { user, loading } = useAuth();
  const { fix, request } = useLocation();
  const containerRef = useRef<HTMLDivElement>(null);
  const here: Coordinates = fix?.coordinates ?? DEFAULT_CENTER;
  const map = useRideMap(containerRef, here);

  const [profile, setProfile] = useState<DriverProfile>({ online: false, vehicle: 'Perodua Bezza · Putih', plate: 'DEMO 1234', seats: 4 });
  const [requests, setRequests] = useState<OpenRequest[]>([]);
  const [trip, setTrip] = useState<DriverTrip | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => request(), [request]);
  useEffect(() => {
    if (!user || !supabase) return;
    void myDriverProfile()
      .then((p) => p && setProfile(p))
      .catch(() => undefined);
  }, [user]);

  // My car on the map
  useEffect(() => {
    if (fix) map.showCar(fix.coordinates, fix.heading ?? 0);
  }, [fix, map]);

  // Send my position while online
  const hereRef = useRef(here);
  hereRef.current = here;
  useEffect(() => {
    if (!profile.online || !fix) return;
    const send = () => void pingDriver(hereRef.current, fix?.heading ?? null).catch(() => undefined);
    send();
    const id = window.setInterval(send, PING_MS);
    return () => window.clearInterval(id);
    // fix changes often; the interval reads the latest position from the ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.online, Boolean(fix)]);

  // Poll: my current trip, else open requests nearby
  const refresh = useCallback(async () => {
    if (!profile.online) return;
    const current = await driverTrip().catch(() => null);
    setTrip(current);
    if (!current) setRequests(await openRequests(hereRef.current).catch(() => []));
  }, [profile.online]);
  useEffect(() => {
    if (!profile.online) return;
    void refresh();
    const id = window.setInterval(() => void refresh(), POLL_MS);
    return () => window.clearInterval(id);
  }, [profile.online, refresh]);

  // Show the job on the map
  useEffect(() => {
    if (!trip) {
      map.setPins([], false);
      map.drawLine([], 'trip');
      return;
    }
    const pickup = { lat: trip.pickup_lat, lng: trip.pickup_lng };
    map.setPickup(pickup);
    if (trip.kind === 'tour') map.setPins(trip.stops.map((s) => ({ lat: s.lat, lng: s.lng })), true);
    else if (trip.dest_lat !== null && trip.dest_lng !== null) map.setPins([{ lat: trip.dest_lat, lng: trip.dest_lng }], false);
    map.fit([
      [hereRef.current.lng, hereRef.current.lat],
      [pickup.lng, pickup.lat],
    ]);
  }, [trip?.id, trip?.kind, map]);

  const toggleOnline = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = { ...profile, online: !profile.online };
      await setDriver(next);
      setProfile(next);
      if (!next.online) {
        setRequests([]);
        setTrip(null);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const act = async (fn: () => Promise<boolean>, failMsg: string) => {
    setBusy(true);
    setError(null);
    try {
      if (!(await fn())) setError(failMsg);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!loading && (!user || !supabase)) {
    return (
      <div className="grid h-dvh place-items-center bg-ink-100 p-6 text-center dark:bg-ink-950">
        <div className="max-w-sm space-y-3">
          <p className="text-lg font-black">{t('Mod pemandu (demo)', 'Driver mode (demo)')}</p>
          <p className="text-sm text-ink-500">{t('Log masuk dengan akaun ujian untuk menjadi pemandu demo.', 'Sign in with a test account to be a demo driver.')}</p>
          <Link to="/profile" className="inline-block rounded-2xl bg-jade-500 px-5 py-2.5 font-bold text-ink-950">
            {t('Log masuk', 'Sign in')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-ink-100 dark:bg-ink-950">
      <div className="absolute inset-0">
        <div ref={containerRef} className="h-full w-full" />
      </div>
      <DemoHeader
        title={t('Mod pemandu', 'Driver mode')}
        right={
          <Link to="/demo/ride" className="rounded-full bg-ink-500/10 px-2 py-0.5 text-[11px] font-semibold">
            {t('Penumpang', 'Passenger')}
          </Link>
        }
      />

      <section className="absolute inset-x-0 bottom-0 z-10 p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <div className="glass mx-auto max-h-[62dvh] max-w-md space-y-3 overflow-y-auto rounded-3xl p-4 shadow-float">
          {!trip && (
            <>
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-black">{profile.online ? t('Anda online', 'You are online') : t('Anda offline', 'You are offline')}</p>
                  <p className="truncate text-xs text-ink-500">
                    {profile.vehicle} · {profile.plate}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleOnline()}
                  disabled={busy}
                  aria-pressed={profile.online}
                  className={cn('flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold', profile.online ? 'bg-red-500/15 text-red-700 dark:text-red-300' : 'bg-jade-500 text-ink-950')}
                >
                  <Power className="size-4" /> {profile.online ? t('Offline', 'Go offline') : t('Online', 'Go online')}
                </button>
              </div>
              {!profile.online && <VehicleForm profile={profile} setProfile={setProfile} />}
              {profile.online && (
                <>
                  <p className="text-xs font-semibold text-ink-500">{t('Tempahan demo berhampiran (30 km)', 'Demo bookings nearby (30 km)')}</p>
                  {requests.length === 0 ? (
                    <p className="flex items-center gap-2 text-sm text-ink-500">
                      <Loader2 className="size-4 animate-spin" /> {t('Menunggu tempahan… Buka /demo/ride di telefon lain untuk menempah.', 'Waiting for bookings… Open /demo/ride on another phone to book.')}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {requests.map((r) => (
                        <li key={r.id} className="rounded-2xl bg-ink-50 p-3 dark:bg-ink-800/60">
                          <p className="text-sm font-bold">
                            {r.kind === 'tour' ? t(`Pelancong · ${r.hours} jam · ${r.stop_count} hentian`, `Tour · ${r.hours} h · ${r.stop_count} stops`) : t(`Perjalanan ke ${r.dest_name ?? ''}`, `Ride to ${r.dest_name ?? ''}`)}
                          </p>
                          <p className="text-xs text-ink-500">
                            {t(`Ambil ${formatDistance(r.distance_m)} dari anda`, `Pickup ${formatDistance(r.distance_m)} away`)} · {r.ride_class === 'xl' ? t('XL', 'XL') : t('Kereta', 'Car')} · {rm(r.fare_min)}
                          </p>
                          <button type="button" disabled={busy} onClick={() => void act(() => acceptTrip(r.id), t('Tempahan sudah diambil atau tamat.', 'Already taken or expired.'))} className="mt-2 w-full rounded-xl bg-jade-500 py-2 text-sm font-bold text-ink-950">
                            {t('Terima', 'Accept')}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
              {done && (
                <p className="flex items-center gap-1.5 text-sm font-semibold text-jade-700 dark:text-jade-300">
                  <CheckCircle2 className="size-4" /> {t('Perjalanan selesai.', 'Trip finished.')}
                </p>
              )}
            </>
          )}

          {trip && (
            <>
              <p className="text-lg font-black">
                {trip.status === 'accepted' ? t('Pergi ambil penumpang', 'Go to the pickup') : trip.status === 'arrived' ? t('Menunggu penumpang', 'Waiting for the passenger') : trip.kind === 'tour' ? t('Lawatan sedang berjalan', 'Tour in progress') : t('Hantar ke destinasi', 'Drive to the destination')}
              </p>
              <p className="text-xs text-ink-500">
                {trip.kind === 'tour' ? t(`Pelancong · ${trip.hours} jam`, `Tour · ${trip.hours} h`) : t('Perjalanan', 'Ride')} · {rm(trip.fare_min)} {t('(demo)', '(demo)')}
              </p>
              {!(trip.kind === 'tour' && trip.status === 'in_trip') && (
              <a href={navLink(trip.status === 'in_trip' && trip.dest_lat !== null && trip.dest_lng !== null ? { lat: trip.dest_lat, lng: trip.dest_lng } : { lat: trip.pickup_lat, lng: trip.pickup_lng })} target="_blank" rel="noopener" className="flex items-center justify-center gap-1.5 rounded-xl bg-ink-500/10 py-2 text-sm font-semibold">
                <Navigation className="size-4" /> {trip.status === 'in_trip' && trip.kind === 'ride' ? t('Navigasi ke destinasi (JalanGo)', 'Navigate to the destination (JalanGo)') : t('Navigasi ke penumpang (JalanGo)', 'Navigate to the passenger (JalanGo)')}
              </a>
              )}
              {trip.kind === 'ride' && trip.dest_name && (
                <p className="flex items-center gap-1.5 text-sm">
                  <MapPin className="size-4 text-red-500" /> {trip.dest_name}
                </p>
              )}
              {trip.kind === 'tour' && (
                <ol className="space-y-1">
                  {trip.stops.map((s, i) => (
                    <li key={`${s.name}-${i}`} className="flex items-center gap-2 text-sm">
                      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-violet-600 text-[10px] font-black text-white">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate">{s.name}</span>
                      <a href={navLink({ lat: s.lat, lng: s.lng })} target="_blank" rel="noopener" className="text-xs font-semibold text-jade-700 underline dark:text-jade-300">
                        {t('Navigasi', 'Navigate')}
                      </a>
                    </li>
                  ))}
                </ol>
              )}
              {trip.status === 'accepted' && (
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" disabled={busy} onClick={() => void act(() => advanceTrip(trip.id, 'requested'), t('Tak dapat lepaskan.', 'Couldn’t release it.'))} className="rounded-xl bg-ink-500/10 py-2.5 text-sm font-semibold">
                    {t('Lepaskan', 'Release')}
                  </button>
                  <button type="button" disabled={busy} onClick={() => void act(() => advanceTrip(trip.id, 'arrived'), t('Tak dapat kemas kini.', 'Couldn’t update.'))} className="rounded-xl bg-jade-500 py-2.5 text-sm font-bold text-ink-950">
                    {t('Saya sudah tiba', 'I have arrived')}
                  </button>
                </div>
              )}
              {trip.status === 'arrived' && (
                <button type="button" disabled={busy} onClick={() => void act(() => advanceTrip(trip.id, 'in_trip'), t('Tak dapat kemas kini.', 'Couldn’t update.'))} className="w-full rounded-xl bg-jade-500 py-2.5 text-sm font-bold text-ink-950">
                  {trip.kind === 'tour' ? t('Mula lawatan', 'Start tour') : t('Mula perjalanan', 'Start trip')}
                </button>
              )}
              {trip.status === 'in_trip' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void act(async () => {
                      const ok = await advanceTrip(trip.id, 'completed');
                      if (ok) setDone(true);
                      return ok;
                    }, t('Tak dapat kemas kini.', 'Couldn’t update.'))
                  }
                  className="w-full rounded-xl bg-jade-500 py-2.5 text-sm font-bold text-ink-950"
                >
                  {trip.kind === 'tour' ? t('Tamat lawatan', 'End tour') : t('Selesai', 'Finish')}
                </button>
              )}
            </>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <p className="text-[11px] text-ink-500">{t('Semasa online, kedudukan telefon ini dihantar setiap 5 saat kepada penumpang tempahan anda sahaja. Offline = berhenti.', 'While online, this phone’s position is sent every 5 s, only to the passenger of your booking. Offline = stops.')}</p>
        </div>
      </section>
    </div>
  );
}

function VehicleForm({ profile, setProfile }: { profile: DriverProfile; setProfile: (p: DriverProfile) => void }) {
  const [t] = useT();
  const input = 'w-full rounded-xl bg-ink-50 px-3 py-2 text-sm ring-1 ring-ink-900/10 dark:bg-ink-800 dark:ring-white/10';
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="col-span-2 text-xs">
        {t('Kenderaan', 'Vehicle')}
        <input className={input} value={profile.vehicle} maxLength={60} onChange={(e) => setProfile({ ...profile, vehicle: e.target.value })} />
      </label>
      <label className="text-xs">
        {t('Plat (demo)', 'Plate (demo)')}
        <input className={input} value={profile.plate} maxLength={16} onChange={(e) => setProfile({ ...profile, plate: e.target.value.toUpperCase() })} />
      </label>
      <label className="text-xs">
        <span className="flex items-center gap-1">
          <Users className="size-3" /> {t('Tempat duduk', 'Seats')}
        </span>
        <select className={input} value={profile.seats} onChange={(e) => setProfile({ ...profile, seats: Number(e.target.value) === 6 ? 6 : 4 })}>
          <option value={4}>{t('4 (Kereta)', '4 (Car)')}</option>
          <option value={6}>{t('6 (XL)', '6 (XL)')}</option>
        </select>
      </label>
      <p className="col-span-2 flex items-center gap-1 text-[11px] text-ink-500">
        <Clock className="size-3" /> {t('Untuk demo, gunakan plat contoh; jangan masukkan maklumat peribadi.', 'For the demo, use a sample plate; don’t enter personal details.')}
      </p>
    </div>
  );
}
