import { MediaSourceType } from '../types/catalog';

export interface ParsedMediaUrl {
  sourceType: MediaSourceType;
  driveFileId: string;
  isDriveFolder: boolean;
  embedUrl: string | null;
  thumbnailUrl: string | null;
  openUrl: string;
}

export function extractGoogleDriveId(url: string): { id: string; isFolder: boolean } | null {
  const trimmed = url.trim();
  if (!trimmed) return null;

  const folderMatch = trimmed.match(
    /drive\.google\.com\/drive\/(?:u\/\d+\/|mobile\/)?folders\/([a-zA-Z0-9_-]+)/
  );
  if (folderMatch) {
    return { id: folderMatch[1], isFolder: true };
  }

  const fileMatch = trimmed.match(
    /(?:drive|docs)\.google\.com\/(?:a\/[^/]+\/)?file\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/
  );
  if (fileMatch) {
    return { id: fileMatch[1], isFolder: false };
  }

  const openMatch = trimmed.match(
    /(?:drive\.google\.com|drive\.usercontent\.google\.com)\/[^#]*[?&]id=([a-zA-Z0-9_-]+)/
  );
  if (openMatch) {
    return { id: openMatch[1], isFolder: false };
  }

  const lh3Match = trimmed.match(
    /lh3\.googleusercontent\.com\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/
  );
  if (lh3Match) {
    return { id: lh3Match[1], isFolder: false };
  }

  return null;
}

export function extractYouTubeId(url: string): string | null {
  const trimmed = url.trim();
  const watchMatch = trimmed.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/);
  return watchMatch ? watchMatch[1] : null;
}

export function parseMediaUrl(rawUrl: string): ParsedMediaUrl {
  const url = rawUrl.trim();
  const drive = extractGoogleDriveId(url);

  if (drive) {
    if (drive.isFolder) {
      return {
        sourceType: 'drive',
        driveFileId: drive.id,
        isDriveFolder: true,
        embedUrl: `https://drive.google.com/embeddedfolderview?id=${drive.id}#grid`,
        thumbnailUrl: null,
        openUrl: `https://drive.google.com/drive/folders/${drive.id}`,
      };
    }

    return {
      sourceType: 'drive',
      driveFileId: drive.id,
      isDriveFolder: false,
      embedUrl: `https://drive.google.com/file/d/${drive.id}/preview`,
      thumbnailUrl: `https://lh3.googleusercontent.com/d/${drive.id}=w1600`,
      openUrl: `https://drive.google.com/file/d/${drive.id}/view`,
    };
  }

  const ytId = extractYouTubeId(url);
  if (ytId) {
    return {
      sourceType: 'youtube',
      driveFileId: '',
      isDriveFolder: false,
      embedUrl: `https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0`,
      thumbnailUrl: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
      openUrl: url,
    };
  }

  return {
    sourceType: 'direct',
    driveFileId: '',
    isDriveFolder: false,
    embedUrl: url || null,
    thumbnailUrl: url || null,
    openUrl: url,
  };
}

export function getDisplayPhotoUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:')) return trimmed;
  const parsed = parseMediaUrl(trimmed);
  if (parsed.sourceType === 'drive' && parsed.driveFileId && !parsed.isDriveFolder) {
    return `https://lh3.googleusercontent.com/d/${parsed.driveFileId}=w1600`;
  }
  return trimmed;
}

export function getPhotoCandidateUrls(rawUrl: string): string[] {
  const trimmed = rawUrl.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('data:')) return [trimmed];
  const parsed = parseMediaUrl(trimmed);
  if (parsed.sourceType === 'drive' && parsed.driveFileId && !parsed.isDriveFolder) {
    const id = parsed.driveFileId;
    return [
      `https://lh3.googleusercontent.com/d/${id}=w1600`,
      `https://drive.google.com/thumbnail?id=${id}&sz=w1200`,
      `https://drive.usercontent.google.com/download?id=${id}&export=view`,
      `https://drive.google.com/uc?export=view&id=${id}`,
      `https://lh3.googleusercontent.com/d/${id}`,
    ];
  }
  if (parsed.sourceType === 'drive' && parsed.isDriveFolder) {
    return [];
  }
  return [trimmed];
}

export async function testAnyCandidateImageLoads(
  rawUrl: string,
  timeoutMs = 3500
): Promise<boolean> {
  const candidates = getPhotoCandidateUrls(rawUrl);
  if (candidates.length === 0) return false;
  if (candidates[0].startsWith('data:') || candidates[0].startsWith('/')) return true;

  for (const src of candidates.slice(0, 3)) {
    const ok = await new Promise<boolean>((resolve) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      const timer = window.setTimeout(() => {
        img.onload = null;
        img.onerror = null;
        resolve(false);
      }, timeoutMs);
      img.onload = () => {
        window.clearTimeout(timer);
        resolve(img.naturalWidth > 0);
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        resolve(false);
      };
      img.src = src;
    });
    if (ok) return true;
  }
  return false;
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension = 960,
  quality = 0.82,
  maxLength = 180000,
  preserveTransparency = false
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Görsel dosyası okunamadı.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Geçersiz görsel formatı.'));
      img.onload = () => {
        let currentDim = maxDimension;
        let currentQuality = quality;
        let result = '';
        const mimeType = preserveTransparency ? 'image/webp' : 'image/jpeg';

        for (let attempt = 0; attempt < 5; attempt++) {
          const scale = Math.min(1, currentDim / Math.max(img.width, img.height));
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Görsel işlenemedi.'));
            return;
          }
          if (preserveTransparency) {
            ctx.clearRect(0, 0, width, height);
          }
          ctx.drawImage(img, 0, 0, width, height);
          result = canvas.toDataURL(mimeType, currentQuality);
          if (result.length <= maxLength) {
            resolve(result);
            return;
          }
          currentQuality = Math.max(0.45, currentQuality - 0.12);
          currentDim = Math.round(currentDim * 0.8);
        }

        if (result.length > maxLength) {
          reject(new Error('Görsel boyutu çok büyük; lütfen daha küçük bir fotoğraf seçin.'));
          return;
        }
        resolve(result);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
