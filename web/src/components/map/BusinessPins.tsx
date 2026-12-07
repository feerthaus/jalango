import type { GeoJSONSource, Map as MapboxMap, MapMouseEvent } from 'mapbox-gl';
import type { FeatureCollection, Point } from 'geojson';
import { useEffect, useMemo, useState } from 'react';
import { useMapContext } from '@/contexts/MapContext';
import { useIsNavigating } from '@/contexts/RoutingContext';
import { fetchBusinessPins, logListingReach, type BusinessPin } from '@/services/marketService';

const SOURCE = 'jg-business';
const PINS = 'jg-business-pins';
const CLUSTERS = 'jg-business-clusters';
const ICON = 'jg-business-pin';
const KIND_LABEL: Record<BusinessPin['kind'], string> = { homestay: 'Homestay', car_rental: 'Kereta sewa', food: 'Kedai makan', shop: 'Kedai & servis' };

/** A small green pin with a shop-front dot: JalanGo's checked businesses. */
function pinImage(): ImageData | null {
  try {
    const w = 36;
    const h = 46;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    if (!g) return null;
    g.fillStyle = '#059669';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(w / 2, 17, 14, Math.PI * 0.8, Math.PI * 2.2);
    g.lineTo(w / 2, h - 3);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#ffffff';
    g.fillRect(w / 2 - 7, 12, 14, 9);
    g.fillStyle = '#059669';
    g.fillRect(w / 2 - 2, 15, 4, 6);
    return g.getImageData(0, 0, w, h);
  } catch {
    return null;
  }
}

function ensure(map: MapboxMap, data: FeatureCollection<Point>, shown: boolean) {
  const src = map.getSource(SOURCE) as GeoJSONSource | undefined;
  if (src) {
    src.setData(data);
  } else {
    if (!map.hasImage(ICON)) {
      const img = pinImage();
      if (!img) return;
      map.addImage(ICON, img, { pixelRatio: 2 });
    }
    map.addSource(SOURCE, { type: 'geojson', data, cluster: true, clusterMaxZoom: 14, clusterRadius: 40 });
    map.addLayer({
      id: CLUSTERS,
      type: 'circle',
      source: SOURCE,
      minzoom: 11,
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': '#059669',
        'circle-opacity': 0.85,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2,
        'circle-radius': ['step', ['get', 'point_count'], 10, 10, 14, 50, 18] as never,
      },
    });
    map.addLayer({
      id: PINS,
      type: 'symbol',
      source: SOURCE,
      minzoom: 11,
      filter: ['!', ['has', 'point_count']],
      layout: {
        'icon-image': ICON,
        'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.6, 15, 0.85, 18, 1] as never,
        'icon-anchor': 'bottom',
        'icon-allow-overlap': true,
      },
    });
  }
  const v = shown ? 'visible' : 'none';
  for (const id of [CLUSTERS, PINS]) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v);
}

/**
 * Local Discovery: businesses registered with JalanGo (live listings checked by
 * an admin) as small pins on the map, from street level. Tap for the place card
 * (directions + the business page). Hidden while navigating: nothing pops up
 * or moves for the driver.
 */
export function BusinessPins() {
  const { map, selectPlace } = useMapContext();
  const navigating = useIsNavigating();
  const [pins, setPins] = useState<BusinessPin[]>([]);

  useEffect(() => {
    let live = true;
    fetchBusinessPins()
      .then((p) => live && setPins(p))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const data = useMemo<FeatureCollection<Point>>(
    () => ({
      type: 'FeatureCollection',
      features: pins.map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.longitude, p.latitude] }, properties: { id: p.id } })),
    }),
    [pins],
  );

  useEffect(() => {
    if (!map) return;
    const apply = () => {
      try {
        ensure(map, data, !navigating);
      } catch {
        /* style not ready — 'style.load' will call us again */
      }
    };
    apply();
    map.on('style.load', apply);
    return () => {
      map.off('style.load', apply);
    };
  }, [map, data, navigating]);

  useEffect(() => {
    if (!map) return;
    const onPin = (e: MapMouseEvent) => {
      const id = e.features?.[0]?.properties?.id as string | undefined;
      const p = pins.find((x) => x.id === id);
      if (!p) return;
      logListingReach([p.id], 'pin');
      selectPlace({
        id: `listing:${p.id}`,
        listingId: p.id,
        name: p.title,
        address: [KIND_LABEL[p.kind], p.area_label].join(' · '),
        coordinates: { lat: p.latitude, lng: p.longitude },
        kind: 'poi',
        category: KIND_LABEL[p.kind],
        source: 'jalango',
      });
    };
    const onCluster = (e: MapMouseEvent) => {
      const f = e.features?.[0];
      if (f?.geometry.type !== 'Point') return;
      map.easeTo({ center: f.geometry.coordinates as [number, number], zoom: Math.min(map.getZoom() + 2, 16) });
    };
    const pointer = () => (map.getCanvas().style.cursor = 'pointer');
    const plain = () => (map.getCanvas().style.cursor = '');
    map.on('click', PINS, onPin);
    map.on('click', CLUSTERS, onCluster);
    map.on('mouseenter', PINS, pointer);
    map.on('mouseleave', PINS, plain);
    return () => {
      map.off('click', PINS, onPin);
      map.off('click', CLUSTERS, onCluster);
      map.off('mouseenter', PINS, pointer);
      map.off('mouseleave', PINS, plain);
    };
  }, [map, pins, selectPlace]);

  return null;
}
