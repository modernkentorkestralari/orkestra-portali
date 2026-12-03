export interface CatalogProfile {
  title: string;
  subtitle: string;
  logoUrl: string;
  coverImageUrl: string;
  coverImageUrls: string[];
  posterTitle: string;
  posterDescription: string;
  posterImageUrl: string;
  posterCtaText: string;
  visionTitle: string;
  visionText: string;
  missionTitle: string;
  missionText: string;
  contactEmail: string;
  contactPhone: string;
  contactPersonName: string;
  contactPhone2: string;
  contactPersonName2: string;
  contactLink: string;
  contactHeadline: string;
  updatedAt?: unknown;
}

export interface CoverSlide {
  id: string;
  url: string;
  sortOrder: number;
  updatedAt?: unknown;
}

export interface MusicGroup {
  id: string;
  name: string;
  formationType: string;
  instruments: string;
  idealFor: string;
  duration: string;
  description: string;
  photoUrl: string;
  sortOrder: number;
  updatedAt?: unknown;
}

export interface Musician {
  id: string;
  name: string;
  instrument: string;
  bio: string;
  photoUrl: string;
  sortOrder: number;
  updatedAt?: unknown;
}

export interface MusicalConcept {
  id: string;
  timeSlot: string;
  title: string;
  category: string;
  ensembleSize: string;
  description: string;
  sampleWorks: string;
  sortOrder: number;
  updatedAt?: unknown;
}

export type MediaType = 'video' | 'photo';
export type MediaSourceType = 'drive' | 'youtube' | 'direct';

export interface MediaItem {
  id: string;
  title: string;
  mediaType: MediaType;
  sourceType: MediaSourceType;
  url: string;
  driveFileId: string;
  coverUrl: string;
  groupId: string;
  conceptTag: string;
  description: string;
  sortOrder: number;
  createdAt?: unknown;
}

export type CalendarStatus = 'booked' | 'option' | 'available';

export interface CalendarEvent {
  id: string;
  eventDate: string; // YYYY-MM-DD
  title: string;
  groupName: string;
  timeSlot: string;
  status: CalendarStatus;
  notes: string;
  createdAt?: unknown;
}

export interface HotelContact {
  id: string;
  hotelName: string;
  email: string;
  contactPerson: string;
  city: string;
  createdAt?: unknown;
}

export interface PortalAnalytics {
  totalClicks: number;
  posterClicks: number;
  mediaClicks: number;
  lastVisitedAt?: unknown;
}

export interface VisitEvent {
  id: string;
  source: 'poster' | 'direct' | 'media';
  deviceType: 'mobile' | 'desktop';
  createdAt?: unknown;
}

export type InquiryStatus = 'new' | 'reviewed' | 'archived';

export interface HotelInquiry {
  id: string;
  hotelName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  eventDate: string;
  conceptTitle: string;
  message: string;
  status: InquiryStatus;
  createdAt?: unknown;
}

export const FIELD_LIMITS = {
  title: 120,
  subtitle: 160,
  logoUrl: 200000,
  coverImageUrl: 250000,
  coverSlideUrl: 220000,
  coverImageUrlsMaxCount: 6,
  coverImageSlideMaxLength: 250000,
  posterTitle: 160,
  posterDescription: 500,
  posterImageUrl: 250000,
  posterCtaText: 80,
  visionTitle: 80,
  visionText: 2000,
  missionTitle: 80,
  missionText: 2000,
  email: 160,
  phone: 60,
  link: 500,
  contactHeadline: 240,
  groupName: 120,
  formationType: 60,
  instruments: 200,
  idealFor: 200,
  duration: 80,
  groupDescription: 1000,
  musicianName: 100,
  instrument: 60,
  musicianBio: 600,
  photoUrl: 200000,
  timeSlot: 60,
  conceptTitle: 140,
  category: 80,
  ensembleSize: 100,
  conceptDescription: 1200,
  sampleWorks: 600,
  mediaTitle: 160,
  mediaUrl: 1500,
  driveFileId: 200,
  coverUrl: 200000,
  groupId: 128,
  conceptTag: 80,
  mediaDescription: 600,
  calendarDate: 20,
  calendarTitle: 140,
  calendarNotes: 400,
  city: 80,
  hotelName: 160,
  contactName: 120,
  eventDate: 40,
  inquiryMessage: 2000,
} as const;

export const ADMIN_EMAIL = 'modernkentorkestrasi@gmail.com';
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const STAGE_IMAGE_PRESETS = [
  { label: 'Balo Salonu & Avizeler (Afiş)', url: '/assets/catalog/stage-ballroom.jpg' },
  { label: 'Orkestra Şefi ve Tam Kadro', url: '/assets/catalog/stage-conductor.jpg' },
  { label: 'Keman & Sahne Işıkları', url: '/assets/catalog/stage-violin.jpg' },
  { label: 'Kuyruklu Piyano & Saksafon', url: '/assets/catalog/stage-instruments.jpg' },
  { label: 'Piyano & Çello Gala', url: '/assets/catalog/stage-piano-cello.jpg' },
  { label: 'Canlı Sahne Silüet', url: '/assets/catalog/stage-ensemble.jpg' },
];
