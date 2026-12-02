import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useT, type Msg } from '@/lib/i18n';

/** A short list of reasons; the chosen one is recorded with the cancellation (R3). */
export function CancelReasons<R extends string>({
  title,
  reasons,
  onPick,
  onBack,
}: {
  title: string;
  reasons: { id: R; label: Msg; disabled?: boolean; hint?: string }[];
  onPick: (r: R) => Promise<void>;
  onBack: () => void;
}) {
  const [t] = useT();
  const [busy, setBusy] = useState<R | null>(null);
  return (
    <div className="space-y-2 rounded-2xl bg-red-500/5 p-3 text-left ring-1 ring-red-500/20">
      <p className="text-sm font-bold">{title}</p>
      <div className="grid gap-1.5">
        {reasons.map((r) => (
          <button
            key={r.id}
            type="button"
            disabled={busy !== null || r.disabled}
            onClick={async () => {
              setBusy(r.id);
              try {
                await onPick(r.id);
              } finally {
                setBusy(null);
              }
            }}
            className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2.5 text-left text-sm font-semibold ring-1 ring-ink-900/5 disabled:opacity-40 dark:bg-ink-800 dark:ring-white/10"
          >
            <span>
              {t(r.label)}
              {r.hint && <span className="block text-[11px] font-normal text-ink-500">{r.hint}</span>}
            </span>
            {busy === r.id && <Loader2 className="size-4 animate-spin" />}
          </button>
        ))}
      </div>
      <button type="button" onClick={onBack} disabled={busy !== null} className="w-full py-1 text-sm font-semibold text-ink-500">
        {t('Kembali', 'Back')}
      </button>
    </div>
  );
}
