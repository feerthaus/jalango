import 'mapbox-gl/dist/mapbox-gl.css';
import mapboxgl from 'mapbox-gl';
import { AlertTriangle, Check, Loader2, Power, RefreshCw, Send } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useTheme } from '@/contexts/ThemeContext';
import { cn } from '@/lib/cn';
import { env, features } from '@/lib/config';
import { styleFor } from '@/lib/mapStyles';
import { assignTrip, fetchIncidents, fetchRideLive, forceDriverOffline, handleIncident, type RideIncident, type RideLive } from '@/services/ridePilotService';

if (env.mapboxToken) mapboxgl.accessToken = env.mapboxToken;

const ago = (iso: string | null) => {
  if (!iso) return '–';
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  return s < 90 ? `${s} s lalu` : `${Math.round(s / 60)} min lalu`;
};
const STATUS: Record<string, string> = { requested: 'Mencari pemandu', accepted: 'Pemandu dalam perjalanan', arrived: 'Pemandu tiba', in_trip: 'Dalam perjalanan' };
const KIND: Record<RideIncident['kind'], string> = { sos: 'SOS', safety: 'Tidak selamat', harassment: 'Gangguan', accident: 'Kemalangan', vehicle: 'Kenderaan', payment: 'Bayaran', other: 'Lain-lain' };

