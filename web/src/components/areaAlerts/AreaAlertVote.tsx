import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { fetchMyAreaVotes, voteAreaAlert } from '@/services/areaAlertsService';
import type { AreaAlert } from '@/types';

/**
 * "Masih berlaku?" Ya / Tidak for an area alert. Signed-in users only; each
 * account has one vote per alert (can change it). Only totals are shown.
 */
export function AreaAlertVote({ alert, compact, onVoted }: { alert: AreaAlert; compact?: boolean; onVoted?: () => void }) {
  const [t] = useT();
  const { user } = useAuth();
  const [mine, setMine] = useState<1 | -1 | null>(null);
  const [counts, setCounts] = useState({ yes: alert.confirm_count, no: alert.deny_count });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    void fetchMyAreaVotes([alert.id]).then((v) => alive && setMine(v[alert.id] ?? null));
    return () => {
      alive = false;
    };
  }, [user, alert.id]);

  const vote = async (v: 1 | -1) => {
    if (!user || busy || mine === v) return;
    setBusy(true);
    setError(null);
    try {
      await voteAreaAlert(alert.id, user.id, v);
      setCounts((c) => ({ yes: c.yes + (v === 1 ? 1 : 0) - (mine === 1 ? 1 : 0), no: c.no + (v === -1 ? 1 : 0) - (mine === -1 ? 1 : 0) }));
      setMine(v);
      onVoted?.();
    } catch {
      setError(t('Tak dapat simpan undian. Cuba lagi.', 'Couldn’t save your vote. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const btn = (active: boolean) =>
    cn('flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ring-1 ring-current/30', active ? 'bg-ink-950/10 dark:bg-white/15' : 'opacity-80', busy && 'opacity-50');

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', compact ? 'text-[11px]' : 'text-xs')}>
      <span className="font-semibold">{t('Masih berlaku?', 'Still happening?')}</span>
      {user ? (
        <>
          <button type="button" onClick={() => void vote(1)} aria-pressed={mine === 1} disabled={busy} className={btn(mine === 1)}>
            <ThumbsUp className="size-3" /> {t('Ya', 'Yes')} · {counts.yes}
          </button>
          <button type="button" onClick={() => void vote(-1)} aria-pressed={mine === -1} disabled={busy} className={btn(mine === -1)}>
            <ThumbsDown className="size-3" /> {t('Tidak', 'No')} · {counts.no}
          </button>
        </>
      ) : (
        <span className="opacity-80">
          {t(`Ya ${counts.yes} · Tidak ${counts.no} · log masuk untuk mengesahkan`, `Yes ${counts.yes} · No ${counts.no} · sign in to confirm`)}
        </span>
      )}
      {error && <span className="w-full text-red-700 dark:text-red-300">{error}</span>}
    </div>
  );
}
