import { Eye, EyeOff, Loader2, MapPinned, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { AREA_KIND_LABEL, AREA_KINDS } from '@/lib/areaAlertKinds';
import { createAreaAlert, deleteAreaAlert, fetchAllAreaAlerts, updateAreaAlert, type AreaAlertInput } from '@/services/areaAlertsService';
import { placeFromLink } from '@/services/geocodingService';
import type { AreaAlert, AreaAlertKind } from '@/types';

const today = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);

const EMPTY = {
  kind: 'blackspot' as AreaAlertKind,
  title_ms: '',
  title_en: '',
  where: '',
  radius_km: '2',
  source_name: '',
  source_url: '',
  source_date: today(),
  incidents: '1',
  fatal: '0',
  valid_until: '',
  note: '',
};

/** "3.3301, 101.8512" → coordinates, without a network call. */
function parseLatLng(s: string): { lat: number; lng: number } | null {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(s);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return lat > 0.8 && lat < 7.5 && lng > 99.5 && lng < 119.5 ? { lat, lng } : null;
}

/**
 * Admin → Peringatan. Approximate risky areas from public sources (police,
 * JKR, news, official posts): every alert needs its source and date, and is
 * shown to users as approximate. Users confirm or deny; many "Tidak" votes
 * hide an alert until it is shown again here.
 */
