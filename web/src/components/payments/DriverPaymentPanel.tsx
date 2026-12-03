import { Banknote, CheckCircle2, Loader2, QrCode } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';
import { markPaid, tripPayment, type TripPayment } from '@/services/rideDemoService';

const rm = (n: number | null | undefined) => (n == null ? '–' : `RM${Number(n).toFixed(2)}`);

/** R4, driver: confirm the fare was received (DuitNow QR or cash); shows JalanGo's 9% commission. */
export function DriverPaymentPanel({ tripId }: { tripId: string }) {
  const [t] = useT();
  const [p, setP] = useState<TripPayment | null>(null);
  const [busy, setBusy] = useState<'qr' | 'cash' | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void tripPayment(tripId).then(setP).catch(() => setP(null));
  }, [tripId]);
  if (!p) return null;
  const confirm = async (m: 'qr' | 'cash') => {
    setBusy(m);
    setError(null);
    try {
      await markPaid(tripId, m);
      setP(await tripPayment(tripId));
    } catch {
      setError(t('Tak dapat simpan. Cuba lagi.', 'Couldn’t save. Try again.'));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="space-y-2 rounded-2xl bg-white p-3 text-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
      <p className="font-bold">
        {t('Kutip tambang', 'Collect the fare')}: <span className="text-lg">{rm(p.paid_amount ?? p.fare)}</span>
      </p>
      {p.paid_at ? (
        <p className="flex items-center gap-1.5 font-semibold text-jade-700 dark:text-jade-300">
          <CheckCircle2 className="size-4" /> {p.payment_method === 'qr' ? t('Diterima melalui DuitNow QR', 'Received by DuitNow QR') : t('Diterima tunai', 'Received in cash')}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={busy !== null} onClick={() => void confirm('qr')} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-jade-500 py-2.5 font-bold text-ink-950 disabled:opacity-50">
            {busy === 'qr' ? <Loader2 className="size-4 animate-spin" /> : <QrCode className="size-4" />} {t('Diterima (QR)', 'Received (QR)')}
          </button>
          <button type="button" disabled={busy !== null} onClick={() => void confirm('cash')} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-ink-100 py-2.5 font-bold disabled:opacity-50 dark:bg-ink-800">
            {busy === 'cash' ? <Loader2 className="size-4 animate-spin" /> : <Banknote className="size-4" />} {t('Diterima (tunai)', 'Received (cash)')}
          </button>
        </div>
      )}
      <p className="text-[11px] text-ink-500">
        {t(
          `Penumpang bayar terus kepada anda (DuitNow QR anda atau tunai). Semak notifikasi bank sebelum tekan "Diterima (QR)". Komisen JalanGo ${Math.round(p.commission_rate * 100)}%: ${rm(p.commission)}, dibayar kepada JalanGo setiap Isnin (QR di Sejarah).`,
          `The passenger pays you directly (your DuitNow QR or cash). Check your bank notification before tapping "Received (QR)". JalanGo commission ${Math.round(p.commission_rate * 100)}%: ${rm(p.commission)}, paid to JalanGo every Monday (QR in History).`,
        )}
      </p>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
