import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  PenTool,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DimensionUnit,
  FloorLevel,
  FurnitureItem,
  ImportedModelItem,
  OpeningItem,
  Shape2DItem,
  VerticalItem,
} from '../../types/scene';
import type { AppLanguage } from '../../utils/i18n';
import {
  buildBlueprintSvg,
  exportBlueprintDxf,
  exportBlueprintMarkdown,
  exportBlueprintPdf,
  exportBlueprintPng,
  exportBlueprintSvg,
  getDefaultBlueprintMetadata,
  saveBlueprintMetadata,
  type BlueprintColorStyle,
  type BlueprintFloorPayload,
  type BlueprintMetadata,
  type BlueprintOptions,
  type BlueprintOrientation,
  type BlueprintPaperSize,
  type BlueprintScaleMode,
} from '../../utils/blueprintExport';

interface BlueprintExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: AppLanguage;
  unit: DimensionUnit;
  northAngleDeg: number;
  floors: FloorLevel[];
  activeFloorId: string;
  shapes: Shape2DItem[];
  openings: OpeningItem[];
  circulations: VerticalItem[];
  furnitures: FurnitureItem[];
  importedModels: ImportedModelItem[];
}

export const BlueprintExportModal: React.FC<BlueprintExportModalProps> = ({
  isOpen,
  onClose,
  language,
  unit,
  northAngleDeg,
  floors,
  activeFloorId,
  shapes,
  openings,
  circulations,
  furnitures,
  importedModels,
}) => {
  const isEn = language === 'en-US';
  const tr = (zh: string, en: string) => (isEn ? en : zh);

  const activeFloor = useMemo(
    () => floors.find((f) => f.id === activeFloorId) ?? floors[0],
    [floors, activeFloorId]
  );

  const [paperSize, setPaperSize] = useState<BlueprintPaperSize>('a3');
  const [orientation, setOrientation] =
    useState<BlueprintOrientation>('landscape');
  const [colorStyle, setColorStyle] =
    useState<BlueprintColorStyle>('monochrome');
  const [scaleMode, setScaleMode] = useState<BlueprintScaleMode>('fit');
  const [floorScope, setFloorScope] = useState<'active' | 'all'>('active');
  const [previewFloorId, setPreviewFloorId] = useState<string>(activeFloorId);

  const [includeGrid, setIncludeGrid] = useState(false);
  const [includeDimensions, setIncludeDimensions] = useState(true);
  const [includeOpenings, setIncludeOpenings] = useState(true);
  const [includeCirculations, setIncludeCirculations] = useState(true);
  const [includeFurniture, setIncludeFurniture] = useState(true);

  const [meta, setMeta] = useState<BlueprintMetadata>(() =>
    getDefaultBlueprintMetadata(activeFloor?.name || '1F')
  );
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState('');

  // 手寫簽名畫板狀態
  const [signingTarget, setSigningTarget] = useState<
    'client' | 'designer' | null
  >(null);
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingSigRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    setPreviewFloorId(activeFloorId);
    setStatusNotice('');
  }, [isOpen, activeFloorId]);

  useEffect(() => {
    saveBlueprintMetadata(meta);
  }, [meta]);

  const floorPayloads: BlueprintFloorPayload[] = useMemo(() => {
    const targetFloors =
      floorScope === 'all'
        ? floors
        : floors.filter((f) => f.id === (activeFloor?.id ?? activeFloorId));
    return targetFloors.map((fl) => {
      const flShapes = shapes.filter((s) => s.floorId === fl.id);
      const flShapeIds = new Set(flShapes.map((s) => s.id));
      return {
        floor: fl,
        shapes: flShapes,
        openings: openings.filter((o) => flShapeIds.has(o.wallId)),
        circulations: circulations.filter((c) => c.floorId === fl.id),
        furnitures: furnitures.filter((f) => f.floorId === fl.id),
        importedModels: importedModels.filter((m) => m.floorId === fl.id),
      };
    });
  }, [
    floorScope,
    floors,
    activeFloor,
    activeFloorId,
    shapes,
    openings,
    circulations,
    furnitures,
    importedModels,
  ]);

  const options: BlueprintOptions = useMemo(
    () => ({
      paperSize,
      orientation,
      colorStyle,
      scaleMode,
      includeGrid,
      includeDimensions,
      includeOpenings,
      includeCirculations,
      includeFurniture,
      northAngleDeg,
      unit,
      language,
    }),
    [
      paperSize,
      orientation,
      colorStyle,
      scaleMode,
      includeGrid,
      includeDimensions,
      includeOpenings,
      includeCirculations,
      includeFurniture,
      northAngleDeg,
      unit,
      language,
    ]
  );

  const previewPayload = useMemo(() => {
    return (
      floorPayloads.find((p) => p.floor.id === previewFloorId) ??
      floorPayloads[0]
    );
  }, [floorPayloads, previewFloorId]);

  const previewResult = useMemo(() => {
    if (!previewPayload) return null;
    const idx = Math.max(
      0,
      floorPayloads.findIndex((p) => p.floor.id === previewPayload.floor.id)
    );
    return buildBlueprintSvg(
      previewPayload,
      meta,
      options,
      idx,
      floorPayloads.length
    );
  }, [previewPayload, floorPayloads, meta, options]);

  if (!isOpen) return null;

  const startSigDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    isDrawingSigRef.current = true;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const moveSigDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingSigRef.current) return;
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endSigDraw = () => {
    isDrawingSigRef.current = false;
  };

  const clearSigCanvas = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const saveSigCanvas = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas || !signingTarget) return;
    const dataUrl = canvas.toDataURL('image/png');
    setMeta((prev) =>
      signingTarget === 'client'
        ? { ...prev, clientSignatureDataUrl: dataUrl }
        : { ...prev, designerSignatureDataUrl: dataUrl }
    );
    setSigningTarget(null);
  };

  const handleExport = async (
    fmt: 'pdf' | 'png' | 'svg' | 'dxf' | 'md'
  ) => {
    if (!previewPayload) return;
    setIsExporting(fmt);
    setStatusNotice('');
    try {
      if (fmt === 'pdf') {
        await exportBlueprintPdf(floorPayloads, meta, options);
        setStatusNotice(
          tr(
            `已匯出 ${paperSize.toUpperCase()} 標準施工圖紙 (.pdf)`,
            `Exported ${paperSize.toUpperCase()} Blueprint (.pdf)`
          )
        );
      } else if (fmt === 'png') {
        await exportBlueprintPng(previewPayload, meta, options);
        setStatusNotice(tr('已匯出高解析墨線圖 (.png)', 'Exported High-Res Sheet (.png)'));
      } else if (fmt === 'svg') {
        exportBlueprintSvg(previewPayload, meta, options);
        setStatusNotice(tr('已匯出向量圖紙 (.svg)', 'Exported Vector Sheet (.svg)'));
      } else if (fmt === 'dxf') {
        exportBlueprintDxf(previewPayload, meta, options);
        setStatusNotice(tr('已匯出 CAD 圖框檔 (.dxf)', 'Exported CAD Title Block (.dxf)'));
      } else if (fmt === 'md') {
        exportBlueprintMarkdown(floorPayloads, meta, options);
        setStatusNotice(tr('已匯出工程規格清單 (.md)', 'Exported Spec Sheet (.md)'));
      }
    } catch (err) {
      setStatusNotice(
        tr(
          `匯出失敗：${err instanceof Error ? err.message : '未知錯誤'}`,
          `Export failed: ${err instanceof Error ? err.message : 'Unknown error'}`
        )
      );
    } finally {
      setIsExporting(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm">
      <div className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 text-slate-100 shadow-2xl">
        {/* 頂部標題列 */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400">
              <Printer className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                {tr(
                  '專業工程圖紙與墨線設計稿輸出（A3 / A4 圖框・業主簽核）',
                  'Professional Blueprint & Title Block Export (A3 / A4)'
                )}
              </h2>
              <p className="text-[11px] text-slate-400">
                {tr(
                  '支援標準比例圖框、指北針、比例尺條、業主簽名欄與印表機 / 繪圖機直出格式',
                  'Includes standard border, scale bar, north arrow, client signature block & print-ready PDF'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 主體雙欄：左側即時預覽 / 右側設定與圖簽填寫 */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* 左側預覽區 */}
          <div className="flex min-h-0 flex-1 flex-col border-b border-slate-800 bg-slate-950/70 p-4 lg:border-b-0 lg:border-r">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-300">
                  {tr('圖紙即時預覽', 'Sheet Preview')}
                </span>
                {previewResult && (
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                    {paperSize.toUpperCase()}{' '}
                    {orientation === 'landscape'
                      ? tr('橫式', 'Landscape')
                      : tr('直式', 'Portrait')}{' '}
                    ({previewResult.widthMm}×{previewResult.heightMm}mm ·{' '}
                    {previewResult.computedScaleLabel})
                  </span>
                )}
              </div>
              {floorPayloads.length > 1 && (
                <div className="flex items-center gap-1">
                  {floorPayloads.map((p) => (
                    <button
                      key={p.floor.id}
                      type="button"
                      onClick={() => setPreviewFloorId(p.floor.id)}
                      className={`rounded px-2 py-0.5 text-[11px] transition ${
                        previewPayload?.floor.id === p.floor.id
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {p.floor.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              {previewResult && (
                <div
                  className="max-h-full max-w-full overflow-hidden rounded bg-white shadow-2xl"
                  style={{
                    aspectRatio: `${previewResult.widthMm} / ${previewResult.heightMm}`,
                    width:
                      orientation === 'landscape' ? '100%' : 'auto',
                    height:
                      orientation === 'portrait' ? '100%' : 'auto',
                  }}
                  dangerouslySetInnerHTML={{
                    __html: previewResult.svg.replace(
                      /<svg([^>]*)>/,
                      '<svg$1 style="width:100%;height:100%;display:block;">'
                    ),
                  }}
                />
              )}
            </div>
          </div>

          {/* 右側設定與表單 */}
          <div className="flex w-full shrink-0 flex-col overflow-y-auto p-4 lg:w-[400px]">
            <div className="space-y-3.5 text-xs">
              {/* 1. 紙張與版面設定 */}
              <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="font-semibold text-slate-200">
                  {tr('1. 紙張規格與出圖樣式', '1. Paper & Style')}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="grid grid-cols-2 gap-1">
                    {(['a3', 'a4'] as BlueprintPaperSize[]).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setPaperSize(sz)}
                        className={`rounded-lg border py-1.5 font-mono text-[11px] font-semibold uppercase transition ${
                          paperSize === sz
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                            : 'border-slate-700 bg-slate-800/80 text-slate-300'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        ['landscape', tr('橫式', 'Landscape')],
                        ['portrait', tr('直式', 'Portrait')],
                      ] as const
                    ).map(([ori, label]) => (
                      <button
                        key={ori}
                        type="button"
                        onClick={() => setOrientation(ori)}
                        className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                          orientation === ori
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                            : 'border-slate-700 bg-slate-800/80 text-slate-300'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={scaleMode}
                    onChange={(e) =>
                      setScaleMode(e.target.value as BlueprintScaleMode)
                    }
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-[11px] text-slate-200"
                  >
                    <option value="fit">
                      {tr('自動滿版置中 (Fit)', 'Auto Fit')}
                    </option>
                    <option value="1:50">1:50</option>
                    <option value="1:100">1:100</option>
                    <option value="1:150">1:150</option>
                    <option value="1:200">1:200</option>
                  </select>
                  <select
                    value={colorStyle}
                    onChange={(e) =>
                      setColorStyle(e.target.value as BlueprintColorStyle)
                    }
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-[11px] text-slate-200"
                  >
                    <option value="monochrome">
                      {tr('專業黑白建築墨線', 'Monochrome Blueprint')}
                    </option>
                    <option value="colored">
                      {tr('保留 2D 彩色填色', 'Colored 2D Plan')}
                    </option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                  <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
                    <input
                      type="checkbox"
                      checked={floorScope === 'all'}
                      onChange={(e) =>
                        setFloorScope(e.target.checked ? 'all' : 'active')
                      }
                    />
                    {tr('多樓層批次輸出', 'All Floors (Multi-page)')}
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
                    <input
                      type="checkbox"
                      checked={includeGrid}
                      onChange={(e) => setIncludeGrid(e.target.checked)}
                    />
                    {tr('顯示淡灰格線', 'Light Grid')}
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
                    <input
                      type="checkbox"
                      checked={includeOpenings}
                      onChange={(e) => setIncludeOpenings(e.target.checked)}
                    />
                    {tr('門窗開口符號', 'Doors & Windows')}
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
                    <input
                      type="checkbox"
                      checked={includeCirculations}
                      onChange={(e) => setIncludeCirculations(e.target.checked)}
                    />
                    {tr('樓梯與電梯', 'Stairs & Elevators')}
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
                    <input
                      type="checkbox"
                      checked={includeFurniture}
                      onChange={(e) => setIncludeFurniture(e.target.checked)}
                    />
                    {tr('家具設備外框', 'Furniture Outlines')}
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
                    <input
                      type="checkbox"
                      checked={includeDimensions}
                      onChange={(e) => setIncludeDimensions(e.target.checked)}
                    />
                    {tr('尺寸與文字標註', 'Dimensions & Text')}
                  </label>
                </div>
              </div>

              {/* 2. 專案標題欄（圖簽）與業主簽名 */}
              <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="font-semibold text-slate-200">
                  {tr('2. 專案圖簽資料與業主簽核', '2. Title Block & Signatures')}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="col-span-2 block">
                    <span className="mb-0.5 block text-[10px] text-slate-400">
                      {tr('專案 / 案名', 'Project Name')}
                    </span>
                    <input
                      type="text"
                      value={meta.projectName}
                      onChange={(e) =>
                        setMeta((m) => ({ ...m, projectName: e.target.value }))
                      }
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-0.5 block text-[10px] text-slate-400">
                      {tr('專案業主', 'Client Name')}
                    </span>
                    <input
                      type="text"
                      placeholder={tr('選填', 'Optional')}
                      value={meta.clientName}
                      onChange={(e) =>
                        setMeta((m) => ({ ...m, clientName: e.target.value }))
                      }
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-0.5 block text-[10px] text-slate-400">
                      {tr('工程地點', 'Location')}
                    </span>
                    <input
                      type="text"
                      placeholder={tr('選填', 'Optional')}
                      value={meta.location}
                      onChange={(e) =>
                        setMeta((m) => ({ ...m, location: e.target.value }))
                      }
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-0.5 block text-[10px] text-slate-400">
                      {tr('圖面名稱', 'Drawing Title')}
                    </span>
                    <input
                      type="text"
                      value={meta.drawingTitle}
                      onChange={(e) =>
                        setMeta((m) => ({ ...m, drawingTitle: e.target.value }))
                      }
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-0.5 block text-[10px] text-slate-400">
                      {tr('設計 / 繪圖單位', 'Designer')}
                    </span>
                    <input
                      type="text"
                      value={meta.designer}
                      onChange={(e) =>
                        setMeta((m) => ({ ...m, designer: e.target.value }))
                      }
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="block">
                      <span className="mb-0.5 block text-[10px] text-slate-400">
                        {tr('圖號', 'Dwg No.')}
                      </span>
                      <input
                        type="text"
                        value={meta.drawingNo}
                        onChange={(e) =>
                          setMeta((m) => ({ ...m, drawingNo: e.target.value }))
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-100"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-0.5 block text-[10px] text-slate-400">
                        {tr('版次', 'Rev.')}
                      </span>
                      <input
                        type="text"
                        value={meta.revision}
                        onChange={(e) =>
                          setMeta((m) => ({ ...m, revision: e.target.value }))
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-100"
                      />
                    </label>
                  </div>
                  <label className="block">
                    <span className="mb-0.5 block text-[10px] text-slate-400">
                      {tr('出圖日期', 'Date')}
                    </span>
                    <input
                      type="date"
                      value={meta.date}
                      onChange={(e) =>
                        setMeta((m) => ({ ...m, date: e.target.value }))
                      }
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-100"
                    />
                  </label>
                </div>

                {/* 數位簽名（可選，不填則保留紙本親簽格） */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSigningTarget('client')}
                      className="flex flex-1 items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-[10px] text-slate-200 hover:border-sky-400"
                    >
                      <PenTool className="h-3 w-3 text-sky-400" />
                      {meta.clientSignatureDataUrl
                        ? tr('重簽業主簽名', 'Re-sign Client')
                        : tr('業主手寫簽名', 'Client Sign')}
                    </button>
                    {meta.clientSignatureDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setMeta((m) => ({
                            ...m,
                            clientSignatureDataUrl: undefined,
                          }))
                        }
                        className="rounded border border-slate-700 bg-slate-800 p-1.5 text-slate-400 hover:text-rose-400"
                        title={tr('清除簽名', 'Clear')}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSigningTarget('designer')}
                      className="flex flex-1 items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-[10px] text-slate-200 hover:border-sky-400"
                    >
                      <PenTool className="h-3 w-3 text-emerald-400" />
                      {meta.designerSignatureDataUrl
                        ? tr('重簽設計簽章', 'Re-sign Designer')
                        : tr('設計者簽章', 'Designer Sign')}
                    </button>
                    {meta.designerSignatureDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setMeta((m) => ({
                            ...m,
                            designerSignatureDataUrl: undefined,
                          }))
                        }
                        className="rounded border border-slate-700 bg-slate-800 p-1.5 text-slate-400 hover:text-rose-400"
                        title={tr('清除簽名', 'Clear')}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 手寫簽名彈出面板 */}
              {signingTarget && (
                <div className="space-y-2 rounded-xl border border-sky-500/50 bg-slate-950 p-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-sky-300">
                    <span>
                      {signingTarget === 'client'
                        ? tr('請手寫「專案業主確認簽名」', 'Draw Client Signature')
                        : tr('請手寫「設計 / 核准簽章」', 'Draw Designer Signature')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSigningTarget(null)}
                      className="text-slate-400 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <canvas
                    ref={sigCanvasRef}
                    width={360}
                    height={110}
                    onPointerDown={startSigDraw}
                    onPointerMove={moveSigDraw}
                    onPointerUp={endSigDraw}
                    onPointerLeave={endSigDraw}
                    className="h-24 w-full cursor-crosshair touch-none rounded border border-slate-700 bg-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={clearSigCanvas}
                      className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
                    >
                      {tr('清除重寫', 'Clear')}
                    </button>
                    <button
                      type="button"
                      onClick={saveSigCanvas}
                      className="flex items-center gap-1 rounded bg-sky-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-sky-500"
                    >
                      <Check className="h-3 w-3" />
                      {tr('套用簽名', 'Apply')}
                    </button>
                  </div>
                </div>
              )}

              {/* 3. 下載格式按鈕列 */}
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={isExporting !== null}
                  onClick={() => handleExport('pdf')}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 py-2.5 text-xs font-bold text-white shadow-lg transition hover:bg-sky-500 disabled:opacity-50"
                >
                  <Printer className="h-4 w-4" />
                  {isExporting === 'pdf'
                    ? tr('正在產生標準 PDF 圖紙...', 'Generating PDF...')
                    : tr(
                        `輸出 ${paperSize.toUpperCase()} 標準圖紙 (.pdf)`,
                        `Export ${paperSize.toUpperCase()} Blueprint (.pdf)`
                      )}
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isExporting !== null}
                    onClick={() => handleExport('png')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 py-2 text-[11px] font-medium text-slate-200 hover:border-sky-400"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-amber-400" />
                    {tr('白底墨線圖 (.png)', 'Hi-Res (.png)')}
                  </button>
                  <button
                    type="button"
                    disabled={isExporting !== null}
                    onClick={() => handleExport('svg')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 py-2 text-[11px] font-medium text-slate-200 hover:border-sky-400"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-400" />
                    {tr('向量圖紙 (.svg)', 'Vector (.svg)')}
                  </button>
                  <button
                    type="button"
                    disabled={isExporting !== null}
                    onClick={() => handleExport('dxf')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 py-2 text-[11px] font-medium text-slate-200 hover:border-sky-400"
                  >
                    <FileCode2 className="h-3.5 w-3.5 text-sky-400" />
                    {tr('CAD 圖框 (.dxf)', 'CAD (.dxf)')}
                  </button>
                  <button
                    type="button"
                    disabled={isExporting !== null}
                    onClick={() => handleExport('md')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 py-2 text-[11px] font-medium text-slate-200 hover:border-sky-400"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-purple-400" />
                    {tr('工程清單 (.md)', 'Spec (.md)')}
                  </button>
                </div>

                {statusNotice && (
                  <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-[11px] text-emerald-200">
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span>{statusNotice}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
