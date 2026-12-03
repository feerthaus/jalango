import { CheckCircle2, Loader2, Receipt, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';
import { LEGAL } from '@/lib/legal';
import { tripPayment, type TripPayment } from '@/services/rideDemoService';
import { QrImage } from './QrImage';

const rm = (n: number | null | undefined) => (n == null ? '–' : `RM${Number(n).toFixed(2)}`);

/**
 * R4, passenger: pay the driver at the end. The driver's own DuitNow QR (from
 * the approved application) with the amount to type in, or cash. Turns into a
 * receipt once the driver confirms the payment.
 */
export function TripPaymentPanel({ tripId, live }: { tripId: string; live: boolean }) {
  const [t, lang] = useT();
  const [p, setP] = useState<TripPayment | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [which, setWhich] = useState<'bank' | 'ewallet'>('bank');
  useEffect(() => {
    let alive = true;
    const load = () =>
      void tripPayment(tripId)
        .then((x) => alive && setP(x))
        .catch(() => undefined)
        .finally(() => alive && setLoaded(true));
    load();
    const id = window.setInterval(() => !p?.paid_at && load(), 4000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [tripId, p?.paid_at]);

  if (!loaded) return <Loader2 className="mx-auto size-5 animate-spin text-ink-400" />;
  if (!p) return null;
  const amount = p.paid_amount ?? p.fare;
  // the driver may have a bank QR and an e-wallet QR (both DuitNow): show one, with a switch
  const both = Boolean(p.duitnow_payload && p.ewallet_payload);
  const qr = (which === 'ewallet' && p.ewallet_payload) || !p.duitnow_payload ? { text: p.ewallet_payload, name: p.ewallet_name } : { text: p.duitnow_payload, name: p.duitnow_name };

  if (p.paid_at) {
    return (
      <div className="space-y-2 rounded-2xl bg-white p-4 text-left text-sm shadow-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800" aria-label={t('Resit', 'Receipt')}>
        <p className="flex items-center gap-2 font-bold">
          <Receipt className="size-4" /> {t('Resit perjalanan', 'Trip receipt')}
          {!live && <span className="rounded bg-amber-400 px-1 text-[10px] font-black text-ink-950">{t('DEMO', 'DEMO')}</span>}
        </p>
        <p className="flex items-center gap-1.5 font-semibold text-jade-700 dark:text-jade-300">
          <CheckCircle2 className="size-4" /> {t(`Dibayar ${rm(amount)} kepada pemandu`, `Paid ${rm(amount)} to the driver`)} · {p.payment_method === 'qr' ? t('DuitNow QR', 'DuitNow QR') : t('Tunai', 'Cash')}
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          <dt className="text-ink-500">{t('Tarikh', 'Date')}</dt>
          <dd>{new Date(p.paid_at).toLocaleString(lang === 'en' ? 'en-MY' : 'ms-MY', { dateStyle: 'medium', timeStyle: 'short' })}</dd>
          {p.pickup_name && (
            <>
              <dt className="text-ink-500">{t('Dari', 'From')}</dt>
              <dd>{p.pickup_name}</dd>
            </>
          )}
          {p.dest_name && (
            <>
              <dt className="text-ink-500">{t('Ke', 'To')}</dt>
              <dd>{p.dest_name}</dd>
            </>
          )}
          {p.plate && (
            <>
              <dt className="text-ink-500">{t('Kenderaan', 'Vehicle')}</dt>
              <dd>
                {p.vehicle} · {p.plate}
              </dd>
            </>
          )}
          <dt className="text-ink-500">{t('Rujukan', 'Reference')}</dt>
          <dd className="font-mono">{tripId.slice(0, 8).toUpperCase()}</dd>
        </dl>
        <p className="text-[11px] text-ink-500">{t(`Tambang dibayar terus kepada pemandu. Platform: JalanGo, dikendalikan oleh ${LEGAL.operator}.`, `The fare was paid directly to the driver. Platform: JalanGo, run by ${LEGAL.operator}.`)}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl bg-white p-4 text-left text-sm shadow-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800">
      <p className="flex items-center gap-2 font-bold">
        <Wallet className="size-4" /> {t('Bayar pemandu', 'Pay the driver')}: <span className="text-lg">{rm(amount)}</span>
      </p>
      {qr.text ? (
        <>
          {both && (
            <div role="tablist" className="flex justify-center gap-1 rounded-xl bg-ink-100 p-1 text-xs font-semibold dark:bg-ink-800">
              {(['bank', 'ewallet'] as const).map((w) => (
                <button key={w} type="button" role="tab" aria-selected={which === w} onClick={() => setWhich(w)} className={which === w ? 'flex-1 rounded-lg bg-white py-1.5 shadow-sm dark:bg-ink-600' : 'flex-1 py-1.5 text-ink-500'}>
                  {w === 'bank' ? t('Bank', 'Bank') : t('e-Wallet', 'e-Wallet')}
                </button>
              ))}
            </div>
          )}
          <figure className="mx-auto w-52 rounded-2xl bg-white p-2 ring-1 ring-ink-200">
            <QrImage text={qr.text} alt={t(`DuitNow QR pemandu ${qr.name ?? ''}`, `Driver’s DuitNow QR ${qr.name ?? ''}`)} className="aspect-square w-full" />
            <figcaption className="mt-1 text-center text-[11px] font-semibold text-ink-700">{qr.name}</figcaption>
          </figure>
          <p className="text-xs text-ink-600 dark:text-ink-300">
            {t(
              `Imbas dengan app bank atau e-wallet (DuitNow), masukkan ${rm(amount)}, dan pastikan nama penerima ialah ${qr.name}. Tunjukkan skrin "berjaya" kepada pemandu.`,
              `Scan with your bank or e-wallet app (DuitNow), enter ${rm(amount)}, and check the recipient is ${qr.name}. Show the "successful" screen to the driver.`,
            )}
          </p>
        </>
      ) : (
        <p className="text-xs text-ink-600 dark:text-ink-300">{t('Pemandu ini belum ada DuitNow QR. Sila bayar tunai.', 'This driver has no DuitNow QR yet. Please pay cash.')}</p>
      )}
      <p className="text-xs font-semibold">{t('Atau bayar tunai kepada pemandu.', 'Or pay the driver in cash.')}</p>
      <p className="flex items-center gap-2 text-[11px] text-ink-500">
        <Loader2 className="size-3 animate-spin" /> {t('Menunggu pemandu mengesahkan bayaran…', 'Waiting for the driver to confirm the payment…')}
      </p>
    </div>
  );
}
