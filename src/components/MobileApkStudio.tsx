import React, { useState } from 'react';
import { Check, Copy, Download, Smartphone, Terminal } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface MobileApkStudioProps {
  orchestraTitle: string;
  shareOrigin: string;
}

export function MobileApkStudio({
  orchestraTitle,
  shareOrigin,
}: MobileApkStudioProps) {
  const [copiedCmd, setCopiedCmd] = useState<'twa' | 'cap' | null>(null);

  const safeHost = (() => {
    try {
      return new URL(shareOrigin).host;
    } catch {
      return 'ais-pre-tpgie63e4shujix4egdqeu-682474662883.europe-west3.run.app';
    }
  })();

  const twaCommand = `npx --yes @bubblewrap/cli init --manifest="${shareOrigin}/manifest.webmanifest" && npx --yes @bubblewrap/cli build`;
  const capCommand = `npm install --no-save @capacitor/core @capacitor/cli @capacitor/android && npm run build && npx cap add android && npx cap sync android && cd android && ./gradlew assembleDebug`;

  const downloadFile = (filename: string, content: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const buildTwaManifest = () =>
    JSON.stringify(
      {
        packageId: 'com.modernkentorkestrasi.portal',
        host: safeHost,
        name: orchestraTitle || 'Modern Kent Orkestrası',
        launcherName: 'Modern Kent',
        display: 'standalone',
        themeColor: '#06111B',
        navigationColor: '#06111B',
        backgroundColor: '#06111B',
        startUrl: '/?enter=portal',
        iconUrl: `${shareOrigin}/pwa-512x512.png`,
        maskableIconUrl: `${shareOrigin}/pwa-maskable-512x512.png`,
        shortcuts: [
          {
            name: 'Müsaitlik Takvimi & Teklif',
            shortName: 'Takvim',
            url: '/?view=takvim',
            chosenIconUrl: `${shareOrigin}/pwa-192x192.png`,
          },
        ],
        webManifestUrl: `${shareOrigin}/manifest.webmanifest`,
        fallbackType: 'customtabs',
        orientation: 'portrait',
      },
      null,
      2
    );

  const buildCapacitorConfig = () => `const config = {
  appId: 'com.modernkentorkestrasi.portal',
  appName: '${(orchestraTitle || 'Modern Kent Orkestrası').replace(/'/g, "\\'")}',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    cleartext: false
  },
  android: {
    backgroundColor: '#06111B'
  }
};

export default config;
`;

  const copyCommand = async (key: 'twa' | 'cap', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCmd(key);
      setTimeout(() => setCopiedCmd(null), 2200);
    } catch {
      setCopiedCmd(null);
    }
  };

  return (
    <div className="border border-[#D4AF6A]/45 bg-[#081726] p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="font-display text-xl text-[#D4AF6A] flex items-center gap-2">
            <Smartphone className="w-5 h-5" />
            <span>Android APK &amp; Mobil Uygulama Kurulum Kiti</span>
          </h3>
          <p className="text-xs text-[#F5EFE6]/75 leading-relaxed">
            Uygulama artık tam PWA (Android/iOS Ana Ekrana Uygulama Kurulumu) desteklidir. Ayrıca
            Android cihazlara doğrudan <strong>.APK</strong> olarak yüklemek için aşağıdaki hazır
            yapılandırma dosyalarını indirip derleyebilirsiniz.
          </p>
        </div>
        <PWAInstallButton label="Bu Cihaza Uygulama Yükle" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Yöntem 1: Canlı WebAPK / Bubblewrap TWA APK */}
        <div className="border border-[#D4AF6A]/35 bg-[#06111B] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#D4AF6A]">
              1. Hızlı APK (Bubblewrap TWA — Canlı Senkron)
            </p>
            <button
              type="button"
              onClick={() =>
                downloadFile('twa-manifest.json', buildTwaManifest(), 'application/json')
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#D4AF6A]/50 text-[11px] text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>twa-manifest.json</span>
            </button>
          </div>
          <p className="text-[11px] text-[#F5EFE6]/70">
            Takvim ve kadro değişikliklerini anında yansıtan hafif Android APK dosyası üretir:
          </p>
          <div className="bg-[#040B12] border border-[#D4AF6A]/25 p-2.5 text-[11px] font-mono text-[#F5EFE6]/85 break-all">
            {twaCommand}
          </div>
          <button
            type="button"
            onClick={() => void copyCommand('twa', twaCommand)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4AF6A]/45 text-[11px] text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
          >
            {copiedCmd === 'twa' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copiedCmd === 'twa' ? 'Komut Kopyalandı' : 'TWA APK Komutunu Kopyala'}</span>
          </button>
        </div>

        {/* Yöntem 2: Capacitor Çevrimdışı Paketli APK */}
        <div className="border border-[#D4AF6A]/35 bg-[#06111B] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#D4AF6A] flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5" />
              <span>2. Capacitor Yerel APK Paketi</span>
            </p>
            <button
              type="button"
              onClick={() =>
                downloadFile('capacitor.config.ts', buildCapacitorConfig(), 'text/typescript')
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#D4AF6A]/50 text-[11px] text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>capacitor.config.ts</span>
            </button>
          </div>
          <p className="text-[11px] text-[#F5EFE6]/70">
            Proje kök dizininde çalıştırıldığında{' '}
            <code className="text-[#D4AF6A]">app-debug.apk</code> dosyasını oluşturur (projede{' '}
            <code className="text-[#D4AF6A]">scripts/build-apk.sh</code> hazırdır):
          </p>
          <div className="bg-[#040B12] border border-[#D4AF6A]/25 p-2.5 text-[11px] font-mono text-[#F5EFE6]/85 break-all">
            {capCommand}
          </div>
          <button
            type="button"
            onClick={() => void copyCommand('cap', capCommand)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4AF6A]/45 text-[11px] text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
          >
            {copiedCmd === 'cap' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>
              {copiedCmd === 'cap' ? 'Komut Kopyalandı' : 'Capacitor APK Komutunu Kopyala'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
