import { useEffect, useState } from 'react';

/** Draws a QR from its text (e.g. a DuitNow payload). The QR library loads only when needed. */
export function QrImage({ text, alt, className }: { text: string; alt: string; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void import('qrcode')
      .then((m) => m.toDataURL(text, { errorCorrectionLevel: 'M', margin: 2, width: 640 }))
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(null));
    return () => {
      alive = false;
    };
  }, [text]);
  return src ? <img src={src} alt={alt} className={className} width={640} height={640} /> : <div className={className} aria-label={alt} />;
}

/** Reads the QR text from a photo or screenshot (null when none is found). */
export async function readQrFromFile(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const { default: jsQR } = await import('jsqr');
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' })?.data ?? null;
}
