import { MapPin } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { pickupAllowed, zoneAt, zoneList, type LatLng, type PickupPoint, type PilotInfo } from '@/utils/pilotZones';

/**
 * JalanGo Ride pilot (R1): pickups only inside the pilot zones. Says so when
 * the chosen pickup is outside, and offers the named pickup points (e.g. the
 * airport e-hailing bays) of the zone, or of every zone when outside.
 */
export function PilotPickupNotice({ pilot, pickup, onPick }: { pilot: PilotInfo | null; pickup: LatLng | null; onPick: (p: PickupPoint) => void }) {
  const [t, lang] = useT();
  if (!pilot || !pilot.enforce_pickup_zones || !pickup) return null;
  const allowed = pickupAllowed(pilot, pickup);
  const zone = zoneAt(pilot.zones, pickup);
  const points = pilot.pickup_points.filter((p) => !zone || p.zone_id === zone.id);
  if (allowed && points.length === 0) return null;
  return (
    <div className={allowed ? 'rounded-2xl bg-jade-500/10 px-3 py-2 text-xs' : 'rounded-2xl bg-amber-400/15 px-3 py-2 text-xs text-amber-900 dark:text-amber-100'} role={allowed ? undefined : 'alert'}>
      {!allowed && (
        <p className="font-semibold">
          {t(
            `Rintis: penumpang hanya boleh diambil di ${zoneList(pilot.zones, 'ms')}. Destinasi boleh di mana-mana.`,
            `Pilot: pickups only at ${zoneList(pilot.zones, 'en')}. You can go anywhere.`,
          )}
        </p>
      )}
      {points.length > 0 && (
        <>
          <p className={allowed ? 'font-semibold' : 'mt-1.5'}>{t('Titik ambil dicadangkan:', 'Suggested pickup points:')}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {points.map((p) => (
              <button key={p.id} type="button" onClick={() => onPick(p)} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-semibold shadow-sm dark:bg-ink-800" title={(lang === 'en' ? p.note_en : p.note_ms) ?? undefined}>
                <MapPin className="size-3 text-jade-600" /> {lang === 'en' ? p.name_en : p.name_ms}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
