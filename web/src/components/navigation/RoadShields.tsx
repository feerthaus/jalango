import { cn } from '@/lib/cn';
import { parseShields, type ShieldKind } from '@/utils/roadShields';
import { useT } from '@/lib/i18n';

const STYLE: Record<ShieldKind, string> = {
  // Malaysian expressway signs: yellow route badge
  expressway: 'bg-amber-400 text-ink-950 ring-ink-950/80',
  federal: 'bg-white text-ink-950 ring-ink-950/80',
  state: 'bg-white text-ink-950 ring-ink-950/80',
  other: 'bg-ink-700 text-white ring-white/30',
};

/**
 * Route numbers as sign-style badges (E1, E2, J200…) plus a motorway exit number.
 * `large` is for the main instruction banner: the exit badge must be readable at a glance
 * while driving, so it is bigger and orange (it stands out from the green banner and the
 * yellow expressway badges).
 */
export function RoadShields({ roadRef, exits, className, large = false }: { roadRef?: string; exits?: string; className?: string; large?: boolean }) {
  const [t] = useT();
  const shields = parseShields(roadRef);
  const exit = exits?.split(/[;,]/)[0]?.trim();
  if (!shields.length && !exit) return null;
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1 align-middle', className)}>
      {exit && (
        <span className={cn('rounded-md bg-orange-500 font-black text-ink-950 ring-1 ring-white/50', large ? 'px-2.5 py-0.5 text-xl leading-tight' : 'px-1.5 py-px text-[11px]')}>
          Exit {exit}
        </span>
      )}
      {shields.map((s) => (
        <span key={s.text} className={cn('rounded-[5px] font-black leading-tight ring-1', large ? 'px-2 py-0.5 text-base' : 'px-1.5 py-px text-[11px]', STYLE[s.kind])} aria-label={t(`Laluan ${s.text}`, `Route ${s.text}`)}>
          {s.text}
        </span>
      ))}
    </span>
  );
}
