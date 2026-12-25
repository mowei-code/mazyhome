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
  X,
} from 'lucide-react';
import { useLanguage } from '../../utils/i18n';
import {
  buildFloorplanEntities,
  recognizeFloorplanImage,
  type FloorplanBuildResult,
  type FloorplanRecognitionRaw,
} from '../../utils/floorplanTo3d';

interface FloorplanImportModalProps {
  isOpen: boolean;
  activeFloorId: string;
  defaultWallHeightCm: number;
  defaultWallThicknessCm: number;
  hasAiKey: boolean;
  onClose: () => void;
  onOpenApiSettings: () => void;
  onApply: (result: FloorplanBuildResult, replaceCurrentFloor: boolean) => void;
}

/**
 * 平面墨線圖匯入並生成 3D 透視空間視窗
 * - 複用內建門窗 (6 種) 與家具 (24 種) 元件白名單
 * - 內建正交拉直、端點自動吸附與門窗掛牆投影
 */
export const FloorplanImportModal: React.FC<FloorplanImportModalProps> = ({
  isOpen,
  activeFloorId,
  defaultWallHeightCm,
  defaultWallThicknessCm,
  hasAiKey,
  onClose,
  onOpenApiSettings,
  onApply,
}) => {
  const { isEn, tr } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [imageBase64, setImageBase64] = useState<string>('');
  const [imageMime, setImageMime] = useState<string>('image/png');
  const [aspectRatio, setAspectRatio] = useState<number>(0.75);
  const [fileName, setFileName] = useState<string>('');

  const [realWidthM, setRealWidthM] = useState<number>(10);
  const [wallHeightCm, setWallHeightCm] = useState<number>(defaultWallHeightCm || 280);
  const [wallThicknessCm, setWallThicknessCm] = useState<number>(
    defaultWallThicknessCm || 15
  );
  const [orthogonalSnap, setOrthogonalSnap] = useState<boolean>(true);
  const [includeWalls, setIncludeWalls] = useState<boolean>(true);
  const [includeOpenings, setIncludeOpenings] = useState<boolean>(true);
  const [includeFurniture, setIncludeFurniture] = useState<boolean>(true);
  const [replaceFloor, setReplaceFloor] = useState<boolean>(false);

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [rawResult, setRawResult] = useState<FloorplanRecognitionRaw | null>(null);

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

  const builtPreview = useMemo(() => {
    if (!rawResult) return null;
    return buildFloorplanEntities(rawResult, {
      realWidthM,
      aspectRatio,
      floorId: activeFloorId,
      wallHeightCm,
      defaultWallThicknessCm: wallThicknessCm,
      orthogonalSnap,
      includeWalls,
      includeOpenings,
      includeFurniture,
    });
  }, [
    rawResult,
    realWidthM,
    aspectRatio,
    activeFloorId,
    wallHeightCm,
    wallThicknessCm,
    orthogonalSnap,
    includeWalls,
    includeOpenings,
    includeFurniture,
  ]);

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
        setAspectRatio(natH / natW);

        // 自動墊白底並縮放至最長邊 1280px，加速辨識且解決透明底黑線圖問題
        const maxEdge = 1280;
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

  const handleRecognize = async () => {
    if (!imageBase64) {
      setErrorMsg(tr('請先選擇一張平面墨線圖。', 'Please select a floor plan image first.'));
      return;
    }
    setIsAnalyzing(true);
    setErrorMsg('');
    setRawResult(null);
    try {
      const result = await recognizeFloorplanImage(imageBase64, imageMime, {
        forceRefresh: Boolean(rawResult),
      });
      setRawResult(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConfirmApply = () => {
    if (!builtPreview) return;
    onApply(builtPreview, replaceFloor);
    onClose();
  };

  const hasAnyEntity =
    Boolean(builtPreview) &&
    ((builtPreview?.shapes.length || 0) > 0 ||
      (builtPreview?.furnitures.length || 0) > 0);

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
              className="relative flex min-h-[320px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-700 bg-slate-950/70"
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
                <div className="relative flex h-full w-full items-center justify-center p-2">
                  <div className="relative inline-block max-h-[460px] max-w-full overflow-hidden rounded-lg bg-white shadow">
                    <img
                      src={imageDataUrl}
                      alt="Floor plan preview"
                      className="block max-h-[460px] w-auto object-contain"
                    />
                    {/* SVG 疊圖預覽辨識結果 */}
                    {rawResult && (
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute inset-0 h-full w-full"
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
                      </svg>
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
              </div>
              {imageDataUrl && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-sky-400 hover:text-sky-300"
                >
                  {tr(`更換圖片 (${fileName})`, `Replace (${fileName})`)}
                </button>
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
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Ruler className="h-3.5 w-3.5 text-sky-400" />
                {tr('圖面比例尺與牆體規格', 'Scale & Wall Defaults')}
              </div>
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
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-[11px] text-emerald-200">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-emerald-300">
                  <Check className="h-3.5 w-3.5" />
                  {tr('辨識完成，可核對左側疊圖後套用', 'Recognition complete — review overlay and apply')}
                </div>
                {rawResult.summary && (
                  <p className="text-emerald-100/90">
                    {isEn && /[\u4e00-\u9fff]/.test(rawResult.summary)
                      ? `Detected ${builtPreview?.shapes.length ?? 0} walls, ${builtPreview?.openings.length ?? 0} openings, and ${builtPreview?.furnitures.length ?? 0} furniture items.`
                      : rawResult.summary}
                  </p>
                )}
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
                    {tr(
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
                {tr('生成 3D 透視空間', 'Generate 3D Perspective')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
