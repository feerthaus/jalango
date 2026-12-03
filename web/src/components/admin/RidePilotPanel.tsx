import { Ban, Check, FileText, HelpCircle, Loader2, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { cn } from '@/lib/cn';
import { DRIVER_DOC_LABEL, DRIVER_STATUS_LABEL } from '@/lib/driverPilotLabels';
import {
  deletePickupPoint,
  driverDocUrls,
  expiredFields,
  fetchAdminPilot,
  fetchApplicationsForReview,
  fetchCommissions,
  settleCommission,
  type DriverCommission,
  missingDriverDocs,
  reviewDriver,
  savePickupPoint,
  saveZone,
  setPilotSettings,
  type AdminPilot,
  type ApplicationWithDocs,
  type DriverStatus,
} from '@/services/ridePilotService';
import { parseLatLng, polygonToText, textToPolygon } from '@/utils/pilotZones';
import { namesMatch } from '@/utils/duitnow';
import { QrImage } from '@/components/payments/QrImage';
import { RideIncidentsPanel, RideOpsPanel } from './RideOpsPanel';

const ORDER: DriverStatus[] = ['pending', 'needs_info', 'approved', 'suspended', 'rejected'];
const fmt = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '–');
const EXPIRY_LABEL = { licence_expires_on: 'Lesen memandu', psv_expires_on: 'PSV', evp_expires_on: 'EVP', insurance_expires_on: 'Insurans', puspakom_expires_on: 'PUSPAKOM' } as const;

/** Admin → Ride rintis: pilot settings, zones and pickup points (R1), and driver applications (R2). */
export function RidePilotPanel() {
  const [section, setSection] = useState<'ops' | 'incidents' | 'drivers' | 'commission' | 'zones'>('ops');
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        {(['ops', 'incidents', 'drivers', 'commission', 'zones'] as const).map((s) => (
          <button key={s} type="button" onClick={() => setSection(s)} aria-pressed={section === s} className={cn('rounded-full px-3 py-1 text-xs font-semibold', section === s ? 'bg-ink-900 text-white dark:bg-white dark:text-ink-900' : 'bg-ink-100 dark:bg-ink-800')}>
            {s === 'ops' ? 'Operasi' : s === 'incidents' ? 'Insiden' : s === 'drivers' ? 'Pemandu' : s === 'commission' ? 'Komisen' : 'Zon & tetapan'}
          </button>
        ))}
      </div>
      {section === 'ops' ? <RideOpsPanel /> : section === 'incidents' ? <RideIncidentsPanel /> : section === 'drivers' ? <DriverReview /> : section === 'commission' ? <Commissions /> : <ZonesAndSettings />}
    </>
  );
}

/* ─── R2: drivers ─── */
function DriverReview() {
  const [items, setItems] = useState<ApplicationWithDocs[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<'todo' | 'all'>('todo');
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    fetchApplicationsForReview()
      .then(async (list) => {
        setItems(list);
        setUrls(await driverDocUrls(list.flatMap((a) => a.documents.map((d) => d.path))));
      })
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  const shown = useMemo(() => (items ?? []).filter((a) => filter === 'all' || a.status === 'pending').sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)), [items, filter]);
  const approved = (items ?? []).filter((a) => a.status === 'approved').length;

  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!items) return <Loader2 className="mx-auto size-6 animate-spin text-ink-400" />;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(['todo', 'all'] as const).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f} className={cn('rounded-full px-3 py-1 text-xs font-semibold', filter === f ? 'bg-ink-900 text-white dark:bg-white dark:text-ink-900' : 'bg-ink-100 dark:bg-ink-800')}>
            {f === 'todo' ? `Perlu semakan (${items.filter((a) => a.status === 'pending').length})` : `Semua (${items.length})`}
          </button>
        ))}
        <span className="text-xs text-ink-500">Diluluskan: {approved}</span>
        <Button variant="ghost" className="ml-auto px-2 py-1 text-xs" onClick={load}>
          <RefreshCw className="size-3.5" /> Muat semula
        </Button>
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={Check} title="Tiada permohonan untuk disemak">Permohonan pemandu dari /pemandu akan muncul di sini.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {shown.map((a) => (
            <DriverCard key={a.id} a={a} urls={urls} onDone={load} />
          ))}
        </ul>
      )}
    </>
  );
}

