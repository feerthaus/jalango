import { Check, CornerUpRight, Store, Heart, ListPlus, Share2, Star, ThumbsUp, TriangleAlert, Users, X } from 'lucide-react';
import { AddAccidentSheet } from '@/components/accidents/AddAccidentSheet';
import { RecommendPlaceSheet } from '@/components/community/RecommendPlaceSheet';
import { FlagButton } from '@/components/moderation/FlagButton';
import { useCommunityPlaces } from '@/contexts/CommunityPlacesContext';
import { useAuth } from '@/contexts/AuthContext';
import { categoryMeta } from '@/lib/communityCategories';
import type { CommunityCategory } from '@/types';
import { useRouting } from '@/contexts/RoutingContext';
import { useConvoy } from '@/contexts/ConvoyContext';
import { useItinerary } from '@/contexts/ItineraryContext';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { kindForCategory, saveClaim, shopTypeForCategory } from '@/lib/businessClaim';
import { placeUrl } from '@/utils/placeLink';
import { ShareSheet } from '@/components/share/ShareSheet';
import { Button } from '@/components/ui/Button';
import { DemoBadge } from '@/components/ui/DemoBadge';
import { useLocation } from '@/contexts/LocationContext';
import { useSavedPlaces } from '@/contexts/SavedPlacesContext';
import type { Place } from '@/types';
import { formatCoordinates, formatDistance, haversineMeters } from '@/utils/geo';
import { placeIcon } from './placeIcon';
import { PoiCheck } from './PoiCheck';
import { PlaceHours } from './PlaceHours';
import { poiIdOf } from '@/services/poiFeedbackService';
import { googleMapsReviewsUrl } from '@/utils/googleMapsLink';
import { useT } from '@/lib/i18n';

