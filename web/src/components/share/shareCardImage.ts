import type { CardTone, ShareCardSpec } from '@/utils/shareCard';

/**
 * Draws a share card (1080×1350, 4:5 for WhatsApp, Facebook and Instagram)
 * in the browser: JalanGo's look, the warning, and where to see it. No
 * server, nothing uploaded.
 */

const W = 1080;
const H = 1350;
const TONE: Record<CardTone, string> = { red: '#ef4444', amber: '#f59e0b', sky: '#0ea5e9', orange: '#f97316', blue: '#3b82f6', ink: '#64748b' };
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function drawShareCard(spec: ShareCardSpec, siteHost: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  const accent = TONE[spec.tone];

  // background
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, W, 18);

  // brand
  const logo = await loadImage('/icons/icon-192.png');
  if (logo) ctx.drawImage(logo, 80, 80, 96, 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 56px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('JalanGo', logo ? 196 : 80, 128);

  // badge
  ctx.font = `800 30px ${FONT}`;
  const badgeW = ctx.measureText(spec.badge).width + 48;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(80, 260, badgeW, 60, 30);
  ctx.fill();
  ctx.fillStyle = spec.tone === 'amber' ? '#0b1220' : '#ffffff';
  ctx.fillText(spec.badge, 104, 291);

  // title
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 96px ${FONT}`;
  let y = 420;
  for (const l of wrap(ctx, `⚠ ${spec.title}`, W - 160).slice(0, 3)) {
    ctx.fillText(l, 80, y);
    y += 108;
  }

  // details
  y += 30;
  ctx.font = `600 46px ${FONT}`;
  for (const [i, text] of spec.lines.entries()) {
    ctx.fillStyle = i === 0 && /TAK BOLEH LALU|IMPASSABLE/.test(text) ? accent : '#e2e8f0';
    for (const l of wrap(ctx, text, W - 160).slice(0, 3)) {
      ctx.fillText(l, 80, y);
      y += 62;
    }
    y += 22;
  }

  // footer
  ctx.fillStyle = '#16233a';
  ctx.fillRect(0, H - 300, W, 300);
  ctx.fillStyle = '#34d399';
  ctx.font = `800 52px ${FONT}`;
  ctx.fillText(siteHost, 80, H - 210);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `500 34px ${FONT}`;
  ctx.fillText(spec.tagline, 80, H - 145);
  ctx.fillStyle = '#94a3b8';
  ctx.font = `400 28px ${FONT}`;
  for (const [i, l] of wrap(ctx, spec.disclaimer, W - 160).slice(0, 2).entries()) ctx.fillText(l, 80, H - 85 + i * 36);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'));
}
