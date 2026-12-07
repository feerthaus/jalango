import type { LineString } from 'geojson';

/* ─── Geography ─────────────────────────────────────────────────────── */

export interface Coordinates {
  lng: number;
  lat: number;
}

export type PlaceKind =
  | 'poi'
  | 'address'
  | 'street'
  | 'postcode'
  | 'locality'
  | 'place'
  | 'district'
  | 'region'
  | 'other';

/** Where a record came from. `demo` = bundled sample data, never live. */
export type DataSource = 'mapbox' | 'demo' | 'community' | 'osm' | 'link' | 'jalango';

export interface Place {
  id: string;
  name: string;
  address: string;
  coordinates: Coordinates;
  kind: PlaceKind;
  category?: string;
  source: DataSource;
  distanceMeters?: number;
  postcode?: string;
  state?: string;
  /** Put first by an admin for this search (Admin → Carian) */
  pinned?: boolean;
  /** JalanGo POI (OpenStreetMap) not yet confirmed by people nearby: shown as "Belum disahkan" */
  unverified?: boolean;
  /** A business registered with JalanGo (live listing, checked by an admin): its page is /sewa/:listingId */
  listingId?: string;
  /** Weekly opening periods from the search provider (Mapbox); day 0 = Sunday, time HHMM Malaysia time */
  openHours?: OpenPeriod[];
}

export interface OpenPeriod {
  open: { day: number; time: string };
  close: { day: number; time: string };
}

export interface SavedPlace extends Place {
  savedAt: string;
}

/* ─── GPS ───────────────────────────────────────────────────────────── */

export type GeoStatus =
  | 'idle' // not yet requested
  | 'prompt' // user must grant permission
  | 'locating' // waiting for first fix
  | 'active' // receiving fixes
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'unsupported'
  | 'insecure'; // page not served over HTTPS

export interface GeoFix {
  coordinates: Coordinates;
  accuracy: number; // metres
  /** metres/second; null when the device doesn't report it */
  speed: number | null;
  /** degrees from true north; null when stationary/unknown */
  heading: number | null;
  timestamp: number;
}

/* ─── Services ──────────────────────────────────────────────────────── */

export type ServiceMode = 'checking' | 'live' | 'demo';

export interface SearchResponse {
  results: Place[];
  mode: Exclude<ServiceMode, 'checking'>;
  /** Present when the live service failed and we degraded to demo data */
  notice?: string;
  /** Nothing matched the typed text; these results are for this AI-corrected text instead */
  rewrittenTo?: string;
}

export type ExploreCategory = 'petrol' | 'rnr' | 'ev' | 'parking' | 'hospital' | 'food' | 'homestay' | 'car_rental' | 'convenience';

/* ─── Routing ─────────────────────────────────────────────────────── */

export type Congestion = 'low' | 'moderate' | 'heavy' | 'severe' | 'unknown';

export interface RouteStep {
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
  maneuver: { type: string; modifier?: string; location: Coordinates; bearingAfter?: number; /** roundabout exit number */ exit?: number };
  roadName?: string;
  /** Road reference number, e.g. "E1" */
  roadRef?: string;
  /** step is on a motorway / divided highway */
  motorway?: boolean;
  /** signposted destinations of a ramp, e.g. "Johor Bahru, Kuala Lumpur" */
  destinations?: string;
  /** lanes at this maneuver, left to right; `valid` = lanes you can use */
  lanes?: { indications: string[]; valid: boolean }[];
  /** motorway exit number(s) signposted for this maneuver, e.g. "111" */
  exits?: string;
  /** the maneuver is at a junction with traffic lights (only where the map data has them) */
  atSignal?: boolean;
}

/** A toll plaza (booth) or open-road gantry the route passes. */
export interface TollPoint {
  type: 'booth' | 'gantry';
  name?: string;
  location: Coordinates;
}

export interface Route {
  id: string;
  geometry: LineString;
  distanceMeters: number;
  durationSeconds: number;
  typicalDurationSeconds?: number;
  summary: string;
  steps: RouteStep[];
  hasTolls: boolean;
  /** toll plazas / gantries along the route, in order */
  tollPoints?: TollPoint[];
  /** metres driven on toll roads (from the router's road classes), for the toll estimate */
  tollMeters?: number;
  /** exact class 1 toll (RM) when every toll plaza on the route has an official fare; otherwise absent */
  tollFare?: number;
  hasMotorway: boolean;
  /** traffic lights along the route, in order (only where the map data has them; absent ≠ none) */
  signals?: Coordinates[];
  congestion?: Congestion[];
  /** speed limit (km/h) per geometry segment, null where unknown */
  maxspeeds?: (number | null)[];
  /** `demo` = straight-line preview, not a road route */
  source: DataSource;
}

/* ─── Community reports (mirrors the SQL schema) ───────────────────── */

export type ReportType =
  | 'accident'
  | 'congestion'
  | 'road_closure'
  | 'hazard'
  | 'flood'
  | 'breakdown'
  | 'construction'
  | 'police'
  | 'roadblock'
  | 'speed_camera';

