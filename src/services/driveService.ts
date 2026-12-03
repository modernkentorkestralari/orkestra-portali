import { setDriveAccessToken } from '../firebase';
import {
  CalendarEvent,
  CatalogProfile,
  CoverSlide,
  HotelContact,
  HotelInquiry,
  MediaItem,
  MusicGroup,
  Musician,
} from '../types/catalog';
import { extractGoogleDriveId } from '../utils/mediaUtils';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

export const DRIVE_ROOT_FOLDER_NAME = 'Modern Kent Orkestrası — Katalog & Arşiv';

export const DRIVE_SUBFOLDERS = {
  general: '01 - Afiş, Logo & Kapak Görselleri',
  musicians: '02 - Kadro Sanatçı Fotoğrafları',
  groups: '03 - Müzik Grupları Görselleri',
  media: '04 - Etkinlik Videoları ve Fotoğrafları',
  texts: '05 - Katalog Bilgileri ve Yazılar',
} as const;

export type DriveFolderCategory = keyof typeof DRIVE_SUBFOLDERS;

export interface DriveFileMeta {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  webContentLink?: string;
  modifiedTime?: string;
  size?: string;
}

export interface DriveFolderTree {
  rootFolderId: string;
  rootFolderUrl: string;
  folders: Record<DriveFolderCategory, string>;
}

export interface DriveSyncResult {
  rootFolderId: string;
  rootFolderUrl: string;
  uploadedCount: number;
  updatedCount: number;
  textFileLink: string;
  jsonFileLink: string;
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function sanitizeFileName(name: string): string {
  return name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .slice(0, 120);
}

async function driveFetch(
  url: string,
  token: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(url, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    setDriveAccessToken(null);
    throw new Error(
      'Google Drive oturum süreniz doldu. Lütfen "Google Drive\'a Bağlan" butonuyla yeniden bağlanın.'
    );
  }

  if (!response.ok) {
    let detail = '';
    try {
      const errJson = (await response.json()) as {
        error?: { message?: string };
      };
      detail = errJson?.error?.message || '';
    } catch {
      detail = response.statusText;
    }
    throw new Error(
      `Google Drive işlemi başarısız (${response.status}): ${detail || 'Bilinmeyen hata'}`
    );
  }

  return response;
}

export async function findOrCreateDriveFolder(
  token: string,
  folderName: string,
  parentId?: string
): Promise<string> {
  const safeName = escapeDriveQueryValue(folderName);
  const parentClause = parentId ? ` and '${escapeDriveQueryValue(parentId)}' in parents` : '';
  const q = `mimeType = 'application/vnd.google-apps.folder' and name = '${safeName}' and trashed = false${parentClause}`;

  const searchRes = await driveFetch(
    `${DRIVE_FILES_API}?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=5`,
    token
  );
  const searchJson = (await searchRes.json()) as { files?: DriveFileMeta[] };
  if (searchJson.files && searchJson.files.length > 0) {
    return searchJson.files[0].id;
  }

  const createRes = await driveFetch(`${DRIVE_FILES_API}?fields=id,name`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });
  const created = (await createRes.json()) as DriveFileMeta;
  return created.id;
}

export async function ensureCatalogDriveTree(
  token: string
): Promise<DriveFolderTree> {
  const rootFolderId = await findOrCreateDriveFolder(token, DRIVE_ROOT_FOLDER_NAME);
  const entries = await Promise.all(
    (Object.keys(DRIVE_SUBFOLDERS) as DriveFolderCategory[]).map(async (key) => {
      const id = await findOrCreateDriveFolder(token, DRIVE_SUBFOLDERS[key], rootFolderId);
      return [key, id] as const;
    })
  );
  const folders = Object.fromEntries(entries) as Record<DriveFolderCategory, string>;
  return {
    rootFolderId,
    rootFolderUrl: `https://drive.google.com/drive/folders/${rootFolderId}`,
    folders,
  };
}

export async function findFileInDriveFolder(
  token: string,
  folderId: string,
  fileName: string
): Promise<string | null> {
  const safeName = escapeDriveQueryValue(fileName);
  const q = `'${escapeDriveQueryValue(folderId)}' in parents and name = '${safeName}' and trashed = false`;
  const res = await driveFetch(
    `${DRIVE_FILES_API}?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=5`,
    token
  );
  const json = (await res.json()) as { files?: DriveFileMeta[] };
  return json.files && json.files.length > 0 ? json.files[0].id : null;
}

