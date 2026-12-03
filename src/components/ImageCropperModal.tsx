import React, { useEffect, useRef, useState } from 'react';
import { Check, Crop, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

export interface CropperRequest {
  imageSrc: string;
  label: string;
  defaultAspect: number;
  preserveTransparency?: boolean;
  circularPreview?: boolean;
  maxDimension: number;
  maxLength: number;
  onComplete: (croppedDataUrl: string) => void;
}

interface ImageCropperModalProps {
  request: CropperRequest | null;
  onClose: () => void;
}

const ASPECT_OPTIONS = [
  { label: '1:1 (Kare)', value: 1 },
  { label: '4:3 (Yatay)', value: 4 / 3 },
  { label: '3:4 (Dikey)', value: 3 / 4 },
  { label: '16:9 (Geniş)', value: 16 / 9 },
];

type BgRemovalMode = 'auto' | 'white' | 'dark' | 'none';

const BG_MODE_OPTIONS: { id: BgRemovalMode; label: string }[] = [
  { id: 'auto', label: 'Otomatik Şeffaf' },
  { id: 'white', label: 'Beyazı Sil' },
  { id: 'dark', label: 'Koyuyu Sil' },
  { id: 'none', label: 'Orijinal' },
];

function stripLogoBackground(
  img: HTMLImageElement,
  mode: BgRemovalMode
): { canvas: HTMLCanvasElement; dataUrl: string } | null {
  if (mode === 'none' || !img.naturalWidth || !img.naturalHeight) return null;

  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const sampleIdx = (x: number, y: number) => (y * w + x) * 4;
  const corners = [
    sampleIdx(0, 0),
    sampleIdx(w - 1, 0),
    sampleIdx(0, h - 1),
    sampleIdx(w - 1, h - 1),
  ];

  let targetR = 255;
  let targetG = 255;
  let targetB = 255;
  let hardTol = 36;
  let softTol = 58;

  if (mode === 'auto') {
    const opaqueCorners = corners.every((i) => data[i + 3] >= 220);
    if (!opaqueCorners) return null;

    targetR = corners.reduce((acc, i) => acc + data[i], 0) / 4;
    targetG = corners.reduce((acc, i) => acc + data[i + 1], 0) / 4;
    targetB = corners.reduce((acc, i) => acc + data[i + 2], 0) / 4;

    const uniform = corners.every((i) => {
      const dr = data[i] - targetR;
      const dg = data[i + 1] - targetG;
      const db = data[i + 2] - targetB;
      return Math.sqrt(dr * dr + dg * dg + db * db) <= 42;
    });
    if (!uniform) return null;
  } else if (mode === 'white') {
    targetR = 255;
    targetG = 255;
    targetB = 255;
    hardTol = 46;
    softTol = 74;
  } else if (mode === 'dark') {
    targetR = 0;
    targetG = 0;
    targetB = 0;
    hardTol = 46;
    softTol = 74;
  }

  const colorDist = (pixelIndex: number) => {
    const i = pixelIndex * 4;
    const dr = data[i] - targetR;
    const dg = data[i + 1] - targetG;
    const db = data[i + 2] - targetB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const isLowChromaMatch = (pixelIndex: number) => {
    const i = pixelIndex * 4;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const spread = Math.max(r, g, b) - Math.min(r, g, b);
    if (mode === 'white') return spread <= 48 && colorDist(pixelIndex) <= softTol;
    if (mode === 'dark') return spread <= 48 && colorDist(pixelIndex) <= softTol;
    return colorDist(pixelIndex) <= softTol;
  };

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const trySeed = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p]) return;
    const a = data[p * 4 + 3];
    if (a < 15 || isLowChromaMatch(p)) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    trySeed(x, 0);
    if (h > 1) trySeed(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    trySeed(0, y);
    if (w > 1) trySeed(w - 1, y);
  }

  let changed = false;

  while (head < tail) {
    const p = queue[head++];
    const i = p * 4;
    const a = data[i + 3];
    const dist = colorDist(p);

    if (a >= 15) {
      if (dist <= hardTol) {
        data[i + 3] = 0;
        changed = true;
      } else if (dist < softTol) {
        const factor = (dist - hardTol) / (softTol - hardTol);
        data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
        changed = true;
      }
    }

    if (a < 15 || dist <= softTol - 4) {
      const x = p % w;
      const y = (p - x) / w;
      if (x > 0) {
        const np = p - 1;
        if (!visited[np] && (data[np * 4 + 3] < 15 || isLowChromaMatch(np))) {
          visited[np] = 1;
          queue[tail++] = np;
        }
      }
      if (x < w - 1) {
        const np = p + 1;
        if (!visited[np] && (data[np * 4 + 3] < 15 || isLowChromaMatch(np))) {
          visited[np] = 1;
          queue[tail++] = np;
        }
      }
      if (y > 0) {
        const np = p - w;
        if (!visited[np] && (data[np * 4 + 3] < 15 || isLowChromaMatch(np))) {
          visited[np] = 1;
          queue[tail++] = np;
        }
      }
      if (y < h - 1) {
        const np = p + w;
        if (!visited[np] && (data[np * 4 + 3] < 15 || isLowChromaMatch(np))) {
          visited[np] = 1;
          queue[tail++] = np;
        }
      }
    }
  }

  if (!changed) return null;
  ctx.putImageData(imageData, 0, 0);
  return { canvas, dataUrl: canvas.toDataURL('image/png') };
}

