import { Link } from 'react-router';
import { ChevronLeft, Loader2, MapPin, Phone, Search } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { LogoMark } from '@/components/brand/LogoMark';
import { usePlaceSearch } from '@/hooks/usePlaceSearch';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import type { Place } from '@/types';

/** Top bar with the DEMO badge and the disclaimer, on every ride demo screen. */
export function DemoHeader({ title, right, live = false }: { title: string; right?: ReactNode; live?: boolean }) {
  const [t] = useT();
  return (
    <header className="safe-top absolute inset-x-0 top-0 z-10 p-3">
      <div className="glass mx-auto flex max-w-md items-center gap-2 rounded-2xl p-2 pr-3 shadow-float">
        <Link to="/" aria-label={t('Kembali ke peta', 'Back to the map')} className="flex shrink-0 items-center gap-0.5 rounded-xl pr-1 hover:bg-ink-500/10">
          <ChevronLeft className="size-4 text-ink-500" />
          <LogoMark className="size-9" />
        </Link>
        <p className="flex-1 text-sm font-bold">{title}</p>
        {right}
        <span className={live ? 'rounded-full bg-jade-500 px-2 py-0.5 text-[11px] font-black text-ink-950' : 'rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-black text-ink-950'}>{live ? t('RINTIS', 'PILOT') : t('DEMO', 'DEMO')}</span>
      </div>
      <p className="mx-auto mt-1.5 max-w-md rounded-xl bg-ink-950/70 px-3 py-1.5 text-center text-[11px] text-white">
        {live
          ? t('JalanGo Ride rintis: ambil di KLIA, KLIA2, Cyberjaya dan Putrajaya. Pemandu disemak JalanGo.', 'JalanGo Ride pilot: pickups at KLIA, KLIA2, Cyberjaya and Putrajaya. Drivers checked by JalanGo.')
          : t('Prototaip untuk demonstrasi sahaja: tiada perkhidmatan sebenar, tiada bayaran.', 'Prototype for demonstration only: no real service, no payment.')}
      </p>
    </header>
  );
}

/** A small place search: type, pick a result. */
export function PlaceSearchBox({
  placeholder,
  onPick,
  limit = 5,
  initialQuery = '',
  large = false,
}: {
  placeholder: string;
  onPick: (p: Place) => void;
  limit?: number;
  /** text to search for straight away (e.g. a recent place tapped) */
  initialQuery?: string;
  /** the main "Ke mana?" box */
  large?: boolean;
}) {
  const [q, setQ] = useState(initialQuery);
  const search = usePlaceSearch(q);
  const shown = q.trim().length >= 2 ? search.results.slice(0, limit) : [];
  return (
    <div className="space-y-1.5">
      <label className={cn('flex items-center gap-2 rounded-2xl bg-ink-50 px-3 ring-1 ring-ink-900/10 dark:bg-ink-800/60 dark:ring-white/10', large ? 'py-3.5' : 'py-2.5')}>
        <Search className={cn('text-ink-400', large ? 'size-5' : 'size-4')} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} className={cn('min-w-0 flex-1 bg-transparent outline-none', large ? 'text-base font-semibold' : 'text-base')} />
        {search.loading && <Loader2 className="size-4 animate-spin text-ink-400" />}
      </label>
      {shown.length > 0 && (
        <ul className="max-h-48 divide-y divide-ink-100 overflow-y-auto rounded-2xl bg-white dark:divide-ink-800 dark:bg-ink-900">
          {shown.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(p);
                  setQ('');
                }}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-ink-50 dark:hover:bg-ink-800"
              >
                <MapPin className="size-4 shrink-0 text-ink-400" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{p.name}</span>
                  {p.address && <span className="block truncate text-xs text-ink-500">{p.address}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The driver's car as the passenger sees it. In simulation the driver is fictional. */
export function DriverCard({ vehicle, plate, simulated, live = false }: { vehicle: string; plate: string; simulated: boolean; live?: boolean }) {
  const [t] = useT();
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-ink-50 p-3 dark:bg-ink-800/60">
      <span className="grid size-11 place-items-center rounded-full bg-jade-500/20 text-lg font-black text-jade-700">{t('P', 'D')}</span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">
          {live && !simulated ? (
            t('Pemandu rintis JalanGo', 'JalanGo pilot driver')
          ) : (
            <>
              {simulated ? t('Pemandu simulasi', 'Simulated driver') : t('Pemandu demo', 'Demo driver')}{' '}
              <span className="rounded bg-amber-400 px-1 text-[10px] font-black text-ink-950">{t('DEMO', 'DEMO')}</span>
            </>
          )}
        </p>
        <p className="truncate text-xs text-ink-500">{vehicle}</p>
        <p className="font-mono text-sm font-bold">{plate}</p>
      </div>
      <span className="grid size-10 place-items-center rounded-full bg-ink-200 text-ink-400 dark:bg-ink-700" title={t('Panggilan tidak tersedia dalam demo', 'Calls are not available in the demo')}>
        <Phone className="size-4" />
      </span>
    </div>
  );
}
