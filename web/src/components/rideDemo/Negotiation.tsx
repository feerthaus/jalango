import { Lock, Minus, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import type { Negotiation, Side } from '@/services/rideDemoService';
import { clampOffer, fareSplit, roundsLeft, secondsLeft, stepOffer, type FareBounds } from '@/utils/negotiation';

const rm = (n: number | null | undefined) => `RM ${Number(n ?? 0).toFixed(2)}`;

/** Re-render every second (offer countdowns). */
function useTick() {
  const [, set] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => set((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
}

/** − amount + within the bounds. */
export function OfferStepper({ value, onChange, bounds, label }: { value: number; onChange: (v: number) => void; bounds: FareBounds; label: string }) {
  const [t] = useT();
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => onChange(stepOffer(value, -1, bounds))} disabled={value <= bounds.floor} aria-label={t('Kurangkan RM1', 'Lower by RM1')} className="grid size-9 place-items-center rounded-full bg-ink-500/10 disabled:opacity-30">
        <Minus className="size-4" />
      </button>
      <label className="flex-1 text-center">
        <span className="sr-only">{label}</span>
        <input
          type="number"
          inputMode="decimal"
          step={bounds.roundTo}
          min={bounds.floor}
          max={bounds.ceiling}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onBlur={() => onChange(clampOffer(value, bounds))}
          aria-label={label}
          className="w-full rounded-xl bg-ink-50 px-2 py-1.5 text-center text-lg font-black tabular-nums ring-1 ring-ink-900/10 dark:bg-ink-800 dark:ring-white/10"
        />
      </label>
      <button type="button" onClick={() => onChange(stepOffer(value, 1, bounds))} disabled={value >= bounds.ceiling} aria-label={t('Tambah RM1', 'Raise by RM1')} className="grid size-9 place-items-center rounded-full bg-ink-500/10 disabled:opacity-30">
        <Plus className="size-4" />
      </button>
    </div>
  );
}

/**
 * The negotiation as one side sees it: JalanGo's recommendation, the offers so
 * far, and — on your turn — Accept / Counter / Reject with a countdown.
 */
export function NegotiationBox({
  n,
  busy,
  onAccept,
  onCounter,
  onReject,
}: {
  n: Negotiation;
  busy: boolean;
  onAccept: (offerId: string) => void;
  onCounter: (offerId: string, amount: number) => void;
  onReject: (offerId: string) => void;
}) {
  const [t] = useT();
  useTick();
  const cur = n.current;
  const [amount, setAmount] = useState(Number(cur?.amount ?? n.recommended ?? 0));
  useEffect(() => setAmount(Number(cur?.amount ?? n.recommended ?? 0)), [cur?.id, cur?.amount, n.recommended]);

  const who = (by: Side) => (by === n.role ? t('Anda', 'You') : by === 'driver' ? t('Pemandu', 'Driver') : t('Penumpang', 'Passenger'));
  const other = n.role === 'passenger' ? t('pemandu', 'the driver') : t('penumpang', 'the passenger');
  const bounds: FareBounds = { floor: Number(n.floor ?? 0), ceiling: Number(n.ceiling ?? 0), roundTo: Number(n.round_to || 0.5) };
  const myTurn = Boolean(cur && cur.by !== n.role);
  const left = secondsLeft(cur?.expires_at);
  const canCounter = cur ? roundsLeft(cur.round, n.max_rounds) > 0 : false;
  // the history of this negotiation only (a passenger may see earlier drivers' rounds too)
  const shown = n.history.slice(-6);

  return (
    <div className="space-y-2 rounded-2xl bg-amber-500/10 p-3 ring-1 ring-amber-500/40">
      <p className="flex items-center justify-between text-xs font-semibold">
        <span>{t('Rundingan harga · DEMO', 'Fare negotiation · DEMO')}</span>
        <span className="text-ink-500">
          {t('Cadangan JalanGo', 'JalanGo recommends')} <b className="tabular-nums">{rm(n.recommended)}</b>
        </span>
      </p>
      {shown.length > 0 && (
        <ol className="flex flex-wrap gap-1 text-[11px]" aria-label={t('Sejarah tawaran', 'Offer history')}>
          {shown.map((h, i) => (
            <li
              key={`${h.at}-${i}`}
              className={cn(
                'rounded-full px-2 py-0.5 tabular-nums',
                h.status === 'accepted' ? 'bg-jade-500/20 font-bold' : h.status === 'pending' ? 'bg-white font-bold ring-1 ring-amber-500 dark:bg-ink-800' : 'bg-ink-500/10 text-ink-500',
                (h.status === 'countered' || h.status === 'rejected' || h.status === 'expired') && 'line-through',
              )}
            >
              {who(h.by)} {rm(h.amount)}
            </li>
          ))}
        </ol>
      )}
      {cur && !myTurn && (
        <p className="text-sm">
          {t(`Tawaran anda ${rm(cur.amount)}: menunggu jawapan ${other}…`, `Your offer ${rm(cur.amount)}: waiting for ${other}…`)} <span className="tabular-nums text-ink-500">{left}s</span>
        </p>
      )}
      {cur && myTurn && (
        <>
          <p className="flex items-center justify-between text-sm font-bold">
            <span>{t(`Tawaran ${other}: ${rm(cur.amount)}`, `Offer from ${other}: ${rm(cur.amount)}`)}</span>
            <span className="tabular-nums">{left}s</span>
          </p>
          <div className="h-1 overflow-hidden rounded-full bg-ink-500/20">
            <div className="h-full bg-amber-500 transition-all" style={{ width: `${Math.min(100, (left / Math.max(1, n.offer_ttl_s)) * 100)}%` }} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => onReject(cur.id)} className="rounded-xl bg-ink-500/15 py-2.5 text-sm font-semibold">
              {t('Tolak', 'Reject')}
            </button>
            <button type="button" disabled={busy || left === 0} onClick={() => onAccept(cur.id)} className="rounded-xl bg-jade-500 py-2.5 text-sm font-bold text-ink-950">
              {t(`Terima ${rm(cur.amount)}`, `Accept ${rm(cur.amount)}`)}
            </button>
          </div>
          {canCounter ? (
            <div className="space-y-1.5">
              <OfferStepper value={amount} onChange={setAmount} bounds={bounds} label={t('Tawaran balas (RM)', 'Counter-offer (RM)')} />
              <button
                type="button"
                disabled={busy || left === 0 || clampOffer(amount, bounds) === Number(cur.amount)}
                onClick={() => onCounter(cur.id, clampOffer(amount, bounds))}
                className="w-full rounded-xl bg-amber-500 py-2 text-sm font-bold text-ink-950 disabled:opacity-40"
              >
                {t(`Tawar balas ${rm(clampOffer(amount, bounds))}`, `Counter ${rm(clampOffer(amount, bounds))}`)}
              </button>
              <p className="text-[11px] text-ink-500">
                {t(`Had ${rm(bounds.floor)}–${rm(bounds.ceiling)} · ${roundsLeft(cur.round, n.max_rounds)} tawaran balas lagi`, `Range ${rm(bounds.floor)}–${rm(bounds.ceiling)} · ${roundsLeft(cur.round, n.max_rounds)} counter-offers left`)}
              </p>
            </div>
          ) : (
            <p className="text-[11px] text-ink-500">{t('Pusingan terakhir: terima atau tolak.', 'Last round: accept or reject.')}</p>
          )}
        </>
      )}
    </div>
  );
}

