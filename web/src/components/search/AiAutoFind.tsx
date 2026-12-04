import { ExternalLink, Loader2, MapPin, Sparkles } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useLocation } from '@/contexts/LocationContext';
import { useT } from '@/lib/i18n';
import { ApiError } from '@/services/apiClient';
import { locateWithAi, type LocateAnswer } from '@/services/placeSuggestService';
import type { Place } from '@/types';

/** One AI lookup per search text per visit (each costs a web search and counts to the daily limit). */
const asked = new Map<string, Promise<LocateAnswer>>();
const key = (q: string) => q.trim().toLowerCase().replace(/\s+/g, ' ');

/** How long the text must stay unchanged before the AI starts (people are still typing) */
const SETTLE_MS = 900;

export function answerToPlace(a: LocateAnswer): Place | null {
  const p = a.precision === 'exact' || a.precision === 'approx' ? a.place : null;
  if (!p) return null;
  return { id: `ai:${p.id}`, name: p.name, address: p.address, coordinates: { lat: p.lat, lng: p.lng }, kind: 'poi', source: p.id.startsWith('jalango:') ? 'jalango' : p.id.startsWith('osm:') ? 'osm' : 'mapbox' };
}

/**
 * Nothing found by JalanGo, Mapbox or OpenStreetMap: the AI looks the place up
 * on the web by itself (never Google Maps) and offers what it finds as a result
 * to tap. Signed-in people only (daily limit); others get `signedOut`.
 * `fallback` (e.g. "paste a Google Maps link") shows when the AI finds no pin.
 */
export function AiAutoFind({ query, onPick, fallback, signedOut }: { query: string; onPick: (p: Place) => void; fallback?: ReactNode; signedOut?: ReactNode }) {
  const [t, lang] = useT();
  const { user } = useAuth();
  const { fix } = useLocation();
  const [state, setState] = useState<{ q: string; answer: LocateAnswer | null; error: string | null } | null>(null);
  const q = query.trim();

  useEffect(() => {
    if (!user || q.length < 3) return;
    let live = true;
    const run = () => {
      const k = key(q);
      let call = asked.get(k);
      if (!call) {
        call = locateWithAi(q, fix?.coordinates ?? null, lang);
        asked.set(k, call);
        // a failed call may be tried again later
        call.catch(() => asked.delete(k));
      }
      setState({ q, answer: null, error: null });
      call
        .then((answer) => live && setState({ q, answer, error: null }))
        .catch((e: unknown) => {
          if (!live) return;
          const code = e instanceof ApiError ? e.code : '';
          setState({ q, answer: null, error: code === 'daily_limit' ? t('Had carian AI hari ini sudah habis.', 'You’ve used today’s AI searches.') : t('Carian AI tak dapat dibuat sekarang.', 'The AI search can’t run right now.') });
        });
    };
    const timer = window.setTimeout(run, asked.has(key(q)) ? 0 : SETTLE_MS);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
    // fix and lang only matter when the search starts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, q]);

  if (!user) {
    return (
      <>
        {signedOut}
        {fallback}
      </>
    );
  }
  const current = state?.q === q ? state : null;
  if (!current || (!current.answer && !current.error)) {
    return (
      <p role="status" className="flex w-full items-center gap-2 rounded-xl bg-violet-500/10 px-3 py-2.5 text-left text-sm text-violet-900 dark:text-violet-100">
        <Loader2 className="size-4 shrink-0 animate-spin" />
        <span>
          {t('Tiada dalam JalanGo, Mapbox atau OpenStreetMap. AI sedang mencari di internet…', 'Not in JalanGo, Mapbox or OpenStreetMap. The AI is searching the internet…')}
          <span className="block text-xs opacity-70">{t('10–20 saat. Bukan dari Google Maps.', '10–20 seconds. Not from Google Maps.')}</span>
        </span>
      </p>
    );
  }
  if (current.error) {
    return (
      <div className="w-full space-y-2">
        <p className="rounded-xl bg-ink-100 px-3 py-2 text-left text-xs text-ink-600 dark:bg-ink-800 dark:text-ink-300">{current.error}</p>
        {fallback}
      </div>
    );
  }
  const answer = current.answer!;
  const place = answerToPlace(answer);
  return (
    <div className="w-full space-y-2 text-left">
      {place ? (
        <button type="button" onClick={() => onPick(place)} className="flex w-full items-start gap-3 rounded-2xl bg-violet-500/10 p-3 text-left">
          <MapPin className="mt-0.5 size-5 shrink-0 text-violet-600" />
          <span className="min-w-0 flex-1">
            <span className={answer.precision === 'exact' ? 'mb-1 inline-block rounded-full bg-jade-500 px-2 py-0.5 text-[11px] font-bold text-ink-950' : 'mb-1 inline-block rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-ink-950'}>
              {answer.precision === 'exact' ? t('AI jumpa di internet', 'Found online by AI') : t('Anggaran: dari alamat di internet', 'Approximate: from an address online')}
            </span>
            <span className="block font-bold text-ink-900 dark:text-ink-50">{place.name}</span>
            <span className="block text-xs text-ink-500">{place.address}</span>
            {answer.precision === 'approx' && <span className="mt-1 block text-[11px] text-amber-800 dark:text-amber-200">{t('Pin di jalan yang sama, mungkin bukan betul-betul di pintu. Semak setibanya di sana.', 'Pinned on the same street, maybe not right at the door. Check when you get there.')}</span>}
          </span>
        </button>
      ) : (
        <div className="rounded-xl bg-ink-100 px-3 py-2 text-xs text-ink-600 dark:bg-ink-800 dark:text-ink-300">
          <p className="flex items-start gap-1.5">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-violet-500" />
            <span>
              {answer.note || t('AI tak dapat pastikan lokasinya di internet.', 'The AI couldn’t pin it down online.')}
              {answer.area && (
                <>
                  {' '}
                  {t('Kawasan:', 'Area:')} <strong>{answer.area}</strong>
                </>
              )}
            </span>
          </p>
        </div>
      )}
      {answer.sources.length > 0 && (
        <p className="flex flex-wrap gap-x-2 text-[11px] text-ink-400">
          {t('Sumber:', 'Sources:')}
          {answer.sources.map((s) => (
            <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-0.5 underline">
              <ExternalLink className="size-3" /> {s.title || safeHost(s.url)}
            </a>
          ))}
        </p>
      )}
      {!place && fallback}
    </div>
  );
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
