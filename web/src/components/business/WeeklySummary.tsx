import { ArrowDownRight, ArrowUpRight, CalendarDays, Eye, MapPin, MessageCircle, Minus, Navigation, Phone, Search, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { contacts, isEmptyWeek, pctChange, seen, trend, type BusinessWeek, type WeekKey } from '@/lib/businessWeek';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { fetchBusinessWeek } from '@/services/marketService';

const ROWS: { key: WeekKey; icon: typeof Eye; ms: string; en: string }[] = [
  { key: 'searches', icon: Search, ms: 'Muncul dalam carian', en: 'Shown in search' },
  { key: 'pins', icon: MapPin, ms: 'Pin peta ditekan', en: 'Map pin taps' },
  { key: 'views', icon: Eye, ms: 'Halaman dibuka', en: 'Page opened' },
  { key: 'whatsapp', icon: MessageCircle, ms: 'WhatsApp', en: 'WhatsApp' },
  { key: 'calls', icon: Phone, ms: 'Panggilan', en: 'Calls' },
  { key: 'directions', icon: Navigation, ms: 'Minta arah', en: 'Directions' },
];

/** "Minggu ini": the owner's last 7 days against the week before, for one business. */
export function WeeklySummary({ operatorId }: { operatorId: string }) {
  const [t] = useT();
  const [week, setWeek] = useState<BusinessWeek | null | undefined>(undefined);

  useEffect(() => {
    setWeek(undefined);
    fetchBusinessWeek(operatorId).then(setWeek, () => setWeek(null));
  }, [operatorId]);

  if (!week) return null;
  const empty = isEmptyWeek(week);
  const reach = seen(week.thisWeek);
  const reached = contacts(week.thisWeek);

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800" aria-label={t('Ringkasan minggu ini', 'This week’s summary')}>
      <p className="flex items-center gap-1.5 font-bold">
        <CalendarDays className="size-4 text-jade-600" /> {t('Minggu ini', 'This week')}
        <span className="text-xs font-normal text-ink-500">{t('(7 hari lepas berbanding minggu sebelumnya)', '(last 7 days against the week before)')}</span>
      </p>
      {empty ? (
        <p className="mt-2 flex items-start gap-1.5 text-sm text-ink-600 dark:text-ink-300">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-amber-500" />
          {t(
            'Belum ada pemandu yang nampak bisnes anda minggu ini. Tambah gambar yang jelas, waktu buka dan senarai servis: listing yang lengkap lebih kerap muncul. Kongsi pautan listing anda di WhatsApp dan Facebook juga membantu.',
            'No drivers have seen your business this week yet. Add clear photos, opening hours and a list of services: complete listings show up more often. Sharing your listing link on WhatsApp and Facebook helps too.',
          )}
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm">
            {t(
              `Bisnes anda dilihat ${reach} kali dan ${reached} orang menghubungi atau minta arah.`,
              `Your business was seen ${reach} times and ${reached} people got in touch or asked for directions.`,
            )}
          </p>
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ROWS.map(({ key, icon: Icon, ms, en }) => {
              const cur = week.thisWeek[key];
              const prev = week.lastWeek[key];
              const dir = trend(cur, prev);
              const pct = pctChange(cur, prev);
              return (
                <li key={key} className="rounded-xl bg-ink-100 p-2.5 dark:bg-ink-800">
                  <span className="flex items-center gap-1 text-[11px] text-ink-500"><Icon className="size-3" /> {t(ms, en)}</span>
                  <span className="mt-0.5 flex items-baseline gap-1.5">
                    <span className="text-lg font-bold tabular-nums">{cur}</span>
                    <span
                      className={cn('flex items-center text-[11px] font-semibold', dir === 'up' || dir === 'new' ? 'text-jade-600 dark:text-jade-400' : dir === 'down' ? 'text-red-600 dark:text-red-400' : 'text-ink-400')}
                      title={t(`Minggu lepas: ${prev}`, `Last week: ${prev}`)}
                    >
                      {dir === 'up' || dir === 'new' ? <ArrowUpRight className="size-3" /> : dir === 'down' ? <ArrowDownRight className="size-3" /> : <Minus className="size-3" />}
                      {dir === 'new' ? t('baru', 'new') : dir === 'same' ? t('sama', 'same') : `${pct}%`}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[11px] text-ink-500">{t('Dikira sekali sehari bagi setiap telefon. Kami tidak tahu siapa mereka.', 'Counted once a day per phone. We do not know who they are.')}</p>
        </>
      )}
    </section>
  );
}
