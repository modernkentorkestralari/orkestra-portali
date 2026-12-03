/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { AdminDashboard } from './components/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PosterLanding } from './components/PosterLanding';
import { PortalView } from './components/PortalView';
import {
  DEFAULT_CALENDAR_EVENTS,
  DEFAULT_CATALOG_PROFILE,
  DEFAULT_GROUPS,
  DEFAULT_MEDIA,
  DEFAULT_MUSICIANS,
} from './data/defaultCatalog';
import {
  auth,
  initWorkspaceAuth,
  subscribeFirestoreQuotaError,
  testFirestoreConnection,
} from './firebase';
import {
  loadCachedPublicCatalog,
  recordPortalClick,
  saveCachedPublicCatalog,
  seedCatalogIfNeeded,
  subscribeCalendarEvents,
  subscribeCatalogProfile,
  subscribeCoverSlides,
  subscribeGroups,
  subscribeHotelContacts,
  subscribeInquiries,
  subscribeMedia,
  subscribeMusicians,
  subscribePortalAnalytics,
  subscribeVisitEvents,
} from './services/catalogService';
import {
  ADMIN_EMAIL,
  CalendarEvent,
  CatalogProfile,
  CoverSlide,
  HotelContact,
  HotelInquiry,
  MediaItem,
  MusicGroup,
  Musician,
  PortalAnalytics,
  VisitEvent,
} from './types/catalog';

type ActiveView = 'poster' | 'portal' | 'admin';

function shouldOpenStandaloneCalendar(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const viewParam = (params.get('view') || params.get('sayfa') || params.get('mode') || '').toLowerCase();
  const pageParam = (params.get('page') || '').toLowerCase();
  return (
    viewParam === 'takvim' ||
    viewParam === 'calendar' ||
    viewParam === 'teklif' ||
    pageParam === 'takvim' ||
    pageParam === 'calendar'
  );
}

function shouldAutoEnterPortal(): boolean {
  if (typeof window === 'undefined') return false;
  if (shouldOpenStandaloneCalendar()) return true;
  const params = new URLSearchParams(window.location.search);
  const enter = params.get('enter');
  const source = params.get('source');
  return enter === 'portal' || source === 'poster' || source === 'email';
}

