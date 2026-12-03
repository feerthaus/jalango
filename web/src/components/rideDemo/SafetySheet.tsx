import { AlertTriangle, Loader2, Phone, Send, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { normalizePhone } from '@/lib/driverProfile';
import { useT, type Msg } from '@/lib/i18n';
import { SITE_URL } from '@/lib/site';
import { reportIncident, type IncidentKind } from '@/services/rideDemoService';
import type { Coordinates } from '@/types';

/** Emergency contact, on this device only. */
const KEY = 'jalango:emergency-contact';
type Contact = { name: string; phone: string };
function loadContact(): Contact | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Contact | null;
    return v && typeof v.phone === 'string' ? v : null;
  } catch {
    return null;
  }
}
function saveContact(c: Contact | null) {
  try {
    if (c) localStorage.setItem(KEY, JSON.stringify(c));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
}

const KINDS: { id: IncidentKind; label: Msg }[] = [
  { id: 'safety', label: { ms: 'Rasa tidak selamat', en: 'I don’t feel safe' } },
  { id: 'harassment', label: { ms: 'Gangguan / kelakuan tidak sopan', en: 'Harassment / rude behaviour' } },
  { id: 'accident', label: { ms: 'Kemalangan', en: 'Accident' } },
  { id: 'vehicle', label: { ms: 'Kenderaan berbeza / tidak selamat', en: 'Different or unsafe vehicle' } },
  { id: 'payment', label: { ms: 'Masalah bayaran', en: 'Payment problem' } },
  { id: 'other', label: { ms: 'Lain-lain', en: 'Other' } },
];

export interface SafetyTrip {
  id: string;
  role: 'passenger' | 'driver';
  vehicle?: string | null;
  plate?: string | null;
  pickupName?: string | null;
  destName?: string | null;
}

/**
 * R5 safety for one booking: call 999, alert JalanGo (SOS), send the trip
 * details and current spot to an emergency contact on WhatsApp, or report a
 * problem. `report` opens straight on the report form (after the trip).
 */
export function SafetyButton({ trip, here, mode = 'active' }: { trip: SafetyTrip; here: Coordinates | null; mode?: 'active' | 'report' }) {
  const [t] = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      {mode === 'active' ? (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-red-500/10 py-2.5 text-sm font-bold text-red-700 dark:text-red-300">
          <ShieldAlert className="size-4" /> {t('Keselamatan · SOS', 'Safety · SOS')}
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-ink-500 underline-offset-2 hover:underline">
          {t('Laporkan masalah perjalanan ini', 'Report a problem with this trip')}
        </button>
      )}
      {open && <SafetySheet trip={trip} here={here} startOnReport={mode === 'report'} onClose={() => setOpen(false)} />}
    </>
  );
}

