import React, { useRef, useState } from 'react';
import {
  Box,
  Check,
  FolderPlus,
  Loader2,
  PackagePlus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { FURNITURE_CATEGORIES } from '../../types/scene';
import { import3DModelWithTopView } from '../../utils/cadIo';
import {
  deleteCustomComponent,
  saveCustomCategory,
  saveCustomComponent,
  type CustomComponentCategory,
  type CustomComponentItem,
} from '../../utils/customComponentsStore';
import { useLanguage } from '../../utils/i18n';

interface CustomComponentModalProps {
  isOpen: boolean;
  customCategories: CustomComponentCategory[];
  customComponents: CustomComponentItem[];
  onClose: () => void;
  onUpdated: (
    nextItems: CustomComponentItem[],
    nextCategories: CustomComponentCategory[]
  ) => void;
  onPlaceCustomComponent: (item: CustomComponentItem) => void;
}

export const CustomComponentModal: React.FC<CustomComponentModalProps> = ({
  isOpen,
  customCategories,
  customComponents,
  onClose,
  onUpdated,
  onPlaceCustomComponent,
}) => {
  const { isEn, language } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [name, setName] = useState('');
  const [format, setFormat] = useState<'glb' | 'gltf' | 'fbx' | 'usdz'>('glb');
  const [widthCm, setWidthCm] = useState<number>(100);
  const [depthCm, setDepthCm] = useState<number>(60);
  const [heightCm, setHeightCm] = useState<number>(80);
  const [defaultRotationDeg, setDefaultRotationDeg] = useState<number>(0);
  const [rawDims, setRawDims] = useState<{
    rawWidthM: number;
    rawDepthM: number;
    rawHeightM: number;
    baseScale: number;
    topViewDataUrl?: string;
    parts?: CustomComponentItem['parts'];
  } | null>(null);

  const [categoryId, setCategoryId] = useState<string>('living');
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const builtInCatLabels: Record<string, string> = {
    living: isEn ? 'Living & Entry' : '客廳玄關',
    bedroom: isEn ? 'Bedroom' : '臥室家具',
    dining: isEn ? 'Dining & Kitchen' : '餐廚陽台',
    study: isEn ? 'Study & Office' : '書房辦公',
    bathroom: isEn ? 'Bathroom' : '衛浴設備',
  };

  const getCategoryLabel = (cid: string): string => {
    if (builtInCatLabels[cid]) return builtInCatLabels[cid];
    return customCategories.find((c) => c.id === cid)?.label ?? cid;
  };

  const handleFilePicked = async (file: File) => {
    setErrorMsg('');
    setParsing(true);
    try {
      const parsed = await import3DModelWithTopView(file, 'floor-1');
      if (parsed.objectUrl.startsWith('blob:')) {
        URL.revokeObjectURL(parsed.objectUrl);
      }
      setSelectedFile(file);
      setFormat(parsed.format);
      setName(parsed.name || file.name.replace(/\.[^.]+$/, ''));
      setWidthCm(Math.max(5, Math.round(parsed.widthM * 100)));
      setDepthCm(Math.max(5, Math.round(parsed.depthM * 100)));
      setHeightCm(Math.max(5, Math.round(parsed.heightM * 100)));
      setRawDims({
        rawWidthM: Math.max(0.05, parsed.widthM),
        rawDepthM: Math.max(0.05, parsed.depthM),
        rawHeightM: Math.max(0.05, parsed.heightM),
        baseScale: parsed.baseScale ?? parsed.scale ?? 1,
        topViewDataUrl: parsed.topViewDataUrl,
        parts: parsed.parts,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to parse 3D model file'
            : '解析 3D 模型檔案失敗，請確認格式為 .glb / .usdz'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleSave = async (placeAfterSave: boolean) => {
    if (!selectedFile || !rawDims) {
      setErrorMsg(
        isEn
          ? 'Please import a .glb or .usdz file first.'
          : '請先選擇要匯入的 .glb 或 .usdz 模型檔案。'
      );
      return;
    }
    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMsg(isEn ? 'Please enter a component name.' : '請輸入元件名稱。');
      return;
    }

    let finalCategoryId = categoryId;
    let nextCategories = [...customCategories];
    if (isCreatingCategory) {
      const catLabel = newCategoryName.trim();
      if (!catLabel) {
        setErrorMsg(
          isEn
            ? 'Please enter a custom category name.'
            : '請輸入自創分類名稱。'
        );
        return;
      }
      const createdCat = saveCustomCategory(catLabel);
      if (!nextCategories.some((c) => c.id === createdCat.id)) {
        nextCategories = [...nextCategories, createdCat];
      }
      finalCategoryId = createdCat.id;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const item: CustomComponentItem = {
        id: `custom-comp-${Date.now().toString(36)}`,
        name: cleanName,
        format,
        categoryId: finalCategoryId,
        widthCm: Math.max(5, Math.round(Number(widthCm) || 100)),
        depthCm: Math.max(5, Math.round(Number(depthCm) || 60)),
        heightCm: Math.max(5, Math.round(Number(heightCm) || 80)),
        defaultRotationDeg: Math.round(((Number(defaultRotationDeg) || 0) % 360 + 360) % 360),
        rawWidthM: rawDims.rawWidthM,
        rawDepthM: rawDims.rawDepthM,
        rawHeightM: rawDims.rawHeightM,
        baseScale: rawDims.baseScale,
        topViewDataUrl: rawDims.topViewDataUrl,
        parts: rawDims.parts,
        createdAt: new Date().toISOString(),
      };

      const nextItems = await saveCustomComponent(item, selectedFile);
      onUpdated(nextItems, nextCategories);

      // 重置表單方便繼續新增下一個元件
      setSelectedFile(null);
      setRawDims(null);
      setName('');
      setIsCreatingCategory(false);
      setNewCategoryName('');
      setCategoryId(finalCategoryId);

      if (placeAfterSave) {
        onClose();
        onPlaceCustomComponent(item);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to save custom component'
            : '儲存自製元件失敗'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const nextItems = await deleteCustomComponent(id);
    onUpdated(nextItems, customCategories);
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-[540px] flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/98 text-slate-100 shadow-2xl">
        {/* 頂部標題列 */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <PackagePlus className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold">
              {isEn ? 'Create Custom Component' : '自製元件（擴充設備元件庫）'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-4 text-xs">
          {/* 1. 匯入 GLB / USDZ 檔案 */}
          <div className="space-y-2">
            <label className="block text-[11px] font-medium text-slate-300">
              {isEn
                ? '1. Import 3D Model (.GLB / .USDZ)'
                : '1. 匯入 3D 模型檔（支援 .GLB / .USDZ / .GLTF / .FBX）'}
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".glb,.gltf,.usdz,.fbx"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFilePicked(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={parsing}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-emerald-500/50 bg-emerald-500/10 px-3.5 py-2.5 text-left transition hover:bg-emerald-500/20 disabled:opacity-60"
            >
              <div className="flex items-center gap-2.5">
                {parsing ? (
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
                ) : (
                  <Upload className="h-5 w-5 text-emerald-400" />
                )}
                <div>
                  <div className="font-medium text-emerald-200">
                    {parsing
                      ? isEn
                        ? 'Parsing 3D model...'
                        : '正在解析模型尺寸與上視圖...'
                      : selectedFile
                        ? selectedFile.name
                        : isEn
                          ? 'Click to choose .GLB or .USDZ file'
                          : '點擊選擇 .GLB 或 .USDZ 檔案'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {rawDims
                      ? isEn
                        ? `Detected size: ${Math.round(rawDims.rawWidthM * 100)} × ${Math.round(rawDims.rawDepthM * 100)} × ${Math.round(rawDims.rawHeightM * 100)} cm`
                        : `偵測原始尺寸：${Math.round(rawDims.rawWidthM * 100)} × ${Math.round(rawDims.rawDepthM * 100)} × ${Math.round(rawDims.rawHeightM * 100)} cm`
                      : isEn
                        ? 'Auto-generates 2D top view and stores into your library'
                        : '自動擷取 2D 俯視縮圖並永久儲存至元件庫'}
                  </div>
                </div>
              </div>
              {rawDims?.topViewDataUrl && (
                <img
                  src={rawDims.topViewDataUrl}
                  alt="Preview"
                  className="h-11 w-11 shrink-0 rounded-lg border border-slate-700 bg-slate-950/60 object-contain p-0.5"
                />
              )}
            </button>
          </div>

          {/* 2. 取名字與定尺寸 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                {isEn ? '2. Component Name' : '2. 元件名稱'}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isEn ? 'e.g. Custom Sofa' : '例如：訂製雙人沙發'}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                {isEn ? '3. Dimensions (cm)' : '3. 設定尺寸（公分 cm）'}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <span className="mb-0.5 block text-[9px] text-slate-400">
                    {isEn ? 'W' : '寬'}
                  </span>
                  <input
                    type="number"
                    min={5}
                    max={2000}
                    value={widthCm}
                    onChange={(e) => setWidthCm(Number(e.target.value))}
                    className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[11px] text-slate-100"
                  />
                </div>
                <div>
                  <span className="mb-0.5 block text-[9px] text-slate-400">
                    {isEn ? 'D' : '深'}
                  </span>
                  <input
                    type="number"
                    min={5}
                    max={2000}
                    value={depthCm}
                    onChange={(e) => setDepthCm(Number(e.target.value))}
                    className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[11px] text-slate-100"
                  />
                </div>
                <div>
                  <span className="mb-0.5 block text-[9px] text-slate-400">
                    {isEn ? 'H' : '高'}
                  </span>
                  <input
                    type="number"
                    min={5}
                    max={2000}
                    value={heightCm}
                    onChange={(e) => setHeightCm(Number(e.target.value))}
                    className="w-full rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[11px] text-slate-100"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 3.5 預設方向角度 */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-medium text-slate-300">
                {isEn ? 'Default Rotation (°)' : '預設方向角度 (°)'}
              </label>
              <div className="flex items-center gap-1">
                {[0, 90, 180, 270].map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => setDefaultRotationDeg(deg)}
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-mono transition ${
                      defaultRotationDeg === deg
                        ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                        : 'border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
            </div>
            <input
              type="number"
              min={-360}
              max={360}
              step={5}
              value={defaultRotationDeg}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setDefaultRotationDeg(Number.isFinite(v) ? v : 0);
              }}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-emerald-400"
              placeholder="0"
            />
          </div>

          {/* 4. 選擇目標分類或自創分類 */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-medium text-slate-300">
                {isEn ? '4. Target Category' : '4. 放入分類（置於右側設備元件欄）'}
              </label>
              <button
                type="button"
                onClick={() => setIsCreatingCategory((v) => !v)}
                className="flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:underline"
              >
                <FolderPlus className="h-3 w-3" />
                {isCreatingCategory
                  ? isEn
                    ? 'Choose Existing'
                    : '改選現有分類'
                  : isEn
                    ? '+ New Category'
                    : '+ 自創分類'}
              </button>
            </div>

            {isCreatingCategory ? (
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder={
                  isEn
                    ? 'Enter new category name (e.g. Balcony / Decor)'
                    : '輸入自創分類名稱（例如：戶外景觀 / 系統櫃）'
                }
                className="w-full rounded-lg border border-sky-500/60 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-400"
              />
            ) : (
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-100"
              >
                {FURNITURE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {builtInCatLabels[c.id] ?? c.id}
                  </option>
                ))}
                {customCategories.map((cc) => (
                  <option key={cc.id} value={cc.id}>
                    {cc.label}（{language === 'en-US' ? 'Custom' : '自創'}）
                  </option>
                ))}
              </select>
            )}
          </div>

          {errorMsg && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-[11px] text-rose-200">
              {errorMsg}
            </p>
          )}

          {/* 儲存操作按鈕 */}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={saving || parsing || !rawDims}
              onClick={() => handleSave(false)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-45"
            >
              <Check className="h-3.5 w-3.5" />
              {isEn ? 'Save to Category' : '儲存至分類'}
            </button>
            <button
              type="button"
              disabled={saving || parsing || !rawDims}
              onClick={() => handleSave(true)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-45"
            >
              <Box className="h-3.5 w-3.5" />
              {isEn ? 'Save & Place Now' : '儲存並立即擺放'}
            </button>
          </div>

          {/* 已建立的自製元件清單 */}
          {customComponents.length > 0 && (
            <div className="space-y-1.5 border-t border-slate-800 pt-3">
              <div className="text-[11px] font-semibold text-slate-300">
                {isEn
                  ? `Saved Custom Components (${customComponents.length})`
                  : `已儲存的自製元件 (${customComponents.length})`}
              </div>
              <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                {customComponents.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {item.topViewDataUrl ? (
                        <img
                          src={item.topViewDataUrl}
                          alt={item.name}
                          className="h-7 w-7 shrink-0 rounded border border-slate-700 bg-slate-900 object-contain"
                        />
                      ) : (
                        <Box className="h-5 w-5 shrink-0 text-emerald-400" />
                      )}
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-200">
                          {item.name}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {getCategoryLabel(item.categoryId)} · {item.widthCm}×
                          {item.depthCm}×{item.heightCm}cm
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onPlaceCustomComponent(item);
                        }}
                        className="rounded border border-emerald-500/40 bg-emerald-600/20 px-2 py-1 text-[10px] font-medium text-emerald-200 hover:bg-emerald-600/35"
                      >
                        {isEn ? 'Place' : '擺放'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="rounded p-1 text-rose-400 hover:bg-rose-500/20"
                        title={isEn ? 'Delete' : '刪除'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
