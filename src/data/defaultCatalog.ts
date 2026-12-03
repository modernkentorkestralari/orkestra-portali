import {
  ADMIN_EMAIL,
  CalendarEvent,
  CatalogProfile,
  MediaItem,
  MusicalConcept,
  MusicGroup,
  Musician,
} from '../types/catalog';

export const DEFAULT_CATALOG_PROFILE: CatalogProfile = {
  title: 'MODERN KENT ORKESTRASI',
  subtitle: 'Kurumsal Tanıtım Kataloğu',
  logoUrl: '',
  coverImageUrl: '/assets/catalog/stage-conductor.jpg',
  coverImageUrls: ['/assets/catalog/stage-conductor.jpg'],
  posterTitle: 'İlginiz için teşekkür ederiz',
  posterDescription:
    'Orkestramızla iletişime geçmek veya katalog bağlantısı üzerinden içeriklere erişmek için sizi bekliyoruz.',
  posterImageUrl: '/assets/catalog/stage-ballroom.jpg',
  posterCtaText: 'Portala Giriş Yap',
  visionTitle: 'Vizyon',
  visionText:
    'Lüks otel davetlerinden uluslararası kurumsal galalara uzanan seçkin etkinliklerde, sahne estetiğini yüksek müzikal disiplinle buluşturarak her organizasyona özgün ve unutulmaz bir atmosfer kazandırmak.',
  missionTitle: 'Misyon',
  missionText:
    'Akustik zarafetten dinamik dans repertuvarına kadar her davetin konseptine göre özel kurgulanan canlı performanslar sunmak; kusursuz ses dengesi, zarif sahne duruşu ve profesyonel organizasyon uyumuyla otel ve marka iş ortaklarımıza güvenilir sahne deneyimi sağlamak.',
  contactEmail: ADMIN_EMAIL,
  contactPhone: '+90 500 000 00 00',
  contactPersonName: '',
  contactPhone2: '',
  contactPersonName2: '',
  contactLink: 'https://drive.google.com',
  contactHeadline: 'Etkinlik, davet ve iş birlikleri için bizimle iletişime geçebilirsiniz.',
};

export const DEFAULT_GROUPS: MusicGroup[] = [
  {
    id: 'group-duo',
    name: 'Akustik Lounge Duo',
    formationType: 'Duo (2 Kişi)',
    instruments: 'Piyano · Saksafon veya Vokal · Gitar',
    idealFor: 'Karşılama Kokteyli, VIP Yemek, Lobi & Teras',
    duration: '2 × 45 Dakika',
    description:
      'Sohbeti bastırmayan zarif akustik dengesiyle butik otel lobileri, gün batımı terasları ve VIP protokol yemekleri için tasarlanmış ikili kurulum.',
    photoUrl: '/assets/catalog/stage-piano-cello.jpg',
    sortOrder: 1,
  },
  {
    id: 'group-trio',
    name: 'Caz & Bossa Trio',
    formationType: 'Trio (3 Kişi)',
    instruments: 'Piyano · Kontrbas · Saksafon / Vokal',
    idealFor: 'Kokteyl Resepsiyonu, Marka Lansmanı, Akşam Yemeği',
    duration: '2 × 50 Dakika',
    description:
      'Bossa nova, smooth jazz ve akustik Fransız şansonlarıyla otel davetlerinin başlangıç saatlerine sofistike ritim ve sıcaklık katan üçlü performans.',
    photoUrl: '/assets/catalog/stage-instruments.jpg',
    sortOrder: 2,
  },
  {
    id: 'group-quartet',
    name: 'Gala & Swing Quartet',
    formationType: 'Quartet (4 Kişi)',
    instruments: 'Vokal · Piyano · Bas Gitar · Davul / Saksafon',
    idealFor: 'Gala Yemeği, Ödül Töreni, Özel Davetler',
    duration: '3 × 45 Dakika',
    description:
      'Yemek müziğinden dans temposuna kademeli geçiş yapabilen, yüksek sahne enerjisi ve geniş repertuvar esnekliğine sahip dörtlü kadro.',
    photoUrl: '/assets/catalog/stage-ensemble.jpg',
    sortOrder: 3,
  },
  {
    id: 'group-orchestra',
    name: 'Modern Kent Büyük Orkestra',
    formationType: 'Tam Kadro (8 Kişi)',
    instruments: 'Vokal, Piyano, Gitar, Bas, Davul, Saksafon, Klarnet, Trompet',
    idealFor: 'Balo Salonu Galası, Yılbaşı, Büyük Kurumsal Kongre',
    duration: 'Tam Gece Akışı (3 – 4 Saat)',
    description:
      'Üflemeli brass bölümü ve güçlü ritim grubuyla balo salonu galalarını unutulmaz bir konser atmosferine dönüştüren amiral gemisi orkestramız.',
    photoUrl: '/assets/catalog/stage-ballroom.jpg',
    sortOrder: 4,
  },
];

