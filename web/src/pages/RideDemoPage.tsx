import 'mapbox-gl/dist/mapbox-gl.css';
import { Accessibility, ArrowLeft, LocateFixed, MapPin, Zap, CalendarClock, CarFront, CheckCircle2, ChevronDown, Clock, History, Loader2, Luggage, Minus, Navigation, Plane, Plus, Route as RouteIcon, ShieldCheck, Star, Trash2, Users, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { FareBreakdown, NegotiationBox, OfferStepper } from '@/components/rideDemo/Negotiation';
import { DemoHeader, DriverCard, PlaceSearchBox } from '@/components/rideDemo/RideDemoParts';
import { RideSearchScreen } from '@/components/rideDemo/RideSearchScreen';
import { PilotPickupNotice } from '@/components/rideDemo/PilotPickupNotice';
import { TripChat } from '@/components/rideDemo/TripChat';
import { SafetyButton } from '@/components/rideDemo/SafetySheet';
import { CancelReasons } from '@/components/rideDemo/CancelReasons';
import { TripPaymentPanel } from '@/components/payments/TripPaymentPanel';
import { fetchPilotInfo } from '@/services/ridePilotService';
import { ApiError } from '@/services/apiClient';
import { pickupAllowed, type PilotInfo } from '@/utils/pilotZones';
import { reverseGeocode, searchNearbyCategory } from '@/services/geocodingService';
import { AT_PLACE_M, landmarkCandidates, landmarkDistance, streetLabel, type Landmark } from '@/utils/pickupLandmark';
import { useRideMap } from '@/components/rideDemo/useRideMap';
import { useAuth } from '@/contexts/AuthContext';
import { useLocation } from '@/contexts/LocationContext';
import { usePageMeta } from '@/hooks/usePageMeta';
import { DEFAULT_CENTER } from '@/lib/config';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import {
  cancelTrip,
  fareAccept,
  fareCounter,
  fareReject,
  fetchCategories,
  myHistory,
  myTripV2,
  negotiation,
  rateTrip,
  RideDemoError,
  cancelTripV2,
  tripOutcome,
  type PassengerCancelReason,
  type TripOutcome,
  requestQuote,
  requestTripV3,
  type HistoryRow,
  type Negotiation,
  type RideQuote,
  type TourStop,
  type TripV2,
} from '@/services/rideDemoService';
import { fetchRoutes } from '@/services/routingService';
import type { Coordinates, Route } from '@/types';
import { formatDuration } from '@/utils/format';
import { formatDistance, haversineMeters } from '@/utils/geo';
import { clampOffer, hintMessage } from '@/utils/negotiation';
import { airportAt, fitsParty, groupCategories, recentDestinations, recommendCategory } from '@/utils/ridePlanner';
import { AIRPORTS, buildTrack, categoryQuote, cleanFlightNo, nearbyStart, playbackMs, pointAt, type ServiceType, type Track, type VehicleCategory } from '@/utils/rideDemo';

type Phase = 'plan' | 'quote' | 'waiting' | 'approach' | 'arrived' | 'trip' | 'done' | 'cancelled';
type Mode = 'real' | 'sim';

const POLL_MS = 3000;
const OFFER_SIM_AFTER_S = 45;
const MAX_STOPS = 8;
const rm = (n: number) => `RM ${n.toFixed(2)}`;

/** Used only by the simulation when the database can't be reached (same as the seeded demo rates). */
const FALLBACK_CATEGORIES: VehicleCategory[] = [
  { code: 'sedan', name_ms: 'Sedan', name_en: 'Sedan', seats: 4, luggage: 2, features: [], base: 3, per_km: 0.8, per_min: 0.2, per_hour: 40, min_fare: 6, sort: 10 },
  { code: 'mpv', name_ms: 'MPV', name_en: 'MPV', seats: 6, luggage: 4, features: [], base: 4, per_km: 1.1, per_min: 0.25, per_hour: 55, min_fare: 9, sort: 20 },
  { code: 'van10', name_ms: 'Van 10 orang', name_en: 'Van (10 seats)', seats: 10, luggage: 8, features: [], base: 8, per_km: 1.6, per_min: 0.3, per_hour: 85, min_fare: 18, sort: 30 },
];

const SERVICES: { id: ServiceType; ms: string; en: string; Icon: typeof Plane }[] = [
  { id: 'airport', ms: 'Airport', en: 'Airport', Icon: Plane },
  { id: 'p2p', ms: 'Terus', en: 'Point-to-point', Icon: Navigation },
  { id: 'hourly', ms: 'Sewa ikut jam', en: 'Hourly hire', Icon: Clock },
  { id: 'multi', ms: 'Banyak hentian', en: 'Multi-stop', Icon: RouteIcon },
];

/** Overrides for building a leg before React state has caught up (e.g. "Ke mana?" picks). */
interface Plan {
  service?: ServiceType;
  place?: TourStop | null;
  airport?: string;
  toAirport?: boolean;
}

interface Leg {
  pickup: Coordinates;
  pickupName: string;
  dest: Coordinates | null;
  destName: string | null;
  stops: TourStop[];
}

/**
 * JalanGo Tourist Mobility, passenger side (Investor Demo 2.0): airport
 * transfer, point-to-point, hourly and multi-stop, in any vehicle category.
 * Signed in: a real booking dispatched to demo drivers (/demo/driver) with a
 * PIN to start; otherwise, or with no driver, a simulated driver. DEMO only.
 */
export function RideDemoPage() {
  const [t, lang] = useT();
  usePageMeta({ title: t('JalanGo Tourist Mobility (demo)', 'JalanGo Tourist Mobility (demo)'), noindex: true });
  const { user } = useAuth();
  const { fix, request } = useLocation();
  const containerRef = useRef<HTMLDivElement>(null);
  const here: Coordinates = fix?.coordinates ?? DEFAULT_CENTER;
  const map = useRideMap(containerRef, here);
  const frame = useRef<number | null>(null);

  const [categories, setCategories] = useState<VehicleCategory[]>([]);
  const [service, setService] = useState<ServiceType>('p2p');
  const [category, setCategory] = useState('sedan');
  const [phase, setPhase] = useState<Phase>('plan');
  const [mode, setMode] = useState<Mode>('real');
  // inputs
  const [airport, setAirport] = useState(AIRPORTS[0].code);
  const [toAirport, setToAirport] = useState(false);
  const [place, setPlace] = useState<TourStop | null>(null);
  const [stops, setStops] = useState<TourStop[]>([]);
  const [hours, setHours] = useState(6);
  const [flight, setFlight] = useState('');
  const [luggage, setLuggage] = useState(2);
  const [when, setWhen] = useState(''); // '' = now; else datetime-local value
  // trip
  const [leg, setLeg] = useState<Leg | null>(null);
  const [route, setRoute] = useState<Route | null>(null);
  const [tripId, setTripId] = useState<string | null>(null);
  const [trip, setTrip] = useState<TripV2 | null>(null);
  const [simPin, setSimPin] = useState('0000');
  const [waitedS, setWaitedS] = useState(0);
  const [remainingS, setRemainingS] = useState(0);
  const [stars, setStars] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // JalanGo Ride pilot (R1): where pickups are allowed
  const [pilot, setPilot] = useState<PilotInfo | null>(null);
  // R3: live pilot (no demo labels, no simulated driver), cancel reasons, who cancelled
  const live = pilot?.live === true;
  const [cancelAsk, setCancelAsk] = useState(false);
  const [outcome, setOutcome] = useState<TripOutcome | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  // Smart Negotiation: the server's quote, the passenger's opening offer, the live negotiation
  const [quote, setQuote] = useState<RideQuote | null>(null);
  const [ownOffer, setOwnOffer] = useState(false);
  const [offerAmt, setOfferAmt] = useState(0);
  const [neg, setNeg] = useState<Negotiation | null>(null);
  const [busy, setBusy] = useState(false);
  // "Ke mana?": editable pickup, recent places, party size, vehicle choice, time
  const [pickupPlace, setPickupPlace] = useState<TourStop | null>(null);
  const [editPickup, setEditPickup] = useState(false);
  const [recents, setRecents] = useState<string[]>([]);
  const [searchOpen, setSearchOpen] = useState<false | 'dest' | 'pickup'>(false);
  // the street address of "my location", for the pickup field
  const [hereName, setHereName] = useState<string | null>(null);
  // the nearest well-known premises (7-Eleven, KK Mart, petrol station…), so the driver can find the passenger
  const [landmark, setLandmark] = useState<Landmark | null>(null);
  // other premises nearby the passenger can pick instead ("not here? choose")
  const [landmarks, setLandmarks] = useState<Landmark[]>([]);
  const [findingLandmark, setFindingLandmark] = useState(false);
  const [landmarkRun, setLandmarkRun] = useState(0);
  const [quick, setQuick] = useState(false);
  const [pax, setPax] = useState(1);
  const [userPickedCat, setUserPickedCat] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [showOku, setShowOku] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);

  const svcState = service;
  const placeState = place;
  const toAirportState = toAirport;
  const canBookReal = Boolean(user && supabase);
  const cats = categories.length ? categories : FALLBACK_CATEGORIES;
  const cat = cats.find((c) => c.code === category) ?? cats[0];
  const catName = (c: Pick<VehicleCategory, 'name_ms' | 'name_en'> | null | undefined) => (c ? (lang === 'en' ? c.name_en : c.name_ms) : '');
  const errText = (e: unknown) => {
    const m = hintMessage(e instanceof RideDemoError ? e.hint : null);
    return m ? t(m) : (e as Error).message;
  };

  useEffect(() => request(), [request]);
  useEffect(() => {
    if (!supabase) return;
    void fetchPilotInfo()
      .then(setPilot)
      .catch(() => setPilot(null));
  }, []);
  useEffect(() => {
    if (!supabase) return;
    void fetchCategories()
      .then((c) => c.length && setCategories(c))
      .catch(() => undefined);
  }, []);
  useEffect(() => () => void (frame.current && cancelAnimationFrame(frame.current)), []);
  // recent destinations: the passenger's own booking history (names only)
  useEffect(() => {
    if (!canBookReal || phase !== 'plan') return;
    void myHistory()
      .then((rows) => setRecents(recentDestinations(rows)))
      .catch(() => undefined);
  }, [canBookReal, phase]);

  const hereKey = fix ? `${fix.coordinates.lat.toFixed(3)},${fix.coordinates.lng.toFixed(3)}` : '';
  const fixRef = useRef(fix);
  fixRef.current = fix;
  useEffect(() => {
    const at = fixRef.current?.coordinates;
    if (!hereKey || !at) return;
    const ctl = new AbortController();
    setFindingLandmark(true);
    void (async () => {
      // the restaurant / shop the passenger is in, else the nearest premises a driver can spot
      const near = (c: 'convenience' | 'petrol' | 'food') => searchNearbyCategory(c, at, ctl.signal).catch(() => []);
      const [rev, shops, petrol, food] = await Promise.all([reverseGeocode(at, ctl.signal).catch(() => null), near('convenience'), near('petrol'), near('food')]);
      if (ctl.signal.aborted) return;
      const list = landmarkCandidates(
        [
          { kind: 'shop', places: shops },
          { kind: 'petrol', places: petrol },
          { kind: 'food', places: food },
        ],
        at,
      );
      setHereName(streetLabel(rev));
      setLandmarks(list);
      setLandmark(list[0] ?? null);
      setFindingLandmark(false);
    })();
    return () => {
      ctl.abort();
      setFindingLandmark(false);
    };
  }, [hereKey, landmarkRun]);
  /** "my location" for the driver: nearest premises + street, never a bare postcode */
  const myTitle = landmark
    ? landmark.meters <= AT_PLACE_M
      ? t(`Di ${landmark.name}`, `At ${landmark.name}`)
      : t(`Dekat ${landmark.name}`, `Near ${landmark.name}`)
    : (hereName ?? t('Lokasi anda', 'Your location'));
  const mySubtitle = landmark ? [landmarkDistance(landmark.meters), hereName].filter(Boolean).join(' · ') : null;
  const myLocationName = landmark && hereName ? `${myTitle}, ${hereName}` : myTitle;
  const useCurrentLocation = () => {
    setPickupPlace(null);
    setEditPickup(false);
    request();
    setLandmarkRun((n) => n + 1);
    map.centerOn(here);
  };

  // a suggestion that follows the party size, until the passenger picks a vehicle themselves
  useEffect(() => {
    if (phase !== 'quote' || userPickedCat) return;
    const r = recommendCategory(groupCategories(categories.length ? categories : FALLBACK_CATEGORIES).primary, pax, service === 'airport' ? luggage : 0);
    if (r) setCategory(r.code);
  }, [phase, pax, luggage, service, categories, userPickedCat]);

  // While planning: show where we are and the chosen places
  useEffect(() => {
    if (phase !== 'plan') return;
    const from = pickupPlace ?? here;
    map.setPickup(from);
    const pts = service === 'hourly' || service === 'multi' ? stops : place ? [place] : [];
    map.setPins(
      pts.map((s) => ({ lat: s.lat, lng: s.lng })),
      service === 'hourly' || service === 'multi',
    );
    if (pts.length) map.fit([[from.lng, from.lat], ...pts.map((s) => [s.lng, s.lat] as [number, number])]);
    else map.centerOn(from);
  }, [phase, service, place, stops, here.lat, here.lng, pickupPlace, map]);

  /** Turn the inputs into pickup / destination / stops for the chosen service. */
  const buildLeg = (o: Plan = {}): Leg | null => {
    const service = o.service ?? svcState;
    const place = o.place !== undefined ? o.place : placeState;
    const me = pickupPlace ? { pickup: { lat: pickupPlace.lat, lng: pickupPlace.lng }, pickupName: pickupPlace.name } : { pickup: here, pickupName: myLocationName };
    if (service === 'airport') {
      const a = AIRPORTS.find((x) => x.code === (o.airport ?? airport))!;
      const toAirport = o.toAirport ?? toAirportState;
      if (!place) return null;
      return toAirport
        ? { pickup: { lat: place.lat, lng: place.lng }, pickupName: place.name, dest: { lat: a.lat, lng: a.lng }, destName: a.name, stops: [] }
        : { pickup: { lat: a.lat, lng: a.lng }, pickupName: a.name, dest: { lat: place.lat, lng: place.lng }, destName: place.name, stops: [] };
    }
    if (service === 'p2p') return place ? { ...me, dest: { lat: place.lat, lng: place.lng }, destName: place.name, stops: [] } : null;
    if (service === 'multi') {
      if (stops.length < 2) return null;
      const last = stops[stops.length - 1];
      return { ...me, dest: { lat: last.lat, lng: last.lng }, destName: last.name, stops };
    }
    return { ...me, dest: null, destName: null, stops };
  };

  const getQuote = async (o: Plan = {}) => {
    const service = o.service ?? svcState;
    const l = buildLeg(o);
    if (!l) return;
    // pilot: pickups only inside the zones (the server checks this too)
    if (!pickupAllowed(pilot, l.pickup)) {
      setError(t(hintMessage('outside_zone')!));
      return;
    }
    setUserPickedCat(false);
    setShowMore(false);
    setShowOku(false);
    setError(null);
    setLeg(l);
    setRoute(null);
    setQuote(null);
    setOwnOffer(false);
    setPhase('quote');
    map.setPickup(l.pickup);
    map.setPins(l.stops.length ? l.stops.map((s) => ({ lat: s.lat, lng: s.lng })) : l.dest ? [l.dest] : [], l.stops.length > 0);
    if (canBookReal) {
      // signed in: the JalanGo server routes the trip and prices it (the phone's distance is never used)
      try {
        const res = await requestQuote({ service_type: service, pickup: l.pickup, dest: l.dest, stops: l.stops, hours: service === 'hourly' ? hours : null });
        setQuote(res.quote);
        if (res.route) {
          const coords = res.route.geometry.coordinates;
          setRoute({ id: 'quote', geometry: res.route.geometry, distanceMeters: res.route.distanceMeters, durationSeconds: res.route.durationSeconds, summary: res.route.summary, steps: [], hasTolls: res.route.hasTolls, hasMotorway: false, source: 'mapbox' });
          map.drawLine(coords, 'trip');
          map.fit(coords);
        } else {
          map.drawLine([], 'trip');
          map.fit([[l.pickup.lng, l.pickup.lat], ...l.stops.map((s) => [s.lng, s.lat] as [number, number])]);
        }
        return;
      } catch (e) {
        if (e instanceof ApiError && e.code === 'outside_zone') {
          setPhase('plan');
          setError(t(hintMessage('outside_zone')!));
          return;
        }
        setError(t('Tak dapat dapatkan harga daripada pelayan. Anda masih boleh cuba dengan pemandu simulasi.', 'Couldn’t get a price from the server. You can still try with a simulated driver.'));
      }
    }
    if (!l.dest) {
      map.drawLine([], 'trip');
      map.fit([[l.pickup.lng, l.pickup.lat], ...l.stops.map((s) => [s.lng, s.lat] as [number, number])]);
      return;
    }
    try {
      const via = service === 'multi' ? l.stops.slice(0, -1).map((s) => ({ lat: s.lat, lng: s.lng })) : undefined;
      const res = await fetchRoutes(l.pickup, l.dest, { live: true, avoidTolls: false, destinationName: l.destName ?? '', via });
      const best = [...res.routes].sort((a, b) => a.durationSeconds - b.durationSeconds)[0];
      setRoute(best);
      const coords = best.geometry.coordinates as [number, number][];
      map.drawLine(coords, 'trip');
      map.fit(coords);
    } catch {
      setError(t('Tak dapat kira laluan. Cuba tempat lain.', 'Couldn’t calculate a route. Try another place.'));
    }
  };

  const quoteFor = (c: VehicleCategory) => categoryQuote(c, service, { distanceMeters: route?.distanceMeters, durationSeconds: route?.durationSeconds, hours });
  // vehicle choices: everyday first, Premium under "more", wheelchair-friendly behind the accessibility option
  const groups = groupCategories(cats);
  const bags = service === 'airport' ? luggage : 0;
  const recommended = recommendCategory(groups.primary, pax, bags);
  const shownCats = [...groups.primary, ...(showMore ? groups.more : []), ...(showOku ? groups.accessible : [])];
  /** the server's recommended fare and bounds for a category, when there is a quote */
  const priceFor = (code: string) => quote?.prices.find((p) => p.code === code) ?? null;
  const chosenPrice = priceFor(category);
  const offerBounds = chosenPrice && quote ? { floor: Number(chosenPrice.floor), ceiling: Number(chosenPrice.ceiling), roundTo: Number(quote.rules.round_to) } : null;
  const scheduledIso = when ? new Date(when).toISOString() : null;

  // ─── Simulation ──────────────────────────────────────────────────────────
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
    if (!leg) return;
    if (tripId) void cancelTrip(tripId).catch(() => undefined);
    setTripId(null);
    setTrip(null);
    setMode('sim');
    setSimPin(String(Math.floor(1000 + Math.random() * 9000)));
    setPhase('waiting');
    const start = nearbyStart(leg.pickup);
    let approach: Route | null = null;
    try {
      const res = await fetchRoutes(start, leg.pickup, { live: true, avoidTolls: false, destinationName: 'pickup' });
      approach = [...res.routes].sort((a, b) => a.durationSeconds - b.durationSeconds)[0];
    } catch {
      approach = null;
    }
    await new Promise((r) => setTimeout(r, 2000));
    const coords = (approach?.geometry.coordinates as [number, number][] | undefined) ?? [
      [start.lng, start.lat],
      [leg.pickup.lng, leg.pickup.lat],
    ];
    map.drawLine(coords, 'approach');
    map.fit(coords);
    setPhase('approach');
    play(buildTrack(coords), approach?.durationSeconds ?? 300, () => setPhase('arrived'));
  };

  const startSimTrip = () => {
    if (!route) return setPhase('trip');
    const coords = route.geometry.coordinates as [number, number][];
    map.drawLine(coords, 'trip');
    map.fit(coords);
    setPhase('trip');
    play(buildTrack(coords), route.durationSeconds, () => setPhase('done'));
  };

  // ─── Real booking ────────────────────────────────────────────────────────
  const book = async () => {
    if (!leg) return;
    if (!canBookReal || !categories.length || !quote) return void runSimulation();
    setError(null);
    try {
      const id = await requestTripV3({
        quote_id: quote.quote_id,
        category,
        pickup_name: leg.pickupName,
        dest_name: leg.destName,
        stop_names: leg.stops.map((s) => s.name),
        scheduled_at: scheduledIso,
        flight_no: service === 'airport' ? cleanFlightNo(flight) : null,
        luggage: service === 'airport' ? luggage : null,
        offer: ownOffer && offerBounds ? clampOffer(offerAmt, offerBounds) : null,
      });
      setMode('real');
      setTripId(id);
      setWaitedS(0);
      setPhase('waiting');
    } catch (e) {
      setError(errText(e));
      // a used or expired quote: get a fresh price
      if (e instanceof RideDemoError && (e.hint === 'quote_used' || e.hint === 'quote_expired' || e.hint === 'quote_missing')) void getQuote();
    }
  };

  useEffect(() => {
    if (mode !== 'real' || !tripId) return;
    let alive = true;
    const load = async () => {
      const [tr, n] = await Promise.all([myTripV2(tripId).catch(() => null), negotiation(tripId).catch(() => null)]);
      if (!alive || !tr) return;
      setTrip(tr);
      setNeg(n);
      const driverAt = tr.driver_lat !== null && tr.driver_lng !== null ? { lat: tr.driver_lat, lng: tr.driver_lng } : null;
      if (driverAt) map.showCar(driverAt, tr.driver_heading ?? 0);
      const target = tr.status === 'in_trip' && tr.dest_lat !== null && tr.dest_lng !== null ? { lat: tr.dest_lat, lng: tr.dest_lng } : { lat: tr.pickup_lat, lng: tr.pickup_lng };
      if (driverAt) setRemainingS(Math.round(haversineMeters(driverAt, target) / (25_000 / 3600)));
      if (tr.rating) setStars(tr.rating);
      setPhase(
        tr.status === 'accepted' ? 'approach' : tr.status === 'arrived' ? 'arrived' : tr.status === 'in_trip' ? 'trip' : tr.status === 'completed' ? 'done' : tr.status === 'cancelled' || tr.expired ? 'cancelled' : 'waiting',
      );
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

  /** Accept / counter / reject in the negotiation, then refresh it. */
  const negAct = async (fn: () => Promise<unknown>) => {
    if (!tripId) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
      setNeg(await negotiation(tripId).catch(() => null));
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const rate = (n: number) => {
    setStars(n);
    if (mode === 'real' && tripId) void rateTrip(tripId, n).catch(() => undefined);
  };

  /** "Ke mana?": one destination; airports are spotted and switch to an airport transfer. */
  const quickPick = (dest: TourStop) => {
    const origin = pickupPlace ?? { name: myLocationName, lat: here.lat, lng: here.lng };
    setSearchOpen(false);
    const toAir = airportAt(dest);
    const fromAir = toAir ? null : airportAt(origin);
    setQuick(true);
    if (toAir || fromAir) {
      // the terminal's own (routable) point is used, not the search result's
      const o: Plan = { service: 'airport', airport: (toAir ?? fromAir)!.code, toAirport: Boolean(toAir), place: toAir ? origin : dest };
      setService('airport');
      setAirport(o.airport!);
      setToAirport(o.toAirport!);
      setPlace(o.place!);
      void getQuote(o);
    } else {
      setService('p2p');
      setPlace(dest);
      void getQuote({ service: 'p2p', place: dest });
    }
  };

  useEffect(() => {
    if (phase !== 'cancelled' || mode !== 'real' || !tripId) return;
    void tripOutcome(tripId)
      .then(setOutcome)
      .catch(() => setOutcome(null));
  }, [phase, mode, tripId]);

  const cancelWithReason = async (reason: PassengerCancelReason) => {
    if (tripId) await cancelTripV2(tripId, reason).catch(() => undefined);
    setTripId(null);
    reset(true);
  };
  const cancelReasons = (inTrip: boolean) => (
    <CancelReasons<PassengerCancelReason>
      title={t('Kenapa batal?', 'Why cancel?')}
      reasons={[
        { id: 'changed_mind', label: { ms: 'Tukar fikiran', en: 'Changed my mind' } },
        ...(inTrip ? [{ id: 'driver_late' as const, label: { ms: 'Pemandu terlalu lambat', en: 'The driver is too late' } }] : []),
        { id: 'wrong_pickup', label: { ms: 'Titik ambil salah', en: 'Wrong pickup point' } },
        { id: 'found_other', label: { ms: 'Dapat kenderaan lain', en: 'Found another ride' } },
        { id: 'other', label: { ms: 'Lain-lain', en: 'Other' } },
      ]}
      onPick={cancelWithReason}
      onBack={() => setCancelAsk(false)}
    />
  );

  const reset = (fresh = false) => {
    if (frame.current) cancelAnimationFrame(frame.current);
    if (mode === 'real' && tripId && ['waiting', 'approach', 'arrived'].includes(phase)) void cancelTrip(tripId).catch(() => undefined);
    map.showCar(null);
    map.drawLine([], 'trip');
    setLeg(null);
    setRoute(null);
    setTripId(null);
    setTrip(null);
    setQuote(null);
    setNeg(null);
    setOwnOffer(false);
    setStars(0);
    setError(null);
    setCancelAsk(false);
    setOutcome(null);
    setMode('real');
    setPhase('plan');
    if (fresh || quick) {
      setService('p2p');
      setPlace(null);
      setStops([]);
      setWhen('');
      setShowSchedule(false);
      setPax(1);
      setQuick(false);
    }
  };

  const pickService = (s: ServiceType) => {
    setQuick(false);
    setService(s);
    setPlace(null);
    setStops([]);
    setError(null);
  };

  const ready = service === 'p2p' ? Boolean(place) : service === 'airport' ? Boolean(place) : service === 'multi' ? stops.length >= 2 : stops.length >= 1;
  const mins = Math.max(1, Math.round(remainingS / 60));
  const pin = mode === 'sim' ? simPin : trip?.pin ?? '';
  const shownCat = mode === 'real' && trip ? { name_ms: trip.category_name_ms ?? '', name_en: trip.category_name_en ?? '' } : cat;
  const fare = mode === 'real' && neg?.agreed_fare != null ? Number(neg.agreed_fare) : mode === 'real' && trip?.fare_min != null && trip.fare_max != null ? (Number(trip.fare_min) + Number(trip.fare_max)) / 2 : cat ? (quoteFor(cat).min + quoteFor(cat).max) / 2 : 0;
  const driverInfo =
    mode === 'sim'
      ? { vehicle: `${catName(cat)} · ${t('Putih', 'White')}`, plate: 'DEMO 1234', operator: t('Operator Demo Sdn Bhd', 'Demo Operator Sdn Bhd'), rating: 4.9, trips: 128 }
      : { vehicle: trip?.driver_vehicle ?? '', plate: trip?.driver_plate ?? '', operator: trip?.driver_operator ?? null, rating: trip?.driver_rating ?? null, trips: trip?.driver_trips ?? 0 };

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-ink-100 dark:bg-ink-950">
      <div className="absolute inset-0">
        <div ref={containerRef} className="h-full w-full" />
      </div>
      <DemoHeader
        live={live}
        title={t('JalanGo Tourist Mobility', 'JalanGo Tourist Mobility')}
        right={
          <>
            {canBookReal && (
              <button type="button" onClick={() => setShowHistory(true)} aria-label={t('Sejarah perjalanan', 'Trip history')} className="grid size-7 place-items-center rounded-full bg-ink-500/10">
                <History className="size-4" />
              </button>
            )}
            <Link to="/demo/driver" className="rounded-full bg-ink-500/10 px-2 py-0.5 text-[11px] font-semibold">
              {t('Pemandu', 'Driver')}
            </Link>
          </>
        }
      />

      <section className="absolute inset-x-0 bottom-0 z-10 p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <div className="glass mx-auto max-h-[64dvh] max-w-md space-y-3 overflow-y-auto rounded-3xl p-4 shadow-float">
          {phase === 'plan' && (
            <>
              {service !== 'p2p' && (
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => pickService('p2p')} aria-label={t('Kembali ke Ke mana?', 'Back to Where to?')} className="grid size-8 place-items-center rounded-full hover:bg-ink-500/10">
                    <ArrowLeft className="size-4" />
                  </button>
                  <p className="font-black">{t(SERVICES.find((x) => x.id === service)!.ms, SERVICES.find((x) => x.id === service)!.en)}</p>
                </div>
              )}
              {service !== 'airport' && (
                <div className="rounded-2xl bg-ink-500/5 px-3 py-2 text-sm ring-1 ring-ink-900/5 dark:ring-white/5">
                  {editPickup ? (
                    <div className="space-y-1.5">
                      <PlaceSearchBox
                        placeholder={t('Titik ambil', 'Pickup point')}
                        onPick={(p) => {
                          setPickupPlace({ name: p.name, lat: p.coordinates.lat, lng: p.coordinates.lng });
                          setEditPickup(false);
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setPickupPlace(null);
                          setEditPickup(false);
                        }}
                        className="text-xs font-semibold text-jade-700 dark:text-jade-300"
                      >
                        {t('Guna lokasi saya', 'Use my location')}
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="size-2.5 shrink-0 rounded-full bg-jade-500" />
                      <button type="button" onClick={() => (service === 'p2p' ? setSearchOpen('pickup') : setEditPickup(true))} aria-label={t('Tukar titik ambil', 'Change pickup point')} className="min-w-0 flex-1 text-left">
                        <span className="block text-[11px] text-ink-500">{t('Ambil di', 'Pick up at')}</span>
                        <span className="block truncate font-semibold">{pickupPlace?.name ?? myTitle}</span>
                        {!pickupPlace && (findingLandmark ? <span className="block truncate text-xs text-ink-500">{t('Mencari tempat terdekat…', 'Finding the nearest place…')}</span> : mySubtitle && <span className="block truncate text-xs text-ink-500">{mySubtitle}</span>)}
                      </button>
                      <button
                        type="button"
                        onClick={useCurrentLocation}
                        aria-label={t('Guna lokasi semasa', 'Use current location')}
                        aria-pressed={!pickupPlace}
                        className={cn('grid size-10 shrink-0 place-items-center rounded-full', pickupPlace ? 'bg-jade-500 text-ink-950' : 'bg-jade-500/15 text-jade-700 dark:text-jade-300')}
                      >
                        {findingLandmark && !pickupPlace ? <Loader2 className="size-5 animate-spin" /> : <LocateFixed className="size-5" />}
                      </button>
                    </div>
                  )}
                  {!pickupPlace && !editPickup && landmarks.length > 1 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label={t('Tempat berdekatan', 'Nearby places')}>
                      <span className="text-[11px] text-ink-500">{t('Bukan di sini? Pilih:', 'Not here? Choose:')}</span>
                      {landmarks
                        .filter((l) => l.name !== landmark?.name)
                        .map((l) => (
                          <button key={l.name} type="button" onClick={() => setLandmark(l)} className="max-w-[12rem] truncate rounded-full bg-ink-500/10 px-2.5 py-1 text-xs font-semibold">
                            {l.name} · {landmarkDistance(l.meters)}
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              )}
              {service !== 'airport' && (
                <PilotPickupNotice
                  pilot={pilot}
                  pickup={pickupPlace ? { lat: pickupPlace.lat, lng: pickupPlace.lng } : here}
                  onPick={(p) => {
                    setPickupPlace({ name: lang === 'en' ? p.name_en : p.name_ms, lat: p.lat, lng: p.lng });
                    setError(null);
                  }}
                />
              )}
              {!fix && !pickupPlace && <p className="text-[11px] text-amber-700 dark:text-amber-300">{t('Lokasi anda belum tersedia: titik contoh di Kuala Lumpur.', 'Your location isn’t available yet: sample point in Kuala Lumpur.')}</p>}

              {service === 'p2p' && (
                <>
                  <button type="button" onClick={() => setSearchOpen('dest')} className="flex w-full items-center gap-3 rounded-2xl bg-ink-50 px-4 py-3.5 text-left ring-1 ring-ink-900/10 dark:bg-ink-800/60 dark:ring-white/10">
                    <MapPin className="size-5 text-red-500" fill="currentColor" stroke="white" />
                    <span className="flex-1 text-base font-semibold text-ink-500">{t('Ke mana?', 'Where to?')}</span>
                    <span className="flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-jade-700 shadow-sm dark:bg-ink-700 dark:text-jade-300">
                      <Zap className="size-3" /> {when ? t('Nanti', 'Later') : t('Sekarang', 'Now')}
                    </span>
                  </button>
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold text-ink-500">{t('Servis lain', 'Other services')}</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {SERVICES.filter((x) => x.id !== 'p2p').map(({ id, ms, en, Icon }) => (
                        <button key={id} type="button" onClick={() => pickService(id)} className="flex flex-col items-center gap-1 rounded-xl bg-ink-500/10 px-1 py-2 text-[11px] font-semibold">
                          <Icon className="size-4" /> {t(ms, en)}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {service === 'airport' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-ink-100 p-1 text-xs font-semibold dark:bg-ink-900">
                    <button type="button" aria-pressed={!toAirport} onClick={() => setToAirport(false)} className={cn('rounded-lg py-1.5', !toAirport && 'bg-white dark:bg-ink-700')}>
                      {t('Dari airport', 'From the airport')}
                    </button>
                    <button type="button" aria-pressed={toAirport} onClick={() => setToAirport(true)} className={cn('rounded-lg py-1.5', toAirport && 'bg-white dark:bg-ink-700')}>
                      {t('Ke airport', 'To the airport')}
                    </button>
                  </div>
                  <select value={airport} onChange={(e) => setAirport(e.target.value)} aria-label={t('Lapangan terbang', 'Airport')} className="w-full rounded-xl bg-ink-50 px-3 py-2 text-base ring-1 ring-ink-900/10 dark:bg-ink-800 dark:ring-white/10">
                    {AIRPORTS.map((a) => (
                      <option key={a.code} value={a.code}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  {place ? (
                    <ChosenPlace label={toAirport ? t('Ambil di', 'Pick up at') : t('Hantar ke', 'Drop off at')} name={place.name} onClear={() => setPlace(null)} />
                  ) : (
                    <PlaceSearchBox placeholder={toAirport ? t('Hotel / tempat ambil', 'Hotel / pickup place') : t('Hotel / destinasi', 'Hotel / destination')} onPick={(p) => setPlace({ name: p.name, lat: p.coordinates.lat, lng: p.coordinates.lng })} />
                  )}
                </div>
              )}

              {(service === 'hourly' || service === 'multi') && (
                <div className="space-y-2">
                  <p className="text-xs text-ink-500">
                    {service === 'hourly'
                      ? t('Pemandu dan kenderaan untuk beberapa jam. Tambah tempat lawatan (sekurang-kurangnya satu).', 'A driver and vehicle for some hours. Add places to visit (at least one).')
                      : t('Beberapa hentian mengikut turutan; hentian terakhir ialah destinasi.', 'Several stops in order; the last stop is the destination.')}
                  </p>
                  {stops.length < MAX_STOPS && (
                    <PlaceSearchBox
                      placeholder={t('Tambah hentian', 'Add a stop')}
                      onPick={(p) => setStops(stops.some((s) => s.name === p.name) ? stops : [...stops, { name: p.name, lat: p.coordinates.lat, lng: p.coordinates.lng }])}
                    />
                  )}
                  <StopList stops={stops} onRemove={(i) => setStops(stops.filter((_, j) => j !== i))} />
                  {service === 'hourly' && (
                    <label className="flex items-center gap-2 text-sm font-semibold">
                      <Clock className="size-4" /> {t('Berapa jam?', 'How many hours?')}
                      <select value={hours} onChange={(e) => setHours(Number(e.target.value))} className="ml-auto rounded-xl bg-ink-50 px-2 py-1.5 text-base ring-1 ring-ink-900/10 dark:bg-ink-800 dark:ring-white/10">
                        {[2, 3, 4, 5, 6, 8, 10, 12].map((h) => (
                          <option key={h} value={h}>
                            {t(`${h} jam`, `${h} hours`)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              )}

              {service !== 'p2p' && (
                <button type="button" disabled={!ready} onClick={() => void getQuote()} className="w-full rounded-2xl bg-jade-500 py-3 text-base font-bold text-ink-950 disabled:opacity-40">
                  {t('Lihat kenderaan & harga', 'See vehicles & prices')}
                </button>
              )}
              {!canBookReal && <SignInNote />}
              {error && <p className="text-sm text-red-600">{error}</p>}
            </>
          )}

          {phase === 'quote' && leg && (
            <>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-ink-500">
                    {SERVICES.find((s) => s.id === service) && t(SERVICES.find((s) => s.id === service)!.ms, SERVICES.find((s) => s.id === service)!.en)}
                    {when && ` · ${new Date(when).toLocaleString(lang === 'ms' ? 'ms-MY' : 'en-MY', { dateStyle: 'medium', timeStyle: 'short' })}`}
                  </p>
                  <p className="truncate font-bold">
                    {leg.pickupName} → {service === 'hourly' ? t(`${hours} jam · ${leg.stops.length} hentian`, `${hours} h · ${leg.stops.length} stops`) : leg.destName}
                  </p>
                </div>
                <button type="button" onClick={() => reset()} aria-label={t('Ubah', 'Change')} className="grid size-8 place-items-center rounded-full hover:bg-ink-500/10">
                  <X className="size-4" />
                </button>
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              {leg.dest && !route && !error ? (
                <p className="flex items-center gap-2 text-sm text-ink-500">
                  <Loader2 className="size-4 animate-spin" /> {t('Mengira laluan dan harga…', 'Working out the route and prices…')}
                </p>
              ) : (
                <>
                  {route && (
                    <p className="text-xs text-ink-500">
                      {formatDistance(route.distanceMeters)} · {formatDuration(route.durationSeconds)} {t('(laluan sebenar, trafik semasa)', '(real route, current traffic)')}
                    </p>
                  )}
                  {service === 'airport' && (
                    <div className="space-y-2 rounded-2xl bg-sky-500/10 p-3">
                      <p className="flex items-center gap-1.5 text-xs font-semibold">
                        <Plane className="size-3.5" /> {t('Perjalanan lapangan terbang', 'Airport transfer')}
                      </p>
                      <label className="flex items-center gap-2 text-xs">
                        <span className="w-28 shrink-0">{t('No. penerbangan', 'Flight no.')}</span>
                        <input value={flight} onChange={(e) => setFlight(e.target.value)} placeholder={t('cth. MH123 (pilihan)', 'e.g. MH123 (optional)')} className="min-w-0 flex-1 rounded-xl bg-ink-50 px-3 py-1.5 text-base uppercase ring-1 ring-ink-900/10 dark:bg-ink-800 dark:ring-white/10" />
                      </label>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <Counter label={t('Penumpang', 'Passengers')} icon={<Users className="size-4" />} value={pax} min={1} max={14} onChange={setPax} />
                    {service === 'airport' && <Counter label={t('Beg', 'Bags')} icon={<Luggage className="size-4" />} value={luggage} min={0} max={20} onChange={setLuggage} />}
                  </div>
                  <ul role="radiogroup" aria-label={t('Kategori kenderaan', 'Vehicle category')} className="space-y-2">
                    {shownCats.map((c) => {
                      const q = quoteFor(c);
                      const tooSmall = !fitsParty(c, pax, bags);
                      return (
                        <li key={c.code}>
                          <button
                            type="button"
                            role="radio"
                            aria-checked={category === c.code}
                            disabled={tooSmall}
                            onClick={() => {
                              setCategory(c.code);
                              setUserPickedCat(true);
                              setOwnOffer(false);
                            }}
                            className={cn('flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-2 disabled:opacity-40', category === c.code ? 'bg-jade-500/10 ring-jade-500' : 'ring-ink-200 dark:ring-ink-700')}
                          >
                            <CarFront className="size-6 shrink-0" />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5 text-sm font-bold">
                                {catName(c)}
                                {recommended?.code === c.code && <span className="rounded-full bg-jade-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-jade-800 dark:text-jade-200">{t('Disyorkan', 'Suggested')}</span>}
                              </span>
                              <span className="flex items-center gap-2 text-[11px] text-ink-500">
                                <Users className="size-3" /> {c.seats} <Luggage className="size-3" /> {c.luggage}
                                {c.features.includes('wheelchair') && ` · ${t('kerusi roda', 'wheelchair')}`}
                                {c.features.includes('premium') && ` · ${t('premium', 'premium')}`}
                              </span>
                            </span>
                            <span className="text-right text-sm font-black tabular-nums">{priceFor(c.code) ? rm(Number(priceFor(c.code)!.recommended)) : q.min === q.max ? rm(q.min) : `${rm(q.min)}–${q.max.toFixed(2)}`}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    {groups.more.length > 0 && (
                      <button type="button" aria-expanded={showMore} onClick={() => setShowMore((v) => !v)} className="flex items-center gap-1 rounded-full bg-ink-500/10 px-3 py-1.5">
                        <ChevronDown className={cn('size-3.5 transition-transform', showMore && 'rotate-180')} /> {showMore ? t('Kurangkan', 'Fewer') : t(`Lagi kenderaan (${groups.more.length})`, `More vehicles (${groups.more.length})`)}
                      </button>
                    )}
                    {groups.accessible.length > 0 && (
                      <button
                        type="button"
                        aria-pressed={showOku}
                        onClick={() => {
                          const on = !showOku;
                          setShowOku(on);
                          if (on) {
                            setCategory(groups.accessible[0].code);
                            setUserPickedCat(true);
                            setOwnOffer(false);
                          }
                        }}
                        className={cn('flex items-center gap-1 rounded-full px-3 py-1.5', showOku ? 'bg-jade-500/20' : 'bg-ink-500/10')}
                      >
                        <Accessibility className="size-3.5" /> {t('Perlukan kenderaan mesra OKU', 'Need a wheelchair-friendly vehicle')}
                      </button>
                    )}
                  </div>
                  {quote && offerBounds && chosenPrice && (
                    <div className="space-y-2 rounded-2xl bg-ink-500/5 p-3">
                      <div role="radiogroup" aria-label={t('Harga anda', 'Your price')} className="grid grid-cols-2 gap-1 rounded-xl bg-ink-100 p-1 text-xs font-semibold dark:bg-ink-900">
                        <button type="button" role="radio" aria-checked={!ownOffer} onClick={() => setOwnOffer(false)} className={cn('rounded-lg py-1.5', !ownOffer && 'bg-white shadow-sm dark:bg-ink-700')}>
                          {t(`Terima ${rm(Number(chosenPrice.recommended))}`, `Accept ${rm(Number(chosenPrice.recommended))}`)}
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={ownOffer}
                          onClick={() => {
                            setOwnOffer(true);
                            setOfferAmt(Number(chosenPrice.recommended));
                          }}
                          className={cn('rounded-lg py-1.5', ownOffer && 'bg-white shadow-sm dark:bg-ink-700')}
                        >
                          {t('Tawar harga', 'Make an offer')}
                        </button>
                      </div>
                      {ownOffer && (
                        <>
                          <OfferStepper value={offerAmt} onChange={setOfferAmt} bounds={offerBounds} label={t('Tawaran anda (RM)', 'Your offer (RM)')} />
                          <p className="text-[11px] text-ink-500">
                            {t(`Had ${rm(offerBounds.floor)}–${rm(offerBounds.ceiling)}. Pemandu boleh terima, tawar balas atau tolak.`, `Range ${rm(offerBounds.floor)}–${rm(offerBounds.ceiling)}. The driver can accept, counter or reject.`)}
                          </p>
                        </>
                      )}
                      {Number(quote.toll_amount) > 0 && (
                        <p className="text-[11px] text-ink-500">
                          {t(`Tol ${quote.toll_exact ? '' : '~'}${rm(Number(quote.toll_amount))} dibayar berasingan, tanpa komisen.`, `Tolls ${quote.toll_exact ? '' : '~'}${rm(Number(quote.toll_amount))} are paid separately, with no commission.`)}
                        </p>
                      )}
                    </div>
                  )}
                  <p className="text-[11px] text-ink-500">
                    {quote
                                      ? live
                        ? t('Harga cadangan JalanGo dikira di pelayan daripada laluan sebenar. Anda boleh berunding; harga akhir ialah yang dipersetujui anda dan pemandu.', 'JalanGo’s recommended fare is worked out on the server from the real route. You can negotiate; the final fare is what you and the driver agree.')
                        : t('Harga cadangan JalanGo dikira di pelayan daripada laluan sebenar. DEMO · Beta komuniti: tiada bayaran sebenar.', 'JalanGo’s recommended fare is worked out on the server from the real route. DEMO · Community beta: no real payment.')
                      : t('Harga demo daripada kadar kategori (dikira semula di pelayan), bukan tarif sebenar.', 'Demo prices from the category rates (recomputed on the server), not a real tariff.')}
                  </p>
                  <div className="space-y-1">
                    {showSchedule || when ? (
                      <div className="flex items-center gap-2 text-sm">
                        <CalendarClock className="size-4 shrink-0" />
                        <input
                          type="datetime-local"
                          value={when}
                          onChange={(e) => setWhen(e.target.value)}
                          aria-label={t('Masa ambil', 'Pickup time')}
                          className="min-w-0 flex-1 rounded-xl bg-ink-50 px-2 py-1.5 text-base ring-1 ring-ink-900/10 dark:bg-ink-800 dark:ring-white/10"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setWhen('');
                            setShowSchedule(false);
                          }}
                          className="text-xs font-semibold text-jade-700 dark:text-jade-300"
                        >
                          {t('Sekarang', 'Now')}
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setShowSchedule(true)} className="flex items-center gap-1.5 text-sm font-semibold">
                        <Clock className="size-4" /> {t('Sekarang', 'Now')} <ChevronDown className="size-3.5" /> <span className="text-[11px] font-normal text-ink-500">{t('Jadualkan untuk kemudian', 'Schedule for later')}</span>
                      </button>
                    )}
                    {when && <p className="text-[11px] text-ink-500">{t('Tempahan dijadualkan: pemandu ditawarkan 30 minit sebelum masa ambil.', 'Scheduled: drivers get the offer 30 minutes before pickup.')}</p>}
                  </div>
                  {!fitsParty(cat, pax, bags) && <p className="text-xs text-amber-700 dark:text-amber-300">{t('Kenderaan ini terlalu kecil untuk penumpang atau beg anda. Pilih yang lebih besar.', 'This vehicle is too small for your passengers or bags. Pick a bigger one.')}</p>}
                  <button type="button" disabled={!fitsParty(cat, pax, bags) || (live && !(canBookReal && quote))} onClick={() => void book()} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-jade-500 py-3 text-base font-bold text-ink-950 disabled:opacity-40">
                    <CarFront className="size-5" />{' '}
                    {canBookReal && quote
                      ? live
                        ? when
                          ? t('Jadualkan', 'Schedule')
                          : t('Tempah', 'Book')
                        : when
                          ? t('Jadualkan (demo)', 'Schedule (demo)')
                          : t('Tempah (demo)', 'Book (demo)')
                      : t('Cuba dengan pemandu simulasi', 'Try with a simulated driver')}
                  </button>
                </>
              )}
            </>
          )}

          {phase === 'waiting' && (
            <div className="space-y-3 text-center">
              {trip?.searching_for === 'scheduled' ? <CalendarClock className="mx-auto size-8 text-jade-500" /> : <Loader2 className="mx-auto size-8 animate-spin text-jade-500" />}
              <p className="font-bold">
                {trip?.searching_for === 'scheduled'
                  ? t('Tempahan dijadualkan', 'Booking scheduled')
                  : trip?.searching_for === 'offered' && neg?.current?.by === 'driver'
                    ? t('Pemandu membuat tawaran balas', 'The driver made a counter-offer')
                    : trip?.searching_for === 'offered'
                      ? t('Pemandu sedang menimbang tawaran…', 'A driver is considering the offer…')
                    : t('Mencari pemandu terdekat…', 'Finding the nearest driver…')}
              </p>
              {trip?.scheduled_at && (
                <p className="text-sm text-ink-500">
                  {new Date(trip.scheduled_at).toLocaleString(lang === 'ms' ? 'ms-MY' : 'en-MY', { dateStyle: 'medium', timeStyle: 'short' })} · {t('pemandu ditawarkan 30 minit sebelum', 'drivers get it 30 minutes before')}
                </p>
              )}
              {mode === 'real' && neg?.negotiation && neg.current && (
                <div className="text-left">
                  <NegotiationBox
                    n={neg}
                    busy={busy}
                    onAccept={(id) => void negAct(() => fareAccept(tripId!, id))}
                    onCounter={(id, amount) => void negAct(() => fareCounter(tripId!, id, amount))}
                    onReject={(id) => void negAct(() => fareReject(tripId!, id))}
                  />
                </div>
              )}
              {error && <p className="text-sm text-red-600">{error}</p>}
              {mode === 'real' && trip?.searching_for === 'searching' && (
                <p className="text-xs text-ink-500">
                  {neg?.negotiation
                    ? t(`Tawaran anda ${rm(Number(neg.passenger_offer ?? 0))} dihantar kepada pemandu terdekat dahulu.`, `Your offer of ${rm(Number(neg.passenger_offer ?? 0))} goes to the nearest driver first.`)
                    : t('Tawaran dihantar kepada pemandu terdekat dahulu (20 saat setiap pemandu).', 'The offer goes to the nearest driver first (20 seconds each).')}
                </p>
              )}
              {!live && mode === 'real' && trip?.searching_for === 'searching' && waitedS >= OFFER_SIM_AFTER_S && (
                <button type="button" onClick={() => void runSimulation()} className="w-full rounded-2xl bg-ink-500/10 py-2.5 text-sm font-semibold">
                  {t('Tiada pemandu? Guna pemandu simulasi', 'No driver? Use a simulated driver')}
                </button>
              )}
              {cancelAsk && mode === 'real' && tripId ? (
                cancelReasons(false)
              ) : (
                <button type="button" onClick={() => (mode === 'real' && tripId ? setCancelAsk(true) : reset())} className="text-sm font-semibold text-red-600">
                  {t('Batal', 'Cancel')}
                </button>
              )}
            </div>
          )}

          {(phase === 'approach' || phase === 'arrived' || phase === 'trip') && (
            <>
              <p className="text-lg font-black">
                {phase === 'approach'
                  ? t(`Pemandu tiba dalam ~${mins} min`, `Driver arrives in ~${mins} min`)
                  : phase === 'arrived'
                    ? t('Pemandu sudah tiba', 'Your driver is here')
                    : service === 'hourly'
                      ? t('Lawatan sedang berjalan', 'Tour in progress')
                      : t(`Tiba dalam ~${mins} min`, `Arriving in ~${mins} min`)}
              </p>
              {phase !== 'trip' && pin && (
                <div className="flex items-center gap-3 rounded-2xl bg-jade-500/15 p-3">
                  <ShieldCheck className="size-6 shrink-0 text-jade-700 dark:text-jade-300" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold">{t('PIN naik kenderaan: beri kepada pemandu', 'Boarding PIN: give it to the driver')}</p>
                    <p className="font-mono text-2xl font-black tracking-[0.3em]">{pin}</p>
                  </div>
                </div>
              )}
              <DriverCard vehicle={`${driverInfo.vehicle}${catName(shownCat) ? ` · ${catName(shownCat)}` : ''}`} plate={driverInfo.plate} simulated={mode === 'sim'} live={live} />
              {(driverInfo.operator || driverInfo.rating) && (
                <p className="flex items-center gap-2 text-xs text-ink-600 dark:text-ink-300">
                  {driverInfo.operator && <span className="truncate">{driverInfo.operator}</span>}
                  {driverInfo.rating && (
                    <span className="flex items-center gap-0.5">
                      <Star className="size-3 text-amber-400" fill="currentColor" /> {Number(driverInfo.rating).toFixed(1)} · {t(`${driverInfo.trips} perjalanan`, `${driverInfo.trips} trips`)}
                    </span>
                  )}
                </p>
              )}
              {mode === 'real' && neg?.agreed_fare != null && <FareBreakdown n={neg} perspective="passenger" />}
              {mode === 'real' && <p className="text-[11px] text-ink-500">{t('Kedudukan pemandu dikemas kini setiap 3 saat.', 'The driver’s position updates every 3 seconds.')}</p>}
              {leg && leg.stops.length > 0 && (phase === 'trip' || phase === 'arrived') && <StopList stops={mode === 'real' && trip ? trip.stops : leg.stops} />}
              {mode === 'sim' && phase === 'arrived' && (
                <button type="button" onClick={startSimTrip} className="w-full rounded-2xl bg-jade-500 py-3 text-base font-bold text-ink-950">
                  {t('Pemandu masukkan PIN · Mula (demo)', 'Driver enters the PIN · Start (demo)')}
                </button>
              )}
              {mode === 'sim' && phase === 'trip' && !route && (
                <button type="button" onClick={() => setPhase('done')} className="w-full rounded-2xl bg-jade-500 py-3 text-base font-bold text-ink-950">
                  {t('Tamat (demo)', 'End (demo)')}
                </button>
              )}
              {mode === 'real' && tripId && <TripChat tripId={tripId} role="passenger" />}
              {mode === 'real' && tripId && (
                <SafetyButton trip={{ id: tripId, role: 'passenger', vehicle: driverInfo.vehicle, plate: driverInfo.plate, pickupName: leg?.pickupName, destName: leg?.destName }} here={fix?.coordinates ?? null} />
              )}
              {phase !== 'trip' &&
                (cancelAsk && mode === 'real' && tripId ? (
                  cancelReasons(true)
                ) : (
                  <button type="button" onClick={() => (mode === 'real' && tripId ? setCancelAsk(true) : reset())} className="w-full text-sm font-semibold text-red-600">
                    {t('Batal tempahan', 'Cancel booking')}
                  </button>
                ))}
            </>
          )}

          {phase === 'done' && (
            <div className="space-y-3 text-center">
              <CheckCircle2 className="mx-auto size-10 text-jade-500" />
              <p className="text-lg font-black">{service === 'hourly' ? t('Lawatan selesai', 'Tour finished') : t('Anda telah tiba', 'You have arrived')}</p>
              {mode === 'real' && tripId && <TripPaymentPanel tripId={tripId} live={live} />}
              {mode === 'real' && tripId && (
                <SafetyButton mode="report" trip={{ id: tripId, role: 'passenger', vehicle: driverInfo.vehicle, plate: driverInfo.plate, pickupName: leg?.pickupName, destName: leg?.destName }} here={fix?.coordinates ?? null} />
              )}
              {mode === 'real' && neg?.agreed_fare != null ? (
                <div className="text-left">
                  <FareBreakdown n={neg} perspective="passenger" />
                </div>
              ) : (
                <>
                  <p className="text-2xl font-black tabular-nums">{rm(fare)}</p>
                  <p className="text-[11px] text-ink-500">{t('Tambang demo: tiada bayaran dikenakan.', 'Demo fare: nothing is charged.')}</p>
                </>
              )}
              <div className="flex justify-center gap-1" role="radiogroup" aria-label={t('Nilai pemandu', 'Rate the driver')}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={t(`${n} bintang`, `${n} stars`)} onClick={() => rate(n)}>
                    <Star className={cn('size-7', n <= stars ? 'text-amber-400' : 'text-ink-300')} fill={n <= stars ? 'currentColor' : 'none'} />
                  </button>
                ))}
              </div>
              {mode === 'real' && stars > 0 && <p className="text-[11px] text-jade-700 dark:text-jade-300">{t('Penilaian disimpan.', 'Rating saved.')}</p>}
              <button type="button" onClick={() => reset(true)} className="w-full rounded-2xl bg-jade-500 py-3 text-base font-bold text-ink-950">
                {t('Tempah lagi', 'Book again')}
              </button>
            </div>
          )}

          {phase === 'cancelled' && (
            <div className="space-y-3 text-center">
              <p className="font-bold">
                {outcome?.cancelled_by === 'driver'
                  ? outcome.cancel_reason === 'no_show'
                    ? t('Pemandu menunggu 5 minit di titik ambil dan menandakan anda tidak muncul.', 'The driver waited 5 minutes at the pickup and marked you as not showing up.')
                    : t('Pemandu membatalkan tempahan. Tempah semula untuk mencari pemandu lain.', 'The driver cancelled the booking. Book again to find another driver.')
                  : outcome?.cancelled_by === 'passenger'
                    ? t('Anda membatalkan tempahan ini.', 'You cancelled this booking.')
                    : t('Tempahan dibatalkan atau tamat tempoh.', 'The booking was cancelled or expired.')}
              </p>
              <button type="button" onClick={() => reset(true)} className="w-full rounded-2xl bg-jade-500 py-3 text-base font-bold text-ink-950">
                {t('Tempah lagi', 'Book again')}
              </button>
            </div>
          )}
        </div>
      </section>

      {searchOpen && (
        <RideSearchScreen
          startOn={searchOpen}
          pickupLabel={pickupPlace?.name ?? myLocationName}
          pickupIsMine={!pickupPlace}
          when={when}
          onWhen={setWhen}
          recents={recents}
          onClose={() => setSearchOpen(false)}
          onPickDest={quickPick}
          onPickPickup={setPickupPlace}
          onUseMyLocation={() => setPickupPlace(null)}
          onMultiStop={() => {
            setSearchOpen(false);
            pickService('multi');
          }}
          onHourly={() => {
            setSearchOpen(false);
            pickService('hourly');
          }}
        />
      )}
      {showHistory && <HistorySheet onClose={() => setShowHistory(false)} categories={cats} />}
    </div>
  );
}

function ChosenPlace({ label, name, onClear }: { label: string; name: string; onClear: () => void }) {
  const [t] = useT();
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-ink-50 px-3 py-2.5 dark:bg-ink-800/60">
      <span className="text-xs text-ink-500">{label}</span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
      <button type="button" onClick={onClear} aria-label={t('Tukar tempat', 'Change place')} className="grid size-7 place-items-center rounded-full hover:bg-ink-500/10">
        <X className="size-3.5" />
      </button>
    </div>
  );
}

function StopList({ stops, onRemove }: { stops: TourStop[]; onRemove?: (i: number) => void }) {
  const [t] = useT();
  if (!stops.length) return null;
  return (
    <ol className="divide-y divide-ink-100 rounded-2xl bg-ink-50 dark:divide-ink-800 dark:bg-ink-800/50">
      {stops.map((s, i) => (
        <li key={`${s.name}-${i}`} className="flex items-center gap-2 px-3 py-2">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-violet-600 text-[11px] font-black text-white">{i + 1}</span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{s.name}</span>
          {onRemove && (
            <button type="button" onClick={() => onRemove(i)} aria-label={t(`Buang: ${s.name}`, `Remove: ${s.name}`)} className="grid size-7 place-items-center rounded-full text-ink-500 hover:bg-ink-200 dark:hover:bg-ink-700">
              <Trash2 className="size-3.5" />
            </button>
          )}
        </li>
      ))}
    </ol>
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

const SERVICE_LABEL: Record<ServiceType, [string, string]> = { airport: ['Airport', 'Airport'], p2p: ['Terus', 'Point-to-point'], hourly: ['Ikut jam', 'Hourly'], multi: ['Banyak hentian', 'Multi-stop'] };
const STATUS_LABEL: Record<string, [string, string]> = {
  requested: ['Menunggu', 'Waiting'],
  accepted: ['Diterima', 'Accepted'],
  arrived: ['Pemandu tiba', 'Driver here'],
  in_trip: ['Dalam perjalanan', 'In progress'],
  completed: ['Selesai', 'Completed'],
  cancelled: ['Dibatalkan', 'Cancelled'],
};

/** Shared by passenger and driver pages: the last trips with fare and rating. */
export function HistoryList({ rows, categories }: { rows: HistoryRow[]; categories: VehicleCategory[] }) {
  const [t, lang] = useT();
  if (!rows.length) return <p className="text-sm text-ink-500">{t('Belum ada perjalanan.', 'No trips yet.')}</p>;
  return (
    <ul className="divide-y divide-ink-100 dark:divide-ink-800">
      {rows.map((r) => {
        const c = categories.find((x) => x.code === r.category_code);
        const at = r.ended_at ?? r.accepted_at ?? r.created_at;
        return (
          <li key={r.id} className="py-2 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <span className="min-w-0 flex-1 truncate">{r.dest_name ?? (r.hours ? t(`${r.hours} jam`, `${r.hours} h`) : r.pickup_name)}</span>
              {r.fare_min != null && <span className="tabular-nums">RM {((Number(r.fare_min) + Number(r.fare_max ?? r.fare_min)) / 2).toFixed(2)}</span>}
            </p>
            <p className="text-xs text-ink-500">
              {t(...SERVICE_LABEL[r.service_type === 'p2p' && r.hours ? 'hourly' : r.service_type])}
              {c && ` · ${lang === 'en' ? c.name_en : c.name_ms}`} · {t(...(STATUS_LABEL[r.status] ?? [r.status, r.status]))}
              {at && ` · ${new Date(at).toLocaleDateString(lang === 'ms' ? 'ms-MY' : 'en-MY', { day: 'numeric', month: 'short' })}`}
              {r.rating ? ` · ${'★'.repeat(r.rating)}` : ''}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

function HistorySheet({ onClose, categories }: { onClose: () => void; categories: VehicleCategory[] }) {
  const [t] = useT();
  const [rows, setRows] = useState<HistoryRow[] | null>(null);
  useEffect(() => {
    void myHistory()
      .then(setRows)
      .catch(() => setRows([]));
  }, []);
  return (
    <div className="absolute inset-0 z-20 flex items-end bg-ink-950/40 p-3" onClick={onClose}>
      <div className="glass mx-auto max-h-[70dvh] w-full max-w-md overflow-y-auto rounded-3xl p-4 shadow-float" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center">
          <p className="flex-1 font-black">{t('Sejarah perjalanan (demo)', 'Trip history (demo)')}</p>
          <button type="button" onClick={onClose} aria-label={t('Tutup', 'Close')} className="grid size-8 place-items-center rounded-full hover:bg-ink-500/10">
            <X className="size-4" />
          </button>
        </div>
        {rows === null ? <Loader2 className="mx-auto size-6 animate-spin" /> : <HistoryList rows={rows} categories={categories} />}
      </div>
    </div>
  );
}

/** − value + for small counts (passengers, bags). */
function Counter({ label, icon, value, min, max, onChange }: { label: string; icon: React.ReactNode; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const [t] = useT();
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="flex items-center gap-1 font-semibold">
        {icon} {label}
      </span>
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={t(`Kurangkan ${label}`, `Fewer ${label}`)} className="grid size-7 place-items-center rounded-full bg-ink-500/10 disabled:opacity-30">
        <Minus className="size-3.5" />
      </button>
      <span className="w-5 text-center font-black tabular-nums" aria-live="polite">
        {value}
      </span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={t(`Tambah ${label}`, `More ${label}`)} className="grid size-7 place-items-center rounded-full bg-ink-500/10 disabled:opacity-30">
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}