function DriverCard({ a, urls, onDone }: { a: ApplicationWithDocs; urls: Record<string, string>; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const missing = missingDriverDocs(a.documents);
  const expired = expiredFields(a);
  const s = DRIVER_STATUS_LABEL[a.status];
  const decide = async (d: 'approved' | 'needs_info' | 'rejected' | 'suspended') => {
    if (d !== 'approved' && !note.trim()) return setError('Tulis sebab/nota untuk pemandu dahulu.');
    setBusy(true);
    setError(null);
    try {
      await reviewDriver(a.id, d, note.trim() || undefined);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-bold">{a.full_name}</p>
          <p className="text-xs text-ink-500">
            {a.vehicle_model} ({a.vehicle_year}) · {a.plate} · {a.category_code} · {a.home_area}
          </p>
        </div>
        <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold', s.tone)}>{s.text.ms}</span>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        <dt className="text-ink-500">Telefon</dt>
        <dd>
          <a className="text-sky-600" href={`https://wa.me/${a.phone.replace(/^\+/, '')}`} target="_blank" rel="noreferrer">
            +{a.phone.replace(/^\+/, '')}
          </a>
        </dd>
        {(Object.keys(EXPIRY_LABEL) as (keyof typeof EXPIRY_LABEL)[]).map((k) => (
          <div key={k} className="contents">
            <dt className="text-ink-500">{EXPIRY_LABEL[k]} tamat</dt>
            <dd className={cn(expired.includes(k) && 'font-semibold text-red-600')}>{fmt(a[k])}</dd>
          </div>
        ))}
        <dt className="text-ink-500">Didaftar / dikemas kini</dt>
        <dd>
          {fmt(a.created_at)} / {fmt(a.updated_at)}
        </dd>
      </dl>
      {expired.length > 0 && <p className="mt-2 text-xs font-semibold text-red-600">⚠ Sudah tamat: {expired.map((k) => EXPIRY_LABEL[k]).join(', ')}</p>}
      {missing.length > 0 && <p className="mt-2 text-xs font-semibold text-amber-600">Dokumen belum ada: {missing.map((k) => DRIVER_DOC_LABEL[k].ms).join('; ')}</p>}
      <ul className="mt-2 space-y-1">
        {a.documents.map((d) => (
          <li key={d.id} className="flex items-center gap-1.5 text-xs">
            <FileText className="size-3.5 shrink-0 text-ink-400" />
            {urls[d.path] ? (
              <a href={urls[d.path]} target="_blank" rel="noreferrer" className="text-sky-600 underline">
                {DRIVER_DOC_LABEL[d.kind].ms}
              </a>
            ) : (
              DRIVER_DOC_LABEL[d.kind].ms
            )}
          </li>
        ))}
      </ul>
      <div className="mt-2 space-y-2 rounded-lg bg-ink-100 p-2 text-xs dark:bg-ink-800">
        {[
          { label: 'Bank', payload: a.duitnow_payload, name: a.duitnow_name },
          { label: 'e-Wallet', payload: a.ewallet_payload, name: a.ewallet_name },
        ]
          .filter((q) => q.payload)
          .map((q) => (
            <div key={q.label} className="flex items-center gap-2">
              <QrImage text={q.payload!} alt={`DuitNow QR ${q.label} ${q.name ?? ''}`} className="size-16 shrink-0 rounded bg-white p-1" />
              <span>
                DuitNow ({q.label}): <b>{q.name}</b>
                {q.name && !namesMatch(q.name, a.full_name) && <span className="block font-semibold text-amber-600">⚠ Nama akaun berbeza dengan nama pemandu</span>}
              </span>
            </div>
          ))}
        {!a.duitnow_payload && !a.ewallet_payload && <span className="font-semibold text-amber-600">Belum ada DuitNow QR (wajib sebelum Lulus)</span>}
      </div>
      <p className="mt-2 rounded-lg bg-amber-400/15 p-2 text-[11px] text-amber-900 dark:text-amber-100">
        Semak: nama sama dengan IC, lesen PSV dan permit EVP sah (portal JPJ/APAD), plat sama dengan geran, insurans meliputi e-hailing.
      </p>
      {a.review_note && <p className="mt-2 rounded-lg bg-ink-100 p-2 text-xs dark:bg-ink-800">Nota terakhir: {a.review_note}</p>}
      <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder="Nota untuk pemandu (wajib untuk Minta maklumat / Tolak / Gantung)" aria-label="Nota untuk pemandu" className="mt-3 w-full resize-none rounded-xl bg-ink-100 px-3 py-2 text-sm dark:bg-ink-800" />
      {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Button className="px-2 text-xs" disabled={busy || a.status === 'approved' || missing.length > 0 || expired.length > 0 || (!a.duitnow_payload && !a.ewallet_payload)} onClick={() => void decide('approved')}>
          <Check className="size-4" /> Lulus
        </Button>
        <Button variant="secondary" className="px-2 text-xs" disabled={busy} onClick={() => void decide('needs_info')}>
          <HelpCircle className="size-4" /> Minta maklumat
        </Button>
        <Button variant="danger" className="px-2 text-xs" disabled={busy || a.status === 'rejected'} onClick={() => void decide('rejected')}>
          <X className="size-4" /> Tolak
        </Button>
        <Button variant="danger" className="px-2 text-xs" disabled={busy || a.status === 'suspended'} onClick={() => void decide('suspended')}>
          <Ban className="size-4" /> Gantung
        </Button>
      </div>
    </li>
  );
}

/* ─── R4: commission owed by drivers ─── */
function Commissions() {
  const [items, setItems] = useState<DriverCommission[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    fetchCommissions()
      .then(setItems)
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  const settle = async (c: DriverCommission) => {
    if (!window.confirm(`Tanda RM${Number(c.owed).toFixed(2)} daripada ${c.full_name} sebagai dijelaskan? Semak penyata bank syarikat dahulu.`)) return;
    setBusy(c.application_id);
    try {
      await settleCommission(c.application_id, 'DuitNow');
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal.');
    } finally {
      setBusy(null);
    }
  };
  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!items) return <Loader2 className="mx-auto size-6 animate-spin text-ink-400" />;
  const total = items.reduce((s, c) => s + Number(c.owed), 0);
  return (
    <div className="space-y-2">
      <p className="text-sm">
        Komisen belum dijelaskan: <b>RM{total.toFixed(2)}</b>. Pemandu bayar setiap Isnin ke DuitNow QR syarikat dengan no. plat sebagai rujukan; padankan no. plat dan jumlah dalam penyata bank, kemudian tekan "Tanda dijelaskan".
      </p>
      {items.length === 0 ? (
        <EmptyState icon={Check} title="Tiada komisen">Komisen muncul selepas pemandu menanda tambang diterima.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {items.map((c) => (
            <li key={c.application_id} className="flex items-center gap-2 rounded-2xl bg-white p-3 text-sm shadow-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
              <span className="min-w-0 flex-1">
                <b>{c.full_name}</b> · {c.plate}
                <span className="block text-xs text-ink-500">
                  Belum dijelaskan: RM{Number(c.owed).toFixed(2)} ({c.owed_trips} perjalanan) · Jumlah tambang: RM{Number(c.gross).toFixed(2)}
                  {c.last_settled_at && ` · Terakhir: ${fmt(c.last_settled_at)}`}
                </span>
              </span>
              <Button className="px-2 text-xs" disabled={busy !== null || Number(c.owed) <= 0} onClick={() => void settle(c)}>
                {busy === c.application_id ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Tanda dijelaskan
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ─── R1: zones, pickup points, settings ─── */
function ZonesAndSettings() {
  const [data, setData] = useState<AdminPilot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    fetchAdminPilot()
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!data) return <Loader2 className="mx-auto size-6 animate-spin text-ink-400" />;
  return (
    <div className="space-y-4">
      <Settings data={data} onDone={load} />
      <section className="space-y-2">
        <h3 className="font-bold">Zon pickup</h3>
        <p className="text-xs text-ink-500">Penumpang hanya boleh diambil dalam zon aktif (jika "Hadkan pickup" hidup). Destinasi boleh di mana-mana. Satu bucu sebaris: "lat, lng" (boleh salin dari Google Maps).</p>
        {data.zones.map((z) => (
          <ZoneEditor key={z.id} zone={z} onDone={load} />
        ))}
      </section>
      <PickupPoints data={data} onDone={load} />
    </div>
  );
}

function Settings({ data, onDone }: { data: AdminPilot; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [max, setMax] = useState(String(data.max_drivers));
  const [confirmLive, setConfirmLive] = useState('');
  const run = async (p: Parameters<typeof setPilotSettings>[0]) => {
    setBusy(true);
    setError(null);
    try {
      await setPilotSettings(p);
      setConfirmLive('');
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
      <h3 className="font-bold">Tetapan rintis</h3>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-jade-600" checked={data.enforce_pickup_zones} disabled={busy} onChange={(e) => void run({ enforce: e.target.checked })} />
        Hadkan pickup kepada zon (KLIA, KLIA2, Cyberjaya, Putrajaya)
      </label>
      <div className="flex items-end gap-2 text-sm">
        <label className="block">
          Had pemandu diluluskan
          <input className="mt-1 w-24 rounded-xl bg-ink-100 px-3 py-2 text-base dark:bg-ink-800" type="number" min={1} max={500} value={max} onChange={(e) => setMax(e.target.value)} />
        </label>
        <Button variant="secondary" className="text-xs" disabled={busy || Number(max) === data.max_drivers || !(Number(max) >= 1)} onClick={() => void run({ max: Number(max) })}>
          Simpan
        </Button>
        <span className="pb-2 text-xs text-ink-500">
          Diluluskan sekarang: {data.approved_drivers}/{data.max_drivers}
        </span>
      </div>
      <div className={cn('rounded-xl p-3 text-sm', data.live ? 'bg-jade-500/15' : 'bg-amber-400/15')}>
        <p className="font-bold">{data.live ? 'LIVE: hanya pemandu diluluskan boleh online' : 'Belum live (demo)'}</p>
        {data.live ? (
          <Button variant="danger" className="mt-2 text-xs" disabled={busy} onClick={() => void run({ live: false })}>
            Matikan live
          </Button>
        ) : (
          <>
            <p className="mt-1 text-xs">Hidupkan hanya selepas lesen pengantaraan e-hailing APAD diperoleh. Bila live, pemandu yang belum diluluskan terus offline dan tidak boleh online. Taip LESEN APAD untuk sahkan.</p>
            <div className="mt-2 flex gap-2">
              <input value={confirmLive} onChange={(e) => setConfirmLive(e.target.value)} aria-label="Pengesahan live" className="w-40 rounded-xl bg-white px-3 py-2 text-base dark:bg-ink-800" />
              <Button className="text-xs" disabled={busy || confirmLive.trim().toUpperCase() !== 'LESEN APAD'} onClick={() => void run({ live: true })}>
                Hidupkan live
              </Button>
            </div>
          </>
        )}
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </section>
  );
}

function ZoneEditor({ zone, onDone }: { zone: AdminPilot['zones'][number]; onDone: () => void }) {
  const [text, setText] = useState(() => polygonToText(zone.polygon));
  const [active, setActive] = useState(zone.active);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const save = async () => {
    const polygon = textToPolygon(text);
    if (!polygon) return setMsg('Semak bucu: sekurang-kurangnya 3 baris "lat, lng" dalam Malaysia.');
    setBusy(true);
    setMsg(null);
    try {
      await saveZone({ id: zone.id, name_ms: zone.name_ms, name_en: zone.name_en, polygon, active, sort: zone.sort });
      setMsg('Disimpan.');
      onDone();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Gagal.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
      <summary className="cursor-pointer text-sm font-semibold">
        {zone.name_ms} {!zone.active && <span className="text-xs text-ink-500">(tidak aktif)</span>}
      </summary>
      <label className="mt-2 flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-jade-600" checked={active} onChange={(e) => setActive(e.target.checked)} /> Aktif
      </label>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} aria-label={`Bucu zon ${zone.name_ms}`} className="mt-2 w-full rounded-xl bg-ink-100 px-3 py-2 font-mono text-xs dark:bg-ink-800" />
      <div className="mt-2 flex items-center gap-2">
        <Button variant="secondary" className="text-xs" disabled={busy} onClick={() => void save()}>
          <Save className="size-3.5" /> Simpan zon
        </Button>
        {msg && <span className="text-xs text-ink-500">{msg}</span>}
      </div>
    </details>
  );
}

function PickupPoints({ data, onDone }: { data: AdminPilot; onDone: () => void }) {
  const blank = { id: null as string | null, zone_id: data.zones[0]?.id ?? 'klia', name_ms: '', name_en: '', note_ms: '', note_en: '', at: '', active: true, sort: 0 };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const zoneName = (id: string) => data.zones.find((z) => z.id === id)?.name_ms ?? id;
  const save = async () => {
    const at = parseLatLng(f.at);
    if (!f.name_ms.trim() || !at) return setError('Isi nama dan lokasi "lat, lng".');
    setBusy(true);
    setError(null);
    try {
      await savePickupPoint({ id: f.id, zone_id: f.zone_id, name_ms: f.name_ms, name_en: f.name_en || f.name_ms, note_ms: f.note_ms, note_en: f.note_en, lat: at.lat, lng: at.lng, active: f.active, sort: f.sort });
      setF(blank);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal.');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    setBusy(true);
    try {
      await deletePickupPoint(id);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal.');
    } finally {
      setBusy(false);
    }
  };
  const input = 'w-full rounded-xl bg-ink-100 px-3 py-2 text-base dark:bg-ink-800';
  return (
    <section className="space-y-2">
      <h3 className="font-bold">Titik ambil</h3>
      <p className="text-xs text-ink-500">Tempat ambil yang dicadangkan kepada penumpang dalam zon, contohnya lorong e-hailing di KLIA/KLIA2. Sahkan lokasi sebenar di tapak sebelum menambah.</p>
      {data.pickup_points.length === 0 ? (
        <p className="text-sm text-ink-500">Belum ada titik ambil.</p>
      ) : (
        <ul className="space-y-1">
          {data.pickup_points.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-xl bg-white p-2 text-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
              <span className="min-w-0 flex-1">
                <b>{p.name_ms}</b> · {zoneName(p.zone_id)} {!p.active && '(tidak aktif)'}
                <span className="block text-xs text-ink-500">
                  {p.latitude.toFixed(5)}, {p.longitude.toFixed(5)}
                  {p.note_ms ? ` · ${p.note_ms}` : ''}
                </span>
              </span>
              <Button
                variant="ghost"
                className="px-2 text-xs"
                onClick={() => setF({ id: p.id, zone_id: p.zone_id, name_ms: p.name_ms, name_en: p.name_en, note_ms: p.note_ms ?? '', note_en: p.note_en ?? '', at: `${p.latitude}, ${p.longitude}`, active: p.active, sort: p.sort })}
              >
                Ubah
              </Button>
              <Button variant="ghost" className="px-2 text-xs" disabled={busy} onClick={() => void remove(p.id)} aria-label={`Padam ${p.name_ms}`}>
                <Trash2 className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-2 rounded-2xl bg-white p-3 ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
        <p className="text-sm font-semibold">{f.id ? 'Ubah titik ambil' : 'Tambah titik ambil'}</p>
        <select className={input} value={f.zone_id} onChange={(e) => setF({ ...f, zone_id: e.target.value })} aria-label="Zon">
          {data.zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.name_ms}
            </option>
          ))}
        </select>
        <input className={input} placeholder="Nama (BM), cth. Lorong e-hailing Aras 1" value={f.name_ms} onChange={(e) => setF({ ...f, name_ms: e.target.value })} aria-label="Nama BM" />
        <input className={input} placeholder="Nama (EN)" value={f.name_en} onChange={(e) => setF({ ...f, name_en: e.target.value })} aria-label="Nama EN" />
        <input className={input} placeholder="Nota (BM), cth. Ikut papan tanda e-hailing" value={f.note_ms} onChange={(e) => setF({ ...f, note_ms: e.target.value })} aria-label="Nota BM" />
        <input className={input} placeholder="Nota (EN)" value={f.note_en} onChange={(e) => setF({ ...f, note_en: e.target.value })} aria-label="Nota EN" />
        <input className={input} placeholder="lat, lng" value={f.at} onChange={(e) => setF({ ...f, at: e.target.value })} aria-label="Lokasi" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-jade-600" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Aktif
        </label>
        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
        <div className="flex gap-2">
          <Button className="text-xs" disabled={busy} onClick={() => void save()}>
            <Plus className="size-3.5" /> {f.id ? 'Simpan' : 'Tambah'}
          </Button>
          {f.id && (
            <Button variant="ghost" className="text-xs" onClick={() => setF(blank)}>
              Batal
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
