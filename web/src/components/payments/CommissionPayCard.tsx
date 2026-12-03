import { Download } from 'lucide-react';
import { DUITNOW_QR } from '@/components/support/SupportCard';
import { LEGAL } from '@/lib/legal';
import { useT } from '@/lib/i18n';

const rmx = (n: number) => `RM${Number(n).toFixed(2)}`;

/**
 * JalanGo Ride pilot: how a driver pays the 9% commission they owe. Every
 * Monday, by DuitNow QR to the company that runs JalanGo, with the car plate
 * as the payment reference so the admin can match it before marking it settled.
 */
export function CommissionPayCard({ owed, trips, plate }: { owed: number; trips: number; plate: string }) {
  const [t] = useT();
  return (
    <div className="space-y-2 rounded-2xl bg-amber-400/10 p-3 text-sm ring-1 ring-amber-500/30">
      <p className="font-bold">
        {t('Bayar komisen setiap Isnin', 'Pay the commission every Monday')}: {rmx(owed)}{' '}
        <span className="font-normal text-ink-500">({t(`${trips} perjalanan`, `${trips} trips`)})</span>
      </p>
      <ol className="list-decimal space-y-1 pl-5 text-xs">
        <li>{t('Buka app bank atau e-wallet (DuitNow), tekan Imbas, dan imbas QR di bawah.', 'Open your bank or e-wallet app (DuitNow), tap Scan and scan the QR below.')}</li>
        <li>
          {t('Masukkan jumlah tepat', 'Enter the exact amount')} <b>{rmx(owed)}</b>.
        </li>
        <li>
          {t('Rujukan / nota bayaran: tulis no. plat anda', 'Payment reference / note: write your plate number')} <b>{plate}</b>.
        </li>
        <li>{t(`Pastikan penerima ialah ${LEGAL.operator.toUpperCase()} sebelum sahkan.`, `Check that the recipient is ${LEGAL.operator.toUpperCase()} before you confirm.`)}</li>
      </ol>
      <figure className="mx-auto w-44 rounded-xl bg-white p-2 ring-1 ring-ink-200">
        <img src={DUITNOW_QR} alt={t(`DuitNow QR ${LEGAL.operator}`, `DuitNow QR for ${LEGAL.operator}`)} className="w-full" width={1024} height={1024} />
      </figure>
      <a href={DUITNOW_QR} download="duitnow-jalango.png" className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2 text-xs font-semibold ring-1 ring-ink-200 dark:bg-ink-800 dark:ring-ink-700">
        <Download className="size-4" /> {t('Simpan QR (untuk imbas dari galeri)', 'Save QR (to scan from your gallery)')}
      </a>
      <p className="text-[11px] text-ink-500">
        {t('Admin JalanGo semak bayaran dengan no. plat dan tandakan komisen dijelaskan. Baki di sini akan jadi RM0.00 selepas itu.', 'A JalanGo admin matches the payment by plate number and marks the commission settled. The balance here then goes back to RM0.00.')}
      </p>
    </div>
  );
}
