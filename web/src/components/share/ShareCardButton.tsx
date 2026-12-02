import { Download, ImageIcon, Loader2, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';
import { SITE_HOST } from '@/lib/site';
import type { ShareCardSpec } from '@/utils/shareCard';
import { drawShareCard } from './shareCardImage';
import { ShareSheet } from './ShareSheet';

/**
 * "Kongsi kad": an image warning (report or area) for WhatsApp, Facebook,
 * Instagram, plus the usual link share. The image is made on the phone.
 */
export function ShareCardButton({ spec, className, label }: { spec: ShareCardSpec | null; className?: string; label?: string }) {
  const [t] = useT();
  // the card is fixed when opened, so live updates don't redraw it mid-share
  const [open, setOpen] = useState<ShareCardSpec | null>(null);
  if (!spec) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(spec)} className={className ?? 'inline-flex items-center gap-1.5 rounded-xl bg-ink-100 px-3 py-2 text-sm font-semibold hover:bg-ink-200 dark:bg-ink-800 dark:hover:bg-ink-700'}>
        <ImageIcon className="size-4" /> {label ?? t('Kongsi amaran', 'Share warning')}
      </button>
      {open && <ShareCardSheet spec={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function ShareCardSheet({ spec, onClose }: { spec: ShareCardSpec; onClose: () => void }) {
  const [t] = useT();
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let url: string | null = null;
    let alive = true;
    void drawShareCard(spec, SITE_HOST)
      .then((b) => {
        if (!alive) return;
        url = URL.createObjectURL(b);
        setBlob(b);
        setPreview(url);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [spec]);

  const file = blob ? new File([blob], spec.fileName, { type: 'image/png' }) : null;
  const canShareFile = Boolean(file && typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] }));

  const shareImage = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], text: `${spec.text} ${spec.url}` });
    } catch {
      /* closed */
    }
  };

  return (
    <ShareSheet heading={t('Kongsi amaran', 'Share warning')} content={{ title: spec.title, text: spec.text, url: spec.url }} onClose={onClose}>
      <div className="mb-4 space-y-2">
        {preview ? (
          <img src={preview} alt={t(`Kad amaran: ${spec.title}`, `Warning card: ${spec.title}`)} className="mx-auto max-h-72 rounded-2xl shadow-sm ring-1 ring-ink-200 dark:ring-ink-700" />
        ) : failed ? (
          <p className="text-sm text-ink-500">{t('Gambar tak dapat dibuat pada peranti ini. Kongsi pautan di bawah.', 'Couldn’t make the image on this device. Share the link below.')}</p>
        ) : (
          <p className="flex items-center justify-center gap-2 py-6 text-sm text-ink-500">
            <Loader2 className="size-4 animate-spin" /> {t('Menyediakan gambar…', 'Making the image…')}
          </p>
        )}
        {blob && (
          <div className="grid grid-cols-2 gap-2">
            {canShareFile ? (
              <button type="button" onClick={() => void shareImage()} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-jade-500 px-3 py-2.5 text-sm font-bold text-ink-950">
                <Share2 className="size-4" /> {t('Kongsi gambar', 'Share image')}
              </button>
            ) : null}
            <a href={preview ?? undefined} download={spec.fileName} className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-ink-100 px-3 py-2.5 text-sm font-semibold dark:bg-ink-800 ${canShareFile ? '' : 'col-span-2'}`}>
              <Download className="size-4" /> {t('Simpan gambar', 'Save image')}
            </a>
          </div>
        )}
        <p className="text-[11px] text-ink-500">{t('Atau kongsi pautan sahaja:', 'Or share just the link:')}</p>
      </div>
    </ShareSheet>
  );
}