export async function setDriveFileAnyoneReader(
  token: string,
  fileId: string
): Promise<boolean> {
  try {
    await driveFetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}/permissions`, token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    });
    return true;
  } catch {
    // Workspace domain kısıtlamaları veya drive.file kapsamı genel paylaşımı engelleyebilir.
    return false;
  }
}

export async function uploadOrUpdateDriveBlob(params: {
  token: string;
  folderId: string;
  fileName: string;
  mimeType: string;
  blob: Blob;
  existingFileId?: string | null;
  makePublic?: boolean;
}): Promise<{ id: string; name: string; webViewLink: string; anyonePublic: boolean }> {
  const { token, folderId, fileName, mimeType, blob, existingFileId, makePublic } = params;
  const cleanName = sanitizeFileName(fileName) || 'dosya';

  const metadata: Record<string, unknown> = {
    name: cleanName,
    mimeType,
  };
  if (!existingFileId) {
    metadata.parents = [folderId];
  }

  let fileMeta: DriveFileMeta;

  if (blob.size <= 4 * 1024 * 1024) {
    const boundary = `mko_drive_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const delimiter = `\r\n--${boundary}\r\n`;
    const closeDelimiter = `\r\n--${boundary}--`;
    const metaPart =
      delimiter +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(metadata) +
      delimiter +
      `Content-Type: ${mimeType}\r\n\r\n`;

    const bodyBlob = new Blob([metaPart, blob, closeDelimiter], {
      type: `multipart/related; boundary=${boundary}`,
    });

    const url = existingFileId
      ? `${DRIVE_UPLOAD_API}/${encodeURIComponent(
          existingFileId
        )}?uploadType=multipart&fields=id,name,webViewLink,mimeType`
      : `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,webViewLink,mimeType`;

    const res = await driveFetch(url, token, {
      method: existingFileId ? 'PATCH' : 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: bodyBlob,
    });
    fileMeta = (await res.json()) as DriveFileMeta;
  } else {
    // Büyük video/dosyalar için Resumable Upload
    const initUrl = existingFileId
      ? `${DRIVE_UPLOAD_API}/${encodeURIComponent(
          existingFileId
        )}?uploadType=resumable&fields=id,name,webViewLink,mimeType`
      : `${DRIVE_UPLOAD_API}?uploadType=resumable&fields=id,name,webViewLink,mimeType`;

    const initRes = await driveFetch(initUrl, token, {
      method: existingFileId ? 'PATCH' : 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(blob.size),
      },
      body: JSON.stringify(metadata),
    });

    const uploadSessionUrl = initRes.headers.get('Location');
    if (!uploadSessionUrl) {
      throw new Error('Google Drive büyük dosya yükleme oturumu başlatılamadı.');
    }

    const putRes = await fetch(uploadSessionUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': mimeType,
      },
      body: blob,
    });
    if (!putRes.ok) {
      throw new Error(`Dosya Google Drive'a yüklenemedi (${putRes.status}).`);
    }
    fileMeta = (await putRes.json()) as DriveFileMeta;
  }

  let anyonePublic = false;
  if (makePublic && fileMeta.id) {
    anyonePublic = await setDriveFileAnyoneReader(token, fileMeta.id);
  }

  return {
    id: fileMeta.id,
    name: fileMeta.name || cleanName,
    webViewLink:
      fileMeta.webViewLink || `https://drive.google.com/file/d/${fileMeta.id}/view`,
    anyonePublic,
  };
}

export async function uploadMediaFileToDrive(params: {
  token: string;
  file: File;
  category?: DriveFolderCategory;
  makePublic?: boolean;
}): Promise<{
  id: string;
  name: string;
  webViewLink: string;
  folderUrl: string;
  anyonePublic: boolean;
}> {
  const { token, file, category = 'media', makePublic = true } = params;
  const tree = await ensureCatalogDriveTree(token);
  const uploaded = await uploadOrUpdateDriveBlob({
    token,
    folderId: tree.folders[category],
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    blob: file,
    makePublic,
  });
  return {
    ...uploaded,
    folderUrl: tree.rootFolderUrl,
  };
}

