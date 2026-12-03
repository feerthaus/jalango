import { Coffee, Heart, Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useT } from '@/lib/i18n';
import { SITE_URL } from '@/lib/site';
import { loadPromptState, savePromptState, shouldAskToShare, SUPPORT_PROMPT } from '@/utils/sharePrompt';
import { SupportSheet } from '@/components/support/SupportCard';
import { ShareSheet } from './ShareSheet';

/**
 * Shown on the "Anda telah sampai" card: counts the finished trip and, rarely
 * (see utils/sharePrompt.ts), asks the driver to share JalanGo with friends.
 */
export function ShareAfterTrip() {
  const [t] = useT();
  const [ask, setAsk] = useState(false);
  const [sheet, setSheet] = useState(false);
  // "Sokong JalanGo": only on trips where the share prompt isn't shown, from the 5th trip, at most monthly
  const [askSupport, setAskSupport] = useState(false);
  const [supportSheet, setSupportSheet] = useState(false);
  const counted = useRef(false);

  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    const now = Date.now();
    const s = { ...loadPromptState() };
    s.arrivals += 1;
    const show = shouldAskToShare(s, now);
    if (show) s.lastAskedAt = now;
    savePromptState(s);
    setAsk(show);
    if (!show) {
      const sup = { ...loadPromptState('support'), arrivals: s.arrivals };
      if (shouldAskToShare(sup, now, SUPPORT_PROMPT)) {
        savePromptState({ ...sup, lastAskedAt: now }, 'support');
        setAskSupport(true);
      }
    }
  }, []);

  if (askSupport) {
    return (
      <div className="mt-4 rounded-2xl bg-amber-400/15 p-3 text-left">
        <p className="flex items-center gap-1.5 text-sm font-bold">
          <Coffee className="size-4 text-amber-600" /> {t('Suka JalanGo? Belanja kami kopi', 'Enjoying JalanGo? Buy us a coffee')}
        </p>
        <p className="mt-0.5 text-xs text-ink-500 dark:text-ink-300">{t('JalanGo percuma dan tanpa iklan. Sumbangan kecil bantu bayar server dan peta.', 'JalanGo is free and ad-free. A small contribution helps pay for servers and maps.')}</p>
        <div className="mt-2 flex items-center gap-2">
          <button type="button" onClick={() => setSupportSheet(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-sm font-bold text-ink-950">
            <Heart className="size-4" /> {t('Sokong', 'Support')}
          </button>
          <button
            type="button"
            onClick={() => {
              savePromptState({ ...loadPromptState('support'), optedOut: true }, 'support');
              setAskSupport(false);
            }}
            className="px-2 py-2 text-xs text-ink-500 underline-offset-2 hover:underline"
          >
            {t('Jangan tanya lagi', 'Don’t ask again')}
          </button>
        </div>
        {supportSheet && <SupportSheet onClose={() => setSupportSheet(false)} />}
      </div>
    );
  }

  if (!ask) return null;

  const update = (patch: { shared?: boolean; optedOut?: boolean }) => savePromptState({ ...loadPromptState(), ...patch });

  return (
    <div className="mt-4 rounded-2xl bg-jade-500/10 p-3 text-left">
      <p className="flex items-center gap-1.5 text-sm font-bold">
        <Heart className="size-4 text-jade-600" /> {t('Suka JalanGo? Kongsi dengan kawan', 'Enjoying JalanGo? Share it with friends')}
      </p>
      <p className="mt-0.5 text-xs text-ink-500 dark:text-ink-300">{t('Lebih ramai pengguna, lebih banyak laporan jalan untuk semua.', 'More drivers means more road reports for everyone.')}</p>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            update({ shared: true });
            setSheet(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-jade-500 px-3 py-2 text-sm font-bold text-ink-950"
        >
          <Share2 className="size-4" /> {t('Kongsi', 'Share')}
        </button>
        <button
          type="button"
          onClick={() => {
            update({ optedOut: true });
            setAsk(false);
          }}
          className="px-2 py-2 text-xs text-ink-500 underline-offset-2 hover:underline"
        >
          {t('Jangan tanya lagi', 'Don’t ask again')}
        </button>
      </div>
      {sheet && (
        <ShareSheet
          heading={t('Kongsi JalanGo', 'Share JalanGo')}
          content={{
            title: 'JalanGo',
            text: t('Saya guna JalanGo untuk memandu: navigasi percuma, amaran kamera AWAS dan laporan jalan daripada pemandu lain. Cuba:', 'I drive with JalanGo: free navigation, AWAS camera alerts and road reports from other drivers. Try it:'),
            url: `${SITE_URL}/home?utm_campaign=after_trip`,
          }}
          onClose={() => {
            setSheet(false);
            setAsk(false);
          }}
        />
      )}
    </div>
  );
}