function SafetySheet({ trip, here, startOnReport, onClose }: { trip: SafetyTrip; here: Coordinates | null; startOnReport: boolean; onClose: () => void }) {
  const [t] = useT();
  const [contact, setContact] = useState<Contact | null>(loadContact);
  const [editing, setEditing] = useState(false);
  const [cName, setCName] = useState(contact?.name ?? '');
  const [cPhone, setCPhone] = useState(contact?.phone ?? '');
  const [reporting, setReporting] = useState(startOnReport);
  const [kind, setKind] = useState<IncidentKind>('safety');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'sos' | 'report' | null>(null);
  const [done, setDone] = useState<'sos' | 'report' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async (k: IncidentKind, n: string | null, which: 'sos' | 'report') => {
    setBusy(which);
    setError(null);
    try {
      await reportIncident(trip.id, k, n, here);
      setDone(which);
    } catch {
      setError(t('Tak dapat hantar. Jika kecemasan, hubungi 999 sekarang.', 'Couldn’t send. In an emergency, call 999 now.'));
    } finally {
      setBusy(null);
    }
  };

  const whatsappText = () => {
    const where = here ? `${SITE_URL}/?tempat=${here.lat.toFixed(5)},${here.lng.toFixed(5)}` : t('(lokasi tidak tersedia)', '(location unavailable)');
    return t(
      `Saya sedang dalam perjalanan JalanGo Ride. Kenderaan: ${trip.vehicle ?? '-'} ${trip.plate ?? ''}. Dari: ${trip.pickupName ?? '-'} Ke: ${trip.destName ?? '-'}. Lokasi saya sekarang: ${where} (${new Date().toLocaleTimeString('ms-MY', { hour: 'numeric', minute: '2-digit' })})`,
      `I’m on a JalanGo Ride trip. Vehicle: ${trip.vehicle ?? '-'} ${trip.plate ?? ''}. From: ${trip.pickupName ?? '-'} To: ${trip.destName ?? '-'}. My location now: ${where} (${new Date().toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' })})`,
    );
  };
  const waLink = contact ? `https://wa.me/${contact.phone}?text=${encodeURIComponent(whatsappText())}` : null;

  return (
    <Sheet title={t('Keselamatan', 'Safety')} onClose={onClose}>
      <div className="space-y-3 text-sm">
        {!reporting && (
          <>
            <a href="tel:999" className="flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 py-3.5 text-base font-black text-white">
              <Phone className="size-5" /> {t('Hubungi 999 (kecemasan)', 'Call 999 (emergency)')}
            </a>
            {done === 'sos' ? (
              <p className="flex items-center gap-2 rounded-xl bg-jade-500/10 p-3 font-semibold text-jade-700 dark:text-jade-300">
                <ShieldCheck className="size-4" /> {t('Pasukan JalanGo telah dimaklumkan dengan lokasi anda.', 'The JalanGo team has been alerted with your location.')}
              </p>
            ) : (
              <button type="button" disabled={busy !== null} onClick={() => void send('sos', null, 'sos')} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-red-500/10 py-3 font-bold text-red-700 disabled:opacity-50 dark:text-red-300">
                {busy === 'sos' ? <Loader2 className="size-4 animate-spin" /> : <AlertTriangle className="size-4" />} {t('Hantar SOS kepada JalanGo', 'Send SOS to JalanGo')}
              </button>
            )}

            <div className="space-y-2 rounded-2xl bg-ink-100 p-3 dark:bg-ink-800">
              <p className="font-semibold">{t('Kenalan kecemasan', 'Emergency contact')}</p>
              {contact && !editing ? (
                <>
                  <p className="text-xs text-ink-500">
                    {contact.name} · +{contact.phone}{' '}
                    <button type="button" onClick={() => setEditing(true)} className="font-semibold text-jade-700 dark:text-jade-300">
                      {t('Tukar', 'Change')}
                    </button>
                  </p>
                  <a href={waLink!} target="_blank" rel="noreferrer" className="flex w-full items-center justify-center gap-2 rounded-xl bg-jade-500 py-2.5 font-bold text-ink-950">
                    <Send className="size-4" /> {t('Hantar butiran perjalanan & lokasi (WhatsApp)', 'Send trip details & location (WhatsApp)')}
                  </a>
                </>
              ) : (
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const phone = normalizePhone(cPhone);
                    if (!phone || !phone.startsWith('60')) return setError(t('Masukkan nombor telefon Malaysia.', 'Enter a Malaysian phone number.'));
                    const c = { name: cName.trim().slice(0, 40) || t('Kenalan', 'Contact'), phone };
                    saveContact(c);
                    setContact(c);
                    setEditing(false);
                    setError(null);
                  }}
                >
                  <input value={cName} onChange={(e) => setCName(e.target.value)} placeholder={t('Nama, cth. Isteri', 'Name, e.g. Wife')} aria-label={t('Nama kenalan', 'Contact name')} className="w-full rounded-xl bg-white px-3 py-2 text-base dark:bg-ink-700" />
                  <input value={cPhone} onChange={(e) => setCPhone(e.target.value)} type="tel" inputMode="tel" placeholder="012-345 6789" aria-label={t('Telefon kenalan', 'Contact phone')} className="w-full rounded-xl bg-white px-3 py-2 text-base dark:bg-ink-700" />
                  <button type="submit" className="w-full rounded-xl bg-ink-900 py-2 font-semibold text-white dark:bg-white dark:text-ink-900">
                    {t('Simpan dalam telefon ini', 'Save on this phone')}
                  </button>
                </form>
              )}
              <p className="text-[11px] text-ink-500">{t('Disimpan dalam telefon anda sahaja; JalanGo tidak menerima nombor ini.', 'Kept on your phone only; JalanGo never receives this number.')}</p>
            </div>
            <button type="button" onClick={() => setReporting(true)} className="w-full py-1 text-xs font-semibold text-ink-500 underline-offset-2 hover:underline">
              {t('Bukan kecemasan? Laporkan masalah', 'Not an emergency? Report a problem')}
            </button>
          </>
        )}

        {reporting &&
          (done === 'report' ? (
            <p className="flex items-center gap-2 rounded-xl bg-jade-500/10 p-3 font-semibold text-jade-700 dark:text-jade-300">
              <ShieldCheck className="size-4" /> {t('Terima kasih. Pasukan JalanGo akan menyemak laporan ini.', 'Thank you. The JalanGo team will review this report.')}
            </p>
          ) : (
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                void send(kind, note.trim() || null, 'report');
              }}
            >
              <p className="font-semibold">{t('Apa yang berlaku?', 'What happened?')}</p>
              <div className="grid gap-1.5" role="radiogroup" aria-label={t('Jenis masalah', 'Kind of problem')}>
                {KINDS.map((k) => (
                  <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} onClick={() => setKind(k.id)} className={kind === k.id ? 'rounded-xl bg-red-500/10 px-3 py-2 text-left font-semibold ring-2 ring-red-500' : 'rounded-xl bg-ink-100 px-3 py-2 text-left dark:bg-ink-800'}>
                    {t(k.label)}
                  </button>
                ))}
              </div>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} placeholder={t('Ceritakan ringkas (pilihan)', 'Tell us briefly (optional)')} aria-label={t('Keterangan', 'Details')} className="w-full resize-none rounded-xl bg-ink-100 px-3 py-2 text-base dark:bg-ink-800" />
              <button type="submit" disabled={busy !== null} className="flex w-full items-center justify-center gap-2 rounded-xl bg-ink-900 py-2.5 font-bold text-white disabled:opacity-50 dark:bg-white dark:text-ink-900">
                {busy === 'report' && <Loader2 className="size-4 animate-spin" />} {t('Hantar laporan', 'Send report')}
              </button>
              <p className="text-[11px] text-ink-500">{t('Laporan, jenis masalah dan lokasi anggaran (±10 m) hanya dilihat oleh admin JalanGo.', 'The report, its kind and an approximate location (±10 m) are only seen by JalanGo admins.')}</p>
            </form>
          ))}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </div>
    </Sheet>
  );
}
