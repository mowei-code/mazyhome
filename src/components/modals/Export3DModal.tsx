import React, { useRef, useState } from 'react';
import {
  Box,
  Check,
  CheckCircle2,
  Download,
  Globe,
  Layers,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import { useLanguage } from '../../utils/i18n';
import type { Export3DFormat, Export3DOptions } from '../../utils/exporters';

interface Export3DModalProps {
  isOpen: boolean;
  isExporting: boolean;
  onClose: () => void;
  onExport: (format: Export3DFormat, options: Export3DOptions) => void;
  onOpenWebAR: () => void;
}

const FORMAT_TABS: Array<{
  id: Export3DFormat;
  label: string;
  badgeZh: string;
  badgeEn: string;
  readyZh: string;
  readyEn: string;
  descZh: string;
  descEn: string;
  targets: string[];
  icon: React.ReactNode;
}> = [
  {
    id: 'glb',
    label: 'GLB / glTF',
    badgeZh: 'GLB 2.0 (二進位 glTF)',
    badgeEn: 'GLB 2.0 (Binary glTF)',
    readyZh: 'Web 與 AR 就緒',
    readyEn: 'Web & AR Ready',
    descZh:
      '通用二進位 3D 格式，完整支援現代瀏覽器、WebAR 平台與即時遊戲引擎，將幾何體、PBR 材質與貼圖整合於單一檔案。',
    descEn:
      'Binary glTF — Universal 3D format supported by modern browsers, AR platforms, and real-time game engines. Consolidates geometry, PBR materials, and textures into one compact file.',
    targets: [
      'Chrome / WebXR',
      'Safari 16+',
      'Scene Viewer',
      'Three.js / Babylon',
      'Unity & Unreal',
    ],
    icon: <Box className="h-3.5 w-3.5" />,
  },
  {
    id: 'usdz',
    label: 'USDZ / USD',
    badgeZh: 'USDZ (Apple AR 專用)',
    badgeEn: 'USDZ (Apple AR Quick Look)',
    readyZh: 'iOS / iPadOS AR',
    readyEn: 'iOS / iPadOS AR',
    descZh:
      'Apple 生態系原生 AR 格式，自動將材質轉換為標準 PBR 相容結構，並支援節點動畫與 UsdLux 光源，供 iPhone / iPad Quick Look 實景擺放預覽。',
    descEn:
      'Native Apple AR package with PBR compatibility, transform animations, and UsdLux lighting for iPhone / iPad Quick Look placement.',
    targets: ['iOS Quick Look', 'iPadOS AR', 'visionOS', 'Reality Composer'],
    icon: <Globe className="h-3.5 w-3.5" />,
  },
  {
    id: 'obj',
    label: 'OBJ',
    badgeZh: 'Wavefront OBJ',
    badgeEn: 'Wavefront OBJ',
    readyZh: '通用 CAD 網格',
    readyEn: 'Universal Mesh',
    descZh:
      '跨平台標準純幾何網格格式，適用於 SketchUp、Blender、Rhino、3ds Max 等建模軟體進行後續編輯。',
    descEn:
      'Standard cross-platform geometry format widely supported by Blender, SketchUp, Rhino, and 3ds Max.',
    targets: ['Blender', 'SketchUp', 'Rhino', '3ds Max'],
    icon: <Layers className="h-3.5 w-3.5" />,
  },
  {
    id: 'fbx',
    label: 'FBX',
    badgeZh: 'FBX (透過相容格式匯出)',
    badgeEn: 'FBX (Compat Export)',
    readyZh: '建議 GLB / OBJ',
    readyEn: 'Via GLB / OBJ',
    descZh:
      '瀏覽器端未內建原生 FBX 編碼器，點擊匯出時將自動為您下載高相容性的 GLB 2.0 檔案，可直接無損匯入 Blender / Unity / Unreal。',
    descEn:
      'Native FBX encoding is unavailable in-browser; exporting will download a lossless GLB 2.0 file ready for direct import into Blender, Unity, and Unreal.',
    targets: ['Blender', 'Unity', 'Unreal Engine', 'Maya'],
    icon: <Share2 className="h-3.5 w-3.5" />,
  },
  {
    id: 'dae',
    label: 'DAE',
    badgeZh: 'COLLADA DAE (相容格式)',
    badgeEn: 'COLLADA DAE (Compat)',
    readyZh: '建議 OBJ / GLB',
    readyEn: 'Via OBJ / GLB',
    descZh:
      '瀏覽器端未內建原生 DAE 編碼器，點擊匯出時將自動改為輸出通用 OBJ 網格檔案，方便匯入 SketchUp 等建築軟體。',
    descEn:
      'Native DAE encoding is unavailable in-browser; exporting will download a universal OBJ mesh for SketchUp and CAD workflows.',
    targets: ['SketchUp', 'Blender', 'ArchiCAD'],
    icon: <Share2 className="h-3.5 w-3.5" />,
  },
];

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`relative h-5 w-9 shrink-0 rounded-full transition ${
      checked ? 'bg-sky-500' : 'bg-slate-600'
    }`}
  >
    <span
      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
        checked ? 'left-[18px]' : 'left-0.5'
      }`}
    />
  </button>
);

export const Export3DModal: React.FC<Export3DModalProps> = ({
  isOpen,
  isExporting,
  onClose,
  onExport,
  onOpenWebAR,
}) => {
  const { isEn } = useLanguage();
  const [activeFormat, setActiveFormat] = useState<Export3DFormat>('glb');
  const [includeHidden, setIncludeHidden] = useState(false);
  const [mergeCoplanar, setMergeCoplanar] = useState(true);
  const [exportOutlines, setExportOutlines] = useState(true);
  const [embedTextures, setEmbedTextures] = useState(true);
  const [maxTextureSize, setMaxTextureSize] = useState(2048);
  const [textureFormat, setTextureFormat] = useState<'webp-png' | 'png' | 'jpeg'>(
    'webp-png'
  );
  const [dracoCompression, setDracoCompression] = useState(true);
  const [dracoLevel, setDracoLevel] = useState(7);
  const [includeAnimations, setIncludeAnimations] = useState(true);
  const [includeLights, setIncludeLights] = useState(true);
  const [showLightBulbs, setShowLightBulbs] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const [dragPos, setDragPos] = useState<{ left: number; top: number } | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
  } | null>(null);

  if (!isOpen) return null;

  const currentTab =
    FORMAT_TABS.find((t) => t.id === activeFormat) ?? FORMAT_TABS[0];

  const currentOptions: Export3DOptions = {
    includeHidden,
    mergeCoplanar,
    exportOutlines,
    embedTextures,
    maxTextureSize,
    textureFormat,
    dracoCompression,
    dracoLevel,
    includeAnimations,
    includeLights,
    showLightBulbs,
  };

  const primaryLabel =
    activeFormat === 'glb'
      ? isEn
        ? 'Export GLB'
        : '匯出 GLB'
      : activeFormat === 'usdz'
        ? isEn
          ? 'Export USDZ'
          : '匯出 USDZ'
        : activeFormat === 'obj'
          ? isEn
            ? 'Export OBJ'
            : '匯出 OBJ'
          : activeFormat === 'fbx'
            ? isEn
              ? 'Export GLB (for FBX)'
              : '匯出相容 GLB'
            : isEn
              ? 'Export OBJ (for DAE)'
              : '匯出相容 OBJ';

  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        ref={modalRef}
        style={
          dragPos
            ? {
                position: 'fixed',
                left: `${dragPos.left}px`,
                top: `${dragPos.top}px`,
                margin: 0,
              }
            : undefined
        }
        className="pointer-events-auto flex max-h-[90vh] w-full max-w-[660px] flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/98 text-slate-100 shadow-2xl backdrop-blur-md"
      >
        {/* 頂部藍色進度條裝飾 */}
        <div className="h-0.5 w-full bg-slate-800">
          <div className="h-full w-2/5 bg-sky-500" />
        </div>

        {/* 標題列（按住可拖曳移動視窗） */}
        <div
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            const el = modalRef.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            dragRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              origLeft: rect.left,
              origTop: rect.top,
            };
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!dragRef.current || !modalRef.current) return;
            const rect = modalRef.current.getBoundingClientRect();
            const nextLeft = Math.max(
              8,
              Math.min(
                window.innerWidth - rect.width - 8,
                dragRef.current.origLeft + (e.clientX - dragRef.current.startX)
              )
            );
            const nextTop = Math.max(
              8,
              Math.min(
                window.innerHeight - rect.height - 8,
                dragRef.current.origTop + (e.clientY - dragRef.current.startY)
              )
            );
            setDragPos({ left: nextLeft, top: nextTop });
          }}
          onPointerUp={() => {
            dragRef.current = null;
          }}
          onPointerCancel={() => {
            dragRef.current = null;
          }}
          className="flex cursor-grab select-none items-center justify-between border-b border-slate-800 px-5 py-3.5 touch-none active:cursor-grabbing"
          title={isEn ? 'Drag to move window' : '按住拖曳移動視窗'}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/15 text-sky-400">
              <Box className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                {isEn ? 'Export 3D / AR Model' : '匯出 3D / AR 模型'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isEn
                  ? 'Choose format and configure export settings'
                  : '選擇輸出格式並自訂幾何、材質與動畫匯出參數'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label={isEn ? 'Close' : '關閉'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 格式分頁列 */}
        <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-800 px-4">
          {FORMAT_TABS.map((tab) => {
            const active = activeFormat === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFormat(tab.id)}
                className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition ${
                  active
                    ? 'border-sky-500 bg-sky-500/10 text-sky-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* 中央可捲動參數區 */}
        <div className="ipad-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
          {/* 格式說明資訊卡片 */}
          <div className="space-y-2 rounded-xl border border-slate-700/70 bg-slate-950/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
                {isEn ? currentTab.badgeEn : currentTab.badgeZh}
              </span>
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {isEn ? currentTab.readyEn : currentTab.readyZh}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-300">
              {isEn ? currentTab.descEn : currentTab.descZh}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[10px] text-slate-400">
              <span className="font-medium text-slate-300">
                {isEn ? 'Target Support:' : '支援平台：'}
              </span>
              {currentTab.targets.map((target) => (
                <span
                  key={target}
                  className="flex items-center gap-1 text-emerald-400"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {target}
                </span>
              ))}
            </div>
          </div>

          {/* GEOMETRY */}
          <section className="space-y-2.5 border-b border-slate-800 pb-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {isEn ? 'Geometry' : '幾何結構 (GEOMETRY)'}
            </h3>

            {[
              {
                checked: includeHidden,
                onChange: setIncludeHidden,
                title: isEn ? 'Include Hidden Objects' : '包含隱藏物件',
                desc: isEn
                  ? 'Export objects currently turned off or hidden in layer visibility'
                  : '一併匯出目前隱藏或關閉可見性的圖層與物件',
              },
              {
                checked: mergeCoplanar,
                onChange: setMergeCoplanar,
                title: isEn ? 'Merge Coplanar Vertices' : '合併共面頂點',
                desc: isEn
                  ? 'Optimizes polygon density and cleans redundant vertex edges'
                  : '最佳化多邊形密度並清理冗餘頂點邊緣',
              },
              {
                checked: exportOutlines,
                onChange: setExportOutlines,
                title: isEn ? 'Export Outlines & CAD Edges' : '匯出輪廓與 CAD 邊線',
                desc: isEn
                  ? 'Preserve vector wireframe contour line data'
                  : '保留向量線框與建築輪廓邊線資訊',
              },
            ].map((row) => (
              <div
                key={row.title}
                onClick={() => row.onChange(!row.checked)}
                className="flex cursor-pointer items-center justify-between gap-4 rounded-lg py-0.5 transition hover:bg-slate-800/40"
              >
                <div>
                  <div className="text-xs font-medium text-slate-100">
                    {row.title}
                  </div>
                  <div className="text-[10px] text-slate-400">{row.desc}</div>
                </div>
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                    row.checked
                      ? 'border-sky-500 bg-sky-500 text-white'
                      : 'border-slate-600 bg-slate-950'
                  }`}
                >
                  {row.checked && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
              </div>
            ))}
          </section>

          {/* TEXTURES & MATERIALS */}
          <section className="space-y-3 border-b border-slate-800 pb-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {isEn ? 'Textures & Materials' : '貼圖與材質 (TEXTURES & MATERIALS)'}
            </h3>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-slate-100">
                  {isEn ? 'Embed Textures' : '內嵌材質貼圖'}
                </div>
                <div className="text-[10px] text-slate-400">
                  {isEn
                    ? 'Bundle diffuse, normal, and roughness maps directly into the GLB'
                    : '將色彩、凹凸與粗糙度貼圖直接封裝進模型檔案內'}
                </div>
              </div>
              <ToggleSwitch
                checked={embedTextures}
                onChange={setEmbedTextures}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="block text-[10px] text-slate-400">
                  {isEn ? 'Max Texture Resolution' : '最大貼圖解析度'}
                </span>
                <select
                  value={maxTextureSize}
                  onChange={(e) => setMaxTextureSize(Number(e.target.value))}
                  disabled={!embedTextures}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 disabled:opacity-40"
                >
                  <option value={1024}>1024 × 1024</option>
                  <option value={2048}>2048 × 2048</option>
                  <option value={4096}>4096 × 4096</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[10px] text-slate-400">
                  {isEn ? 'Texture Format' : '貼圖格式'}
                </span>
                <select
                  value={textureFormat}
                  onChange={(e) =>
                    setTextureFormat(
                      e.target.value as 'webp-png' | 'png' | 'jpeg'
                    )
                  }
                  disabled={!embedTextures}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 disabled:opacity-40"
                >
                  <option value="webp-png">WebP / PNG Lossless</option>
                  <option value="png">PNG Lossless</option>
                  <option value="jpeg">JPEG (Smaller Size)</option>
                </select>
              </label>
            </div>
          </section>

          {/* COMPRESSION */}
          <section className="space-y-3 border-b border-slate-800 pb-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {isEn ? 'Compression' : '幾何壓縮 (COMPRESSION)'}
            </h3>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-slate-100">
                  {isEn ? 'Draco Mesh Compression' : 'Draco 網格壓縮'}
                </div>
                <div className="text-[10px] text-slate-400">
                  {isEn
                    ? 'Google Draco geometric compression algorithms (~65% reduction)'
                    : '啟用最佳化壓縮參數（約可縮小檔案體積 65%）'}
                </div>
              </div>
              <ToggleSwitch
                checked={dracoCompression}
                onChange={setDracoCompression}
              />
            </div>

            {dracoCompression && (
              <div className="flex items-center gap-3">
                <span className="shrink-0 text-[10px] text-slate-400">
                  {isEn ? 'Level:' : '壓縮等級：'}
                </span>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={dracoLevel}
                  onChange={(e) => setDracoLevel(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
                <span className="shrink-0 font-mono text-[11px] font-medium text-sky-400">
                  Level {dracoLevel} / 10
                </span>
              </div>
            )}
          </section>

          {/* ANIMATIONS & RIGS */}
          <section className="space-y-2.5 border-b border-slate-800 pb-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {isEn ? 'Animations & Rigs' : '動畫與骨架 (ANIMATIONS & RIGS)'}
            </h3>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-slate-100">
                  {isEn ? 'Include Keyframe Animations (GLB & USDZ)' : '包含關鍵影格動畫（GLB 與 USDZ）'}
                </div>
                <div className="text-[10px] text-slate-400">
                  {isEn
                    ? 'Preserve animations in GLB and bake node transform animations into USDZ'
                    : '保留 GLB 骨架／動畫片段，並同步輸出節點變形動畫至 USDZ'}
                </div>
              </div>
              <ToggleSwitch
                checked={includeAnimations}
                onChange={setIncludeAnimations}
              />
            </div>
          </section>

          {/* LIGHTING & AR BULBS */}
          <section className="space-y-2.5">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {isEn ? 'Lighting & AR Bulbs' : '光線光源與 AR 發光體 (LIGHTING)'}
            </h3>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-slate-100">
                  {isEn ? 'Include Scene Lights (GLB & USDZ)' : '包含場景燈光光源（GLB 與 USDZ）'}
                </div>
                <div className="text-[10px] text-slate-400">
                  {isEn
                    ? 'Export KHR_lights_punctual for GLB and UsdLux lights for USDZ'
                    : '隨檔輸出 GLB 實體燈光與 USDZ 標準 UsdLux 光源'}
                </div>
              </div>
              <ToggleSwitch
                checked={includeLights}
                onChange={setIncludeLights}
              />
            </div>

            {includeLights && (
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-slate-100">
                    {isEn ? 'Show Glowing Light Bulb Mesh in AR' : '匯出時顯示燈泡發光體（AR 可見小球）'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {isEn
                      ? 'Add a small emissive bulb sphere at each light position (turn off to hide)'
                      : '於燈光位置附加自發光小球（關閉即可隱藏，僅留純光源）'}
                  </div>
                </div>
                <ToggleSwitch
                  checked={showLightBulbs}
                  onChange={setShowLightBulbs}
                />
              </div>
            )}
          </section>
        </div>

        {/* 底部操作列 */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900/95 px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              {isEn ? 'Cancel' : '取消'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWebAR();
              }}
              className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-300 transition hover:bg-sky-500/25"
            >
              <Smartphone className="h-3.5 w-3.5" />
              {isEn ? 'QR AR Preview' : 'AR 掃描預覽'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => onExport('usdz', currentOptions)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-slate-700 disabled:opacity-45"
            >
              <Globe className="h-3.5 w-3.5 text-sky-400" />
              {isEn ? 'Export USDZ for AR' : '匯出 USDZ (AR)'}
            </button>
            <button
              type="button"
              disabled={isExporting}
              onClick={() => onExport(activeFormat, currentOptions)}
              className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-400 disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              {isExporting
                ? isEn
                  ? 'Exporting...'
                  : '匯出中...'
                : primaryLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
