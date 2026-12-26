import React from 'react';
import {
  BookOpen,
  DraftingCompass,
  Layers,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useLanguage } from '../../utils/i18n';
import versionInfo from '../../version.json';

interface UserGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * MazyHome 使用說明書彈窗（可從首頁版權列「?」圖示或編輯器開啟）
 */
export const UserGuideModal: React.FC<UserGuideModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { tr } = useLanguage();
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <BookOpen className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {tr('MazyHome 使用說明', 'MazyHome User Guide')}
              </h2>
              <p className="text-[11px] text-slate-500">
                v{versionInfo.version} · © 2026 imazylab. All rights reserved.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label={tr('關閉', 'Close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-6 py-5 text-xs leading-relaxed text-slate-600">
          <section className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-slate-800">
              <Layers className="h-4 w-4 text-sky-600" />
              {tr('一、2D / 3D 繪圖與建模基礎', '1. 2D / 3D Drafting Basics')}
            </div>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                {tr(
                  '左側為 2D 精確平面繪圖區，右側為即時 3D 透視空間；可於右上角切換 2D / 2D+3D / 3D。',
                  'Draft precisely on the left 2D canvas and inspect live 3D perspective on the right. Switch views in the top-right bar.'
                )}
              </li>
              <li>
                {tr(
                  '左側工具欄「3D」圖示滑出 2×4 選單：上排為基本立體（立方體/球體/圓柱/圓錐），下排為推拉、路徑跟隨、偏移與翻轉。',
                  'Click the "3D" tool button for primitives (box/sphere/cylinder/cone) and push-pull, follow-me, offset, and flip tools.'
                )}
              </li>
              <li>
                {tr(
                  '選取物件時右上角會浮出橘色「選單」膠囊，點擊展開環形操作（復原/重做/隱藏/複製/貼上/再製/置前/置後/刪除/群組），非常適合 iPad 免鍵盤操作。',
                  'Select any object to reveal the orange quick menu pill for touch-friendly actions including undo, redo, copy, paste, layer order, and group.'
                )}
              </li>
              <li>
                {tr(
                  '內建 9 種門窗（含單開/雙開/推拉/摺疊門、標準/落地/凸窗/景觀窗）與 32 款輕量 GLB 實體家具模型。',
                  'Includes 9 architectural openings and 32 real GLB furniture models across living, bedroom, dining, study/office, and bathroom.'
                )}
              </li>
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-slate-800">
              <DraftingCompass className="h-4 w-4 text-indigo-600" />
              {tr('二、平面墨線圖轉 3D 與描圖紙底圖', '2. Floor Plan → 3D & Tracing Underlay')}
            </div>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                {tr(
                  '支援上傳 PNG / JPG / WebP / BMP 平面墨線圖；可用藍色掃描框自由裁切與縮放（50%–250%）。',
                  'Upload PNG, JPG, WebP, or BMP floor plans, zoom 50%–250%, and drag the scan box around the building.'
                )}
              </li>
              <li>
                {tr(
                  '點「兩點校正比例尺」可量測圖上已知長度（如 12.5m 外牆），精準反算真實比例。',
                  'Use "2-Pt Calibrate" on a known wall length to accurately set real-world scale.'
                )}
              </li>
              <li>
                {tr(
                  '可選擇「高精度雙階段 AI 辨識」，或按「不跑 AI，僅墊入為 2D 描圖底圖」直接對照原稿拉牆。',
                  'Run 2-pass high-precision AI detection, or load the image directly as a 2D tracing underlay without AI.'
                )}
              </li>
              <li>
                {tr(
                  '描圖底圖附有開關、透明度（22%/45%/72%）與即時牆厚/牆高設定，重置畫布時會自動清除。',
                  'Toggle underlay visibility, cycle opacity, adjust default wall thickness/height, and clear automatically on canvas reset.'
                )}
              </li>
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-slate-800">
              <Smartphone className="h-4 w-4 text-emerald-600" />
              {tr('三、AR 雲端掃描與多格式 3D 輸出', '3. AR QR Preview & 3D Export')}
            </div>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                {tr(
                  '點「AR 輸出」可匯出 GLB、USDZ、OBJ、FBX、DAE 五種通用 3D 檔案格式。',
                  'Click "AR Export" to download GLB, USDZ, OBJ, FBX, or DAE models.'
                )}
              </li>
              <li>
                {tr(
                  '點右上角「AR 眼鏡」圖示可產生雲端 QR Code，手機掃描自動辨識 iOS Quick Look (.usdz) 或 Android WebXR (.glb)，並自動合併匯入的外部 GLB。',
                  'Click the AR glasses icon to generate a cloud QR code that auto-detects iOS Quick Look (.usdz) or Android WebXR (.glb), including imported GLB models.'
                )}
              </li>
              <li>
                {tr(
                  '每次重新產生 QR Code 會自動覆蓋同裝置的雲端暫存檔，不會累積舊檔案。',
                  'Each new QR upload overwrites your session’s previous temporary file so cloud storage stays clean.'
                )}
              </li>
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-amber-600" />
              {tr('四、常用快捷鍵與客服聯絡', '4. Shortcuts & Support')}
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-[11px] text-slate-700">
              <div>Ctrl + Z — {tr('復原', 'Undo')}</div>
              <div>Ctrl + Y — {tr('重做', 'Redo')}</div>
              <div>Ctrl + G — {tr('群組（含匯入 GLB）', 'Group (incl. GLB)')}</div>
              <div>Ctrl + U — {tr('解散群組', 'Ungroup')}</div>
              <div>Ctrl + S — {tr('儲存專案', 'Save Project')}</div>
              <div>Ctrl + I — {tr('匯入 2D CAD', 'Import 2D CAD')}</div>
            </div>
            <p className="mt-2.5 text-[11px] text-slate-500">
              {tr('系統與客服信箱：', 'Support Email: ')}
              <a
                href="mailto:imazylab@gmail.com"
                className="font-medium text-sky-700 hover:underline"
              >
                imazylab@gmail.com
              </a>
            </p>
          </section>
        </div>

        <div className="flex items-center justify-end border-t border-slate-100 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-500"
          >
            {tr('我知道了', 'Got it')}
          </button>
        </div>
      </div>
    </div>
  );
};