export const DEFAULT_MUSICIANS: Musician[] = [
  {
    id: 'musician-1',
    name: 'AD SOYAD',
    instrument: 'VOKAL',
    bio: 'Kısa özgeçmiş buraya yazılacaktır. Gala, caz standartları ve çok dilli sahne repertuvarında solist.',
    photoUrl: '',
    sortOrder: 1,
  },
  {
    id: 'musician-2',
    name: 'AD SOYAD',
    instrument: 'PİYANO',
    bio: 'Kısa özgeçmiş buraya yazılacaktır. Müzik direktörü, aranjör ve akustik kokteyl performansları.',
    photoUrl: '',
    sortOrder: 2,
  },
  {
    id: 'musician-3',
    name: 'AD SOYAD',
    instrument: 'GİTAR',
    bio: 'Kısa özgeçmiş buraya yazılacaktır. Caz, bossa nova, soul ve modern sahne düzenlemeleri.',
    photoUrl: '',
    sortOrder: 3,
  },
  {
    id: 'musician-4',
    name: 'AD SOYAD',
    instrument: 'BAS GİTAR',
    bio: 'Kısa özgeçmiş buraya yazılacaktır. Kontrbas ve elektrik bas ile ritmik temel ve groove yönetimi.',
    photoUrl: '',
    sortOrder: 4,
  },
  {
    id: 'musician-5',
    name: 'AD SOYAD',
    instrument: 'DAVUL',
    bio: 'Kısa özgeçmiş buraya yazılacaktır. Akustik salon dinamiklerine uyumlu hassas ritim ve perküsyon.',
    photoUrl: '',
    sortOrder: 5,
  },
  {
    id: 'musician-6',
    name: 'AD SOYAD',
    instrument: 'SAKSAFON',
    bio: 'Kısa özgeçmiş buraya yazılacaktır. Gün batımı kokteyli ve gala sololarında alto & tenor saksafon.',
    photoUrl: '',
    sortOrder: 6,
  },
  {
    id: 'musician-7',
    name: 'AD SOYAD',
    instrument: 'KLARNET',
    bio: 'Kısa özgeçmiş buraya yazılacaktır. Klasik, Balkan ve Akdeniz esintili özel konsept geçişleri.',
    photoUrl: '',
    sortOrder: 7,
  },
  {
    id: 'musician-8',
    name: 'AD SOYAD',
    instrument: 'TROMPET',
    bio: 'Kısa özgeçmiş buraya yazılacaktır. Brass bölümü lideri, funk ve büyük orkestra enerjisi.',
    photoUrl: '',
    sortOrder: 8,
  },
];

