import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, QrCode, Smartphone } from 'lucide-react';
import QRCode from 'qrcode';

interface QrCodeStudioProps {
  orchestraTitle: string;
  standaloneCalendarUrl: string;
  portalUrl: string;
  contactPhone?: string;
}

type QrPreset = 'calendar' | 'portal' | 'custom';

export function QrCodeStudio({
  orchestraTitle,
  standaloneCalendarUrl,
  portalUrl,
  contactPhone,
}: QrCodeStudioProps) {
  const [preset, setPreset] = useState<QrPreset>('calendar');
  const [customUrl, setCustomUrl] = useState(standaloneCalendarUrl);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrSvg, setQrSvg] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedQrImage, setCopiedQrImage] = useState(false);
  const [renderError, setRenderError] = useState('');

  const targetUrl =
    preset === 'calendar'
      ? standaloneCalendarUrl
      : preset === 'portal'
      ? portalUrl
      : customUrl.trim() || standaloneCalendarUrl;

  useEffect(() => {
    let active = true;
    setRenderError('');
    Promise.all([
      QRCode.toDataURL(targetUrl, {
        width: 640,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#06111B',
          light: '#F5EFE6',
        },
      }),
      QRCode.toString(targetUrl, {
        type: 'svg',
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#06111B',
          light: '#F5EFE6',
        },
      }),
    ])
      .then(([pngUrl, svgStr]) => {
        if (!active) return;
        setQrDataUrl(pngUrl);
        setQrSvg(svgStr);
      })
      .catch(() => {
        if (!active) return;
        setRenderError('Geçerli bir web bağlantısı giriniz.');
      });

    return () => {
      active = false;
    };
  }, [targetUrl]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      setCopiedUrl(false);
    }
  };

  const handleDownloadQrPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download =
      preset === 'calendar'
        ? 'modern-kent-orkestrasi-takvim-qr.png'
        : preset === 'portal'
        ? 'modern-kent-orkestrasi-katalog-qr.png'
        : 'modern-kent-orkestrasi-ozel-qr.png';
    link.click();
  };

  const handleDownloadQrCard = async () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1140;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#06111B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#D4AF6A';
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 32, canvas.width - 64, canvas.height - 64);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(48, 48, canvas.width - 96, canvas.height - 96);

    ctx.fillStyle = '#D4AF6A';
    ctx.textAlign = 'center';
    ctx.font = '600 28px Georgia, serif';
    ctx.fillText(orchestraTitle.toUpperCase(), canvas.width / 2, 128);

    ctx.fillStyle = '#F5EFE6';
    ctx.font = '400 22px sans-serif';
    ctx.fillText(
      preset === 'calendar'
        ? 'MÜSAİTLİK TAKVİMİ & TEKLİF PORTALI'
        : 'KURUMSAL DİJİTAL KATALOG',
      canvas.width / 2,
      174
    );

    const img = new Image();
    img.src = qrDataUrl;
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
    });

    ctx.fillStyle = '#F5EFE6';
    ctx.fillRect(170, 224, 560, 560);
    ctx.strokeStyle = '#D4AF6A';
    ctx.lineWidth = 3;
    ctx.strokeRect(170, 224, 560, 560);
    ctx.drawImage(img, 190, 244, 520, 520);

    ctx.fillStyle = '#D4AF6A';
    ctx.font = '600 24px sans-serif';
    ctx.fillText('Kameranızla Okutup Müsaitlik Kontrolü Yapın', canvas.width / 2, 858);

    if (contactPhone) {
      ctx.fillStyle = '#F5EFE6';
      ctx.font = '500 22px monospace';
      ctx.fillText(contactPhone, canvas.width / 2, 916);
    }

    ctx.fillStyle = 'rgba(245, 239, 230, 0.65)';
    ctx.font = '400 16px monospace';
    const shortUrl = targetUrl.length > 62 ? `${targetUrl.slice(0, 59)}...` : targetUrl;
    ctx.fillText(shortUrl, canvas.width / 2, 990);

    const cardUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = cardUrl;
    link.download =
      preset === 'calendar'
        ? 'modern-kent-takvim-qr-kart.png'
        : 'modern-kent-katalog-qr-kart.png';
    link.click();
  };

  const handleDownloadSvg = () => {
    if (!qrSvg) return;
    const blob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download =
      preset === 'calendar'
        ? 'modern-kent-orkestrasi-takvim-qr.svg'
        : 'modern-kent-orkestrasi-qr.svg';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyQrPng = async () => {
    if (!qrDataUrl) return;
    try {
      const res = await fetch(qrDataUrl);
      const blob = await res.blob();
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedQrImage(true);
        setTimeout(() => setCopiedQrImage(false), 2200);
        return;
      }
      handleDownloadQrPng();
    } catch {
      handleDownloadQrPng();
    }
  };

  return (
    <div className="border border-[#D4AF6A]/45 bg-[#081726] p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="font-display text-xl text-[#D4AF6A] flex items-center gap-2">
            <QrCode className="w-5 h-5" />
            <span>Mekan Sahipleri İçin QR Kod &amp; Takvim Paylaşımı</span>
          </h3>
          <p className="text-xs text-[#F5EFE6]/75 leading-relaxed">
            Yalnızca Müsaitlik Takvimi &amp; Teklif ekranını veya tam dijital kataloğu QR kod olarak
            indirin ve otel/mekan sahiplerine gönderin.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['calendar', 'Sadece Takvim & Teklif QR'],
            ['portal', 'Tam Katalog / Portal QR'],
            ['custom', 'Özel Link QR'],
          ] as [QrPreset, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setPreset(key)}
            className={`px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
              preset === key
                ? 'bg-[#D4AF6A] text-[#06111B] border-[#D4AF6A]'
                : 'bg-[#06111B] text-[#F5EFE6]/85 border-[#D4AF6A]/35 hover:border-[#D4AF6A]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <div className="md:col-span-5 flex flex-col items-center justify-center border border-[#D4AF6A]/40 bg-[#06111B] p-4 space-y-2.5">
          {qrDataUrl && !renderError ? (
            <div className="p-2.5 bg-[#F5EFE6] border-2 border-[#D4AF6A] shadow-lg">
              <img
                src={qrDataUrl}
                alt="QR Kod Önizlemesi"
                className="w-44 h-44 sm:w-48 sm:h-48 block"
              />
            </div>
          ) : (
            <div className="w-44 h-44 flex items-center justify-center text-xs text-red-300 text-center">
              {renderError || 'QR oluşturuluyor...'}
            </div>
          )}
          <p className="text-[11px] text-[#D4AF6A] text-center font-medium">
            {preset === 'calendar'
              ? 'Okutulduğunda Doğrudan Takvim & Teklif Açılır'
              : preset === 'portal'
              ? 'Okutulduğunda Tam Dijital Katalog Açılır'
              : 'Özel Bağlantı QR Kodu'}
          </p>
        </div>

        <div className="md:col-span-7 space-y-3">
          {preset === 'custom' ? (
            <label className="block space-y-1">
              <span className="text-xs text-[#F5EFE6]/80">Özel Bağlantı URL</span>
              <input
                type="url"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/45 text-xs font-mono text-[#D4AF6A]"
              />
            </label>
          ) : (
            <div className="space-y-1">
              <span className="text-xs text-[#F5EFE6]/80 block">
                {preset === 'calendar'
                  ? 'Mekan Sahipleri İçin Sadece Takvim & Teklif Linki'
                  : 'Tam Portal Paylaşım Linki'}
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={targetUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 px-3 py-2 bg-[#06111B] border border-[#D4AF6A]/35 text-xs font-mono text-[#D4AF6A]"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] cursor-pointer shrink-0"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUrl ? 'Kopyalandı' : 'Linki Kopyala'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadQrPng}
              disabled={!qrDataUrl}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>QR PNG İndir</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadQrCard()}
              disabled={!qrDataUrl}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#D4AF6A]/60 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10 disabled:opacity-50 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Tasarım Kart İndir (.PNG)</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadSvg}
              disabled={!qrSvg}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#D4AF6A]/45 text-xs text-[#F5EFE6]/85 hover:border-[#D4AF6A] disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#D4AF6A]" />
              <span>SVG İndir</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyQrPng()}
              disabled={!qrDataUrl}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#D4AF6A]/45 text-xs text-[#F5EFE6]/85 hover:border-[#D4AF6A] disabled:opacity-50 cursor-pointer"
            >
              {copiedQrImage ? (
                <Check className="w-3.5 h-3.5 text-[#D4AF6A]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#D4AF6A]" />
              )}
              <span>{copiedQrImage ? 'QR Kopyalandı' : 'QR Görseli Kopyala'}</span>
            </button>

            <a
              href={targetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#D4AF6A]/45 text-xs text-[#D4AF6A] hover:bg-[#D4AF6A]/10"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Önizle</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
