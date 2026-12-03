import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_CALENDAR_EVENTS,
  DEFAULT_CATALOG_PROFILE,
  DEFAULT_GROUPS,
  DEFAULT_MEDIA,
  DEFAULT_MUSICIANS,
} from '../data/defaultCatalog';
import {
  clearFirestoreQuotaError,
  db,
  handleFirestoreError,
  OperationType,
  reportFirestoreQuotaError,
} from '../firebase';
import {
  CalendarEvent,
  CatalogProfile,
  CoverSlide,
  EMAIL_REGEX,
  FIELD_LIMITS,
  HotelContact,
  HotelInquiry,
  InquiryStatus,
  MediaItem,
  MusicGroup,
  Musician,
  PortalAnalytics,
  VisitEvent,
} from '../types/catalog';
import {
  doesEventMatchGroup,
  formatTurkishDate,
  normalizeGroupKey,
} from '../utils/calendarUtils';
import { parseMediaUrl } from '../utils/mediaUtils';

function clampString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

function normalizeProfileData(raw: Partial<CatalogProfile>): CatalogProfile {
  const fallbackSingle = raw.coverImageUrl || DEFAULT_CATALOG_PROFILE.coverImageUrl;
  const rawSlides = Array.isArray(raw.coverImageUrls)
    ? raw.coverImageUrls
        .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
        .slice(0, FIELD_LIMITS.coverImageUrlsMaxCount)
    : [];
  const normalizedSlides = rawSlides.length > 0 ? rawSlides : [fallbackSingle];
  return {
    ...DEFAULT_CATALOG_PROFILE,
    ...raw,
    contactPhone2: typeof raw.contactPhone2 === 'string' ? raw.contactPhone2 : '',
    contactPersonName2: typeof raw.contactPersonName2 === 'string' ? raw.contactPersonName2 : '',
    coverImageUrl: normalizedSlides[0] || fallbackSingle,
    coverImageUrls: normalizedSlides,
  };
}

function normalizeMediaItemDoc(id: string, data: Partial<Omit<MediaItem, 'id'>>): MediaItem {
  return {
    title: data.title ?? 'Orkestra Performansı',
    mediaType: data.mediaType === 'video' ? 'video' : 'photo',
    sourceType: data.sourceType ?? 'direct',
    url: data.url ?? '',
    driveFileId: data.driveFileId ?? '',
    coverUrl: data.coverUrl ?? '',
    groupId: data.groupId ?? '',
    conceptTag: data.conceptTag ?? '',
    description: data.description ?? '',
    sortOrder: data.sortOrder ?? 0,
    createdAt: data.createdAt,
    id,
  };
}

const PUBLIC_CATALOG_CACHE_KEY = 'mko_public_catalog_v1';

export interface CachedPublicCatalog {
  profile: CatalogProfile;
  coverSlides: CoverSlide[];
  groups: MusicGroup[];
  musicians: Musician[];
  media: MediaItem[];
  calendarEvents: CalendarEvent[];
  hasProfile: boolean;
  hasCoverSlides: boolean;
  hasGroups: boolean;
  hasMusicians: boolean;
  hasMedia: boolean;
  hasCalendar: boolean;
  savedAt: number;
}