export function ImageCropperModal({ request, onClose }: ImageCropperModalProps) {
  const [aspect, setAspect] = useState(4 / 3);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [corsBlocked, setCorsBlocked] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [bgRemovalMode, setBgRemovalMode] = useState<BgRemovalMode>('none');
  const [processedSource, setProcessedSource] = useState<{
    canvas: HTMLCanvasElement;
    dataUrl: string;
  } | null>(null);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Sabit düzenleyici çerçeve genişliği (çıktı hesaplamasıyla birebir eşleşir)
  const frameWidth = aspect >= 1 ? 320 : Math.round(320 * aspect);
  const frameHeight = Math.round(frameWidth / aspect);

  useEffect(() => {
    if (!request) return;
    let cancelled = false;
    setAspect(request.defaultAspect || 4 / 3);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setNaturalSize(null);
    setCorsBlocked(false);
    setLoadError('');
    setSaving(false);
    setBgRemovalMode(request.preserveTransparency ? 'auto' : 'none');
    setProcessedSource(null);

    const img = new Image();
    const isData = request.imageSrc.startsWith('data:');
    if (!isData) {
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
    }
    img.onload = () => {
      if (cancelled) return;
      imgRef.current = img;
      setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => {
      if (cancelled) return;
      if (!isData) {
        // Dış URL CORS engeli olsa bile en azından ön izlemeyi göster
        const fallbackImg = new Image();
        fallbackImg.referrerPolicy = 'no-referrer';
        fallbackImg.onload = () => {
          if (cancelled) return;
          imgRef.current = fallbackImg;
          setCorsBlocked(true);
          setNaturalSize({ w: fallbackImg.naturalWidth, h: fallbackImg.naturalHeight });
        };
        fallbackImg.onerror = () => {
          if (cancelled) return;
          imgRef.current = null;
          setLoadError(
            'Bu görsel yüklenemedi. Lütfen cihazınızdan "Dosyadan Seç" ile yeni bir görsel yükleyin.'
          );
        };
        fallbackImg.src = request.imageSrc;
      } else {
        imgRef.current = null;
        setLoadError('Seçilen görsel dosyası okunamadı.');
      }
    };
    img.src = request.imageSrc;

    return () => {
      cancelled = true;
    };
  }, [request]);

  useEffect(() => {
    if (
      !request?.preserveTransparency ||
      !naturalSize ||
      corsBlocked ||
      !imgRef.current ||
      bgRemovalMode === 'none'
    ) {
      setProcessedSource(null);
      return;
    }
    try {
      const processed = stripLogoBackground(imgRef.current, bgRemovalMode);
      setProcessedSource(processed);
    } catch {
      setProcessedSource(null);
    }
  }, [request, naturalSize, corsBlocked, bgRemovalMode]);

  const computeGeometry = (
    nat: { w: number; h: number },
    curAspect: number,
    curZoom: number,
    preserveAlpha: boolean
  ) => {
    const fW = curAspect >= 1 ? 320 : Math.round(320 * curAspect);
    const fH = Math.round(fW / curAspect);
    const baseScale = preserveAlpha
      ? Math.min(fW / nat.w, fH / nat.h) * 0.9
      : Math.max(fW / nat.w, fH / nat.h);
    const dispW = nat.w * baseScale * curZoom;
    const dispH = nat.h * baseScale * curZoom;
    const maxPanX = preserveAlpha ? dispW * 0.45 : Math.max(0, (dispW - fW) / 2);
    const maxPanY = preserveAlpha ? dispH * 0.45 : Math.max(0, (dispH - fH) / 2);
    return { fW, fH, dispW, dispH, maxPanX, maxPanY };
  };

  const clampOffset = (
    nextX: number,
    nextY: number,
    nat: { w: number; h: number },
    curAspect: number,
    curZoom: number,
    preserveAlpha: boolean
  ) => {
    const { maxPanX, maxPanY } = computeGeometry(nat, curAspect, curZoom, preserveAlpha);
    return {
      x: Math.max(-maxPanX, Math.min(maxPanX, nextX)),
      y: Math.max(-maxPanY, Math.min(maxPanY, nextY)),
    };
  };

  // Yakınlaştırma veya en-boy oranı değiştiğinde konumu sınırlar içinde tut
  useEffect(() => {
    if (!naturalSize || !request) return;
    setOffset((prev) =>
      clampOffset(
        prev.x,
        prev.y,
        naturalSize,
        aspect,
        zoom,
        Boolean(request.preserveTransparency)
      )
    );
  }, [aspect, zoom, naturalSize, request]);

  if (!request) return null;

  const preserveAlpha = Boolean(request.preserveTransparency);
  const effectiveImageSrc = processedSource?.dataUrl || request.imageSrc;
  const geom = naturalSize
    ? computeGeometry(naturalSize, aspect, zoom, preserveAlpha)
    : null;
  const clampedOffset =
    naturalSize && geom
      ? clampOffset(offset.x, offset.y, naturalSize, aspect, zoom, preserveAlpha)
      : { x: 0, y: 0 };

  const previewW = request.circularPreview
    ? 176
    : aspect >= 1
    ? 240
    : Math.round(240 * aspect);
  const previewH = request.circularPreview ? 176 : Math.round(previewW / aspect);
  const previewScale = previewW / frameWidth;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: clampedOffset.x,
      origY: clampedOffset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.pointerId !== e.pointerId || !naturalSize) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(
      clampOffset(
        dragRef.current.origX + dx,
        dragRef.current.origY + dy,
        naturalSize,
        aspect,
        zoom,
        preserveAlpha
      )
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setZoom((z) => Math.max(1, Math.min(3.5, Number((z + delta).toFixed(2)))));
  };

  const handleApplyCrop = () => {
    const img = imgRef.current;
    if (!img || !naturalSize) return;
    if (corsBlocked) {
      setLoadError(
        'Dış bağlantı güvenlik kısıtlaması (CORS) nedeniyle kırpılmış kopya tarayıcıdan kaydedilemiyor. Görseli cihazınızdan "Dosyadan Seç" ile yüklerseniz kırpıp kaydedebilirsiniz.'
      );
      return;
    }
    setSaving(true);
    setLoadError('');

    try {
      const { fW, fH, dispW, dispH } = computeGeometry(
        naturalSize,
        aspect,
        zoom,
        preserveAlpha
      );
      const finalOffset = clampOffset(
        offset.x,
        offset.y,
        naturalSize,
        aspect,
        zoom,
        preserveAlpha
      );
      const mimeType = preserveAlpha ? 'image/webp' : 'image/jpeg';
      const drawSource: CanvasImageSource = processedSource?.canvas || img;

      let currentDim = request.maxDimension;
      let currentQuality = 0.86;
      let result = '';

      for (let attempt = 0; attempt < 6; attempt++) {
        const outW = aspect >= 1 ? currentDim : Math.max(1, Math.round(currentDim * aspect));
        const outH = Math.max(1, Math.round(outW / aspect));
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Görsel tuvali oluşturulamadı.');

        if (preserveAlpha) {
          ctx.clearRect(0, 0, outW, outH);
        } else {
          ctx.fillStyle = '#06111B';
          ctx.fillRect(0, 0, outW, outH);
        }

        const scale = outW / fW;
        const drawX = (fW / 2 - dispW / 2 + finalOffset.x) * scale;
        const drawY = (fH / 2 - dispH / 2 + finalOffset.y) * scale;
        ctx.drawImage(drawSource, drawX, drawY, dispW * scale, dispH * scale);

        result = canvas.toDataURL(mimeType, currentQuality);
        if (result.length <= request.maxLength) {
          break;
        }
        currentQuality = Math.max(0.45, currentQuality - 0.11);
        currentDim = Math.round(currentDim * 0.82);
      }

      if (!result || result.length > request.maxLength) {
        throw new Error(
          'Kırpılan görsel boyutu veritabanı sınırını aşıyor. Lütfen daha küçük bir görsel seçin.'
        );
      }

      request.onComplete(result);
      onClose();
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Görsel güvenlik kısıtlaması nedeniyle kaydedilemedi. Lütfen dosyadan seçin.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#040B12]/92 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Fotoğraf Kırpma ve Yakınlaştırma"
      onClick={onClose}
    >
      <div
        className="max-w-4xl w-full border border-[#D4AF6A]/65 bg-[#081726] p-4 sm:p-6 space-y-5 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#D4AF6A]/25 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Crop className="w-5 h-5 text-[#D4AF6A] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-lg sm:text-xl text-[#D4AF6A] truncate">
                {request.label} — Kırp &amp; Yakınlaştır
              </h3>
              <p className="text-[11px] text-[#F5EFE6]/70">
                Fotoğrafı sürükleyerek hizalayın, kaydırıcıyla yakınlaştırıp uzaklaştırın ve sağdaki canlı ön izlemeyi kontrol edin.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 border border-[#D4AF6A]/40 text-[#F5EFE6]/80 hover:text-[#D4AF6A] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {corsBlocked && !loadError && (
          <div className="border border-amber-500/45 bg-amber-950/35 p-3 text-xs text-amber-200">
            Dış sunucu bağlantısı yalnızca ön izlemeye izin veriyor. Kırpılmış halini kaydetmek
            için görseli cihazınızdan &ldquo;Dosyadan Seç&rdquo; ile yükleyebilirsiniz.
          </div>
        )}

        {loadError && (
          <div className="border border-red-500/50 bg-red-950/40 p-3 text-xs text-red-200">
            {loadError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sol: Etkileşimli Kırpma Alanı & Yakınlaştırma */}
          <div className="lg:col-span-7 space-y-4">
            {/* En-Boy Oranı Seçimi */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-[#F5EFE6]/75 mr-1">Kırpma Oranı:</span>
              {ASPECT_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setAspect(opt.value)}
                  className={`px-2.5 py-1 text-[11px] border cursor-pointer transition-colors ${
                    Math.abs(aspect - opt.value) < 0.03
                      ? 'bg-[#D4AF6A] text-[#06111B] border-[#D4AF6A] font-semibold'
                      : 'border-[#D4AF6A]/35 text-[#F5EFE6]/80 hover:border-[#D4AF6A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Sürüklenebilir Kırpma Çerçevesi */}
            <div className="bg-[#040B12] border border-[#D4AF6A]/35 p-4 flex items-center justify-center min-h-[280px] sm:min-h-[340px]">
              {!naturalSize && !loadError ? (
                <p className="text-xs text-[#D4AF6A]">Görsel yükleniyor...</p>
              ) : (
                <div
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onWheel={handleWheel}
                  style={{ width: `${frameWidth}px`, height: `${frameHeight}px` }}
                  className={`relative overflow-hidden border-2 border-[#D4AF6A] cursor-grab active:cursor-grabbing touch-none select-none shadow-lg ${
                    preserveAlpha
                      ? 'bg-[#0B1D2E] bg-[radial-gradient(#D4AF6A_0.75px,transparent_0.75px)] [background-size:12px_12px]'
                      : 'bg-[#06111B]'
                  }`}
                >
                  {geom && (
                    <img
                      src={effectiveImageSrc}
                      alt="Kırpılacak görsel"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      style={{
                        width: `${geom.dispW}px`,
                        height: `${geom.dispH}px`,
                        left: `${frameWidth / 2 - geom.dispW / 2 + clampedOffset.x}px`,
                        top: `${frameHeight / 2 - geom.dispH / 2 + clampedOffset.y}px`,
                      }}
                      className="absolute max-w-none pointer-events-none select-none"
                    />
                  )}
                  {/* Üçte Bir Kuralı Kılavuz Çizgileri */}
                  <div
                    className="pointer-events-none absolute inset-0 border border-[#D4AF6A]/20"
                    aria-hidden="true"
                  >
                    <div className="absolute inset-y-0 left-1/3 w-px bg-[#D4AF6A]/20" />
                    <div className="absolute inset-y-0 left-2/3 w-px bg-[#D4AF6A]/20" />
                    <div className="absolute inset-x-0 top-1/3 h-px bg-[#D4AF6A]/20" />
                    <div className="absolute inset-x-0 top-2/3 h-px bg-[#D4AF6A]/20" />
                  </div>
                </div>
              )}
            </div>

            {/* Yakınlaştırma / Uzaklaştırma Kontrolleri */}
            <div className="border border-[#D4AF6A]/30 bg-[#06111B] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#D4AF6A] font-medium">
                  Yakınlaştır / Uzaklaştır ({Math.round(zoom * 100)}%)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setOffset({ x: 0, y: 0 });
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-[#F5EFE6]/75 hover:text-[#D4AF6A] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Sıfırla</span>
                </button>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))
                  }
                  aria-label="Uzaklaştır"
                  className="p-1.5 border border-[#D4AF6A]/40 text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  min={1}
                  max={3.5}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  aria-label="Yakınlaştırma oranı"
                  className="flex-1 accent-[#D4AF6A] cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) => Math.min(3.5, Number((z + 0.15).toFixed(2))))
                  }
                  aria-label="Yakınlaştır"
                  className="p-1.5 border border-[#D4AF6A]/40 text-[#D4AF6A] hover:bg-[#D4AF6A]/10 cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Şeffaf Arka Plan Seçenekleri (Yalnızca Logo İçin) */}
            {preserveAlpha && !corsBlocked && (
              <div className="border border-[#D4AF6A]/30 bg-[#06111B] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#D4AF6A] font-medium">
                    Logo Arka Plan Şeffaflığı
                  </span>
                  <span className="text-[11px] text-[#F5EFE6]/65">
                    {processedSource ? 'Arka plan temizlendi' : 'Doğal şeffaflık / orijinal'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {BG_MODE_OPTIONS.map((modeOpt) => (
                    <button
                      key={modeOpt.id}
                      type="button"
                      onClick={() => setBgRemovalMode(modeOpt.id)}
                      className={`px-2.5 py-1 text-[11px] border cursor-pointer transition-colors ${
                        bgRemovalMode === modeOpt.id
                          ? 'bg-[#D4AF6A] text-[#06111B] border-[#D4AF6A] font-semibold'
                          : 'border-[#D4AF6A]/35 text-[#F5EFE6]/80 hover:border-[#D4AF6A]'
                      }`}
                    >
                      {modeOpt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sağ: Canlı Kırpma Ön İzlemesi */}
          <div className="lg:col-span-5 border border-[#D4AF6A]/40 bg-[#06111B] p-4 sm:p-5 space-y-4">
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-[0.16em] text-[#D4AF6A] font-semibold">
                Canlı Ön İzleme
              </p>
              <p className="text-[11px] text-[#F5EFE6]/70">
                {request.circularPreview
                  ? 'Kadro bölümünde sanatçı portresi bu şekilde görünecektir.'
                  : preserveAlpha
                  ? 'Çerçevesiz ve şeffaf arka planlı logo üst kısımda bu şekilde görünecektir:'
                  : 'Katalogda ve afişte görünecek nihai kırpılmış sonuç:'}
              </p>
            </div>

            <div className="bg-[#081726] border border-[#D4AF6A]/25 p-4 flex items-center justify-center min-h-[220px]">
              {!naturalSize && !loadError ? (
                <p className="text-xs text-[#D4AF6A]">Ön izleme hazırlanıyor...</p>
              ) : geom ? (
                <div
                  style={{ width: `${previewW}px`, height: `${previewH}px` }}
                  className={
                    request.circularPreview
                      ? 'relative overflow-hidden rounded-full border-2 border-[#D4AF6A] bg-[#06111B] shadow-lg shrink-0'
                      : preserveAlpha
                      ? 'relative overflow-hidden bg-transparent shrink-0'
                      : 'relative overflow-hidden border border-[#D4AF6A]/65 bg-[#06111B] shadow-lg shrink-0'
                  }
                >
                  <img
                    src={effectiveImageSrc}
                    alt="Canlı kırpma ön izlemesi"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    style={{
                      width: `${geom.dispW * previewScale}px`,
                      height: `${geom.dispH * previewScale}px`,
                      left: `${(frameWidth / 2 - geom.dispW / 2 + clampedOffset.x) * previewScale}px`,
                      top: `${(frameHeight / 2 - geom.dispH / 2 + clampedOffset.y) * previewScale}px`,
                    }}
                    className="absolute max-w-none pointer-events-none select-none"
                  />
                </div>
              ) : (
                <p className="text-xs text-[#F5EFE6]/60">Ön izleme kullanılamıyor</p>
              )}
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                disabled={!naturalSize || saving || corsBlocked}
                onClick={handleApplyCrop}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#D4AF6A] text-[#06111B] text-xs font-semibold hover:bg-[#E5C585] disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'İşleniyor...' : 'Kırp ve Uygula'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-3 border border-[#D4AF6A]/45 text-xs text-[#F5EFE6]/85 hover:border-[#D4AF6A] cursor-pointer"
              >
                İptal
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
