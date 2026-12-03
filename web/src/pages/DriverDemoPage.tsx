import 'mapbox-gl/dist/mapbox-gl.css';
import { CalendarClock, CheckCircle2, History, Loader2, Luggage, MapPin, Navigation, Plane, Power, ShieldCheck, Star, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { FareBreakdown, NegotiationBox } from '@/components/rideDemo/Negotiation';
import { DemoHeader } from '@/components/rideDemo/RideDemoParts';
import { TripChat } from '@/components/rideDemo/TripChat';
import { SafetyButton } from '@/components/rideDemo/SafetySheet';
import { DriverPaymentPanel } from '@/components/payments/DriverPaymentPanel';
import { CommissionPayCard } from '@/components/payments/CommissionPayCard';
import { CancelReasons } from '@/components/rideDemo/CancelReasons';
import { fetchPilotInfo } from '@/services/ridePilotService';
import { useRideMap } from '@/components/rideDemo/useRideMap';
import { useAuth } from '@/contexts/AuthContext';
import { useLocation } from '@/contexts/LocationContext';
import { usePageMeta } from '@/hooks/usePageMeta';
import { vibrate } from '@/hooks/useVoiceAlerts';
import { chime } from '@/lib/arrivalAlarm';
import { DEFAULT_CENTER } from '@/lib/config';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { isNativeApp, keepAwake, notify, openAppSettings, requestNotifyPermission, watchBackgroundLocation } from '@/lib/native';
import { supabase } from '@/lib/supabase';
import { HistoryList } from '@/pages/RideDemoPage';
import {
  driverCancel,
  driverEarnings,
  ratePassenger,
  type DriverEarnings,
  type DriverCancelReason,
  acceptOffer,
  advanceTrip,
  declineOffer,
  driverHistory,
  driverTripV2,
  fareAccept,
  fareCounter,
  fareReject,
  fetchCategories,
  myDriverV2,
  myOffersV2,
  negotiation,
  pingDriver,
  RideDemoError,
  setDriverV2,
  startWithPin,
  type DriverProfileV2,
  type DriverTripV2,
  type HistoryRow,
  type Negotiation,
  type OfferV2,
} from '@/services/rideDemoService';
import { hintMessage } from '@/utils/negotiation';
import type { Coordinates } from '@/types';
import { formatDistance } from '@/utils/geo';
import type { ServiceType, VehicleCategory } from '@/utils/rideDemo';

const POLL_MS = 3000;
const PING_MS = 5000;
const rm = (n: number | null) => (n === null ? '' : `RM ${Number(n).toFixed(2)}`);
const mid = (a: number | null, b: number | null) => (a === null ? 0 : (Number(a) + Number(b ?? a)) / 2);
/** Opens JalanGo on the place (its own navigation); no Google. */
const navLink = (to: Coordinates) => `/?tempat=${to.lat.toFixed(6)}%2C${to.lng.toFixed(6)}`;
const SERVICE: Record<ServiceType, [string, string]> = { airport: ['Airport', 'Airport'], p2p: ['Terus', 'Point-to-point'], hourly: ['Ikut jam', 'Hourly'], multi: ['Banyak hentian', 'Multi-stop'] };

/**
 * JalanGo Tourist Mobility, driver side (Investor Demo 2.0): pick a vehicle
 * category, go online, get offers one at a time (20 s, with a sound), accept or
 * decline, start only with the passenger's PIN, see trip history. DEMO only.
 */
export function DriverDemoPage() {
  const [t, lang] = useT();
  // R3: live pilot labels; a driver waiting at the pickup can end the booking with a reason
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    void fetchPilotInfo()
      .then((p) => setLive(p.live))
      .catch(() => setLive(false));
  }, []);
  const [cancelAsk, setCancelAsk] = useState(false);
  const arrivedAt = useRef<{ id: string; at: number } | null>(null);
  usePageMeta({ title: t('Mod pemandu (demo)', 'Driver mode (demo)'), noindex: true });
  const { user, loading } = useAuth();
  const { fix, request } = useLocation();
  const containerRef = useRef<HTMLDivElement>(null);
  const here: Coordinates = fix?.coordinates ?? DEFAULT_CENTER;
  const map = useRideMap(containerRef, here);

  const [categories, setCategories] = useState<VehicleCategory[]>([]);
  const [profile, setProfile] = useState<DriverProfileV2>({ online: false, vehicle: 'Perodua Bezza · Putih', plate: 'DEMO 1234', category_code: 'sedan', operator_name: null });
  const [offers, setOffers] = useState<OfferV2[]>([]);
  // the negotiation of the offer on screen, or of the current trip (agreed fare)
  const [neg, setNeg] = useState<Negotiation | null>(null);
  const [trip, setTrip] = useState<DriverTripV2 | null>(null);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // R4: the trip just finished, to confirm its payment; earnings and commission owed
  const [paidTrip, setPaidTrip] = useState<string | null>(null);
  const [earnings, setEarnings] = useState<DriverEarnings | null>(null);
  const openHistory = () =>
    void Promise.all([driverHistory().catch(() => []), driverEarnings().catch(() => null)]).then(([h, e]) => {
      setEarnings(e);
      setHistory(h);
    });
  // Commission still owed (pilot): a reminder on the main screen, details in History
  useEffect(() => {
    if (live) void driverEarnings().then(setEarnings).catch(() => undefined);
  }, [live]);
  const [history, setHistory] = useState<HistoryRow[] | null>(null);
  const [, tick] = useState(0);
  const seenOffers = useRef(new Set<string>());

  useEffect(() => request(), [request]);
  useEffect(() => {
    if (!user || !supabase) return;
    void fetchCategories()
      .then(setCategories)
      .catch(() => undefined);
    void myDriverV2()
      .then((p) => p && setProfile({ ...p, category_code: p.category_code ?? 'sedan' }))
      .catch(() => undefined);
  }, [user]);

  useEffect(() => {
    if (fix) map.showCar(fix.coordinates, fix.heading ?? 0);
  }, [fix, map]);

  const hereRef = useRef(here);
  const nativeFix = useRef<{ at: Coordinates; heading: number | null; t: number } | null>(null);
  // In the driver app a fresher background fix (screen off / app in background) wins over the browser one
  hereRef.current = nativeFix.current && Date.now() - nativeFix.current.t < 60_000 ? nativeFix.current.at : here;
  const lastPing = useRef(0);
  useEffect(() => {
    if (!profile.online || !fix) return;
    const send = () => {
      lastPing.current = Date.now();
      void pingDriver(hereRef.current, nativeFix.current?.heading ?? fix?.heading ?? null).catch(() => undefined);
    };
    send();
    const id = window.setInterval(send, PING_MS);
    return () => window.clearInterval(id);
    // the interval reads the latest position from the ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.online, Boolean(fix)]);

  // R7 driver app: background location, screen kept on and offer notifications while online
  const [locDenied, setLocDenied] = useState(false);
  useEffect(() => {
    if (!profile.online || !isNativeApp()) return;
    keepAwake(true);
    void requestNotifyPermission();
    let stop: (() => void) | null = null;
    let cancelled = false;
    void watchBackgroundLocation(
      { title: t('JalanGo Pemandu: anda online', 'JalanGo Driver: you are online'), message: t('Lokasi dikongsi untuk tempahan. Tekan Offline dalam app untuk berhenti.', 'Sharing your location for bookings. Go offline in the app to stop.') },
      (f) => {
        nativeFix.current = { at: { lat: f.lat, lng: f.lng }, heading: f.heading, t: Date.now() };
        hereRef.current = nativeFix.current.at;
        setLocDenied(false);
        if (Date.now() - lastPing.current >= PING_MS) {
          lastPing.current = Date.now();
          void pingDriver(nativeFix.current.at, f.heading).catch(() => undefined);
        }
      },
      () => setLocDenied(true),
    ).then((s) => {
      if (cancelled) s();
      else stop = s;
    });
    return () => {
      cancelled = true;
      stop?.();
      keepAwake(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.online]);

  const refresh = useCallback(async () => {
    if (!profile.online) return;
    const current = await driverTripV2().catch(() => null);
    setTrip(current);
    if (current) {
      setOffers([]);
      setNeg(await negotiation(current.id).catch(() => null));
      return;
    }
    const list = await myOffersV2().catch(() => [] as OfferV2[]);
    // a new offer, or the passenger answered: sound + vibration (the screen must be open; no push yet)
    const key = (o: OfferV2) => `${o.id}:${o.offer_by === 'passenger' ? (o.offer_id ?? '') : ''}`;
    if (list.some((o) => (!o.negotiation || o.offer_by === 'passenger') && !seenOffers.current.has(key(o)))) {
      chime();
      vibrate([300, 120, 300]);
      if (document.hidden) notify(t('Tawaran tempahan baru', 'New booking offer'), t('Buka JalanGo Pemandu untuk terima atau runding.', 'Open JalanGo Driver to accept or negotiate.'));
    }
    list.forEach((o) => seenOffers.current.add(key(o)));
    setOffers(list);
    setNeg(list[0]?.negotiation ? await negotiation(list[0].id).catch(() => null) : null);
  }, [profile.online, t]);
  useEffect(() => {
    if (!profile.online) return;
    void refresh();
    const id = window.setInterval(() => void refresh(), POLL_MS);
    const clock = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => {
      window.clearInterval(id);
      window.clearInterval(clock);
    };
  }, [profile.online, refresh]);

  useEffect(() => {
    if (!trip) {
      map.setPins([], false);
      return;
    }
    const pickup = { lat: trip.pickup_lat, lng: trip.pickup_lng };
    map.setPickup(pickup);
    if (trip.stops.length) map.setPins(trip.stops.map((s) => ({ lat: s.lat, lng: s.lng })), true);
    else if (trip.dest_lat !== null && trip.dest_lng !== null) map.setPins([{ lat: trip.dest_lat, lng: trip.dest_lng }], false);
    map.fit([
      [hereRef.current.lng, hereRef.current.lat],
      [pickup.lng, pickup.lat],
    ]);
  }, [trip?.id, map]);

  const toggleOnline = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = { ...profile, online: !profile.online };
      await setDriverV2(next);
      setProfile(next);
      if (!next.online) {
        setOffers([]);
        setTrip(null);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const act = async (fn: () => Promise<boolean>, failMsg: string, onOk?: () => void) => {
    setBusy(true);
    setError(null);
    try {
      if (await fn()) onOk?.();
      else setError(failMsg);
      await refresh();
    } catch (e) {
      const m = hintMessage(e instanceof RideDemoError ? e.hint : null);
      setError(m ? t(m) : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const catName = (code: string | null) => {
    const c = categories.find((x) => x.code === code);
    return c ? (lang === 'en' ? c.name_en : c.name_ms) : (code ?? '');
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

  const offer = offers[0];
  const offerLeft = offer ? Math.max(0, Math.round((Date.parse(offer.offer_expires_at) - Date.now()) / 1000)) : 0;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-ink-100 dark:bg-ink-950">
      <div className="absolute inset-0">
        <div ref={containerRef} className="h-full w-full" />
      </div>
      <DemoHeader
        live={live}
        title={t('Mod pemandu', 'Driver mode')}
        right={
          <>
            <button
              type="button"
              onClick={openHistory}
              aria-label={t('Sejarah & pendapatan', 'History & earnings')}
              className="grid size-7 place-items-center rounded-full bg-ink-500/10"
            >
              <History className="size-4" />
            </button>
            <Link to="/demo/ride" className="rounded-full bg-ink-500/10 px-2 py-0.5 text-[11px] font-semibold">
              {t('Penumpang', 'Passenger')}
            </Link>
          </>
        }
      />

      <section className="absolute inset-x-0 bottom-0 z-10 p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <div className="glass mx-auto max-h-[64dvh] max-w-md space-y-3 overflow-y-auto rounded-3xl p-4 shadow-float">
          {!trip && (
            <>
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-black">{profile.online ? t('Anda online', 'You are online') : t('Anda offline', 'You are offline')}</p>
                  <p className="truncate text-xs text-ink-500">
                    {catName(profile.category_code)} · {profile.vehicle} · {profile.plate}
                    {profile.rating ? ` · ★ ${Number(profile.rating).toFixed(1)}` : ''}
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
              {locDenied && (
                <button type="button" onClick={openAppSettings} className="w-full rounded-xl bg-red-500/10 p-2.5 text-left text-xs text-red-800 ring-1 ring-red-500/30 dark:text-red-200">
                  <b>{t('Lokasi tidak dibenarkan.', 'Location is not allowed.')}</b> {t('Penumpang tidak nampak anda. Tekan untuk buka tetapan dan benarkan lokasi.', 'Passengers cannot see you. Tap to open settings and allow location.')}
                </button>
              )}
              {earnings && earnings.commission_owed > 0 && (
                <button type="button" onClick={openHistory} className="w-full rounded-xl bg-amber-400/15 p-2.5 text-left text-xs ring-1 ring-amber-500/30">
                  <b>
                    {t('Komisen JalanGo tertunggak', 'JalanGo commission owed')}: RM{Number(earnings.commission_owed).toFixed(2)}
                  </b>{' '}
                  · {t('bayar setiap Isnin. Tekan untuk QR.', 'pay every Monday. Tap for the QR.')}
                </button>
              )}
              {!profile.online &&
                (live ? (
                  <p className="rounded-xl bg-jade-500/10 p-3 text-xs">
                    {t('Rintis: kenderaan, plat dan kategori diambil daripada permohonan pemandu anda yang diluluskan (jalango.my/pemandu).', 'Pilot: your car, plate and category come from your approved driver application (jalango.my/pemandu).')}
                  </p>
                ) : (
                  <VehicleForm profile={profile} setProfile={setProfile} categories={categories} />
                ))}

              {profile.online && offer && (
                <div className="space-y-2 rounded-2xl bg-jade-500/15 p-3 ring-2 ring-jade-500">
                  {!offer.negotiation && (
                    <>
                      <p className="flex items-center justify-between text-sm font-black">
                        <span>{t('Tawaran baharu', 'New offer')}</span>
                        <span className="tabular-nums">{offerLeft}s</span>
                      </p>
                      <div className="h-1.5 overflow-hidden rounded-full bg-ink-500/20">
                        <div className="h-full bg-jade-500 transition-all" style={{ width: `${(offerLeft / 20) * 100}%` }} />
                      </div>
                    </>
                  )}
                  <p className="text-sm font-bold">
                    {t(...SERVICE[offer.service_type])} · {catName(offer.category_code)}
                    {offer.negotiation ? '' : ` · ${rm(mid(offer.fare_min, offer.fare_max))}`}
                  </p>
                  <p className="text-xs text-ink-600 dark:text-ink-300">
                    {t(`Ambil ${formatDistance(offer.distance_m)} dari anda`, `Pickup ${formatDistance(offer.distance_m)} away`)}
                    {offer.pickup_name ? ` · ${offer.pickup_name}` : ''}
                    {offer.dest_name ? ` → ${offer.dest_name}` : ''}
                    {offer.hours ? t(` · ${offer.hours} jam`, ` · ${offer.hours} h`) : ''}
                    {offer.stop_count ? t(` · ${offer.stop_count} hentian`, ` · ${offer.stop_count} stops`) : ''}
                  </p>
                  {(offer.flight_no || offer.luggage != null || offer.scheduled_at) && (
                    <p className="flex flex-wrap items-center gap-2 text-xs">
                      {offer.flight_no && (
                        <span className="flex items-center gap-1">
                          <Plane className="size-3" /> {offer.flight_no}
                        </span>
                      )}
                      {offer.luggage != null && (
                        <span className="flex items-center gap-1">
                          <Luggage className="size-3" /> {offer.luggage}
                        </span>
                      )}
                      {offer.scheduled_at && (
                        <span className="flex items-center gap-1">
                          <CalendarClock className="size-3" /> {new Date(offer.scheduled_at).toLocaleString(lang === 'ms' ? 'ms-MY' : 'en-MY', { dateStyle: 'short', timeStyle: 'short' })}
                        </span>
                      )}
                    </p>
                  )}
                  {offer.negotiation ? (
                    neg?.current ? (
                      <NegotiationBox
                        n={neg}
                        busy={busy}
                        onAccept={(id) => void act(() => fareAccept(offer.id, id), t('Tawaran sudah tamat.', 'The offer has expired.'))}
                        onCounter={(id, amount) => void act(() => fareCounter(offer.id, id, amount).then(() => true), t('Tawaran sudah tamat.', 'The offer has expired.'))}
                        onReject={(id) => void act(() => fareReject(offer.id, id), t('Tawaran sudah tamat.', 'The offer has expired.'))}
                      />
                    ) : (
                      <p className="flex items-center gap-2 text-sm text-ink-500">
                        <Loader2 className="size-4 animate-spin" /> {t('Memuatkan rundingan…', 'Loading the negotiation…')}
                      </p>
                    )
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" disabled={busy} onClick={() => void act(() => declineOffer(offer.id), t('Tawaran sudah tamat.', 'The offer has expired.'))} className="rounded-xl bg-ink-500/15 py-2.5 text-sm font-semibold">
                        {t('Tolak', 'Decline')}
                      </button>
                      <button type="button" disabled={busy || offerLeft === 0} onClick={() => void act(() => acceptOffer(offer.id), t('Tawaran sudah tamat atau diambil.', 'The offer expired or was taken.'))} className="rounded-xl bg-jade-500 py-2.5 text-sm font-bold text-ink-950">
                        {t('Terima', 'Accept')}
                      </button>
                    </div>
                  )}
                </div>
              )}
              {profile.online && !offer && (
                <p className="flex items-center gap-2 text-sm text-ink-500">
                  <Loader2 className="size-4 animate-spin" /> {t('Menunggu tawaran… Tawaran dihantar kepada pemandu terdekat dahulu (20 saat).', 'Waiting for offers… They go to the nearest driver first (20 seconds).')}
                </p>
              )}
              {done && (
                <p className="flex items-center gap-1.5 text-sm font-semibold text-jade-700 dark:text-jade-300">
                  <CheckCircle2 className="size-4" /> {t('Perjalanan selesai.', 'Trip finished.')}
                </p>
              )}
              {paidTrip && <DriverPaymentPanel tripId={paidTrip} />}
              {paidTrip && <RatePassenger tripId={paidTrip} />}
              {paidTrip && <SafetyButton mode="report" trip={{ id: paidTrip, role: 'driver', vehicle: profile.vehicle, plate: profile.plate }} here={fix?.coordinates ?? null} />}
            </>
          )}

          {trip && (
            <>
              <p className="text-lg font-black">
                {trip.status === 'accepted' ? t('Pergi ambil penumpang', 'Go to the pickup') : trip.status === 'arrived' ? t('Minta PIN penumpang', 'Ask for the passenger’s PIN') : trip.service_type === 'hourly' ? t('Lawatan sedang berjalan', 'Tour in progress') : t('Hantar ke destinasi', 'Drive to the destination')}
              </p>
              <p className="text-xs text-ink-500">
                {t(...SERVICE[trip.service_type])} · {catName(trip.category_code)} · {rm(mid(trip.fare_min, trip.fare_max))} {!live && t('(demo)', '(demo)')}
                {trip.flight_no ? ` · ✈ ${trip.flight_no}` : ''}
                {trip.luggage != null ? t(` · ${trip.luggage} beg`, ` · ${trip.luggage} bags`) : ''}
              </p>
              {!(trip.status === 'in_trip' && trip.stops.length > 0) && (
                <a
                  href={navLink(trip.status === 'in_trip' && trip.dest_lat !== null && trip.dest_lng !== null ? { lat: trip.dest_lat, lng: trip.dest_lng } : { lat: trip.pickup_lat, lng: trip.pickup_lng })}
                  target="_blank"
                  rel="noopener"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-ink-500/10 py-2 text-sm font-semibold"
                >
                  <Navigation className="size-4" /> {trip.status === 'in_trip' ? t('Navigasi ke destinasi (JalanGo)', 'Navigate to the destination (JalanGo)') : t(`Navigasi ke ${trip.pickup_name ?? 'penumpang'} (JalanGo)`, `Navigate to ${trip.pickup_name ?? 'the passenger'} (JalanGo)`)}
                </a>
              )}
              {neg?.agreed_fare != null && <FareBreakdown n={neg} perspective="driver" />}
              {trip.dest_name && !trip.stops.length && (
                <p className="flex items-center gap-1.5 text-sm">
                  <MapPin className="size-4 text-red-500" /> {trip.dest_name}
                </p>
              )}
              {trip.stops.length > 0 && (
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
                    {neg?.agreed_fare != null ? t('Batal', 'Cancel') : t('Lepaskan', 'Release')}
                  </button>
                  <button type="button" disabled={busy} onClick={() => void act(() => advanceTrip(trip.id, 'arrived'), t('Tak dapat kemas kini.', 'Couldn’t update.'))} className="rounded-xl bg-jade-500 py-2.5 text-sm font-bold text-ink-950">
                    {t('Saya sudah tiba', 'I have arrived')}
                  </button>
                </div>
              )}
              {trip.status === 'arrived' && (
                <div className="space-y-2">
                  {(() => {
                    if (arrivedAt.current?.id !== trip.id) arrivedAt.current = { id: trip.id, at: Date.now() };
                    const waited = Math.floor((Date.now() - arrivedAt.current.at) / 1000);
                    return (
                      <p className="text-xs text-ink-500">
                        {t(`Menunggu di titik ambil: ${Math.floor(waited / 60)} min ${waited % 60} s`, `Waiting at the pickup: ${Math.floor(waited / 60)} min ${waited % 60} s`)}
                      </p>
                    );
                  })()}
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <ShieldCheck className="size-4" /> {t('PIN penumpang', 'Passenger PIN')}
                    <input
                      inputMode="numeric"
                      maxLength={4}
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      aria-label={t('PIN 4 digit daripada penumpang', '4-digit PIN from the passenger')}
                      className="ml-auto w-24 rounded-xl bg-ink-50 px-3 py-2 text-center font-mono text-lg tracking-[0.3em] ring-1 ring-ink-900/10 dark:bg-ink-800 dark:ring-white/10"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy || pin.length !== 4}
                    onClick={() => void act(() => startWithPin(trip.id, pin), t('PIN salah. Minta penumpang semak semula.', 'Wrong PIN. Ask the passenger to check.'), () => setPin(''))}
                    className="w-full rounded-xl bg-jade-500 py-2.5 text-sm font-bold text-ink-950 disabled:opacity-40"
                  >
                    {trip.service_type === 'hourly' ? t('Sahkan PIN · Mula lawatan', 'Confirm PIN · Start tour') : t('Sahkan PIN · Mula perjalanan', 'Confirm PIN · Start trip')}
                  </button>
                </div>
              )}
              <TripChat tripId={trip.id} role="driver" />
              <SafetyButton trip={{ id: trip.id, role: 'driver', vehicle: profile.vehicle, plate: profile.plate, pickupName: trip.pickup_name, destName: trip.dest_name }} here={fix?.coordinates ?? null} />
              {trip.status === 'arrived' &&
                (cancelAsk ? (
                  <CancelReasons<DriverCancelReason>
                    title={t('Tamatkan tempahan ini?', 'End this booking?')}
                    reasons={[
                      {
                        id: 'no_show',
                        label: { ms: 'Penumpang tidak muncul', en: 'Passenger didn’t show up' },
                        disabled: !arrivedAt.current || Date.now() - arrivedAt.current.at < 5 * 60_000,
                        hint: t('Selepas menunggu 5 minit di titik ambil.', 'After waiting 5 minutes at the pickup.'),
                      },
                      { id: 'passenger_asked', label: { ms: 'Penumpang minta batal', en: 'The passenger asked to cancel' } },
                      { id: 'vehicle_problem', label: { ms: 'Masalah kenderaan', en: 'Vehicle problem' } },
                      { id: 'safety', label: { ms: 'Rasa tidak selamat', en: 'I don’t feel safe' } },
                      { id: 'other', label: { ms: 'Lain-lain', en: 'Other' } },
                    ]}
                    onPick={async (r) => {
                      await act(() => driverCancel(trip.id, r), t('Tak dapat batal.', 'Couldn’t cancel.'), () => setCancelAsk(false));
                    }}
                    onBack={() => setCancelAsk(false)}
                  />
                ) : (
                  <button type="button" onClick={() => setCancelAsk(true)} className="w-full text-sm font-semibold text-red-600">
                    {t('Tamatkan tempahan', 'End booking')}
                  </button>
                ))}
              {trip.status === 'in_trip' && (
                <button type="button" disabled={busy} onClick={() => void act(() => advanceTrip(trip.id, 'completed'), t('Tak dapat kemas kini.', 'Couldn’t update.'), () => {
                      setDone(true);
                      setPaidTrip(trip.id);
                    })} className="w-full rounded-xl bg-jade-500 py-2.5 text-sm font-bold text-ink-950">
                  {trip.service_type === 'hourly' ? t('Tamat lawatan', 'End tour') : t('Selesai', 'Finish')}
                </button>
              )}
            </>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <p className="text-[11px] text-ink-500">{t('Semasa online, kedudukan telefon ini dihantar setiap 5 saat; hanya penumpang tempahan anda nampak. Bunyi tawaran hanya bila skrin ini dibuka.', 'While online, this phone’s position is sent every 5 s; only your booking’s passenger sees it. Offer sounds only play while this screen is open.')}</p>
        </div>
      </section>

      {history && (
        <div className="absolute inset-0 z-20 flex items-end bg-ink-950/40 p-3" onClick={() => setHistory(null)}>
          <div className="glass mx-auto max-h-[70dvh] w-full max-w-md overflow-y-auto rounded-3xl p-4 shadow-float" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center">
              <p className="flex-1 font-black">{t('Sejarah & pendapatan (demo)', 'History & earnings (demo)')}</p>
              <button type="button" onClick={() => setHistory(null)} aria-label={t('Tutup', 'Close')} className="grid size-8 place-items-center rounded-full hover:bg-ink-500/10">
                <X className="size-4" />
              </button>
            </div>
            <p className="mb-2 flex items-center gap-3 text-sm">
              <span>
                {t('Selesai', 'Completed')}: <b>{history.filter((h) => h.status === 'completed').length}</b>
              </span>
              <span>
                {t('Pendapatan demo', 'Demo earnings')}: <b>{rm(history.filter((h) => h.status === 'completed').reduce((s, h) => s + mid(h.fare_min, h.fare_max), 0))}</b>
              </span>
              {profile.rating ? (
                <span className="flex items-center gap-0.5">
                  <Star className="size-3 text-amber-400" fill="currentColor" /> {Number(profile.rating).toFixed(1)}
                </span>
              ) : null}
            </p>
            {earnings && earnings.paid_trips > 0 && (
              <div className="mb-3 space-y-2 rounded-2xl bg-white p-3 text-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
                <p>
                  {t('Tambang diterima', 'Fares received')}: <b>{rmx(earnings.gross)}</b> · {t(`${earnings.paid_trips} perjalanan`, `${earnings.paid_trips} trips`)}
                </p>
                <p>
                  {t('Komisen JalanGo belum dijelaskan', 'JalanGo commission not yet settled')}: <b>{rmx(earnings.commission_owed)}</b> ({t(`${earnings.owed_trips} perjalanan`, `${earnings.owed_trips} trips`)})
                </p>
                {earnings.commission_owed > 0 && <CommissionPayCard owed={earnings.commission_owed} trips={earnings.owed_trips} plate={profile.plate} />}
                {earnings.last_settled_at && <p className="text-[11px] text-ink-500">{t('Penjelasan terakhir', 'Last settled')}: {new Date(earnings.last_settled_at).toLocaleDateString(lang === 'en' ? 'en-MY' : 'ms-MY')}</p>}
              </div>
            )}
            <HistoryList rows={history} categories={categories} />
          </div>
        </div>
      )}
    </div>
  );
}

/** R5: the driver rates the passenger (two-way rating). */
function RatePassenger({ tripId }: { tripId: string }) {
  const [t] = useT();
  const [stars, setStars] = useState(0);
  const [saved, setSaved] = useState(false);
  const rate = (n: number) => {
    setStars(n);
    void ratePassenger(tripId, n)
      .then((ok) => setSaved(ok))
      .catch(() => setSaved(false));
  };
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-ink-500">{t('Nilai penumpang', 'Rate the passenger')}</span>
      <span className="flex gap-0.5" role="radiogroup" aria-label={t('Nilai penumpang', 'Rate the passenger')}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={t(`${n} bintang`, `${n} stars`)} onClick={() => rate(n)}>
            <Star className={cn('size-5', n <= stars ? 'text-amber-400' : 'text-ink-300')} fill={n <= stars ? 'currentColor' : 'none'} />
          </button>
        ))}
      </span>
      {saved && <CheckCircle2 className="size-4 text-jade-500" aria-label={t('Disimpan', 'Saved')} />}
    </div>
  );
}

const rmx = (n: number) => `RM${Number(n).toFixed(2)}`;

function VehicleForm({ profile, setProfile, categories }: { profile: DriverProfileV2; setProfile: (p: DriverProfileV2) => void; categories: VehicleCategory[] }) {
  const [t, lang] = useT();
  const input = 'w-full rounded-xl bg-ink-50 px-3 py-2 text-sm ring-1 ring-ink-900/10 dark:bg-ink-800 dark:ring-white/10';
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="col-span-2 text-xs">
        {t('Kategori kenderaan', 'Vehicle category')}
        <select className={input} value={profile.category_code ?? ''} onChange={(e) => setProfile({ ...profile, category_code: e.target.value })}>
          {categories.map((c) => (
            <option key={c.code} value={c.code}>
              {lang === 'en' ? c.name_en : c.name_ms} ({c.seats})
            </option>
          ))}
        </select>
      </label>
      <label className="col-span-2 text-xs">
        {t('Kenderaan', 'Vehicle')}
        <input className={input} value={profile.vehicle} maxLength={60} onChange={(e) => setProfile({ ...profile, vehicle: e.target.value })} />
      </label>
      <label className="text-xs">
        {t('Plat (demo)', 'Plate (demo)')}
        <input className={input} value={profile.plate} maxLength={16} onChange={(e) => setProfile({ ...profile, plate: e.target.value.toUpperCase() })} />
      </label>
      <label className="text-xs">
        {t('Operator (pilihan)', 'Operator (optional)')}
        <input className={input} value={profile.operator_name ?? ''} maxLength={80} placeholder={t('cth. Syarikat Demo', 'e.g. Demo Co.')} onChange={(e) => setProfile({ ...profile, operator_name: e.target.value || null })} />
      </label>
      <p className="col-span-2 text-[11px] text-ink-500">{t('Untuk demo, gunakan plat dan nama contoh; jangan masukkan maklumat peribadi.', 'For the demo, use a sample plate and names; don’t enter personal details.')}</p>
    </div>
  );
}
