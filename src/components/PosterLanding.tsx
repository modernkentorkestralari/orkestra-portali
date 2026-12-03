import React, { useEffect, useState } from 'react';
import { ArrowRight, Lock, Mail, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { CatalogProfile } from '../types/catalog';
import { getPhotoCandidateUrls, parseMediaUrl } from '../utils/mediaUtils';
import { ArtDecoDivider } from './ArtDecoFrame';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';

interface PosterLandingProps {
  profile: CatalogProfile;
  onEnterPortal: (source: 'poster' | 'direct') => void;
  onOpenAdmin: () => void;
}

export function PosterLanding({
  profile,
  onEnterPortal,
  onOpenAdmin,
}: PosterLandingProps) {
  const [posterAttempt, setPosterAttempt] = useState(0);
  const [logoAttempt, setLogoAttempt] = useState(0);
  const rawPosterUrl = profile.posterImageUrl || '/assets/catalog/stage-ballroom.jpg';
  const parsedPoster = parseMediaUrl(rawPosterUrl);
  const posterCandidates = getPhotoCandidateUrls(rawPosterUrl);
  const posterImgFailed = posterAttempt >= posterCandidates.length;
  const resolvedPosterImage =
    posterCandidates[posterAttempt] || '/assets/catalog/stage-ballroom.jpg';

  const logoCandidates = profile.logoUrl ? getPhotoCandidateUrls(profile.logoUrl) : [];
  const logoImgFailed = logoAttempt >= logoCandidates.length;
  const resolvedLogoUrl = logoCandidates[logoAttempt] || '';

  useEffect(() => {
    setPosterAttempt(0);
  }, [profile.posterImageUrl]);

  useEffect(() => {
    setLogoAttempt(0);
  }, [profile.logoUrl]);

  return (
    <div className="h-[100dvh] overflow-hidden bg-[#06111B] text-[#F5EFE6] flex flex-col justify-between">
      <main className="flex-1 min-h-0 flex items-center justify-center px-3 py-2.5 sm:px-6 sm:py-4 lg:px-8 overflow-hidden">
        <div className="max-w-6xl w-full h-full lg:h-auto grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-12 items-center">
          {/* Sol / Merkez (Mobilde Tam Ekran): Dinamik ve Düzenlenebilir Art Deco Afiş */}
          <div className="lg:col-span-6 h-full lg:h-auto min-h-0 flex items-center justify-center">
            <motion.button
              type="button"
              initial={{ opacity: 0, rotateY: -8, scale: 0.97 }}
              animate={{ opacity: 1, rotateY: 0, scale: 1 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => onEnterPortal('poster')}
              aria-label="Modern Kent Orkestrası dijital kataloğuna ve portala giriş yapmak için afişe tıklayın"
              className="group relative w-full max-w-[390px] sm:max-w-[420px] h-full max-h-[680px] lg:h-auto lg:aspect-[1654/2340] lg:max-h-[82vh] overflow-hidden border border-[#D4AF6A]/70 bg-[#06111B] shadow-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D4AF6A] transition-transform duration-300 hover:-translate-y-1 cursor-pointer flex flex-col text-center"
            >
              {/* İç Art Deco Çift Çerçeve */}
              <div
                className="pointer-events-none absolute inset-2 sm:inset-2.5 border border-[#D4AF6A]/45 z-20"
                aria-hidden="true"
              />

              {/* Üst Yarı: Düzenlenebilir Afiş Fotoğrafı */}
              <div className="relative h-[44%] sm:h-[47%] w-full overflow-hidden bg-[#0A1C2D] shrink-0">
                {!posterImgFailed ? (
                  <img
                    src={resolvedPosterImage}
                    alt={`${profile.title} — Afiş Görseli`}
                    referrerPolicy="no-referrer"
                    onError={() => setPosterAttempt((prev) => prev + 1)}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : parsedPoster.sourceType === 'drive' && parsedPoster.embedUrl ? (
                  <iframe
                    src={parsedPoster.embedUrl}
                    title={`${profile.title} — Afiş Önizleme`}
                    className="w-full h-full border-0 pointer-events-none"
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-b from-[#13293F] to-[#06111B] flex items-center justify-center p-6">
                    <span className="font-display text-xl text-[#D4AF6A]">{profile.title}</span>
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 h-14 sm:h-16 bg-gradient-to-t from-[#06111B] to-transparent" />
              </div>

              {/* Alt Yarı: Logo Yazının Üstünde + Düzenlenebilir Afiş Bilgileri */}
              <div className="relative z-10 flex-1 min-h-0 px-5 sm:px-6 pb-4 sm:pb-6 pt-1 sm:pt-2 flex flex-col items-center justify-between gap-1.5 sm:gap-2">
                <div className="space-y-1 sm:space-y-1.5 flex flex-col items-center w-full">
                  {resolvedLogoUrl && !logoImgFailed && (
                    <div className="w-full flex justify-center mb-0.5">
                      <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-full overflow-hidden border border-[#D4AF6A]/65 bg-[#06111B] flex items-center justify-center shrink-0 shadow-md">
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
                  <p className="text-[9px] sm:text-[10px] tracking-[0.22em] uppercase text-[#D4AF6A] line-clamp-1">
                    {profile.subtitle}
                  </p>
                  <h2 className="font-display text-lg sm:text-2xl text-[#F5EFE6] tracking-wide leading-tight">
                    {profile.title}
                  </h2>
                </div>

                <div className="space-y-1.5 sm:space-y-2 max-w-[300px]">
                  <p className="font-display text-base sm:text-xl text-[#D4AF6A] leading-snug line-clamp-2">
                    {profile.posterTitle}
                  </p>
                  <div className="w-16 sm:w-20 h-px bg-[#D4AF6A]/55 mx-auto" aria-hidden="true" />
                  <p className="text-[11px] sm:text-xs text-[#F5EFE6]/85 leading-relaxed line-clamp-3">
                    {profile.posterDescription}
                  </p>
                </div>

                <div className="w-full pt-1 flex items-center justify-center">
                  <span className="inline-flex items-center gap-2 px-5 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold tracking-wide transition-colors group-hover:bg-[#E5C585]">
                    <span>{profile.posterCtaText || 'Portala Giriş Yap'}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </div>
            </motion.button>
          </div>

          {/* Sağ Kolon (Masaüstü): Davetiye Özeti ve Doğrudan Giriş */}
          <div className="hidden lg:block lg:col-span-6 space-y-6 text-left">
            {resolvedLogoUrl && !logoImgFailed && (
              <div className="w-full flex justify-center">
                <div className="w-16 h-16 rounded-full overflow-hidden border border-[#D4AF6A]/65 bg-[#06111B] flex items-center justify-center shrink-0 shadow-md">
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
            <p className="text-xs tracking-[0.22em] uppercase text-[#D4AF6A]">
              {profile.subtitle}
            </p>
            <h1 className="font-display text-5xl text-[#F5EFE6] tracking-wide leading-[1.12] text-balance">
              {profile.title}
            </h1>
            <ArtDecoDivider className="max-w-xs" />
            <div className="space-y-3 max-w-xl">
              <h2 className="font-display text-2xl text-[#D4AF6A]">
                {profile.posterTitle}
              </h2>
              <p className="text-base text-[#F5EFE6]/85 leading-relaxed">
                {profile.posterDescription}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onEnterPortal('poster')}
                className="inline-flex items-center gap-3 px-7 py-3.5 bg-[#D4AF6A] text-[#06111B] font-semibold text-sm tracking-wide hover:bg-[#E5C585] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{profile.posterCtaText || 'Portala Giriş Yap'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <a
                href={`mailto:${profile.contactEmail}?subject=${encodeURIComponent(
                  `${profile.title} — Etkinlik ve İş Birliği Talebi`
                )}`}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 border border-[#D4AF6A]/60 text-[#F5EFE6] text-sm font-medium hover:border-[#D4AF6A] hover:bg-[#D4AF6A]/10 transition-colors whitespace-nowrap shrink-0"
              >
                <Mail className="w-4 h-4 text-[#D4AF6A]" />
                <span>Doğrudan Mail Gönder</span>
              </a>
            </div>

            <div className="pt-4 border-t border-[#D4AF6A]/20 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#F5EFE6]/65">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF6A]" />
                Duo, Trio, Quartet &amp; Tam Kadro
              </span>
              <span aria-hidden="true">·</span>
              <span>Dergi Geçişli Dijital Katalog</span>
              <span aria-hidden="true">·</span>
              <span>Etkinlik Takvimi Otomasyonu</span>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#D4AF6A]/15 px-4 sm:px-6 py-2.5 sm:py-3.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shrink-0">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 text-xs text-[#F5EFE6]/70">
          <a
            href={`mailto:${profile.contactEmail}?subject=${encodeURIComponent(
              `${profile.title} — Etkinlik ve İş Birliği Talebi`
            )}`}
            className="inline-flex items-center gap-1.5 hover:text-[#D4AF6A] transition-colors truncate min-w-0"
          >
            <Mail className="w-3.5 h-3.5 text-[#D4AF6A] shrink-0" />
            <span className="truncate">{profile.contactEmail}</span>
          </a>
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton compact label="Uygulamayı Yükle" />
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 text-[#D4AF6A]/85 hover:text-[#D4AF6A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Yönetici</span>
            </button>
          </div>
        </div>
      </footer>
      <OfflineIndicator />
    </div>
  );
}