export function loadCachedPublicCatalog(): CachedPublicCatalog | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PUBLIC_CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedPublicCatalog>;
    if (!parsed || !parsed.profile || typeof parsed.profile !== 'object') return null;
    return {
      profile: normalizeProfileData(parsed.profile),
      coverSlides: Array.isArray(parsed.coverSlides) ? parsed.coverSlides : [],
      groups: Array.isArray(parsed.groups) ? parsed.groups : [],
      musicians: Array.isArray(parsed.musicians) ? parsed.musicians : [],
      media: Array.isArray(parsed.media) ? parsed.media : [],
      calendarEvents: Array.isArray(parsed.calendarEvents) ? parsed.calendarEvents : [],
      hasProfile: Boolean(parsed.hasProfile),
      hasCoverSlides: Boolean(parsed.hasCoverSlides),
      hasGroups: Boolean(parsed.hasGroups),
      hasMusicians: Boolean(parsed.hasMusicians),
      hasMedia: Boolean(parsed.hasMedia),
      hasCalendar: Boolean(parsed.hasCalendar),
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveCachedPublicCatalog(data: Omit<CachedPublicCatalog, 'savedAt'>): void {
  if (typeof window === 'undefined') return;
  if (
    !data.hasProfile &&
    !data.hasCoverSlides &&
    !data.hasGroups &&
    !data.hasMusicians &&
    !data.hasMedia &&
    !data.hasCalendar
  ) {
    return;
  }
  const payload: CachedPublicCatalog = { ...data, savedAt: Date.now() };
  try {
    window.localStorage.setItem(PUBLIC_CATALOG_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Eğer tarayıcı localStorage limiti aşılırsa büyük base64 görselleri hariç tutarak metin/Drive verilerini koru
    try {
      const stripHeavyDataUri = (val: string) =>
        val.startsWith('data:') && val.length > 120000 ? '' : val;
      const compact: CachedPublicCatalog = {
        ...payload,
        profile: {
          ...payload.profile,
          logoUrl: stripHeavyDataUri(payload.profile.logoUrl),
          coverImageUrl: stripHeavyDataUri(payload.profile.coverImageUrl) || DEFAULT_CATALOG_PROFILE.coverImageUrl,
          coverImageUrls: payload.profile.coverImageUrls
            .map(stripHeavyDataUri)
            .filter(Boolean),
          posterImageUrl:
            stripHeavyDataUri(payload.profile.posterImageUrl) ||
            DEFAULT_CATALOG_PROFILE.posterImageUrl,
        },
        coverSlides: payload.coverSlides.map((s) => ({
          ...s,
          url: stripHeavyDataUri(s.url) || DEFAULT_CATALOG_PROFILE.coverImageUrl,
        })),
        groups: payload.groups.map((g) => ({
          ...g,
          photoUrl: stripHeavyDataUri(g.photoUrl),
        })),
        musicians: payload.musicians.map((m) => ({
          ...m,
          photoUrl: stripHeavyDataUri(m.photoUrl),
        })),
        media: payload.media.map((m) => ({
          ...m,
          coverUrl: stripHeavyDataUri(m.coverUrl || ''),
        })),
      };
      window.localStorage.setItem(PUBLIC_CATALOG_CACHE_KEY, JSON.stringify(compact));
    } catch {
      // Depolama tamamen kapalıysa sessizce geç
    }
  }
}

function handleSubscriptionError(
  error: unknown,
  operationType: OperationType,
  path: string
): void {
  if (reportFirestoreQuotaError(error)) {
    console.warn(`Firestore günlük okuma kotası aşıldı (${path}).`);
    return;
  }
  const code = (error as { code?: string })?.code || '';
  if (code === 'permission-denied' || code === 'unauthenticated') {
    handleFirestoreError(error, operationType, path);
  }
  console.warn(`Firestore dinleme hatası (${path}):`, error);
}

export interface ServerCatalogSnapshot {
  profile?: { data: CatalogProfile; exists: boolean };
  coverSlides?: { rows: CoverSlide[]; exists: boolean };
  groups?: { rows: MusicGroup[]; exists: boolean };
  musicians?: { rows: Musician[]; exists: boolean };
  media?: { rows: MediaItem[]; exists: boolean };
  calendarEvents?: { rows: CalendarEvent[]; exists: boolean };
}

export async function fetchPublicCatalogSnapshotFromServer(): Promise<ServerCatalogSnapshot> {
  const [profileRes, slidesRes, groupsRes, musiciansRes, mediaRes, calendarRes] =
    await Promise.allSettled([
      getDocFromServer(doc(db, 'catalog', 'main')),
      getDocsFromServer(query(collection(db, 'cover_slides'), orderBy('sortOrder', 'asc'))),
      getDocsFromServer(query(collection(db, 'groups'), orderBy('sortOrder', 'asc'))),
      getDocsFromServer(query(collection(db, 'musicians'), orderBy('sortOrder', 'asc'))),
      getDocsFromServer(query(collection(db, 'media'), orderBy('sortOrder', 'asc'))),
      getDocsFromServer(query(collection(db, 'calendar_events'), orderBy('eventDate', 'asc'))),
    ]);

  const result: ServerCatalogSnapshot = {};

  if (profileRes.status === 'fulfilled') {
    const snap = profileRes.value;
    result.profile = snap.exists()
      ? { data: normalizeProfileData(snap.data() as Partial<CatalogProfile>), exists: true }
      : { data: DEFAULT_CATALOG_PROFILE, exists: false };
  }

  if (slidesRes.status === 'fulfilled') {
    const snap = slidesRes.value;
    result.coverSlides = {
      rows: snap.docs.map((d) => ({
        ...(d.data() as Omit<CoverSlide, 'id'>),
        id: d.id,
      })),
      exists: !snap.empty,
    };
  }

  if (groupsRes.status === 'fulfilled') {
    const snap = groupsRes.value;
    result.groups = {
      rows: snap.docs.map((d) => ({
        ...(d.data() as Omit<MusicGroup, 'id'>),
        id: d.id,
      })),
      exists: !snap.empty,
    };
  }

  if (musiciansRes.status === 'fulfilled') {
    const snap = musiciansRes.value;
    result.musicians = {
      rows: snap.docs.map((d) => ({
        ...(d.data() as Omit<Musician, 'id'>),
        id: d.id,
      })),
      exists: !snap.empty,
    };
  }

  if (mediaRes.status === 'fulfilled') {
    const snap = mediaRes.value;
    result.media = {
      rows: snap.docs.map((d) =>
        normalizeMediaItemDoc(d.id, d.data() as Partial<Omit<MediaItem, 'id'>>)
      ),
      exists: !snap.empty,
    };
  }

  if (calendarRes.status === 'fulfilled') {
    const snap = calendarRes.value;
    result.calendarEvents = {
      rows: snap.docs.map((d) => ({
        ...(d.data() as Omit<CalendarEvent, 'id'>),
        id: d.id,
      })),
      exists: !snap.empty,
    };
  }

  for (const res of [profileRes, slidesRes, groupsRes, musiciansRes, mediaRes, calendarRes]) {
    if (res.status === 'rejected') {
      reportFirestoreQuotaError(res.reason);
    }
  }

  return result;
}

export function subscribeCatalogProfile(
  onData: (profile: CatalogProfile, existsInDb: boolean) => void
): () => void {
  const path = 'catalog/main';
  return onSnapshot(
    doc(db, 'catalog', 'main'),
    (snap) => {
      if (!snap.metadata.fromCache) clearFirestoreQuotaError();
      if (snap.exists()) {
        onData(normalizeProfileData(snap.data() as Partial<CatalogProfile>), true);
      } else {
        onData(DEFAULT_CATALOG_PROFILE, false);
      }
    },
    (error) => {
      handleSubscriptionError(error, OperationType.GET, path);
    }
  );
}

export function subscribeCoverSlides(
  onData: (slides: CoverSlide[], existsInDb: boolean) => void
): () => void {
  const path = 'cover_slides';
  const q = query(collection(db, path), orderBy('sortOrder', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      if (!snap.metadata.fromCache) clearFirestoreQuotaError();
      const rows = snap.docs.map((d) => ({
        ...(d.data() as Omit<CoverSlide, 'id'>),
        id: d.id,
      }));
      onData(rows, !snap.empty);
    },
    (error) => {
      handleSubscriptionError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeGroups(
  onData: (groups: MusicGroup[], existsInDb: boolean) => void
): () => void {
  const path = 'groups';
  const q = query(collection(db, path), orderBy('sortOrder', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      if (!snap.metadata.fromCache) clearFirestoreQuotaError();
      const rows = snap.docs.map((d) => ({
        ...(d.data() as Omit<MusicGroup, 'id'>),
        id: d.id,
      }));
      onData(rows, !snap.empty);
    },
    (error) => {
      handleSubscriptionError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeMusicians(
  onData: (musicians: Musician[], existsInDb: boolean) => void
): () => void {
  const path = 'musicians';
  const q = query(collection(db, path), orderBy('sortOrder', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      if (!snap.metadata.fromCache) clearFirestoreQuotaError();
      const rows = snap.docs.map((d) => ({
        ...(d.data() as Omit<Musician, 'id'>),
        id: d.id,
      }));
      onData(rows, !snap.empty);
    },
    (error) => {
      handleSubscriptionError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeMedia(
  onData: (media: MediaItem[], existsInDb: boolean) => void
): () => void {
  const path = 'media';
  const q = query(collection(db, path), orderBy('sortOrder', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      if (!snap.metadata.fromCache) clearFirestoreQuotaError();
      const rows = snap.docs.map((d) =>
        normalizeMediaItemDoc(d.id, d.data() as Partial<Omit<MediaItem, 'id'>>)
      );
      onData(rows, !snap.empty);
    },
    (error) => {
      handleSubscriptionError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeCalendarEvents(
  onData: (events: CalendarEvent[], existsInDb: boolean) => void
): () => void {
  const path = 'calendar_events';
  const q = query(collection(db, path), orderBy('eventDate', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      if (!snap.metadata.fromCache) clearFirestoreQuotaError();
      const rows = snap.docs.map((d) => ({
        ...(d.data() as Omit<CalendarEvent, 'id'>),
        id: d.id,
      }));
      onData(rows, !snap.empty);
    },
    (error) => {
      handleSubscriptionError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeHotelContacts(
  onData: (contacts: HotelContact[]) => void
): () => void {
  const path = 'hotel_contacts';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        ...(d.data() as Omit<HotelContact, 'id'>),
        id: d.id,
      }));
      onData(rows);
    },
    (error) => {
      handleSubscriptionError(error, OperationType.LIST, path);
    }
  );
}

export function subscribePortalAnalytics(
  onData: (analytics: PortalAnalytics) => void
): () => void {
  const path = 'analytics/portal';
  return onSnapshot(
    doc(db, 'analytics', 'portal'),
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as PortalAnalytics);
      } else {
        onData({ totalClicks: 0, posterClicks: 0, mediaClicks: 0 });
      }
    },
    (error) => {
      handleSubscriptionError(error, OperationType.GET, path);
    }
  );
}

export function subscribeVisitEvents(
  onData: (events: VisitEvent[]) => void
): () => void {
  const path = 'visit_events';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        ...(d.data() as Omit<VisitEvent, 'id'>),
        id: d.id,
      }));
      onData(rows);
    },
    (error) => {
      handleSubscriptionError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeInquiries(
  onData: (inquiries: HotelInquiry[]) => void
): () => void {
  const path = 'inquiries';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        ...(d.data() as Omit<HotelInquiry, 'id'>),
        id: d.id,
      }));
      onData(rows);
    },
    (error) => {
      handleSubscriptionError(error, OperationType.LIST, path);
    }
  );
}

export async function seedCatalogIfNeeded(flags: {
  hasProfile: boolean;
  hasGroups: boolean;
  hasMusicians: boolean;
  hasMedia: boolean;
  hasCalendar: boolean;
}): Promise<void> {
  // Eğer katalog profili zaten veritabanında varsa, kullanıcının sildiği
  // grupları veya takvim etkinliklerini tekrar yükleme!
  if (flags.hasProfile) {
    return;
  }

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'catalog', 'main'), {
      ...DEFAULT_CATALOG_PROFILE,
      updatedAt: serverTimestamp(),
    });

    if (!flags.hasGroups) {
      for (const g of DEFAULT_GROUPS) {
        const { id, ...rest } = g;
        batch.set(doc(db, 'groups', id), {
          ...rest,
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (!flags.hasMusicians) {
      for (const m of DEFAULT_MUSICIANS) {
        const { id, ...rest } = m;
        batch.set(doc(db, 'musicians', id), {
          ...rest,
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (!flags.hasMedia) {
      for (const item of DEFAULT_MEDIA) {
        const { id, ...rest } = item;
        batch.set(doc(db, 'media', id), {
          ...rest,
          createdAt: serverTimestamp(),
        });
      }
    }

    if (!flags.hasCalendar) {
      for (const ev of DEFAULT_CALENDAR_EVENTS) {
        const { id, ...rest } = ev;
        batch.set(doc(db, 'calendar_events', id), {
          ...rest,
          createdAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'catalog/seed');
  }
}

export async function recordPortalClick(source: 'poster' | 'direct' | 'media'): Promise<void> {
  const analyticsRef = doc(db, 'analytics', 'portal');
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const deviceType: 'mobile' | 'desktop' = isMobile ? 'mobile' : 'desktop';

  try {
    const payload: Record<string, unknown> = {
      lastVisitedAt: serverTimestamp(),
    };

    if (source === 'poster') {
      payload.totalClicks = increment(1);
      payload.posterClicks = increment(1);
    } else if (source === 'direct') {
      payload.totalClicks = increment(1);
    } else if (source === 'media') {
      payload.mediaClicks = increment(1);
    }

    await updateDoc(analyticsRef, payload);
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'not-found') {
      try {
        await setDoc(analyticsRef, {
          totalClicks: source === 'media' ? 0 : 1,
          posterClicks: source === 'poster' ? 1 : 0,
          mediaClicks: source === 'media' ? 1 : 0,
          lastVisitedAt: serverTimestamp(),
        });
      } catch (innerErr) {
        console.warn('Sayaç ilk oluşturma atlandı:', innerErr);
      }
    } else {
      console.warn('Sayaç güncellenemedi:', error);
    }
  }

  try {
    const eventId = makeDocId('visit');
    await setDoc(doc(db, 'visit_events', eventId), {
      source,
      deviceType,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Ziyaret kaydı eklenemedi:', error);
  }
}

export async function resetAnalyticsCounters(): Promise<void> {
  const path = 'analytics/portal';
  try {
    await setDoc(doc(db, 'analytics', 'portal'), {
      totalClicks: 0,
      posterClicks: 0,
      mediaClicks: 0,
      lastVisitedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCatalogProfile(profile: CatalogProfile): Promise<void> {
  const path = 'catalog/main';
  const email = clampString(profile.contactEmail, FIELD_LIMITS.email);
  if (!EMAIL_REGEX.test(email)) {
    throw new Error('Geçerli bir kurumsal e-posta adresi giriniz.');
  }

  const rawSlides =
    Array.isArray(profile.coverImageUrls) && profile.coverImageUrls.length > 0
      ? profile.coverImageUrls
      : [profile.coverImageUrl || '/assets/catalog/stage-conductor.jpg'];
  const cleanedCoverUrls = Array.from(
    new Set(rawSlides.map((u) => u.trim()).filter(Boolean))
  ).slice(0, FIELD_LIMITS.coverImageUrlsMaxCount);

  if (cleanedCoverUrls.length === 0) {
    cleanedCoverUrls.push('/assets/catalog/stage-conductor.jpg');
  }

  for (const slideUrl of cleanedCoverUrls) {
    if (slideUrl.length > FIELD_LIMITS.coverImageSlideMaxLength) {
      throw new Error(
        'Kapak fotoğraflarından birinin boyutu çok büyük. Lütfen fotoğrafı kırparak yeniden ekleyin.'
      );
    }
  }

  const payload = {
    title: clampString(profile.title || 'MODERN KENT ORKESTRASI', FIELD_LIMITS.title),
    subtitle: clampString(profile.subtitle || 'Kurumsal Tanıtım Kataloğu', FIELD_LIMITS.subtitle),
    logoUrl: clampString(profile.logoUrl || '', FIELD_LIMITS.logoUrl),
    coverImageUrl: clampString(cleanedCoverUrls[0], FIELD_LIMITS.coverImageUrl),
    coverImageUrls: cleanedCoverUrls,
    posterTitle: clampString(profile.posterTitle || 'İlginiz için teşekkür ederiz', FIELD_LIMITS.posterTitle),
    posterDescription: clampString(profile.posterDescription || '...', FIELD_LIMITS.posterDescription),
    posterImageUrl: clampString(profile.posterImageUrl || '/assets/catalog/stage-ballroom.jpg', FIELD_LIMITS.posterImageUrl),
    posterCtaText: clampString(profile.posterCtaText || 'Portala Giriş Yap', FIELD_LIMITS.posterCtaText),
    visionTitle: clampString(profile.visionTitle || 'Vizyon', FIELD_LIMITS.visionTitle),
    visionText: clampString(profile.visionText || '...', FIELD_LIMITS.visionText),
    missionTitle: clampString(profile.missionTitle || 'Misyon', FIELD_LIMITS.missionTitle),
    missionText: clampString(profile.missionText || '...', FIELD_LIMITS.missionText),
    contactEmail: email,
    contactPhone: clampString(profile.contactPhone, FIELD_LIMITS.phone),
    contactPersonName: clampString(profile.contactPersonName || '', FIELD_LIMITS.contactName),
    contactPhone2: clampString(profile.contactPhone2 || '', FIELD_LIMITS.phone),
    contactPersonName2: clampString(profile.contactPersonName2 || '', FIELD_LIMITS.contactName),
    contactLink: clampString(profile.contactLink, FIELD_LIMITS.link),
    contactHeadline: clampString(profile.contactHeadline, FIELD_LIMITS.contactHeadline),
  };

  const estimatedBytes = new Blob([JSON.stringify(payload)]).size;
  if (estimatedBytes > 930000) {
    throw new Error(
      'Eklenen kapak veya afiş görsellerinin toplam boyutu veritabanı sınırını aşıyor. Lütfen görselleri kırpın veya kapak fotoğrafı sayısını azaltın.'
    );
  }

  try {
    await setDoc(doc(db, 'catalog', 'main'), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function syncMainProfileCoverUrlsFromSlides(): Promise<void> {
  try {
    const snap = await getDocs(
      query(collection(db, 'cover_slides'), orderBy('sortOrder', 'asc'))
    );
    const urls = snap.docs
      .map((d) => {
        const u = (d.data() as Partial<CoverSlide>).url;
        return typeof u === 'string' ? u.trim() : '';
      })
      .filter((u) => u.length > 0 && u.length <= FIELD_LIMITS.coverImageSlideMaxLength)
      .slice(0, FIELD_LIMITS.coverImageUrlsMaxCount);
    if (urls.length === 0) return;

    await updateDoc(doc(db, 'catalog', 'main'), {
      coverImageUrl: clampString(urls[0], FIELD_LIMITS.coverImageUrl),
      coverImageUrls: urls,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // catalog/main henüz yoksa veya boyut sınırı aşıldıysa cover_slides tek başına yetkilidir
  }
}

export async function saveCoverSlide(slide: CoverSlide): Promise<string> {
  const id = slide.id && /^[a-zA-Z0-9_-]+$/.test(slide.id) ? slide.id : makeDocId('cover');
  const path = `cover_slides/${id}`;
  const cleanUrl = slide.url.trim();
  if (!cleanUrl) {
    throw new Error('Lütfen geçerli bir görsel veya Google Drive bağlantısı seçin.');
  }
  if (cleanUrl.length > FIELD_LIMITS.coverSlideUrl) {
    throw new Error('Kapak fotoğrafı boyutu çok büyük; lütfen daha küçük veya kırpılmış bir görsel seçin.');
  }
  try {
    await setDoc(doc(db, 'cover_slides', id), {
      url: cleanUrl,
      sortOrder: Math.max(0, Math.min(5000, Math.round(Number(slide.sortOrder) || 0))),
      updatedAt: serverTimestamp(),
    });
    void syncMainProfileCoverUrlsFromSlides();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCoverSlide(id: string): Promise<void> {
  const path = `cover_slides/${id}`;
  try {
    await deleteDoc(doc(db, 'cover_slides', id));
    void syncMainProfileCoverUrlsFromSlides();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reorderCoverSlides(slides: CoverSlide[]): Promise<void> {
  const path = 'cover_slides/reorder';
  try {
    const batch = writeBatch(db);
    slides.forEach((slide, idx) => {
      batch.set(doc(db, 'cover_slides', slide.id), {
        url: slide.url.trim(),
        sortOrder: idx + 1,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    void syncMainProfileCoverUrlsFromSlides();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedCoverSlidesFromUrls(urls: string[]): Promise<CoverSlide[]> {
  const cleaned = urls.map((u) => u.trim()).filter(Boolean);
  if (cleaned.length === 0) return [];
  const path = 'cover_slides/seed';
  try {
    const batch = writeBatch(db);
    const created: CoverSlide[] = cleaned.map((url, idx) => {
      const id = makeDocId(`cover${idx + 1}`);
      batch.set(doc(db, 'cover_slides', id), {
        url,
        sortOrder: idx + 1,
        updatedAt: serverTimestamp(),
      });
      return { id, url, sortOrder: idx + 1 };
    });
    await batch.commit();
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveGroup(group: MusicGroup): Promise<void> {
  const id = group.id && /^[a-zA-Z0-9_-]+$/.test(group.id) ? group.id : makeDocId('group');
  const path = `groups/${id}`;
  try {
    await setDoc(doc(db, 'groups', id), {
      name: clampString(group.name || 'Yeni Müzik Grubu', FIELD_LIMITS.groupName),
      formationType: clampString(group.formationType || 'Trio', FIELD_LIMITS.formationType),
      instruments: clampString(group.instruments || 'Piyano · Saksafon', FIELD_LIMITS.instruments),
      idealFor: clampString(group.idealFor || 'Kokteyl & Gala', FIELD_LIMITS.idealFor),
      duration: clampString(group.duration || '2 × 45 Dakika', FIELD_LIMITS.duration),
      description: clampString(group.description || '-', FIELD_LIMITS.groupDescription),
      photoUrl: clampString(group.photoUrl || '/assets/catalog/stage-instruments.jpg', FIELD_LIMITS.photoUrl),
      sortOrder: Math.max(0, Math.min(1000, Math.round(Number(group.sortOrder) || 0))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteGroup(id: string): Promise<void> {
  const path = `groups/${id}`;
  try {
    await deleteDoc(doc(db, 'groups', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveMusician(musician: Musician): Promise<void> {
  const id = musician.id && /^[a-zA-Z0-9_-]+$/.test(musician.id) ? musician.id : makeDocId('musician');
  const path = `musicians/${id}`;
  try {
    await setDoc(doc(db, 'musicians', id), {
      name: clampString(musician.name || 'AD SOYAD', FIELD_LIMITS.musicianName),
      instrument: clampString(musician.instrument || 'ENSTRÜMAN', FIELD_LIMITS.instrument),
      bio: clampString(musician.bio || '', FIELD_LIMITS.musicianBio),
      photoUrl: clampString(musician.photoUrl || '', FIELD_LIMITS.photoUrl),
      sortOrder: Math.max(0, Math.min(1000, Math.round(Number(musician.sortOrder) || 0))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMusician(id: string): Promise<void> {
  const path = `musicians/${id}`;
  try {
    await deleteDoc(doc(db, 'musicians', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reorderMusicians(musicians: Musician[]): Promise<void> {
  const path = 'musicians/reorder';
  try {
    const batch = writeBatch(db);
    musicians.forEach((m, idx) => {
      batch.set(doc(db, 'musicians', m.id), {
        name: clampString(m.name || 'AD SOYAD', FIELD_LIMITS.musicianName),
        instrument: clampString(m.instrument || 'ENSTRÜMAN', FIELD_LIMITS.instrument),
        bio: clampString(m.bio || '', FIELD_LIMITS.musicianBio),
        photoUrl: clampString(m.photoUrl || '', FIELD_LIMITS.photoUrl),
        sortOrder: idx + 1,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMediaItem(
  item: Omit<MediaItem, 'sourceType' | 'driveFileId' | 'coverUrl' | 'groupId'> & {
    sourceType?: MediaItem['sourceType'];
    driveFileId?: string;
    coverUrl?: string;
    groupId?: string;
  }
): Promise<void> {
  const id = item.id && /^[a-zA-Z0-9_-]+$/.test(item.id) ? item.id : makeDocId('media');
  const path = `media/${id}`;
  const cleanUrl = clampString(item.url, FIELD_LIMITS.mediaUrl);
  if (!cleanUrl) {
    throw new Error('Geçerli bir Google Drive veya medya bağlantısı giriniz.');
  }
  const parsed = parseMediaUrl(cleanUrl);

  try {
    await setDoc(doc(db, 'media', id), {
      title: clampString(item.title || 'Orkestra Performansı', FIELD_LIMITS.mediaTitle),
      mediaType: item.mediaType === 'video' ? 'video' : 'photo',
      sourceType: parsed.sourceType,
      url: cleanUrl,
      driveFileId: clampString(parsed.driveFileId, FIELD_LIMITS.driveFileId),
      coverUrl: clampString(item.coverUrl || '', FIELD_LIMITS.coverUrl),
      groupId: clampString(item.groupId || '', FIELD_LIMITS.groupId),
      conceptTag: clampString(item.conceptTag || 'Gala Sahnesi', FIELD_LIMITS.conceptTag),
      description: clampString(item.description || '', FIELD_LIMITS.mediaDescription),
      sortOrder: Math.max(0, Math.min(5000, Math.round(Number(item.sortOrder) || 0))),
      createdAt: item.createdAt || serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMediaItem(id: string): Promise<void> {
  const path = `media/${id}`;
  try {
    await deleteDoc(doc(db, 'media', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCalendarEvent(ev: CalendarEvent): Promise<void> {
  const id = ev.id && /^[a-zA-Z0-9_-]+$/.test(ev.id) ? ev.id : makeDocId('cal');
  const path = `calendar_events/${id}`;
  const cleanDate = clampString(ev.eventDate, FIELD_LIMITS.calendarDate);
  const cleanGroupName = clampString(ev.groupName || 'Tam Kadro', FIELD_LIMITS.groupName);
  if (!cleanDate || cleanDate.length < 8) {
    throw new Error('Lütfen geçerli bir etkinlik tarihi seçiniz.');
  }

  // Aynı tarihte aynı gruba ikinci planlama yapılmasını engelle
  const existingSnap = await getDocs(
    query(collection(db, 'calendar_events'), where('eventDate', '==', cleanDate))
  );
  const duplicateDoc = existingSnap.docs.find((d) => {
    if (d.id === id) return false;
    const data = d.data() as Partial<CalendarEvent>;
    return normalizeGroupKey(data.groupName || '') === normalizeGroupKey(cleanGroupName);
  });
  if (duplicateDoc) {
    const dupTitle = (duplicateDoc.data() as Partial<CalendarEvent>).title || 'Planlanan Etkinlik';
    throw new Error(
      `"${cleanGroupName}" grubu ${formatTurkishDate(cleanDate)} tarihinde zaten planlanmış (${dupTitle}). Aynı gruba aynı tarihte ikinci planlama yapılamaz.`
    );
  }

  try {
    await setDoc(doc(db, 'calendar_events', id), {
      eventDate: cleanDate,
      title: clampString(ev.title || 'Etkinlik Rezervasyonu', FIELD_LIMITS.calendarTitle),
      groupName: cleanGroupName,
      timeSlot: clampString(ev.timeSlot || '20:00 – 00:00', FIELD_LIMITS.timeSlot),
      status: ev.status,
      notes: clampString(ev.notes || '', FIELD_LIMITS.calendarNotes),
      createdAt: ev.createdAt || serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCalendarEvent(id: string): Promise<void> {
  const path = `calendar_events/${id}`;
  try {
    await deleteDoc(doc(db, 'calendar_events', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveHotelContact(contact: Omit<HotelContact, 'id' | 'createdAt'>): Promise<void> {
  const id = makeDocId('hotel');
  const path = `hotel_contacts/${id}`;
  const email = clampString(contact.email, FIELD_LIMITS.email);
  if (!EMAIL_REGEX.test(email)) {
    throw new Error('Geçerli bir otel e-posta adresi giriniz.');
  }
  try {
    await setDoc(doc(db, 'hotel_contacts', id), {
      hotelName: clampString(contact.hotelName || 'Otel', FIELD_LIMITS.hotelName),
      email,
      contactPerson: clampString(contact.contactPerson || '', FIELD_LIMITS.contactName),
      city: clampString(contact.city || '', FIELD_LIMITS.city),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteHotelContact(id: string): Promise<void> {
  const path = `hotel_contacts/${id}`;
  try {
    await deleteDoc(doc(db, 'hotel_contacts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitHotelInquiry(input: {
  hotelName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  eventDate: string;
  conceptTitle: string;
  message: string;
}): Promise<void> {
  const id = makeDocId('inq');
  const path = `inquiries/${id}`;
  const email = clampString(input.contactEmail, FIELD_LIMITS.email);
  if (!EMAIL_REGEX.test(email)) {
    throw new Error('Lütfen geçerli bir e-posta adresi giriniz.');
  }

  const cleanEventDate = clampString(input.eventDate, FIELD_LIMITS.eventDate);
  const cleanConcept = clampString(input.conceptTitle, FIELD_LIMITS.conceptTitle);

  if (
    cleanEventDate &&
    cleanConcept &&
    cleanConcept !== 'Biz Sizi Arayalım Talebi'
  ) {
    try {
      const sameDaySnap = await getDocs(
        query(collection(db, 'calendar_events'), where('eventDate', '==', cleanEventDate))
      );
      const bookedConflict = sameDaySnap.docs
        .map((d) => d.data() as Partial<CalendarEvent>)
        .find(
          (ev) =>
            ev.status === 'booked' &&
            ev.groupName &&
            doesEventMatchGroup(ev.groupName, cleanConcept)
        );
      if (bookedConflict) {
        throw new Error(
          `"${cleanConcept}" grubu ${formatTurkishDate(cleanEventDate)} tarihinde rezerve edilmiş (dolu). Lütfen müsait olarak önerilen başka bir müzik grubu veya tarih seçiniz.`
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('rezerve edilmiş')) {
        throw err;
      }
    }
  }

  try {
    await setDoc(doc(db, 'inquiries', id), {
      hotelName: clampString(input.hotelName, FIELD_LIMITS.hotelName),
      contactName: clampString(input.contactName, FIELD_LIMITS.contactName),
      contactEmail: email,
      contactPhone: clampString(input.contactPhone, FIELD_LIMITS.phone),
      eventDate: cleanEventDate,
      conceptTitle: cleanConcept,
      message: clampString(input.message, FIELD_LIMITS.inquiryMessage),
      status: 'new',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInquiryStatus(id: string, status: InquiryStatus): Promise<void> {
  const path = `inquiries/${id}`;
  try {
    await updateDoc(doc(db, 'inquiries', id), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInquiry(id: string): Promise<void> {
  const path = `inquiries/${id}`;
  try {
    await deleteDoc(doc(db, 'inquiries', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
