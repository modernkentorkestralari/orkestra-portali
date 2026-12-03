import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Film,
  ImageIcon,
  Lock,
  Mail,
  Menu,
  Phone,
  Play,
  Send,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { submitHotelInquiry } from '../services/catalogService';
import {
  CalendarEvent,
  CatalogProfile,
  CoverSlide,
  EMAIL_REGEX,
  FIELD_LIMITS,
  MediaItem,
  MusicGroup,
  Musician,
} from '../types/catalog';
import {
  buildGoogleCalendarUrl,
  downloadIcsEvent,
  formatTurkishDate,
  getDateGroupAvailability,
  normalizeGroupKey,
  suggestNearbyAvailableDates,
} from '../utils/calendarUtils';
import { getPhotoCandidateUrls, parseMediaUrl } from '../utils/mediaUtils';
import { ArtDecoBox, ArtDecoDivider } from './ArtDecoFrame';
import { AvailabilityCalendar } from './AvailabilityCalendar';
import { MediaModal } from './MediaModal';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';

interface PortalViewProps {
  profile: CatalogProfile;
  coverSlides: CoverSlide[];
  groups: MusicGroup[];
  musicians: Musician[];
  media: MediaItem[];
  calendarEvents: CalendarEvent[];
  calendarOnly?: boolean;
  onExitCalendarOnly?: () => void;
  onBackToPoster: () => void;
  onOpenAdmin: () => void;
  onMediaPlay: () => void;
}

const PAGES = [
  { id: 'kapak', label: 'Kapak' },
  { id: 'vizyon', label: 'Vizyon' },
  { id: 'gruplar', label: 'Gruplar' },
  { id: 'kadro', label: 'Kadro' },
  { id: 'medya', label: 'Medya' },
  { id: 'iletisim', label: 'Takvim & İletişim' },
] as const;

function MusicianAvatar({ musician }: { musician: Musician }) {
  const [attempt, setAttempt] = useState(0);
  const candidates = getPhotoCandidateUrls(musician.photoUrl);
  const resolvedUrl = candidates[attempt] || '';

  useEffect(() => {
    setAttempt(0);
  }, [musician.photoUrl]);

  if (resolvedUrl) {
    return (
      <img
        src={resolvedUrl}
        alt={`${musician.name} — ${musician.instrument}`}
        referrerPolicy="no-referrer"
        onError={() => setAttempt((prev) => prev + 1)}
        className="w-full h-full object-cover rounded-full"
      />
    );
  }

  return (
    <div className="w-full h-full rounded-full bg-gradient-to-b from-[#172838] to-[#050C14] flex items-end justify-center overflow-hidden">
      <User className="w-16 h-16 text-[#D4AF6A]/45 translate-y-2" strokeWidth={1.25} />
    </div>
  );
}

function GroupPhoto({ group }: { group: MusicGroup }) {
  const [attempt, setAttempt] = useState(0);
  const candidates = getPhotoCandidateUrls(group.photoUrl || '/assets/catalog/stage-instruments.jpg');
  const resolved = candidates[attempt] || '';

  useEffect(() => {
    setAttempt(0);
  }, [group.photoUrl]);

  if (resolved) {
    return (
      <img
        src={resolved}
        alt={group.name}
        referrerPolicy="no-referrer"
        onError={() => setAttempt((prev) => prev + 1)}
        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
      />
    );
  }

  return (
    <div className="w-full h-full bg-gradient-to-b from-[#13293F] to-[#06111B] flex items-center justify-center p-4 text-center">
      <span className="font-display text-sm text-[#D4AF6A]">{group.formationType}</span>
    </div>
  );
}

function MediaCardThumbnail({ item }: { item: MediaItem }) {
  const [attempt, setAttempt] = useState(0);
  const parsed = parseMediaUrl(item.url);
  const candidates = useMemo(() => {
    const coverList = item.coverUrl ? getPhotoCandidateUrls(item.coverUrl) : [];
    const fallbackThumb = parsed.thumbnailUrl ? [parsed.thumbnailUrl] : [];
    return Array.from(new Set([...coverList, ...fallbackThumb]));
  }, [item.coverUrl, parsed.thumbnailUrl]);
  const displaySrc = candidates[attempt] || '';

  useEffect(() => {
    setAttempt(0);
  }, [item.coverUrl, item.url]);

  if (displaySrc) {
    return (
      <img
        src={displaySrc}
        alt={item.title}
        referrerPolicy="no-referrer"
        onError={() => setAttempt((prev) => prev + 1)}
        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
      />
    );
  }

  return (
    <div className="w-full h-full relative flex flex-col items-center justify-center bg-[#091A2B]">
      <img
        src="/assets/catalog/stage-mic.jpg"
        alt={item.title}
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-45"
      />
      <div className="relative z-10 flex flex-col items-center gap-1.5 text-[#D4AF6A]">
        {item.mediaType === 'video' ? (
          <Film className="w-7 h-7" />
        ) : (
          <ImageIcon className="w-7 h-7" />
        )}
        <span className="text-[11px] tracking-wider uppercase text-[#F5EFE6]/80">
          {parsed.sourceType === 'drive' ? 'Google Drive Medyası' : 'Medya Önizleme'}
        </span>
      </div>
    </div>
  );
}

const magazinePageVariants = {
  enter: (direction: 1 | -1) => ({
    rotateY: direction > 0 ? 32 : -32,
    x: direction > 0 ? 64 : -64,
    scale: 0.975,
    opacity: 0,
    transformOrigin: direction > 0 ? '0% 50%' : '100% 50%',
  }),
  center: {
    rotateY: 0,
    x: 0,
    scale: 1,
    opacity: 1,
    transformOrigin: '50% 50%',
  },
  exit: (direction: 1 | -1) => ({
    rotateY: direction > 0 ? -38 : 38,
    x: direction > 0 ? -64 : 64,
    scale: 0.965,
    opacity: 0,
    transformOrigin: direction > 0 ? '0% 50%' : '100% 50%',
  }),
};