export const DEFAULT_CONCEPTS: MusicalConcept[] = [
  {
    id: 'concept-1',
    timeSlot: '19:00 – 20:30',
    title: 'Gün Batımı & Karşılama Kokteyli',
    category: 'Kokteyl & Lounge',
    ensembleSize: 'Duo / Trio · Piyano, Saksafon, Kontrbas',
    description:
      'Misafirlerin otele veya davet terasına ilk adım attığı saatlerde sohbeti bastırmayan, sıcak ve sofistike bir akustik zemin oluşturur.',
    sampleWorks: 'Bossa Nova standartları, Smooth Jazz, Akustik French Chansons',
    sortOrder: 1,
  },
  {
    id: 'concept-2',
    timeSlot: '20:30 – 22:15',
    title: 'Gala Yemeği & Balo Salonu',
    category: 'Gala & Yemek',
    ensembleSize: 'Quartet / Quintet · Vokal, Piyano, Gitar, Bas, Davul',
    description:
      'Yemek servisi ve protokol konuşmalarıyla senkronize ilerleyen, zamansız klasiklerden modern caz yorumlarına uzanan zarif akşam sahnesi.',
    sampleWorks: 'Sinatra & Nat King Cole seçkisi, Klasik Cross-Over, İtalyan & Latin baladlar',
    sortOrder: 2,
  },
  {
    id: 'concept-3',
    timeSlot: '22:15 – 00:00',
    title: 'Ana Sahne & Yüksek Enerjili Dans',
    category: 'Ana Sahne & Dans',
    ensembleSize: 'Tam Kadro · 8 Kişilik Büyük Orkestra',
    description:
      'Üflemeli grubunun (Saksafon, Trompet, Klarnet) dahil olduğu tam kadro ile balo salonunu veya sahil sahnesini harekete geçiren yüksek tempolu bölüm.',
    sampleWorks: 'Soul, Funk, Disco klasikleri, Türkçe & Yabancı Pop Hit seçkileri',
    sortOrder: 3,
  },
  {
    id: 'concept-4',
    timeSlot: '00:00 – 01:30',
    title: 'After-Party & Canlı Enstrüman Performansı',
    category: 'After-Party',
    ensembleSize: 'Hibrit Set · Saksafon, Perküsyon & Elektronik Altyapı',
    description:
      'Gecenin ilerleyen saatlerinde tempoyu koruyan, dinamik saksafon doğaçlamaları ve ritmik geçişlerle otel lounge veya club alanına taşınan final akışı.',
    sampleWorks: 'Deep House Live Sax, Nu-Disco, Ritim & Brass doğaçlamaları',
    sortOrder: 4,
  },
];

export const DEFAULT_MEDIA: MediaItem[] = [
  {
    id: 'media-1',
    title: 'Gala Salonu Tam Kadro Sahne Atmosferi',
    mediaType: 'photo',
    sourceType: 'direct',
    url: '/assets/catalog/stage-ballroom.jpg',
    driveFileId: '',
    coverUrl: '/assets/catalog/stage-ballroom.jpg',
    groupId: 'group-orchestra',
    conceptTag: 'Ana Sahne & Dans',
    description:
      'Balo salonu gala kurulumunda avizeler altında tam kadro orkestra sahne yerleşimi. Yönetici panelinden kendi Google Drive fotoğraf ve videolarınızı ekleyebilirsiniz.',
    sortOrder: 1,
  },
  {
    id: 'media-2',
    title: 'Senfonik & Büyük Orkestra Sahne Düzeni',
    mediaType: 'photo',
    sourceType: 'direct',
    url: '/assets/catalog/stage-conductor.jpg',
    driveFileId: '',
    coverUrl: '/assets/catalog/stage-conductor.jpg',
    groupId: 'group-quartet',
    conceptTag: 'Gala & Yemek',
    description:
      'Protokol davetleri ve kurumsal ödül törenleri için geniş sahne orkestra düzeni.',
    sortOrder: 2,
  },
  {
    id: 'media-3',
    title: 'Akustik Enstrüman & Kokteyl Kurulumu',
    mediaType: 'photo',
    sourceType: 'direct',
    url: '/assets/catalog/stage-instruments.jpg',
    driveFileId: '',
    coverUrl: '/assets/catalog/stage-instruments.jpg',
    groupId: 'group-trio',
    conceptTag: 'Kokteyl & Lounge',
    description:
      'Kuyruklu piyano, kontrbas, davul ve saksafon ile gün batımı lounge sahnesi.',
    sortOrder: 3,
  },
];

function getRelativeIsoDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const DEFAULT_CALENDAR_EVENTS: CalendarEvent[] = [
  {
    id: 'cal-1',
    eventDate: getRelativeIsoDate(5),
    title: 'Gala Gecesi Rezervasyonu',
    groupName: 'Modern Kent Büyük Orkestra',
    timeSlot: '20:00 – 00:00',
    status: 'booked',
    notes: 'Tam kadro sahne kurulumu onaylandı.',
  },
  {
    id: 'cal-2',
    eventDate: getRelativeIsoDate(12),
    title: 'Otel Kokteyl Opsiyonu',
    groupName: 'Caz & Bossa Trio',
    timeSlot: '19:00 – 21:30',
    status: 'option',
    notes: 'Ön görüşme aşamasında opsiyonlu tarih.',
  },
];