function MainApp() {
  const initialStandaloneCalendarRef = useRef(shouldOpenStandaloneCalendar());
  const enteredViaEmailPosterRef = useRef(shouldAutoEnterPortal());
  const recordedEmailClickRef = useRef(false);
  const initialCacheRef = useRef(loadCachedPublicCatalog());
  const initialCache = initialCacheRef.current;

  const [standaloneCalendarOnly, setStandaloneCalendarOnly] = useState(
    initialStandaloneCalendarRef.current
  );
  const [view, setView] = useState<ActiveView>(
    enteredViaEmailPosterRef.current ? 'portal' : 'poster'
  );
  const [user, setUser] = useState<User | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [dismissedQuotaBanner, setDismissedQuotaBanner] = useState(false);
  const [profile, setProfile] = useState<CatalogProfile>(
    initialCache?.profile ?? DEFAULT_CATALOG_PROFILE
  );
  const [rawCoverSlides, setRawCoverSlides] = useState<CoverSlide[]>(
    initialCache?.coverSlides ?? []
  );
  const [rawGroups, setRawGroups] = useState<MusicGroup[]>(
    initialCache?.groups ?? []
  );
  const [rawMusicians, setRawMusicians] = useState<Musician[]>(
    initialCache?.musicians ?? []
  );
  const [rawMedia, setRawMedia] = useState<MediaItem[]>(
    initialCache?.media ?? []
  );
  const [rawCalendarEvents, setRawCalendarEvents] = useState<CalendarEvent[]>(
    initialCache?.calendarEvents ?? []
  );
  const [hotelContacts, setHotelContacts] = useState<HotelContact[]>([]);

  const [dbState, setDbState] = useState({
    profileLoaded: false,
    hasProfile: Boolean(initialCache?.hasProfile),
    coverSlidesLoaded: false,
    hasCoverSlides: Boolean(initialCache?.hasCoverSlides),
    groupsLoaded: false,
    hasGroups: Boolean(initialCache?.hasGroups),
    musiciansLoaded: false,
    hasMusicians: Boolean(initialCache?.hasMusicians),
    mediaLoaded: false,
    hasMedia: Boolean(initialCache?.hasMedia),
    calendarLoaded: false,
    hasCalendar: Boolean(initialCache?.hasCalendar),
  });
  const [seededAttempted, setSeededAttempted] = useState(false);

  const [analytics, setAnalytics] = useState<PortalAnalytics>({
    totalClicks: 0,
    posterClicks: 0,
    mediaClicks: 0,
  });
  const [visitEvents, setVisitEvents] = useState<VisitEvent[]>([]);
  const [inquiries, setInquiries] = useState<HotelInquiry[]>([]);

  const isAdmin = Boolean(
    user && user.email === ADMIN_EMAIL && user.emailVerified
  );

  useEffect(() => {
    void testFirestoreConnection();
    if (enteredViaEmailPosterRef.current && !recordedEmailClickRef.current) {
      recordedEmailClickRef.current = true;
      void recordPortalClick(initialStandaloneCalendarRef.current ? 'direct' : 'poster');
    }
    const unsubQuota = subscribeFirestoreQuotaError(setQuotaExceeded);
    const unsubWorkspace = initWorkspaceAuth();
    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => {
      unsubQuota();
      unsubWorkspace();
      unsubAuth();
    };
  }, []);

  useEffect(() => {
    const unsubProfile = subscribeCatalogProfile((data, exists) => {
      if (exists || !initialCacheRef.current?.hasProfile) {
        setProfile(data);
      }
      setDbState((prev) => ({
        ...prev,
        profileLoaded: true,
        hasProfile: exists,
      }));
    });
    const unsubCoverSlides = subscribeCoverSlides((rows, exists) => {
      setRawCoverSlides(rows);
      setDbState((prev) => ({ ...prev, coverSlidesLoaded: true, hasCoverSlides: exists }));
    });
    const unsubGroups = subscribeGroups((rows, exists) => {
      setRawGroups(rows);
      setDbState((prev) => ({ ...prev, groupsLoaded: true, hasGroups: exists }));
    });
    const unsubMusicians = subscribeMusicians((rows, exists) => {
      setRawMusicians(rows);
      setDbState((prev) => ({ ...prev, musiciansLoaded: true, hasMusicians: exists }));
    });
    const unsubMedia = subscribeMedia((rows, exists) => {
      setRawMedia(rows);
      setDbState((prev) => ({ ...prev, mediaLoaded: true, hasMedia: exists }));
    });
    const unsubCalendar = subscribeCalendarEvents((rows, exists) => {
      setRawCalendarEvents(rows);
      setDbState((prev) => ({ ...prev, calendarLoaded: true, hasCalendar: exists }));
    });

    return () => {
      unsubProfile();
      unsubCoverSlides();
      unsubGroups();
      unsubMusicians();
      unsubMedia();
      unsubCalendar();
    };
  }, []);

  useEffect(() => {
    if (
      !dbState.hasProfile &&
      !dbState.hasCoverSlides &&
      !dbState.hasGroups &&
      !dbState.hasMusicians &&
      !dbState.hasMedia &&
      !dbState.hasCalendar
    ) {
      return;
    }
    saveCachedPublicCatalog({
      profile,
      coverSlides: rawCoverSlides,
      groups: rawGroups,
      musicians: rawMusicians,
      media: rawMedia,
      calendarEvents: rawCalendarEvents,
      hasProfile: dbState.hasProfile,
      hasCoverSlides: dbState.hasCoverSlides,
      hasGroups: dbState.hasGroups,
      hasMusicians: dbState.hasMusicians,
      hasMedia: dbState.hasMedia,
      hasCalendar: dbState.hasCalendar,
    });
  }, [
    profile,
    rawCoverSlides,
    rawGroups,
    rawMusicians,
    rawMedia,
    rawCalendarEvents,
    dbState.hasProfile,
    dbState.hasCoverSlides,
    dbState.hasGroups,
    dbState.hasMusicians,
    dbState.hasMedia,
    dbState.hasCalendar,
  ]);

  const allSnapshotsLoaded =
    dbState.profileLoaded &&
    dbState.groupsLoaded &&
    dbState.musiciansLoaded &&
    dbState.mediaLoaded &&
    dbState.calendarLoaded;

  useEffect(() => {
    if (!isAdmin) return;

    if (allSnapshotsLoaded && !seededAttempted && !dbState.hasProfile) {
      setSeededAttempted(true);
      void seedCatalogIfNeeded({
        hasProfile: dbState.hasProfile,
        hasGroups: dbState.hasGroups,
        hasMusicians: dbState.hasMusicians,
        hasMedia: dbState.hasMedia,
        hasCalendar: dbState.hasCalendar,
      });
    }
  }, [isAdmin, allSnapshotsLoaded, seededAttempted, dbState]);

  useEffect(() => {
    if (!isAdmin) return;

    const unsubAnalytics = subscribePortalAnalytics(setAnalytics);
    const unsubVisits = subscribeVisitEvents(setVisitEvents);
    const unsubInquiries = subscribeInquiries(setInquiries);
    const unsubHotelContacts = subscribeHotelContacts(setHotelContacts);

    return () => {
      unsubAnalytics();
      unsubVisits();
      unsubInquiries();
      unsubHotelContacts();
    };
  }, [isAdmin]);

  // Veritabanı henüz kurulmadan önceki ilk ziyaretlerde varsayılan önizleme göster;
  // Veritabanı kurulduktan sonra yöneticinin sildiği liste boş kalabilsin.
  const groups = !dbState.hasProfile && !dbState.hasGroups ? DEFAULT_GROUPS : rawGroups;
  const musicians = !dbState.hasProfile && !dbState.hasMusicians ? DEFAULT_MUSICIANS : rawMusicians;
  const media = !dbState.hasProfile && !dbState.hasMedia ? DEFAULT_MEDIA : rawMedia;
  const calendarEvents =
    !dbState.hasProfile && !dbState.hasCalendar ? DEFAULT_CALENDAR_EVENTS : rawCalendarEvents;
  const fallbackSlideUrls =
    Array.isArray(profile.coverImageUrls) && profile.coverImageUrls.length > 0
      ? profile.coverImageUrls
      : [profile.coverImageUrl || '/assets/catalog/stage-conductor.jpg'];
  const coverSlides: CoverSlide[] =
    rawCoverSlides.length > 0 || dbState.hasCoverSlides
      ? rawCoverSlides
      : fallbackSlideUrls.map((url, idx) => ({
          id: `legacy-${idx}`,
          url,
          sortOrder: idx + 1,
        }));

  const handleEnterPortal = (source: 'poster' | 'direct') => {
    setView('portal');
    void recordPortalClick(source);
  };

  const handleMediaPlay = () => {
    void recordPortalClick('media');
  };

  if (view === 'admin') {
    return (
      <>
        <AdminDashboard
          user={user}
          isAdmin={isAdmin}
          quotaExceeded={quotaExceeded}
          profile={profile}
          coverSlides={coverSlides}
          hasCoverSlidesInDb={dbState.hasCoverSlides}
          groups={groups}
          musicians={musicians}
          media={media}
          calendarEvents={calendarEvents}
          hotelContacts={hotelContacts}
          analytics={analytics}
          visitEvents={visitEvents}
          inquiries={inquiries}
          onClose={() => setView('portal')}
        />
        <OfflineIndicator />
      </>
    );
  }

  const showPublicQuotaWarning =
    quotaExceeded && !dismissedQuotaBanner && !dbState.hasProfile;

  const quotaBanner = showPublicQuotaWarning ? (
    <div
      role="alert"
      className="fixed top-14 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-1.5rem)] border border-amber-400/75 bg-[#081726]/95 px-4 py-3 text-xs text-amber-100 shadow-2xl backdrop-blur-md space-y-2"
    >
      <p className="font-semibold text-amber-300">
        Veritabanı Günlük Ücretsiz Okuma Kotası Doldu
      </p>
      <p className="text-[11px] leading-relaxed text-[#F5EFE6]/85">
        Şu an geçici olarak varsayılan örnek katalog görüntüleniyor. Günlük okuma kotası ertesi gün otomatik sıfırlanır veya yönetici Firebase Console üzerinden kotayı yükseltebilir.
      </p>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => setView('admin')}
          className="px-2.5 py-1 bg-[#D4AF6A] text-[#06111B] text-[11px] font-semibold cursor-pointer"
        >
          Yönetici Detayı
        </button>
        <button
          type="button"
          onClick={() => setDismissedQuotaBanner(true)}
          className="px-2.5 py-1 border border-amber-400/50 text-[11px] text-amber-200 cursor-pointer"
        >
          Kapat
        </button>
      </div>
    </div>
  ) : null;

  if (view === 'poster') {
    return (
      <>
        <PosterLanding
          profile={profile}
          onEnterPortal={handleEnterPortal}
          onOpenAdmin={() => setView('admin')}
        />
        {quotaBanner}
      </>
    );
  }

  return (
    <>
      <PortalView
        profile={profile}
        coverSlides={coverSlides}
        groups={groups}
        musicians={musicians}
        media={media}
        calendarEvents={calendarEvents}
        calendarOnly={standaloneCalendarOnly}
        onExitCalendarOnly={() => {
          setStandaloneCalendarOnly(false);
          if (typeof window !== 'undefined') {
            const nextUrl = `${window.location.pathname}?enter=portal`;
            window.history.replaceState({}, '', nextUrl);
          }
        }}
        onBackToPoster={() => setView('poster')}
        onOpenAdmin={() => setView('admin')}
        onMediaPlay={handleMediaPlay}
      />
      {quotaBanner}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
