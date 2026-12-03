import { Coffee, Download, Heart } from 'lucide-react';
import { useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { LEGAL } from '@/lib/legal';

/** DuitNow QR (static, any amount) of the business that runs JalanGo. Checked: recipient "CIRCUIT TREE LABS SERVICES". */
export const DUITNOW_QR = '/brand/duitnow-jalango.png';
const AMOUNTS = [5, 10, 20];

/**
 * "Sokong JalanGo": a voluntary contribution by DuitNow QR to help pay for
 * servers, maps and data. Not a charity donation. Nothing about the person
 * is stored: they pay from their own bank or e-wallet app.
 */
export function SupportCard({ className }: { className?: string }) {
  const [t] = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className={cn('rounded-2xl bg-gradient-to-br from-amber-400/15 to-rose-500/10 p-4 ring-1 ring-amber-500/30', className)}>
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-amber-400/25 text-amber-700 dark:text-amber-300">
          <Coffee className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{t('Sokong JalanGo', 'Support JalanGo')}</p>
          <p className="text-xs text-ink-600 dark:text-ink-300">{t('Percuma dan tanpa iklan. Belanja kopi untuk bantu bayar server dan peta.', 'Free and ad-free. Buy us a coffee to help pay for servers and maps.')}</p>
        </div>
        <button type="button" onClick={() => setOpen(true)} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-ink-950">
          <Heart className="size-4" /> {t('Sokong', 'Support')}
        </button>
      </div>
      {open && <SupportSheet onClose={() => setOpen(false)} />}
    </div>
  );
}

export function SupportSheet({ onClose }: { onClose: () => void }) {
  const [t] = useT();
  return (
    <Sheet title={t('Sokong JalanGo', 'Support JalanGo')} onClose={onClose}>
      <div className="space-y-3 text-sm">
        <p>
          {t(
            'JalanGo percuma dan tanpa iklan. Sumbangan anda membantu bayar server, peta, data trafik dan pembangunan ciri baharu.',
            'JalanGo is free and ad-free. Your contribution helps pay for servers, maps, traffic data and new features.',
          )}
        </p>
        <div className="flex justify-center gap-2" aria-label={t('Jumlah cadangan', 'Suggested amounts')}>
          {AMOUNTS.map((a) => (
            <span key={a} className="rounded-full bg-amber-400/20 px-3 py-1 text-sm font-bold text-amber-800 dark:text-amber-200">
              RM{a}
            </span>
          ))}
        </div>
        <figure className="mx-auto w-56 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-ink-200">
          <img src={DUITNOW_QR} alt={t(`DuitNow QR ${LEGAL.operator}`, `DuitNow QR for ${LEGAL.operator}`)} className="w-full" width={1024} height={1024} />
          <figcaption className="mt-1 text-center text-[11px] font-semibold text-ink-700">{t('DuitNow QR · CIRCUIT TREE LABS SERVICES', 'DuitNow QR · CIRCUIT TREE LABS SERVICES')}</figcaption>
        </figure>
        <ol className="list-decimal space-y-1 pl-5 text-xs text-ink-600 dark:text-ink-300">
          <li>{t('Buka app bank atau e-wallet anda (DuitNow), tekan Scan/Imbas.', 'Open your bank or e-wallet app (DuitNow) and tap Scan.')}</li>
          <li>{t('Imbas QR ini, masukkan jumlah yang anda mahu, dan sahkan.', 'Scan this QR, enter any amount you like, and confirm.')}</li>
          <li>{t('Di telefon yang sama? Simpan QR, kemudian pilih gambar dari galeri dalam app bank.', 'On the same phone? Save the QR, then pick the picture from your gallery in the bank app.')}</li>
        </ol>
        <a href={DUITNOW_QR} download="duitnow-jalango.png" className="flex w-full items-center justify-center gap-2 rounded-xl bg-ink-100 py-2.5 font-semibold dark:bg-ink-800">
          <Download className="size-4" /> {t('Simpan QR', 'Save QR')}
        </a>
        <p className="text-[11px] text-ink-500">
          {t(
            `Sumbangan sukarela kepada ${LEGAL.operator}, pengendali JalanGo. Ini bukan derma amal dan tiada resit pelepasan cukai. Pastikan nama penerima ialah CIRCUIT TREE LABS SERVICES sebelum membayar. Terima kasih!`,
            `A voluntary contribution to ${LEGAL.operator}, which runs JalanGo. This is not a charity donation and no tax-relief receipt is given. Check that the recipient is CIRCUIT TREE LABS SERVICES before paying. Thank you!`,
          )}
        </p>
      </div>
    </Sheet>
  );
}