export function PortalView({
  profile,
  coverSlides: coverSlidesProp,
  groups,
  musicians,
  media,
  calendarEvents,
  calendarOnly = false,
  onExitCalendarOnly,
  onBackToPoster,
  onOpenAdmin,
  onMediaPlay,
}: PortalViewProps) {
  const [pageState, setPageState] = useState<{ index: number; direction: 1 | -1 }>({
    index: calendarOnly ? 5 : 0,
    direction: 1,
  });
  const pageIndex = calendarOnly ? 5 : pageState.index;
  const pageDirection = pageState.direction;
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (calendarOnly) {
      setPageState({ index: 5, direction: 1 });
    }
  }, [calendarOnly]);

  // Alt sayfa filtre durumları
  const [mediaFilter, setMediaFilter] = useState<'all' | 'video' | 'photo'>('all');

  const [selectedMedia, setSelectedMedia] = useState<MediaItem | null>(null);
  const [selectedMusician, setSelectedMusician] = useState<Musician | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<MusicGroup | null>(null);
  const activeSelectedMedia = useMemo(
    () => (selectedMedia ? media.find((m) => m.id === selectedMedia.id) ?? selectedMedia : null),
    [selectedMedia, media]
  );
  const activeSelectedMusician = useMemo(
    () =>
      selectedMusician
        ? musicians.find((m) => m.id === selectedMusician.id) ?? selectedMusician
        : null,
    [selectedMusician, musicians]
  );
  const activeSelectedGroup = useMemo(
    () => (selectedGroup ? groups.find((g) => g.id === selectedGroup.id) ?? selectedGroup : null),
    [selectedGroup, groups]
  );
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Takvim, Görüşme Talebi & Teklif Formu
  const [hotelName, setHotelName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [selectedGroupName, setSelectedGroupName] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [callbackOfferAccepted, setCallbackOfferAccepted] = useState(false);
  const [callbackFullName, setCallbackFullName] = useState('');
  const [callbackPhoneInput, setCallbackPhoneInput] = useState('');
  const [callbackError, setCallbackError] = useState('');
  const [callbackLoading, setCallbackLoading] = useState(false);
  const [callbackSuccessInfo, setCallbackSuccessInfo] = useState<{
    name: string;
    phone: string;
  } | null>(null);
  const [coverAttemptMap, setCoverAttemptMap] = useState<Record<string, number>>({});
  const [coverSlideIndex, setCoverSlideIndex] = useState(0);
  const [isCoverHovered, setIsCoverHovered] = useState(false);
  const [logoAttempt, setLogoAttempt] = useState(0);
  const [lastSubmission, setLastSubmission] = useState<{
    mailtoHref: string;
    mailBody: string;
    eventDate: string;
    calendarTitle: string;
    calendarDetails: string;
    location: string;
  } | null>(null);
  const [copiedMailBody, setCopiedMailBody] = useState(false);

  // Klavye sol/sağ ok tuşları ile dergi sayfa çevirme
  useEffect(() => {
    if (calendarOnly) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (selectedMedia || selectedMusician || selectedGroup) return;

      if (e.key === 'ArrowRight') {
        setPageState((prev) =>
          prev.index < PAGES.length - 1
            ? { index: prev.index + 1, direction: 1 }
            : prev
        );
      } else if (e.key === 'ArrowLeft') {
        setPageState((prev) =>
          prev.index > 0
            ? { index: prev.index - 1, direction: -1 }
            : prev
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [calendarOnly, selectedMedia, selectedMusician, selectedGroup]);

  const filteredMedia = useMemo(() => {
    if (mediaFilter === 'all') return media;
    return media.filter((m) => m.mediaType === mediaFilter);
  }, [media, mediaFilter]);

  const selectedGroupMedia = useMemo(() => {
    if (!activeSelectedGroup) return [];
    return media.filter((m) => m.groupId === activeSelectedGroup.id);
  }, [media, activeSelectedGroup]);

  const goToPage = (index: number) => {
    if (calendarOnly) return;
    const clamped = Math.max(0, Math.min(PAGES.length - 1, index));
    setPageState((prev) => {
      if (clamped === prev.index) return prev;
      return {
        index: clamped,
        direction: clamped > prev.index ? 1 : -1,
      };
    });
    setMobileNavOpen(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (calendarOnly) return;
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (calendarOnly || !touchStartRef.current) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(dy) * 1.45) {
      if (dx < 0 && pageIndex < PAGES.length - 1) {
        goToPage(pageIndex + 1);
      } else if (dx > 0 && pageIndex > 0) {
        goToPage(pageIndex - 1);
      }
    }
  };

  const handleBookWithGroup = (groupName: string) => {
    setSelectedGroupName(groupName);
    setSelectedGroup(null);
    goToPage(5);
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(profile.contactEmail);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2500);
    } catch {
      setCopiedEmail(false);
    }
  };

  const handleOpenMedia = (item: MediaItem) => {
    setSelectedMedia(item);
    onMediaPlay();
  };

  const handleCallbackOfferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCallbackError('');
    setCallbackSuccessInfo(null);

    const cleanName = callbackFullName.trim();
    const cleanPhone = callbackPhoneInput.trim();
    if (cleanName.length < 2) {
      setCallbackError('Lütfen isim ve soyisminizi giriniz.');
      return;
    }
    if (cleanPhone.length < 7) {
      setCallbackError('Lütfen geçerli bir telefon numarası giriniz.');
      return;
    }

    setCallbackLoading(true);
    try {
      await submitHotelInquiry({
        hotelName: cleanName,
        contactName: cleanName,
        contactEmail: 'gorusme@telefon.talebi',
        contactPhone: cleanPhone,
        eventDate: eventDate.trim(),
        conceptTitle: 'Biz Sizi Arayalım Talebi',
        message: `${cleanName} (${cleanPhone}) "Biz Sizi Arayalım" seçeneğini kabul ederek aranma talebi bıraktı.${
          eventDate ? ` Seçili Tarih: ${eventDate}.` : ''
        }`,
      });
      try {
        await fetch('/api/callback-notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind: 'callback',
            fullName: cleanName,
            phone: cleanPhone,
            eventDate: eventDate.trim(),
          }),
        });
      } catch {
        // Talep Firestore'a güvenle kaydedildi; e-posta servisi ağ geçici hatasında formu engellemez
      }
      setCallbackSuccessInfo({ name: cleanName, phone: cleanPhone });
      setCallbackFullName('');
      setCallbackPhoneInput('');
      setCallbackOfferAccepted(false);
    } catch (err) {
      setCallbackError(
        err instanceof Error ? err.message : 'Aranma talebi gönderilemedi.'
      );
    } finally {
      setCallbackLoading(false);
    }
  };

  const dateAvailability = useMemo(
    () => (eventDate.trim() ? getDateGroupAvailability(eventDate.trim(), groups, calendarEvents) : null),
    [eventDate, groups, calendarEvents]
  );

  const selectedGroupEntry = useMemo(() => {
    if (!dateAvailability || !selectedGroupName.trim()) return undefined;
    const key = normalizeGroupKey(selectedGroupName);
    return dateAvailability.groupStatuses.find((gs) => normalizeGroupKey(gs.group.name) === key);
  }, [dateAvailability, selectedGroupName]);

  const isSelectedGroupBookedOnDate = selectedGroupEntry?.status === 'booked';
  const isAllGroupsBookedOnDate = Boolean(dateAvailability?.allBooked);

  const nearbyAvailableDates = useMemo(() => {
    if (!eventDate.trim() || (!isAllGroupsBookedOnDate && !isSelectedGroupBookedOnDate)) {
      return [];
    }
    return suggestNearbyAvailableDates(
      eventDate.trim(),
      groups,
      calendarEvents,
      isSelectedGroupBookedOnDate ? selectedGroupName : undefined,
      3
    );
  }, [eventDate, isAllGroupsBookedOnDate, isSelectedGroupBookedOnDate, groups, calendarEvents, selectedGroupName]);

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!hotelName.trim() || !contactName.trim() || !contactEmail.trim() || !message.trim()) {
      setFormError('Lütfen otel/kurum adı, yetkili kişi, e-posta ve mesaj alanlarını doldurun.');
      return;
    }

    if (!EMAIL_REGEX.test(contactEmail.trim())) {
      setFormError('Lütfen geçerli bir e-posta adresi girin.');
      return;
    }

    const cleanDate = eventDate.trim();
    if (cleanDate && dateAvailability) {
      if (dateAvailability.allBooked) {
        setFormError(
          `${formatTurkishDate(cleanDate)} tarihinde tüm müzik gruplarımız rezerve edilmiş (dolu). Bu tarih için rezervasyon yapılamaz; lütfen aşağıda önerilen müsait tarihlerden birini seçin.`
        );
        return;
      }
      if (selectedGroupName.trim() && isSelectedGroupBookedOnDate) {
        setFormError(
          `"${selectedGroupName}" grubu ${formatTurkishDate(cleanDate)} tarihinde başka bir etkinlik için rezerve edilmiş (dolu). Aynı tarihte bu grup rezerve edilemez; lütfen müsait olarak önerilen gruplardan birini seçin.`
        );
        return;
      }
    }

    const chosenGroup =
      selectedGroupName ||
      (dateAvailability && dateAvailability.availableGroups.length > 0
        ? dateAvailability.availableGroups[0].name
        : groups[0]?.name ?? 'Standart Kadro');

    const subject = `${profile.title} — ${hotelName.trim()} Etkinlik Teklif Talebi`;
    const bodyText = [
      `Merhaba Modern Kent Orkestrası Ekibi,`,
      ``,
      `Otel / Kurum: ${hotelName.trim()}`,
      `Yetkili Kişi: ${contactName.trim()}`,
      `E-Posta: ${contactEmail.trim()}`,
      `Telefon: ${contactPhone.trim() || '-'}`,
      `Planlanan Etkinlik Tarihi: ${cleanDate || 'Belirtilmedi'}`,
      `Müzik Grubu: ${chosenGroup}`,
      ``,
      `Etkinlik Detayları / Mesaj:`,
      message.trim(),
    ].join('\n');

    const mailtoHref = `mailto:${profile.contactEmail}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(bodyText)}`;

    setSubmitting(true);
    try {
      await submitHotelInquiry({
        hotelName,
        contactName,
        contactEmail,
        contactPhone,
        eventDate: cleanDate,
        conceptTitle: chosenGroup.slice(0, FIELD_LIMITS.conceptTitle),
        message,
      });

      void fetch('/api/callback-notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'inquiry',
          hotelName: hotelName.trim(),
          fullName: contactName.trim(),
          contactEmail: contactEmail.trim(),
          phone: contactPhone.trim(),
          eventDate: cleanDate,
          groupName: chosenGroup,
          message: message.trim(),
        }),
      }).catch(() => undefined);

      setLastSubmission({
        mailtoHref,
        mailBody: bodyText,
        eventDate: cleanDate,
        calendarTitle: `${profile.title} · ${hotelName.trim()} (${chosenGroup})`,
        calendarDetails: `Yetkili: ${contactName.trim()} (${contactEmail.trim()})\nGrup: ${chosenGroup}\nTelefon: ${contactPhone.trim() || '-'}\nNot: ${message.trim()}`,
        location: hotelName.trim(),
      });

      const link = document.createElement('a');
      link.href = mailtoHref;
      link.click();

      setHotelName('');
      setContactName('');
      setContactEmail('');
      setContactPhone('');
      setMessage('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Talep gönderilirken bir hata oluştu.');
    } finally {
      setSubmitting(false);
    }
  };

  const logoCandidates = profile.logoUrl ? getPhotoCandidateUrls(profile.logoUrl) : [];
  const logoImgFailed = logoAttempt >= logoCandidates.length;
  const resolvedLogoUrl = logoCandidates[logoAttempt] || '';

  const resolvedCoverSlides = useMemo(() => {
    const sourceList =
      coverSlidesProp && coverSlidesProp.length > 0
        ? coverSlidesProp.map((s) => s.url)
        : Array.isArray(profile.coverImageUrls) && profile.coverImageUrls.length > 0
        ? profile.coverImageUrls
        : [profile.coverImageUrl || '/assets/catalog/stage-conductor.jpg'];
    const entries = sourceList
      .map((raw) => raw.trim())
      .filter(Boolean)
      .map((raw) => {
        const candidates = getPhotoCandidateUrls(raw);
        const attempt = coverAttemptMap[raw] ?? 0;
        const displaySrc = candidates[attempt] || '';
        const parsed = parseMediaUrl(raw);
        return {
          raw,
          displaySrc,
          parsed,
          allFailed: !displaySrc,
        };
      });
    return entries.length > 0
      ? entries
      : [
          {
            raw: '/assets/catalog/stage-conductor.jpg',
            displaySrc: '/assets/catalog/stage-conductor.jpg',
            parsed: parseMediaUrl('/assets/catalog/stage-conductor.jpg'),
            allFailed: false,
          },
        ];
  }, [coverSlidesProp, profile.coverImageUrls, profile.coverImageUrl, coverAttemptMap]);

  const activeCoverIndex = coverSlideIndex % resolvedCoverSlides.length;
  const activeCoverItem = resolvedCoverSlides[activeCoverIndex] || resolvedCoverSlides[0];

  useEffect(() => {
    setCoverAttemptMap({});
  }, [coverSlidesProp, profile.coverImageUrls, profile.coverImageUrl]);

  useEffect(() => {
    if (coverSlideIndex >= resolvedCoverSlides.length) {
      setCoverSlideIndex(0);
    }
  }, [coverSlideIndex, resolvedCoverSlides.length]);

  useEffect(() => {
    if (pageIndex !== 0 || resolvedCoverSlides.length <= 1 || isCoverHovered) return;
    const timer = window.setInterval(() => {
      setCoverSlideIndex((prev) => (prev + 1) % resolvedCoverSlides.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [pageIndex, resolvedCoverSlides.length, isCoverHovered]);

  useEffect(() => {
    setLogoAttempt(0);
  }, [profile.logoUrl]);

  return (
    <div className="h-[100dvh] overflow-hidden bg-[#06111B] text-[#F5EFE6] flex flex-col">
      {/* Üst Gezinme Çubuğu */}
      <header className="border-b border-[#D4AF6A]/25 bg-[#06111B]/95 backdrop-blur-md shrink-0">
        <div className="max-w-7xl mx-auto px-3 sm:px-8 min-h-12 sm:min-h-14 py-1.5 flex items-center justify-between gap-2 sm:gap-6">
          {/* Bölge 1: Logo + Tam Görünür Marka Başlığı */}
          <button
            type="button"
            onClick={() => {
              if (!calendarOnly) goToPage(0);
            }}
            className={`inline-flex items-center gap-2 sm:gap-2.5 font-display text-[11px] sm:text-base tracking-[0.04em] sm:tracking-[0.08em] text-[#D4AF6A] min-w-0 flex-1 lg:flex-initial text-left ${
              calendarOnly ? 'cursor-default' : 'cursor-pointer'
            }`}
          >
            {resolvedLogoUrl && !logoImgFailed && (
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full overflow-hidden border border-[#D4AF6A]/65 bg-[#06111B] flex items-center justify-center shrink-0">
                <img
                  src={resolvedLogoUrl}
                  alt={`${profile.title} Logo`}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoAttempt((prev) => prev + 1)}
                  className="w-full h-full object-cover"
                />
              </span>
            )}
            <span className="leading-tight break-words">{profile.title}</span>
          </button>

          {calendarOnly ? (
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <span className="hidden md:inline-block px-2.5 py-1 border border-[#D4AF6A]/40 bg-[#081726] text-[11px] tracking-[0.12em] uppercase text-[#D4AF6A]">
                Müsaitlik Takvimi &amp; Teklif
              </span>
              <PWAInstallButton compact label="Uygulamayı Yükle" />
              {onExitCalendarOnly && (
                <button
                  type="button"
                  onClick={onExitCalendarOnly}
                  className="px-3 py-1.5 border border-[#D4AF6A]/45 text-[11px] text-[#F5EFE6]/85 hover:border-[#D4AF6A] hover:text-[#D4AF6A] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Tüm Kataloğu İncele
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Bölge 2: 4 Tek Satır Sayfa Geçiş Bağlantısı */}
              <nav
                aria-label="Katalog Sayfaları"
                className="hidden lg:flex items-center gap-6 text-xs sm:text-sm text-[#F5EFE6]/80"
              >
                {[1, 2, 3, 4].map((idx) => (
                  <button
                    key={PAGES[idx].id}
                    type="button"
                    onClick={() => goToPage(idx)}
                    className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b ${
                      pageIndex === idx
                        ? 'text-[#D4AF6A] border-[#D4AF6A]'
                        : 'border-transparent hover:text-[#D4AF6A]'
                    }`}
                  >
                    {PAGES[idx].label}
                  </button>
                ))}
              </nav>

              {/* Bölge 3: Tek Ana Aksiyon + Yükle */}
              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <PWAInstallButton compact label="Yükle" />
                <button
                  type="button"
                  onClick={() => goToPage(5)}
                  className={`px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    pageIndex === 5
                      ? 'bg-[#E5C585] text-[#06111B]'
                      : 'bg-[#D4AF6A] text-[#06111B] hover:bg-[#E5C585]'
                  }`}
                >
                  Takvim &amp; Teklif
                </button>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen((prev) => !prev)}
                  aria-label="Menüyü Aç/Kapat"
                  className="lg:hidden p-1.5 border border-[#D4AF6A]/40 text-[#F5EFE6] cursor-pointer"
                >
                  {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                </button>
              </div>
            </>
          )}
        </div>

        {!calendarOnly && mobileNavOpen && (
          <nav className="lg:hidden border-t border-[#D4AF6A]/20 bg-[#081726] px-4 py-2.5 flex flex-wrap gap-x-4 gap-y-2 text-xs">
            {PAGES.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => goToPage(idx)}
                className={`py-1 cursor-pointer ${
                  pageIndex === idx ? 'text-[#D4AF6A] font-semibold' : 'text-[#F5EFE6]/85'
                }`}
              >
                {p.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* TAM EKRAN DERGİ SAYFA SAHNESİ (Masaüstü & Mobil Uyumlu) */}
      <main
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`flex-1 min-h-0 flex flex-col px-3 sm:px-6 lg:px-8 py-2.5 sm:py-4 magazine-stage ${
          pageIndex >= 1 && pageIndex <= 4
            ? 'overflow-hidden'
            : 'overflow-y-auto lg:overflow-hidden'
        }`}
      >
        <div
          className={`max-w-7xl w-full mx-auto ${
            pageIndex >= 1 && pageIndex <= 4 ? 'h-full min-h-0 flex flex-col' : 'my-auto'
          }`}
        >
          <AnimatePresence mode="wait" custom={pageDirection} initial={false}>
            <motion.div
              key={pageIndex}
              custom={pageDirection}
              variants={magazinePageVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              className={`magazine-page w-full relative ${
                pageIndex >= 1 && pageIndex <= 4 ? 'flex-1 min-h-0 flex flex-col' : ''
              }`}
            >
              {/* Dergi yaprak çevirme ışık yansıması */}
              <motion.div
                key={`sheen-${pageIndex}`}
                initial={{ opacity: 0.35, x: pageDirection > 0 ? '40%' : '-40%' }}
                animate={{ opacity: 0, x: '0%' }}
                transition={{ duration: 0.45, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-0 z-30 bg-gradient-to-r from-transparent via-[#D4AF6A]/10 to-transparent"
                aria-hidden="true"
              />
          {/* SAYFA 1: KAPAK */}
          {pageIndex === 0 && (
            <div className="space-y-3 sm:space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-between border border-[#D4AF6A]/45 bg-[#081726] p-5 sm:p-8 lg:p-9">
                  <div className="space-y-3 sm:space-y-4">
                    {resolvedLogoUrl && !logoImgFailed && (
                      <div className="w-full flex justify-center">
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden border border-[#D4AF6A]/65 bg-[#06111B] flex items-center justify-center shrink-0 shadow-md">
                          <img
                            src={resolvedLogoUrl}
                            alt={`${profile.title} Logo`}
                            referrerPolicy="no-referrer"
                            onError={() => setLogoAttempt((prev) => prev + 1)}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </div>
                    )}
                    <p className="text-[11px] sm:text-xs tracking-[0.22em] uppercase text-[#D4AF6A]">
                      {profile.subtitle}
                    </p>
                    <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl text-[#F5EFE6] tracking-wide leading-[1.12] text-balance">
                      {profile.title}
                    </h1>
                    <ArtDecoDivider className="max-w-[160px] sm:max-w-[180px]" />
                    <p className="text-xs sm:text-base text-[#F5EFE6]/85 leading-relaxed">
                      Beş yıldızlı oteller, gala yemekleri ve seçkin davetler için tasarlanmış
                      canlı sahne deneyimi. Akustik Duo ve Caz Trio kurulumlarından 8 kişilik
                      Büyük Orkestra şovuna kadar tüm etkinlik akışınızı tek merkezden planlayın.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-4 sm:pt-6">
                    <button
                      type="button"
                      onClick={() => goToPage(2)}
                      className="px-4 sm:px-6 py-2.5 sm:py-3 bg-[#D4AF6A] text-[#06111B] text-xs sm:text-sm font-semibold hover:bg-[#E5C585] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Müzik Gruplarını İncele
                    </button>
                    <button
                      type="button"
                      onClick={onBackToPoster}
                      className="inline-flex items-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-2.5 sm:py-3 border border-[#D4AF6A]/50 text-xs sm:text-sm text-[#F5EFE6] hover:border-[#D4AF6A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#D4AF6A]" />
                      <span>Afiş Görünümü</span>
                    </button>
                  </div>
                </div>

                <div
                  onMouseEnter={() => setIsCoverHovered(true)}
                  onMouseLeave={() => setIsCoverHovered(false)}
                  className="lg:col-span-6 border border-[#D4AF6A]/50 bg-[#081726] overflow-hidden h-56 sm:h-72 lg:h-[400px] relative group"
                >
                  <AnimatePresence initial={false}>
                    <motion.div
                      key={`${activeCoverIndex}-${activeCoverItem.raw}`}
                      initial={{ opacity: 0, scale: 1.02 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.45, ease: 'easeInOut' }}
                      className="absolute inset-0 w-full h-full"
                    >
                      {!activeCoverItem.allFailed && activeCoverItem.displaySrc ? (
                        <img
                          key={activeCoverItem.displaySrc}
                          src={activeCoverItem.displaySrc}
                          alt={`${profile.title} Sahne Performansı ${activeCoverIndex + 1}`}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setCoverAttemptMap((prev) => ({
                              ...prev,
                              [activeCoverItem.raw]: (prev[activeCoverItem.raw] ?? 0) + 1,
                            }))
                          }
                          className="w-full h-full object-cover"
                        />
                      ) : activeCoverItem.parsed.sourceType === 'drive' &&
                        activeCoverItem.parsed.embedUrl ? (
                        <div className="relative w-full h-full bg-[#06111B]">
                          <iframe
                            src={activeCoverItem.parsed.embedUrl}
                            title={`${profile.title} Google Drive Görseli ${activeCoverIndex + 1}`}
                            className="w-full h-full border-0"
                            loading="lazy"
                          />
                          <a
                            href={activeCoverItem.parsed.openUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#06111B]/90 border border-[#D4AF6A]/65 text-[11px] text-[#D4AF6A] hover:bg-[#D4AF6A] hover:text-[#06111B] transition-colors"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Drive&apos;da Aç</span>
                          </a>
                        </div>
                      ) : (
                        <div className="w-full h-full bg-gradient-to-b from-[#13293F] to-[#06111B] flex flex-col items-center justify-center p-6 text-center gap-3">
                          <ImageIcon className="w-8 h-8 text-[#D4AF6A]/70" />
                          <p className="text-xs text-[#F5EFE6]/80 max-w-xs">
                            Bu görsel bağlantısı doğrudan önizlenemiyor.
                          </p>
                          <a
                            href={activeCoverItem.parsed.openUrl || activeCoverItem.raw}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4AF6A]/60 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Bağlantıyı Aç</span>
                          </a>
                        </div>
                      )}
                    </motion.div>
                  </AnimatePresence>

                  {resolvedCoverSlides.length > 1 && (
                    <>
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#06111B]/85 via-[#06111B]/35 to-transparent" />
                      <button
                        type="button"
                        onClick={() =>
                          setCoverSlideIndex(
                            (prev) =>
                              (prev - 1 + resolvedCoverSlides.length) %
                              resolvedCoverSlides.length
                          )
                        }
                        aria-label="Önceki kapak fotoğrafı"
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 bg-[#06111B]/75 border border-[#D4AF6A]/55 text-[#D4AF6A] opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity hover:bg-[#D4AF6A] hover:text-[#06111B] cursor-pointer z-10"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCoverSlideIndex((prev) => (prev + 1) % resolvedCoverSlides.length)
                        }
                        aria-label="Sonraki kapak fotoğrafı"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 bg-[#06111B]/75 border border-[#D4AF6A]/55 text-[#D4AF6A] opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity hover:bg-[#D4AF6A] hover:text-[#06111B] cursor-pointer z-10"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 z-10">
                        <div className="flex flex-wrap items-center gap-1 max-w-[75%]">
                          {resolvedCoverSlides.slice(0, 14).map((_, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setCoverSlideIndex(idx)}
                              aria-label={`Kapak fotoğrafı ${idx + 1}`}
                              className={`h-1.5 transition-all cursor-pointer ${
                                idx === activeCoverIndex
                                  ? 'w-5 bg-[#D4AF6A]'
                                  : 'w-2 bg-[#F5EFE6]/45 hover:bg-[#D4AF6A]/75'
                              }`}
                            />
                          ))}
                          {resolvedCoverSlides.length > 14 && (
                            <span className="text-[10px] text-[#D4AF6A]/85 ml-1">
                              +{resolvedCoverSlides.length - 14}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[10px] px-2 py-0.5 bg-[#06111B]/80 border border-[#D4AF6A]/45 text-[#D4AF6A] tabular-nums shrink-0">
                          {activeCoverIndex + 1} / {resolvedCoverSlides.length}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div
                className={`grid gap-px bg-[#D4AF6A]/20 border border-[#D4AF6A]/35 ${
                  profile.contactPersonName2?.trim() || profile.contactPhone2?.trim()
                    ? 'grid-cols-3 lg:grid-cols-4'
                    : 'grid-cols-2 lg:grid-cols-4'
                }`}
              >
                <button
                  type="button"
                  onClick={() => goToPage(2)}
                  className="p-3 sm:p-4 text-left bg-[#081726]/95 hover:bg-[#0D2238] transition-colors cursor-pointer"
                >
                  <p className="font-mono text-xl sm:text-2xl text-[#D4AF6A] tabular-nums">
                    {groups.length}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[#F5EFE6]/75 mt-0.5 leading-snug">
                    Müzik Grubu (Duo, Trio, Quartet)
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => goToPage(3)}
                  className="p-3 sm:p-4 text-left bg-[#081726]/95 hover:bg-[#0D2238] transition-colors cursor-pointer"
                >
                  <p className="font-mono text-xl sm:text-2xl text-[#D4AF6A] tabular-nums">
                    {musicians.length}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[#F5EFE6]/75 mt-0.5 leading-snug">
                    Profesyonel Sahne Sanatçısı
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => goToPage(4)}
                  className="p-3 sm:p-4 text-left bg-[#081726]/95 hover:bg-[#0D2238] transition-colors cursor-pointer"
                >
                  <p className="font-mono text-xl sm:text-2xl text-[#D4AF6A] tabular-nums">
                    {media.length}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[#F5EFE6]/75 mt-0.5 leading-snug">
                    Video ve Fotoğraf Arşivi
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => goToPage(5)}
                  className={`p-3.5 sm:p-4 text-left bg-[#081726]/95 hover:bg-[#0D2238] transition-colors cursor-pointer ${
                    profile.contactPersonName2?.trim() || profile.contactPhone2?.trim()
                      ? 'col-span-3 lg:col-span-1'
                      : ''
                  }`}
                >
                  {profile.contactPersonName2?.trim() || profile.contactPhone2?.trim() ? (
                    <div className="grid grid-cols-2 gap-3 items-start">
                      <div className="min-w-0">
                        {profile.contactPersonName?.trim() && (
                          <p className="text-[11px] sm:text-xs font-semibold text-[#F5EFE6]/95 leading-snug break-words">
                            {profile.contactPersonName}
                          </p>
                        )}
                        <p className="font-display text-xs sm:text-sm text-[#D4AF6A] mt-0.5 break-all">
                          {profile.contactPhone || profile.contactEmail}
                        </p>
                      </div>
                      <div className="min-w-0 border-l border-[#D4AF6A]/25 pl-3">
                        {profile.contactPersonName2?.trim() && (
                          <p className="text-[11px] sm:text-xs font-semibold text-[#F5EFE6]/95 leading-snug break-words">
                            {profile.contactPersonName2}
                          </p>
                        )}
                        {profile.contactPhone2?.trim() && (
                          <p className="font-display text-xs sm:text-sm text-[#D4AF6A] mt-0.5 break-all">
                            {profile.contactPhone2}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      {profile.contactPersonName?.trim() && (
                        <p className="text-[11px] sm:text-xs font-semibold text-[#F5EFE6]/95 leading-snug break-words">
                          {profile.contactPersonName}
                        </p>
                      )}
                      <p className="font-display text-sm text-[#D4AF6A] mt-0.5 break-all">
                        {profile.contactPhone || profile.contactEmail}
                      </p>
                    </>
                  )}
                  <p className="text-xs text-[#F5EFE6]/75 mt-1.5">
                    Takvim, Görüşme &amp; Rezervasyon
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* SAYFA 2: VİZYON VE MİSYON (SABİT ÜST BAŞLIK + KAYDIRILABİLİR İÇERİK) */}
          {pageIndex === 1 && (
            <div className="relative flex-1 min-h-0 flex flex-col border border-[#D4AF6A]/40 bg-[#081726] overflow-hidden">
              <img
                src="/assets/catalog/stage-violin.jpg"
                alt="Orkestra Sahne Arka Planı"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
              />
              <div className="relative z-10 shrink-0 px-5 sm:px-10 pt-5 sm:pt-7 pb-3.5 sm:pb-4 border-b border-[#D4AF6A]/25 bg-[#081726]/75 backdrop-blur-sm text-center">
                <h2 className="font-display text-2xl sm:text-4xl text-[#D4AF6A]">
                  Vizyon ve Misyon
                </h2>
                <ArtDecoDivider className="max-w-xs mx-auto mt-2" />
              </div>

              <div className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 sm:px-10 py-5 sm:py-7">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                  <ArtDecoBox>
                    <h3 className="font-display text-2xl text-[#D4AF6A] text-center">
                      {profile.visionTitle}
                    </h3>
                    <ArtDecoDivider className="my-3.5 max-w-[140px] mx-auto" />
                    <p className="text-sm sm:text-base text-[#F5EFE6]/90 leading-relaxed whitespace-pre-line">
                      {profile.visionText}
                    </p>
                  </ArtDecoBox>

                  <ArtDecoBox>
                    <h3 className="font-display text-2xl text-[#D4AF6A] text-center">
                      {profile.missionTitle}
                    </h3>
                    <ArtDecoDivider className="my-3.5 max-w-[140px] mx-auto" />
                    <p className="text-sm sm:text-base text-[#F5EFE6]/90 leading-relaxed whitespace-pre-line">
                      {profile.missionText}
                    </p>
                  </ArtDecoBox>
                </div>
              </div>
            </div>
          )}

          {/* SAYFA 3: MÜZİK GRUPLARI (SABİT ÜST BAŞLIK + KAYDIRILABİLİR İÇERİK) */}
          {pageIndex === 2 && (
            <div className="flex-1 min-h-0 flex flex-col gap-3.5">
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border border-[#D4AF6A]/45 bg-[#081726] px-4 sm:px-6 py-3.5 sm:py-4">
                <div>
                  <p className="text-[11px] sm:text-xs tracking-[0.2em] uppercase text-[#D4AF6A]">
                    Esnek Sahne Formasyonları
                  </p>
                  <h2 className="font-display text-xl sm:text-3xl text-[#F5EFE6] mt-0.5 leading-snug">
                    Müzik Grupları — Duo, Trio, Quartet &amp; Orkestra
                  </h2>
                </div>
                <span className="px-3 py-1 border border-[#D4AF6A]/45 bg-[#06111B]/85 text-[11px] text-[#D4AF6A] whitespace-nowrap shrink-0">
                  {groups.length} Grup
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto pr-1 pb-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {groups.map((group) => {
                    const groupMediaCount = media.filter((m) => m.groupId === group.id).length;
                    return (
                      <div
                        key={group.id}
                        className="group border border-[#D4AF6A]/45 bg-[#081726] flex flex-col overflow-hidden hover:border-[#D4AF6A] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedGroup(group)}
                          className="h-36 sm:h-40 w-full overflow-hidden bg-[#040B12] cursor-pointer text-left relative"
                        >
                          <GroupPhoto group={group} />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#081726] via-transparent to-transparent" />
                          <span className="absolute bottom-2.5 left-3.5 text-[11px] tracking-[0.15em] uppercase text-[#D4AF6A] font-semibold">
                            {group.formationType}
                          </span>
                          {groupMediaCount > 0 && (
                            <span className="absolute top-2.5 right-2.5 px-2 py-0.5 bg-[#06111B]/85 border border-[#D4AF6A]/50 text-[10px] text-[#D4AF6A]">
                              {groupMediaCount} Etkinlik Medyası
                            </span>
                          )}
                        </button>

                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => setSelectedGroup(group)}
                            className="space-y-1.5 text-left cursor-pointer"
                          >
                            <h3 className="font-display text-lg text-[#F5EFE6] group-hover:text-[#D4AF6A] transition-colors leading-snug">
                              {group.name}
                            </h3>
                            <p className="text-xs text-[#D4AF6A]/90">{group.instruments}</p>
                            <p className="text-xs text-[#F5EFE6]/75 leading-relaxed line-clamp-3">
                              {group.description}
                            </p>
                          </button>

                          <div className="pt-3 border-t border-[#D4AF6A]/20 space-y-2">
                            <p className="text-[11px] text-[#F5EFE6]/65 leading-snug break-words">
                              {group.idealFor} · {group.duration}
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedGroup(group)}
                                className="py-2 border border-[#D4AF6A]/45 text-[11px] font-medium text-[#F5EFE6] hover:border-[#D4AF6A] hover:text-[#D4AF6A] transition-colors cursor-pointer"
                              >
                                Video &amp; Galeri
                              </button>
                              <button
                                type="button"
                                onClick={() => handleBookWithGroup(group.name)}
                                className="py-2 bg-[#D4AF6A] text-[#06111B] text-[11px] font-semibold hover:bg-[#E5C585] transition-colors cursor-pointer"
                              >
                                Teklif Al
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SAYFA 4: KADRO (SABİT ÜST BAŞLIK + TEK SAYFA AŞAĞI KAYDIRILABİLİR MÜZİSYENLER) */}
          {pageIndex === 3 && (
            <div className="flex-1 min-h-0 flex flex-col gap-3.5">
              <div className="shrink-0 relative h-20 sm:h-24 border border-[#D4AF6A]/45 bg-[#081726] overflow-hidden">
                <img
                  src="/assets/catalog/stage-instruments.jpg"
                  alt="Orkestra Enstrümanları"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#06111B]/92 via-[#06111B]/68 to-[#06111B]/88 flex items-center justify-between gap-3 px-4 sm:px-6">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl text-[#D4AF6A] tracking-[0.12em]">
                      KADRO
                    </h2>
                    <p className="text-[11px] sm:text-xs text-[#F5EFE6]/75">
                      Detaylı özgeçmiş için sanatçı kartına tıklayın · Tüm kadro aşağı kaydırılabilir
                    </p>
                  </div>
                  <span className="px-3 py-1 border border-[#D4AF6A]/45 bg-[#06111B]/85 text-[11px] text-[#D4AF6A] whitespace-nowrap shrink-0">
                    {musicians.length} Sanatçı
                  </span>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto pr-1 pb-2">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {musicians.map((musician) => (
                    <button
                      key={musician.id}
                      type="button"
                      onClick={() => setSelectedMusician(musician)}
                      className="group text-center border border-[#D4AF6A]/40 bg-[#081726] p-3.5 sm:p-4 hover:border-[#D4AF6A] transition-colors flex flex-col items-center cursor-pointer"
                    >
                      <div className="w-24 h-24 sm:w-28 sm:h-28 lg:w-32 lg:h-32 rounded-full border-2 border-[#D4AF6A] p-0.5 mb-3 transition-transform duration-200 group-hover:scale-105 shadow-lg">
                        <MusicianAvatar musician={musician} />
                      </div>
                      <h3 className="font-display text-sm sm:text-base text-[#D4AF6A] tracking-wider truncate w-full">
                        {musician.name}
                      </h3>
                      <p className="text-[11px] tracking-[0.14em] uppercase text-[#F5EFE6]/85 mt-0.5">
                        {musician.instrument}
                      </p>
                      <div className="w-12 h-px bg-[#D4AF6A]/40 my-2" aria-hidden="true" />
                      <p className="text-[11px] text-[#F5EFE6]/70 leading-snug line-clamp-2">
                        {musician.bio || 'Kısa özgeçmiş buraya yazılacaktır.'}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SAYFA 5: VİDEO VE FOTOĞRAF ARŞİVİ (GOOGLE DRIVE — TEK SAYFA, SABİT BAŞLIK, KAYDIRILABİLİR) */}
          {pageIndex === 4 && (
            <div className="flex-1 min-h-0 flex flex-col gap-3.5">
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-4 border border-[#D4AF6A]/45 bg-[#081726] p-4 sm:p-5">
                <div className="space-y-1">
                  <p className="text-xs tracking-[0.2em] uppercase text-[#D4AF6A]">
                    Performansımızı Keşfedin
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl text-[#F5EFE6]">
                    Video ve Fotoğraf Arşivi
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      ['all', `Tümü (${media.length})`],
                      ['video', `Videolar (${media.filter((m) => m.mediaType === 'video').length})`],
                      ['photo', `Fotoğraflar (${media.filter((m) => m.mediaType === 'photo').length})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMediaFilter(key)}
                      className={`px-3.5 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        mediaFilter === key
                          ? 'bg-[#D4AF6A] text-[#06111B] border-[#D4AF6A]'
                          : 'border-[#D4AF6A]/35 text-[#F5EFE6]/80 hover:border-[#D4AF6A]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto pr-1 pb-2 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
                  {filteredMedia.map((item) => {
                    const parsed = parseMediaUrl(item.url);
                    return (
                      <div
                        key={item.id}
                        className="group border border-[#D4AF6A]/40 bg-[#081726] flex flex-col overflow-hidden hover:border-[#D4AF6A] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenMedia(item)}
                          className="relative aspect-video w-full overflow-hidden bg-[#040B12] cursor-pointer text-left"
                        >
                          <MediaCardThumbnail item={item} />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#06111B]/80 via-transparent to-transparent" />
                          {item.mediaType === 'video' && (
                            <span className="absolute inset-0 flex items-center justify-center">
                              <span className="w-12 h-12 rounded-full border border-[#D4AF6A] bg-[#06111B]/80 flex items-center justify-center text-[#D4AF6A] transition-transform duration-200 group-hover:scale-110">
                                <Play className="w-5 h-5 translate-x-0.5" fill="currentColor" />
                              </span>
                            </span>
                          )}
                        </button>

                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                          <div>
                            <p className="text-[11px] text-[#D4AF6A]">
                              {item.conceptTag || 'Arşiv'} ·{' '}
                              {item.mediaType === 'video' ? 'Video' : 'Fotoğraf'}
                              {parsed.sourceType === 'drive' ? ' · Google Drive' : ''}
                            </p>
                            <h3 className="font-display text-base text-[#F5EFE6] mt-1 line-clamp-1">
                              {item.title}
                            </h3>
                            {item.description && (
                              <p className="text-xs text-[#F5EFE6]/70 mt-1 line-clamp-2">
                                {item.description}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-[#D4AF6A]/15 text-xs">
                            <button
                              type="button"
                              onClick={() => handleOpenMedia(item)}
                              className="font-semibold text-[#D4AF6A] hover:underline cursor-pointer"
                            >
                              {item.mediaType === 'video' ? 'Portalda İzle' : 'Tam Boyut Aç'}
                            </button>
                            <a
                              href={parsed.openUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#F5EFE6]/75 hover:text-[#D4AF6A]"
                            >
                              <span>{parsed.sourceType === 'drive' ? "Drive'da Aç" : 'Bağlantı'}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {profile.contactLink && (
                  <div className="flex justify-center pt-1 pb-2">
                    <a
                      href={profile.contactLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2 border border-[#D4AF6A]/55 text-xs font-medium text-[#D4AF6A] hover:bg-[#D4AF6A]/10 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Tüm Google Drive Medya Klasörünü Aç</span>
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SAYFA 6: ETKİNLİK TAKVİMİ OTOMASYONU & İLETİŞİM / BİZ SİZİ ARAYALIM */}
          {pageIndex === 5 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Sol: Etkileşimli Müsaitlik Takvimi + Yetkili İsim & Doğrudan Kanallar */}
              <div className="lg:col-span-5 space-y-3">
                <AvailabilityCalendar
                  events={calendarEvents}
                  groups={groups}
                  selectedDate={eventDate}
                  onSelectDate={(iso) => {
                    setEventDate(iso);
                    setFormError('');
                  }}
                  compact
                />

                {profile.contactPersonName2?.trim() || profile.contactPhone2?.trim() ? (
                  <div className="border border-[#D4AF6A]/40 bg-[#081726] divide-y divide-[#D4AF6A]/20 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#D4AF6A]/20">
                      <a
                        href={`tel:${profile.contactPhone.replace(/\s+/g, '')}`}
                        className="p-3 flex items-center gap-2 hover:bg-[#D4AF6A]/5 min-w-0"
                      >
                        <Phone className="w-4 h-4 text-[#D4AF6A] shrink-0" />
                        <div className="min-w-0">
                          {profile.contactPersonName?.trim() && (
                            <span className="block text-[11px] font-semibold text-[#D4AF6A] leading-snug break-words">
                              {profile.contactPersonName}
                            </span>
                          )}
                          <span className="font-mono break-all block">{profile.contactPhone}</span>
                        </div>
                      </a>
                      <a
                        href={`tel:${(profile.contactPhone2 || profile.contactPhone).replace(/\s+/g, '')}`}
                        className="p-3 flex items-center gap-2 hover:bg-[#D4AF6A]/5 min-w-0"
                      >
                        <Phone className="w-4 h-4 text-[#D4AF6A] shrink-0" />
                        <div className="min-w-0">
                          {profile.contactPersonName2?.trim() && (
                            <span className="block text-[11px] font-semibold text-[#D4AF6A] leading-snug break-words">
                              {profile.contactPersonName2}
                            </span>
                          )}
                          {profile.contactPhone2?.trim() && (
                            <span className="font-mono break-all block">
                              {profile.contactPhone2}
                            </span>
                          )}
                        </div>
                      </a>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyEmail}
                      className="w-full p-2.5 flex items-center justify-center gap-2 hover:bg-[#D4AF6A]/5 cursor-pointer min-w-0"
                    >
                      {copiedEmail ? (
                        <Check className="w-3.5 h-3.5 text-[#D4AF6A] shrink-0" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#D4AF6A] shrink-0" />
                      )}
                      <span className="truncate">
                        {copiedEmail ? 'Mail Kopyalandı' : profile.contactEmail}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 border border-[#D4AF6A]/40 bg-[#081726] divide-y sm:divide-y-0 sm:divide-x divide-[#D4AF6A]/20 text-xs">
                    <a
                      href={`tel:${profile.contactPhone.replace(/\s+/g, '')}`}
                      className="p-3 flex items-center gap-2.5 hover:bg-[#D4AF6A]/5 min-w-0"
                    >
                      <Phone className="w-4 h-4 text-[#D4AF6A] shrink-0" />
                      <div className="min-w-0">
                        {profile.contactPersonName?.trim() && (
                          <span className="block text-[11px] font-semibold text-[#D4AF6A] leading-snug break-words">
                            {profile.contactPersonName}
                          </span>
                        )}
                        <span className="font-mono break-all block">{profile.contactPhone}</span>
                      </div>
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyEmail}
                      className="p-3 flex items-center gap-2.5 hover:bg-[#D4AF6A]/5 text-left cursor-pointer min-w-0"
                    >
                      {copiedEmail ? (
                        <Check className="w-4 h-4 text-[#D4AF6A] shrink-0" />
                      ) : (
                        <Copy className="w-4 h-4 text-[#D4AF6A] shrink-0" />
                      )}
                      <span className="truncate">
                        {copiedEmail ? 'Mail Kopyalandı' : profile.contactEmail}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Sağ: "Biz Sizi Arayalım" Seçeneği + Doğrudan Mail Formu */}
              <div className="lg:col-span-7 space-y-3">
                {/* Biz Sizi Arayalım Seçeneği */}
                <div className="border border-[#D4AF6A]/55 bg-[#081726] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF6A]">
                        Biz Sizi Arayalım
                      </p>
                      <p className="text-xs text-[#F5EFE6]/80">
                        Organizasyonunuz için hızlı bilgi ve telefon dönüşü almak ister misiniz?
                      </p>
                    </div>
                    {!callbackOfferAccepted && (
                      <button
                        type="button"
                        onClick={() => {
                          setCallbackOfferAccepted(true);
                          setCallbackSuccessInfo(null);
                          setCallbackError('');
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] transition-colors cursor-pointer shrink-0"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Evet, Biz Sizi Arayalım</span>
                      </button>
                    )}
                  </div>

                  {callbackSuccessInfo && (
                    <div className="border border-emerald-500/50 bg-emerald-950/40 p-2.5 text-xs text-emerald-200">
                      Teşekkürler <strong>{callbackSuccessInfo.name}</strong>! Ekibimiz{' '}
                      <strong className="font-mono text-[#D4AF6A]">
                        {callbackSuccessInfo.phone}
                      </strong>{' '}
                      numarasından sizi en kısa sürede arayacaktır.
                    </div>
                  )}

                  {callbackOfferAccepted && (
                    <form
                      onSubmit={handleCallbackOfferSubmit}
                      className="border-t border-[#D4AF6A]/20 pt-3 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="block space-y-1">
                          <span className="text-[11px] text-[#F5EFE6]/85">İsim Soyisim *</span>
                          <input
                            type="text"
                            required
                            maxLength={FIELD_LIMITS.contactName}
                            value={callbackFullName}
                            onChange={(e) => setCallbackFullName(e.target.value)}
                            placeholder="Adınız ve soyadınız"
                            className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/45 text-xs text-[#F5EFE6]"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] text-[#F5EFE6]/85">Telefon Numarası *</span>
                          <input
                            type="tel"
                            required
                            maxLength={FIELD_LIMITS.phone}
                            value={callbackPhoneInput}
                            onChange={(e) => setCallbackPhoneInput(e.target.value)}
                            placeholder="+90 5XX XXX XX XX"
                            className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/45 text-xs text-[#F5EFE6]"
                          />
                        </label>
                      </div>

                      {callbackError && (
                        <p role="alert" className="text-xs text-red-300">
                          {callbackError}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={callbackLoading}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] disabled:opacity-60 cursor-pointer"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>{callbackLoading ? 'Gönderiliyor...' : 'Aranma Talebini Gönder'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCallbackOfferAccepted(false);
                            setCallbackError('');
                          }}
                          className="px-3.5 py-2 border border-[#D4AF6A]/40 text-xs text-[#F5EFE6]/80 hover:border-[#D4AF6A] cursor-pointer"
                        >
                          Vazgeç
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Doğrudan Mail ve Takvim Formu */}
                <div className="border border-[#D4AF6A]/50 bg-[#081726] p-4 sm:p-5 space-y-3">
                  <div>
                    <h2 className="font-display text-lg sm:text-xl text-[#D4AF6A]">
                      Takvim &amp; Doğrudan Mail Teklifi
                    </h2>
                    <p className="text-[11px] text-[#F5EFE6]/75">
                      Takvimden tarih seçip{' '}
                      <span className="text-[#D4AF6A]">{profile.contactEmail}</span> adresine
                      doğrudan mail gönderebilirsiniz.
                    </p>
                  </div>

                  <form onSubmit={handleInquirySubmit} className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[#F5EFE6]/80">Otel / Kurum Adı *</span>
                        <input
                          type="text"
                          required
                          maxLength={FIELD_LIMITS.hotelName}
                          value={hotelName}
                          onChange={(e) => setHotelName(e.target.value)}
                          placeholder="Örn. Grand Riviera Hotel"
                          className="w-full px-3 py-1.5 bg-[#06111B] border border-[#D4AF6A]/35 text-xs text-[#F5EFE6]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[#F5EFE6]/80">Yetkili Adı Soyadı *</span>
                        <input
                          type="text"
                          required
                          maxLength={FIELD_LIMITS.contactName}
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="Adınız ve soyadınız"
                          className="w-full px-3 py-1.5 bg-[#06111B] border border-[#D4AF6A]/35 text-xs text-[#F5EFE6]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[#F5EFE6]/80">E-Posta Adresiniz *</span>
                        <input
                          type="email"
                          required
                          maxLength={FIELD_LIMITS.email}
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="etkinlik@oteliniz.com"
                          className="w-full px-3 py-1.5 bg-[#06111B] border border-[#D4AF6A]/35 text-xs text-[#F5EFE6]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[#F5EFE6]/80">İletişim Telefonu</span>
                        <input
                          type="tel"
                          maxLength={FIELD_LIMITS.phone}
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          placeholder="+90 5XX XXX XX XX"
                          className="w-full px-3 py-1.5 bg-[#06111B] border border-[#D4AF6A]/35 text-xs text-[#F5EFE6]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[#F5EFE6]/80">Etkinlik Tarihi (Takvimden Seçilebilir)</span>
                        <input
                          type="date"
                          maxLength={FIELD_LIMITS.eventDate}
                          value={eventDate}
                          onChange={(e) => {
                            setEventDate(e.target.value);
                            setFormError('');
                          }}
                          className="w-full px-3 py-1.5 bg-[#06111B] border border-[#D4AF6A]/35 text-xs text-[#F5EFE6]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-[#F5EFE6]/80">Müzik Grubu (Müsaitliğe Göre)</span>
                        <select
                          value={selectedGroupName}
                          onChange={(e) => {
                            setSelectedGroupName(e.target.value);
                            setFormError('');
                          }}
                          className="w-full px-3 py-1.5 bg-[#06111B] border border-[#D4AF6A]/35 text-xs text-[#F5EFE6]"
                        >
                          <option value="">
                            {dateAvailability && dateAvailability.availableGroups.length > 0
                              ? `Otomatik Öner (${dateAvailability.availableGroups[0].name})`
                              : 'Seçiniz / Öneri İstiyorum'}
                          </option>
                          {groups.map((g) => {
                            const statusEntry = dateAvailability?.groupStatuses.find(
                              (gs) => normalizeGroupKey(gs.group.name) === normalizeGroupKey(g.name)
                            );
                            const isBooked = statusEntry?.status === 'booked';
                            const isOption = statusEntry?.status === 'option';
                            const suffix = !dateAvailability
                              ? ''
                              : isBooked
                              ? ' — DOLU (Rezerve Edilemez)'
                              : isOption
                              ? ' — Opsiyonlu'
                              : ' — Müsait (Önerilen)';
                            return (
                              <option key={g.id} value={g.name} disabled={isBooked}>
                                {g.name} ({g.formationType}){suffix}
                              </option>
                            );
                          })}
                        </select>
                      </label>
                    </div>

                    {/* Müsaitlik Durumuna Göre Akıllı Müzik Grubu Önerisi & Çifte Rezervasyon Koruması */}
                    {dateAvailability && (
                      <div className="border border-[#D4AF6A]/40 bg-[#06111B] p-3 space-y-2 text-xs">
                        {isAllGroupsBookedOnDate ? (
                          <div className="space-y-2 text-red-200">
                            <p className="flex items-center gap-1.5 font-medium text-red-300">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {formatTurkishDate(eventDate)} tarihinde tüm müzik gruplarımız doludur. Başka bir rezervasyona izin verilmemektedir.
                              </span>
                            </p>
                            {nearbyAvailableDates.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] text-[#F5EFE6]/75">
                                  Yakın Müsait Tarihler:
                                </span>
                                {nearbyAvailableDates.map((sug) => (
                                  <button
                                    key={sug.isoDate}
                                    type="button"
                                    onClick={() => {
                                      setEventDate(sug.isoDate);
                                      setFormError('');
                                    }}
                                    className="px-2.5 py-1 border border-emerald-400/50 bg-emerald-950/35 text-[11px] text-emerald-200 hover:border-emerald-300 cursor-pointer"
                                  >
                                    {formatTurkishDate(sug.isoDate)} ({sug.availableGroupNames.length} grup müsait)
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <>
                            {isSelectedGroupBookedOnDate && (
                              <div className="border border-red-500/45 bg-red-950/45 px-2.5 py-2 text-red-200 space-y-1.5">
                                <p className="flex items-center gap-1.5 font-medium text-red-300">
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    &ldquo;{selectedGroupName}&rdquo; grubu {formatTurkishDate(eventDate)} tarihinde doludur ve başka bir rezervasyona kapalıdır.
                                  </span>
                                </p>
                                {nearbyAvailableDates.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[11px] text-red-200/85">
                                      Bu grup için en yakın müsait tarihler:
                                    </span>
                                    {nearbyAvailableDates.map((sug) => (
                                      <button
                                        key={sug.isoDate}
                                        type="button"
                                        onClick={() => {
                                          setEventDate(sug.isoDate);
                                          setFormError('');
                                        }}
                                        className="px-2 py-0.5 border border-[#D4AF6A]/60 text-[10px] text-[#D4AF6A] hover:bg-[#D4AF6A]/15 cursor-pointer"
                                      >
                                        {formatTurkishDate(sug.isoDate)}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}

                            <div className="space-y-1.5">
                              <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#D4AF6A]">
                                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {formatTurkishDate(eventDate)} Müsaitlik Önerisi — Rezerve Edilebilir Gruplar:
                                </span>
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {dateAvailability.groupStatuses.map((gs) => {
                                  const isBooked = gs.status === 'booked';
                                  const isOption = gs.status === 'option';
                                  const isChosen =
                                    normalizeGroupKey(selectedGroupName) ===
                                    normalizeGroupKey(gs.group.name);

                                  if (isBooked) {
                                    return (
                                      <span
                                        key={gs.group.id}
                                        title="Bu grup seçili tarihte doludur"
                                        className="px-2.5 py-1 border border-red-500/35 bg-red-950/30 text-[11px] text-red-300/80 line-through cursor-not-allowed"
                                      >
                                        {gs.group.name} · Dolu
                                      </span>
                                    );
                                  }

                                  return (
                                    <button
                                      key={gs.group.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedGroupName(gs.group.name);
                                        setFormError('');
                                      }}
                                      className={`inline-flex items-center gap-1 px-2.5 py-1 border text-[11px] transition-colors cursor-pointer ${
                                        isChosen
                                          ? 'bg-[#D4AF6A] text-[#06111B] border-[#D4AF6A] font-semibold'
                                          : isOption
                                          ? 'border-amber-400/50 bg-amber-950/30 text-amber-200 hover:border-amber-300'
                                          : 'border-emerald-400/50 bg-emerald-950/30 text-emerald-200 hover:border-emerald-300'
                                      }`}
                                    >
                                      {isChosen && <Check className="w-3 h-3" />}
                                      <span>
                                        {gs.group.name} ({gs.group.formationType})
                                      </span>
                                      <span className="opacity-80">
                                        · {isOption ? 'Opsiyonlu' : 'Müsait'}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#F5EFE6]/80">Etkinlik Detayları / Notunuz *</span>
                      <input
                        type="text"
                        required
                        maxLength={FIELD_LIMITS.inquiryMessage}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Salon kapasitesi, konsept veya özel istekleriniz..."
                        className="w-full px-3 py-1.5 bg-[#06111B] border border-[#D4AF6A]/35 text-xs text-[#F5EFE6]"
                      />
                    </label>

                    {formError && (
                      <p role="alert" className="text-xs text-red-300 bg-red-950/50 border border-red-500/40 px-3 py-2">
                        {formError}
                      </p>
                    )}

                    {lastSubmission && (
                      <div className="border border-[#D4AF6A]/55 bg-[#06111B] p-2.5 space-y-2">
                        <p className="text-xs text-[#D4AF6A]">
                          Talep kaydedildi! Kayıtlı mailinizle gönderebilir veya takviminize
                          otomatik ekleyebilirsiniz:
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={lastSubmission.mailtoHref}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#D4AF6A] text-[#06111B] text-[11px] font-semibold"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>Mail Uygulamasını Aç</span>
                          </a>
                          {lastSubmission.eventDate && (
                            <>
                              <a
                                href={buildGoogleCalendarUrl({
                                  title: lastSubmission.calendarTitle,
                                  eventDate: lastSubmission.eventDate,
                                  details: lastSubmission.calendarDetails,
                                  location: lastSubmission.location,
                                })}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4AF6A]/55 text-[11px] text-[#D4AF6A]"
                              >
                                <CalendarPlus className="w-3.5 h-3.5" />
                                <span>Google Takvime Ekle</span>
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadIcsEvent({
                                    title: lastSubmission.calendarTitle,
                                    eventDate: lastSubmission.eventDate,
                                    details: lastSubmission.calendarDetails,
                                    location: lastSubmission.location,
                                    organizerEmail: profile.contactEmail,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4AF6A]/45 text-[11px] text-[#F5EFE6] cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>.ICS İndir</span>
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await navigator.clipboard.writeText(lastSubmission.mailBody);
                              setCopiedMailBody(true);
                              setTimeout(() => setCopiedMailBody(false), 2000);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4AF6A]/35 text-[11px] text-[#F5EFE6]/80 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{copiedMailBody ? 'Kopyalandı' : 'Kopyala'}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                      <span className="text-[11px] text-[#F5EFE6]/65">
                        Alıcı: {profile.contactEmail}
                      </span>
                      <button
                        type="submit"
                        disabled={submitting || isSelectedGroupBookedOnDate || isAllGroupsBookedOnDate}
                        className="inline-flex items-center gap-2 px-5 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {submitting
                            ? 'Gönderiliyor...'
                            : isAllGroupsBookedOnDate
                            ? 'Bu Tarihte Tüm Gruplar Dolu'
                            : isSelectedGroupBookedOnDate
                            ? 'Seçili Grup Dolu — Müsait Grup Seçin'
                            : 'Mail Uygulaması ile Gönder'}
                        </span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* ALT ÇUBUK: Sadece Takvim Modunda Odaklı İletişim Çubuğu, Normal Modda Dergi Sayfa Çevirici */}
      {calendarOnly ? (
        <footer className="border-t border-[#D4AF6A]/25 bg-[#050E17] px-3 sm:px-8 min-h-12 sm:min-h-14 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 shrink-0 text-xs text-[#F5EFE6]/75">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
            <span className="inline-flex items-center gap-1.5">
              {profile.contactPersonName?.trim() && (
                <span className="font-medium text-[#D4AF6A]">
                  {profile.contactPersonName}:
                </span>
              )}
              <a
                href={`tel:${profile.contactPhone.replace(/\s+/g, '')}`}
                className="font-mono hover:text-[#D4AF6A] transition-colors"
              >
                {profile.contactPhone}
              </a>
            </span>
            {(profile.contactPersonName2?.trim() || profile.contactPhone2?.trim()) && (
              <>
                <span aria-hidden="true" className="text-[#D4AF6A]/40">·</span>
                <span className="inline-flex items-center gap-1.5">
                  {profile.contactPersonName2?.trim() && (
                    <span className="font-medium text-[#D4AF6A]">
                      {profile.contactPersonName2}:
                    </span>
                  )}
                  {profile.contactPhone2?.trim() && (
                    <a
                      href={`tel:${profile.contactPhone2.replace(/\s+/g, '')}`}
                      className="font-mono hover:text-[#D4AF6A] transition-colors"
                    >
                      {profile.contactPhone2}
                    </a>
                  )}
                </span>
              </>
            )}
            <span aria-hidden="true" className="hidden sm:inline text-[#D4AF6A]/40">·</span>
            <span className="hidden sm:inline">{profile.contactEmail}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <OfflineIndicator />
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1 text-xs text-[#D4AF6A]/85 hover:text-[#D4AF6A] cursor-pointer"
              title="Yönetici Paneli"
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Yönetici</span>
            </button>
          </div>
        </footer>
      ) : (
        <footer className="border-t border-[#D4AF6A]/25 bg-[#050E17] px-3 sm:px-8 h-12 sm:h-14 pb-[env(safe-area-inset-bottom)] flex items-center justify-between gap-2 sm:gap-4 shrink-0">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={pageIndex === 0}
              onClick={() => goToPage(pageIndex - 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#D4AF6A]/45 text-xs text-[#F5EFE6] hover:border-[#D4AF6A] disabled:opacity-35 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#D4AF6A]" />
              <span className="hidden sm:inline">Önceki</span>
            </button>

            <button
              type="button"
              onClick={onBackToPoster}
              className="text-xs text-[#F5EFE6]/70 hover:text-[#D4AF6A] transition-colors cursor-pointer hidden sm:inline"
            >
              Afiş
            </button>
          </div>

          {/* Sayfa Göstergesi */}
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
            {PAGES.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => goToPage(idx)}
                className={`text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  pageIndex === idx
                    ? 'text-[#D4AF6A] font-semibold underline underline-offset-4'
                    : 'text-[#F5EFE6]/55 hover:text-[#F5EFE6]'
                }`}
              >
                <span className="font-mono tabular-nums mr-1">0{idx + 1}</span>
                <span className="hidden md:inline">{p.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <OfflineIndicator />
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1 text-xs text-[#D4AF6A]/85 hover:text-[#D4AF6A] cursor-pointer"
              title="Yönetici Paneli"
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Yönetici</span>
            </button>

            <button
              type="button"
              disabled={pageIndex === PAGES.length - 1}
              onClick={() => goToPage(pageIndex + 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] disabled:opacity-35 cursor-pointer"
            >
              <span className="hidden sm:inline">Sonraki</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </footer>
      )}

      {/* Medya Lightbox Modalı */}
      <MediaModal item={activeSelectedMedia} onClose={() => setSelectedMedia(null)} />

      {/* Sanatçı Detay Modalı */}
      {activeSelectedMusician && (
        <div
          className="fixed inset-0 z-50 bg-[#040B12]/90 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedMusician(null)}
        >
          <div
            className="max-w-md w-full border border-[#D4AF6A]/65 bg-[#081726] p-7 text-center relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedMusician(null)}
              aria-label="Kapat"
              className="absolute top-4 right-4 p-1.5 text-[#F5EFE6]/75 hover:text-[#D4AF6A] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-full border-2 border-[#D4AF6A] p-0.5 mx-auto mb-4 shadow-xl">
              <MusicianAvatar musician={activeSelectedMusician} />
            </div>
            <h3 className="font-display text-xl text-[#D4AF6A]">{activeSelectedMusician.name}</h3>
            <p className="text-xs tracking-[0.18em] uppercase text-[#F5EFE6]/85 mt-1">
              {activeSelectedMusician.instrument}
            </p>
            <ArtDecoDivider className="my-4 max-w-[140px] mx-auto" />
            <p className="text-sm text-[#F5EFE6]/85 leading-relaxed">{activeSelectedMusician.bio}</p>
          </div>
        </div>
      )}

      {/* Müzik Grubu Detay Modalı & Gruba Özel Etkinlik Video/Fotoğrafları */}
      {activeSelectedGroup && (
        <div
          className="fixed inset-0 z-50 bg-[#040B12]/90 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedGroup(null)}
        >
          <div
            className="max-w-2xl w-full max-h-[90dvh] overflow-y-auto border border-[#D4AF6A]/65 bg-[#081726] relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedGroup(null)}
              aria-label="Kapat"
              className="sticky top-3 float-right mr-3 mt-3 z-20 p-1.5 bg-[#06111B]/85 border border-[#D4AF6A]/50 text-[#F5EFE6] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="h-48 sm:h-56 w-full">
              <GroupPhoto group={activeSelectedGroup} />
            </div>
            <div className="p-5 sm:p-6 space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs tracking-[0.18em] uppercase text-[#D4AF6A]">
                  {activeSelectedGroup.formationType} · {activeSelectedGroup.duration}
                </p>
                <h3 className="font-display text-2xl text-[#F5EFE6]">{activeSelectedGroup.name}</h3>
                <p className="text-xs text-[#D4AF6A]">{activeSelectedGroup.instruments}</p>
                <p className="text-sm text-[#F5EFE6]/85 leading-relaxed">
                  {activeSelectedGroup.description}
                </p>
                <p className="text-xs text-[#F5EFE6]/70">
                  Uygun Etkinlikler: {activeSelectedGroup.idealFor}
                </p>
              </div>

              {/* Gruba Ait Etkinlik Video & Fotoğrafları (Özel Kapak + Drive Yönlendirmesi) */}
              <div className="border-t border-[#D4AF6A]/25 pt-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-display text-lg text-[#D4AF6A]">
                    Etkinlik Videoları ve Fotoğrafları ({selectedGroupMedia.length})
                  </h4>
                  <span className="text-[11px] text-[#F5EFE6]/65">
                    İzlemek / Açmak için karta tıklayın
                  </span>
                </div>

                {selectedGroupMedia.length === 0 ? (
                  <p className="text-xs text-[#F5EFE6]/60 py-2">
                    Bu grup için henüz etkinlik videosu veya fotoğrafı eklenmemiş. Yönetici
                    panelindeki &ldquo;Müzik Grupları&rdquo; bölümünden Google Drive bağlantısı ve
                    kapak fotoğrafı ekleyebilirsiniz.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {selectedGroupMedia.map((item) => {
                      const parsed = parseMediaUrl(item.url);
                      const isExternalDrive = parsed.sourceType === 'drive' || item.mediaType === 'video';
                      return isExternalDrive ? (
                        <a
                          key={item.id}
                          href={parsed.openUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => onMediaPlay()}
                          className="group border border-[#D4AF6A]/40 bg-[#06111B] overflow-hidden hover:border-[#D4AF6A] transition-colors flex flex-col"
                        >
                          <div className="relative aspect-video w-full overflow-hidden bg-[#040B12]">
                            <MediaCardThumbnail item={item} />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#06111B]/80 via-transparent to-transparent" />
                            {item.mediaType === 'video' && (
                              <span className="absolute inset-0 flex items-center justify-center">
                                <span className="w-11 h-11 rounded-full border border-[#D4AF6A] bg-[#06111B]/85 flex items-center justify-center text-[#D4AF6A] group-hover:scale-110 transition-transform">
                                  <Play className="w-5 h-5 translate-x-0.5" fill="currentColor" />
                                </span>
                              </span>
                            )}
                            <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 bg-[#06111B]/85 border border-[#D4AF6A]/50 text-[10px] text-[#D4AF6A]">
                              <ExternalLink className="w-2.5 h-2.5" />
                              <span>{parsed.sourceType === 'drive' ? "Drive'da Aç" : 'İzle'}</span>
                            </span>
                          </div>
                          <div className="p-3 space-y-1">
                            <p className="font-display text-sm text-[#F5EFE6] group-hover:text-[#D4AF6A] line-clamp-1">
                              {item.title}
                            </p>
                            {item.description && (
                              <p className="text-[11px] text-[#F5EFE6]/70 line-clamp-2">
                                {item.description}
                              </p>
                            )}
                          </div>
                        </a>
                      ) : (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSelectedGroup(null);
                            handleOpenMedia(item);
                          }}
                          className="group border border-[#D4AF6A]/40 bg-[#06111B] overflow-hidden hover:border-[#D4AF6A] transition-colors flex flex-col text-left cursor-pointer"
                        >
                          <div className="relative aspect-video w-full overflow-hidden bg-[#040B12]">
                            <MediaCardThumbnail item={item} />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#06111B]/75 via-transparent to-transparent" />
                          </div>
                          <div className="p-3 space-y-1">
                            <p className="font-display text-sm text-[#F5EFE6] group-hover:text-[#D4AF6A] line-clamp-1">
                              {item.title}
                            </p>
                            {item.description && (
                              <p className="text-[11px] text-[#F5EFE6]/70 line-clamp-2">
                                {item.description}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => handleBookWithGroup(activeSelectedGroup.name)}
                  className="w-full py-2.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] cursor-pointer"
                >
                  Bu Grupla Teklif &amp; Takvim Talebi Oluştur
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
