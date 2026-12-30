import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  DraftingCompass,
  ImagePlus,
  KeyRound,
  Layers,
  Loader2,
  RefreshCw,
  Ruler,
  SlidersHorizontal,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLanguage } from '../../utils/i18n';
import {
  buildFloorplanEntities,
  recognizeFloorplanImage,
  type FloorplanBuildResult,
  type FloorplanRecognitionRaw,
  type FloorplanScanMode,
} from '../../utils/floorplanTo3d';

export interface FloorplanUnderlayPayload {
  dataUrl: string;
  widthM: number;
  heightM: number;
  wallHeightCm?: number;
  wallThicknessCm?: number;
}

interface FloorplanImportModalProps {
  isOpen: boolean;
  resetNonce?: number;
  activeFloorId: string;
  defaultWallHeightCm: number;
  defaultWallThicknessCm: number;
  hasAiKey: boolean;
  onClose: () => void;
  onOpenApiSettings: () => void;
  onApply: (
    result: FloorplanBuildResult,
    replaceCurrentFloor: boolean,
    underlay?: FloorplanUnderlayPayload
  ) => void;
  onApplyUnderlayOnly?: (underlay: FloorplanUnderlayPayload) => void;
}

interface CropRect {
  x: number; // 0..1 left
  y: number; // 0..1 top
  w: number; // 0..1 width
  h: number; // 0..1 height
}

type DragMode =
  | 'move'
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w';

const FULL_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 };
const MIN_CROP_SIZE = 0.08;
/** 允許掃描框向外超出圖片邊界（自動補白邊，避免貼邊外牆漏抓） */
const CROP_OVERFLOW_PAD = 0.25;

function clampCrop(r: CropRect): CropRect {
  const maxSpan = 1 + CROP_OVERFLOW_PAD * 2;
  const w = Math.max(MIN_CROP_SIZE, Math.min(maxSpan, r.w));
  const h = Math.max(MIN_CROP_SIZE, Math.min(maxSpan, r.h));
  const x = Math.max(-CROP_OVERFLOW_PAD, Math.min(1 + CROP_OVERFLOW_PAD - w, r.x));
  const y = Math.max(-CROP_OVERFLOW_PAD, Math.min(1 + CROP_OVERFLOW_PAD - h, r.y));
  return { x, y, w, h };
}

/**
 * 平面墨線圖匯入並生成 3D 透視空間視窗
 * - 支援手動拖曳掃描框（可調整大小與位置，精準框選全部或局部範圍）
 * - 複用內建門窗 (9 種) 與家具 (32 種) 元件白名單
 * - 內建正交拉直、端點自動吸附與門窗掛牆投影
 */
