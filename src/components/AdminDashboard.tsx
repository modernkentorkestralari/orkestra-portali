import React, { useEffect, useRef, useState } from 'react';
import { signOut, User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crop,
  Download,
  ExternalLink,
  Eye,
  Film,
  FolderOpen,
  GripVertical,
  HardDrive,
  ImageIcon,
  Link2,
  LogOut,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Upload,
  Users,
  Video,
} from 'lucide-react';
import {
  auth,
  signInAsAdmin,
  signInWithGoogleWorkspace,
  subscribeDriveAccessToken,
} from '../firebase';
import {
  deleteCalendarEvent,
  deleteCoverSlide,
  deleteGroup,
  deleteHotelContact,
  deleteInquiry,
  deleteMediaItem,
  deleteMusician,
  reorderCoverSlides,
  reorderMusicians,
  resetAnalyticsCounters,
  saveCalendarEvent,
  saveCatalogProfile,
  saveCoverSlide,
  saveGroup,
  saveHotelContact,
  saveMediaItem,
  saveMusician,
  seedCoverSlidesFromUrls,
  updateInquiryStatus,
} from '../services/catalogService';
import {
  deleteDriveFileById,
  DriveFileMeta,
  DriveFolderCategory,
  fetchDriveFileAsDataUrl,
  listRecentAppDriveFiles,
  setDriveFileAnyoneReader,
  syncCatalogEverythingToDrive,
  uploadMediaFileToDrive,
} from '../services/driveService';
import {
  ADMIN_EMAIL,
  CalendarEvent,
  CalendarStatus,
  CatalogProfile,
  CoverSlide,
  FIELD_LIMITS,
  HotelContact,
  HotelInquiry,
  InquiryStatus,
  MediaItem,
  MediaType,
  MusicGroup,
  Musician,
  PortalAnalytics,
  STAGE_IMAGE_PRESETS,
  VisitEvent,
} from '../types/catalog';
import {
  buildGoogleCalendarUrl,
  downloadIcsEvent,
  findDuplicateCalendarEvent,
  formatTurkishDate,
} from '../utils/calendarUtils';
import {
  compressImageToDataUrl,
  extractGoogleDriveId,
  getDisplayPhotoUrl,
  getPhotoCandidateUrls,
  parseMediaUrl,
  testAnyCandidateImageLoads,
} from '../utils/mediaUtils';
import { renderPosterToPngBlob } from '../utils/posterRenderer';
import { ArtDecoDivider } from './ArtDecoFrame';
import { AvailabilityCalendar } from './AvailabilityCalendar';
import { CropperRequest, ImageCropperModal } from './ImageCropperModal';
import { MobileApkStudio } from './MobileApkStudio';
import { QrCodeStudio } from './QrCodeStudio';

function CoverSlideThumb({ url, alt }: { url: string; alt: string }) {
  const [attempt, setAttempt] = useState(0);
  const raw = url || '/assets/catalog/stage-conductor.jpg';
  const candidates = getPhotoCandidateUrls(raw);
  const parsed = parseMediaUrl(raw);
  const failedAll = attempt >= candidates.length;
  const src = candidates[attempt] || '';

  useEffect(() => {
    setAttempt(0);
  }, [url]);

  if (!failedAll && src) {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setAttempt((prev) => prev + 1)}
        className="w-full h-full object-cover"
      />
    );
  }

  if (parsed.sourceType === 'drive' && parsed.embedUrl) {
    return (
      <iframe
        src={parsed.embedUrl}
        title={alt}
        className="w-full h-full border-0 pointer-events-none"
        loading="lazy"
      />
    );
  }

  return (
    <div className="w-full h-full flex items-center justify-center bg-[#06111B] text-[10px] text-[#D4AF6A]/75 px-2 text-center">
      Önizleme Yok
    </div>
  );
}

function GoogleGIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

interface AdminDashboardProps {
  user: FirebaseUser | null;
  isAdmin: boolean;
  quotaExceeded?: boolean;
  profile: CatalogProfile;
  coverSlides: CoverSlide[];
  hasCoverSlidesInDb: boolean;
  groups: MusicGroup[];
  musicians: Musician[];
  media: MediaItem[];
  calendarEvents: CalendarEvent[];
  hotelContacts: HotelContact[];
  analytics: PortalAnalytics;
  visitEvents: VisitEvent[];
  inquiries: HotelInquiry[];
  onClose: () => void;
}

type AdminTab =
  | 'analytics'
  | 'outreach'
  | 'general'
  | 'groups'
  | 'musicians'
  | 'media'
  | 'calendar'
  | 'inquiries';

