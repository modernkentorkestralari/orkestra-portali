import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PWAInstallButtonProps {
  compact?: boolean;
  label?: string;
}

export function PWAInstallButton({
  compact = false,
  label = 'Uygulamayı Yükle',
}: PWAInstallButtonProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) {
      setIsInstalled(true);
      return;
    }

    const ua = window.navigator.userAgent;
    setIsIos(/iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (isInstalled || (!deferredPrompt && !isIos)) {
    return null;
  }

  const handleInstall = async () => {
    if (isIos) {
      setShowIosGuide(true);
      return;
    }
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleInstall()}
        title="Telefona Uygulama Olarak Yükle"
        className={
          compact
            ? 'inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#D4AF6A]/45 text-[11px] text-[#D4AF6A] hover:bg-[#D4AF6A]/10 transition-colors cursor-pointer whitespace-nowrap shrink-0'
            : 'inline-flex items-center gap-2 px-4 py-2 border border-[#D4AF6A]/60 bg-[#081726] text-xs font-medium text-[#D4AF6A] hover:bg-[#D4AF6A]/10 transition-colors cursor-pointer whitespace-nowrap shrink-0'
        }
      >
        {isIos ? <Smartphone className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
        <span>{label}</span>
      </button>

      {showIosGuide && (
        <div
          className="fixed inset-0 z-50 bg-[#040B12]/90 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            className="max-w-sm w-full border border-[#D4AF6A]/65 bg-[#081726] p-6 space-y-4 text-left relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              aria-label="Kapat"
              className="absolute top-3.5 right-3.5 p-1 text-[#F5EFE6]/70 hover:text-[#D4AF6A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="font-display text-lg text-[#D4AF6A]">Ana Ekrana Uygulama Olarak Ekle</h3>
            <ol className="space-y-2.5 text-xs text-[#F5EFE6]/85 list-decimal pl-4 leading-relaxed">
              <li>
                Alt menüdeki <Share className="inline w-3.5 h-3.5 text-[#D4AF6A] mx-0.5" />{' '}
                <strong>Paylaş</strong> simgesine dokunun.
              </li>
              <li>
                Listeden <strong>&ldquo;Ana Ekrana Ekle&rdquo;</strong> seçeneğini seçin.
              </li>
              <li>
                Sağ üstteki <strong>&ldquo;Ekle&rdquo;</strong> butonuna dokunun; portal telefonunuza
                uygulama olarak kurulacaktır.
              </li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
}