export const FloorplanImportModal: React.FC<FloorplanImportModalProps> = ({
  isOpen,
  resetNonce = 0,
  activeFloorId,
  defaultWallHeightCm,
  defaultWallThicknessCm,
  hasAiKey,
  onClose,
  onOpenApiSettings,
  onApply,
  onApplyUnderlayOnly,
}) => {
  const { isEn, tr } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewFrameRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    origRect: CropRect;
    boxW: number;
    boxH: number;
  } | null>(null);

  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [imageBase64, setImageBase64] = useState<string>('');
  const [imageMime, setImageMime] = useState<string>('image/jpeg');
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: 1000,
    h: 750,
  });
  const [aspectRatio, setAspectRatio] = useState<number>(0.75);
  const [cropRect, setCropRect] = useState<CropRect>(FULL_CROP);
  const [resultCropRect, setResultCropRect] = useState<CropRect>(FULL_CROP);
  const [previewZoom, setPreviewZoom] = useState<number>(1);
  const [fileName, setFileName] = useState<string>('');

  const [realWidthM, setRealWidthM] = useState<number>(10);
  const [wallHeightCm, setWallHeightCm] = useState<number>(defaultWallHeightCm || 280);
  const [wallThicknessCm, setWallThicknessCm] = useState<number>(
    defaultWallThicknessCm || 15
  );
  const [orthogonalSnap, setOrthogonalSnap] = useState<boolean>(true);
  const [scanMode, setScanMode] = useState<FloorplanScanMode>('precision');
  const [inkBoost, setInkBoost] = useState<number>(1.3);
  const [minWallLengthCm, setMinWallLengthCm] = useState<number>(15);
  const [orthoToleranceDeg, setOrthoToleranceDeg] = useState<number>(6);
  const [cornerSnapCm, setCornerSnapCm] = useState<number>(24);
  const [showAdvancedParams, setShowAdvancedParams] = useState<boolean>(false);
  const [includeWalls, setIncludeWalls] = useState<boolean>(true);
  const [includeOpenings, setIncludeOpenings] = useState<boolean>(true);
  const [includeFurniture, setIncludeFurniture] = useState<boolean>(true);
  const [includeStairs, setIncludeStairs] = useState<boolean>(false);
  const [replaceFloor, setReplaceFloor] = useState<boolean>(false);

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [scanStage, setScanStage] = useState<'idle' | 'walls' | 'furniture' | 'done'>('idle');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [rawResult, setRawResult] = useState<FloorplanRecognitionRaw | null>(null);
  const [croppedDataUrl, setCroppedDataUrl] = useState<string>('');
  const [isCalibrating, setIsCalibrating] = useState<boolean>(false);
  const [calPts, setCalPts] = useState<{ x: number; y: number }[]>([]);
  const [calKnownM, setCalKnownM] = useState<number>(12.5);

  // 當使用者執行「重置畫布」或「開新專案」時，一併清空墨線圖匯入視窗內的底圖與辨識結果
  useEffect(() => {
    if (resetNonce === 0) return;
    setImageDataUrl('');
    setImageBase64('');
    setCroppedDataUrl('');
    setFileName('');
    setRawResult(null);
    setErrorMsg('');
    setCropRect(FULL_CROP);
    setResultCropRect(FULL_CROP);
    setPreviewZoom(1);
    setIsCalibrating(false);
    setCalPts([]);
    setScanStage('idle');
  }, [resetNonce]);

  useEffect(() => {
    if (!isAnalyzing) {
      setElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isAnalyzing]);

  const effectiveAspectRatio = useMemo(() => {
    const cw = Math.max(1, naturalSize.w * resultCropRect.w);
    const ch = Math.max(1, naturalSize.h * resultCropRect.h);
    return ch / cw || aspectRatio;
  }, [naturalSize, resultCropRect, aspectRatio]);

  const builtPreview = useMemo(() => {
    if (!rawResult) return null;
    return buildFloorplanEntities(rawResult, {
      realWidthM,
      aspectRatio: effectiveAspectRatio,
      floorId: activeFloorId,
      wallHeightCm,
      defaultWallThicknessCm: wallThicknessCm,
      orthogonalSnap,
      minWallLengthCm,
      orthoToleranceDeg,
      cornerSnapCm,
      includeWalls,
      includeOpenings,
      includeFurniture,
      includeStairs,
    });
  }, [
    rawResult,
    realWidthM,
    effectiveAspectRatio,
    activeFloorId,
    wallHeightCm,
    wallThicknessCm,
    orthogonalSnap,
    minWallLengthCm,
    orthoToleranceDeg,
    cornerSnapCm,
    includeWalls,
    includeOpenings,
    includeFurniture,
    includeStairs,
  ]);

  const wallSpanInfo = useMemo(() => {
    const shapes = builtPreview?.shapes || [];
    if (shapes.length === 0) return null;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const s of shapes) {
      for (const p of s.points) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
    }
    if (!Number.isFinite(minX)) return null;
    return {
      w: Math.max(0, maxX - minX),
      d: Math.max(0, maxY - minY),
    };
  }, [builtPreview]);

  if (!isOpen) return null;

  const handleFile = (file: File) => {
    const lowerName = (file.name || '').toLowerCase();
    const looksLikeImage =
      file.type.startsWith('image/') ||
      /\.(png|jpe?g|webp|bmp|gif)$/i.test(lowerName);

    if (!looksLikeImage) {
      setErrorMsg(
        tr(
          '請上傳圖片格式的平面墨線圖（PNG、JPG、WebP、BMP）。若為 PDF 請先轉成圖片或截圖後上傳。',
          'Please upload an image floor plan (PNG, JPG, WebP, BMP). For PDFs, convert to an image or screenshot first.'
        )
      );
      return;
    }

    setErrorMsg('');
    setRawResult(null);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onerror = () => {
      setErrorMsg(
        tr('讀取圖檔失敗，請確認檔案未損毀後重試。', 'Failed to read image file. Please try another file.')
      );
    };
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) return;

      const img = new Image();
      img.onerror = () => {
        // 退回直接使用原始 dataUrl
        setImageDataUrl(rawDataUrl);
        const commaIdx = rawDataUrl.indexOf(',');
        setImageBase64(commaIdx >= 0 ? rawDataUrl.slice(commaIdx + 1) : '');
        setImageMime(file.type || 'image/png');
      };
      img.onload = () => {
        const natW = img.naturalWidth || 1000;
        const natH = img.naturalHeight || 750;
        setNaturalSize({ w: natW, h: natH });
        setAspectRatio(natH / natW);
        setCropRect(FULL_CROP);
        setResultCropRect(FULL_CROP);
        setPreviewZoom(1);

        // 自動墊白底並縮放至最長邊 1600px，保留細墨線並解決透明底黑線圖問題
        const maxEdge = 1600;
        const scale = Math.min(1, maxEdge / Math.max(natW, natH));
        const targetW = Math.max(1, Math.round(natW * scale));
        const targetH = Math.max(1, Math.round(natH * scale));

        try {
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, targetW, targetH);
            ctx.drawImage(img, 0, 0, targetW, targetH);
            const normalizedUrl = canvas.toDataURL('image/jpeg', 0.9);
            setImageDataUrl(normalizedUrl);
            setImageMime('image/jpeg');
            const commaIdx = normalizedUrl.indexOf(',');
            setImageBase64(commaIdx >= 0 ? normalizedUrl.slice(commaIdx + 1) : '');
            return;
          }
        } catch {
          // canvas 轉換失敗則退回原檔
        }

        setImageDataUrl(rawDataUrl);
        setImageMime(file.type || 'image/png');
        const commaIdx = rawDataUrl.indexOf(',');
        setImageBase64(commaIdx >= 0 ? rawDataUrl.slice(commaIdx + 1) : '');
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const buildCroppedPayload = async (): Promise<{
    base64: string;
    mimeType: string;
  }> => {
    const isFull =
      Math.abs(cropRect.x) <= 0.002 &&
      Math.abs(cropRect.y) <= 0.002 &&
      Math.abs(cropRect.w - 1) <= 0.004 &&
      Math.abs(cropRect.h - 1) <= 0.004;
    if (isFull && inkBoost <= 1.01) {
      return { base64: imageBase64, mimeType: imageMime };
    }
    if (!imageDataUrl) {
      return { base64: imageBase64, mimeType: imageMime };
    }

    return new Promise((resolve) => {
      const img = new Image();
      img.onerror = () => resolve({ base64: imageBase64, mimeType: imageMime });
      img.onload = () => {
        const iw = img.naturalWidth || naturalSize.w || 1000;
        const ih = img.naturalHeight || naturalSize.h || 750;
        // 支援超出圖片邊界的外擴區域（超出部分自動填充純白留白）
        const sx = cropRect.x * iw;
        const sy = cropRect.y * ih;
        const sw = Math.max(10, cropRect.w * iw);
        const sh = Math.max(10, cropRect.h * ih);

        const maxEdge = 1600;
        const scale = Math.min(1, maxEdge / Math.max(sw, sh));
        const tw = Math.max(1, Math.round(sw * scale));
        const th = Math.max(1, Math.round(sh * scale));

        try {
          const canvas = document.createElement('canvas');
          canvas.width = tw;
          canvas.height = th;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, tw, th);
            ctx.drawImage(
              img,
              -sx * scale,
              -sy * scale,
              iw * scale,
              ih * scale
            );
            // 墨線對比強化：將淺灰／細黑牆線加深為清晰黑色墨線，降低誤漏率
            if (inkBoost > 1.01) {
              const imgData = ctx.getImageData(0, 0, tw, th);
              const d = imgData.data;
              const contrast = inkBoost;
              const darkenThreshold = contrast >= 1.5 ? 165 : 135;
              for (let i = 0; i < d.length; i += 4) {
                const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
                if (lum < darkenThreshold) {
                  const boosted = Math.max(0, (lum - 128) * contrast + 110);
                  const factor = lum > 0 ? boosted / lum : 0;
                  d[i] = Math.min(255, Math.max(0, Math.round(d[i] * factor)));
                  d[i + 1] = Math.min(255, Math.max(0, Math.round(d[i + 1] * factor)));
                  d[i + 2] = Math.min(255, Math.max(0, Math.round(d[i + 2] * factor)));
                } else if (lum > 232) {
                  d[i] = 255;
                  d[i + 1] = 255;
                  d[i + 2] = 255;
                }
              }
              ctx.putImageData(imgData, 0, 0);
            }
            const url = canvas.toDataURL('image/jpeg', 0.92);
            const commaIdx = url.indexOf(',');
            resolve({
              base64: commaIdx >= 0 ? url.slice(commaIdx + 1) : imageBase64,
              mimeType: 'image/jpeg',
            });
            return;
          }
        } catch {
          // 裁切或濾鏡失敗則退回全圖
        }
        resolve({ base64: imageBase64, mimeType: imageMime });
      };
      img.src = imageDataUrl;
    });
  };

  const handleRecognize = async () => {
    if (!imageBase64) {
      setErrorMsg(tr('請先選擇一張平面墨線圖。', 'Please select a floor plan image first.'));
      return;
    }
    setIsAnalyzing(true);
    setScanStage('walls');
    setErrorMsg('');
    const wasShowingResult = Boolean(rawResult);
    setRawResult(null);
    const activeCrop = { ...cropRect };
    try {
      const payload = await buildCroppedPayload();
      const result = await recognizeFloorplanImage(payload.base64, payload.mimeType, {
        forceRefresh: wasShowingResult,
        scanMode,
        inkBoost,
        onProgress: (stage) => setScanStage(stage),
      });
      setResultCropRect(activeCrop);
      setRawResult(result);
      setCroppedDataUrl(`data:${payload.mimeType};base64,${payload.base64}`);
      // 若 AI 從圖面尺寸線讀出真實比例尺，自動套用圖面總寬（避免大格局擠成小方塊）
      if (
        typeof result.estimatedImageWidthM === 'number' &&
        result.estimatedImageWidthM >= 6 &&
        result.estimatedImageWidthM <= 60
      ) {
        setRealWidthM(result.estimatedImageWidthM);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsAnalyzing(false);
      setScanStage('idle');
    }
  };

  const startCropDrag = (mode: DragMode, e: React.PointerEvent) => {
    if (!previewFrameRef.current) return;
    e.stopPropagation();
    e.preventDefault();
    const rect = previewFrameRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    dragStateRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origRect: { ...cropRect },
      boxW: rect.width,
      boxH: rect.height,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onCropDragMove = (e: React.PointerEvent) => {
    const st = dragStateRef.current;
    if (!st) return;
    const dx = (e.clientX - st.startX) / st.boxW;
    const dy = (e.clientY - st.startY) / st.boxH;
    const o = st.origRect;

    if (st.mode === 'move') {
      setCropRect(clampCrop({ x: o.x + dx, y: o.y + dy, w: o.w, h: o.h }));
      return;
    }

    let left = o.x;
    let top = o.y;
    let right = o.x + o.w;
    let bottom = o.y + o.h;

    if (st.mode.includes('w'))
      left = Math.max(-CROP_OVERFLOW_PAD, Math.min(right - MIN_CROP_SIZE, o.x + dx));
    if (st.mode.includes('e'))
      right = Math.min(1 + CROP_OVERFLOW_PAD, Math.max(left + MIN_CROP_SIZE, o.x + o.w + dx));
    if (st.mode.includes('n'))
      top = Math.max(-CROP_OVERFLOW_PAD, Math.min(bottom - MIN_CROP_SIZE, o.y + dy));
    if (st.mode.includes('s'))
      bottom = Math.min(1 + CROP_OVERFLOW_PAD, Math.max(top + MIN_CROP_SIZE, o.y + o.h + dy));

    setCropRect(clampCrop({ x: left, y: top, w: right - left, h: bottom - top }));
  };

  const endCropDrag = () => {
    dragStateRef.current = null;
  };

  const isCropModified =
    Math.abs(cropRect.x) > 0.005 ||
    Math.abs(cropRect.y) > 0.005 ||
    Math.abs(cropRect.w - 1) > 0.01 ||
    Math.abs(cropRect.h - 1) > 0.01;

  const buildUnderlayPayload = async (
    targetCrop: CropRect,
    targetWidthM: number
  ): Promise<FloorplanUnderlayPayload | undefined> => {
    if (!imageDataUrl) return undefined;
    const isFull =
      Math.abs(targetCrop.x) <= 0.002 &&
      Math.abs(targetCrop.y) <= 0.002 &&
      Math.abs(targetCrop.w - 1) <= 0.004 &&
      Math.abs(targetCrop.h - 1) <= 0.004;
    const cw = Math.max(1, naturalSize.w * targetCrop.w);
    const ch = Math.max(1, naturalSize.h * targetCrop.h);
    const hM = targetWidthM * (ch / cw || aspectRatio);

    if (isFull) {
      return {
        dataUrl: imageDataUrl,
        widthM: targetWidthM,
        heightM: hM,
        wallHeightCm,
        wallThicknessCm,
      };
    }
    if (
      croppedDataUrl &&
      Math.abs(targetCrop.x - resultCropRect.x) < 0.002 &&
      Math.abs(targetCrop.y - resultCropRect.y) < 0.002 &&
      Math.abs(targetCrop.w - resultCropRect.w) < 0.002 &&
      Math.abs(targetCrop.h - resultCropRect.h) < 0.002
    ) {
      return {
        dataUrl: croppedDataUrl,
        widthM: targetWidthM,
        heightM: hM,
        wallHeightCm,
        wallThicknessCm,
      };
    }
    const payload = await buildCroppedPayload();
    return {
      dataUrl: `data:${payload.mimeType};base64,${payload.base64}`,
      widthM: targetWidthM,
      heightM: hM,
      wallHeightCm,
      wallThicknessCm,
    };
  };

  const handleConfirmApply = async () => {
    if (!builtPreview) return;
    const underlay = await buildUnderlayPayload(resultCropRect, realWidthM);
    onApply(builtPreview, replaceFloor, underlay);
    onClose();
  };

  const handleUnderlayOnly = async () => {
    if (!imageDataUrl || !onApplyUnderlayOnly) return;
    const underlay = await buildUnderlayPayload(cropRect, realWidthM);
    if (underlay) {
      onApplyUnderlayOnly(underlay);
      onClose();
    }
  };

  const handleCalibrationClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isCalibrating || !previewFrameRef.current) return;
    e.stopPropagation();
    const rect = previewFrameRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setCalPts((prev) => {
      if (prev.length >= 2) return [{ x: nx, y: ny }];
      return [...prev, { x: nx, y: ny }];
    });
  };

  const applyCalibration = () => {
    if (calPts.length < 2) return;
    const [a, b] = calPts;
    const dxPx = (b.x - a.x) * naturalSize.w;
    const dyPx = (b.y - a.y) * naturalSize.h;
    const distPx = Math.hypot(dxPx, dyPx);
    if (distPx < 8 || calKnownM <= 0) return;
    const metersPerPx = calKnownM / distPx;
    const cropWidthPx = naturalSize.w * Math.max(0.08, cropRect.w);
    const exactWidthM = Math.max(2, Math.min(80, Math.round(cropWidthPx * metersPerPx * 10) / 10));
    setRealWidthM(exactWidthM);
    setIsCalibrating(false);
    setCalPts([]);
  };

  const hasAnyEntity =
    Boolean(builtPreview) &&
    ((builtPreview?.shapes.length || 0) > 0 ||
      (builtPreview?.furnitures.length || 0) > 0 ||
      (builtPreview?.circulations?.length || 0) > 0);

  const lowWallsWarning =
    Boolean(rawResult) &&
    (builtPreview?.shapes.length ?? 0) <= 5 &&
    (builtPreview?.furnitures.length ?? 0) >= 8;

  const crowdedFurnitureWarning =
    Boolean(wallSpanInfo) &&
    Math.max(wallSpanInfo?.w ?? 0, wallSpanInfo?.d ?? 0) < 7.5 &&
    (builtPreview?.furnitures.length ?? 0) >= 10;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl">
        {/* 標題列 */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <DraftingCompass className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                {tr('匯入平面墨線圖 → 3D 透視', 'Floor Plan Ink Line → 3D Perspective')}
              </h2>
              <p className="text-[11px] text-slate-400">
                {tr(
                  '辨識牆體、9 種門窗與內建 32 種居家/辦公家具，自動正交拉直並生成可編輯 3D 空間',
                  'Detects walls, 9 openings & 32 home/office furniture items with orthogonal snapping'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 主體雙欄 */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-0 overflow-y-auto md:grid-cols-[1.35fr_1fr]">
          {/* 左欄：底圖上傳與疊圖預覽 */}
          <div className="flex flex-col gap-3 border-b border-slate-800 p-5 md:border-b-0 md:border-r">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) handleFile(file);
              }}
              onWheel={(e) => {
                if (!imageDataUrl) return;
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.15 : -0.15;
                setPreviewZoom((z) =>
                  Math.max(0.5, Math.min(2.5, Math.round((z + delta) * 100) / 100))
                );
              }}
              className={`relative flex min-h-[340px] max-h-[500px] flex-1 rounded-xl border border-dashed border-slate-700 bg-slate-950/70 ${
                imageDataUrl ? 'overflow-auto' : 'items-center justify-center overflow-hidden'
              }`}
            >
              {!imageDataUrl ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center gap-2.5 px-6 py-10 text-center transition hover:text-sky-300"
                >
                  <ImagePlus className="h-9 w-9 text-slate-500" />
                  <span className="text-xs font-medium text-slate-200">
                    {tr('點擊選擇或拖放平面墨線圖', 'Click or drop a floor plan image')}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {tr('支援 PNG / JPG / WebP，線條越清晰準確度越高', 'PNG / JPG / WebP — cleaner linework gives better accuracy')}
                  </span>
                </button>
              ) : (
                <div className="flex min-h-full min-w-full items-center justify-center p-12">
                  <div
                    ref={previewFrameRef}
                    style={{
                      width: `${Math.round(previewZoom * 100)}%`,
                      maxWidth: previewZoom > 1 ? 'none' : '100%',
                    }}
                    className={`relative inline-block shrink-0 select-none rounded-lg bg-white shadow transition-[width] duration-100 ${
                      isCalibrating ? 'cursor-crosshair' : ''
                    }`}
                    onClick={handleCalibrationClick}
                    onPointerMove={onCropDragMove}
                    onPointerUp={endCropDrag}
                    onPointerCancel={endCropDrag}
                  >
                    <img
                      src={imageDataUrl}
                      alt="Floor plan preview"
                      draggable={false}
                      className="block h-auto w-full rounded-lg object-contain"
                    />

                    {/* 掃描範圍外的半透明遮罩（提示使用者未框到的區域不會送出辨識） */}
                    {(() => {
                      const maskTop = Math.max(0, Math.min(1, cropRect.y));
                      const maskLeft = Math.max(0, Math.min(1, cropRect.x));
                      const maskBottom = Math.max(0, Math.min(1, cropRect.y + cropRect.h));
                      const maskRight = Math.max(0, Math.min(1, cropRect.x + cropRect.w));
                      return (
                        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg">
                          <div
                            className="absolute bg-slate-950/45"
                            style={{ left: 0, top: 0, right: 0, height: `${maskTop * 100}%` }}
                          />
                          <div
                            className="absolute bg-slate-950/45"
                            style={{ left: 0, top: `${maskBottom * 100}%`, right: 0, bottom: 0 }}
                          />
                          <div
                            className="absolute bg-slate-950/45"
                            style={{
                              left: 0,
                              top: `${maskTop * 100}%`,
                              width: `${maskLeft * 100}%`,
                              height: `${Math.max(0, maskBottom - maskTop) * 100}%`,
                            }}
                          />
                          <div
                            className="absolute bg-slate-950/45"
                            style={{
                              left: `${maskRight * 100}%`,
                              top: `${maskTop * 100}%`,
                              right: 0,
                              height: `${Math.max(0, maskBottom - maskTop) * 100}%`,
                            }}
                          />
                        </div>
                      );
                    })()}

                    {/* SVG 疊圖預覽辨識結果（精準對齊在辨識當時的掃描框內） */}
                    {rawResult && (
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute"
                        style={{
                          left: `${resultCropRect.x * 100}%`,
                          top: `${resultCropRect.y * 100}%`,
                          width: `${resultCropRect.w * 100}%`,
                          height: `${resultCropRect.h * 100}%`,
                        }}
                      >
                        {includeWalls &&
                          rawResult.walls.map((w, idx) => (
                            <line
                              key={`w-${idx}`}
                              x1={w.x1 * 100}
                              y1={w.y1 * 100}
                              x2={w.x2 * 100}
                              y2={w.y2 * 100}
                              stroke="#2563eb"
                              strokeWidth="1.2"
                              strokeOpacity="0.88"
                              strokeLinecap="round"
                            />
                          ))}
                        {includeOpenings &&
                          rawResult.openings.map((op, idx) => (
                            <circle
                              key={`o-${idx}`}
                              cx={op.x * 100}
                              cy={op.y * 100}
                              r="1.8"
                              fill="#06b6d4"
                              stroke="#ffffff"
                              strokeWidth="0.45"
                            />
                          ))}
                        {includeFurniture &&
                          rawResult.furnitures.map((f, idx) => (
                            <g key={`f-${idx}`}>
                              <circle
                                cx={f.x * 100}
                                cy={f.y * 100}
                                r="1.9"
                                fill="#f59e0b"
                                fillOpacity="0.85"
                                stroke="#0f172a"
                                strokeWidth="0.35"
                              />
                            </g>
                          ))}
                        {includeStairs &&
                          (rawResult.stairs || []).map((st, idx) => (
                          <g key={`st-${idx}`}>
                            <rect
                              x={st.x * 100 - 2.2}
                              y={st.y * 100 - 2.2}
                              width="4.4"
                              height="4.4"
                              rx="0.8"
                              fill="#10b981"
                              fillOpacity="0.88"
                              stroke="#0f172a"
                              strokeWidth="0.4"
                            />
                          </g>
                        ))}
                      </svg>
                    )}

                    {/* 兩點比例尺校正參考線 */}
                    {isCalibrating && calPts.length > 0 && (
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute inset-0 h-full w-full"
                      >
                        {calPts.length === 2 && (
                          <line
                            x1={calPts[0].x * 100}
                            y1={calPts[0].y * 100}
                            x2={calPts[1].x * 100}
                            y2={calPts[1].y * 100}
                            stroke="#ef4444"
                            strokeWidth="0.9"
                            strokeDasharray="2 1"
                          />
                        )}
                        {calPts.map((pt, i) => (
                          <circle
                            key={i}
                            cx={pt.x * 100}
                            cy={pt.y * 100}
                            r="1.6"
                            fill="#ef4444"
                            stroke="#ffffff"
                            strokeWidth="0.45"
                          />
                        ))}
                      </svg>
                    )}

                    {/* 可拖曳調整大小的掃描框（兩點校正比例尺時暫時隱藏以免擋住點擊） */}
                    {!isCalibrating && (
                    <div
                      onPointerDown={(e) => startCropDrag('move', e)}
                      style={{
                        left: `${cropRect.x * 100}%`,
                        top: `${cropRect.y * 100}%`,
                        width: `${cropRect.w * 100}%`,
                        height: `${cropRect.h * 100}%`,
                      }}
                      className="absolute cursor-move border-2 border-sky-400 shadow-[0_0_0_1px_rgba(15,23,42,0.5)] touch-none"
                      title={tr('拖曳移動掃描框，或拉動四角調整大小', 'Drag to move or pull corners to resize scan area')}
                    >
                      {/* 四角控點 */}
                      {(
                        [
                          { m: 'nw', cls: '-left-1.5 -top-1.5 cursor-nwse-resize' },
                          { m: 'ne', cls: '-right-1.5 -top-1.5 cursor-nesw-resize' },
                          { m: 'sw', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                          { m: 'se', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                        ] as { m: DragMode; cls: string }[]
                      ).map((h) => (
                        <div
                          key={h.m}
                          onPointerDown={(e) => startCropDrag(h.m, e)}
                          className={`absolute h-3.5 w-3.5 rounded-sm border-2 border-slate-900 bg-sky-400 shadow ${h.cls}`}
                        />
                      ))}
                      {/* 四邊中點控點 */}
                      {(
                        [
                          { m: 'n', cls: 'left-1/2 -top-1 -translate-x-1/2 h-2 w-6 cursor-ns-resize' },
                          { m: 's', cls: 'left-1/2 -bottom-1 -translate-x-1/2 h-2 w-6 cursor-ns-resize' },
                          { m: 'w', cls: '-left-1 top-1/2 -translate-y-1/2 h-6 w-2 cursor-ew-resize' },
                          { m: 'e', cls: '-right-1 top-1/2 -translate-y-1/2 h-6 w-2 cursor-ew-resize' },
                        ] as { m: DragMode; cls: string }[]
                      ).map((h) => (
                        <div
                          key={h.m}
                          onPointerDown={(e) => startCropDrag(h.m, e)}
                          className={`absolute rounded-full border border-slate-900 bg-sky-300 shadow ${h.cls}`}
                        />
                      ))}
                    </div>
                    )}
                  </div>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.png,.jpg,.jpeg,.webp,.bmp,.gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-3 rounded-sm bg-blue-600" />
                  {tr('牆體', 'Walls')}
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-cyan-500" />
                  {tr('門窗', 'Openings')}
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  {tr('家具', 'Furniture')}
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-emerald-500" />
                  {tr('樓梯', 'Stairs')}
                </span>
              </div>
              {imageDataUrl && (
                <div className="flex flex-wrap items-center gap-2">
                  {/* 縮放控制（滾輪亦可直接縮放） */}
                  <div className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-1 py-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewZoom((z) =>
                          Math.max(0.5, Math.round((z - 0.25) * 100) / 100)
                        )
                      }
                      className="rounded p-0.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                      title={tr('縮小預覽圖', 'Zoom out')}
                    >
                      <ZoomOut className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(1)}
                      className="min-w-[38px] text-center font-mono text-[10px] text-slate-300 hover:text-white"
                      title={tr('重設為 100%', 'Reset zoom to 100%')}
                    >
                      {Math.round(previewZoom * 100)}%
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewZoom((z) =>
                          Math.min(2.5, Math.round((z + 0.25) * 100) / 100)
                        )
                      }
                      className="rounded p-0.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                      title={tr('放大預覽圖', 'Zoom in')}
                    >
                      <ZoomIn className="h-3 w-3" />
                    </button>
                  </div>
                  {isCropModified && (
                    <button
                      type="button"
                      onClick={() => setCropRect(FULL_CROP)}
                      className="rounded-md border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-sky-300 hover:bg-sky-500/20"
                    >
                      {tr('框選全圖', 'Full Image')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1.5 rounded-lg border border-sky-500/60 bg-sky-500/15 px-2.5 py-1 text-[11px] font-medium text-sky-400 transition hover:bg-sky-500/25"
                    title={fileName}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{tr('更換墨線圖', 'Replace Image')}</span>
                  </button>
                  {fileName && (
                    <span
                      className="max-w-[160px] truncate text-[10px] text-slate-400"
                      title={fileName}
                    >
                      {fileName}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 右欄：比例尺、圖層勾選、辨識狀態 */}
          <div className="flex flex-col gap-4 p-5 text-xs">
            {/* API Key 提醒 */}
            {!hasAiKey && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-[11px] text-amber-200">
                <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <div className="space-y-1">
                  <p>{tr('尚未設定 Gemini API Key，辨識功能需要金鑰才能執行。', 'Gemini API Key is required for floor plan recognition.')}</p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenApiSettings();
                    }}
                    className="font-medium text-amber-300 underline hover:text-amber-200"
                  >
                    {tr('前往設定 API 金鑰', 'Open API Key Settings')}
                  </button>
                </div>
              </div>
            )}

            {/* 比例尺與牆體設定 */}
            <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                  <Ruler className="h-3.5 w-3.5 text-sky-400" />
                  {tr('圖面比例尺與牆體規格', 'Scale & Wall Defaults')}
                </div>
                {imageDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCalibrating((v) => !v);
                      setCalPts([]);
                    }}
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                      isCalibrating
                        ? 'border-rose-500 bg-rose-500/20 text-rose-400'
                        : 'border-sky-500/50 bg-sky-500/10 text-sky-400 hover:bg-sky-500/20'
                    }`}
                  >
                    {isCalibrating
                      ? tr('取消校正', 'Cancel')
                      : tr('兩點校正比例尺', '2-Pt Calibrate')}
                  </button>
                )}
              </div>
              {isCalibrating && (
                <div className="space-y-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2 text-[10px] text-rose-300">
                  <p>
                    {calPts.length === 0
                      ? tr('① 請在左側圖上點選已知長度的起點（例如 12.5m 外牆左端）', '1. Click start point of a known length on the image')
                      : calPts.length === 1
                        ? tr('② 再點選終點（例如外牆右端）', '2. Click end point of that length')
                        : tr('③ 輸入實際公尺數並套用校正：', '3. Enter actual meters and apply:')}
                  </p>
                  {calPts.length === 2 && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0.5}
                        max={80}
                        step={0.1}
                        value={calKnownM}
                        onChange={(e) => setCalKnownM(Math.max(0.5, Number(e.target.value) || 1))}
                        className="w-20 rounded border border-rose-500/50 bg-slate-900 px-1.5 py-0.5 text-slate-100"
                      />
                      <span>m</span>
                      <button
                        type="button"
                        onClick={applyCalibration}
                        className="ml-auto rounded bg-rose-600 px-2 py-0.5 font-medium text-white hover:bg-rose-500"
                      >
                        {tr('套用比例', 'Apply')}
                      </button>
                    </div>
                  )}
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="block text-[10px] text-slate-400">
                    {tr('圖面總寬 (m)', 'Width (m)')}
                  </span>
                  <input
                    type="number"
                    min={2}
                    max={80}
                    step={0.5}
                    value={realWidthM}
                    onChange={(e) =>
                      setRealWidthM(Math.max(2, Number(e.target.value) || 10))
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] text-slate-400">
                    {tr('牆高 (cm)', 'Height (cm)')}
                  </span>
                  <input
                    type="number"
                    min={100}
                    max={600}
                    step={10}
                    value={wallHeightCm}
                    onChange={(e) =>
                      setWallHeightCm(Math.max(100, Number(e.target.value) || 280))
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] text-slate-400">
                    {tr('牆厚 (cm)', 'Thick (cm)')}
                  </span>
                  <input
                    type="number"
                    min={8}
                    max={35}
                    step={1}
                    value={wallThicknessCm}
                    onChange={(e) =>
                      setWallThicknessCm(Math.max(8, Number(e.target.value) || 15))
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                  />
                </label>
              </div>
              <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={orthogonalSnap}
                  onChange={(e) => setOrthogonalSnap(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-800 text-sky-500"
                />
                {tr('自動正交拉直與牆角端點吸附', 'Orthogonal straighten & corner snap')}
              </label>

              {/* 掃描精度與墨線強化參數 */}
              <div className="space-y-2 border-t border-slate-800/80 pt-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-slate-300">
                    {tr('掃描精度模式', 'Scan Precision')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAdvancedParams((v) => !v)}
                    className="flex items-center gap-1 text-[10px] text-sky-400 hover:text-sky-300"
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    {tr('進階參數', 'Advanced')}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setScanMode('precision')}
                    className={`rounded-lg border px-2 py-1.5 font-medium transition ${
                      scanMode === 'precision'
                        ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    {tr('高精度雙階段 (推薦)', 'High Precision (2-Pass)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScanMode('fast')}
                    className={`rounded-lg border px-2 py-1.5 font-medium transition ${
                      scanMode === 'fast'
                        ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    {tr('快速單階段', 'Fast (1-Pass)')}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                  {[
                    { val: 1.0, label: tr('原圖對比', 'Normal') },
                    { val: 1.3, label: tr('墨線強化', 'Boost') },
                    { val: 1.6, label: tr('超黑去灰', 'Strong Ink') },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setInkBoost(opt.val)}
                      className={`rounded-md border px-1.5 py-1 transition ${
                        Math.abs(inkBoost - opt.val) < 0.05
                          ? 'border-emerald-500/70 bg-emerald-500/15 font-medium text-emerald-300'
                          : 'border-slate-700 bg-slate-900 text-slate-400 hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {showAdvancedParams && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <label className="space-y-1">
                      <span className="block text-[10px] text-slate-400">
                        {tr('最短牆 (cm)', 'Min Wall')}
                      </span>
                      <input
                        type="number"
                        min={8}
                        max={60}
                        step={1}
                        value={minWallLengthCm}
                        onChange={(e) =>
                          setMinWallLengthCm(
                            Math.max(8, Math.min(60, Number(e.target.value) || 15))
                          )
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-[10px] text-slate-400">
                        {tr('拉直角 (°)', 'Ortho (°)')}
                      </span>
                      <input
                        type="number"
                        min={2}
                        max={15}
                        step={1}
                        value={orthoToleranceDeg}
                        onChange={(e) =>
                          setOrthoToleranceDeg(
                            Math.max(2, Math.min(15, Number(e.target.value) || 6))
                          )
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-[10px] text-slate-400">
                        {tr('吸附 (cm)', 'Snap (cm)')}
                      </span>
                      <input
                        type="number"
                        min={8}
                        max={45}
                        step={2}
                        value={cornerSnapCm}
                        onChange={(e) =>
                          setCornerSnapCm(
                            Math.max(8, Math.min(45, Number(e.target.value) || 24))
                          )
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>

            {/* 生成圖層勾選 */}
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Layers className="h-3.5 w-3.5 text-sky-400" />
                {tr('生成項目選擇', 'Layers to Generate')}
              </div>
              <div className="space-y-1.5 text-[11px]">
                <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1 hover:bg-slate-900">
                  <span className="flex items-center gap-2 text-slate-200">
                    <input
                      type="checkbox"
                      checked={includeWalls}
                      onChange={(e) => setIncludeWalls(e.target.checked)}
                    />
                    {tr('建築牆體結構', 'Architectural Walls')}
                  </span>
                  {rawResult && (
                    <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] text-blue-300">
                      {builtPreview?.shapes.length ?? 0}
                    </span>
                  )}
                </label>
                <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1 hover:bg-slate-900">
                  <span className="flex items-center gap-2 text-slate-200">
                    <input
                      type="checkbox"
                      checked={includeOpenings}
                      onChange={(e) => setIncludeOpenings(e.target.checked)}
                    />
                    {tr('門窗與開孔（含推拉門）', 'Doors, Windows & Sliding Doors')}
                  </span>
                  {rawResult && (
                    <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] text-cyan-300">
                      {builtPreview?.openings.length ?? 0}
                    </span>
                  )}
                </label>
                <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1 hover:bg-slate-900">
                  <span className="flex items-center gap-2 text-slate-200">
                    <input
                      type="checkbox"
                      checked={includeFurniture}
                      onChange={(e) => setIncludeFurniture(e.target.checked)}
                    />
                    {tr('居家與辦公家具（32 種內建元件）', 'Home & Office Furniture (32 built-in items)')}
                  </span>
                  {rawResult && (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                      {builtPreview?.furnitures.length ?? 0}
                    </span>
                  )}
                </label>
                <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1 hover:bg-slate-900">
                  <span className="flex items-center gap-2 text-slate-200">
                    <input
                      type="checkbox"
                      checked={includeStairs}
                      onChange={(e) => setIncludeStairs(e.target.checked)}
                    />
                    {tr('樓梯辨識（直梯・L 型・U 型・螺旋梯）', 'Stairs Recognition (Straight / L / U / Spiral)')}
                  </span>
                  {rawResult && (
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">
                      {builtPreview?.circulations?.length ?? 0}
                    </span>
                  )}
                </label>
              </div>
              <label className="flex cursor-pointer items-center gap-2 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
                <input
                  type="checkbox"
                  checked={replaceFloor}
                  onChange={(e) => setReplaceFloor(e.target.checked)}
                />
                {tr('取代當前樓層現有物件（可用 Ctrl+Z 復原）', 'Replace current floor items (undoable via Ctrl+Z)')}
              </label>
            </div>

            {/* 錯誤訊息 */}
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-[11px] text-rose-200">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 辨識結果摘要 */}
            {rawResult && (
              <div className="space-y-1.5 rounded-xl border border-emerald-600/40 bg-emerald-500/15 p-3 text-[11px] text-emerald-700 dark:text-emerald-200">
                <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                  <Check className="h-3.5 w-3.5" />
                  {tr('辨識完成，可核對左側疊圖後套用', 'Recognition complete — review overlay and apply')}
                </div>
                {wallSpanInfo && (
                  <p className="font-mono text-[10px] text-emerald-800/90 dark:text-emerald-200/90">
                    {tr(
                      `辨識建築尺寸：約 ${wallSpanInfo.w.toFixed(1)}m × ${wallSpanInfo.d.toFixed(1)}m${
                        rawResult.estimatedImageWidthM
                          ? `（已自動偵測圖寬 ${rawResult.estimatedImageWidthM}m）`
                          : ''
                      }`,
                      `Detected footprint: ~${wallSpanInfo.w.toFixed(1)}m × ${wallSpanInfo.d.toFixed(1)}m${
                        rawResult.estimatedImageWidthM
                          ? ` (auto width ${rawResult.estimatedImageWidthM}m)`
                          : ''
                      }`
                    )}
                  </p>
                )}
                {rawResult.summary && (
                  <p className="font-medium text-emerald-900/90 dark:text-emerald-100/90">
                    {isEn && /[\u4e00-\u9fff]/.test(rawResult.summary)
                      ? `Detected ${builtPreview?.shapes.length ?? 0} walls, ${builtPreview?.openings.length ?? 0} openings, and ${builtPreview?.furnitures.length ?? 0} furniture items.`
                      : rawResult.summary}
                  </p>
                )}
              </div>
            )}

            {/* 漏抓牆體或比例過小警示 */}
            {(lowWallsWarning || crowdedFurnitureWarning) && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/50 bg-amber-500/15 p-2.5 text-[11px] text-amber-800 dark:text-amber-200">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  {lowWallsWarning
                    ? tr(
                        '此次僅偵測到少數外牆，可能遺漏室內隔間牆。建議將掃描框貼齊牆體（裁掉外圍空白與尺寸線），改選「原圖對比」後再按「重新辨識」。',
                        'Only a few outer walls were detected. Crop closer to the building walls, try "Normal" contrast, and click Re-analyze.'
                      )
                    : tr(
                        '目前建築尺寸偏小、家具可能擠在一起。請將上方「Width (m) / 圖面總寬」調大（例如 16~22m）或縮小掃描框貼齊建築外牆。',
                        'Detected footprint looks too small for this many furniture items. Increase "Width (m)" or crop tightly around the walls.'
                      )}
                </span>
              </div>
            )}

            {/* 底部操作按鈕 */}
            <div className="mt-auto flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={!imageBase64 || isAnalyzing}
                onClick={handleRecognize}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-medium text-slate-100 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                    {scanMode === 'precision' && scanStage === 'furniture'
                      ? tr(
                          `步驟 2/2：對照內建家具元件... (${elapsedSec}s)`,
                          `Step 2/2: Matching furniture items... (${elapsedSec}s)`
                        )
                      : scanMode === 'precision'
                        ? tr(
                            `步驟 1/2：高精度掃描牆體與門窗... (${elapsedSec}s)`,
                            `Step 1/2: Scanning walls & openings... (${elapsedSec}s)`
                          )
                        : tr(
                            `正在分析墨線圖結構... (${elapsedSec}s)`,
                            `Analyzing floor plan linework... (${elapsedSec}s)`
                          )}
                  </>
                ) : rawResult ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" />
                    {tr('重新辨識平面圖', 'Re-analyze Floor Plan')}
                  </>
                ) : (
                  <>
                    <DraftingCompass className="h-4 w-4 text-sky-400" />
                    {tr('辨識牆體・門窗・家具', 'Detect Walls, Openings & Furniture')}
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={!hasAnyEntity || isAnalyzing}
                onClick={handleConfirmApply}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 py-2.5 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Check className="h-4 w-4" />
                {tr('生成 3D 透視空間（含 2D 描圖底圖）', 'Generate 3D + 2D Tracing Underlay')}
              </button>

              {onApplyUnderlayOnly && (
                <button
                  type="button"
                  disabled={!imageDataUrl || isAnalyzing}
                  onClick={handleUnderlayOnly}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-600 bg-transparent py-2 text-[11px] font-medium text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ImagePlus className="h-3.5 w-3.5 text-sky-400" />
                  {tr('不跑 AI，僅墊入為 2D 描圖底圖', 'Load as 2D Tracing Underlay Only')}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
