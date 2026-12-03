import { ArrowLeft, CheckCircle2, FileText, Loader2, MapPin, QrCode, ShieldCheck, Trash2, Upload, Users } from 'lucide-react';
import { QrImage, readQrFromFile } from '@/components/payments/QrImage';
import { namesMatch, parseDuitNow } from '@/utils/duitnow';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { AuthForm } from '@/components/auth/AuthForm';
import { Wordmark } from '@/components/brand/LogoMark';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/contexts/AuthContext';
import { usePageMeta } from '@/hooks/usePageMeta';
import { useVoiceLang } from '@/hooks/useVoiceAlerts';
import { cn } from '@/lib/cn';
import { normalizePhone } from '@/lib/driverProfile';
import { DRIVER_DOC_LABEL, DRIVER_STATUS_LABEL, PILOT_ERROR } from '@/lib/driverPilotLabels';
import { useT } from '@/lib/i18n';
import { fetchCategories } from '@/services/rideDemoService';
import {
  deleteDriverDoc,
  driverDocUrls,
  expiredFields,
  fetchMyApplication,
  fetchPilotInfo,
  missingDriverDocs,
  OPTIONAL_DRIVER_DOCS,
  PilotError,
  REQUIRED_DRIVER_DOCS,
  saveApplication,
  saveDuitNow,
  uploadDriverDoc,
  withdrawApplication,
  type DriverApplication,
  type DriverApplicationInput,
  type DriverDocKind,
  type DriverDocument,
} from '@/services/ridePilotService';
import { zoneList, type PilotInfo } from '@/utils/pilotZones';
import type { VehicleCategory } from '@/utils/rideDemo';

const LANG_LABEL = { ms: 'BM', en: 'EN' } as const;
const EMPTY: DriverApplicationInput = {
  full_name: '', phone: '', home_area: '', category_code: 'sedan', vehicle_model: '', plate: '', vehicle_year: new Date().getFullYear() - 3,
  licence_expires_on: '', psv_expires_on: '', evp_expires_on: '', insurance_expires_on: '', puspakom_expires_on: null,
};

/**
 * /pemandu: apply to drive in the JalanGo Ride pilot (R2). Standalone page
 * (no map) so it loads fast from an ad. Nothing here books or pays anything.
 */