export function AreaAlertsPanel() {
  const [alerts, setAlerts] = useState<AreaAlert[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    fetchAllAreaAlerts().then(setAlerts, (e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    setError(null);
    setSaving(true);
    try {
      let at = parseLatLng(form.where);
      if (!at && form.where.trim()) {
        const p = await placeFromLink(form.where);
        if (p) at = p.coordinates;
      }
      if (!at) throw new Error('Lokasi tidak sah. Tampal "lat, lng" (contoh 3.3301, 101.8512) atau pautan Google Maps.');
      if (form.title_ms.trim().length < 3) throw new Error('Tajuk BM diperlukan.');
      if (form.source_name.trim().length < 2) throw new Error('Sumber diperlukan (contoh: PDRM Pahang melalui Berita Harian).');
      if (form.source_url && !form.source_url.startsWith('https://')) throw new Error('Pautan sumber mesti bermula dengan https://');
      const input: AreaAlertInput = {
        kind: form.kind,
        title_ms: form.title_ms.trim(),
        title_en: form.title_en.trim() || null,
        note: form.note.trim() || null,
        latitude: at.lat,
        longitude: at.lng,
        radius_m: Math.round(Math.min(20, Math.max(0.1, Number(form.radius_km) || 2)) * 1000),
        source_name: form.source_name.trim(),
        source_url: form.source_url.trim() || null,
        source_date: form.source_date,
        incidents: Math.max(1, Math.round(Number(form.incidents) || 1)),
        fatal: Math.max(0, Math.round(Number(form.fatal) || 0)),
        valid_until: form.valid_until ? new Date(`${form.valid_until}T23:59:59+08:00`).toISOString() : null,
      };
      await createAreaAlert(input);
      setForm({ ...EMPTY, source_name: form.source_name, source_url: form.source_url, source_date: form.source_date });
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const act = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    setError(null);
    try {
      await fn();
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const input = 'w-full rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-ink-900/10 dark:bg-ink-800 dark:ring-white/10';
  const now = Date.now();

  return (
    <div className="space-y-4">
      <section className="space-y-2 rounded-2xl bg-white/60 p-3 ring-1 ring-ink-900/5 dark:bg-ink-900/40 dark:ring-white/10">
        <h3 className="flex items-center gap-2 font-bold">
          <Plus className="size-4" /> Tambah peringatan kawasan
        </h3>
        <p className="text-xs text-ink-500">
          Hanya daripada sumber awam (polis, JKR, PLUS, bomba, akhbar). Jangan masukkan nama mangsa, nombor plat atau gambar. Pengguna nampak ini sebagai lokasi anggaran, bersama sumber dan tarikh.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs">
            Jenis
            <select className={input} value={form.kind} onChange={set('kind')}>
              {AREA_KINDS.map((k) => (
                <option key={k} value={k}>
                  {AREA_KIND_LABEL[k].ms}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs">
            Lokasi (lat, lng atau pautan Google Maps)
            <input className={input} value={form.where} onChange={set('where')} placeholder="3.3301, 101.8512" />
          </label>
          <label className="text-xs">
            Tajuk (BM)
            <input className={input} value={form.title_ms} onChange={set('title_ms')} placeholder="Lebuhraya Karak, KM 30–40 arah Kuantan" />
          </label>
          <label className="text-xs">
            Tajuk (EN, pilihan)
            <input className={input} value={form.title_en} onChange={set('title_en')} placeholder="Karak Highway, KM 30–40 towards Kuantan" />
          </label>
          <label className="text-xs">
            Jejari (km, 0.1–20)
            <input className={input} type="number" min="0.1" max="20" step="0.1" value={form.radius_km} onChange={set('radius_km')} />
          </label>
          <label className="text-xs">
            Tamat (pilihan; kosong = sehingga disorok)
            <input className={input} type="date" value={form.valid_until} onChange={set('valid_until')} />
          </label>
          <label className="text-xs">
            Sumber
            <input className={input} value={form.source_name} onChange={set('source_name')} placeholder="PDRM Pahang melalui Berita Harian" />
          </label>
          <label className="text-xs">
            Pautan sumber (https://)
            <input className={input} value={form.source_url} onChange={set('source_url')} />
          </label>
          <label className="text-xs">
            Tarikh sumber
            <input className={input} type="date" value={form.source_date} onChange={set('source_date')} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs">
              Kejadian dilaporkan
              <input className={input} type="number" min="1" value={form.incidents} onChange={set('incidents')} />
            </label>
            <label className="text-xs">
              Maut
              <input className={input} type="number" min="0" value={form.fatal} onChange={set('fatal')} />
            </label>
          </div>
          <label className="text-xs sm:col-span-2">
            Nota (pilihan, ≤500)
            <input className={input} value={form.note} onChange={set('note')} maxLength={500} />
          </label>
        </div>
        <Button onClick={() => void save()} disabled={saving}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Simpan
        </Button>
      </section>

      {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">{error}</p>}

      <div className="flex items-center justify-between">
        <h3 className="font-bold">Semua peringatan ({alerts?.length ?? 0})</h3>
        <Button variant="secondary" onClick={load}>
          <RefreshCw className="size-4" /> Muat semula
        </Button>
      </div>

      {alerts === null ? (
        <Loader2 className="mx-auto size-6 animate-spin text-ink-400" />
      ) : alerts.length === 0 ? (
        <EmptyState icon={MapPinned} title="Belum ada peringatan kawasan" />
      ) : (
        <ul className="space-y-2">
          {alerts.map((a) => {
            const expired = Boolean(a.valid_until && Date.parse(a.valid_until) < now);
            return (
              <li key={a.id} className="rounded-2xl bg-white/60 p-3 text-sm ring-1 ring-ink-900/5 dark:bg-ink-900/40 dark:ring-white/10">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {AREA_KIND_LABEL[a.kind].ms} · {a.title_ms}
                    </p>
                    <p className="text-xs text-ink-500">
                      {a.latitude.toFixed(4)}, {a.longitude.toFixed(4)} · {(a.radius_m / 1000).toFixed(1)} km · {a.incidents} kejadian{a.fatal ? ` · ${a.fatal} maut` : ''} · {a.source_name} · {a.source_date}
                    </p>
                    <p className="text-xs">
                      {a.status === 'hidden' ? 'Disorok' : expired ? 'Tamat' : 'Aktif'} · Ya {a.confirm_count} · Tidak {a.deny_count}
                      {a.valid_until && ` · tamat ${a.valid_until.slice(0, 10)}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    title={a.status === 'hidden' ? 'Papar semula' : 'Sorok'}
                    disabled={busyId === a.id}
                    onClick={() => void act(a.id, () => updateAreaAlert(a.id, { status: a.status === 'hidden' ? 'active' : 'hidden' }))}
                    className="grid size-9 place-items-center rounded-full hover:bg-ink-500/10"
                  >
                    {a.status === 'hidden' ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                  </button>
                  <button
                    type="button"
                    title="Padam"
                    disabled={busyId === a.id}
                    onClick={() => {
                      if (window.confirm(`Padam "${a.title_ms}"?`)) void act(a.id, () => deleteAreaAlert(a.id));
                    }}
                    className="grid size-9 place-items-center rounded-full text-red-600 hover:bg-red-500/10"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
