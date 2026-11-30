import { ThumbsDown, ThumbsUp, TriangleAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/lib/i18n';
import { AREA_KIND_LABEL } from '@/lib/areaAlertKinds';
import type { AreaNavState } from '@/hooks/useAreaAlertsNav';
import { fetchMyAreaVotes, voteAreaAlert } from '@/services/areaAlertsService';
import { formatDistance } from '@/utils/geo';

/**
 * While driving: a small icon pill for a warning area ("⚠ Kawasan kerap
 * kemalangan · 300 m"), so the road stays visible. After the area, a small
 * "Masih?" 👍/👎 pill (signed-in users), which closes itself.
 */
export function AreaAlertBanner({ state }: { state: AreaNavState }) {
  const [t] = useT();
  const { next, ask, dismissAsk } = state;
  if (ask) return <AskPill alertId={ask.id} onDone={dismissAsk} />;
  if (!next) return null;
  const label = AREA_KIND_LABEL[next.hit.area.kind];
  return (
    <div role="status" className="pointer-events-auto flex w-fit max-w-full items-center gap-1.5 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-ink-950 shadow-float">
      <TriangleAlert className="size-3.5 shrink-0" />
      <span className="truncate">
        {t(label.ms, label.en)} · {next.inside ? t('di sini', 'here') : formatDistance(next.distance)}
      </span>
    </div>
  );
}

function AskPill({ alertId, onDone }: { alertId: string; onDone: () => void }) {
  const [t] = useT();
  const { user } = useAuth();
  const [mine, setMine] = useState<1 | -1 | null>(null);
  useEffect(() => {
    if (!user) return;
    void fetchMyAreaVotes([alertId]).then((v) => setMine(v[alertId] ?? null));
  }, [user, alertId]);
  if (!user || mine !== null) return null;
  const vote = (v: 1 | -1) => {
    void voteAreaAlert(alertId, user.id, v).catch(() => undefined);
    onDone();
  };
  const btn = 'grid size-6 place-items-center rounded-full bg-ink-950/10';
  return (
    <div role="status" className="pointer-events-auto flex w-fit items-center gap-1.5 rounded-full bg-amber-400 py-1 pl-2.5 pr-1 text-[11px] font-bold text-ink-950 shadow-float">
      <TriangleAlert className="size-3.5 shrink-0" />
      {t('Kawasan tadi masih bahaya?', 'Still risky back there?')}
      <button type="button" onClick={() => vote(1)} aria-label={t('Ya, masih', 'Yes, still')} className={btn}>
        <ThumbsUp className="size-3" />
      </button>
      <button type="button" onClick={() => vote(-1)} aria-label={t('Tidak lagi', 'Not any more')} className={btn}>
        <ThumbsDown className="size-3" />
      </button>
      <button type="button" onClick={onDone} aria-label={t('Tutup', 'Close')} className={btn}>
        <X className="size-3" />
      </button>
    </div>
  );
}