/** Bottom card for the selected destination. */
export function PlaceCard({ place, onClose }: { place: Place; onClose: () => void }) {
  const [t] = useT();
  const { fix } = useLocation();
  const { isFavourite, toggleFavourite } = useSavedPlaces();
  const { planRoute } = useRouting();
  const navigate = useNavigate();
  const [sharing, setSharing] = useState(false);
  const [recordingAccident, setRecordingAccident] = useState(false);
  const [recommending, setRecommending] = useState(false);
  const { user } = useAuth();
  const convoy = useConvoy();
  const itinerary = useItinerary();
  const inItinerary = itinerary.has(place);
  const [convoyMsg, setConvoyMsg] = useState<string | null>(null);
  const setForConvoy = (which: 'meet' | 'destination') => {
    const p = { name: place.name, coordinates: place.coordinates };
    (which === 'meet' ? convoy.setMeetPoint(p) : convoy.setDestination(p))
      .then(() => setConvoyMsg(which === 'meet' ? 'Titik berkumpul ditetapkan untuk konvoi.' : 'Destinasi konvoi dikemas kini.'))
      .catch((e: unknown) => setConvoyMsg(e instanceof Error ? e.message : 'Gagal.'));
  };
  const community = useCommunityPlaces();
  const pick = place.source === 'community' ? community.findById(place.id.replace(/^community:/, '')) : undefined;
  const picked = pick ? community.recommended.has(pick.id) : false;
  const Icon = placeIcon(place);
  const saved = isFavourite(place.id);
  const distance = fix ? haversineMeters(fix.coordinates, place.coordinates) : null;
  const coords = formatCoordinates(place.coordinates);

  const share = () => setSharing(true);

  return (
    <article
      aria-label={t(`Tempat dipilih: ${place.name}`, `Selected place: ${place.name}`)}
      className="glass pointer-events-auto animate-slide-up rounded-3xl p-4 shadow-float ring-1 ring-ink-900/5 dark:ring-white/10"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-red-500/10 text-red-500">
          <Icon className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-bold leading-tight">{place.name}</h2>
            {place.source === 'demo' && <DemoBadge label={t('Tempat contoh', 'Sample place')} />}
            {pick && (
              <span className="rounded-full bg-jade-500/15 px-2 py-0.5 text-[11px] font-semibold text-jade-700 dark:text-jade-300">
                {t('Pilihan komuniti ·', 'Community pick ·')} {t(categoryMeta(pick.category).labelMs, categoryMeta(pick.category).label)}
              </span>
            )}
          </div>
          {place.address && <p className="mt-0.5 line-clamp-2 text-sm text-ink-500 dark:text-ink-300">{place.address}</p>}
          <PlaceHours periods={place.openHours} />
          {place.source === 'osm' && <p className="mt-0.5 text-[11px] text-ink-400">{t('Data © penyumbang OpenStreetMap (ODbL)', 'Data © OpenStreetMap contributors (ODbL)')}</p>}
          {pick?.description && <p className="mt-1 text-sm">“{pick.description}”</p>}
          {pick && (
            <div className="mt-1">
              <FlagButton type="place" id={pick.id} isMine={pick.is_mine} />
            </div>
          )}
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500 dark:text-ink-400">
            {distance !== null && (
              <span title={t('Jarak garis lurus dari lokasi anda. Jarak jalan dikira bersama laluan.', 'Straight-line distance from your location. Road distance comes with route calculation.')}>
                <strong className="font-semibold text-ink-800 dark:text-ink-100">{formatDistance(distance)}</strong> {t('dari sini (garis lurus)', 'away (straight line)')}
              </span>
            )}
            <span className="tabular-nums">{coords}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Tutup', 'Close')}
          className="-mr-1 -mt-1 grid size-9 place-items-center rounded-full text-ink-500 hover:bg-ink-100 dark:hover:bg-ink-800"
        >
          <X className="size-5" />
        </button>
      </div>

      <Button className="mt-4 w-full py-3 text-base" onClick={() => planRoute(place)}>
        <CornerUpRight className="size-5" /> {t('Arah', 'Directions')}
      </Button>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <Button variant="secondary" className={saved ? 'text-amber-600 dark:text-amber-400' : undefined} onClick={() => toggleFavourite(place)} aria-pressed={saved}>
          <Star className="size-4" fill={saved ? 'currentColor' : 'none'} />
          {saved ? t('Disimpan', 'Saved') : t('Simpan', 'Save')}
        </Button>
        <Button variant="secondary" onClick={share}>
          <Share2 className="size-4" />
          {t('Kongsi', 'Share')}
        </Button>
        {pick ? (
          <Button
            variant={picked ? 'primary' : 'secondary'}
            aria-pressed={picked}
            disabled={!user || pick.is_mine}
            onClick={() => void community.toggleRecommend(pick.id).catch(() => {})}
            title={!user ? t('Log masuk untuk syorkan', 'Sign in to recommend') : undefined}
          >
            <ThumbsUp className="size-4" /> {pick.recommend_count}
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => setRecommending(true)} disabled={!community.available}>
            <Heart className="size-4" /> {t('Syorkan', 'Recommend')}
          </Button>
        )}
      </div>
      {place.listingId && (
        <Link
          to={`/sewa/${place.listingId}`}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-jade-500/10 px-3 py-2.5 text-sm font-semibold text-jade-800 hover:bg-jade-500/20 dark:text-jade-200"
        >
          <Store className="size-4" /> {t('Lihat bisnes: gambar, waktu buka, WhatsApp', 'View business: photos, hours, WhatsApp')}
        </Link>
      )}
      {poiIdOf(place.id) && <PoiCheck poiId={poiIdOf(place.id)!} unverified={place.unverified} at={place.coordinates} />}
      {poiIdOf(place.id) && (
        <button
          type="button"
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-jade-700 hover:bg-jade-500/10 dark:text-jade-300"
          onClick={() => {
            saveClaim({ poiId: poiIdOf(place.id)!, name: place.name, address: place.address, at: place.coordinates, kind: kindForCategory(place.category), shopType: shopTypeForCategory(place.category) });
            navigate('/business?b=new');
          }}
        >
          <Store className="size-4" /> {t('Ini bisnes saya: daftar percuma', 'This is my business: list it free')}
        </button>
      )}
      <Button variant="secondary" className="mt-2 w-full" onClick={() => !inItinerary && itinerary.add(place)} disabled={inItinerary} aria-pressed={inItinerary}>
        {inItinerary ? <Check className="size-4" /> : <ListPlus className="size-4" />} {inItinerary ? t('Dalam itinerari', 'In itinerary') : t('+ Itinerari', '+ Itinerary')}
      </Button>
      <Button variant="ghost" className="mt-2 w-full text-red-600 dark:text-red-400" onClick={() => setRecordingAccident(true)}>
        <TriangleAlert className="size-4" /> {t('Rekod kemalangan di sini', 'Record an accident here')}
      </Button>
      {recordingAccident && <AddAccidentSheet at={place.coordinates} placeName={place.name} onClose={() => setRecordingAccident(false)} />}
      {place.source !== 'demo' && (
        <a
          href={googleMapsReviewsUrl(place)}
          target="_blank"
          rel="noreferrer"
          className="mt-2 flex items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-semibold text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800"
        >
          <Star className="size-4 text-amber-500" fill="currentColor" /> {t('Waktu buka & review di Google Maps', 'Opening hours & reviews on Google Maps')}
        </a>
      )}
      {convoy.isLeader && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="secondary" className="text-xs text-violet-700 dark:text-violet-300" onClick={() => setForConvoy('meet')}>
            <Users className="size-4" /> {t('Titik berkumpul', 'Meeting point')}
          </Button>
          <Button variant="secondary" className="text-xs text-violet-700 dark:text-violet-300" onClick={() => setForConvoy('destination')}>
            <Users className="size-4" /> {t('Destinasi konvoi', 'Convoy destination')}
          </Button>
          {convoyMsg && <p role="status" className="col-span-2 text-xs text-ink-500">{convoyMsg}</p>}
        </div>
      )}
      {recommending && (
        <RecommendPlaceSheet
          initial={{ name: place.name, address: place.address, coordinates: place.coordinates, category: guessCategory(place.category) }}
          onClose={() => setRecommending(false)}
        />
      )}
      {sharing && (
        <ShareSheet
          heading={t('Kongsi tempat ini', 'Share this place')}
          content={{ title: place.name, text: `📍 ${place.name}${place.address ? ` — ${place.address}` : ''}`, url: placeUrl(place) }}
          onClose={() => setSharing(false)}
        />
      )}
    </article>
  );
}

function guessCategory(category?: string): CommunityCategory | undefined {
  const c = category?.toLowerCase() ?? '';
  if (/restaurant|food|nasi|mamak|eat/.test(c)) return 'food';
  if (/cafe|coffee/.test(c)) return 'cafe';
  if (/hotel|resort|homestay/.test(c)) return 'stay';
  if (/park|beach|waterfall|hill|nature|lake/.test(c)) return 'nature';
  if (/landmark|museum|attraction|mall|tourist/.test(c)) return 'attraction';
  return undefined;
}