export type ReportStatus = 'active' | 'resolved' | 'expired' | 'removed';

export interface TrafficReport {
  id: string;
  /** true when the signed-in person wrote it (computed by the database; the author's account id is never sent) */
  is_mine: boolean;
  report_type: ReportType;
  description: string | null;
  latitude: number;
  longitude: number;
  status: ReportStatus;
  confirm_count: number;
  resolve_count: number;
  expires_at: string;
  created_at: string;
  updated_at: string;
  /** flood reports: can cars still pass? (null = not said) */
  flood_passable?: boolean | null;
}

export type ConfirmationType = 'confirm' | 'resolved';

export interface NewReport {
  type: ReportType;
  description: string;
  coordinates: Coordinates;
  /** flood only: can cars still pass? */
  floodPassable?: boolean | null;
}

/* ─── Trip history ─────────────────────────────────────────────────── */

export type TripTag = 'fast_route' | 'accurate_directions' | 'heavy_traffic' | 'wrong_directions' | 'toll_worth_it' | 'good_shortcut';

export interface Trip {
  id: string;
  destination: { name: string; address?: string; coordinates: Coordinates; placeId?: string };
  startedAt: string;
  endedAt: string;
  distanceMeters: number;
  durationSeconds: number;
  arrived: boolean;
  routeSummary?: string;
  rating?: number;
  ratingTags?: TripTag[];
  ratingComment?: string;
  /** Driven path, kept on this device only (for sharing as a shortcut) */
  trace?: [number, number][];
  /** id of the matching row in Supabase when synced */
  remoteId?: string;
}

/* ─── Community shortcuts ──────────────────────────────────────────── */

export interface Shortcut {
  id: string;
  /** true when the signed-in person wrote it (computed by the database; the author's account id is never sent) */
  is_mine: boolean;
  title: string;
  description: string | null;
  avoids: string | null;
  path: [number, number][];
  start_lat: number;
  start_lng: number;
  end_lat: number;
  end_lng: number;
  distance_m: number;
  upvotes: number;
  downvotes: number;
  created_at: string;
}

/* ─── Community picks (best food, attractions …) ───────────────────── */

export type CommunityCategory = 'food' | 'cafe' | 'attraction' | 'nature' | 'stay' | 'other';

export interface CommunityPlace {
  id: string;
  /** true when the signed-in person wrote it (computed by the database; the author's account id is never sent) */
  is_mine: boolean;
  name: string;
  category: CommunityCategory;
  description: string | null;
  address: string | null;
  latitude: number;
  longitude: number;
  recommend_count: number;
  created_at: string;
}

/** A long-distance alternative another driver actually took (mirrors `community_routes`). */
export interface CommunityRoute {
  id: string;
  /** true when the signed-in person wrote it (computed by the database; the author's account id is never sent) */
  is_mine: boolean;
  title: string;
  via_label: string | null;
  note: string | null;
  path: [number, number][];
  start_lat: number;
  start_lng: number;
  end_lat: number;
  end_lng: number;
  distance_m: number;
  duration_s: number;
  driven_at: string;
  upvotes: number;
  downvotes: number;
  created_at: string;
}

/* ─── Accident records (mirrors `accident_records`) ─────────────────── */
export type AccidentVehicle = 'motorcycle' | 'car' | 'lorry' | 'bus' | 'van' | 'bicycle' | 'pedestrian' | 'other';
export type AccidentOutcome = 'no_injury' | 'injured' | 'fatal' | 'unknown';
export interface AccidentRecord {
  id: string;
  /** true when the signed-in person wrote it (computed by the database; the author's account id is never sent) */
  is_mine: boolean;
  latitude: number;
  longitude: number;
  /** YYYY-MM-DD (Malaysia date) */
  occurred_on: string;
  time_of_day: 'day' | 'night' | null;
  vehicles: AccidentVehicle[];
  outcome: AccidentOutcome;
  note: string | null;
  source: 'user' | 'live_report';
  /** an approved photo can be shown (served by the API by record id; the storage path is never sent) */
  has_photo: boolean;
  photo_status: 'none' | 'pending' | 'approved' | 'rejected';
  upvotes: number;
  downvotes: number;
  created_at: string;
}

/** Safety & Alert: an approximate risky area from a public source, entered by admins. */
export type AreaAlertKind = 'blackspot' | 'incident' | 'road_closure' | 'flood' | 'landslide' | 'roadworks';

export interface AreaAlert {
  id: string;
  kind: AreaAlertKind;
  title_ms: string;
  title_en: string | null;
  note: string | null;
  latitude: number;
  longitude: number;
  radius_m: number;
  source_name: string;
  source_url: string | null;
  /** YYYY-MM-DD */
  source_date: string;
  incidents: number;
  fatal: number;
  valid_until: string | null;
  status: 'active' | 'hidden';
  confirm_count: number;
  deny_count: number;
  last_confirmed_at: string | null;
  created_at: string;
}
