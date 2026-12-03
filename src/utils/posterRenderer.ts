import { CatalogProfile } from '../types/catalog';
import { getDisplayPhotoUrl } from './mediaUtils';

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderPosterToPngBlob(profile: CatalogProfile): Promise<{
  blob: Blob;
  dataUrl: string;
  imageFallbackUsed: boolean;
}> {
  const width = 1000;
  const height = 1400;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Afiş görseli oluşturulamadı.');
  }

  // Arka plan: Gece laciverti
  ctx.fillStyle = '#06111B';
  ctx.fillRect(0, 0, width, height);

  // Opsiyonel Orkestra Logosu ve Üst Fotoğraf Yükleme
  const rawImgUrl = getDisplayPhotoUrl(profile.posterImageUrl) || '/assets/catalog/stage-ballroom.jpg';
  let img = await loadImageSafe(rawImgUrl);
  let imageFallbackUsed = false;
  if (!img && rawImgUrl !== '/assets/catalog/stage-ballroom.jpg') {
    img = await loadImageSafe('/assets/catalog/stage-ballroom.jpg');
    imageFallbackUsed = true;
  }

  const rawLogoUrl = profile.logoUrl ? getDisplayPhotoUrl(profile.logoUrl) : '';
  const logoImg = rawLogoUrl ? await loadImageSafe(rawLogoUrl) : null;

  // Logo varsa fotoğraf alanı biraz kısılır ve logo hemen yazının üstüne yerleşir
  const photoTop = 64;
  const photoHeight = logoImg ? 540 : 640;
  const photoX = 64;
  const photoW = width - 128;

  if (img) {
    const imgRatio = img.width / img.height;
    const boxRatio = photoW / photoHeight;
    let drawW = photoW;
    let drawH = photoHeight;
    let offsetX = photoX;
    let offsetY = photoTop;
    if (imgRatio > boxRatio) {
      drawW = photoHeight * imgRatio;
      offsetX = photoX - (drawW - photoW) / 2;
    } else {
      drawH = photoW / imgRatio;
      offsetY = photoTop - (drawH - photoHeight) / 2;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(photoX, photoTop, photoW, photoHeight);
    ctx.clip();
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  } else {
    const grad = ctx.createLinearGradient(0, photoTop, 0, photoTop + photoHeight);
    grad.addColorStop(0, '#12263A');
    grad.addColorStop(1, '#06111B');
    ctx.fillStyle = grad;
    ctx.fillRect(photoX, photoTop, photoW, photoHeight);
  }

  // Fotoğraf alt geçiş gölgesi
  const fadeGrad = ctx.createLinearGradient(0, photoTop + photoHeight - 180, 0, photoTop + photoHeight);
  fadeGrad.addColorStop(0, 'rgba(6, 17, 27, 0)');
  fadeGrad.addColorStop(1, 'rgba(6, 17, 27, 1)');
  ctx.fillStyle = fadeGrad;
  ctx.fillRect(photoX, photoTop + photoHeight - 180, photoW, 180);

  // Art Deco Altın Çift Çerçeve
  ctx.strokeStyle = 'rgba(212, 175, 106, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  ctx.strokeStyle = 'rgba(212, 175, 106, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(50, 50, width - 100, height - 100);

  let textStartY = 768;

  // Logo Üst Kısımda Ortalı, Yuvarlak Çerçeve İçinde (Dışarı Taşmadan)
  if (logoImg) {
    const diameter = 96;
    const radius = diameter / 2;
    const logoX = width / 2;
    const logoY = photoTop + photoHeight + 20;
    const centerY = logoY + radius;

    const coverScale = Math.max(diameter / logoImg.width, diameter / logoImg.height);
    const drawW = logoImg.width * coverScale;
    const drawH = logoImg.height * coverScale;

    ctx.save();
    ctx.beginPath();
    ctx.arc(logoX, centerY, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = '#06111B';
    ctx.fillRect(logoX - radius, logoY, diameter, diameter);
    ctx.drawImage(logoImg, logoX - drawW / 2, centerY - drawH / 2, drawW, drawH);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(212, 175, 106, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(logoX, centerY, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    textStartY = logoY + diameter + 40;
  }

  // Altın Metinler
  ctx.textAlign = 'center';

  ctx.fillStyle = '#D4AF6A';
  ctx.font = '600 22px Georgia, serif';
  ctx.fillText(profile.subtitle.toUpperCase(), width / 2, textStartY);

  ctx.fillStyle = '#F5EFE6';
  ctx.font = '600 44px Georgia, serif';
  const titleLines = wrapLines(ctx, profile.title, width - 180);
  let cursorY = textStartY + 62;
  for (const line of titleLines.slice(0, 2)) {
    ctx.fillText(line, width / 2, cursorY);
    cursorY += 54;
  }

  // Altın Elmas Ayraç
  const divY = cursorY + 12;
  ctx.strokeStyle = 'rgba(212, 175, 106, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 140, divY);
  ctx.lineTo(width / 2 - 16, divY);
  ctx.moveTo(width / 2 + 16, divY);
  ctx.lineTo(width / 2 + 140, divY);
  ctx.stroke();

  ctx.save();
  ctx.translate(width / 2, divY);
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-6, -6, 12, 12);
  ctx.restore();

  // Poster Başlık
  ctx.fillStyle = '#D4AF6A';
  ctx.font = '500 34px Georgia, serif';
  ctx.fillText(profile.posterTitle, width / 2, divY + 66);

  // Poster Açıklama
  ctx.fillStyle = 'rgba(245, 239, 230, 0.88)';
  ctx.font = '400 22px sans-serif';
  const descLines = wrapLines(ctx, profile.posterDescription, width - 200);
  let descY = divY + 114;
  for (const line of descLines.slice(0, 4)) {
    ctx.fillText(line, width / 2, descY);
    descY += 32;
  }

  // CTA Kutusu
  const ctaY = 1205;
  ctx.fillStyle = '#D4AF6A';
  ctx.fillRect(width / 2 - 180, ctaY, 360, 56);
  ctx.fillStyle = '#06111B';
  ctx.font = '700 20px sans-serif';
  ctx.fillText(profile.posterCtaText || 'Portala Giriş Yap', width / 2, ctaY + 35);

  // İletişim Satırı
  ctx.fillStyle = 'rgba(212, 175, 106, 0.85)';
  ctx.font = '400 18px sans-serif';
  const phoneLine = [profile.contactPhone, profile.contactPhone2]
    .map((p) => p?.trim())
    .filter(Boolean)
    .join(' / ');
  ctx.fillText(
    phoneLine ? `${profile.contactEmail}   ·   ${phoneLine}` : profile.contactEmail,
    width / 2,
    1315
  );

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('PNG oluşturulamadı.'));
    }, 'image/png');
  });

  return { blob, dataUrl, imageFallbackUsed };
}
