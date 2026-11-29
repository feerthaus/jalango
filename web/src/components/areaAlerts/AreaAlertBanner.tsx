import { MapPinned, X } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { AREA_KIND_LABEL, areaTitle } from '@/lib/areaAlertKinds';
import type { AreaNavState } from '@/hooks/useAreaAlertsNav';
import { formatDistance } from '@/utils/geo';
import { AreaAlertVote } from './AreaAlertVote';

/** Navigation banner for a warning area ahead, and the "Masih berlaku?" question after it. */
export function AreaAlertBanner({ state }: { state: AreaNavState }) {
  const [t, lang] = useT();
  const { next, ask, dismissAsk } = state;

  if (ask) {
    return (
      <div role="status" className="pointer-events-auto flex animate-slide-up items-start gap-2 rounded-2xl bg-amber-400 p-3 text-ink-950 shadow-float">
        <MapPinned className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-bold leading-tight">
            {t('Tadi melalui:', 'You just passed:')} {areaTitle(ask, lang)}
          </p>
          <AreaAlertVote alert={ask} onVoted={dismissAsk} />
        </div>
        <button type="button" onClick={dismissAsk} aria-label={t('Tutup', 'Close')} className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-ink-950/10">
          <X className="size-4" />
        </button>
      </div>
    );
  }
  if (!next) return null;
  const a = next.hit.area;
  return (
    <div role="alert" className="pointer-events-auto flex animate-slide-up items-center gap-3 rounded-2xl bg-amber-400 p-3 text-ink-950 shadow-float">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ink-950/10">
        <MapPinned className="size-6" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold leading-tight">
          {t(AREA_KIND_LABEL[a.kind].ms, AREA_KIND_LABEL[a.kind].en)} · {next.inside ? t('anda di kawasan ini', 'you are in this area') : formatDistance(next.distance)}
        </p>
        <p className="truncate text-xs">
          {areaTitle(a, lang)} · {t('anggaran', 'approximate')} · {a.source_name}
        </p>
      </div>
    </div>
  );
}
