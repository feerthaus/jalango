import { Award, Megaphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { fetchMyReportImpact, nextLevel, reporterLevel, type ReportImpact, type ReporterLevel } from '@/lib/reporterImpact';

const LEVEL_NAME: Record<Exclude<ReporterLevel, 'none'>, [string, string]> = {
  reporter: ['Pelapor', 'Reporter'],
  active: ['Pelapor Aktif', 'Active Reporter'],
  hero: ['Wira Jalan', 'Road Hero'],
};

function useImpact(): ReportImpact | null {
  const { user } = useAuth();
  const [impact, setImpact] = useState<ReportImpact | null>(null);
  useEffect(() => {
    if (!user) {
      setImpact(null);
      return;
    }
    let alive = true;
    void fetchMyReportImpact().then((i) => alive && setImpact(i));
    return () => {
      alive = false;
    };
  }, [user]);
  return impact;
}

/** Profil: your road reports, the drivers they warned, and your badge. Signed-in only. */
export function ReporterImpactCard({ className }: { className?: string }) {
  const [t] = useT();
  const impact = useImpact();
  if (!impact) return null;
  const level = reporterLevel(impact);
  const next = nextLevel(impact);
  const nextText = next
    ? next.reports > 0
      ? t(`${next.reports} laporan lagi untuk lencana ${LEVEL_NAME[next.level][0]}`, `${next.reports} more report${next.reports === 1 ? '' : 's'} to ${LEVEL_NAME[next.level][1]}`)
      : t(`${next.confirms} pengesahan lagi untuk lencana ${LEVEL_NAME[next.level][0]}`, `${next.confirms} more confirmation${next.confirms === 1 ? '' : 's'} to ${LEVEL_NAME[next.level][1]}`)
    : null;

  return (
    <div className={cn('rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-800', className)}>
      <div className="flex items-center gap-3">
        <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl', level === 'none' ? 'bg-ink-100 text-ink-400 dark:bg-ink-800' : 'bg-amber-400/20 text-amber-600 dark:text-amber-400')}>
          <Award className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{level === 'none' ? t('Sumbangan anda', 'Your contribution') : t(LEVEL_NAME[level][0], LEVEL_NAME[level][1])}</p>
          {nextText && <p className="text-xs text-ink-500 dark:text-ink-400">{nextText}</p>}
        </div>
      </div>
      {impact.reports > 0 ? (
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          <Stat value={impact.reports} label={t('laporan', 'reports')} />
          <Stat value={impact.confirms} label={t('disahkan pemandu lain', 'confirmed by others')} />
          <Stat value={impact.alerted} label={t('pemandu diberi amaran', 'drivers warned')} />
        </dl>
      ) : (
        <Link to="/reports" className="mt-3 flex items-center gap-2 text-sm font-semibold text-jade-700 hover:underline dark:text-jade-400">
          <Megaphone className="size-4" /> {t('Nampak sesuatu di jalan? Lapor dan bantu pemandu lain', 'Seen something on the road? Report it and help other drivers')}
        </Link>
      )}
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-xl bg-ink-50 px-1 py-2 dark:bg-ink-800/60">
      <dt className="sr-only">{label}</dt>
      <dd className="text-lg font-bold tabular-nums">{value.toLocaleString('ms-MY')}</dd>
      <dd className="text-[11px] leading-tight text-ink-500 dark:text-ink-400">{label}</dd>
    </div>
  );
}

/** Arrival screen: a thank-you when your reports warned drivers this month, else a nudge to report. Signed-in only. */
export function ReporterThanks() {
  const [t] = useT();
  const impact = useImpact();
  if (!impact) return null;
  if (impact.alerted_30d > 0) {
    return (
      <p className="mt-3 rounded-xl bg-amber-400/15 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
        {t(
          `Terima kasih! Laporan anda bulan ini telah memberi amaran kepada ${impact.alerted_30d} pemandu.`,
          `Thank you! Your reports warned ${impact.alerted_30d} driver${impact.alerted_30d === 1 ? '' : 's'} this month.`,
        )}
      </p>
    );
  }
  if (impact.reports_30d === 0) {
    return <p className="mt-3 text-xs text-ink-500 dark:text-ink-400">{t('Nampak kemalangan atau jalan ditutup? Tekan 📣 untuk lapor. Laporan anda mengubah laluan pemandu lain.', 'Seen an accident or a closed road? Tap 📣 to report it. Your report changes other drivers’ routes.')}</p>;
  }
  return null;
}