export async function fetchDriveFileAsDataUrl(
  token: string,
  fileId: string
): Promise<string> {
  const res = await driveFetch(
    `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`,
    token
  );
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Drive görseli okunamadı.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

export async function listRecentAppDriveFiles(
  token: string
): Promise<DriveFileMeta[]> {
  const q = `trashed = false and mimeType != 'application/vnd.google-apps.folder'`;
  const res = await driveFetch(
    `${DRIVE_FILES_API}?q=${encodeURIComponent(
      q
    )}&orderBy=modifiedTime desc&pageSize=25&fields=files(id,name,mimeType,webViewLink,modifiedTime,size)`,
    token
  );
  const json = (await res.json()) as { files?: DriveFileMeta[] };
  return json.files || [];
}

export async function deleteDriveFileById(
  token: string,
  fileId: string
): Promise<void> {
  await driveFetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}`, token, {
    method: 'DELETE',
  });
}

async function resolveImageUrlToBlob(
  url: string,
  token: string
): Promise<{ blob: Blob; ext: string; mimeType: string } | null> {
  const trimmed = url.trim();
  if (!trimmed) return null;

  try {
    if (trimmed.startsWith('data:')) {
      const res = await fetch(trimmed);
      const blob = await res.blob();
      const mimeType = blob.type || 'image/jpeg';
      const ext = mimeType.includes('webp')
        ? 'webp'
        : mimeType.includes('png')
        ? 'png'
        : 'jpg';
      return { blob, ext, mimeType };
    }

    if (trimmed.startsWith('/')) {
      const res = await fetch(trimmed);
      if (!res.ok) return null;
      const blob = await res.blob();
      const mimeType = blob.type || 'image/jpeg';
      const ext = mimeType.includes('png')
        ? 'png'
        : mimeType.includes('webp')
        ? 'webp'
        : 'jpg';
      return { blob, ext, mimeType };
    }

    const driveInfo = extractGoogleDriveId(trimmed);
    if (driveInfo && !driveInfo.isFolder) {
      // Zaten Drive'da kayıtlı ise tekrar yüklemek yerine mevcut halini koruyabiliriz
      return null;
    }

    const res = await fetch(trimmed, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const mimeType = blob.type || 'image/jpeg';
    const ext = mimeType.includes('png')
      ? 'png'
      : mimeType.includes('webp')
      ? 'webp'
      : 'jpg';
    return { blob, ext, mimeType };
  } catch {
    void token;
    return null;
  }
}

export function buildCatalogTextDocument(params: {
  profile: CatalogProfile;
  groups: MusicGroup[];
  musicians: Musician[];
  media: MediaItem[];
  calendarEvents: CalendarEvent[];
  hotelContacts: HotelContact[];
  inquiries: HotelInquiry[];
}): string {
  const { profile, groups, musicians, media, calendarEvents, hotelContacts, inquiries } =
    params;

  const lines: string[] = [
    '============================================================',
    `${profile.title.toUpperCase()} — DİJİTAL KATALOG VE ARŞİV YEDEĞİ`,
    `Oluşturulma Tarihi: ${new Date().toLocaleString('tr-TR')}`,
    '============================================================',
    '',
    '1. GENEL KURUMSAL BİLGİLER, AFİŞ & VİZYON / MİSYON',
    '------------------------------------------------------------',
    `Başlık: ${profile.title}`,
    `Alt Başlık: ${profile.subtitle}`,
    `Afiş Başlığı: ${profile.posterTitle}`,
    `Afiş Açıklaması: ${profile.posterDescription}`,
    `Afiş Buton Metni: ${profile.posterCtaText}`,
    `1. İletişim Yetkilisi: ${profile.contactPersonName || '—'}`,
    `1. Telefon: ${profile.contactPhone}`,
    `2. İletişim Yetkilisi: ${profile.contactPersonName2 || '—'}`,
    `2. Telefon: ${profile.contactPhone2 || '—'}`,
    `E-posta: ${profile.contactEmail}`,
    `Bağlantı / Web: ${profile.contactLink || '—'}`,
    `İletişim Başlığı: ${profile.contactHeadline || '—'}`,
    '',
    `${profile.visionTitle || 'Vizyonumuz'}:`,
    profile.visionText || '—',
    '',
    `${profile.missionTitle || 'Misyonumuz'}:`,
    profile.missionText || '—',
    '',
    `2. MÜZİK GRUPLARI (${groups.length})`,
    '------------------------------------------------------------',
    ...groups.flatMap((g, idx) => [
      `${idx + 1}. ${g.name} [${g.formationType}]`,
      `   Enstrümanlar: ${g.instruments}`,
      `   İdeal Etkinlik: ${g.idealFor} | Süre: ${g.duration}`,
      `   Açıklama: ${g.description}`,
      `   Fotoğraf: ${g.photoUrl ? (g.photoUrl.startsWith('data:') ? '(Yüklü görsel dosya)' : g.photoUrl) : 'Yok'}`,
      '',
    ]),
    `3. ORKESTRA KADROSU (${musicians.length})`,
    '------------------------------------------------------------',
    ...musicians.flatMap((m, idx) => [
      `${idx + 1}. ${m.name} — ${m.instrument}`,
      `   Özgeçmiş: ${m.bio || '—'}`,
      `   Portre: ${m.photoUrl ? (m.photoUrl.startsWith('data:') ? '(Yüklü portre dosya)' : m.photoUrl) : 'Yok'}`,
      '',
    ]),
    `4. VİDEO VE FOTOĞRAF ARŞİVİ (${media.length})`,
    '------------------------------------------------------------',
    ...media.flatMap((item, idx) => [
      `${idx + 1}. ${item.title} (${item.mediaType === 'video' ? 'Video' : 'Fotoğraf'})`,
      `   Etiket: ${item.conceptTag}`,
      `   Bağlantı: ${item.url}`,
      `   Açıklama: ${item.description || '—'}`,
      '',
    ]),
    `5. ETKİNLİK TAKVİMİ (${calendarEvents.length})`,
    '------------------------------------------------------------',
    ...calendarEvents.map(
      (ev, idx) =>
        `${idx + 1}. ${ev.eventDate} | ${ev.timeSlot} | ${ev.title} (${ev.groupName}) [${ev.status}] ${
          ev.notes ? `- Not: ${ev.notes}` : ''
        }`
    ),
    '',
    `6. KAYITLI OTEL & ETKİNLİK KİŞİLERİ (${hotelContacts.length})`,
    '------------------------------------------------------------',
    ...hotelContacts.map(
      (c, idx) =>
        `${idx + 1}. ${c.hotelName} | ${c.email} | Yetkili: ${c.contactPerson || '—'} | Şehir: ${
          c.city || '—'
        }`
    ),
    '',
    `7. GELEN TALEPLER & GERİ ARAMA İSTEKLERİ (${inquiries.length})`,
    '------------------------------------------------------------',
    ...inquiries.map(
      (inq, idx) =>
        `${idx + 1}. ${inq.hotelName} | Yetkili: ${inq.contactName} | Tel: ${
          inq.contactPhone || '—'
        } | E-posta: ${inq.contactEmail || '—'} | Tarih: ${inq.eventDate || '—'} | Durum: ${inq.status}`
    ),
  ];

  return lines.join('\n');
}

export async function syncCatalogEverythingToDrive(params: {
  token: string;
  profile: CatalogProfile;
  coverSlides?: CoverSlide[];
  groups: MusicGroup[];
  musicians: Musician[];
  media: MediaItem[];
  calendarEvents: CalendarEvent[];
  hotelContacts: HotelContact[];
  inquiries: HotelInquiry[];
  onProgress?: (message: string) => void;
}): Promise<DriveSyncResult> {
  const {
    token,
    profile,
    coverSlides: extraCoverSlides,
    groups,
    musicians,
    media,
    calendarEvents,
    hotelContacts,
    inquiries,
    onProgress,
  } = params;

  onProgress?.('Google Drive klasör yapısı hazırlanıyor...');
  const tree = await ensureCatalogDriveTree(token);

  let uploadedCount = 0;
  let updatedCount = 0;

  const upsertBlobInCategory = async (
    category: DriveFolderCategory,
    fileName: string,
    mimeType: string,
    blob: Blob,
    makePublic: boolean
  ) => {
    const folderId = tree.folders[category];
    const existingId = await findFileInDriveFolder(token, folderId, fileName);
    const res = await uploadOrUpdateDriveBlob({
      token,
      folderId,
      fileName,
      mimeType,
      blob,
      existingFileId: existingId,
      makePublic,
    });
    if (existingId) updatedCount++;
    else uploadedCount++;
    return res;
  };

  // 1) Yazılar ve Tüm Katalog Bilgileri (.txt + .json)
  onProgress?.('Tüm yazılar, kadro, gruplar ve takvim bilgileri kaydediliyor...');
  const textContent = buildCatalogTextDocument({
    profile,
    groups,
    musicians,
    media,
    calendarEvents,
    hotelContacts,
    inquiries,
  });
  const textRes = await upsertBlobInCategory(
    'texts',
    'katalog-bilgileri-ve-yazilar.txt',
    'text/plain; charset=utf-8',
    new Blob([textContent], { type: 'text/plain; charset=utf-8' }),
    false
  );

  const jsonPayload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      profile,
      groups,
      musicians,
      media,
      calendarEvents,
      hotelContacts,
      inquiries,
    },
    null,
    2
  );
  const jsonRes = await upsertBlobInCategory(
    'texts',
    'tum-katalog-yedek.json',
    'application/json; charset=utf-8',
    new Blob([jsonPayload], { type: 'application/json; charset=utf-8' }),
    false
  );

  // 2) Logo, Afiş ve Kapak Fotoğrafları
  const slideUrls =
    extraCoverSlides && extraCoverSlides.length > 0
      ? extraCoverSlides.map((s) => s.url)
      : Array.isArray(profile.coverImageUrls) && profile.coverImageUrls.length > 0
      ? profile.coverImageUrls
      : [profile.coverImageUrl];
  const generalImages: { baseName: string; url: string }[] = [
    { baseName: 'orkestra-logosu', url: profile.logoUrl },
    { baseName: 'afis-ana-gorseli', url: profile.posterImageUrl },
    ...slideUrls.filter(Boolean).map((url, idx) => ({
      baseName:
        slideUrls.length > 1
          ? `portal-kapak-fotografi-${idx + 1}`
          : 'portal-kapak-fotografi',
      url,
    })),
  ];

  for (const item of generalImages) {
    if (!item.url) continue;
    const resolved = await resolveImageUrlToBlob(item.url, token);
    if (!resolved) continue;
    onProgress?.(`Drive'a kaydediliyor: ${item.baseName}.${resolved.ext}`);
    await upsertBlobInCategory(
      'general',
      `${item.baseName}.${resolved.ext}`,
      resolved.mimeType,
      resolved.blob,
      true
    );
  }

  // 3) Kadro Sanatçı Fotoğrafları
  for (const musician of musicians) {
    if (!musician.photoUrl) continue;
    const resolved = await resolveImageUrlToBlob(musician.photoUrl, token);
    if (!resolved) continue;
    const fileName = sanitizeFileName(`${musician.name}-${musician.instrument}`) + `.${resolved.ext}`;
    onProgress?.(`Kadro fotoğrafı kaydediliyor: ${musician.name}`);
    await upsertBlobInCategory('musicians', fileName, resolved.mimeType, resolved.blob, true);
  }

  // 4) Müzik Grupları Görselleri
  for (const group of groups) {
    if (!group.photoUrl) continue;
    const resolved = await resolveImageUrlToBlob(group.photoUrl, token);
    if (!resolved) continue;
    const fileName = sanitizeFileName(group.name) + `.${resolved.ext}`;
    onProgress?.(`Grup görseli kaydediliyor: ${group.name}`);
    await upsertBlobInCategory('groups', fileName, resolved.mimeType, resolved.blob, true);
  }

  // 5) Medya Kapak Görselleri ve Fotoğraf Öğeleri
  for (const item of media) {
    if (item.coverUrl) {
      const resolvedCover = await resolveImageUrlToBlob(item.coverUrl, token);
      if (resolvedCover) {
        const fileName = sanitizeFileName(`${item.title}-kapak`) + `.${resolvedCover.ext}`;
        onProgress?.(`Medya kapağı kaydediliyor: ${item.title}`);
        await upsertBlobInCategory(
          'media',
          fileName,
          resolvedCover.mimeType,
          resolvedCover.blob,
          true
        );
      }
    }
    if (item.mediaType === 'photo' && item.url) {
      const resolvedPhoto = await resolveImageUrlToBlob(item.url, token);
      if (resolvedPhoto) {
        const fileName = sanitizeFileName(item.title) + `.${resolvedPhoto.ext}`;
        onProgress?.(`Etkinlik fotoğrafı kaydediliyor: ${item.title}`);
        await upsertBlobInCategory(
          'media',
          fileName,
          resolvedPhoto.mimeType,
          resolvedPhoto.blob,
          true
        );
      }
    }
  }

  return {
    rootFolderId: tree.rootFolderId,
    rootFolderUrl: tree.rootFolderUrl,
    uploadedCount,
    updatedCount,
    textFileLink: textRes.webViewLink,
    jsonFileLink: jsonRes.webViewLink,
  };
}
