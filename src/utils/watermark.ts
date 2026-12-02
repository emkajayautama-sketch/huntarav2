import { Unit } from '../types/huntara';
import { getTodayIndonesian } from './formatters';

export function compressImageDataUrl(dataUrl: string, maxWidth = 1280, quality = 0.84): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let width = img.width;
      let height = img.height;
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export async function applyBnpbWatermark(
  imgSource: string,
  unit: Partial<Unit>,
  stageLabel: string,
  gpsOverride?: string,
  dateOverride?: string
): Promise<string> {
  try {
    const baseImg = await loadImage(imgSource);
    const maxW = 1280;
    const scale = baseImg.width > maxW ? maxW / baseImg.width : 1;
    const width = Math.round(baseImg.width * scale);
    const height = Math.round(baseImg.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return imgSource;

    ctx.drawImage(baseImg, 0, 0, width, height);

    const pad = Math.max(16, Math.round(width * 0.02));
    const fontScale = Math.max(0.75, width / 1100);

    // Try drawing BNPB Logo at top-right
    try {
      const logoImg = await loadImage('/assets/logo-bnpb.png');
      const logoSize = Math.round(64 * fontScale);
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.roundRect(width - logoSize - pad - 8, pad - 4, logoSize + 12, logoSize + 12, 8);
      ctx.fill();
      ctx.drawImage(logoImg, width - logoSize - pad - 2, pad + 2, logoSize, logoSize);
      ctx.restore();
    } catch {
      // Fallback badge if logo missing
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(width - 130 * fontScale - pad, pad, 130 * fontScale, 36 * fontScale);
      ctx.fillStyle = '#f97316';
      ctx.font = `bold ${Math.round(14 * fontScale)}px sans-serif`;
      ctx.fillText('BNPB RI • NTT', width - 118 * fontScale - pad, pad + 23 * fontScale);
      ctx.restore();
    }

    // Bottom contrast scrim & geotag metadata block
    const barH = Math.round(118 * fontScale);
    const grad = ctx.createLinearGradient(0, height - barH - 20, 0, height);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0)');
    grad.addColorStop(0.35, 'rgba(15, 23, 42, 0.72)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.92)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, height - barH - 20, width, barH + 20);

    const dateStr =
      dateOverride ||
      `${getTodayIndonesian()} · ${new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      })} WITA`;
    const gpsStr = gpsOverride || unit.koordinatGps || '8°40\'12.4"S 121°19\'38.1"E';
    const unitCode = unit.id ? `${unit.id.toUpperCase()} (BNBA #${unit.noBnba || '-'})` : 'HUNTARA NTT';

    // Left block: Recipient & location
    ctx.fillStyle = '#f97316';
    ctx.font = `bold ${Math.round(15 * fontScale)}px sans-serif`;
    ctx.fillText(`HUNTARA BNPB • PROGRES ${stageLabel.toUpperCase()}`, pad, height - Math.round(76 * fontScale));

    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(20 * fontScale)}px sans-serif`;
    ctx.fillText(`${unit.nama || 'Penerima BNBA'} — ${unitCode}`, pad, height - Math.round(48 * fontScale));

    ctx.fillStyle = '#e2e8f0';
    ctx.font = `${Math.round(14 * fontScale)}px sans-serif`;
    ctx.fillText(
      `Desa ${unit.desa || '-'}, RT ${unit.rt || '-'}, Kec. ${unit.kecamatan || '-'}, ${unit.kabupaten || 'Kab. Nagekeo'}`,
      pad,
      height - Math.round(22 * fontScale)
    );

    // Right block: Date & GPS
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fde047';
    ctx.font = `bold ${Math.round(14 * fontScale)}px monospace`;
    ctx.fillText(`GPS: ${gpsStr}`, width - pad, height - Math.round(48 * fontScale));

    ctx.fillStyle = '#cbd5e1';
    ctx.font = `${Math.round(13 * fontScale)}px sans-serif`;
    ctx.fillText(dateStr, width - pad, height - Math.round(22 * fontScale));
    ctx.textAlign = 'left';

    return canvas.toDataURL('image/jpeg', 0.85);
  } catch {
    return imgSource;
  }
}

export function getBrowserGpsString(): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('GPS tidak didukung di browser ini'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        resolve(`${lat}, ${lng}`);
      },
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });
}
