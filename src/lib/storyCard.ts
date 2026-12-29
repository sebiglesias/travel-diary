import type { TripDay, TripSummary } from '../types';
import { totalTripKm } from './geo';

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const words = text.split(/\s+/);
  let line = '';
  let lines = 0;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines++;
      if (lines >= maxLines) {
        ctx.fillText(`${line.slice(0, -1)}…`, x, y);
        return y + lineHeight;
      }
      ctx.fillText(line, x, y);
      line = word;
      y += lineHeight;
    } else {
      line = candidate;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

async function loadCrossOriginImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Renders a 1080x1920 (9:16) vertical Story card for Instagram Stories / WhatsApp Status
 * and triggers a PNG download.
 */
export async function exportStoryCard(
  trip: TripSummary,
  days: TripDay[],
  selectedDay?: TripDay | null
): Promise<void> {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Deep atmospheric background
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.55, '#1e1b2e');
  grad.addColorStop(1, '#3b0d14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Optional cover photo from selected day or trip
  const heroUrl = selectedDay?.photos[0]?.url || trip.cover_url;
  if (heroUrl) {
    const img = await loadCrossOriginImage(heroUrl);
    if (img) {
      const boxH = 980;
      const scale = Math.max(W / img.width, boxH / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, boxH);
      ctx.clip();
      ctx.drawImage(img, (W - dw) / 2, (boxH - dh) / 2, dw, dh);
      const fade = ctx.createLinearGradient(0, 500, 0, boxH);
      fade.addColorStop(0, 'rgba(15,23,42,0)');
      fade.addColorStop(1, '#181829');
      ctx.fillStyle = fade;
      ctx.fillRect(0, 500, W, boxH - 500);
      ctx.restore();
    }
  }

  // Stylized route minimap silhouette
  const located = days.filter((d) => d.lat != null && d.lng != null);
  if (located.length >= 2) {
    const lats = located.map((d) => d.lat!);
    const lngs = located.map((d) => d.lng!);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const spanLng = Math.max(0.5, maxLng - minLng);
    const spanLat = Math.max(0.5, maxLat - minLat);

    const mapX = 84;
    const mapY = heroUrl ? 1020 : 520;
    const mapW = W - 168;
    const mapH = 380;

    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(mapX, mapY, mapW, mapH, 28);
    ctx.fill();
    ctx.stroke();

    const toXY = (lng: number, lat: number): [number, number] => [
      mapX + 48 + ((lng - minLng) / spanLng) * (mapW - 96),
      mapY + mapH - 48 - ((lat - minLat) / spanLat) * (mapH - 96),
    ];

    ctx.strokeStyle = trip.accent_color || '#f87171';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    located.forEach((d, idx) => {
      const [x, y] = toXY(d.lng!, d.lat!);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    located.forEach((d) => {
      const [x, y] = toXY(d.lng!, d.lat!);
      const isSelected = selectedDay?.id === d.id;
      ctx.fillStyle = isSelected ? '#ffffff' : '#fecaca';
      ctx.beginPath();
      ctx.arc(x, y, isSelected ? 12 : 6, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Badge
  ctx.fillStyle = trip.accent_color || '#dc2626';
  ctx.beginPath();
  ctx.roundRect(84, 100, 290, 56, 28);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('TRAVEL DIARY', 128, 137);

  // Headline
  const textY = heroUrl ? 1470 : 1020;
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 72px "Plus Jakarta Sans", system-ui, sans-serif';
  const heading = selectedDay
    ? `Día ${selectedDay.day_number} · ${selectedDay.base_city || selectedDay.title}`
    : trip.title;
  let y = wrapText(ctx, heading, 84, textY, W - 168, 84, 2);

  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '500 34px "Plus Jakarta Sans", system-ui, sans-serif';
  const sub = selectedDay
    ? selectedDay.title
    : trip.subtitle || `${days.length} días · ${totalTripKm(days).toLocaleString('es-AR')} km`;
  y = wrapText(ctx, sub, 84, y + 12, W - 168, 46, 3);

  // Stats strip & footer URL
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
  const totalPhotos = days.reduce((sum, d) => sum + d.photos.length, 0);
  ctx.fillText(
    `${days.length} días  ·  ${totalPhotos} fotos  ·  ${totalTripKm(days).toLocaleString('es-AR')} km`,
    84,
    H - 148
  );

  ctx.fillStyle = '#fca5a5';
  ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`sebiglesias.com.ar/travel-diary/?t=${trip.slug}`, 84, H - 92);

  const link = document.createElement('a');
  link.download = `${trip.slug}${selectedDay ? `-dia-${selectedDay.day_number}` : ''}-story.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