function formatTimestamp(ts: unknown): string {
  if (!ts) return '—';
  const maybe = ts as { toDate?: () => Date };
  const date = typeof maybe.toDate === 'function' ? maybe.toDate() : new Date(String(ts));
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('tr-TR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function AdminDashboard({
  user,
  isAdmin,
  quotaExceeded = false,
  profile,
  coverSlides,
  hasCoverSlidesInDb,
  groups,
  musicians,
  media,
  calendarEvents,
  hotelContacts,
  analytics,
  visitEvents,
  inquiries,
  onClose,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Genel / Afiş / Logo / Kapak / Vizyon-Misyon (Anlık Otomatik Kayıt)
  const [draftProfile, setDraftProfile] = useState<CatalogProfile>(profile);
  const draftProfileRef = useRef<CatalogProfile>(profile);
  const isProfileDirtyRef = useRef(false);
  const autoSaveTimerRef = useRef<number | null>(null);
  const migratedSlidesPromiseRef = useRef<Promise<CoverSlide[]> | null>(null);
  const [autoSaveState, setAutoSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [coverSlideInputUrl, setCoverSlideInputUrl] = useState('');
  const [editingCoverSlideId, setEditingCoverSlideId] = useState<string | null>(null);
  const [editingCoverSlideUrl, setEditingCoverSlideUrl] = useState('');
  const [coverBusy, setCoverBusy] = useState(false);
  const [savingCalendarContact, setSavingCalendarContact] = useState(false);
  const [testingMailNotify, setTestingMailNotify] = useState(false);
  const [copiedSecretKeyName, setCopiedSecretKeyName] = useState(false);
  const [copiedLivePortalUrl, setCopiedLivePortalUrl] = useState(false);
  useEffect(() => {
    if (!isProfileDirtyRef.current) {
      draftProfileRef.current = profile;
      setDraftProfile(profile);
    }
  }, [profile]);

  useEffect(() => {
    const flushDirtyProfile = () => {
      if (!isProfileDirtyRef.current && autoSaveTimerRef.current === null) return;
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      isProfileDirtyRef.current = false;
      void saveCatalogProfile(draftProfileRef.current).catch(() => undefined);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushDirtyProfile();
      }
    };

    window.addEventListener('pagehide', flushDirtyProfile);
    window.addEventListener('beforeunload', flushDirtyProfile);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('pagehide', flushDirtyProfile);
      window.removeEventListener('beforeunload', flushDirtyProfile);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      flushDirtyProfile();
    };
  }, []);

  // Toplu Afiş Maili & Tıklanabilir Poster Oluşturucu
  const [manualBulkEmails, setManualBulkEmails] = useState('');
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [newContactHotel, setNewContactHotel] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newContactPerson, setNewContactPerson] = useState('');
  const [newContactCity, setNewContactCity] = useState('');
  const [outreachNote, setOutreachNote] = useState('');
  const [outreachPortalUrl, setOutreachPortalUrl] = useState(() => {
    if (typeof window === 'undefined') return '';
    const origin = window.location.origin.includes('ais-dev-')
      ? window.location.origin.replace('ais-dev-', 'ais-pre-')
      : window.location.origin;
    return `${origin}/?enter=portal`;
  });
  const [posterPreviewUrl, setPosterPreviewUrl] = useState('');
  const [posterBlob, setPosterBlob] = useState<Blob | null>(null);
  const [posterImageFallback, setPosterImageFallback] = useState(false);
  const [renderingPoster, setRenderingPoster] = useState(false);
  const [copiedClickablePoster, setCopiedClickablePoster] = useState(false);
  const [copiedPosterImage, setCopiedPosterImage] = useState(false);

  // Fotoğraf Kırpma & Yakınlaştırma Modalı
  const [cropRequest, setCropRequest] = useState<CropperRequest | null>(null);

  // Müzik Grupları & Gruba Özel Medya
  const [editingGroup, setEditingGroup] = useState<MusicGroup | null>(null);
  const [managingMediaGroupId, setManagingMediaGroupId] = useState<string | null>(null);
  const [editingGroupMediaId, setEditingGroupMediaId] = useState<string | null>(null);
  const [editingGroupMediaCreatedAt, setEditingGroupMediaCreatedAt] = useState<unknown>(undefined);
  const [editingGroupMediaSortOrder, setEditingGroupMediaSortOrder] = useState<number | null>(null);
  const [groupMediaTitle, setGroupMediaTitle] = useState('');
  const [groupMediaType, setGroupMediaType] = useState<MediaType>('video');
  const [groupMediaUrl, setGroupMediaUrl] = useState('');
  const [groupMediaCoverUrl, setGroupMediaCoverUrl] = useState('');
  const [groupMediaDesc, setGroupMediaDesc] = useState('');

  // Kadro
  const [editingMusician, setEditingMusician] = useState<Musician | null>(null);
  const [musicianOrderBusy, setMusicianOrderBusy] = useState(false);
  const [draggingMusicianIndex, setDraggingMusicianIndex] = useState<number | null>(null);
  const [dragOverMusicianIndex, setDragOverMusicianIndex] = useState<number | null>(null);
  const [copiedStandaloneCalendarLink, setCopiedStandaloneCalendarLink] = useState(false);

  // Medya & Kapak Fotoğrafı
  const [editingMediaId, setEditingMediaId] = useState<string | null>(null);
  const [editingMediaCreatedAt, setEditingMediaCreatedAt] = useState<unknown>(undefined);
  const [editingMediaSortOrder, setEditingMediaSortOrder] = useState<number | null>(null);
  const [newMediaTitle, setNewMediaTitle] = useState('');
  const [newMediaType, setNewMediaType] = useState<MediaType>('video');
  const [newMediaUrl, setNewMediaUrl] = useState('');
  const [newMediaCoverUrl, setNewMediaCoverUrl] = useState('');
  const [newMediaGroupId, setNewMediaGroupId] = useState('');
  const [newMediaTag, setNewMediaTag] = useState('Gala Sahnesi');
  const [newMediaDesc, setNewMediaDesc] = useState('');
  const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);

  // Google Drive Bağlantısı ve Tam Arşiv Senkronizasyonu (Bellek İçi Token)
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [driveConnecting, setDriveConnecting] = useState(false);
  const [driveSyncing, setDriveSyncing] = useState(false);
  const [driveHelpOpen, setDriveHelpOpen] = useState(false);
  const [driveSyncProgress, setDriveSyncProgress] = useState('');
  const [driveFolderUrl, setDriveFolderUrl] = useState('');
  const [driveRecentFiles, setDriveRecentFiles] = useState<DriveFileMeta[]>([]);
  const [driveConfirmDialog, setDriveConfirmDialog] = useState<{
    title: string;
    description: string;
    details: string[];
    confirmLabel: string;
    isDestructive?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    return subscribeDriveAccessToken(setDriveToken);
  }, []);

  // Takvim Otomasyonu
  const [editingCalendarEventId, setEditingCalendarEventId] = useState<string | null>(null);
  const [editingCalendarCreatedAt, setEditingCalendarCreatedAt] = useState<unknown>(undefined);
  const [calDate, setCalDate] = useState('');
  const [calTitle, setCalTitle] = useState('');
  const [calGroupName, setCalGroupName] = useState('');
  const [calTimeSlot, setCalTimeSlot] = useState('20:00 – 00:00');
  const [calStatus, setCalStatus] = useState<CalendarStatus>('booked');
  const [calNotes, setCalNotes] = useState('');

  const notifySuccess = (msg: string) => {
    setErrorMessage('');
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(''), 4000);
  };

  const notifyError = (err: unknown) => {
    setStatusMessage('');
    setErrorMessage(err instanceof Error ? err.message : 'İşlem sırasında bir hata oluştu.');
  };

  // Toplu mail sekmesi açıldığında canlı afiş PNG'sini oluştur
  useEffect(() => {
    if (activeTab !== 'outreach' || !isAdmin) return;
    let active = true;
    setRenderingPoster(true);
    renderPosterToPngBlob(draftProfile)
      .then(({ blob, dataUrl, imageFallbackUsed }) => {
        if (!active) return;
        setPosterBlob(blob);
        setPosterPreviewUrl(dataUrl);
        setPosterImageFallback(imageFallbackUsed);
      })
      .catch(() => {
        if (!active) return;
        setPosterBlob(null);
      })
      .finally(() => {
        if (active) setRenderingPoster(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, isAdmin, draftProfile]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      await signInAsAdmin();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google ile oturum açılamadı.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleConnectGoogleDrive = async (): Promise<string | null> => {
    setDriveConnecting(true);
    try {
      const { accessToken } = await signInWithGoogleWorkspace(user?.email || ADMIN_EMAIL);
      if (!accessToken) {
        setDriveHelpOpen(true);
        notifyError(
          'Google Drive erişim izni alınamadı. Açılan pencerede Google Drive iznini onaylayın veya aşağıdaki çözüm adımlarını inceleyin.'
        );
        return null;
      }
      setDriveHelpOpen(false);
      const files = await listRecentAppDriveFiles(accessToken).catch(() => []);
      setDriveRecentFiles(files);
      notifySuccess('Google Drive bağlantısı kuruldu. Dosyalarınızı ve bilgilerinizi kaydedebilirsiniz.');
      return accessToken;
    } catch (err) {
      setDriveHelpOpen(true);
      notifyError(err);
      return null;
    } finally {
      setDriveConnecting(false);
    }
  };

  const refreshDriveFilesList = async (tokenToUse?: string | null) => {
    const t = tokenToUse ?? driveToken;
    if (!t) return;
    try {
      const files = await listRecentAppDriveFiles(t);
      setDriveRecentFiles(files);
    } catch {
      // sessiz geç
    }
  };

  const requestFullDriveBackupWithConfirmation = () => {
    setDriveConfirmDialog({
      title: 'Tüm Katalog Bilgileri ve Medyalar Google Drive’a Kaydedilsin mi?',
      description:
        'Bu işlem Google Drive hesabınızda "Modern Kent Orkestrası — Katalog & Arşiv" klasörünü oluşturacak veya mevcut yedek dosyalarını güncelleyecektir:',
      details: [
        'Yazılar ve bilgiler: katalog-bilgileri-ve-yazilar.txt ve tum-katalog-yedek.json güncellenir.',
        `Görseller: Logo, afiş, kapak, ${groups.length} müzik grubu ve ${musicians.length} kadro fotoğrafı ilgili alt klasörlere kaydedilir.`,
        `Arşiv: ${media.length} medya öğesinin kapak görselleri ve yüklenen fotoğrafları Drive klasörüne aktarılır.`,
      ],
      confirmLabel: 'Onayla ve Google Drive’a Kaydet',
      onConfirm: async () => {
        const token = driveToken || (await handleConnectGoogleDrive());
        if (!token) return;
        setDriveSyncing(true);
        setDriveSyncProgress('Hazırlanıyor...');
        try {
          const result = await syncCatalogEverythingToDrive({
            token,
            profile: draftProfile,
            coverSlides,
            groups,
            musicians,
            media,
            calendarEvents,
            hotelContacts,
            inquiries,
            onProgress: (msg) => setDriveSyncProgress(msg),
          });
          setDriveFolderUrl(result.rootFolderUrl);
          await refreshDriveFilesList(token);
          notifySuccess(
            `Google Drive yedeği tamamlandı! (${result.uploadedCount} yeni dosya, ${result.updatedCount} güncellenen dosya)`
          );
        } finally {
          setDriveSyncing(false);
          setDriveSyncProgress('');
        }
      },
    });
  };

  const handleDirectUploadToDrive = async (
    file: File | undefined,
    category: DriveFolderCategory,
    targetKey: string,
    onUploaded: (driveUrl: string, fileName: string, anyonePublic: boolean) => void
  ) => {
    if (!file) return;
    const token = driveToken || (await handleConnectGoogleDrive());
    if (!token) return;

    setUploadingTarget(targetKey);
    try {
      const uploaded = await uploadMediaFileToDrive({
        token,
        file,
        category,
        makePublic: true,
      });
      setDriveFolderUrl(uploaded.folderUrl);
      await refreshDriveFilesList(token);
      onUploaded(uploaded.webViewLink, uploaded.name, uploaded.anyonePublic);
      notifySuccess(`"${uploaded.name}" Google Drive'a yüklendi ve bağlantı eklendi.`);
    } catch (err) {
      notifyError(err);
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  if (!user || !isAdmin) {
    return (
      <div className="min-h-screen bg-[#06111B] text-[#F5EFE6] flex items-center justify-center p-6">
        <div className="max-w-lg w-full border border-[#D4AF6A]/60 bg-[#081726] p-8 sm:p-10 space-y-6">
          <div className="flex items-center justify-between">
            <p className="text-xs tracking-[0.2em] uppercase text-[#D4AF6A]">
              Yönetici Doğrulaması
            </p>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 text-xs text-[#F5EFE6]/75 hover:text-[#D4AF6A] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kataloğa Dön</span>
            </button>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl text-[#F5EFE6]">
            {profile.title} Yönetim Portalı
          </h1>
          <ArtDecoDivider className="max-w-[160px]" />

          <p className="text-sm text-[#F5EFE6]/80 leading-relaxed">
            Afişi, müzik gruplarını, etkinlik takvimini ve Google Drive medyasını düzenlemek için
            yetkili Google hesabınızla (<span className="text-[#D4AF6A]">{ADMIN_EMAIL}</span>)
            giriş yapın.
          </p>

          {user && !isAdmin && (
            <div className="border border-red-500/40 bg-red-950/40 p-4 text-xs text-red-200 space-y-2">
              <p>
                Şu an <strong>{user.email}</strong> hesabı ile oturum açık. Yönetici işlemleri
                yalnızca <strong>{ADMIN_EMAIL}</strong> hesabı için yetkilendirilmiştir.
              </p>
              <button
                type="button"
                onClick={handleSignOut}
                className="underline text-[#D4AF6A] cursor-pointer"
              >
                Çıkış Yap ve Farklı Hesap Seç
              </button>
            </div>
          )}

          {quotaExceeded && (
            <div className="border border-amber-400/60 bg-amber-950/40 p-4 text-xs text-amber-100 space-y-2">
              <p className="font-semibold text-amber-300">
                Firestore Günlük Ücretsiz Okuma Kotası Aşıldı
              </p>
              <p className="leading-relaxed">
                Veritabanı günlük ücretsiz okuma birimi sınırına ulaştığı için mevcut kayıtlarınız geçici olarak çekilemiyor (verileriniz silinmedi, korunuyor). Kota ertesi gün otomatik sıfırlanır; hemen açmak için Firebase Console üzerinden kotayı yükseltebilirsiniz.
              </p>
              <a
                href="https://console.firebase.google.com/project/theta-environs-qg33w/firestore/databases/ai-studio-c13a8ba5-6469-4948-abaf-54e869cb463d/data?openUpgradeDialog=true"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 underline text-[#D4AF6A]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Firebase Veritabanı Kotasını Yönet / Yükselt</span>
              </a>
            </div>
          )}

          {authError && (
            <p className="text-xs text-red-300 bg-red-950/50 border border-red-500/40 p-3">
              {authError}
            </p>
          )}

          <button
            type="button"
            disabled={authLoading}
            onClick={handleGoogleSignIn}
            className="w-full py-3.5 px-4 bg-white text-[#1F1F1F] border border-[#dadce0] text-sm font-semibold hover:bg-[#f8f9fa] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-3 shadow-sm"
          >
            <GoogleGIcon className="w-5 h-5 shrink-0" />
            <span>
              {authLoading ? 'Oturum Açılıyor...' : 'Google ile Yönetici Girişi Yap'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  const shareOrigin =
    typeof window !== 'undefined'
      ? window.location.origin.includes('ais-dev-')
        ? window.location.origin.replace('ais-dev-', 'ais-pre-')
        : window.location.origin
      : '';
  const portalShareUrl = `${shareOrigin}/?enter=portal`;
  const standaloneCalendarUrl = `${shareOrigin}/?view=takvim`;

  // Toplu alıcı listesini birleştir
  const parsedManualEmails = manualBulkEmails
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));

  const selectedSavedEmails = hotelContacts
    .filter((c) => selectedContactIds.includes(c.id))
    .map((c) => c.email);

  const allBccEmails = Array.from(new Set([...selectedSavedEmails, ...parsedManualEmails]));
  const portalTargetLink =
    outreachPortalUrl.trim() ||
    `${typeof window !== 'undefined' ? window.location.origin : ''}/?enter=portal`;
  const outreachSubject = `${draftProfile.title} — Kurumsal Tanıtım Afişi ve Dijital Katalog`;
  const outreachTextBody = [
    `Sayın Otel ve Etkinlik Yetkilisi,`,
    ``,
    `${draftProfile.title} olarak seçkin davetleriniz ve gala geceleriniz için hazırladığımız dijital tanıtım afişimizi ve etkileşimli kataloğumuzu ilginize sunarız.`,
    outreachNote.trim() ? `\n${outreachNote.trim()}\n` : '',
    `Etkileşimli Katalog Portalımız: ${portalTargetLink}`,
    `İletişim: ${draftProfile.contactEmail} · ${[draftProfile.contactPhone, draftProfile.contactPhone2].filter((p) => p?.trim()).join(' / ')}`,
  ]
    .filter((line, i, arr) => !(line === '' && arr[i - 1] === ''))
    .join('\n');

  const bulkMailtoHref =
    allBccEmails.length > 0
      ? `mailto:${draftProfile.contactEmail}?bcc=${encodeURIComponent(
          allBccEmails.join(',')
        )}&subject=${encodeURIComponent(outreachSubject)}&body=${encodeURIComponent(
          outreachTextBody
        )}`
      : `mailto:?subject=${encodeURIComponent(outreachSubject)}&body=${encodeURIComponent(
          outreachTextBody
        )}`;

  const gmailComposeHref = `https://mail.google.com/mail/?view=cm&fs=1${
    allBccEmails.length > 0 ? `&bcc=${encodeURIComponent(allBccEmails.join(','))}` : ''
  }&su=${encodeURIComponent(outreachSubject)}&body=${encodeURIComponent(outreachTextBody)}`;

  const handleCopyClickablePosterForEmail = async () => {
    try {
      let dataUrlToEmbed = posterPreviewUrl;
      if (!dataUrlToEmbed) {
        const rendered = await renderPosterToPngBlob(draftProfile);
        dataUrlToEmbed = rendered.dataUrl;
        setPosterBlob(rendered.blob);
        setPosterPreviewUrl(rendered.dataUrl);
      }

      const escapeHtml = (s: string) =>
        s
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

      const safeHref = escapeHtml(portalTargetLink);
      const safeTitle = escapeHtml(draftProfile.title);
      const safeNote = outreachNote.trim()
        ? `<p style="font-family:Georgia,serif;color:#1F2937;font-size:14px;line-height:1.5;margin:0 0 14px 0;">${escapeHtml(
            outreachNote.trim()
          )}</p>`
        : '';

      const htmlPayload = `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
          ${safeNote}
          <a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="display:inline-block;text-decoration:none;border:2px solid #D4AF6A;">
            <img src="${dataUrlToEmbed}" alt="${safeTitle} — Dijital Katalog Portalına Git" width="540" style="display:block;width:100%;max-width:540px;height:auto;border:0;" />
          </a>
          <p style="font-size:12px;color:#4B5563;margin-top:10px;">
            Afişe tıklayarak <strong>${safeTitle}</strong> etkileşimli portalına ulaşabilirsiniz:
            <a href="${safeHref}" target="_blank" style="color:#8A6D2F;">${safeHref}</a>
          </p>
        </div>
      `.trim();

      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([htmlPayload], { type: 'text/html' }),
            'text/plain': new Blob([outreachTextBody], { type: 'text/plain' }),
          }),
        ]);
        setCopiedClickablePoster(true);
        setTimeout(() => setCopiedClickablePoster(false), 3500);
        notifySuccess(
          'Tıklanabilir görsel afiş kopyalandı! Gmail veya Mail penceresinde gövdeye Yapıştır (Ctrl+V) yaptığınızda afiş görseli eklenecek ve üzerine tıklayan işverenler doğrudan portala yönlendirilecektir.'
        );
      } else {
        throw new Error('Tarayıcınız HTML görsel panosunu desteklemiyor; PNG kopyala veya indir butonunu kullanabilirsiniz.');
      }
    } catch (err) {
      notifyError(err);
    }
  };

  const handleCopyPosterToClipboard = async () => {
    try {
      let blobToCopy = posterBlob;
      if (!blobToCopy) {
        const rendered = await renderPosterToPngBlob(draftProfile);
        blobToCopy = rendered.blob;
        setPosterBlob(rendered.blob);
        setPosterPreviewUrl(rendered.dataUrl);
      }

      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'image/png': blobToCopy,
          }),
        ]);
        setCopiedPosterImage(true);
        setTimeout(() => setCopiedPosterImage(false), 3000);
        notifySuccess(
          'Afiş PNG görseli panoya kopyalandı! Mail penceresine Yapıştır (Ctrl+V) ile ekleyebilirsiniz.'
        );
      } else {
        throw new Error('Tarayıcınız doğrudan görsel panosunu desteklemiyor; PNG indir butonunu kullanabilirsiniz.');
      }
    } catch (err) {
      notifyError(err);
    }
  };

  const handleDownloadPoster = async () => {
    try {
      let url = posterPreviewUrl;
      if (!url) {
        const rendered = await renderPosterToPngBlob(draftProfile);
        url = rendered.dataUrl;
        setPosterBlob(rendered.blob);
        setPosterPreviewUrl(rendered.dataUrl);
      }
      const a = document.createElement('a');
      a.href = url;
      a.download = 'modern-kent-orkestrasi-afis.png';
      a.click();
    } catch (err) {
      notifyError(err);
    }
  };

  const persistProfileNow = async (
    nextProfile: CatalogProfile,
    successToast?: string
  ) => {
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    draftProfileRef.current = nextProfile;
    setAutoSaveState('saving');
    try {
      await saveCatalogProfile(nextProfile);
      isProfileDirtyRef.current = false;
      setAutoSaveState('saved');
      if (successToast) notifySuccess(successToast);
    } catch (err) {
      setAutoSaveState('idle');
      notifyError(err);
    }
  };

  const updateDraftProfile = (
    updater: (prev: CatalogProfile) => CatalogProfile,
    immediate = false,
    successToast?: string
  ) => {
    const next = updater(draftProfileRef.current);
    draftProfileRef.current = next;
    isProfileDirtyRef.current = true;
    setDraftProfile(next);

    if (immediate) {
      void persistProfileNow(next, successToast);
      return;
    }

    setAutoSaveState('saving');
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      void persistProfileNow(draftProfileRef.current);
    }, 350);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (coverSlideInputUrl.trim()) {
      await handleAddCoverSlideByUrl(coverSlideInputUrl);
    }
    await persistProfileNow(
      draftProfileRef.current,
      'Tüm bilgiler, afiş, logo ve Vizyon/Misyon anlık olarak yayınlandı.'
    );
  };

  const handleCloseAdmin = async () => {
    if (coverSlideInputUrl.trim()) {
      await handleAddCoverSlideByUrl(coverSlideInputUrl);
    }
    if (isProfileDirtyRef.current || autoSaveTimerRef.current !== null) {
      await persistProfileNow(draftProfileRef.current);
    }
    onClose();
  };

  const handleTabChange = (nextTab: AdminTab) => {
    if (isProfileDirtyRef.current || autoSaveTimerRef.current !== null) {
      void persistProfileNow(draftProfileRef.current);
    }
    setActiveTab(nextTab);
  };

  const handleSaveGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGroup) return;
    try {
      await saveGroup(editingGroup);
      setEditingGroup(null);
      notifySuccess('Müzik grubu kaydedildi.');
    } catch (err) {
      notifyError(err);
    }
  };

  const handleSaveMusicianSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMusician) return;
    try {
      await saveMusician(editingMusician);
      setEditingMusician(null);
      notifySuccess('Kadro sanatçısı kaydedildi.');
    } catch (err) {
      notifyError(err);
    }
  };

  const handleReorderMusiciansList = async (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= musicians.length ||
      toIndex >= musicians.length
    ) {
      return;
    }
    setMusicianOrderBusy(true);
    try {
      const next = [...musicians];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return;
      next.splice(toIndex, 0, moved);
      await reorderMusicians(next);
      notifySuccess(`"${moved.name}" kadroda ${toIndex + 1}. sıraya taşındı ve anlık yayınlandı.`);
    } catch (err) {
      notifyError(err);
    } finally {
      setMusicianOrderBusy(false);
    }
  };

  type ImageTarget =
    | 'poster'
    | 'logo'
    | 'cover'
    | 'mediaCover'
    | 'groupMediaCover'
    | 'group'
    | 'musician';

  interface CropperContextOptions {
    rowMediaItem?: MediaItem;
    rowMediaMode?: 'cover' | 'photo';
    directGroup?: MusicGroup;
    directMusician?: Musician;
    coverSlideItem?: CoverSlide;
    coverSlideDisplayNumber?: number;
  }

  const openCropperWithSource = async (
    rawImageSrc: string,
    target: ImageTarget,
    options?: MediaItem | CropperContextOptions
  ) => {
    if (!rawImageSrc) return;

    const opts: CropperContextOptions =
      options && 'id' in options ? { rowMediaItem: options } : options || {};

    let resolvedSrc = rawImageSrc;
    const driveInfo = extractGoogleDriveId(rawImageSrc);
    if (driveInfo && !driveInfo.isFolder && driveToken) {
      try {
        resolvedSrc = await fetchDriveFileAsDataUrl(driveToken, driveInfo.id);
      } catch {
        // Drive fetch başarısız olursa mevcut URL ile devam et
      }
    }

    if (opts.directGroup) {
      const targetGroup = opts.directGroup;
      setCropRequest({
        imageSrc: resolvedSrc,
        label: `"${targetGroup.name}" Grup Fotoğrafı`,
        defaultAspect: 16 / 9,
        maxDimension: 760,
        maxLength: 175000,
        onComplete: (cropped) => {
          void (async () => {
            setUploadingTarget(`group-card-${targetGroup.id}`);
            try {
              await saveGroup({ ...targetGroup, photoUrl: cropped });
              if (editingGroup?.id === targetGroup.id) {
                setEditingGroup((prev) => (prev ? { ...prev, photoUrl: cropped } : prev));
              }
              notifySuccess(`"${targetGroup.name}" grup fotoğrafı güncellendi.`);
            } catch (err) {
              notifyError(err);
            } finally {
              setUploadingTarget(null);
            }
          })();
        },
      });
      return;
    }

    if (opts.directMusician) {
      const targetMusician = opts.directMusician;
      setCropRequest({
        imageSrc: resolvedSrc,
        label: `"${targetMusician.name}" Sanatçı Portresi`,
        defaultAspect: 1,
        circularPreview: true,
        maxDimension: 760,
        maxLength: 175000,
        onComplete: (cropped) => {
          void (async () => {
            setUploadingTarget(`musician-card-${targetMusician.id}`);
            try {
              await saveMusician({ ...targetMusician, photoUrl: cropped });
              if (editingMusician?.id === targetMusician.id) {
                setEditingMusician((prev) => (prev ? { ...prev, photoUrl: cropped } : prev));
              }
              notifySuccess(`"${targetMusician.name}" portre fotoğrafı güncellendi.`);
            } catch (err) {
              notifyError(err);
            } finally {
              setUploadingTarget(null);
            }
          })();
        },
      });
      return;
    }

    if (opts.rowMediaItem) {
      const rowMediaItem = opts.rowMediaItem;
      const isEditingMainPhoto = opts.rowMediaMode === 'photo';
      setCropRequest({
        imageSrc: resolvedSrc,
        label: isEditingMainPhoto
          ? `"${rowMediaItem.title}" Fotoğrafı`
          : `"${rowMediaItem.title}" Kapak Fotoğrafı`,
        defaultAspect: 16 / 9,
        maxDimension: 760,
        maxLength: 175000,
        onComplete: (cropped) => {
          void (async () => {
            setUploadingTarget(`row-${rowMediaItem.id}`);
            try {
              await saveMediaItem(
                isEditingMainPhoto
                  ? { ...rowMediaItem, url: cropped, coverUrl: cropped }
                  : { ...rowMediaItem, coverUrl: cropped }
              );
              notifySuccess(
                isEditingMainPhoto
                  ? `"${rowMediaItem.title}" fotoğrafı yeniden düzenlendi ve kaydedildi.`
                  : `"${rowMediaItem.title}" kapak fotoğrafı kırpılarak güncellendi.`
              );
            } catch (err) {
              notifyError(err);
            } finally {
              setUploadingTarget(null);
            }
          })();
        },
      });
      return;
    }

    const configMap: Record<
      ImageTarget,
      {
        label: string;
        defaultAspect: number;
        maxDimension: number;
        maxLength: number;
        preserveTransparency?: boolean;
        circularPreview?: boolean;
        apply: (cropped: string) => void;
      }
    > = {
      poster: {
        label: 'Afiş Fotoğrafı',
        defaultAspect: 4 / 3,
        maxDimension: 900,
        maxLength: 120000,
        apply: (cropped) => {
          updateDraftProfile(
            (prev) => ({ ...prev, posterImageUrl: cropped }),
            true,
            'Afiş fotoğrafı kırpıldı ve canlı portala anlık yayınlandı!'
          );
        },
      },
      logo: {
        label: 'Orkestra Logosu',
        defaultAspect: 1,
        maxDimension: 256,
        maxLength: 45000,
        preserveTransparency: true,
        circularPreview: true,
        apply: (cropped) => {
          updateDraftProfile(
            (prev) => ({ ...prev, logoUrl: cropped }),
            true,
            'Orkestra logosu kırpıldı ve canlı portala anlık yayınlandı!'
          );
        },
      },
      cover: {
        label: opts.coverSlideDisplayNumber
          ? `Portal Kapak Fotoğrafı #${opts.coverSlideDisplayNumber}`
          : 'Portal Kapak Fotoğrafı Ekle',
        defaultAspect: 4 / 3,
        maxDimension: 900,
        maxLength: 120000,
        apply: (cropped) => {
          void (async () => {
            setCoverBusy(true);
            try {
              const currentSlides = await ensureCoverSlidesMigrated();
              if (opts.coverSlideItem) {
                const target =
                  currentSlides.find(
                    (s) =>
                      s.id === opts.coverSlideItem?.id ||
                      s.url === opts.coverSlideItem?.url
                  ) || opts.coverSlideItem;
                await saveCoverSlide({
                  id: target.id.startsWith('legacy-') ? '' : target.id,
                  url: cropped,
                  sortOrder: target.sortOrder,
                });
                notifySuccess(
                  `${opts.coverSlideDisplayNumber || ''}. kapak fotoğrafı güncellendi ve anlık yayınlandı!`
                );
              } else {
                const nextOrder =
                  currentSlides.reduce((max, s) => Math.max(max, s.sortOrder), 0) + 1;
                await saveCoverSlide({
                  id: '',
                  url: cropped,
                  sortOrder: nextOrder,
                });
                notifySuccess('Kapak fotoğrafı eklendi ve canlı portala anlık yayınlandı!');
              }
            } catch (err) {
              notifyError(err);
            } finally {
              setCoverBusy(false);
            }
          })();
        },
      },
      mediaCover: {
        label: 'Medya Kapak Fotoğrafı',
        defaultAspect: 16 / 9,
        maxDimension: 760,
        maxLength: 175000,
        apply: (cropped) => {
          setNewMediaCoverUrl(cropped);
          notifySuccess('Medya kapak fotoğrafı kırpılarak hazırlandı.');
        },
      },
      groupMediaCover: {
        label: 'Etkinlik Medya Kapağı',
        defaultAspect: 16 / 9,
        maxDimension: 760,
        maxLength: 175000,
        apply: (cropped) => {
          setGroupMediaCoverUrl(cropped);
          notifySuccess('Etkinlik medya kapak fotoğrafı kırpılarak hazırlandı.');
        },
      },
      group: {
        label: 'Müzik Grubu Fotoğrafı',
        defaultAspect: 16 / 9,
        maxDimension: 760,
        maxLength: 175000,
        apply: (cropped) => {
          setEditingGroup((prev) => (prev ? { ...prev, photoUrl: cropped } : prev));
          notifySuccess('Grup fotoğrafı kırpılarak güncellendi.');
        },
      },
      musician: {
        label: 'Kadro Sanatçı Portresi',
        defaultAspect: 1,
        maxDimension: 760,
        maxLength: 175000,
        circularPreview: true,
        apply: (cropped) => {
          setEditingMusician((prev) => (prev ? { ...prev, photoUrl: cropped } : prev));
          notifySuccess('Sanatçı portresi kırpılarak hazırlandı.');
        },
      },
    };

    const cfg = configMap[target];
    setCropRequest({
      imageSrc: resolvedSrc,
      label: cfg.label,
      defaultAspect: cfg.defaultAspect,
      preserveTransparency: cfg.preserveTransparency,
      circularPreview: cfg.circularPreview,
      maxDimension: cfg.maxDimension,
      maxLength: cfg.maxLength,
      onComplete: cfg.apply,
    });
  };

  const readFileAndOpenCropper = (
    file: File | undefined,
    target: ImageTarget,
    rowMediaItem?: MediaItem
  ) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => notifyError('Görsel dosyası okunamadı.');
    reader.onload = () => {
      void openCropperWithSource(String(reader.result), target, rowMediaItem);
    };
    reader.readAsDataURL(file);
  };

  const handleFileUpload = (file: File | undefined, target: ImageTarget) => {
    readFileAndOpenCropper(file, target);
  };

  const ensureCoverSlidesMigrated = async (): Promise<CoverSlide[]> => {
    if (hasCoverSlidesInDb || coverSlides.every((s) => !s.id.startsWith('legacy-'))) {
      migratedSlidesPromiseRef.current = null;
      return coverSlides;
    }
    if (!migratedSlidesPromiseRef.current) {
      migratedSlidesPromiseRef.current = seedCoverSlidesFromUrls(
        coverSlides.map((s) => s.url)
      ).catch((err) => {
        migratedSlidesPromiseRef.current = null;
        throw err;
      });
    }
    return migratedSlidesPromiseRef.current;
  };

  const handleMultipleCoverFilesUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setCoverBusy(true);
    try {
      const currentSlides = await ensureCoverSlidesMigrated();
      let nextOrder = currentSlides.reduce((max, s) => Math.max(max, s.sortOrder), 0) + 1;
      let addedCount = 0;
      let failedCount = 0;

      for (const file of files) {
        try {
          const compressed = await compressImageToDataUrl(file, 960, 0.82, 185000, false);
          await saveCoverSlide({
            id: '',
            url: compressed,
            sortOrder: nextOrder,
          });
          nextOrder += 1;
          addedCount += 1;
        } catch {
          failedCount += 1;
        }
      }

      if (addedCount > 0 && failedCount === 0) {
        notifySuccess(
          `${addedCount} kapak fotoğrafı eklendi ve canlı portala anlık yayınlandı!`
        );
      } else if (addedCount > 0) {
        notifySuccess(
          `${addedCount} kapak fotoğrafı anlık yayınlandı (${failedCount} dosya boyutu nedeniyle eklenemedi).`
        );
      } else {
        notifyError('Seçilen fotoğraflar eklenemedi. Lütfen görsel dosyası seçin.');
      }
    } catch (err) {
      notifyError(err);
    } finally {
      setCoverBusy(false);
    }
  };

  const handleAddCoverSlideByUrl = async (rawInput: string) => {
    const urls = rawInput
      .split(/[\r\n,;]+|\s+(?=https?:\/\/)/)
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length === 0) return;

    setCoverBusy(true);
    try {
      const currentSlides = await ensureCoverSlidesMigrated();
      let nextOrder = currentSlides.reduce((max, s) => Math.max(max, s.sortOrder), 0) + 1;
      let hasPrivateDriveWarning = false;

      for (const clean of urls) {
        const driveInfo = extractGoogleDriveId(clean);
        let urlToSave = clean;

        if (driveInfo && !driveInfo.isFolder) {
          if (driveToken) {
            await setDriveFileAnyoneReader(driveToken, driveInfo.id);
          }
          const publicWorks = await testAnyCandidateImageLoads(clean);
          if (!publicWorks) {
            if (driveToken) {
              try {
                const dataUrl = await fetchDriveFileAsDataUrl(driveToken, driveInfo.id);
                const res = await fetch(dataUrl);
                const blob = await res.blob();
                const file = new File([blob], `drive-${driveInfo.id}.jpg`, {
                  type: blob.type || 'image/jpeg',
                });
                urlToSave = await compressImageToDataUrl(file, 960, 0.82, 185000, false);
              } catch {
                hasPrivateDriveWarning = true;
              }
            } else {
              hasPrivateDriveWarning = true;
            }
          }
        }

        await saveCoverSlide({
          id: '',
          url: urlToSave,
          sortOrder: nextOrder,
        });
        nextOrder += 1;
      }

      setCoverSlideInputUrl('');
      if (hasPrivateDriveWarning) {
        notifySuccess(
          `${urls.length} bağlantı eklendi ve anlık yayınlandı! Not: Bazı Google Drive bağlantılarında "Bağlantıya sahip olan herkes -> Görüntüleyen" izni kapalıysa ziyaretçilere iframe önizlemesi gösterilir.`
        );
      } else {
        notifySuccess(
          urls.length > 1
            ? `${urls.length} fotoğraf bağlantısı dönüşümlü kapak slaytına eklendi ve anlık yayınlandı!`
            : 'Fotoğraf bağlantısı dönüşümlü kapak slaytına eklendi ve anlık yayınlandı!'
        );
      }
    } catch (err) {
      notifyError(err);
    } finally {
      setCoverBusy(false);
    }
  };

  const handleUploadCoverToDriveAndAdd = async (file: File | undefined) => {
    if (!file) return;
    await handleDirectUploadToDrive(
      file,
      'general',
      'cover-drive',
      async (driveUrl, _fileName, anyonePublic) => {
        if (anyonePublic) {
          const publicWorks = await testAnyCandidateImageLoads(driveUrl);
          if (publicWorks) {
            await handleAddCoverSlideByUrl(driveUrl);
            return;
          }
        }
        try {
          const compressed = await compressImageToDataUrl(file, 960, 0.82, 185000, false);
          await handleAddCoverSlideByUrl(compressed);
        } catch {
          await handleAddCoverSlideByUrl(driveUrl);
        }
      }
    );
  };

  const handleMoveCoverSlide = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= coverSlides.length) return;
    setCoverBusy(true);
    try {
      const currentSlides = await ensureCoverSlidesMigrated();
      const next = [...currentSlides];
      if (!next[index] || !next[targetIdx]) return;
      [next[index], next[targetIdx]] = [next[targetIdx], next[index]];
      await reorderCoverSlides(next);
      notifySuccess('Kapak slayt sırası güncellendi ve anlık yayınlandı.');
    } catch (err) {
      notifyError(err);
    } finally {
      setCoverBusy(false);
    }
  };

  const handleSaveEditedCoverSlide = async () => {
    if (!editingCoverSlideId) return;
    const clean = editingCoverSlideUrl.trim();
    if (!clean) {
      notifyError('Lütfen geçerli bir Google Drive linki veya görsel URL giriniz.');
      return;
    }

    setCoverBusy(true);
    try {
      const currentSlides = await ensureCoverSlidesMigrated();
      const target = currentSlides.find((s) => s.id === editingCoverSlideId);
      if (!target) {
        notifyError('Düzenlenecek kapak fotoğrafı bulunamadı.');
        return;
      }

      const driveInfo = extractGoogleDriveId(clean);
      if (driveInfo && !driveInfo.isFolder && driveToken) {
        await setDriveFileAnyoneReader(driveToken, driveInfo.id);
      }

      await saveCoverSlide({
        id: target.id,
        url: clean,
        sortOrder: target.sortOrder,
      });

      setEditingCoverSlideId(null);
      setEditingCoverSlideUrl('');
      notifySuccess('Kapak fotoğrafı Google Drive linki güncellendi ve anlık yayınlandı!');
    } catch (err) {
      notifyError(err);
    } finally {
      setCoverBusy(false);
    }
  };

  const handleDeleteCoverSlide = async (slide: CoverSlide) => {
    setCoverBusy(true);
    try {
      const currentSlides = await ensureCoverSlidesMigrated();
      if (currentSlides.length <= 1) {
        notifyError('En az 1 kapak fotoğrafı kalmalıdır; yeni fotoğraf ekledikten sonra silebilirsiniz.');
        return;
      }
      const target =
        currentSlides.find((s) => s.id === slide.id || s.url === slide.url) || slide;
      await deleteCoverSlide(target.id);
      if (editingCoverSlideId === slide.id || editingCoverSlideId === target.id) {
        setEditingCoverSlideId(null);
        setEditingCoverSlideUrl('');
      }
      notifySuccess('Kapak fotoğrafı kaldırıldı ve canlı portal güncellendi.');
    } catch (err) {
      notifyError(err);
    } finally {
      setCoverBusy(false);
    }
  };

  const handleQuickRowCoverUpload = (file: File | undefined, item: MediaItem) => {
    readFileAndOpenCropper(file, 'mediaCover', item);
  };

  const handleAddGroupMediaSubmit = async (e: React.FormEvent, targetGroup: MusicGroup) => {
    e.preventDefault();
    try {
      const cleanUrl = groupMediaUrl.trim();
      const driveInfo = extractGoogleDriveId(cleanUrl);
      if (driveInfo && !driveInfo.isFolder && driveToken) {
        await setDriveFileAnyoneReader(driveToken, driveInfo.id);
      }
      const coverDriveInfo = groupMediaCoverUrl.trim()
        ? extractGoogleDriveId(groupMediaCoverUrl.trim())
        : null;
      if (coverDriveInfo && !coverDriveInfo.isFolder && driveToken) {
        await setDriveFileAnyoneReader(driveToken, coverDriveInfo.id);
      }

      const wasEditing = Boolean(editingGroupMediaId);
      await saveMediaItem({
        id: editingGroupMediaId ?? '',
        title: groupMediaTitle || `${targetGroup.name} Performansı`,
        mediaType: groupMediaType,
        url: cleanUrl,
        coverUrl: groupMediaCoverUrl || targetGroup.photoUrl,
        groupId: targetGroup.id,
        conceptTag: targetGroup.name.slice(0, FIELD_LIMITS.conceptTag),
        description: groupMediaDesc,
        sortOrder: editingGroupMediaId ? (editingGroupMediaSortOrder ?? media.length + 1) : media.length + 1,
        createdAt: editingGroupMediaId ? editingGroupMediaCreatedAt : undefined,
      });
      setEditingGroupMediaId(null);
      setEditingGroupMediaCreatedAt(undefined);
      setEditingGroupMediaSortOrder(null);
      setGroupMediaTitle('');
      setGroupMediaUrl('');
      setGroupMediaCoverUrl('');
      setGroupMediaDesc('');
      notifySuccess(
        wasEditing
          ? `${targetGroup.name} medya bağlantısı güncellendi ve anlık yayınlandı.`
          : `${targetGroup.name} için etkinlik medyası eklendi.`
      );
    } catch (err) {
      notifyError(err);
    }
  };

  const handleAddMediaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cleanUrl = newMediaUrl.trim();
      const driveInfo = extractGoogleDriveId(cleanUrl);
      if (driveInfo && !driveInfo.isFolder && driveToken) {
        await setDriveFileAnyoneReader(driveToken, driveInfo.id);
      }
      const coverDriveInfo = newMediaCoverUrl.trim()
        ? extractGoogleDriveId(newMediaCoverUrl.trim())
        : null;
      if (coverDriveInfo && !coverDriveInfo.isFolder && driveToken) {
        await setDriveFileAnyoneReader(driveToken, coverDriveInfo.id);
      }

      await saveMediaItem({
        id: editingMediaId ?? '',
        title: newMediaTitle,
        mediaType: newMediaType,
        url: cleanUrl,
        coverUrl: newMediaCoverUrl,
        groupId: newMediaGroupId,
        conceptTag: newMediaTag,
        description: newMediaDesc,
        sortOrder: editingMediaSortOrder ?? media.length + 1,
        createdAt: editingMediaId ? editingMediaCreatedAt : undefined,
      });
      const wasEditing = Boolean(editingMediaId);
      setEditingMediaId(null);
      setEditingMediaCreatedAt(undefined);
      setEditingMediaSortOrder(null);
      setNewMediaTitle('');
      setNewMediaUrl('');
      setNewMediaCoverUrl('');
      setNewMediaGroupId('');
      setNewMediaDesc('');
      notifySuccess(
        wasEditing
          ? 'Medya ve kapak fotoğrafı güncellendi.'
          : 'Yeni medya ve kapak fotoğrafı kataloğa eklendi.'
      );
    } catch (err) {
      notifyError(err);
    }
  };

  const handleAddCalendarEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveGroupName = calGroupName || (groups[0]?.name ?? 'Tam Kadro');
    const duplicate = findDuplicateCalendarEvent(
      calDate,
      effectiveGroupName,
      calendarEvents,
      editingCalendarEventId
    );
    if (duplicate) {
      notifyError(
        `"${effectiveGroupName}" grubu ${formatTurkishDate(calDate)} tarihinde zaten planlanmış (${duplicate.title}). Aynı gruba aynı tarihte ikinci planlama yapılamaz.`
      );
      return;
    }

    try {
      const wasEditing = Boolean(editingCalendarEventId);
      await saveCalendarEvent({
        id: editingCalendarEventId ?? '',
        eventDate: calDate,
        title: calTitle,
        groupName: effectiveGroupName,
        timeSlot: calTimeSlot,
        status: calStatus,
        notes: calNotes,
        createdAt: editingCalendarEventId ? editingCalendarCreatedAt : undefined,
      });
      setEditingCalendarEventId(null);
      setEditingCalendarCreatedAt(undefined);
      setCalTitle('');
      setCalNotes('');
      notifySuccess(wasEditing ? 'Planlanan etkinlik güncellendi.' : 'Etkinlik takvimine eklendi.');
    } catch (err) {
      notifyError(err);
    }
  };

  const handleApproveInquiryToCalendar = async (inq: HotelInquiry) => {
    if (!inq.eventDate) {
      notifyError('Bu talepte etkinlik tarihi belirtilmemiş.');
      return;
    }
    const targetGroup = inq.conceptTitle || groups[0]?.name || 'Özel Kadro';
    const duplicate = findDuplicateCalendarEvent(inq.eventDate, targetGroup, calendarEvents);
    if (duplicate) {
      notifyError(
        `"${targetGroup}" grubu ${formatTurkishDate(inq.eventDate)} tarihinde zaten planlanmış (${duplicate.title}). Aynı gruba ikinci planlama yapılamaz.`
      );
      return;
    }
    try {
      await saveCalendarEvent({
        id: '',
        eventDate: inq.eventDate,
        title: `${inq.hotelName} Etkinliği`,
        groupName: targetGroup,
        timeSlot: '20:00 – 00:00',
        status: 'booked',
        notes: `Yetkili: ${inq.contactName}`,
      });
      await updateInquiryStatus(inq.id, 'reviewed');
      notifySuccess(`${inq.hotelName} (${formatTurkishDate(inq.eventDate)}) takvime rezerve olarak işlendi.`);
    } catch (err) {
      notifyError(err);
    }
  };

  const handleAddHotelContact = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveHotelContact({
        hotelName: newContactHotel,
        email: newContactEmail,
        contactPerson: newContactPerson,
        city: newContactCity,
      });
      setNewContactHotel('');
      setNewContactEmail('');
      setNewContactPerson('');
      setNewContactCity('');
      notifySuccess('Otel rehbere eklendi.');
    } catch (err) {
      notifyError(err);
    }
  };

  const parsedNewMedia = newMediaUrl.trim() ? parseMediaUrl(newMediaUrl) : null;

  return (
    <div className="min-h-screen bg-[#06111B] text-[#F5EFE6] flex flex-col">
      {/* Yönetici Üst Çubuğu */}
      <header className="sticky top-0 z-40 border-b border-[#D4AF6A]/30 bg-[#081726]/95 backdrop-blur-md px-4 sm:px-8 h-14 flex items-center justify-between gap-6">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => {
              void handleCloseAdmin();
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D4AF6A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Portala Dön</span>
          </button>
          <span className="text-[#D4AF6A]/40 hidden sm:inline" aria-hidden="true">|</span>
          <h1 className="font-display text-base sm:text-lg text-[#F5EFE6] truncate">
            Yönetici Paneli
          </h1>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {autoSaveState === 'saving' ? (
            <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] text-amber-300">
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span>Yayınlanıyor...</span>
            </span>
          ) : autoSaveState === 'saved' ? (
            <span className="hidden lg:inline-flex items-center gap-1 text-[11px] text-emerald-300">
              <Check className="w-3 h-3" />
              <span>Anlık Yayında</span>
            </span>
          ) : null}

          {driveToken ? (
            <button
              type="button"
              disabled={driveSyncing}
              onClick={requestFullDriveBackupWithConfirmation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <HardDrive className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {driveSyncing ? 'Drive’a Kaydediliyor...' : 'Tüm Veriyi Drive’a Kaydet'}
              </span>
              <span className="sm:hidden">Drive Yedek</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={driveConnecting}
              onClick={() => void handleConnectGoogleDrive()}
              className="inline-flex items-center gap-2 px-3 py-1.5 bg-white text-[#1F1F1F] border border-[#dadce0] text-xs font-semibold hover:bg-[#f8f9fa] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <GoogleGIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{driveConnecting ? 'Bağlanıyor...' : 'Google Drive’a Bağlan'}</span>
            </button>
          )}
          <span className="hidden md:inline text-xs text-[#F5EFE6]/70">{user.email}</span>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4AF6A]/40 text-xs text-[#F5EFE6] hover:border-[#D4AF6A] cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5 text-[#D4AF6A]" />
            <span>Çıkış</span>
          </button>
        </div>
      </header>

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 flex-1 space-y-6">
        {quotaExceeded && (
          <div className="border border-amber-400/65 bg-amber-950/35 px-4 py-3 text-xs text-amber-100 space-y-1.5">
            <p className="font-semibold text-amber-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Firestore Günlük Ücretsiz Okuma Kotası Aşıldı</span>
            </p>
            <p className="text-[11px] leading-relaxed text-[#F5EFE6]/85">
              Ücretsiz günlük okuma kotası dolduğu için yeni cihazlar veritabanından güncel kayıtları geçici olarak okuyamıyor (verileriniz veritabanında korunmaktadır). Kota ertesi gün yenilenir veya Firebase Console üzerinden yükseltebilirsiniz.
            </p>
            <a
              href="https://console.firebase.google.com/project/theta-environs-qg33w/firestore/databases/ai-studio-c13a8ba5-6469-4948-abaf-54e869cb463d/data?openUpgradeDialog=true"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[11px] underline text-[#D4AF6A]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Firebase Console → Veritabanı Kotasını Yönet / Yükselt</span>
            </a>
          </div>
        )}

        {/* Canlı Müşteri URL Senkronizasyonu */}
        <div className="border border-emerald-500/40 bg-emerald-950/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0 flex-1">
            <p className="text-xs font-semibold text-emerald-300 flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
              <span>Canlı Bulut Senkronizasyonu Aktif — Yeniden Yayınlamanız Gerekmez</span>
            </p>
            <p className="text-[11px] text-[#F5EFE6]/80 leading-relaxed">
              Burada yaptığınız tüm değişiklikler, eklediğiniz fotoğraflar, Google Drive bağlantıları ve takvim kayıtları müşteri paylaşım URL&apos;sine sahip herkeste anında güncellenir. (Drive linklerinin herkeste açılması için paylaşım ayarının &ldquo;Bağlantıya sahip olan herkes → Görüntüleyen&rdquo; olması yeterlidir.)
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(portalShareUrl);
                  setCopiedLivePortalUrl(true);
                  setTimeout(() => setCopiedLivePortalUrl(false), 2200);
                } catch {
                  setCopiedLivePortalUrl(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] cursor-pointer whitespace-nowrap"
            >
              {copiedLivePortalUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLivePortalUrl ? 'Müşteri Linki Kopyalandı' : 'Müşteri URL Kopyala'}</span>
            </button>
          </div>
        </div>

        {/* Google Drive Arşiv ve Tam Yedekleme Çubuğu */}
        <div className="border border-[#D4AF6A]/45 bg-[#081726] p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <HardDrive className="w-5 h-5 text-[#D4AF6A] shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs sm:text-sm font-medium text-[#F5EFE6]">
                Google Drive Katalog Arşivi{' '}
                {driveToken ? (
                  <span className="ml-1.5 text-[11px] text-emerald-300 font-normal">
                    ● Bağlı
                  </span>
                ) : (
                  <span className="ml-1.5 text-[11px] text-amber-300 font-normal">
                    ● Bağlantı Bekleniyor
                  </span>
                )}
              </p>
              <p className="text-[11px] text-[#F5EFE6]/70">
                {driveSyncing && driveSyncProgress
                  ? driveSyncProgress
                  : 'Eklediğiniz tüm yazılar, afiş/logo görselleri, kadro portreleri, grup fotoğrafları ve videolar Google Drive hesabınızda düzenli klasörlere kaydedilir.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {driveFolderUrl && (
              <a
                href={driveFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#D4AF6A]/55 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Drive Klasörünü Aç</span>
              </a>
            )}
            {driveToken ? (
              <button
                type="button"
                disabled={driveSyncing}
                onClick={requestFullDriveBackupWithConfirmation}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${driveSyncing ? 'animate-spin' : ''}`} />
                <span>
                  {driveSyncing
                    ? 'Kaydediliyor...'
                    : 'Tüm Bilgileri, Yazıları & Medyayı Drive’a Kaydet'}
                </span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={driveConnecting}
                  onClick={() => void handleConnectGoogleDrive()}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-white text-[#1F1F1F] border border-[#dadce0] text-xs font-semibold hover:bg-[#f8f9fa] disabled:opacity-60 cursor-pointer"
                >
                  <GoogleGIcon className="w-4 h-4 shrink-0" />
                  <span>{driveConnecting ? 'Bağlanıyor...' : 'Google Drive ile Bağlan'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDriveHelpOpen((prev) => !prev)}
                  className="px-3 py-2 border border-[#D4AF6A]/45 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                >
                  {driveHelpOpen ? 'Yardımı Gizle' : 'Erişim Engeli Yardımı'}
                </button>
              </div>
            )}
          </div>
        </div>

        {driveHelpOpen && !driveToken && (
          <div className="border border-amber-400/50 bg-amber-950/25 p-4 text-xs text-[#F5EFE6]/85 space-y-2">
            <p className="font-semibold text-amber-300">
              Google Drive Bağlantısında &ldquo;Erişim Engeli&rdquo; Görürseniz:
            </p>
            <ol className="list-decimal pl-5 space-y-1 text-[11px] leading-relaxed">
              <li>
                Açılan Google ekranında sol alttaki <strong>&ldquo;Gelişmiş&rdquo; (Advanced)</strong>{' '}
                ve ardından <strong>&ldquo;Uygulamaya git&rdquo;</strong> seçeneği görünüyorsa onaylayın.
              </li>
              <li>
                Eğer <em>&ldquo;Yalnızca test kullanıcıları erişebilir (Access blocked)&rdquo;</em>{' '}
                uyarısı çıkarsa, Google Cloud Console &rarr; <strong>APIs &amp; Services &rarr; OAuth consent screen &rarr; Test users</strong>{' '}
                bölümüne <strong>{user?.email || ADMIN_EMAIL}</strong> adresini ekleyin.
              </li>
              <li>
                Drive OAuth bağlantısı olmadan da tüm Google Drive paylaşım linklerinizi (
                <code className="text-[#D4AF6A]">drive.google.com/file/d/...</code>) doğrudan
                kapak, kadro ve medya formlarına yapıştırarak anlık yayınlayabilirsiniz.
              </li>
            </ol>
          </div>
        )}

        {/* Sekmeler */}
        <div className="flex flex-wrap gap-2 border-b border-[#D4AF6A]/25 pb-4">
          {(
            [
              ['analytics', 'Ziyaretçi Sayacı'],
              ['outreach', 'Mail Afişi & Toplu Gönderim'],
              ['general', 'Afiş, Logo & Kapak'],
              ['groups', `Müzik Grupları (${groups.length})`],
              ['musicians', `Kadro (${musicians.length})`],
              ['media', 'Fotoğraf & Video (Drive)'],
              ['calendar', 'Takvim Otomasyonu'],
              ['inquiries', `Talepler (${inquiries.length})`],
            ] as [AdminTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => handleTabChange(key)}
              className={`px-3.5 py-2 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === key
                  ? 'bg-[#D4AF6A] text-[#06111B] border-[#D4AF6A]'
                  : 'bg-[#081726] text-[#F5EFE6]/85 border-[#D4AF6A]/30 hover:border-[#D4AF6A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {statusMessage && (
          <div className="border border-emerald-500/50 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-200">
            {statusMessage}
          </div>
        )}

        {errorMessage && (
          <div className="border border-red-500/50 bg-red-950/40 px-4 py-3 text-xs text-red-200">
            {errorMessage}
          </div>
        )}

        {/* TAB 1: ZİYARETÇİ SAYACI */}
        {activeTab === 'analytics' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="border border-[#D4AF6A]/50 bg-[#081726] p-6 space-y-2">
                <p className="text-xs uppercase tracking-wider text-[#D4AF6A]">
                  Toplam Portal Tıklanması
                </p>
                <p className="font-mono text-4xl text-[#F5EFE6] tabular-nums">
                  {analytics.totalClicks ?? 0}
                </p>
                <p className="text-xs text-[#F5EFE6]/65">Afiş ve doğrudan bağlantı girişleri</p>
              </div>

              <div className="border border-[#D4AF6A]/40 bg-[#081726] p-6 space-y-2">
                <p className="text-xs uppercase tracking-wider text-[#D4AF6A]">
                  Afişe Tıklayarak Giriş
                </p>
                <p className="font-mono text-4xl text-[#F5EFE6] tabular-nums">
                  {analytics.posterClicks ?? 0}
                </p>
                <p className="text-xs text-[#F5EFE6]/65">Afiş üzerinden açılan oturumlar</p>
              </div>

              <div className="border border-[#D4AF6A]/40 bg-[#081726] p-6 space-y-2">
                <p className="text-xs uppercase tracking-wider text-[#D4AF6A]">
                  Video &amp; Medya İzlenme
                </p>
                <p className="font-mono text-4xl text-[#F5EFE6] tabular-nums">
                  {analytics.mediaClicks ?? 0}
                </p>
                <p className="text-xs text-[#F5EFE6]/65">Galeri ve Drive video tıklamaları</p>
              </div>

              <div className="border border-[#D4AF6A]/40 bg-[#081726] p-6 space-y-2">
                <p className="text-xs uppercase tracking-wider text-[#D4AF6A]">
                  Gelen Otel Talepleri
                </p>
                <p className="font-mono text-4xl text-[#F5EFE6] tabular-nums">
                  {inquiries.length}
                </p>
                <p className="text-xs text-[#F5EFE6]/65">
                  Son ziyaret: {formatTimestamp(analytics.lastVisitedAt)}
                </p>
              </div>
            </div>

            <div className="border border-[#D4AF6A]/35 bg-[#081726] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-xl text-[#D4AF6A]">
                  Son Portal Giriş Kayıtları
                </h2>
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4AF6A]/40 text-xs text-[#F5EFE6]/80 hover:border-[#D4AF6A] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Sayacı Sıfırla</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#D4AF6A]">Emin misiniz?</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await resetAnalyticsCounters();
                        setConfirmReset(false);
                        notifySuccess('Ziyaretçi sayacı sıfırlandı.');
                      }}
                      className="px-3 py-1 bg-red-600 text-white text-xs cursor-pointer"
                    >
                      Evet, Sıfırla
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-3 py-1 border border-[#D4AF6A]/40 text-xs cursor-pointer"
                    >
                      İptal
                    </button>
                  </div>
                )}
              </div>

              {visitEvents.length === 0 ? (
                <p className="text-sm text-[#F5EFE6]/65 py-4">
                  Henüz ziyaret kaydı bulunmuyor. Afiş görseline tıklandığında burada anlık
                  olarak listelenecektir.
                </p>
              ) : (
                <div className="divide-y divide-[#D4AF6A]/15 text-xs">
                  {visitEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-[#D4AF6A] font-medium">
                          {ev.source === 'poster'
                            ? 'Afiş Tıklaması'
                            : ev.source === 'media'
                            ? 'Medya / Drive İzleme'
                            : 'Doğrudan Portal Girişi'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#F5EFE6]/70">
                          {ev.deviceType === 'mobile' ? 'Mobil Cihaz' : 'Masaüstü'}
                        </span>
                      </div>
                      <span className="font-mono text-[#F5EFE6]/65 tabular-nums">
                        {formatTimestamp(ev.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: MAİL AFİŞİ OLUŞTURUCU & TOPLU GÖNDERİM (TIKLANABİLİR GÖRSEL POSTER) */}
        {activeTab === 'outreach' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Sol: Mail Afişi Tasarımcısı + Canlı Tıklanabilir Önizleme + Maile Ekleme */}
            <div className="lg:col-span-6 border border-[#D4AF6A]/45 bg-[#081726] p-5 sm:p-6 space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-xl sm:text-2xl text-[#D4AF6A]">
                  Mail Afişi Oluştur &amp; Görsel Poster Ekle
                </h2>
                <p className="text-xs text-[#F5EFE6]/75 leading-relaxed">
                  İşverenlere göndereceğiniz maildeki görsel afişi buradan oluşturun, fotoğrafını
                  seçip kırpın. Kopyaladığınız afişi maile yapıştırdığınızda üzerine tıklayan
                  kişiler doğrudan portalınıza yönlendirilir.
                </p>
              </div>

              {/* Afiş Görseli Seçme & Kırpma */}
              <div className="border border-[#D4AF6A]/35 bg-[#06111B] p-4 space-y-3">
                <span className="text-xs font-semibold text-[#D4AF6A] block">
                  1. Afiş Fotoğrafını Seç &amp; Kırp / Yakınlaştır
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Dosyadan Seç &amp; Kırp</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        handleFileUpload(file, 'poster');
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      openCropperWithSource(
                        getDisplayPhotoUrl(draftProfile.posterImageUrl) ||
                          '/assets/catalog/stage-ballroom.jpg',
                        'poster'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#D4AF6A]/55 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                  >
                    <Crop className="w-3.5 h-3.5" />
                    <span>Mevcut Fotoğrafı Kırp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void persistProfileNow(
                        draftProfileRef.current,
                        'Mail afişi tasarımı canlı portal afişine de kaydedildi.'
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-emerald-500/50 text-xs text-emerald-300 hover:bg-emerald-950/40 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Afişi Kaydet</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {STAGE_IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() =>
                        updateDraftProfile(
                          (prev) => ({ ...prev, posterImageUrl: preset.url }),
                          true,
                          'Afiş sahne görseli güncellendi ve anlık yayınlandı.'
                        )
                      }
                      className={`px-2 py-1 text-[10px] border cursor-pointer ${
                        draftProfile.posterImageUrl === preset.url
                          ? 'bg-[#D4AF6A] text-[#06111B] border-[#D4AF6A] font-semibold'
                          : 'border-[#D4AF6A]/30 text-[#F5EFE6]/75 hover:border-[#D4AF6A]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.posterTitle}
                    value={draftProfile.posterTitle}
                    onChange={(e) =>
                      updateDraftProfile((prev) => ({ ...prev, posterTitle: e.target.value }))
                    }
                    placeholder="Afiş Başlığı"
                    className="px-3 py-2 bg-[#081726] border border-[#D4AF6A]/35 text-xs"
                  />
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.posterCtaText}
                    value={draftProfile.posterCtaText}
                    onChange={(e) =>
                      updateDraftProfile((prev) => ({ ...prev, posterCtaText: e.target.value }))
                    }
                    placeholder="Buton Metni (Portala Giriş Yap)"
                    className="px-3 py-2 bg-[#081726] border border-[#D4AF6A]/35 text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.posterDescription}
                  value={draftProfile.posterDescription}
                  onChange={(e) =>
                    updateDraftProfile((prev) => ({
                      ...prev,
                      posterDescription: e.target.value,
                    }))
                  }
                  placeholder="Afiş Açıklama Metni"
                  className="w-full px-3 py-2 bg-[#081726] border border-[#D4AF6A]/35 text-xs"
                />

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#F5EFE6]/80">
                    Afişe Tıklanınca Yönlendirilecek Portal Linki
                  </span>
                  <input
                    type="url"
                    value={outreachPortalUrl}
                    onChange={(e) => setOutreachPortalUrl(e.target.value)}
                    placeholder="https://.../?enter=portal"
                    className="w-full px-3 py-2 bg-[#081726] border border-[#D4AF6A]/35 text-xs font-mono text-[#D4AF6A]"
                  />
                </label>
              </div>

              {/* Canlı Tıklanabilir Afiş Ön İzlemesi */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[#F5EFE6]/70">
                  <span>Canlı Mail Afişi Önizlemesi</span>
                  <span className="text-[#D4AF6A]">Tıklanınca Portala Yönlendirir</span>
                </div>
                <a
                  href={portalTargetLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Tıklanınca açılacak portalı test et"
                  className="block border border-[#D4AF6A]/55 bg-[#06111B] aspect-[1000/1400] max-w-[300px] mx-auto overflow-hidden hover:border-[#D4AF6A] transition-colors relative group"
                >
                  {renderingPoster ? (
                    <div className="w-full h-full flex items-center justify-center">
                      <p className="text-xs text-[#D4AF6A]">Afiş görseli hazırlanıyor...</p>
                    </div>
                  ) : posterPreviewUrl ? (
                    <>
                      <img
                        src={posterPreviewUrl}
                        alt="Mail için oluşturulan tıklanabilir afiş görseli"
                        className="w-full h-full object-contain"
                      />
                      <span className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-1 bg-[#06111B]/90 border border-[#D4AF6A]/70 text-[10px] text-[#D4AF6A] opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                        Portalı Test Et →
                      </span>
                    </>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <p className="text-xs text-[#F5EFE6]/60">Önizleme bekleniyor</p>
                    </div>
                  )}
                </a>
                {posterImageFallback && (
                  <p className="text-[11px] text-amber-300 text-center">
                    Seçili dış URL tarayıcı CORS engeli nedeniyle varsayılan sahne fotoğrafıyla
                    gösteriliyor. Kendi fotoğrafınızı kullanmak için yukarıdan &ldquo;Dosyadan Seç &amp; Kırp&rdquo;
                    butonunu kullanabilirsiniz.
                  </p>
                )}
              </div>

              {/* Maile Görsel Poster Ekleme Butonları */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleCopyClickablePosterForEmail}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] cursor-pointer"
                >
                  {copiedClickablePoster ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>
                    {copiedClickablePoster
                      ? 'Tıklanabilir Afiş Kopyalandı — Maile Yapıştırın (Ctrl+V)'
                      : 'Tıklanabilir Görsel Afişi Kopyala (Maile Yapıştır)'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPosterToClipboard}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 border border-[#D4AF6A]/50 text-xs text-[#F5EFE6] hover:border-[#D4AF6A] cursor-pointer"
                  >
                    {copiedPosterImage ? (
                      <Check className="w-3.5 h-3.5 text-[#D4AF6A]" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5 text-[#D4AF6A]" />
                    )}
                    <span>{copiedPosterImage ? 'PNG Kopyalandı' : 'PNG Resim Kopyala'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadPoster}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 border border-[#D4AF6A]/50 text-xs text-[#F5EFE6] hover:border-[#D4AF6A] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#D4AF6A]" />
                    <span>Afişi İndir (.PNG)</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Sağ: Toplu Alıcı Rehberi ve Mail Gönderim */}
            <div className="lg:col-span-6 space-y-5">
              <div className="border border-[#D4AF6A]/45 bg-[#081726] p-6 space-y-4">
                <h2 className="font-display text-xl text-[#D4AF6A]">
                  İşveren / Otel Alıcı Listesi ({allBccEmails.length} seçili)
                </h2>

                {hotelContacts.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#F5EFE6]/80">Kayıtlı Otel Rehberi</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedContactIds(
                            selectedContactIds.length === hotelContacts.length
                              ? []
                              : hotelContacts.map((c) => c.id)
                          )
                        }
                        className="text-[#D4AF6A] hover:underline cursor-pointer"
                      >
                        {selectedContactIds.length === hotelContacts.length
                          ? 'Seçimi Temizle'
                          : 'Tümünü Seç'}
                      </button>
                    </div>
                    <div className="max-h-48 overflow-y-auto border border-[#D4AF6A]/25 divide-y divide-[#D4AF6A]/15">
                      {hotelContacts.map((c) => {
                        const checked = selectedContactIds.includes(c.id);
                        return (
                          <div
                            key={c.id}
                            className="px-3 py-2 flex items-center justify-between gap-3 text-xs bg-[#06111B]/70"
                          >
                            <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedContactIds((prev) =>
                                    prev.includes(c.id)
                                      ? prev.filter((id) => id !== c.id)
                                      : [...prev, c.id]
                                  )
                                }
                              />
                              <span className="truncate font-medium text-[#F5EFE6]">
                                {c.hotelName}
                              </span>
                              <span className="text-[#D4AF6A] truncate">{c.email}</span>
                            </label>
                            <button
                              type="button"
                              disabled={deletingId === c.id}
                              onClick={async () => {
                                try {
                                  setDeletingId(c.id);
                                  await deleteHotelContact(c.id);
                                  notifySuccess('Otel rehberden silindi.');
                                } catch (err) {
                                  notifyError(err);
                                } finally {
                                  setDeletingId(null);
                                }
                              }}
                              aria-label="Oteli Sil"
                              className="text-red-300/80 hover:text-red-300 disabled:opacity-40 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs text-[#F5EFE6]/80">
                    Hızlı Toplu E-Posta Yapıştır (Virgül veya alt alta birden fazla otel / işveren maili)
                  </span>
                  <textarea
                    rows={3}
                    value={manualBulkEmails}
                    onChange={(e) => setManualBulkEmails(e.target.value)}
                    placeholder={'events@otel1.com\nbanquet@otel2.com\ninfo@otel3.com'}
                    className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-xs font-mono"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs text-[#F5EFE6]/80">Ek Davet Notu (İsteğe Bağlı)</span>
                  <input
                    type="text"
                    value={outreachNote}
                    onChange={(e) => setOutreachNote(e.target.value)}
                    placeholder="Örn. 2026 sezon açılışı ve gala organizasyonlarınız için özel kadromuzla..."
                    className="w-full px-3.5 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <a
                    href={gmailComposeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-3 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585]"
                  >
                    <Mail className="w-4 h-4" />
                    <span>Gmail&apos;de Oluştur ({allBccEmails.length} Gizli Alıcı)</span>
                  </a>

                  <a
                    href={bulkMailtoHref}
                    className="inline-flex items-center gap-2 px-4 py-3 border border-[#D4AF6A]/55 text-[#F5EFE6] text-xs font-semibold hover:border-[#D4AF6A]"
                  >
                    <Send className="w-4 h-4 text-[#D4AF6A]" />
                    <span>Mail Uygulamasını Aç (BCC)</span>
                  </a>
                </div>

                <div className="border border-[#D4AF6A]/25 bg-[#06111B] p-3 text-[11px] text-[#F5EFE6]/75 leading-relaxed space-y-1">
                  <p className="text-[#D4AF6A] font-semibold">
                    Görsel Afişi Tıklanabilir Olarak Maile Nasıl Eklersiniz?
                  </p>
                  <p>
                    1) Soldaki <strong>&ldquo;Tıklanabilir Görsel Afişi Kopyala&rdquo;</strong>{' '}
                    butonuna tıklayın.
                  </p>
                  <p>
                    2) Yukarıdan <strong>&ldquo;Gmail&apos;de Oluştur&rdquo;</strong> veya{' '}
                    <strong>&ldquo;Mail Uygulamasını Aç&rdquo;</strong> butonuna basıp mail gövdesine{' '}
                    <strong>Yapıştır (Ctrl+V)</strong> yapın. Görsel afiş doğrudan mail içinde görünecek
                    ve tıklayan herkes otomatik olarak portala girecektir.
                  </p>
                </div>
              </div>

              {/* Rehbere Yeni Otel Ekle */}
              <form
                onSubmit={handleAddHotelContact}
                className="border border-[#D4AF6A]/35 bg-[#081726] p-5 space-y-3"
              >
                <h3 className="font-display text-base text-[#D4AF6A]">
                  Otel / İşveren Rehberine Yeni Alıcı Kaydet
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={newContactHotel}
                    onChange={(e) => setNewContactHotel(e.target.value)}
                    placeholder="Otel / Kurum Adı *"
                    className="px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                  />
                  <input
                    type="email"
                    required
                    value={newContactEmail}
                    onChange={(e) => setNewContactEmail(e.target.value)}
                    placeholder="E-Posta Adresi *"
                    className="px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                  />
                  <input
                    type="text"
                    value={newContactPerson}
                    onChange={(e) => setNewContactPerson(e.target.value)}
                    placeholder="Yetkili Kişi"
                    className="px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                  />
                  <input
                    type="text"
                    value={newContactCity}
                    onChange={(e) => setNewContactCity(e.target.value)}
                    placeholder="Şehir / Bölge"
                    className="px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#D4AF6A]/55 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Rehbere Ekle</span>
                </button>
              </form>
            </div>

            {/* Alt Bölüm: Sadece Takvim QR Kodu + Mobil APK Kiti */}
            <div className="lg:col-span-12 space-y-6 pt-2">
              <QrCodeStudio
                orchestraTitle={draftProfile.title}
                standaloneCalendarUrl={standaloneCalendarUrl}
                portalUrl={portalShareUrl}
                contactPhone={draftProfile.contactPhone}
              />
              <MobileApkStudio
                orchestraTitle={draftProfile.title}
                shareOrigin={shareOrigin}
              />
            </div>
          </div>
        )}

        {/* TAB 3: AFİŞ, LOGO, KAPAK FOTOĞRAFI & GENEL BİLGİLER */}
        {activeTab === 'general' && (
          <form
            onSubmit={handleSaveProfile}
            className="border border-[#D4AF6A]/45 bg-[#081726] p-6 sm:p-8 space-y-6 max-w-5xl"
          >
            <h2 className="font-display text-2xl text-[#D4AF6A]">
              Afiş, Logo, Kapak Fotoğrafı ve Vizyon / Misyon Düzenle
            </h2>

            {/* 1) Orkestra Logosu + 2) Portal Kapak Fotoğrafı */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Orkestra Logosu (Afiş & Portal) */}
              <div className="border border-[#D4AF6A]/35 bg-[#06111B] p-4 space-y-3">
                <p className="text-sm font-display text-[#D4AF6A]">
                  Orkestra Logosu (Üstte Ortalı, Yuvarlak Çerçeveli)
                </p>
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-full overflow-hidden border border-[#D4AF6A]/65 bg-[#06111B] flex items-center justify-center shrink-0">
                    {draftProfile.logoUrl ? (
                      <img
                        src={getDisplayPhotoUrl(draftProfile.logoUrl)}
                        alt="Orkestra Logosu"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[10px] text-[#F5EFE6]/50 text-center">Logo Yok</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {uploadingTarget === 'logo' ? 'Yükleniyor...' : 'Dosyadan Logo Seç'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            void handleFileUpload(file, 'logo');
                          }}
                        />
                      </label>
                      {draftProfile.logoUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              openCropperWithSource(
                                getDisplayPhotoUrl(draftProfile.logoUrl),
                                'logo'
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-2 border border-[#D4AF6A]/55 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                          >
                            <Crop className="w-3.5 h-3.5" />
                            <span>Kırp &amp; Şeffaf Yap</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateDraftProfile(
                                (prev) => ({ ...prev, logoUrl: '' }),
                                true,
                                'Logo kaldırıldı ve canlı portalda güncellendi.'
                              )
                            }
                            className="px-2.5 py-2 border border-[#D4AF6A]/40 text-xs text-[#F5EFE6]/80 hover:border-[#D4AF6A] cursor-pointer"
                          >
                            Logoyu Kaldır
                          </button>
                        </>
                      )}
                    </div>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.logoUrl}
                      value={draftProfile.logoUrl}
                      onChange={(e) =>
                        updateDraftProfile((prev) => ({ ...prev, logoUrl: e.target.value }))
                      }
                      placeholder="Logo görsel URL veya Google Drive linki"
                      className="w-full px-3 py-2 bg-[#081726] border border-[#D4AF6A]/35 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Portal Kapak Fotoğrafları (1. Sayfa — Sınırsız Dönüşümlü Slayt & Drive Linkleri) */}
              <div className="border border-[#D4AF6A]/35 bg-[#06111B] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-display text-[#D4AF6A]">
                      Portal Kapak Fotoğrafları (1. Sayfa — Dönüşümlü Slayt)
                    </p>
                    <p className="text-[11px] text-[#F5EFE6]/70">
                      6&apos;dan fazla sınırsız fotoğraf ve Google Drive linki ekleyebilirsiniz. Her eklenen veya değiştirilen fotoğraf anlık yayınlanır.
                    </p>
                  </div>
                  <span className="font-mono text-[11px] px-2 py-0.5 border border-[#D4AF6A]/45 text-[#D4AF6A] tabular-nums">
                    {coverSlides.length} Fotoğraf · Anlık Yayında
                  </span>
                </div>

                {/* Ekli Kapak Fotoğrafları Listesi */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {coverSlides.map((slide, idx) => (
                    <div
                      key={slide.id}
                      className="border border-[#D4AF6A]/35 bg-[#081726] p-1.5 space-y-1.5"
                    >
                      <div className="relative aspect-[4/3] overflow-hidden bg-[#06111B]">
                        <CoverSlideThumb
                          url={slide.url}
                          alt={`Kapak Fotoğrafı ${idx + 1}`}
                        />
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 bg-[#06111B]/85 border border-[#D4AF6A]/45 font-mono text-[10px] text-[#D4AF6A]">
                          #{idx + 1}
                        </span>
                        {extractGoogleDriveId(slide.url) && (
                          <span className="absolute top-1 right-1 px-1.5 py-0.5 bg-[#06111B]/85 border border-emerald-400/50 text-[9px] text-emerald-300">
                            Drive
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={coverBusy || idx === 0}
                            onClick={() => void handleMoveCoverSlide(idx, -1)}
                            title="Sola taşı"
                            className="p-1 border border-[#D4AF6A]/30 text-[#F5EFE6]/80 hover:border-[#D4AF6A] disabled:opacity-30 cursor-pointer"
                          >
                            <ChevronLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={coverBusy || idx === coverSlides.length - 1}
                            onClick={() => void handleMoveCoverSlide(idx, 1)}
                            title="Sağa taşı"
                            className="p-1 border border-[#D4AF6A]/30 text-[#F5EFE6]/80 hover:border-[#D4AF6A] disabled:opacity-30 cursor-pointer"
                          >
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={coverBusy}
                            onClick={() => {
                              setEditingCoverSlideId(slide.id);
                              setEditingCoverSlideUrl(slide.url);
                            }}
                            title="Google Drive Linkini / URL'yi Düzenle"
                            className={`inline-flex items-center gap-1 px-1.5 py-1 border text-[10px] cursor-pointer disabled:opacity-40 ${
                              editingCoverSlideId === slide.id
                                ? 'bg-[#D4AF6A] text-[#06111B] border-[#D4AF6A] font-semibold'
                                : 'border-[#D4AF6A]/45 text-[#F5EFE6]/85 hover:border-[#D4AF6A]'
                            }`}
                          >
                            <Link2 className="w-3 h-3" />
                            <span>Link</span>
                          </button>
                          <button
                            type="button"
                            disabled={coverBusy}
                            onClick={() =>
                              void openCropperWithSource(
                                getDisplayPhotoUrl(slide.url) ||
                                  '/assets/catalog/stage-conductor.jpg',
                                'cover',
                                {
                                  coverSlideItem: slide,
                                  coverSlideDisplayNumber: idx + 1,
                                }
                              )
                            }
                            title="Fotoğrafı Kırp / Düzenle"
                            className="inline-flex items-center gap-1 px-1.5 py-1 border border-[#D4AF6A]/50 text-[10px] text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer disabled:opacity-40"
                          >
                            <Crop className="w-3 h-3" />
                            <span>Kırp</span>
                          </button>
                          {coverSlides.length > 1 && (
                            <button
                              type="button"
                              disabled={coverBusy}
                              onClick={() => void handleDeleteCoverSlide(slide)}
                              title="Kaldır"
                              className="p-1 border border-red-500/40 text-red-300 hover:bg-red-950/50 cursor-pointer disabled:opacity-40"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Seçili Kapak Slaytının Google Drive Linkini / URL'sini Düzenleme Kutusu */}
                {editingCoverSlideId && (
                  <div className="border border-[#D4AF6A] bg-[#081726] p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#D4AF6A]">
                        Kapak Fotoğrafı Bağlantısını / Google Drive Linkini Düzenle
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCoverSlideId(null);
                          setEditingCoverSlideUrl('');
                        }}
                        className="text-[11px] text-[#F5EFE6]/70 hover:text-[#D4AF6A] cursor-pointer"
                      >
                        Kapat
                      </button>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-16 h-12 shrink-0 border border-[#D4AF6A]/40 bg-[#06111B] overflow-hidden">
                        <CoverSlideThumb
                          url={editingCoverSlideUrl || '/assets/catalog/stage-conductor.jpg'}
                          alt="Düzenlenen Kapak Fotoğrafı"
                        />
                      </div>
                      <input
                        type="text"
                        value={editingCoverSlideUrl}
                        onChange={(e) => setEditingCoverSlideUrl(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSaveEditedCoverSlide();
                          }
                        }}
                        placeholder="Yeni Google Drive linki veya görsel URL giriniz"
                        className="flex-1 min-w-0 px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/45 text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[10px] text-[#F5EFE6]/65">
                        {editingCoverSlideUrl.startsWith('data:image/')
                          ? 'Yüklenmiş yerel görsel. Yeni bir Google Drive linki yapıştırarak değiştirebilirsiniz.'
                          : extractGoogleDriveId(editingCoverSlideUrl)
                          ? `Google Drive Kimliği: ${extractGoogleDriveId(editingCoverSlideUrl)?.id}`
                          : 'Doğrudan görsel bağlantısı veya Google Drive linki girebilirsiniz.'}
                      </div>
                      <div className="flex items-center gap-2">
                        {editingCoverSlideUrl.startsWith('http') && (
                          <a
                            href={editingCoverSlideUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D4AF6A]/45 text-[11px] text-[#D4AF6A]"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Linki Aç</span>
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={coverBusy || !editingCoverSlideUrl.trim()}
                          onClick={() => void handleSaveEditedCoverSlide()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#D4AF6A] text-[#06111B] text-[11px] font-semibold hover:bg-[#E5C585] disabled:opacity-40 cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Linki Kaydet &amp; Yayınla</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Çoklu Dosya Seçimi (Sınırsız & Anlık Yayın) + Tekli Kırp + Drive Yükle */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {coverBusy ? 'Yayınlanıyor...' : 'Çoklu Fotoğraf Seç & Yayınla'}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      disabled={coverBusy}
                      className="sr-only"
                      onChange={(e) => {
                        void handleMultipleCoverFilesUpload(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-2 border border-[#D4AF6A]/55 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer">
                    <Crop className="w-3.5 h-3.5" />
                    <span>Seç &amp; Kırparak Ekle</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={coverBusy}
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleFileUpload(file, 'cover');
                      }}
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-2 border border-emerald-500/45 text-xs text-emerald-300 hover:bg-emerald-950/30 cursor-pointer">
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>
                      {uploadingTarget === 'cover-drive'
                        ? 'Drive’a Yükleniyor...'
                        : 'Drive’a Yükle & Ekle'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={coverBusy || uploadingTarget === 'cover-drive'}
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleUploadCoverToDriveAndAdd(file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={coverBusy}
                    onClick={() =>
                      void handleAddCoverSlideByUrl('/assets/catalog/stage-conductor.jpg')
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-2 border border-[#D4AF6A]/45 text-xs text-[#F5EFE6]/90 hover:border-[#D4AF6A] cursor-pointer disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#D4AF6A]" />
                    <span>Eski Kapak Fotoğrafını Ekle</span>
                  </button>
                </div>

                {/* Google Drive Linki veya URL ile Anlık Ekle */}
                <div className="space-y-1">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={coverSlideInputUrl}
                      onChange={(e) => setCoverSlideInputUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddCoverSlideByUrl(coverSlideInputUrl);
                        }
                      }}
                      placeholder="Google Drive fotoğraf linki veya görsel URL yapıştırıp Ekle'ye basın"
                      className="flex-1 px-3 py-2 bg-[#081726] border border-[#D4AF6A]/35 text-xs"
                    />
                    <button
                      type="button"
                      disabled={coverBusy || !coverSlideInputUrl.trim()}
                      onClick={() => void handleAddCoverSlideByUrl(coverSlideInputUrl)}
                      className="inline-flex items-center gap-1 px-3 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] cursor-pointer shrink-0 disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ekle &amp; Yayınla</span>
                    </button>
                  </div>
                  <p className="text-[10px] text-[#F5EFE6]/60">
                    Birden fazla Google Drive linkini alt alta veya boşlukla ayırıp tek seferde ekleyebilirsiniz. Drive dosyalarının &ldquo;Bağlantıya sahip olan herkes&rdquo; olarak paylaşıldığından emin olun.
                  </p>
                </div>

                {/* Hazır Sahne Fotoğraflarından Slayta Anlık Ekle */}
                <div className="space-y-1">
                  <span className="text-[11px] text-[#F5EFE6]/70 block">
                    Hazır Sahne Görsellerinden Slayta Anlık Ekle / Çıkar:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {STAGE_IMAGE_PRESETS.map((preset) => {
                      const existingMatch = coverSlides.find((s) => s.url === preset.url);
                      const alreadyIn = Boolean(existingMatch);
                      return (
                        <button
                          key={preset.url}
                          type="button"
                          disabled={coverBusy}
                          onClick={() => {
                            if (existingMatch) {
                              void handleDeleteCoverSlide(existingMatch);
                            } else {
                              void handleAddCoverSlideByUrl(preset.url);
                            }
                          }}
                          className={`px-2 py-1 text-[10px] border cursor-pointer disabled:opacity-40 ${
                            alreadyIn
                              ? 'bg-[#D4AF6A] text-[#06111B] border-[#D4AF6A] font-semibold'
                              : 'border-[#D4AF6A]/35 text-[#F5EFE6]/80 hover:border-[#D4AF6A]'
                          }`}
                        >
                          {alreadyIn ? `✓ ${preset.label}` : `+ ${preset.label}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Afiş Fotoğrafı Seçimi (Dosyadan Yükle, Google Drive veya Hazır Sahne Fotoğrafları) */}
            <div className="border border-[#D4AF6A]/35 bg-[#06111B] p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                <div className="md:col-span-4 aspect-[4/3] border border-[#D4AF6A]/45 overflow-hidden bg-[#081726]">
                  <CoverSlideThumb
                    url={draftProfile.posterImageUrl || '/assets/catalog/stage-ballroom.jpg'}
                    alt="Seçili Afiş Fotoğrafı"
                  />
                </div>
                <div className="md:col-span-8 space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] transition-colors cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>
                        {uploadingTarget === 'poster'
                          ? 'Fotoğraf Hazırlanıyor...'
                          : 'Afiş Fotoğrafı Seç & Yükle (PC / Telefon)'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          void handleFileUpload(file, 'poster');
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        openCropperWithSource(
                          getDisplayPhotoUrl(draftProfile.posterImageUrl) ||
                            '/assets/catalog/stage-ballroom.jpg',
                          'poster'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-[#D4AF6A]/60 text-xs font-medium text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                    >
                      <Crop className="w-3.5 h-3.5" />
                      <span>Kırp / Yakınlaştır</span>
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-[#D4AF6A]/60 text-xs font-medium text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Hemen Yayınla</span>
                    </button>
                  </div>

                  <label className="block space-y-1.5">
                    <span className="text-xs text-[#D4AF6A] font-medium">
                      Veya Afiş Fotoğrafı Bağlantısı (Google Drive Linki / Görsel URL)
                    </span>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.posterImageUrl}
                      value={draftProfile.posterImageUrl}
                      onChange={(e) =>
                        updateDraftProfile((prev) => ({
                          ...prev,
                          posterImageUrl: e.target.value,
                        }))
                      }
                      placeholder="/assets/catalog/stage-ballroom.jpg veya Google Drive linki"
                      className="w-full px-3.5 py-2.5 bg-[#081726] border border-[#D4AF6A]/35 text-xs"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <span className="text-[11px] text-[#F5EFE6]/70 block">
                      Katalog Sahne Görsellerinden Hızlı Seç (Afiş — Anlık Yayınlanır):
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {STAGE_IMAGE_PRESETS.map((preset) => (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() =>
                            updateDraftProfile(
                              (prev) => ({ ...prev, posterImageUrl: preset.url }),
                              true,
                              'Afiş fotoğrafı seçildi ve canlı portala anlık yayınlandı.'
                            )
                          }
                          className={`px-2.5 py-1.5 text-[11px] border cursor-pointer ${
                            draftProfile.posterImageUrl === preset.url
                              ? 'bg-[#D4AF6A] text-[#06111B] border-[#D4AF6A] font-semibold'
                              : 'border-[#D4AF6A]/35 text-[#F5EFE6]/80 hover:border-[#D4AF6A]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs text-[#F5EFE6]/80">Orkestra Başlığı</span>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.title}
                  value={draftProfile.title}
                  onChange={(e) =>
                    updateDraftProfile((prev) => ({ ...prev, title: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs text-[#F5EFE6]/80">Katalog Alt Başlığı</span>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.subtitle}
                  value={draftProfile.subtitle}
                  onChange={(e) =>
                    updateDraftProfile((prev) => ({ ...prev, subtitle: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs text-[#F5EFE6]/80">Afiş Ana Mesaj Başlığı</span>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.posterTitle}
                  value={draftProfile.posterTitle}
                  onChange={(e) =>
                    updateDraftProfile((prev) => ({ ...prev, posterTitle: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs text-[#F5EFE6]/80">Afiş Buton Metni</span>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.posterCtaText}
                  value={draftProfile.posterCtaText}
                  onChange={(e) =>
                    updateDraftProfile((prev) => ({ ...prev, posterCtaText: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs text-[#F5EFE6]/80">
                  1. Yetkili İsim Soyisim (Takvim &amp; Kapak İletişim)
                </span>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.contactName}
                  value={draftProfile.contactPersonName}
                  onChange={(e) =>
                    updateDraftProfile((prev) => ({
                      ...prev,
                      contactPersonName: e.target.value,
                    }))
                  }
                  placeholder="Örn. Kıvanç Büyümez"
                  className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs text-[#F5EFE6]/80">1. İletişim Telefonu</span>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.phone}
                  value={draftProfile.contactPhone}
                  onChange={(e) =>
                    updateDraftProfile((prev) => ({
                      ...prev,
                      contactPhone: e.target.value,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs text-[#F5EFE6]/80">
                  2. Yetkili İsim Soyisim (Yanında Görünecek)
                </span>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.contactName}
                  value={draftProfile.contactPersonName2}
                  onChange={(e) =>
                    updateDraftProfile((prev) => ({
                      ...prev,
                      contactPersonName2: e.target.value,
                    }))
                  }
                  placeholder="İsteğe bağlı 2. isim soyisim"
                  className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs text-[#F5EFE6]/80">2. İletişim Telefonu</span>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.phone}
                  value={draftProfile.contactPhone2}
                  onChange={(e) =>
                    updateDraftProfile((prev) => ({
                      ...prev,
                      contactPhone2: e.target.value,
                    }))
                  }
                  placeholder="İsteğe bağlı 2. numara"
                  className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                />
              </label>
              <label className="block space-y-1.5 sm:col-span-2">
                <span className="text-xs text-[#F5EFE6]/80">Kurumsal E-Posta</span>
                <input
                  type="email"
                  required
                  maxLength={FIELD_LIMITS.email}
                  value={draftProfile.contactEmail}
                  onChange={(e) =>
                    updateDraftProfile((prev) => ({
                      ...prev,
                      contactEmail: e.target.value,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs text-[#F5EFE6]/80">Afiş Açıklama Metni</span>
              <textarea
                rows={2}
                required
                maxLength={FIELD_LIMITS.posterDescription}
                value={draftProfile.posterDescription}
                onChange={(e) =>
                  updateDraftProfile((prev) => ({
                    ...prev,
                    posterDescription: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs text-[#F5EFE6]/80">Ana Google Drive Klasör Bağlantısı</span>
              <input
                type="url"
                maxLength={FIELD_LIMITS.link}
                value={draftProfile.contactLink}
                onChange={(e) =>
                  updateDraftProfile((prev) => ({ ...prev, contactLink: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
              />
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs text-[#F5EFE6]/80">Vizyon Metni</span>
                <textarea
                  rows={4}
                  required
                  maxLength={FIELD_LIMITS.visionText}
                  value={draftProfile.visionText}
                  onChange={(e) =>
                    updateDraftProfile((prev) => ({ ...prev, visionText: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs text-[#F5EFE6]/80">Misyon Metni</span>
                <textarea
                  rows={4}
                  required
                  maxLength={FIELD_LIMITS.missionText}
                  value={draftProfile.missionText}
                  onChange={(e) =>
                    updateDraftProfile((prev) => ({ ...prev, missionText: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                />
              </label>
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#D4AF6A] text-[#06111B] text-sm font-semibold hover:bg-[#E5C585] cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Afiş ve Katalog Bilgilerini Kaydet &amp; Yayınla</span>
            </button>
          </form>
        )}

        {/* TAB 4: MÜZİK GRUPLARI (DUO, TRIO, QUARTET, ORKESTRA) */}
        {activeTab === 'groups' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl text-[#D4AF6A]">
                  Müzik Grupları Yönetimi (Duo, Trio, Quartet vs.)
                </h2>
                <p className="text-xs text-[#F5EFE6]/70">
                  Otellerin seçebileceği farklı büyüklükteki müzik gruplarını ekleyin veya düzenleyin.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setEditingGroup({
                    id: '',
                    name: '',
                    formationType: 'Trio (3 Kişi)',
                    instruments: '',
                    idealFor: '',
                    duration: '2 × 45 Dakika',
                    description: '',
                    photoUrl: '/assets/catalog/stage-instruments.jpg',
                    sortOrder: groups.length + 1,
                  })
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Yeni Müzik Grubu Ekle</span>
              </button>
            </div>

            {editingGroup && (
              <form
                onSubmit={handleSaveGroupSubmit}
                className="border border-[#D4AF6A] bg-[#081726] p-6 space-y-4"
              >
                <h3 className="font-display text-lg text-[#D4AF6A]">
                  {editingGroup.id ? 'Grubu Düzenle' : 'Yeni Müzik Grubu Oluştur'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">Grup Adı *</span>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.groupName}
                      value={editingGroup.name}
                      onChange={(e) =>
                        setEditingGroup({ ...editingGroup, name: e.target.value })
                      }
                      placeholder="Örn. Akustik Lounge Duo"
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">Formasyon Türü *</span>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.formationType}
                      value={editingGroup.formationType}
                      onChange={(e) =>
                        setEditingGroup({ ...editingGroup, formationType: e.target.value })
                      }
                      placeholder="Duo / Trio / Quartet / Tam Kadro"
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">Performans Süresi</span>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.duration}
                      value={editingGroup.duration}
                      onChange={(e) =>
                        setEditingGroup({ ...editingGroup, duration: e.target.value })
                      }
                      placeholder="2 × 45 Dakika"
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block space-y-1 sm:col-span-2">
                    <span className="text-xs text-[#F5EFE6]/80">Enstrüman Dizilimi *</span>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.instruments}
                      value={editingGroup.instruments}
                      onChange={(e) =>
                        setEditingGroup({ ...editingGroup, instruments: e.target.value })
                      }
                      placeholder="Piyano · Saksafon · Kontrbas"
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">Sıra No</span>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      value={editingGroup.sortOrder}
                      onChange={(e) =>
                        setEditingGroup({
                          ...editingGroup,
                          sortOrder: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">Uygun Etkinlik Alanları</span>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.idealFor}
                      value={editingGroup.idealFor}
                      onChange={(e) =>
                        setEditingGroup({ ...editingGroup, idealFor: e.target.value })
                      }
                      placeholder="Kokteyl, Otel Lobisi, Gala Yemeği"
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                    />
                  </label>
                  <div className="space-y-1.5">
                    <span className="text-xs text-[#F5EFE6]/80 block">
                      Fotoğraf (Dosyadan Yükle, Google Drive veya URL)
                    </span>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.photoUrl}
                        value={editingGroup.photoUrl}
                        onChange={(e) =>
                          setEditingGroup({ ...editingGroup, photoUrl: e.target.value })
                        }
                        className="flex-1 min-w-0 px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                      />
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#D4AF6A]/55 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingTarget === 'group' ? '...' : 'Dosya'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            void handleFileUpload(file, 'group');
                          }}
                        />
                      </label>
                      {editingGroup.photoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            openCropperWithSource(
                              getDisplayPhotoUrl(editingGroup.photoUrl),
                              'group'
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-2 border border-[#D4AF6A]/55 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer shrink-0"
                        >
                          <Crop className="w-3.5 h-3.5" />
                          <span>Kırp</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs text-[#F5EFE6]/80">Grup Açıklaması *</span>
                  <textarea
                    rows={3}
                    required
                    maxLength={FIELD_LIMITS.groupDescription}
                    value={editingGroup.description}
                    onChange={(e) =>
                      setEditingGroup({ ...editingGroup, description: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                  />
                </label>

                <div className="flex gap-3">
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold cursor-pointer"
                  >
                    Kaydet
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingGroup(null)}
                    className="px-5 py-2.5 border border-[#D4AF6A]/40 text-xs cursor-pointer"
                  >
                    İptal
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {groups.length === 0 ? (
                <div className="md:col-span-2 border border-[#D4AF6A]/35 bg-[#081726] p-6 text-xs text-[#F5EFE6]/70">
                  Henüz müzik grubu eklenmemiş. &ldquo;Yeni Müzik Grubu Ekle&rdquo; butonunu
                  kullanarak yeni grup oluşturabilirsiniz.
                </div>
              ) : (
                groups.map((g) => {
                  const groupMedia = media.filter((m) => m.groupId === g.id);
                  const isManaging = managingMediaGroupId === g.id;
                  return (
                    <div
                      key={g.id}
                      className="border border-[#D4AF6A]/35 bg-[#081726] p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <p className="text-xs text-[#D4AF6A]">
                            #{g.sortOrder} · {g.formationType} · {g.duration}
                          </p>
                          <h3 className="font-display text-lg text-[#F5EFE6]">{g.name}</h3>
                          <p className="text-xs text-[#F5EFE6]/80">{g.instruments}</p>
                          <p className="text-xs text-[#F5EFE6]/65 line-clamp-2">{g.description}</p>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                          {g.photoUrl && (
                            <button
                              type="button"
                              disabled={uploadingTarget === `group-card-${g.id}`}
                              onClick={() =>
                                void openCropperWithSource(getDisplayPhotoUrl(g.photoUrl), 'group', {
                                  directGroup: g,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D4AF6A]/45 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                            >
                              <Crop className="w-3.5 h-3.5" />
                              <span>Fotoğrafı Düzenle</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setEditingGroup(g)}
                            className="px-3 py-1.5 border border-[#D4AF6A]/50 text-xs text-[#D4AF6A] cursor-pointer"
                          >
                            Düzenle
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === g.id}
                            onClick={async () => {
                              try {
                                setDeletingId(g.id);
                                await deleteGroup(g.id);
                                if (editingGroup?.id === g.id) setEditingGroup(null);
                                if (managingMediaGroupId === g.id) setManagingMediaGroupId(null);
                                notifySuccess('Müzik grubu silindi.');
                              } catch (err) {
                                notifyError(err);
                              } finally {
                                setDeletingId(null);
                              }
                            }}
                            aria-label="Grubu Sil"
                            className="p-2 border border-red-500/40 text-red-300 disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="border-t border-[#D4AF6A]/20 pt-3 flex items-center justify-between gap-3">
                        <span className="text-xs text-[#F5EFE6]/75">
                          Etkinlik Video &amp; Fotoğrafları: <strong className="text-[#D4AF6A]">{groupMedia.length}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setManagingMediaGroupId(isManaging ? null : g.id);
                            setEditingGroupMediaId(null);
                            setEditingGroupMediaCreatedAt(undefined);
                            setEditingGroupMediaSortOrder(null);
                            setGroupMediaTitle('');
                            setGroupMediaUrl('');
                            setGroupMediaCoverUrl('');
                            setGroupMediaDesc('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4AF6A]/55 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>
                            {isManaging ? 'Medya Yönetimini Kapat' : 'Video / Fotoğraf Ekle & Yönet'}
                          </span>
                        </button>
                      </div>

                      {isManaging && (
                        <div className="border border-[#D4AF6A]/45 bg-[#06111B] p-4 space-y-4">
                          <form
                            onSubmit={(e) => void handleAddGroupMediaSubmit(e, g)}
                            className="space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-[#D4AF6A]">
                                {editingGroupMediaId
                                  ? `${g.name} — Medya & Google Drive Linkini Düzenle`
                                  : `${g.name} İçin Etkinlik Video / Fotoğrafı Ekle (Drive + Kapak Resmi)`}
                              </p>
                              {editingGroupMediaId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingGroupMediaId(null);
                                    setEditingGroupMediaCreatedAt(undefined);
                                    setEditingGroupMediaSortOrder(null);
                                    setGroupMediaTitle('');
                                    setGroupMediaUrl('');
                                    setGroupMediaCoverUrl('');
                                    setGroupMediaDesc('');
                                  }}
                                  className="px-2.5 py-1 border border-[#D4AF6A]/45 text-[11px] text-[#F5EFE6]/85 hover:border-[#D4AF6A] cursor-pointer"
                                >
                                  Düzenlemeyi İptal Et
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <input
                                type="text"
                                required
                                maxLength={FIELD_LIMITS.mediaTitle}
                                value={groupMediaTitle}
                                onChange={(e) => setGroupMediaTitle(e.target.value)}
                                placeholder="Başlık (Örn. Antalya Gala Canlı)"
                                className="sm:col-span-2 px-3 py-2 bg-[#081726] border border-[#D4AF6A]/35 text-xs"
                              />
                              <select
                                value={groupMediaType}
                                onChange={(e) => setGroupMediaType(e.target.value as MediaType)}
                                className="px-3 py-2 bg-[#081726] border border-[#D4AF6A]/35 text-xs"
                              >
                                <option value="video">Video (Drive Linki)</option>
                                <option value="photo">Fotoğraf (Drive / URL)</option>
                              </select>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <input
                                type="text"
                                required
                                maxLength={FIELD_LIMITS.mediaUrl}
                                value={groupMediaUrl}
                                onChange={(e) => setGroupMediaUrl(e.target.value)}
                                placeholder="Google Drive linki veya sağdan dosya seçip Drive’a yükleyin"
                                className="flex-1 min-w-[200px] px-3 py-2 bg-[#081726] border border-[#D4AF6A]/35 text-xs"
                              />
                              <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] cursor-pointer shrink-0">
                                <HardDrive className="w-3.5 h-3.5" />
                                <span>
                                  {uploadingTarget === `drive-group-${g.id}`
                                    ? 'Drive’a Yükleniyor...'
                                    : 'Video / Fotoğraf Drive’a Yükle'}
                                </span>
                                <input
                                  type="file"
                                  accept="video/*,image/*"
                                  className="sr-only"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (file?.type.startsWith('image/')) {
                                      setGroupMediaType('photo');
                                    } else if (file?.type.startsWith('video/')) {
                                      setGroupMediaType('video');
                                    }
                                    void handleDirectUploadToDrive(
                                      file,
                                      'media',
                                      `drive-group-${g.id}`,
                                      (driveUrl, fileName) => {
                                        setGroupMediaUrl(driveUrl);
                                        if (!groupMediaTitle.trim()) {
                                          setGroupMediaTitle(fileName.replace(/\.[^.]+$/, ''));
                                        }
                                      }
                                    );
                                  }}
                                />
                              </label>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                maxLength={FIELD_LIMITS.coverUrl}
                                value={groupMediaCoverUrl}
                                onChange={(e) => setGroupMediaCoverUrl(e.target.value)}
                                placeholder="Kapak fotoğrafı URL veya sağdan dosyadan seç"
                                className="flex-1 min-w-[180px] px-3 py-2 bg-[#081726] border border-[#D4AF6A]/35 text-xs"
                              />
                              <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#D4AF6A]/60 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer shrink-0">
                                <Upload className="w-3.5 h-3.5" />
                                <span>
                                  {uploadingTarget === 'groupMediaCover'
                                    ? 'Yükleniyor...'
                                    : 'Kapak Resmi Seç'}
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="sr-only"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    void handleFileUpload(file, 'groupMediaCover');
                                  }}
                                />
                              </label>
                            </div>
                            <input
                              type="text"
                              maxLength={FIELD_LIMITS.mediaDescription}
                              value={groupMediaDesc}
                              onChange={(e) => setGroupMediaDesc(e.target.value)}
                              placeholder="Kısa açıklama (isteğe bağlı)"
                              className="w-full px-3 py-2 bg-[#081726] border border-[#D4AF6A]/35 text-xs"
                            />
                            <button
                              type="submit"
                              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold cursor-pointer"
                            >
                              {editingGroupMediaId ? (
                                <Save className="w-3.5 h-3.5" />
                              ) : (
                                <Plus className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {editingGroupMediaId
                                  ? 'Link & Medya Değişikliklerini Kaydet'
                                  : 'Gruba Ekle'}
                              </span>
                            </button>
                          </form>

                          {groupMedia.length > 0 && (
                            <div className="border-t border-[#D4AF6A]/20 pt-3 space-y-2">
                              {groupMedia.map((gm) => {
                                const gmParsed = parseMediaUrl(gm.url);
                                const thumb =
                                  getDisplayPhotoUrl(gm.coverUrl || '') || gmParsed.thumbnailUrl;
                                return (
                                  <div
                                    key={gm.id}
                                    className="flex flex-wrap items-center justify-between gap-2.5 bg-[#081726] border border-[#D4AF6A]/25 p-2 text-xs"
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <div className="w-12 h-9 bg-[#040B12] border border-[#D4AF6A]/35 shrink-0 overflow-hidden flex items-center justify-center">
                                        {thumb ? (
                                          <CoverSlideThumb url={thumb} alt={gm.title} />
                                        ) : (
                                          <Film className="w-4 h-4 text-[#D4AF6A]" />
                                        )}
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-[#F5EFE6] truncate font-medium">
                                          {gm.title}
                                        </p>
                                        <p className="text-[11px] text-[#D4AF6A]/80 truncate">
                                          {gm.mediaType === 'video' ? 'Video' : 'Fotoğraf'} ·{' '}
                                          {gmParsed.sourceType === 'drive' ? 'Drive' : 'Link'}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingGroupMediaId(gm.id);
                                          setEditingGroupMediaCreatedAt(gm.createdAt);
                                          setEditingGroupMediaSortOrder(gm.sortOrder);
                                          setGroupMediaTitle(gm.title);
                                          setGroupMediaType(gm.mediaType);
                                          setGroupMediaUrl(gm.url);
                                          setGroupMediaCoverUrl(gm.coverUrl || '');
                                          setGroupMediaDesc(gm.description || '');
                                        }}
                                        className="inline-flex items-center gap-1 px-2 py-1 border border-[#D4AF6A]/55 text-[10px] text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                                      >
                                        <Pencil className="w-3 h-3" />
                                        <span>Linki Düzenle</span>
                                      </button>
                                      {thumb && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void openCropperWithSource(
                                              thumb,
                                              'groupMediaCover',
                                              { rowMediaItem: gm, rowMediaMode: 'cover' }
                                            )
                                          }
                                          className="inline-flex items-center gap-1 px-2 py-1 border border-[#D4AF6A]/45 text-[10px] text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                                        >
                                          <Crop className="w-3 h-3" />
                                          <span>Kapağı Düzenle</span>
                                        </button>
                                      )}
                                      {gm.mediaType === 'photo' && gm.url && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void openCropperWithSource(
                                              getDisplayPhotoUrl(gm.url),
                                              'groupMediaCover',
                                              { rowMediaItem: gm, rowMediaMode: 'photo' }
                                            )
                                          }
                                          className="inline-flex items-center gap-1 px-2 py-1 border border-[#D4AF6A]/45 text-[10px] text-[#F5EFE6]/85 hover:border-[#D4AF6A] cursor-pointer"
                                        >
                                          <Crop className="w-3 h-3 text-[#D4AF6A]" />
                                          <span>Fotoğrafı Düzenle</span>
                                        </button>
                                      )}
                                      <label className="px-2 py-1 border border-[#D4AF6A]/45 text-[10px] text-[#D4AF6A] cursor-pointer">
                                        <span>
                                          {uploadingTarget === `row-${gm.id}`
                                            ? '...'
                                            : 'Kapak Değiştir'}
                                        </span>
                                        <input
                                          type="file"
                                          accept="image/*"
                                          className="sr-only"
                                          onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            e.target.value = '';
                                            void handleQuickRowCoverUpload(file, gm);
                                          }}
                                        />
                                      </label>
                                      {gmParsed.openUrl && (
                                        <a
                                          href={gmParsed.openUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 px-2 py-1 border border-[#D4AF6A]/40 text-[10px] text-[#F5EFE6]/85 hover:text-[#D4AF6A]"
                                        >
                                          <ExternalLink className="w-3 h-3" />
                                          <span>Aç</span>
                                        </a>
                                      )}
                                      <button
                                        type="button"
                                        disabled={deletingId === gm.id}
                                        onClick={async () => {
                                          try {
                                            setDeletingId(gm.id);
                                            await deleteMediaItem(gm.id);
                                            if (editingGroupMediaId === gm.id) {
                                              setEditingGroupMediaId(null);
                                              setGroupMediaTitle('');
                                              setGroupMediaUrl('');
                                              setGroupMediaCoverUrl('');
                                              setGroupMediaDesc('');
                                            }
                                            notifySuccess('Grup medyası silindi.');
                                          } catch (err) {
                                            notifyError(err);
                                          } finally {
                                            setDeletingId(null);
                                          }
                                        }}
                                        aria-label="Medyayı Sil"
                                        className="p-1.5 border border-red-500/40 text-red-300 disabled:opacity-40 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 5: KADRO */}
        {activeTab === 'musicians' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="font-display text-2xl text-[#D4AF6A]">Orkestra Kadrosu</h2>
              <button
                type="button"
                onClick={() =>
                  setEditingMusician({
                    id: '',
                    name: '',
                    instrument: '',
                    bio: '',
                    photoUrl: '',
                    sortOrder: musicians.length + 1,
                  })
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Sanatçı Ekle</span>
              </button>
            </div>

            {editingMusician && (
              <form
                onSubmit={handleSaveMusicianSubmit}
                className="border border-[#D4AF6A] bg-[#081726] p-6 space-y-4"
              >
                <h3 className="font-display text-lg text-[#D4AF6A]">
                  {editingMusician.id ? 'Sanatçıyı Düzenle' : 'Yeni Sanatçı Ekle'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">Ad Soyad *</span>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.musicianName}
                      value={editingMusician.name}
                      onChange={(e) =>
                        setEditingMusician({ ...editingMusician, name: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">Enstrüman / Görev *</span>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.instrument}
                      value={editingMusician.instrument}
                      onChange={(e) =>
                        setEditingMusician({ ...editingMusician, instrument: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">Sıra No</span>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      value={editingMusician.sortOrder}
                      onChange={(e) =>
                        setEditingMusician({
                          ...editingMusician,
                          sortOrder: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs text-[#F5EFE6]/80 block">
                    Portre Fotoğrafı (Dosyadan Yükle, Kırp/Yakınlaştır, Google Drive veya URL)
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    {editingMusician.photoUrl && (
                      <div className="w-16 h-16 rounded-full border-2 border-[#D4AF6A] overflow-hidden shrink-0 bg-[#06111B]">
                        <img
                          src={getDisplayPhotoUrl(editingMusician.photoUrl)}
                          alt="Sanatçı Portre Önizlemesi"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="flex flex-1 min-w-[220px] gap-2">
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.photoUrl}
                        value={editingMusician.photoUrl}
                        onChange={(e) =>
                          setEditingMusician({ ...editingMusician, photoUrl: e.target.value })
                        }
                        className="flex-1 min-w-0 px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                      />
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#D4AF6A]/55 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingTarget === 'musician' ? '...' : 'Dosyadan Seç'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            void handleFileUpload(file, 'musician');
                          }}
                        />
                      </label>
                      {editingMusician.photoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            openCropperWithSource(
                              getDisplayPhotoUrl(editingMusician.photoUrl),
                              'musician'
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-2 border border-[#D4AF6A]/55 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer shrink-0"
                        >
                          <Crop className="w-3.5 h-3.5" />
                          <span>Kırp</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs text-[#F5EFE6]/80">Kısa Özgeçmiş</span>
                  <textarea
                    rows={3}
                    maxLength={FIELD_LIMITS.musicianBio}
                    value={editingMusician.bio}
                    onChange={(e) =>
                      setEditingMusician({ ...editingMusician, bio: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                  />
                </label>

                <div className="flex gap-3">
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold cursor-pointer"
                  >
                    Kaydet
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingMusician(null)}
                    className="px-5 py-2.5 border border-[#D4AF6A]/40 text-xs cursor-pointer"
                  >
                    İptal
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border border-[#D4AF6A]/25 bg-[#081726]/70 px-4 py-2.5 text-xs text-[#F5EFE6]/75">
              <span>
                Müzisyenlerin portaldaki görünüm sırasını kartları sürükleyip bırakarak veya
                Yukarı/Aşağı ve Sıra seçimiyle anlık değiştirebilirsiniz.
              </span>
              {musicianOrderBusy && (
                <span className="text-[#D4AF6A] font-medium">Sıralama güncelleniyor...</span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {musicians.map((m, idx) => (
                <div
                  key={m.id}
                  draggable={!musicianOrderBusy}
                  onDragStart={() => setDraggingMusicianIndex(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (draggingMusicianIndex !== null && dragOverMusicianIndex !== idx) {
                      setDragOverMusicianIndex(idx);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverMusicianIndex === idx) {
                      setDragOverMusicianIndex(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const fromIdx = draggingMusicianIndex;
                    setDraggingMusicianIndex(null);
                    setDragOverMusicianIndex(null);
                    if (fromIdx !== null && fromIdx !== idx) {
                      void handleReorderMusiciansList(fromIdx, idx);
                    }
                  }}
                  onDragEnd={() => {
                    setDraggingMusicianIndex(null);
                    setDragOverMusicianIndex(null);
                  }}
                  className={`border bg-[#081726] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    dragOverMusicianIndex === idx
                      ? 'border-[#D4AF6A] bg-[#D4AF6A]/10'
                      : 'border-[#D4AF6A]/35'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      title="Sürükleyerek sırasını değiştir"
                      className="text-[#D4AF6A]/60 hover:text-[#D4AF6A] cursor-grab active:cursor-grabbing shrink-0"
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>
                    <div className="w-16 h-16 rounded-full border-2 border-[#D4AF6A] overflow-hidden flex items-center justify-center shrink-0 bg-[#06111B]">
                      {m.photoUrl ? (
                        <img
                          src={getDisplayPhotoUrl(m.photoUrl)}
                          alt={m.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Users className="w-6 h-6 text-[#D4AF6A]/60" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-base text-[#D4AF6A] truncate">{m.name}</p>
                      <p className="text-xs text-[#F5EFE6]/75 truncate">
                        #{idx + 1} · {m.instrument}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                    <div className="flex items-center gap-1 mr-1">
                      <button
                        type="button"
                        disabled={musicianOrderBusy || idx === 0}
                        onClick={() => void handleReorderMusiciansList(idx, idx - 1)}
                        title="Yukarı / Öne Taşı"
                        className="p-1.5 border border-[#D4AF6A]/40 text-[#D4AF6A] hover:bg-[#D4AF6A]/10 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={musicianOrderBusy || idx === musicians.length - 1}
                        onClick={() => void handleReorderMusiciansList(idx, idx + 1)}
                        title="Aşağı / Sona Taşı"
                        className="p-1.5 border border-[#D4AF6A]/40 text-[#D4AF6A] hover:bg-[#D4AF6A]/10 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <select
                        aria-label={`${m.name} sırası`}
                        disabled={musicianOrderBusy}
                        value={idx}
                        onChange={(e) =>
                          void handleReorderMusiciansList(idx, Number(e.target.value))
                        }
                        className="px-2 py-1 bg-[#06111B] border border-[#D4AF6A]/40 text-[11px] text-[#D4AF6A] cursor-pointer"
                      >
                        {musicians.map((_, posIdx) => (
                          <option key={posIdx} value={posIdx}>
                            {posIdx + 1}. Sıra
                          </option>
                        ))}
                      </select>
                    </div>
                    {m.photoUrl && (
                      <button
                        type="button"
                        disabled={uploadingTarget === `musician-card-${m.id}`}
                        onClick={() =>
                          void openCropperWithSource(getDisplayPhotoUrl(m.photoUrl), 'musician', {
                            directMusician: m,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D4AF6A]/45 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                      >
                        <Crop className="w-3.5 h-3.5" />
                        <span>Fotoğraf</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingMusician(m)}
                      className="px-3 py-1.5 border border-[#D4AF6A]/50 text-xs text-[#D4AF6A] cursor-pointer"
                    >
                      Düzenle
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === m.id}
                      onClick={async () => {
                        try {
                          setDeletingId(m.id);
                          await deleteMusician(m.id);
                          notifySuccess('Sanatçı kaldırıldı.');
                        } catch (err) {
                          notifyError(err);
                        } finally {
                          setDeletingId(null);
                        }
                      }}
                      aria-label="Sanatçıyı Sil"
                      className="p-2 border border-red-500/40 text-red-300 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 6: FOTOĞRAF & VİDEO (GOOGLE DRIVE + KAPAK FOTOĞRAFI) */}
        {activeTab === 'media' && (
          <div className="space-y-8">
            <form
              onSubmit={handleAddMediaSubmit}
              className="border border-[#D4AF6A]/50 bg-[#081726] p-6 sm:p-8 space-y-5 max-w-4xl"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <h2 className="font-display text-2xl text-[#D4AF6A]">
                    {editingMediaId
                      ? 'Medya ve Kapak Fotoğrafını Düzenle'
                      : 'Google Drive Video veya Fotoğraf Ekle'}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#F5EFE6]/75">
                    Google Drive paylaşım bağlantınızı yapıştırın ve kartta görünecek özel kapak
                    fotoğrafını dosyadan veya linkten ekleyin.
                  </p>
                </div>
                {editingMediaId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMediaId(null);
                      setEditingMediaCreatedAt(undefined);
                      setEditingMediaSortOrder(null);
                      setNewMediaTitle('');
                      setNewMediaUrl('');
                      setNewMediaCoverUrl('');
                      setNewMediaDesc('');
                    }}
                    className="px-3.5 py-1.5 border border-[#D4AF6A]/45 text-xs text-[#F5EFE6] cursor-pointer"
                  >
                    Düzenlemeyi İptal Et
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="text-xs text-[#F5EFE6]/80">Başlık *</span>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.mediaTitle}
                    value={newMediaTitle}
                    onChange={(e) => setNewMediaTitle(e.target.value)}
                    placeholder="Örn. Belek Gala Sahnesi Canlı Performans"
                    className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs text-[#F5EFE6]/80">Medya Türü *</span>
                  <select
                    value={newMediaType}
                    onChange={(e) => setNewMediaType(e.target.value as MediaType)}
                    className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                  >
                    <option value="video">Video (Google Drive / YouTube)</option>
                    <option value="photo">Fotoğraf (Google Drive / Görsel URL)</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <span className="text-xs text-[#F5EFE6]/80 block">
                    Google Drive veya Medya Bağlantısı *
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.mediaUrl}
                      value={newMediaUrl}
                      onChange={(e) => setNewMediaUrl(e.target.value)}
                      placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                      className="flex-1 min-w-[200px] px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                    />
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] cursor-pointer shrink-0">
                      <HardDrive className="w-4 h-4" />
                      <span>
                        {uploadingTarget === 'drive-media-main'
                          ? 'Drive’a Yükleniyor...'
                          : 'Dosyayı Drive’a Yükle (Video/Fotoğraf)'}
                      </span>
                      <input
                        type="file"
                        accept="video/*,image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file?.type.startsWith('image/')) {
                            setNewMediaType('photo');
                          } else if (file?.type.startsWith('video/')) {
                            setNewMediaType('video');
                          }
                          void handleDirectUploadToDrive(
                            file,
                            'media',
                            'drive-media-main',
                            (driveUrl, fileName) => {
                              setNewMediaUrl(driveUrl);
                              if (!newMediaTitle.trim()) {
                                setNewMediaTitle(fileName.replace(/\.[^.]+$/, ''));
                              }
                            }
                          );
                        }}
                      />
                    </label>
                  </div>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs text-[#F5EFE6]/80">Bağlı Müzik Grubu</span>
                  <select
                    value={newMediaGroupId}
                    onChange={(e) => setNewMediaGroupId(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                  >
                    <option value="">Genel Katalog Arşivi</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs text-[#F5EFE6]/80">Kategori / Sahne Etiketi</span>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.conceptTag}
                  value={newMediaTag}
                  onChange={(e) => setNewMediaTag(e.target.value)}
                  placeholder="Gala Sahnesi"
                  className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                />
              </label>

              {/* Kapak Fotoğrafı Alanı */}
              <div className="border border-[#D4AF6A]/35 bg-[#06111B] p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  <div className="sm:col-span-4 aspect-video border border-[#D4AF6A]/40 bg-[#081726] overflow-hidden flex items-center justify-center">
                    {newMediaCoverUrl ? (
                      <img
                        src={getDisplayPhotoUrl(newMediaCoverUrl)}
                        alt="Kapak Fotoğrafı Önizleme"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[11px] text-[#F5EFE6]/55 px-3 text-center">
                        Kapak fotoğrafı seçilmedi (otomatik önizleme kullanılır)
                      </span>
                    )}
                  </div>
                  <div className="sm:col-span-8 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {uploadingTarget === 'mediaCover'
                            ? 'Yükleniyor...'
                            : 'Dosyadan Kapak Fotoğrafı Seç'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            void handleFileUpload(file, 'mediaCover');
                          }}
                        />
                      </label>
                      {newMediaCoverUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              openCropperWithSource(
                                getDisplayPhotoUrl(newMediaCoverUrl),
                                'mediaCover'
                              )
                            }
                            className="inline-flex items-center gap-1 px-3 py-2 border border-[#D4AF6A]/55 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                          >
                            <Crop className="w-3.5 h-3.5" />
                            <span>Kırp</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setNewMediaCoverUrl('')}
                            className="px-3 py-2 border border-[#D4AF6A]/40 text-xs text-[#F5EFE6]/80 hover:border-[#D4AF6A] cursor-pointer"
                          >
                            Kapağı Kaldır
                          </button>
                        </>
                      )}
                    </div>

                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.coverUrl}
                      value={newMediaCoverUrl}
                      onChange={(e) => setNewMediaCoverUrl(e.target.value)}
                      placeholder="Kapak fotoğrafı için Google Drive linki veya URL (isteğe bağlı)"
                      className="w-full px-3 py-2 bg-[#081726] border border-[#D4AF6A]/35 text-xs"
                    />

                    <div className="flex flex-wrap gap-1.5">
                      {STAGE_IMAGE_PRESETS.slice(0, 4).map((preset) => (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() => setNewMediaCoverUrl(preset.url)}
                          className={`px-2 py-1 text-[10px] border cursor-pointer ${
                            newMediaCoverUrl === preset.url
                              ? 'bg-[#D4AF6A] text-[#06111B] border-[#D4AF6A] font-semibold'
                              : 'border-[#D4AF6A]/30 text-[#F5EFE6]/75 hover:border-[#D4AF6A]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {parsedNewMedia && (
                <div className="border border-[#D4AF6A]/30 bg-[#06111B] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-[#D4AF6A] font-medium">
                    {parsedNewMedia.sourceType === 'drive'
                      ? `Google Drive Bağlantısı Algılandı (ID: ${parsedNewMedia.driveFileId})`
                      : parsedNewMedia.sourceType === 'youtube'
                      ? 'YouTube Videosu Algılandı'
                      : 'Doğrudan Medya URL'}
                  </span>
                  <a
                    href={parsedNewMedia.openUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#D4AF6A] hover:underline"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Bağlantıyı Test Et</span>
                  </a>
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs text-[#F5EFE6]/80">Kısa Açıklama</span>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.mediaDescription}
                  value={newMediaDesc}
                  onChange={(e) => setNewMediaDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#06111B] border border-[#D4AF6A]/35 text-sm"
                />
              </label>

              <button
                type="submit"
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#D4AF6A] text-[#06111B] text-sm font-semibold hover:bg-[#E5C585] cursor-pointer"
              >
                {editingMediaId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                <span>
                  {editingMediaId ? 'Medya & Kapak Güncellemesini Kaydet' : 'Medyayı Kataloğa Ekle'}
                </span>
              </button>
            </form>

            <div className="space-y-3">
              <h3 className="font-display text-xl text-[#D4AF6A]">
                Mevcut Galeri İçerikleri ({media.length})
              </h3>
              {media.map((item) => {
                const parsed = parseMediaUrl(item.url);
                const previewThumb = getDisplayPhotoUrl(item.coverUrl || '') || parsed.thumbnailUrl;
                return (
                  <div
                    key={item.id}
                    className="border border-[#D4AF6A]/35 bg-[#081726] p-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-14 h-10 border border-[#D4AF6A]/45 flex items-center justify-center text-[#D4AF6A] shrink-0 overflow-hidden bg-[#06111B]">
                        {previewThumb ? (
                          <CoverSlideThumb url={previewThumb} alt={item.title} />
                        ) : item.mediaType === 'video' ? (
                          <Film className="w-5 h-5" />
                        ) : (
                          <ImageIcon className="w-5 h-5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="font-display text-base text-[#F5EFE6] truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-[#F5EFE6]/70 truncate">
                          {item.mediaType === 'video' ? 'Video' : 'Fotoğraf'} ·{' '}
                          {parsed.sourceType === 'drive' ? 'Google Drive' : 'Doğrudan Bağlantı'} ·{' '}
                          {item.conceptTag}
                          {item.coverUrl ? ' · Özel Kapaklı' : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {previewThumb && (
                        <button
                          type="button"
                          onClick={() =>
                            void openCropperWithSource(previewThumb, 'mediaCover', {
                              rowMediaItem: item,
                              rowMediaMode: 'cover',
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D4AF6A]/50 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                        >
                          <Crop className="w-3.5 h-3.5" />
                          <span>Kapağı Düzenle</span>
                        </button>
                      )}
                      {item.mediaType === 'photo' && item.url && (
                        <button
                          type="button"
                          onClick={() =>
                            void openCropperWithSource(getDisplayPhotoUrl(item.url), 'mediaCover', {
                              rowMediaItem: item,
                              rowMediaMode: 'photo',
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D4AF6A]/50 text-xs text-[#F5EFE6]/90 hover:border-[#D4AF6A] cursor-pointer"
                        >
                          <Crop className="w-3.5 h-3.5 text-[#D4AF6A]" />
                          <span>Fotoğrafı Düzenle</span>
                        </button>
                      )}
                      <label className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {uploadingTarget === `row-${item.id}` ? 'Yükleniyor...' : 'Kapak Değiştir'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            void handleQuickRowCoverUpload(file, item);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMediaId(item.id);
                          setEditingMediaCreatedAt(item.createdAt);
                          setEditingMediaSortOrder(item.sortOrder);
                          setNewMediaTitle(item.title);
                          setNewMediaType(item.mediaType);
                          setNewMediaUrl(item.url);
                          setNewMediaCoverUrl(item.coverUrl || '');
                          setNewMediaGroupId(item.groupId || '');
                          setNewMediaTag(item.conceptTag);
                          setNewMediaDesc(item.description);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="px-3 py-1.5 border border-[#D4AF6A]/50 text-xs text-[#D4AF6A] cursor-pointer"
                      >
                        Düzenle
                      </button>
                      <a
                        href={parsed.openUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#D4AF6A]/40 text-xs text-[#D4AF6A]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Aç</span>
                      </a>
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={async () => {
                          try {
                            setDeletingId(item.id);
                            await deleteMediaItem(item.id);
                            notifySuccess('Medya öğesi silindi.');
                          } catch (err) {
                            notifyError(err);
                          } finally {
                            setDeletingId(null);
                          }
                        }}
                        aria-label="Medyayı Sil"
                        className="p-2 border border-red-500/40 text-red-300 disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {driveToken && (
              <div className="border border-[#D4AF6A]/35 bg-[#081726] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg text-[#D4AF6A]">
                      Google Drive Uygulama Dosyaları
                    </h3>
                    <p className="text-xs text-[#F5EFE6]/70">
                      Uygulama tarafından Google Drive’a kaydedilen son dosyalar:
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void refreshDriveFilesList()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4AF6A]/45 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Listeyi Yenile</span>
                  </button>
                </div>

                {driveRecentFiles.length === 0 ? (
                  <p className="text-xs text-[#F5EFE6]/60">
                    Henüz Drive dosyası listelenmedi. &ldquo;Listeyi Yenile&rdquo;ye basın veya
                    üstten dosya yükleyin / yedekleyin.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {driveRecentFiles.map((df) => (
                      <div
                        key={df.id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-[#06111B] border border-[#D4AF6A]/25 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="text-[#F5EFE6] font-medium truncate">{df.name}</p>
                          <p className="text-[11px] text-[#F5EFE6]/60 truncate">
                            {df.mimeType}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {df.webViewLink && (
                            <button
                              type="button"
                              onClick={() => {
                                setNewMediaUrl(df.webViewLink || '');
                                if (!newMediaTitle.trim()) {
                                  setNewMediaTitle(df.name.replace(/\.[^.]+$/, ''));
                                }
                                notifySuccess(`"${df.name}" bağlantısı forma aktarıldı.`);
                              }}
                              className="px-2.5 py-1 border border-[#D4AF6A]/45 text-[11px] text-[#D4AF6A] cursor-pointer"
                            >
                              Forma Aktar
                            </button>
                          )}
                          {df.webViewLink && (
                            <a
                              href={df.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 border border-[#D4AF6A]/35 text-[11px] text-[#F5EFE6]/85 hover:text-[#D4AF6A]"
                            >
                              Drive’da Aç
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setDriveConfirmDialog({
                                title: 'Google Drive Dosyası Silinsin mi?',
                                description: `"${df.name}" dosyası Google Drive hesabınızdan kalıcı olarak silinecektir.`,
                                details: [
                                  `Dosya Adı: ${df.name}`,
                                  `Dosya Kimliği: ${df.id}`,
                                ],
                                confirmLabel: 'Evet, Drive’dan Sil',
                                isDestructive: true,
                                onConfirm: async () => {
                                  if (!driveToken) return;
                                  await deleteDriveFileById(driveToken, df.id);
                                  await refreshDriveFilesList(driveToken);
                                  notifySuccess(`"${df.name}" Google Drive’dan silindi.`);
                                },
                              })
                            }
                            aria-label="Drive Dosyasını Sil"
                            className="p-1.5 border border-red-500/40 text-red-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 8: TAKVİM OTOMASYONU */}
        {activeTab === 'calendar' && (() => {
          const effectiveCalGroupName = calGroupName || (groups[0]?.name ?? 'Tam Kadro');
          const duplicateCalEvent = calDate
            ? findDuplicateCalendarEvent(
                calDate,
                effectiveCalGroupName,
                calendarEvents,
                editingCalendarEventId
              )
            : undefined;
          return (
          <div className="space-y-6">
            {/* Mekan Sahiplerine Özel: Sadece Takvim & Teklif Paylaşımı */}
            <div className="border border-[#D4AF6A]/55 bg-[#081726] p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 min-w-0 max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF6A]">
                  Mekan Sahiplerine Özel: Sadece Takvim &amp; Teklif Bağlantısı
                </p>
                <p className="text-xs text-[#F5EFE6]/75 leading-relaxed">
                  Bu linki mekan sahiplerine gönderdiğinizde diğer sayfalar açılmadan doğrudan
                  müsaitlik takvimi, grup önerileri ve teklif formu açılır.
                </p>
                <p className="font-mono text-[11px] text-[#D4AF6A] truncate">
                  {standaloneCalendarUrl}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(standaloneCalendarUrl);
                    setCopiedStandaloneCalendarLink(true);
                    setTimeout(() => setCopiedStandaloneCalendarLink(false), 2200);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] cursor-pointer"
                >
                  {copiedStandaloneCalendarLink ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedStandaloneCalendarLink ? 'Takvim Linki Kopyalandı' : 'Takvim Linkini Kopyala'}
                  </span>
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `${draftProfile.title} Müsaitlik Takvimi ve Teklif Portalı: ${standaloneCalendarUrl}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-emerald-400/50 text-xs text-emerald-300 hover:bg-emerald-950/35"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>WhatsApp&apos;tan Gönder</span>
                </a>
                <a
                  href={`mailto:?subject=${encodeURIComponent(
                    `${draftProfile.title} — Canlı Müsaitlik Takvimi & Teklif`
                  )}&body=${encodeURIComponent(
                    `Sayın Mekan Yetkilisi,\n\nMüsait tarihlerimizi ve uygun müzik gruplarımızı doğrudan kontrol edip teklif talep edebileceğiniz takvim bağlantımız:\n${standaloneCalendarUrl}\n\nSaygılarımızla,\n${draftProfile.title}`
                  )}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#D4AF6A]/50 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Mail Gönder</span>
                </a>
                <a
                  href={standaloneCalendarUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#D4AF6A]/45 text-xs text-[#F5EFE6]/85 hover:border-[#D4AF6A]"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#D4AF6A]" />
                  <span>Önizle</span>
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-6">
                <AvailabilityCalendar
                  events={calendarEvents}
                  groups={groups}
                  selectedDate={calDate}
                  onSelectDate={(iso) => setCalDate(iso)}
                />
                <QrCodeStudio
                  orchestraTitle={draftProfile.title}
                  standaloneCalendarUrl={standaloneCalendarUrl}
                  portalUrl={portalShareUrl}
                  contactPhone={draftProfile.contactPhone}
                />
              </div>

              <div className="lg:col-span-7 space-y-6">
              {/* Takvim & Teklif İletişim Yetkilisi (İsim Soyisim & Telefon) */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingCalendarContact(true);
                  try {
                    await persistProfileNow(
                      draftProfile,
                      'Takvim & Teklif bölümündeki isim soyisim ve telefon numarası anlık yayınlandı.'
                    );
                  } finally {
                    setSavingCalendarContact(false);
                  }
                }}
                className="border border-[#D4AF6A]/45 bg-[#081726] p-6 space-y-4"
              >
                <div>
                  <h2 className="font-display text-xl text-[#D4AF6A]">
                    Takvim &amp; Teklif İletişim Bilgileri (İsim Soyisim &amp; Numara)
                  </h2>
                  <p className="text-xs text-[#F5EFE6]/70 mt-0.5">
                    Bu bilgiler yazılır yazılmaz otomatik güncellenir ve portalda Takvim &amp; Teklif bölümünde telefon numarasının üstünde görünür.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">1. Yetkili İsim Soyisim *</span>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.contactName}
                      value={draftProfile.contactPersonName}
                      onChange={(e) =>
                        updateDraftProfile((prev) => ({
                          ...prev,
                          contactPersonName: e.target.value,
                        }))
                      }
                      placeholder="Örn. Kıvanç Büyümez"
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">1. İletişim Numarası *</span>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.phone}
                      value={draftProfile.contactPhone}
                      onChange={(e) =>
                        updateDraftProfile((prev) => ({
                          ...prev,
                          contactPhone: e.target.value,
                        }))
                      }
                      placeholder="+90 5XX XXX XX XX"
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">2. Yetkili İsim Soyisim</span>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.contactName}
                      value={draftProfile.contactPersonName2}
                      onChange={(e) =>
                        updateDraftProfile((prev) => ({
                          ...prev,
                          contactPersonName2: e.target.value,
                        }))
                      }
                      placeholder="İsteğe bağlı 2. isim soyisim"
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">2. İletişim Numarası</span>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.phone}
                      value={draftProfile.contactPhone2}
                      onChange={(e) =>
                        updateDraftProfile((prev) => ({
                          ...prev,
                          contactPhone2: e.target.value,
                        }))
                      }
                      placeholder="İsteğe bağlı 2. numara"
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                    />
                  </label>
                  <label className="block space-y-1 sm:col-span-2">
                    <span className="text-xs text-[#F5EFE6]/80">Kurumsal E-Posta *</span>
                    <input
                      type="email"
                      required
                      maxLength={FIELD_LIMITS.email}
                      value={draftProfile.contactEmail}
                      onChange={(e) =>
                        updateDraftProfile((prev) => ({
                          ...prev,
                          contactEmail: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={savingCalendarContact}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {savingCalendarContact ? 'Kaydediliyor...' : 'İsim ve Numarayı Yayınla'}
                  </span>
                </button>
              </form>

              <form
                onSubmit={handleAddCalendarEvent}
                className="border border-[#D4AF6A]/45 bg-[#081726] p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-xl text-[#D4AF6A]">
                    {editingCalendarEventId
                      ? 'Planlanan Etkinliği Düzenle'
                      : 'Etkinlik Takvimine Tarih İşle'}
                  </h2>
                  {editingCalendarEventId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCalendarEventId(null);
                        setEditingCalendarCreatedAt(undefined);
                        setCalTitle('');
                        setCalNotes('');
                      }}
                      className="px-3 py-1 border border-[#D4AF6A]/45 text-xs text-[#F5EFE6]/85 hover:border-[#D4AF6A] cursor-pointer"
                    >
                      Düzenlemeyi İptal Et
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">Etkinlik Tarihi *</span>
                    <input
                      type="date"
                      required
                      value={calDate}
                      onChange={(e) => setCalDate(e.target.value)}
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">Durum *</span>
                    <select
                      value={calStatus}
                      onChange={(e) => setCalStatus(e.target.value as CalendarStatus)}
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                    >
                      <option value="booked">Rezerve (Dolu)</option>
                      <option value="option">Opsiyonlu</option>
                      <option value="available">Müsait (Özel Notlu)</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">Etkinlik Başlığı *</span>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.calendarTitle}
                      value={calTitle}
                      onChange={(e) => setCalTitle(e.target.value)}
                      placeholder="Örn. Antalya Gala Rezervasyonu"
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">Müzik Grubu</span>
                    <select
                      value={effectiveCalGroupName}
                      onChange={(e) => setCalGroupName(e.target.value)}
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                    >
                      {groups.length === 0 ? (
                        <option value="Tam Kadro">Tam Kadro</option>
                      ) : (
                        groups.map((g) => {
                          const plannedMatch = calDate
                            ? findDuplicateCalendarEvent(
                                calDate,
                                g.name,
                                calendarEvents,
                                editingCalendarEventId
                              )
                            : undefined;
                          return (
                            <option
                              key={g.id}
                              value={g.name}
                              disabled={Boolean(plannedMatch)}
                            >
                              {g.name}
                              {plannedMatch ? ' (Bu Tarihte Planlı — Seçilemez)' : ''}
                            </option>
                          );
                        })
                      )}
                    </select>
                  </label>
                </div>

                {duplicateCalEvent && (
                  <div
                    role="alert"
                    className="border border-red-500/45 bg-red-950/45 px-3 py-2 text-xs text-red-200 flex items-center gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 text-red-300 shrink-0" />
                    <span>
                      &ldquo;{effectiveCalGroupName}&rdquo; grubu {formatTurkishDate(calDate)}{' '}
                      tarihinde zaten planlanmış ({duplicateCalEvent.title}). Aynı gruba iki
                      planlama yapılamaz.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">Saat Aralığı</span>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.timeSlot}
                      value={calTimeSlot}
                      onChange={(e) => setCalTimeSlot(e.target.value)}
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-[#F5EFE6]/80">Not</span>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.calendarNotes}
                      value={calNotes}
                      onChange={(e) => setCalNotes(e.target.value)}
                      placeholder="Sahne kurulum detayı..."
                      className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={Boolean(duplicateCalEvent)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {editingCalendarEventId ? (
                    <Save className="w-4 h-4" />
                  ) : (
                    <CalendarPlus className="w-4 h-4" />
                  )}
                  <span>
                    {duplicateCalEvent
                      ? 'Bu Grup İçin Aynı Tarihte Plan Mevcut'
                      : editingCalendarEventId
                      ? 'Plan Değişikliğini Kaydet'
                      : 'Takvime Kaydet'}
                  </span>
                </button>
              </form>

              <div className="border border-[#D4AF6A]/35 bg-[#081726] p-5 space-y-3">
                <h3 className="font-display text-lg text-[#D4AF6A]">
                  Planlanan Etkinlikler ({calendarEvents.length})
                </h3>
                <div className="divide-y divide-[#D4AF6A]/15 text-xs">
                  {calendarEvents.length === 0 ? (
                    <p className="py-4 text-[#F5EFE6]/65">
                      Planlanan etkinlik bulunmuyor. Soldaki formdan yeni tarih ekleyebilirsiniz.
                    </p>
                  ) : (
                    calendarEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5">
                          <p className="font-mono text-[#D4AF6A] tabular-nums">
                            {formatTurkishDate(ev.eventDate)} · {ev.timeSlot} ·{' '}
                            {ev.status === 'booked'
                              ? 'Rezerve'
                              : ev.status === 'option'
                              ? 'Opsiyonlu'
                              : 'Müsait'}
                          </p>
                          <p className="text-sm text-[#F5EFE6] font-medium">
                            {ev.title} ({ev.groupName})
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCalendarEventId(ev.id);
                              setEditingCalendarCreatedAt(ev.createdAt);
                              setCalDate(ev.eventDate);
                              setCalTitle(ev.title);
                              setCalGroupName(ev.groupName);
                              setCalTimeSlot(ev.timeSlot);
                              setCalStatus(ev.status);
                              setCalNotes(ev.notes);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D4AF6A]/50 text-[11px] text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Düzenle</span>
                          </button>
                          <a
                            href={buildGoogleCalendarUrl({
                              title: `${ev.title} (${ev.groupName})`,
                              eventDate: ev.eventDate,
                              details: ev.notes || ev.timeSlot,
                            })}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 border border-[#D4AF6A]/45 text-[11px] text-[#D4AF6A]"
                          >
                            Google Takvim
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              downloadIcsEvent({
                                title: `${ev.title} (${ev.groupName})`,
                                eventDate: ev.eventDate,
                                details: ev.notes || ev.timeSlot,
                                organizerEmail: profile.contactEmail,
                              })
                            }
                            className="px-2.5 py-1.5 border border-[#D4AF6A]/35 text-[11px] cursor-pointer"
                          >
                            .ICS
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === ev.id}
                            onClick={async () => {
                              try {
                                setDeletingId(ev.id);
                                await deleteCalendarEvent(ev.id);
                                if (editingCalendarEventId === ev.id) {
                                  setEditingCalendarEventId(null);
                                  setEditingCalendarCreatedAt(undefined);
                                  setCalTitle('');
                                  setCalNotes('');
                                }
                                notifySuccess('Planlanan etkinlik takvimden silindi.');
                              } catch (err) {
                                notifyError(err);
                              } finally {
                                setDeletingId(null);
                              }
                            }}
                            aria-label="Etkinliği Sil"
                            className="p-1.5 border border-red-500/40 text-red-300 disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
            </div>
          </div>
          );
        })()}

        {/* TAB 8: GELEN OTEL TALEPLERİ & GÖRÜŞME İSTEKLERİ */}
        {activeTab === 'inquiries' && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl text-[#D4AF6A]">
              Portal Üzerinden Gelen Otel Talepleri ve Görüşme İstekleri
            </h2>

            <div className="border border-[#D4AF6A]/45 bg-[#081726] p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="font-display text-lg text-[#D4AF6A] flex items-center gap-2">
                    <Mail className="w-4 h-4 shrink-0" />
                    <span>
                      Aranma Taleplerinde Otomatik Mail Bildirimi ({ADMIN_EMAIL})
                    </span>
                  </h3>
                  <p className="text-xs text-[#F5EFE6]/80">
                    Müşteriler &ldquo;Biz Sizi Arayalım&rdquo; talebi gönderdiğinde{' '}
                    <span className="text-[#D4AF6A] font-medium">{ADMIN_EMAIL}</span> adresine
                    otomatik bildirim maili gelmesi için aşağıdaki 4 adımı bir kez uygulayın:
                  </p>
                </div>

                <button
                  type="button"
                  disabled={testingMailNotify}
                  onClick={async () => {
                    setTestingMailNotify(true);
                    try {
                      const res = await fetch('/api/callback-notify', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          kind: 'callback',
                          fullName: 'Deneme Bildirimi (Yönetici Testi)',
                          phone: draftProfile.contactPhone || '+90 500 000 00 00',
                          eventDate: new Date().toISOString().slice(0, 10),
                        }),
                      });
                      const data = (await res.json()) as {
                        ok?: boolean;
                        emailed?: boolean;
                        reason?: string;
                        error?: string;
                      };
                      if (!res.ok || !data.ok) {
                        notifyError(data.error || 'Test maili gönderilemedi.');
                        return;
                      }
                      if (data.emailed) {
                        notifySuccess(
                          `Örnek aranma bildirimi ${ADMIN_EMAIL} hesabına gönderildi! Gelen kutunuzu kontrol edin.`
                        );
                      } else {
                        notifyError(
                          'Henüz GMAIL_APP_PASSWORD eklenmemiş. Aşağıdaki 1–3. adımları uygulayıp AI Studio Settings → Secrets bölümüne ekledikten sonra tekrar test edin.'
                        );
                      }
                    } catch (err) {
                      notifyError(err);
                    } finally {
                      setTestingMailNotify(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] disabled:opacity-60 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {testingMailNotify ? 'Gönderiliyor...' : 'Test Bildirim Maili Gönder'}
                  </span>
                </button>
              </div>

              <ol className="space-y-2 text-xs text-[#F5EFE6]/85 border-t border-[#D4AF6A]/20 pt-3">
                <li className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[#D4AF6A] font-semibold">1.</span>
                  <span>
                    <strong className="text-[#F5EFE6]">{ADMIN_EMAIL}</strong> Google hesabında{' '}
                    <strong>2 Adımlı Doğrulama</strong> açıkken Uygulama Şifreleri sayfasını açın:
                  </span>
                  <a
                    href="https://myaccount.google.com/apppasswords"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#D4AF6A]/60 text-[#D4AF6A] hover:bg-[#D4AF6A]/10"
                  >
                    <span>Google Uygulama Şifrelerini Aç</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </li>
                <li>
                  <span className="font-mono text-[#D4AF6A] font-semibold mr-2">2.</span>
                  Uygulama adına <strong className="text-[#F5EFE6]">Modern Kent Portal</strong>{' '}
                  yazıp <strong>Oluştur</strong> butonuna tıklayın ve ekranda verilen{' '}
                  <strong className="text-[#F5EFE6]">16 haneli şifreyi</strong> kopyalayın.
                </li>
                <li className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[#D4AF6A] font-semibold">3.</span>
                  <span>
                    AI Studio ekranında <strong>Settings → Secrets</strong> menüsünü açın, anahtar
                    adına
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText('GMAIL_APP_PASSWORD');
                        setCopiedSecretKeyName(true);
                        setTimeout(() => setCopiedSecretKeyName(false), 2000);
                      } catch {
                        setCopiedSecretKeyName(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#06111B] border border-[#D4AF6A]/55 font-mono text-[11px] text-[#D4AF6A] cursor-pointer hover:border-[#D4AF6A]"
                    title="Gizli anahtar adını kopyala"
                  >
                    <span>GMAIL_APP_PASSWORD</span>
                    {copiedSecretKeyName ? (
                      <Check className="w-3 h-3 text-emerald-300" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                  <span>yazıp 16 haneli şifreyi değer olarak kaydedin.</span>
                </li>
                <li>
                  <span className="font-mono text-[#D4AF6A] font-semibold mr-2">4.</span>
                  Kaydettikten sonra yukarıdaki{' '}
                  <strong className="text-[#D4AF6A]">Test Bildirim Maili Gönder</strong> butonuna
                  basın; bundan sonra her müşteri aranma talebi otomatik olarak{' '}
                  <strong className="text-[#F5EFE6]">{ADMIN_EMAIL}</strong> kutunuza düşecektir.
                </li>
              </ol>
            </div>

            {inquiries.length === 0 ? (
              <div className="border border-[#D4AF6A]/35 bg-[#081726] p-8 text-sm text-[#F5EFE6]/70">
                Henüz portal iletişim formundan gönderilmiş bir otel talebi bulunmuyor.
              </div>
            ) : (
              inquiries.map((inq) => {
                const isCallback =
                  inq.conceptTitle?.startsWith('Görüşme Talebi') ||
                  inq.conceptTitle?.startsWith('Biz Sizi Arayalım');
                const dialHref = inq.contactPhone
                  ? `tel:${inq.contactPhone.replace(/[^\d+]/g, '')}`
                  : '';
                return (
                  <div
                    key={inq.id}
                    className="border border-[#D4AF6A]/40 bg-[#081726] p-6 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs text-[#D4AF6A] flex flex-wrap items-center gap-2">
                          {isCallback && (
                            <span className="px-2 py-0.5 bg-[#D4AF6A] text-[#06111B] font-semibold text-[10px] uppercase tracking-wider">
                              Biz Sizi Arayalım Talebi
                            </span>
                          )}
                          <span>
                            {inq.status === 'new'
                              ? 'Yeni Talep'
                              : inq.status === 'reviewed'
                              ? 'İncelendi'
                              : 'Arşivlendi'}
                          </span>
                          <span className="text-[#D4AF6A]/45" aria-hidden="true">·</span>
                          <span>{formatTimestamp(inq.createdAt)}</span>
                        </p>
                        <h3 className="font-display text-xl text-[#F5EFE6] mt-1">
                          {inq.hotelName}
                        </h3>
                        <p className="text-xs text-[#F5EFE6]/80 mt-0.5">
                          {inq.contactName}
                          {inq.contactEmail && inq.contactEmail !== 'gorusme@telefon.talebi'
                            ? ` · ${inq.contactEmail}`
                            : ''}
                          {inq.contactPhone ? ` · Tel: ${inq.contactPhone}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {dialHref && (
                          <a
                            href={dialHref}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585]"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Numarayı Ara ({inq.contactPhone})</span>
                          </a>
                        )}

                        {inq.eventDate && (
                          <button
                            type="button"
                            onClick={() => handleApproveInquiryToCalendar(inq)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4AF6A]/60 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                          >
                            <CalendarPlus className="w-3.5 h-3.5" />
                            <span>Takvime İşle</span>
                          </button>
                        )}

                        <select
                          value={inq.status}
                          onChange={async (e) => {
                            try {
                              await updateInquiryStatus(inq.id, e.target.value as InquiryStatus);
                              notifySuccess('Talep durumu güncellendi.');
                            } catch (err) {
                              notifyError(err);
                            }
                          }}
                          className="px-3 py-1.5 bg-[#06111B] border border-[#D4AF6A]/40 text-xs"
                        >
                          <option value="new">Yeni</option>
                          <option value="reviewed">İncelendi</option>
                          <option value="archived">Arşivlendi</option>
                        </select>

                        {inq.contactEmail && inq.contactEmail !== 'gorusme@telefon.talebi' && (
                          <a
                            href={`mailto:${inq.contactEmail}?subject=${encodeURIComponent(
                              `Ynt: ${profile.title} — ${inq.hotelName} Etkinlik Teklifi`
                            )}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4AF6A]/55 text-[#D4AF6A] text-xs font-semibold hover:bg-[#D4AF6A]/10"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>Yanıtla</span>
                          </a>
                        )}

                        <button
                          type="button"
                          disabled={deletingId === inq.id}
                          onClick={async () => {
                            try {
                              setDeletingId(inq.id);
                              await deleteInquiry(inq.id);
                              notifySuccess('Talep silindi.');
                            } catch (err) {
                              notifyError(err);
                            } finally {
                              setDeletingId(null);
                            }
                          }}
                          aria-label="Talebi Sil"
                          className="p-1.5 border border-red-500/40 text-red-300 disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-[#D4AF6A]/90">
                      Grup / Talep Türü: {inq.conceptTitle || 'Belirtilmedi'} · Tarih:{' '}
                      {inq.eventDate ? formatTurkishDate(inq.eventDate) : 'Belirtilmedi'}
                    </p>
                    <p className="text-sm text-[#F5EFE6]/85 leading-relaxed border-t border-[#D4AF6A]/15 pt-3">
                      {inq.message}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Etkileşimli Fotoğraf Kırpma, Yakınlaştırma ve Canlı Ön İzleme Modalı */}
      <ImageCropperModal request={cropRequest} onClose={() => setCropRequest(null)} />

      {/* Google Drive Değişiklik / Silme Onay Modalı */}
      {driveConfirmDialog && (
        <div
          className="fixed inset-0 z-50 bg-[#040B12]/90 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={driveConfirmDialog.title}
          onClick={() => !driveSyncing && setDriveConfirmDialog(null)}
        >
          <div
            className="max-w-lg w-full border border-[#D4AF6A]/70 bg-[#081726] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-xl text-[#D4AF6A]">{driveConfirmDialog.title}</h3>
            <p className="text-xs sm:text-sm text-[#F5EFE6]/85 leading-relaxed">
              {driveConfirmDialog.description}
            </p>
            <ul className="border border-[#D4AF6A]/30 bg-[#06111B] p-3.5 space-y-1.5 text-xs text-[#F5EFE6]/80 list-disc pl-6">
              {driveConfirmDialog.details.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={driveSyncing}
                onClick={() => setDriveConfirmDialog(null)}
                className="px-4 py-2.5 border border-[#D4AF6A]/45 text-xs text-[#F5EFE6]/85 hover:border-[#D4AF6A] cursor-pointer"
              >
                İptal
              </button>
              <button
                type="button"
                disabled={driveSyncing}
                onClick={() => {
                  const action = driveConfirmDialog.onConfirm;
                  setDriveConfirmDialog(null);
                  void action().catch(notifyError);
                }}
                className={`px-5 py-2.5 text-xs font-semibold cursor-pointer ${
                  driveConfirmDialog.isDestructive
                    ? 'bg-red-500 text-white hover:bg-red-600'
                    : 'bg-[#D4AF6A] text-[#06111B] hover:bg-[#E5C585]'
                }`}
              >
                {driveConfirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
