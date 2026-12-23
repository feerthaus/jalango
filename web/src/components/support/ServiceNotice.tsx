import { Heart, Megaphone, X } from 'lucide-react';
import { useState } from 'react';
import { useT } from '@/lib/i18n';
import { dismissKey, useServiceStatus, type ServiceStatus } from '@/lib/serviceStatus';
import { SupportSheet } from './SupportCard';

function wasDismissed(s: ServiceStatus): boolean {
  try {
    return sessionStorage.getItem(dismissKey(s)) === '1';
  } catch {
    return false;
  }
}

/**
 * The owner's service notice (web/public/status.json) and the "hosting is down"
 * notice, each with the "Sokong JalanGo" DuitNow sheet. Can be closed for this visit:
 * whatever still works (map, saved places) stays usable.
 */
export function ServiceNotice() {
  const [t, lang] = useT();
  const status = useServiceStatus();
  const [closed, setClosed] = useState<string | null>(null);
  const [support, setSupport] = useState(false);
  if (status.state === 'ok') return null;
  const key = dismissKey(status);
  const close = () => {
    try {
      sessionStorage.setItem(key, '1');
    } catch {
      /* ignore */
    }
    setClosed(key);
  };
  const hidden = closed === key || wasDismissed(status);
  const own = status.message?.[lang];

  // The sheet sits below this notice's layer, so the notice steps aside while it is open
  if (support) return <SupportSheet onClose={() => setSupport(false)} />;
  if (hidden) return null;

  if (status.state === 'notice') {
    return (
      <>
        <div role="status" className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] mx-auto flex max-w-md items-start gap-2 rounded-2xl bg-amber-400 p-3 text-sm text-ink-950 shadow-lg">
          <Megaphone className="mt-0.5 size-4 shrink-0" />
          <p className="min-w-0 flex-1">{own || t('Notis daripada JalanGo.', 'A notice from JalanGo.')}</p>
          <button type="button" onClick={() => setSupport(true)} className="shrink-0 rounded-lg bg-ink-950 px-2.5 py-1 text-xs font-bold text-white">
            {t('Sokong', 'Support')}
          </button>
          <button type="button" onClick={close} aria-label={t('Tutup notis', 'Close notice')} className="grid size-6 shrink-0 place-items-center rounded-lg hover:bg-black/10">
            <X className="size-4" />
          </button>
        </div>
      </>
    );
  }

  const down = status.state === 'down';
  return (
    <>
      <div role="alertdialog" aria-modal="true" aria-labelledby="service-notice-title" className="fixed inset-0 z-[60] grid place-items-center bg-ink-950/70 p-4 backdrop-blur-sm">
        <div className="w-full max-w-sm rounded-3xl bg-white p-5 text-center shadow-xl dark:bg-ink-900">
          <img src="/icons/icon-192.png" alt="" className="mx-auto size-14 rounded-2xl" width={56} height={56} />
          <h2 id="service-notice-title" className="mt-3 text-lg font-black">
            {down ? t('JalanGo tidak dapat dihubungi', 'JalanGo cannot be reached') : t('JalanGo dihentikan buat sementara', 'JalanGo is paused for now')}
          </h2>
          <p className="mt-2 text-sm text-ink-600 dark:text-ink-300">
            {own ||
              (down
                ? t(
                    'Perkhidmatan JalanGo terganggu. JalanGo dibiayai sendiri, percuma dan tanpa iklan. Jika anda mahu membantu JalanGo terus beroperasi, sumbangan anda amat dihargai.',
                    'The JalanGo service is down. JalanGo is self-funded, free and ad-free. If you would like to help keep it running, your contribution means a lot.',
                  )
                : t(
                    'JalanGo ialah projek kecil yang dibiayai sendiri, percuma dan tanpa iklan. Kos server, peta dan data tidak lagi dapat ditampung, jadi perkhidmatan dihentikan buat sementara. Jika anda mahu JalanGo kembali, sumbangan anda amat bermakna.',
                    'JalanGo is a small self-funded project, free and ad-free. We can no longer cover the cost of servers, maps and data, so the service is paused for now. If you would like JalanGo back, your contribution means a lot.',
                  ))}
          </p>
          <p className="mt-2 text-xs text-ink-500">{t('Jika anda sedang memandu, ikut papan tanda jalan dan berhenti di tempat selamat sebelum menggunakan telefon.', 'If you are driving, follow the road signs and stop somewhere safe before using your phone.')}</p>
          <button type="button" onClick={() => setSupport(true)} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 py-3 font-bold text-ink-950">
            <Heart className="size-4" /> {t('Sokong JalanGo', 'Support JalanGo')}
          </button>
          <button type="button" onClick={close} className="mt-2 w-full rounded-2xl py-2.5 text-sm font-semibold text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800">
            {t('Tutup', 'Close')}
          </button>
        </div>
      </div>
    </>
  );
}
