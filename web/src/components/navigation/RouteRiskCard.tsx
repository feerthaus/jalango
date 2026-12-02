import { Cctv, ChevronDown, CloudLightning, CloudRain, ExternalLink, LoaderCircle, MapPinned, ShieldAlert, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { reportMeta, typeLabel } from '@/lib/reportTypes';
import { formatDistance } from '@/utils/geo';
import { STATE_NAMES } from '@/utils/malaysiaState';
import type { RouteRiskState } from '@/hooks/useRouteRisk';
import { AREA_KIND_LABEL, areaTitle } from '@/lib/areaAlertKinds';
import { AreaAlertVote } from '@/components/areaAlerts/AreaAlertVote';
import { ShareCardButton } from '@/components/share/ShareCardButton';
import { SITE_URL } from '@/lib/site';
import { areaCard } from '@/utils/shareCard';

const TONE = {
  clear: 'bg-jade-500/10 text-jade-800 dark:text-jade-200',
  caution: 'bg-amber-400/15 text-amber-900 dark:text-amber-200',
  high: 'bg-red-500/15 text-red-800 dark:text-red-200',
} as const;

/**
 * "Risiko laluan": one card above the route options that sums up the known
 * warnings on the selected route (weather for the states it passes, community
 * reports on it, black spots, AWAS cameras). Tap for the list and the sources.
 */
export function RouteRiskCard({ state, className }: { state: RouteRiskState; className?: string }) {
  const [t, lang] = useT();
  const [open, setOpen] = useState(false);
  const { risk, loading, partial } = state;

  if (loading) {
    return (
      <p className={cn('flex items-center gap-2 rounded-xl bg-ink-500/10 px-3 py-2 text-xs text-ink-600 dark:text-ink-300', className)}>
        <LoaderCircle className="size-4 shrink-0 animate-spin" />
        {t('Menyemak risiko sepanjang laluan…', 'Checking risks along the route…')}
      </p>
    );
  }
  if (!risk) return null;

  const Icon = risk.level === 'clear' ? ShieldCheck : ShieldAlert;
  const title =
    risk.level === 'high'
      ? t('Risiko tinggi di laluan ini', 'High risk on this route')
      : risk.level === 'caution'
        ? t('Berhati-hati di laluan ini', 'Take care on this route')
        : t('Tiada amaran diketahui di laluan ini', 'No known warnings on this route');

  const bits: string[] = [];
  if (risk.weather.length) {
    const w = risk.weather[0].warning;
    bits.push(t(w.title_bm, w.title_en));
  }
  const reportTotal = risk.reports.reduce((n, g) => n + g.count, 0);
  if (reportTotal) bits.push(t(`${reportTotal} laporan`, `${reportTotal} report${reportTotal > 1 ? 's' : ''}`));
  if (risk.areas.length) bits.push(t(`${risk.areas.length} kawasan peringatan`, `${risk.areas.length} warning area${risk.areas.length > 1 ? 's' : ''}`));
  if (risk.hotspots.count) bits.push(t(`${risk.hotspots.count} titik hitam`, `${risk.hotspots.count} black spot${risk.hotspots.count > 1 ? 's' : ''}`));
  if (risk.cameras) bits.push(t(`${risk.cameras} kamera AWAS`, `${risk.cameras} AWAS camera${risk.cameras > 1 ? 's' : ''}`));

  return (
    <div className={cn('rounded-xl', TONE[risk.level], className)}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-start gap-2 px-3 py-2 text-left">
        <Icon className="mt-0.5 size-4 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold leading-tight">{title}</span>
          {bits.length > 0 && <span className="block text-xs">{bits.join(' · ')}</span>}
        </span>
        <ChevronDown className={cn('mt-0.5 size-4 shrink-0 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="space-y-1.5 px-3 pb-3 text-xs leading-snug">
          {risk.weather.map(({ warning, states }) => {
            const WIcon = warning.kind === 'thunderstorm' ? CloudLightning : CloudRain;
            return (
              <p key={warning.id} className="flex items-start gap-2">
                <WIcon className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  <b>{t(warning.title_bm, warning.title_en)}</b> · {states.map((s) => STATE_NAMES[s]).join(', ')} · {t('MetMalaysia', 'MetMalaysia')}
                </span>
              </p>
            );
          })}
          {risk.reports.map((g) => {
            const meta = reportMeta(g.type);
            const RIcon = meta.icon;
            return (
              <p key={g.type} className="flex items-start gap-2">
                <RIcon className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  <b>
                    {typeLabel(meta, lang)} × {g.count}
                  </b>
                  {g.impassable > 0 && t(` (${g.impassable} tak boleh lalu)`, ` (${g.impassable} impassable)`)}
                  {' · '}
                  {t(`pertama ${formatDistance(g.firstAlong)} dari mula`, `first one ${formatDistance(g.firstAlong)} from the start`)} · {t('laporan komuniti', 'community report')}
                </span>
              </p>
            );
          })}
          {risk.areas.map(({ area, enter }) => (
            <div key={area.id} className="flex items-start gap-2">
              <MapPinned className="mt-0.5 size-3.5 shrink-0" />
              <div className="min-w-0 flex-1 space-y-1">
                <p>
                  <b>{t(AREA_KIND_LABEL[area.kind].ms, AREA_KIND_LABEL[area.kind].en)}</b> · {areaTitle(area, lang)} · {t(`anggaran, ${formatDistance(enter)} dari mula`, `approximate, ${formatDistance(enter)} from the start`)}
                </p>
                <p className="opacity-80">
                  {t(`${area.incidents} kejadian dilaporkan`, `${area.incidents} incident${area.incidents > 1 ? 's' : ''} reported`)}
                  {area.fatal > 0 && t(` · ${area.fatal} maut`, ` · ${area.fatal} fatal`)} · {t('Sumber:', 'Source:')}{' '}
                  {area.source_url ? (
                    <a href={area.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 underline">
                      {area.source_name} <ExternalLink className="size-3" />
                    </a>
                  ) : (
                    area.source_name
                  )}
                  {' · '}
                  {area.source_date}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <AreaAlertVote alert={area} compact />
                  <ShareCardButton spec={areaCard(area, lang, SITE_URL)} label={t('Kongsi', 'Share')} className="inline-flex items-center gap-1 rounded-lg bg-black/5 px-2 py-1 text-[11px] font-semibold dark:bg-white/10" />
                </div>
              </div>
            </div>
          ))}
          {risk.hotspots.count > 0 && (
            <p className="flex items-start gap-2">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              <span>
                <b>{t(`${risk.hotspots.count} kawasan kerap kemalangan`, `${risk.hotspots.count} accident black spot${risk.hotspots.count > 1 ? 's' : ''}`)}</b>
                {risk.hotspots.fatal > 0 && t(` (${risk.hotspots.fatal} ada kes maut)`, ` (${risk.hotspots.fatal} with fatal crashes)`)} · {t('rekod komuniti', 'community records')}
              </span>
            </p>
          )}
          {risk.cameras > 0 && (
            <p className="flex items-start gap-2">
              <Cctv className="mt-0.5 size-3.5 shrink-0" />
              <span>
                <b>{t(`${risk.cameras} kamera AWAS/AES`, `${risk.cameras} AWAS/AES camera${risk.cameras > 1 ? 's' : ''}`)}</b> · {t('OpenStreetMap', 'OpenStreetMap')}
              </span>
            </p>
          )}
          {partial && <p className="font-semibold">{t('Sebahagian data tidak dapat dimuat. Ringkasan ini mungkin tidak lengkap.', 'Some data couldn’t be loaded. This summary may be incomplete.')}</p>}
          <p className="opacity-80">
            {t(
              'Berdasarkan amaran MetMalaysia, laporan komuniti yang masih aktif, peringatan kawasan daripada sumber awam (lokasi anggaran) dan data kamera OpenStreetMap. Ia bukan jaminan keselamatan: sentiasa ikut keadaan sebenar jalan.',
              'Based on MetMalaysia warnings, active community reports, warning areas from public sources (approximate locations) and OpenStreetMap camera data. It is not a safety guarantee: always follow the real road conditions.',
            )}
          </p>
        </div>
      )}
    </div>
  );
}