/** The locked fare and how it splits. Demo: nothing is charged and no commission is collected. */
export function FareBreakdown({ n, perspective }: { n: Negotiation; perspective: Side }) {
  const [t] = useT();
  if (n.agreed_fare == null) return null;
  const toll = Number(n.toll_amount ?? 0);
  const s = fareSplit(Number(n.agreed_fare), toll, Number(n.commission_rate), { commission: n.commission_amount, driverNet: n.driver_net });
  const pct = Math.round(Number(n.commission_rate) * 1000) / 10;
  const tollLabel = n.toll_exact === false ? t('Tol (anggaran)', 'Tolls (estimate)') : t('Tol', 'Tolls');
  return (
    <div className="space-y-1 rounded-2xl bg-jade-500/10 p-3 text-sm">
      <p className="flex items-center gap-1.5 font-black">
        <Lock className="size-4" /> {t(`Harga dipersetujui ${rm(n.agreed_fare)}`, `Agreed fare ${rm(n.agreed_fare)}`)}
      </p>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 text-xs tabular-nums">
        {toll > 0 && (
          <>
            <dt className="text-ink-500">{tollLabel}</dt>
            <dd>{rm(toll)}</dd>
          </>
        )}
        {perspective === 'passenger' ? (
          <>
            <dt className="font-semibold">{t('Jumlah anda', 'Your total')}</dt>
            <dd className="font-semibold">{rm(s.passengerTotal)}</dd>
          </>
        ) : (
          <>
            <dt className="text-ink-500">{t(`Komisen JalanGo ${pct}% (tol tidak dikira)`, `JalanGo commission ${pct}% (tolls excluded)`)}</dt>
            <dd>−{rm(s.commission)}</dd>
            <dt className="font-semibold">{t('Anda terima', 'You receive')}</dt>
            <dd className="font-semibold">{rm(s.driverTotal)}</dd>
          </>
        )}
      </dl>
      <p className="text-[11px] text-ink-500">{t('DEMO: tiada bayaran dibuat dan tiada komisen dikutip.', 'DEMO: no payment is made and no commission is collected.')}</p>
    </div>
  );
}