/** Admin → Ride rintis → Operasi (R6): online drivers and open bookings, live (every 10 s). */
export function RideOpsPanel() {
  const [data, setData] = useState<RideLive | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pick, setPick] = useState<Record<string, string>>({});
  const load = useCallback(() => {
    fetchRideLive()
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
    const id = window.setInterval(load, 10_000);
    return () => window.clearInterval(id);
  }, [load]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal.');
    } finally {
      setBusy(null);
    }
  };

  if (!data) return error ? <p role="alert" className="text-sm text-red-600">{error}</p> : <Loader2 className="mx-auto size-6 animate-spin text-ink-400" />;
  const free = data.drivers.filter((d) => !d.busy && d.application_id);
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <span>
          Online: <b>{data.drivers.length}</b> (bebas {data.drivers.filter((d) => !d.busy).length}) · Tempahan terbuka: <b>{data.trips.length}</b>
          {data.incidents_open > 0 && <span className="ml-2 font-bold text-red-600">· {data.incidents_open} insiden terbuka</span>}
        </span>
        <Button variant="ghost" className="ml-auto px-2 py-1 text-xs" onClick={load}>
          <RefreshCw className="size-3.5" /> Muat semula
        </Button>
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <OpsMap data={data} />
      <section className="space-y-2">
        <h3 className="font-bold">Tempahan terbuka</h3>
        {data.trips.length === 0 ? (
          <p className="text-sm text-ink-500">Tiada tempahan terbuka.</p>
        ) : (
          <ul className="space-y-2">
            {data.trips.map((tr) => (
              <li key={tr.id} className="rounded-2xl bg-white p-3 text-sm shadow-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
                <p className="font-semibold">
                  {tr.pickup_name ?? 'Titik ambil'} → {tr.dest_name ?? '–'}
                </p>
                <p className="text-xs text-ink-500">
                  {STATUS[tr.status]} · {tr.category ?? '–'} · {tr.fare != null ? `RM${Number(tr.fare).toFixed(2)}` : '–'} · {ago(tr.created_at)}
                  {tr.driver_name && ` · Pemandu: ${tr.driver_name} (${tr.driver_plate ?? ''})`}
                  {tr.status === 'requested' && tr.offered_to && ` · Ditawarkan kepada ${tr.offered_to}`}
                </p>
                {tr.status === 'requested' && (
                  <div className="mt-2 flex gap-2">
                    <select value={pick[tr.id] ?? ''} onChange={(e) => setPick({ ...pick, [tr.id]: e.target.value })} aria-label="Pilih pemandu" className="min-w-0 flex-1 rounded-xl bg-ink-100 px-2 py-1.5 text-sm dark:bg-ink-800">
                      <option value="">Tawarkan kepada pemandu…</option>
                      {free.map((d) => (
                        <option key={d.application_id!} value={d.application_id!}>
                          {d.name} · {d.plate}
                        </option>
                      ))}
                    </select>
                    <Button className="px-2 text-xs" disabled={!pick[tr.id] || busy !== null} onClick={() => void run(tr.id, () => assignTrip(tr.id, pick[tr.id]))}>
                      {busy === tr.id ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Tawar
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-[11px] text-ink-500">"Tawar" menghantar tempahan kepada pemandu itu selama 60 saat; pemandu masih perlu menerima.</p>
      </section>
      <section className="space-y-2">
        <h3 className="font-bold">Pemandu online</h3>
        {data.drivers.length === 0 ? (
          <p className="text-sm text-ink-500">Tiada pemandu online.</p>
        ) : (
          <ul className="space-y-1">
            {data.drivers.map((d, i) => (
              <li key={d.application_id ?? `demo-${i}`} className="flex items-center gap-2 rounded-xl bg-white p-2 text-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
                <span className={cn('size-2.5 shrink-0 rounded-full', d.busy ? 'bg-amber-500' : 'bg-jade-500')} />
                <span className="min-w-0 flex-1">
                  <b>{d.name}</b> · {d.plate} {!d.approved && <span className="text-xs text-amber-600">(demo/belum lulus)</span>}
                  <span className="block text-xs text-ink-500">
                    {d.busy ? 'Dalam perjalanan' : 'Bebas'} · lokasi {ago(d.position_at)}
                    {d.phone && (
                      <>
                        {' · '}
                        <a className="text-sky-600" href={`https://wa.me/${d.phone.replace(/^\+/, '')}`} target="_blank" rel="noreferrer">
                          +{d.phone.replace(/^\+/, '')}
                        </a>
                      </>
                    )}
                  </span>
                </span>
                {d.application_id && (
                  <Button variant="ghost" className="px-2 text-xs" disabled={busy !== null} onClick={() => window.confirm(`Paksa ${d.name} offline?`) && void run(`off-${d.application_id}`, () => forceDriverOffline(d.application_id!))}>
                    <Power className="size-3.5" /> Offline
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function OpsMap({ data }: { data: RideLive }) {
  const { theme } = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const markers = useRef<mapboxgl.Marker[]>([]);
  useEffect(() => {
    if (!box.current || !env.mapboxToken) return;
    map.current = new mapboxgl.Map({ container: box.current, style: styleFor(theme, features.mapboxTiles), center: [101.69, 2.85], zoom: 9.3, attributionControl: false });
    return () => {
      map.current?.remove();
      map.current = null;
    };
    // created once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markers.current.forEach((x) => x.remove());
    markers.current = [];
    const dot = (color: string, title: string) => {
      const el = document.createElement('div');
      el.style.cssText = `width:14px;height:14px;border-radius:9999px;background:${color};border:2px solid white;box-shadow:0 1px 3px rgba(0,0,0,.4)`;
      el.title = title;
      return el;
    };
    for (const d of data.drivers) {
      if (d.lat == null || d.lng == null) continue;
      markers.current.push(new mapboxgl.Marker({ element: dot(d.busy ? '#f59e0b' : '#10b981', `${d.name} · ${d.plate}`) }).setLngLat([d.lng, d.lat]).addTo(m));
    }
    for (const tr of data.trips) {
      if (tr.status !== 'requested') continue;
      markers.current.push(new mapboxgl.Marker({ color: '#ef4444' }).setLngLat([tr.pickup_lng, tr.pickup_lat]).addTo(m));
    }
  }, [data]);
  if (!env.mapboxToken) return <p className="text-xs text-ink-500">Peta tidak tersedia (tiada token Mapbox).</p>;
  return (
    <div>
      <div ref={box} className="h-64 w-full overflow-hidden rounded-2xl ring-1 ring-ink-200 dark:ring-ink-800" />
      <p className="mt-1 text-[11px] text-ink-500">Hijau: pemandu bebas · Kuning: dalam perjalanan · Merah: tempahan menunggu pemandu</p>
    </div>
  );
}

/** Admin → Ride rintis → Insiden (R5): SOS and safety reports, newest open first. */
export function RideIncidentsPanel() {
  const [items, setItems] = useState<RideIncident[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    fetchIncidents()
      .then(setItems)
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!items) return <Loader2 className="mx-auto size-6 animate-spin text-ink-400" />;
  if (items.length === 0) return <EmptyState icon={Check} title="Tiada insiden">SOS dan laporan keselamatan JalanGo Ride akan muncul di sini.</EmptyState>;
  return (
    <ul className="space-y-2">
      {items.map((i) => (
        <li key={i.id} className={cn('rounded-2xl p-3 text-sm shadow-sm ring-1', i.status === 'open' ? (i.kind === 'sos' ? 'bg-red-500/10 ring-red-500/40' : 'bg-white ring-ink-200 dark:bg-ink-900 dark:ring-ink-800') : 'bg-ink-100 opacity-70 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800')}>
          <p className="flex items-center gap-2 font-bold">
            {i.kind === 'sos' && <AlertTriangle className="size-4 text-red-600" />} {KIND[i.kind]} · oleh {i.reporter_role === 'passenger' ? 'penumpang' : 'pemandu'}
            <span className="ml-auto text-xs font-normal text-ink-500">{new Date(i.created_at).toLocaleString('ms-MY', { dateStyle: 'short', timeStyle: 'short' })}</span>
          </p>
          {i.note && <p className="mt-1">“{i.note}”</p>}
          <p className="mt-1 text-xs text-ink-500">
            {i.pickup_name ?? '–'} → {i.dest_name ?? '–'} · {i.vehicle ?? '–'} {i.plate ?? ''}
            {i.driver_name && ` · Pemandu: ${i.driver_name}`}
            {i.driver_phone && (
              <>
                {' · '}
                <a className="text-sky-600" href={`https://wa.me/${i.driver_phone.replace(/^\+/, '')}`} target="_blank" rel="noreferrer">
                  +{i.driver_phone.replace(/^\+/, '')}
                </a>
              </>
            )}
            {i.latitude != null && i.longitude != null && (
              <>
                {' · '}
                <a className="text-sky-600" href={`https://www.google.com/maps?q=${i.latitude},${i.longitude}`} target="_blank" rel="noreferrer">
                  Lokasi
                </a>
              </>
            )}
          </p>
          {i.status === 'handled' ? (
            <p className="mt-1 text-xs">✓ Diselesaikan: {i.admin_note}</p>
          ) : (
            <div className="mt-2 flex gap-2">
              <input value={notes[i.id] ?? ''} onChange={(e) => setNotes({ ...notes, [i.id]: e.target.value })} placeholder="Tindakan diambil (wajib)" aria-label="Tindakan diambil" className="min-w-0 flex-1 rounded-xl bg-white px-2 py-1.5 text-sm dark:bg-ink-800" />
              <Button
                className="px-2 text-xs"
                disabled={!notes[i.id]?.trim() || busy !== null}
                onClick={() => {
                  setBusy(i.id);
                  void handleIncident(i.id, notes[i.id])
                    .then(load)
                    .catch((e: Error) => setError(e.message))
                    .finally(() => setBusy(null));
                }}
              >
                {busy === i.id ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Selesai
              </Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
