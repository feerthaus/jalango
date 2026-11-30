import { ListOrdered } from 'lucide-react';
import { useState } from 'react';
import { useItinerary } from '@/contexts/ItineraryContext';
import { ItinerarySheet } from './ItinerarySheet';
import { useT } from '@/lib/i18n';

/** "Hentian 2/4 · seterusnya X" while an itinerary is in progress; while driving just "2/4". */
export function ItineraryChip({ compact }: { compact?: boolean }) {
  const [t] = useT();
  const { stops, activeIndex, nextIndex } = useItinerary();
  const [open, setOpen] = useState(false);
  if (stops.length === 0 || nextIndex === -1) return null;
  const doneCount = stops.filter((s) => s.done).length;
  const after = stops.find((s, i) => !s.done && i !== activeIndex);
  if (compact) {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t(`Itinerari: hentian ${Math.min(doneCount + 1, stops.length)} daripada ${stops.length}`, `Itinerary: stop ${Math.min(doneCount + 1, stops.length)} of ${stops.length}`)}
          className="pointer-events-auto flex w-fit items-center gap-1.5 rounded-full bg-violet-700 px-2.5 py-1 text-[11px] font-semibold text-white shadow-float"
        >
          <ListOrdered className="size-3.5" /> {Math.min(doneCount + 1, stops.length)}/{stops.length}
        </button>
        {open && <ItinerarySheet onClose={() => setOpen(false)} />}
      </>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="pointer-events-auto flex w-fit max-w-full items-center gap-2 rounded-full bg-violet-700 py-1.5 pl-3 pr-3 text-xs font-semibold text-white shadow-float">
        <ListOrdered className="size-4 shrink-0" />
        <span className="truncate">
          {t('Hentian', 'Stops')} {Math.min(doneCount + 1, stops.length)}/{stops.length}
          {activeIndex !== -1 && after ? t(` · seterusnya ${after.place.name}`, ` · next ${after.place.name}`) : activeIndex === -1 ? t(` · seterusnya ${stops[nextIndex].place.name}`, ` · next ${stops[nextIndex].place.name}`) : t(' · hentian terakhir', ' · last stop')}
        </span>
      </button>
      {open && <ItinerarySheet onClose={() => setOpen(false)} />}
    </>
  );
}