export function DriverApplyPage() {
  const [t, lang] = useT();
  const [, setLang] = useVoiceLang();
  usePageMeta({
    title: t('Daftar pemandu JalanGo Ride (rintis)', 'Drive with JalanGo Ride (pilot)'),
    description: t(
      'JalanGo Ride akan datang. Daftar minat sebagai pemandu rintis di KLIA, KLIA2, Cyberjaya dan Putrajaya. Tempat terhad, semua pemandu disemak.',
      'JalanGo Ride is coming. Apply as a pilot driver for KLIA, KLIA2, Cyberjaya and Putrajaya. Limited places, every driver is checked.',
    ),
    canonicalPath: '/pemandu',
  });
  const { user, loading } = useAuth();
  const [pilot, setPilot] = useState<PilotInfo | null>(null);
  const [app, setApp] = useState<DriverApplication | null>(null);
  const [docs, setDocs] = useState<DriverDocument[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchPilotInfo().then(setPilot).catch(() => setPilot(null));
  }, []);
  const load = useCallback(() => {
    if (!user) return;
    fetchMyApplication(user.id)
      .then((r) => {
        setApp(r.application);
        setDocs(r.docs);
      })
      .catch((e: unknown) => setError(e instanceof PilotError ? t(PILOT_ERROR[e.code]) : t(PILOT_ERROR.other)))
      .finally(() => setLoaded(true));
  }, [user, t]);
  useEffect(load, [load]);

  return (
    <div className="min-h-dvh overflow-y-auto bg-ink-50 dark:bg-ink-950">
      <header className="safe-top sticky top-0 z-10 border-b border-ink-200 bg-white/95 backdrop-blur dark:border-ink-800 dark:bg-ink-950/95">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <Link to="/home" aria-label={t('Kembali ke laman utama', 'Back to the homepage')} className="grid size-10 place-items-center rounded-xl hover:bg-ink-100 dark:hover:bg-ink-800">
            <ArrowLeft className="size-5" />
          </Link>
          <Wordmark className="flex-1" />
          <div role="radiogroup" aria-label={t('Bahasa', 'Language')} className="flex rounded-xl bg-ink-100 p-1 text-sm font-semibold dark:bg-ink-800">
            {(['ms', 'en'] as const).map((l) => (
              <button key={l} type="button" role="radio" aria-checked={lang === l} onClick={() => setLang(l)} className={cn('rounded-lg px-3 py-1', lang === l ? 'bg-white shadow-sm dark:bg-ink-600' : 'text-ink-500')}>
                {LANG_LABEL[l]}
              </button>
            ))}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-3 px-4 pb-16 pt-6">
        <Intro pilot={pilot} />
        {loading || (user && !loaded) ? (
          <Loader2 className="mx-auto mt-6 size-6 animate-spin text-ink-400" />
        ) : !user ? (
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
            <p className="mb-3 text-sm text-ink-600 dark:text-ink-300">{t('Log masuk untuk mendaftar sebagai pemandu rintis.', 'Sign in to apply as a pilot driver.')}</p>
            <AuthForm compact />
          </div>
        ) : (
          <>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            {app && <StatusCard app={app} docs={docs} />}
            <DetailsForm userId={user.id} app={app} onSaved={setApp} />
            {app && <Documents app={app} docs={docs} onChange={setDocs} />}
            {app && <DuitNowSection app={app} onSaved={setApp} />}
            {app && (
              <Withdraw
                app={app}
                docs={docs}
                onDone={() => {
                  setApp(null);
                  setDocs([]);
                }}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}

function Intro({ pilot }: { pilot: PilotInfo | null }) {
  const [t, lang] = useT();
  const zones = pilot?.zones.length ? zoneList(pilot.zones, lang) : 'KLIA, KLIA2, Cyberjaya dan Putrajaya';
  return (
    <section className="rounded-3xl bg-gradient-to-br from-jade-500/15 to-sky-500/10 p-5 ring-1 ring-jade-500/30">
      <p className="inline-block rounded-full bg-amber-400/25 px-2.5 py-0.5 text-xs font-bold text-amber-900 dark:text-amber-100">{t('AKAN DATANG · RINTIS', 'COMING SOON · PILOT')}</p>
      <h1 className="mt-2 text-2xl font-black tracking-tight">{t('Jadi pemandu rintis JalanGo Ride', 'Become a JalanGo Ride pilot driver')}</h1>
      <ul className="mt-3 space-y-2 text-sm">
        <li className="flex gap-2">
          <MapPin className="mt-0.5 size-4 shrink-0 text-jade-600" />
          <span>
            {t(`Ambil penumpang di ${zones}. Hantar ke mana-mana destinasi.`, `Pick up passengers at ${zones}. Drop them anywhere.`)}
          </span>
        </li>
        <li className="flex gap-2">
          <Users className="mt-0.5 size-4 shrink-0 text-jade-600" />
          <span>{t('Tempat terhad: 20 hingga 30 pemandu untuk rintis pertama.', 'Limited places: 20 to 30 drivers for the first pilot.')}</span>
        </li>
        <li className="flex gap-2">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-jade-600" />
          <span>{t('Setiap pemandu disemak: lesen PSV, permit kenderaan e-hailing (EVP), insurans dan geran.', 'Every driver is checked: PSV licence, e-hailing vehicle permit (EVP), insurance and grant.')}</span>
        </li>
      </ul>
      <p className="mt-3 text-xs text-ink-600 dark:text-ink-300">
        {t(
          'JalanGo Ride belum beroperasi. Perkhidmatan akan bermula selepas lesen pengantaraan e-hailing APAD diperoleh. Pendaftaran ini bukan tawaran kerja dan tiada pendapatan dijamin; kami akan hubungi pemandu yang diluluskan sebelum rintis bermula.',
          'JalanGo Ride is not operating yet. The service will start after the APAD e-hailing intermediation licence is granted. This application is not a job offer and no earnings are guaranteed; we will contact approved drivers before the pilot starts.',
        )}
      </p>
    </section>
  );
}

function StatusCard({ app, docs }: { app: DriverApplication; docs: DriverDocument[] }) {
  const [t] = useT();
  const s = DRIVER_STATUS_LABEL[app.status];
  const missing = missingDriverDocs(docs);
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate font-bold">{app.full_name}</p>
        <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold', s.tone)}>{t(s.text)}</span>
      </div>
      <p className="text-xs text-ink-500">
        {app.vehicle_model} · {app.plate}
      </p>
      {app.review_note && app.status !== 'approved' && app.status !== 'pending' && (
        <p className="mt-2 rounded-xl bg-ink-100 p-2 text-sm dark:bg-ink-800">
          <strong>{t('Nota daripada JalanGo:', 'Note from JalanGo:')}</strong> {app.review_note}
        </p>
      )}
      {app.status === 'pending' && (
        <p className="mt-2 text-sm text-ink-600 dark:text-ink-300">
          {missing.length
            ? t(`Muat naik dokumen yang belum ada (${missing.length}) supaya kami boleh semak.`, `Upload the missing documents (${missing.length}) so we can review.`)
            : t('Terima kasih. Kami akan semak dan hubungi anda melalui telefon.', 'Thank you. We will review it and contact you by phone.')}
        </p>
      )}
      {app.status === 'approved' && (
        <p className="mt-2 flex items-start gap-1.5 text-sm text-jade-700 dark:text-jade-300">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> {t('Anda pemandu rintis yang diluluskan. Kami akan hubungi anda sebelum rintis bermula.', 'You are an approved pilot driver. We will contact you before the pilot starts.')}
        </p>
      )}
    </div>
  );
}

function DetailsForm({ userId, app, onSaved }: { userId: string; app: DriverApplication | null; onSaved: (a: DriverApplication) => void }) {
  const [t, lang] = useT();
  const [f, setF] = useState<DriverApplicationInput>(() => (app ? toInput(app) : EMPTY));
  const [cats, setCats] = useState<VehicleCategory[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const locked = app?.status === 'suspended';
  useEffect(() => {
    void fetchCategories().then(setCats).catch(() => setCats([]));
  }, []);
  const set = <K extends keyof DriverApplicationInput>(k: K, v: DriverApplicationInput[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setSaved(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const phone = normalizePhone(f.phone);
    if (!phone || !phone.startsWith('60')) return setError(t('Masukkan nombor telefon Malaysia, cth. 012-345 6789.', 'Enter a Malaysian phone number, e.g. 012-345 6789.'));
    const clean: DriverApplicationInput = { ...f, phone, plate: f.plate.toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim(), puspakom_expires_on: f.puspakom_expires_on || null };
    if (expiredFields(clean).length) return setError(t(PILOT_ERROR.expired));
    setBusy(true);
    try {
      onSaved(await saveApplication(userId, clean, app?.id));
      setSaved(true);
    } catch (err) {
      setError(t(PILOT_ERROR[err instanceof PilotError ? err.code : 'other']));
    } finally {
      setBusy(false);
    }
  };

  const input = 'mt-1 w-full rounded-xl bg-ink-100 px-3 py-2.5 text-base font-normal outline-none ring-jade-500 focus:ring-2 disabled:opacity-60 dark:bg-ink-800';
  const dateField = (k: 'licence_expires_on' | 'psv_expires_on' | 'evp_expires_on' | 'insurance_expires_on' | 'puspakom_expires_on', label: string, required = true) => (
    <label className="block text-sm font-semibold">
      {label}
      <input className={input} type="date" value={f[k] ?? ''} required={required} onChange={(e) => set(k, e.target.value)} />
    </label>
  );
  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
      <p className="font-bold">{app ? t('Maklumat pemandu', 'Driver details') : t('1. Maklumat pemandu', '1. Driver details')}</p>
      <fieldset disabled={locked || busy} className="space-y-3">
        <label className="block text-sm font-semibold">
          {t('Nama penuh (seperti dalam IC)', 'Full name (as on your IC)')}
          <input className={input} value={f.full_name} maxLength={80} required autoComplete="name" onChange={(e) => set('full_name', e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-sm font-semibold">
            {t('No. telefon', 'Phone no.')}
            <input className={input} type="tel" inputMode="tel" value={f.phone} required onChange={(e) => set('phone', e.target.value)} placeholder="012-345 6789" />
          </label>
          <label className="block text-sm font-semibold">
            {t('Tinggal di', 'Based in')}
            <input className={input} value={f.home_area} maxLength={60} required onChange={(e) => set('home_area', e.target.value)} placeholder={t('cth. Dengkil', 'e.g. Dengkil')} />
          </label>
        </div>
        <p className="pt-1 text-sm font-bold">{t('Kenderaan', 'Vehicle')}</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-sm font-semibold">
            {t('Kategori', 'Category')}
            <select className={input} value={f.category_code} onChange={(e) => set('category_code', e.target.value)}>
              {(cats.length ? cats : [{ code: 'sedan', name_ms: 'Sedan', name_en: 'Sedan' } as VehicleCategory]).map((c) => (
                <option key={c.code} value={c.code}>
                  {lang === 'en' ? c.name_en : c.name_ms}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            {t('Tahun', 'Year')}
            <input className={input} type="number" inputMode="numeric" min={1990} max={2100} value={f.vehicle_year} required onChange={(e) => set('vehicle_year', Number(e.target.value))} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-sm font-semibold">
            {t('Model', 'Model')}
            <input className={input} value={f.vehicle_model} maxLength={60} required onChange={(e) => set('vehicle_model', e.target.value)} placeholder={t('cth. Perodua Bezza', 'e.g. Perodua Bezza')} />
          </label>
          <label className="block text-sm font-semibold">
            {t('No. plat', 'Plate no.')}
            <input className={cn(input, 'uppercase')} value={f.plate} maxLength={16} required onChange={(e) => set('plate', e.target.value)} placeholder={t('cth. WXY 1234', 'e.g. WXY 1234')} />
          </label>
        </div>
        <p className="pt-1 text-sm font-bold">{t('Tarikh tamat', 'Expiry dates')}</p>
        <div className="grid grid-cols-2 gap-2">
          {dateField('licence_expires_on', t('Lesen memandu', 'Driving licence'))}
          {dateField('psv_expires_on', t('Lesen PSV', 'PSV licence'))}
          {dateField('evp_expires_on', t('Permit EVP', 'EVP permit'))}
          {dateField('insurance_expires_on', t('Insurans', 'Insurance'))}
          {dateField('puspakom_expires_on', t('PUSPAKOM (jika ada)', 'PUSPAKOM (if any)'), false)}
        </div>
      </fieldset>
      {app && !locked && <p className="text-xs text-ink-500">{t('Menyimpan perubahan akan menghantar permohonan untuk disemak semula.', 'Saving changes sends your application for review again.')}</p>}
      {locked && <p className="text-sm text-red-600">{t(PILOT_ERROR.suspended)}</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!locked && (
        <Button type="submit" className="w-full py-3" disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" />}{' '}
          {saved ? (
            <>
              <CheckCircle2 className="size-4" /> {t('Disimpan', 'Saved')}
            </>
          ) : app ? (
            t('Simpan & hantar untuk semakan', 'Save & send for review')
          ) : (
            t('Daftar & teruskan ke dokumen', 'Apply & continue to documents')
          )}
        </Button>
      )}
    </form>
  );
}

function Documents({ app, docs, onChange }: { app: DriverApplication; docs: DriverDocument[]; onChange: (d: DriverDocument[]) => void }) {
  const [t] = useT();
  const [busy, setBusy] = useState<DriverDocKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const kinds = useMemo<DriverDocKind[]>(() => [...REQUIRED_DRIVER_DOCS, ...OPTIONAL_DRIVER_DOCS], []);
  const locked = app.status === 'suspended';
  const pathsKey = docs.map((d) => d.path).join('|');
  useEffect(() => {
    if (pathsKey) void driverDocUrls(pathsKey.split('|')).then(setUrls);
  }, [pathsKey]);

  const upload = async (kind: DriverDocKind, file: File | undefined) => {
    if (!file) return;
    setBusy(kind);
    setError(null);
    try {
      onChange([...docs, await uploadDriverDoc(app.id, kind, file)]);
    } catch (e) {
      setError(t(PILOT_ERROR[e instanceof PilotError ? e.code : 'other']));
    } finally {
      setBusy(null);
    }
  };
  const remove = async (d: DriverDocument) => {
    try {
      await deleteDriverDoc(d);
      onChange(docs.filter((x) => x.id !== d.id));
    } catch (e) {
      setError(t(PILOT_ERROR[e instanceof PilotError ? e.code : 'other']));
    }
  };

  return (
    <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
      <p className="font-bold">{t('2. Dokumen', '2. Documents')}</p>
      <p className="text-xs text-ink-500">
        {t(
          'Gambar atau PDF (maksimum 5 MB). Dokumen hanya boleh dilihat oleh anda dan admin JalanGo, dan hanya digunakan untuk menyemak kelayakan anda sebagai pemandu.',
          'Photo or PDF (up to 5 MB). Documents are only visible to you and JalanGo admins, and are only used to check that you can drive with us.',
        )}
      </p>
      <ul className="space-y-2">
        {kinds.map((k) => {
          const mine = docs.filter((d) => d.kind === k);
          const required = REQUIRED_DRIVER_DOCS.includes(k);
          return (
            <li key={k} className="rounded-xl bg-ink-100 p-3 dark:bg-ink-800">
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1 text-sm font-semibold">
                  {mine.length ? <CheckCircle2 className="mr-1 inline size-4 text-jade-500" /> : required && <span className="mr-1 text-red-500">•</span>}
                  {t(DRIVER_DOC_LABEL[k])}
                </span>
                {!locked && (
                  <label className={cn('flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold dark:bg-ink-700', busy && 'pointer-events-none opacity-60')}>
                    {busy === k ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />} {t('Muat naik', 'Upload')}
                    <input type="file" accept="image/*,application/pdf" className="sr-only" aria-label={t(`Muat naik ${t(DRIVER_DOC_LABEL[k])}`, `Upload ${t(DRIVER_DOC_LABEL[k])}`)} onChange={(e) => void upload(k, e.target.files?.[0])} />
                  </label>
                )}
              </div>
              {mine.map((d) => (
                <div key={d.id} className="mt-2 flex items-center gap-2 text-xs">
                  <FileText className="size-4 shrink-0 text-ink-400" />
                  {urls[d.path] ? (
                    <a href={urls[d.path]} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sky-600">
                      {d.path.endsWith('.pdf') ? t('Lihat PDF', 'View PDF') : t('Lihat gambar', 'View photo')}
                    </a>
                  ) : (
                    <span className="flex-1 text-ink-500">{t('Dimuat naik', 'Uploaded')}</span>
                  )}
                  {!locked && (
                    <button type="button" onClick={() => void remove(d)} aria-label={t('Padam dokumen', 'Delete document')} className="grid size-7 place-items-center rounded-lg text-ink-400 hover:text-red-600">
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

/** R4: passengers pay the driver directly, by the driver's own DuitNow QR (bank and/or e-wallet) or cash. */
function DuitNowSection({ app, onSaved }: { app: DriverApplication; onSaved: (a: DriverApplication) => void }) {
  const [t] = useT();
  return (
    <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
      <p className="font-bold">{t('3. DuitNow QR untuk terima bayaran', '3. DuitNow QR to receive payments')}</p>
      <p className="text-xs text-ink-500">
        {t(
          'Penumpang membayar terus kepada anda melalui DuitNow QR anda, atau tunai. Muat naik tangkapan skrin QR "Terima" daripada app bank anda, dan/atau daripada Touch \'n Go eWallet. Sekurang-kurangnya satu diperlukan. Penumpang tempahan anda akan nampak QR dan nama akaun selepas perjalanan bermula. Komisen JalanGo 9% dibayar setiap Isnin melalui DuitNow QR syarikat (ditunjuk dalam mod pemandu).',
          'Passengers pay you directly by your DuitNow QR, or cash. Upload a screenshot of the "Receive" QR from your bank app and/or Touch \'n Go eWallet. At least one is needed. Your booking’s passengers see the QR and account name once the trip starts. JalanGo’s 9% commission is paid every Monday by the company DuitNow QR (shown in driver mode).',
        )}
      </p>
      <QrSlot app={app} slot="bank" onSaved={onSaved} />
      <QrSlot app={app} slot="ewallet" onSaved={onSaved} />
    </div>
  );
}

function QrSlot({ app, slot, onSaved }: { app: DriverApplication; slot: 'bank' | 'ewallet'; onSaved: (a: DriverApplication) => void }) {
  const [t] = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = app.status === 'suspended';
  const payload = slot === 'bank' ? app.duitnow_payload : app.ewallet_payload;
  const name = slot === 'bank' ? app.duitnow_name : app.ewallet_name;
  const title = slot === 'bank' ? t('QR bank (DuitNow)', 'Bank QR (DuitNow)') : t('QR e-wallet, cth. Touch \'n Go (pilihan)', 'E-wallet QR, e.g. Touch \'n Go (optional)');
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const text = await readQrFromFile(file);
      if (!text) return setError(t('QR tidak dapat dibaca. Guna tangkapan skrin QR yang jelas.', 'Couldn’t read the QR. Use a clear screenshot of the QR.'));
      const info = parseDuitNow(text);
      if (!info.ok || !info.name) return setError(t('Ini bukan DuitNow QR yang sah. Buka app bank atau TNG eWallet → Terima (Receive), kemudian ambil tangkapan skrin.', 'This isn’t a valid DuitNow QR. Open your bank app or TNG eWallet → Receive, then take a screenshot.'));
      onSaved(await saveDuitNow(app.id, text.trim(), info.name.slice(0, 60), slot));
    } catch {
      setError(t('Tidak dapat simpan. Cuba lagi.', 'Couldn’t save. Try again.'));
    } finally {
      setBusy(false);
    }
  };
  const mismatch = name && !namesMatch(name, app.full_name);
  return (
    <div className="space-y-2 rounded-xl bg-ink-100 p-3 dark:bg-ink-800">
      <p className="text-sm font-semibold">
        {payload ? <CheckCircle2 className="mr-1 inline size-4 text-jade-500" /> : null}
        {title}
      </p>
      {payload && (
        <figure className="mx-auto w-36 rounded-2xl bg-white p-2 ring-1 ring-ink-200">
          <QrImage text={payload} alt={slot === 'bank' ? t('QR bank anda', 'Your bank QR') : t('QR e-wallet anda', 'Your e-wallet QR')} className="aspect-square w-full" />
          <figcaption className="mt-1 text-center text-[11px] font-semibold text-ink-700">{name}</figcaption>
        </figure>
      )}
      {mismatch && <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">{t('Nama akaun dalam QR berbeza dengan nama anda. Admin akan menyemaknya.', 'The account name in the QR differs from your name. An admin will check it.')}</p>}
      {!locked && (
        <div className="flex gap-2">
          <label className={cn('flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-white py-2 text-sm font-semibold dark:bg-ink-700', busy && 'pointer-events-none opacity-60')}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <QrCode className="size-4" />} {payload ? t('Tukar', 'Change') : t('Muat naik', 'Upload')}
            <input type="file" accept="image/*" className="sr-only" aria-label={t(`Muat naik ${title}`, `Upload ${title}`)} onChange={(e) => void upload(e.target.files?.[0])} />
          </label>
          {payload && slot === 'ewallet' && (
            <button type="button" disabled={busy} onClick={() => void saveDuitNow(app.id, null, null, slot).then(onSaved)} aria-label={t('Buang QR e-wallet', 'Remove e-wallet QR')} className="grid size-9 place-items-center rounded-xl text-ink-400 hover:text-red-600">
              <Trash2 className="size-4" />
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

function Withdraw({ app, docs, onDone }: { app: DriverApplication; docs: DriverDocument[]; onDone: () => void }) {
  const [t] = useT();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (app.status === 'suspended') return null;
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await withdrawApplication(app, docs);
      onDone();
    } catch (e) {
      setError(t(PILOT_ERROR[e instanceof PilotError ? e.code : 'other']));
      setBusy(false);
    }
  };
  return (
    <div className="rounded-2xl p-4 text-sm">
      {!confirm ? (
        <button type="button" onClick={() => setConfirm(true)} className="text-ink-500 underline-offset-2 hover:underline">
          {t('Tarik balik permohonan dan padam dokumen saya', 'Withdraw my application and delete my documents')}
        </button>
      ) : (
        <div className="space-y-2 rounded-2xl bg-red-500/10 p-3">
          <p>{t('Permohonan dan semua dokumen anda akan dipadam terus. Teruskan?', 'Your application and all your documents will be deleted for good. Continue?')}</p>
          <div className="flex gap-2">
            <Button variant="danger" onClick={() => void go()} disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" />} {t('Ya, padam', 'Yes, delete')}
            </Button>
            <Button variant="ghost" onClick={() => setConfirm(false)} disabled={busy}>
              {t('Batal', 'Cancel')}
            </Button>
          </div>
          {error && <p role="alert" className="text-red-600">{error}</p>}
        </div>
      )}
    </div>
  );
}

function toInput(a: DriverApplication): DriverApplicationInput {
  return {
    full_name: a.full_name,
    phone: a.phone.replace(/^60/, '0'),
    home_area: a.home_area,
    category_code: a.category_code,
    vehicle_model: a.vehicle_model,
    plate: a.plate,
    vehicle_year: a.vehicle_year,
    licence_expires_on: a.licence_expires_on,
    psv_expires_on: a.psv_expires_on,
    evp_expires_on: a.evp_expires_on,
    insurance_expires_on: a.insurance_expires_on,
    puspakom_expires_on: a.puspakom_expires_on,
  };
}
