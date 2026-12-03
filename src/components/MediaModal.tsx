import React, { useEffect, useState } from 'react';
import { ExternalLink, ImageIcon, X } from 'lucide-react';
import { MediaItem } from '../types/catalog';
import { getDisplayPhotoUrl, parseMediaUrl } from '../utils/mediaUtils';

interface MediaModalProps {
  item: MediaItem | null;
  onClose: () => void;
}

export function MediaModal({ item, onClose }: MediaModalProps) {
  const [imgStage, setImgStage] = useState<'primary' | 'cover' | 'failed'>('primary');

  useEffect(() => {
    setImgStage('primary');
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [item, onClose]);

  if (!item) return null;

  const parsed = parseMediaUrl(item.url);
  const customCover = getDisplayPhotoUrl(item.coverUrl || '');
  const primaryPhotoSrc = parsed.thumbnailUrl || item.url || customCover;
  const currentPhotoSrc =
    imgStage === 'primary'
      ? primaryPhotoSrc
      : imgStage === 'cover' && customCover && customCover !== primaryPhotoSrc
      ? customCover
      : '';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#040B12]/92 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl border border-[#D4AF6A]/60 bg-[#081726] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#D4AF6A]/25">
          <div className="min-w-0">
            <p className="text-xs text-[#D4AF6A] tracking-wide truncate">
              {item.conceptTag || 'Performans Arşivi'}
              <span className="mx-2 text-[#D4AF6A]/50" aria-hidden="true">·</span>
              <span>{item.mediaType === 'video' ? 'Video' : 'Fotoğraf'}</span>
              {parsed.sourceType === 'drive' && (
                <>
                  <span className="mx-2 text-[#D4AF6A]/50" aria-hidden="true">·</span>
                  <span>Google Drive</span>
                </>
              )}
            </p>
            <h3 className="font-display text-lg sm:text-xl text-[#F5EFE6] truncate mt-0.5">
              {item.title}
            </h3>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <a
              href={parsed.openUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#D4AF6A]/50 text-xs font-medium text-[#D4AF6A] hover:bg-[#D4AF6A]/10 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{parsed.sourceType === 'drive' ? "Drive'da Aç" : 'Kaynağı Aç'}</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="p-2 border border-[#D4AF6A]/40 text-[#F5EFE6] hover:bg-[#D4AF6A] hover:text-[#06111B] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="bg-[#040B12] flex items-center justify-center min-h-[280px] sm:min-h-[460px]">
          {item.mediaType === 'video' ? (
            parsed.sourceType === 'drive' || parsed.sourceType === 'youtube' ? (
              <iframe
                src={parsed.embedUrl || parsed.openUrl}
                title={item.title}
                className="w-full aspect-video max-h-[70vh]"
                allow="autoplay; fullscreen; encrypted-media"
                allowFullScreen
              />
            ) : (
              <video
                src={item.url}
                controls
                autoPlay
                playsInline
                className="w-full max-h-[70vh] object-contain"
              />
            )
          ) : parsed.isDriveFolder ? (
            <iframe
              src={parsed.embedUrl || parsed.openUrl}
              title={item.title}
              className="w-full h-[65vh] bg-white"
            />
          ) : currentPhotoSrc ? (
            <img
              src={currentPhotoSrc}
              alt={item.title}
              referrerPolicy="no-referrer"
              onError={() => {
                if (imgStage === 'primary' && customCover && customCover !== primaryPhotoSrc) {
                  setImgStage('cover');
                } else {
                  setImgStage('failed');
                }
              }}
              className="w-full max-h-[72vh] object-contain"
            />
          ) : parsed.sourceType === 'drive' && parsed.embedUrl ? (
            <iframe
              src={parsed.embedUrl}
              title={item.title}
              className="w-full aspect-video max-h-[70vh]"
              allowFullScreen
            />
          ) : (
            <div className="p-12 text-center space-y-3">
              <ImageIcon className="w-10 h-10 text-[#D4AF6A] mx-auto" />
              <p className="text-sm text-[#F5EFE6]/80">
                Önizleme yüklenemedi. İçeriği doğrudan bağlantıda görüntüleyebilirsiniz.
              </p>
              <a
                href={parsed.openUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Bağlantıyı Aç</span>
              </a>
            </div>
          )}
        </div>

        {item.description && (
          <div className="px-5 py-4 border-t border-[#D4AF6A]/20 text-sm text-[#F5EFE6]/80 leading-relaxed">
            {item.description}
          </div>
        )}
      </div>
    </div>
  );
}
