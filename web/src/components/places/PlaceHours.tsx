import { Clock } from 'lucide-react';
import { useT } from '@/lib/i18n';
import type { OpenPeriod } from '@/types';
import { clockAt, placeOpenState, weekMinute } from '@/utils/placeHours';

/** "Buka · tutup 10:30 PM" / "Tutup · buka Isnin 9:30 AM" from the place's opening hours (Mapbox). */
export function PlaceHours({ periods }: { periods?: OpenPeriod[] }) {
  const [t, lang] = useT();
  const state = placeOpenState(periods);
  if (!state) return null;
  const today = Math.floor(weekMinute() / 1440);
  const at = (wm: number) => {
    const day = Math.floor(wm / 1440);
    if (day === today) return clockAt(wm, lang, false);
    if (day === (today + 1) % 7) return `${t('esok', 'tomorrow')} ${clockAt(wm, lang, false)}`;
    return clockAt(wm, lang, true);
  };
  const title = t('Waktu buka daripada Mapbox; mungkin berubah (cuti umum, Ramadan).', 'Opening hours from Mapbox; may change (public holidays, Ramadan).');

  let tone = 'text-jade-700 dark:text-jade-300';
  let main: string;
  let detail = '';
  if (state.kind === 'always') main = t('Buka 24 jam', 'Open 24 hours');
  else if (state.kind === 'open') {
    const soon = state.closesInMin <= 60;
    if (soon) tone = 'text-amber-700 dark:text-amber-300';
    main = soon ? t('Tutup tak lama lagi', 'Closing soon') : t('Buka', 'Open');
    detail = t(`tutup ${at(state.closesAt)}`, `closes ${at(state.closesAt)}`);
  } else {
    tone = 'text-red-600 dark:text-red-400';
    main = t('Tutup', 'Closed');
    detail = t(`buka ${at(state.opensAt)}`, `opens ${at(state.opensAt)}`);
  }
  return (
    <p className="mt-1 flex items-center gap-1.5 text-sm" title={title}>
      <Clock className={`size-3.5 shrink-0 ${tone}`} />
      <strong className={`font-semibold ${tone}`}>{main}</strong>
      {detail && <span className="text-ink-500 dark:text-ink-300">· {detail}</span>}
    </p>
  );
}
