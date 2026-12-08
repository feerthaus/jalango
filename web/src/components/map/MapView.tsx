import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { MapPinOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from '@/contexts/LocationContext';
import { useMapContext } from '@/contexts/MapContext';
import { useTheme } from '@/contexts/ThemeContext';
import { DEFAULT_CENTER, DEFAULT_ZOOM, env, features } from '@/lib/config';
import { styleFor } from '@/lib/mapStyles';
import { useIsNavigating, useRouting } from '@/contexts/RoutingContext';
import { DestinationMarker } from './DestinationMarker';
import { Map3D } from './Map3D';
import { NavigationCamera } from './NavigationCamera';
import { TrainLayer } from './TrainLayer';
import { ManeuverArrow } from './ManeuverArrow';
import { TrafficSignalLayer } from './TrafficSignalLayer';
import { BusinessPins } from './BusinessPins';
import { RouteLayer } from './RouteLayer';
import { ReportMarkers } from '@/components/reports/ReportMarkers';
import { AccidentMarkers } from '@/components/accidents/AccidentMarkers';
import { ShortcutLayer } from '@/components/shortcuts/ShortcutLayer';
import { UserLocationMarker } from './UserLocationMarker';
import { ConvoyMarkers } from '@/components/convoy/ConvoyMarkers';
import { ConvoyMessagePins } from '@/components/convoy/ConvoyMessagePins';
import { StopMarker } from '@/components/along/StopMarker';
import { AlongMarkers } from '@/components/along/AlongMarkers';
import { CameraMarkers } from './CameraMarkers';
import { useDropPin } from '@/hooks/useDropPin';
import { freeDriveBearing } from '@/utils/freeDrive';
import { useT } from '@/lib/i18n';

if (env.mapboxToken) mapboxgl.accessToken = env.mapboxToken;

/**
 * Full-screen map. Mounted once in the app layout so switching tabs never
 * re-creates the map (keeps it fast and avoids extra map loads).
 */
export function MapView() {
  const [t] = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const { map, setMap, setMapShell, following, setFollowing, selectedPlace, tileError, setTileError } = useMapContext();
  const { theme } = useTheme();
  const { fix } = useLocation();
  const { destination } = useRouting();
  const navigating = useIsNavigating();
  const markerPlace = destination ?? selectedPlace;
  const [initError, setInitError] = useState<string | null>(null);
  // Long-press to drop a pin (not while driving: a stray press shouldn't pop up cards)
  useDropPin(!navigating);
  const initialTheme = useRef(theme);
  const appliedTheme = useRef(theme);
  const centeredOnUser = useRef(false);

  // The map shell is on screen. Its own effect, independent of creating the map
  // and of 'style.load': it stays set if WebGL or the Mapbox style fails, so live
  // reports and route alerts don't depend on the basemap.
  useEffect(() => {
    setMapShell(true);
    return () => setMapShell(false);
  }, [setMapShell]);

  // Create the map once
  useEffect(() => {
    if (!containerRef.current) return;
    let instance: mapboxgl.Map;
    try {
      instance = new mapboxgl.Map({
        container: containerRef.current,
        style: styleFor(initialTheme.current, features.mapboxTiles),
        center: [DEFAULT_CENTER.lng, DEFAULT_CENTER.lat],
        zoom: DEFAULT_ZOOM,
        attributionControl: false,
        pitchWithRotate: true,
        maxPitch: 60,
        cooperativeGestures: false,
      });
    } catch (err) {
      console.error('[JalanGo] map init failed', err);
      setInitError('Your browser could not start the map (WebGL may be disabled).');
      return;
    }

    // Handy for debugging in the browser console during development
    if (import.meta.env.DEV) (window as unknown as { __jalangoMap?: mapboxgl.Map }).__jalangoMap = instance;

    instance.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right');
    instance.addControl(new mapboxgl.ScaleControl({ unit: 'metric', maxWidth: 90 }), 'bottom-left');

    let warned = false;
    instance.on('error', (e) => {
      const status = (e.error as { status?: number } | undefined)?.status;
      if (!warned) console.warn('[JalanGo] map error (further errors suppressed)', e.error);
      warned = true;
      if (status === 401 || status === 403) setInitError('The Mapbox token was rejected. Check VITE_MAPBOX_PUBLIC_TOKEN.');
      else setTileError(true);
    });
    // 'style.load' (not 'load') so controls and markers work even while tiles are still loading or failing.
    instance.on('style.load', () => setMap(instance));

    return () => {
      setMap(null);
      instance.remove();
    };
  }, [setMap, setTileError]);

  // Switch light/dark basemap
  useEffect(() => {
    if (!map || appliedTheme.current === theme) return;
    appliedTheme.current = theme;
    // No diff: a diffed style swap skips 'style.load', which our own layers (route,
    // shortcuts, 3D buildings) listen to in order to add themselves back.
    map.setStyle(styleFor(theme, features.mapboxTiles), { diff: false } as Parameters<mapboxgl.Map['setStyle']>[1]);
  }, [map, theme]);

  // Stop following when the user drags or rotates the map themselves
  useEffect(() => {
    if (!map) return;
    const stop = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) setFollowing(false);
    };
    map.on('dragstart', stop);
    map.on('rotatestart', stop);
    return () => {
      map.off('dragstart', stop);
      map.off('rotatestart', stop);
    };
  }, [map, setFollowing]);

  // Centre on the first GPS fix, then keep following if enabled
  useEffect(() => {
    if (!map || !fix) return;
    const center: [number, number] = [fix.coordinates.lng, fix.coordinates.lat];
    if (!centeredOnUser.current) {
      centeredOnUser.current = true;
      if (!selectedPlace) {
        map.jumpTo({ center, zoom: 15 });
        setFollowing(true);
      }
      return;
    }
    // NavigationCamera owns the camera while driving
    if (!following || navigating) return;
    // Driving without a route: turn the map so the car points up the road
    const bearing = freeDriveBearing(fix.speed, fix.heading);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    map.easeTo(bearing === null ? { center, duration: 600 } : { center, bearing, duration: reduceMotion ? 0 : 900, easing: (t) => t });
  }, [map, fix, following, selectedPlace, setFollowing, navigating]);

  // Tiles recover on their own once connectivity returns
  useEffect(() => {
    if (!map || !tileError) return;
    const clear = () => setTileError(false);
    const id = setTimeout(() => map.once('idle', clear), 8000);
    return () => clearTimeout(id);
  }, [map, tileError, setTileError]);

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" role="region" aria-label={t('Peta', 'Map')} />
      {map && <ConvoyMarkers />}
      {map && <ConvoyMessagePins />}
      {map && <CameraMarkers />}
      {map && <BusinessPins />}
      {map && <AlongMarkers />}
      {map && <StopMarker />}
      {map && <UserLocationMarker />}
      {map && markerPlace && <DestinationMarker place={markerPlace} />}
      {map && <RouteLayer />}
      {map && <TrafficSignalLayer />}
      {map && <ManeuverArrow />}
      {map && <TrainLayer />}
      {map && <ShortcutLayer />}
      {map && <ReportMarkers />}
      {map && <AccidentMarkers />}
      {map && <NavigationCamera />}
      {map && <Map3D />}

      {initError && (
        <div className="absolute inset-0 grid place-items-center bg-ink-100 p-6 text-center dark:bg-ink-900">
          <div className="max-w-xs">
            <MapPinOff className="mx-auto mb-3 size-10 text-ink-400" />
            <p className="font-semibold">{t('Peta tidak tersedia', 'Map unavailable')}</p>
            <p className="mt-1 text-sm text-ink-500 dark:text-ink-300">{initError}</p>
            <p className="mt-3 text-xs text-ink-400">{t('Carian, tempat disimpan dan tab lain masih berfungsi.', 'Search, saved places and other tabs still work.')}</p>
          </div>
        </div>
      )}
      {!initError && !map && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="size-8 animate-spin rounded-full border-4 border-jade-500/30 border-t-jade-500" aria-label={t('Memuatkan peta', 'Loading map')} />
        </div>
      )}
    </div>
  );
}
