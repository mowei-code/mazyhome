import React, { useState } from 'react';
import {
  BookOpen,
  Box,
  Compass,
  DraftingCompass,
  Footprints,
  Keyboard,
  Layers,
  Paintbrush,
  Printer,
  Ruler,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useLanguage } from '../../utils/i18n';
import versionInfo from '../../version.json';

interface UserGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type GuideSectionId =
  | 'all'
  | 'drafting'
  | 'floorplan'
  | 'glb'
  | 'tour'
  | 'export'
  | 'ai'
  | 'shortcuts';

/**
 * MazyHome 圖文並茂專業使用說明操作手冊（可從首頁版權列或頂部「關於」選單開啟）
 */
export const UserGuideModal: React.FC<UserGuideModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { tr, language } = useLanguage();
  const isEn = language === 'en-US';
  const [activeTab, setActiveTab] = useState<GuideSectionId>('all');

  if (!isOpen) return null;

  const showSection = (id: Exclude<GuideSectionId, 'all'>) =>
    activeTab === 'all' || activeTab === id;

  const tabs: Array<{ id: GuideSectionId; label: string }> = [
    { id: 'all', label: tr('全部章節', 'All') },
    { id: 'drafting', label: tr('1. 繪圖與材質', '1. Drafting') },
    { id: 'floorplan', label: tr('2. 墨線辨識與描圖', '2. Floor Plan') },
    { id: 'glb', label: tr('3. GLB 與自製元件', '3. GLB & Custom') },
    { id: 'tour', label: tr('4. 3D 導覽', '4. 3D Tour') },
    { id: 'export', label: tr('5. 圖紙輸出與 AR', '5. Blueprint & AR') },
    { id: 'ai', label: tr('6. AI 分析與透視渲染', '6. AI Analysis & Render') },
    { id: 'shortcuts', label: tr('7. 快捷鍵與客服', '7. Shortcuts') },
  ];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-3 sm:p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
        {/* 頂部標題列 */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-slate-50 to-sky-50/60 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {tr(
                  'MazyHome 圖文操作手冊與專業工作流指南',
                  'MazyHome Visual User Guide & Workflow Manual'
                )}
              </h2>
              <p className="text-[11px] text-slate-500">
                v{versionInfo.version} · {tr('含墨線辨識、描圖尺規、GLB 零件編輯、3D 導覽與 A3/A4 施工圖紙輸出', 'Covers AI Floor Plan, Tracing Helpers, GLB Parts, 3D Tour & A3/A4 Blueprint Export')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            aria-label={tr('關閉', 'Close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 章節快速篩選標籤列 */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-100 bg-slate-50/80 px-6 py-2.5">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                activeTab === tab.id
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:border-sky-300 hover:text-sky-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 內容區 */}
        <div className="space-y-5 overflow-y-auto px-6 py-5 text-xs leading-relaxed text-slate-600">
          {/* 一、2D/3D 繪圖、地板與油漆刷上色 */}
          {showSection('drafting') && (
            <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                <Layers className="h-4 w-4 text-sky-600" />
                {tr(
                  '一、2D / 3D 繪圖建模、自動地板與油漆刷材質上色',
                  '1. 2D/3D Drafting, Auto Floor & Material Paint Brush'
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-5">
                {/* 圖解示意 SVG */}
                <div className="md:col-span-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
                  <svg viewBox="0 0 260 140" className="w-full h-auto">
                    <rect x="0" y="0" width="260" height="140" rx="8" fill="#f8fafc" />
                    {/* 頂部切換 */}
                    <rect x="172" y="6" width="80" height="16" rx="8" fill="#e2e8f0" />
                    <rect x="198" y="8" width="28" height="12" rx="6" fill="#2563eb" />
                    <text x="184" y="16.5" fontSize="6.5" fill="#475569" textAnchor="middle">2D</text>
                    <text x="212" y="16.5" fontSize="6.5" fill="#ffffff" textAnchor="middle" fontWeight="bold">2D/3D</text>
                    <text x="239" y="16.5" fontSize="6.5" fill="#475569" textAnchor="middle">3D</text>

                    {/* 左側 2D 畫布 */}
                    <rect x="8" y="28" width="116" height="102" rx="6" fill="#ffffff" stroke="#cbd5e1" />
                    <line x1="20" y1="54" x2="112" y2="54" stroke="#e2e8f0" strokeWidth="0.6" />
                    <line x1="20" y1="80" x2="112" y2="80" stroke="#e2e8f0" strokeWidth="0.6" />
                    <line x1="20" y1="106" x2="112" y2="106" stroke="#e2e8f0" strokeWidth="0.6" />
                    <line x1="48" y1="34" x2="48" y2="124" stroke="#e2e8f0" strokeWidth="0.6" />
                    <line x1="82" y1="34" x2="82" y2="124" stroke="#e2e8f0" strokeWidth="0.6" />
                    {/* 2D 牆體 */}
                    <rect x="36" y="48" width="60" height="52" fill="#dbeafe" fillOpacity="0.4" stroke="#1e293b" strokeWidth="3.2" />
                    <line x1="58" y1="100" x2="72" y2="100" stroke="#ffffff" strokeWidth="3.6" />
                    <path d="M58 100 L58 86 A14 14 0 0 1 72 100" fill="none" stroke="#0284c7" strokeWidth="1" strokeDasharray="2 1.5" />
                    <text x="66" y="122" fontSize="7" fill="#475569" textAnchor="middle">2D {isEn ? 'Plan' : '平面圖'}</text>

                    {/* 右側 3D 預覽 */}
                    <rect x="132" y="28" width="120" height="102" rx="6" fill="#eff6ff" stroke="#bfdbfe" />
                    {/* 3D 等角房間與地板 */}
                    <polygon points="192,50 232,70 192,92 152,70" fill="#d9a875" stroke="#b45309" strokeWidth="0.8" />
                    <polygon points="152,70 192,50 192,35 152,55" fill="#f8fafc" stroke="#94a3b8" strokeWidth="0.8" />
                    <polygon points="192,50 232,70 232,55 192,35" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.8" />
                    {/* 油漆刷 */}
                    <circle cx="222" cy="96" r="10" fill="#ffffff" stroke="#ec4899" strokeWidth="1.2" />
                    <path d="M218 99 L224 93 M223 92 L227 96" stroke="#ec4899" strokeWidth="1.6" strokeLinecap="round" />
                    <text x="192" y="122" fontSize="7" fill="#1e40af" textAnchor="middle">3D + {isEn ? 'Auto Floor' : '自動地板/上色'}</text>
                  </svg>
                  <p className="mt-1.5 text-center text-[10px] text-slate-400">
                    {tr('雙視窗同步：2D 繪牆即時生成 3D 與地板', 'Dual-view sync: 2D walls build 3D & floor live')}
                  </p>
                </div>

                {/* 文字步驟 */}
                <ul className="md:col-span-3 list-disc space-y-1.5 pl-4">
                  <li>
                    <strong className="text-slate-800">{tr('2D / 3D 雙向同步：', '2D / 3D Sync: ')}</strong>
                    {tr(
                      '左側畫牆與配置，右側即時生成 3D 透視；可於右上角切換「2D / 2D+3D / 3D」，或拖曳中間分割條調整比例。',
                      'Draw walls on the left 2D canvas and see live 3D on the right. Switch views top-right or drag the divider.'
                    )}
                  </li>
                  <li>
                    <strong className="text-slate-800">{tr('3D 造型工具（2×4 選單）：', '3D Tools (2×4 Grid): ')}</strong>
                    {tr(
                      '點擊左側「3D」按鈕展開幾何立體（方塊/球體/圓柱/圓錐）與「推拉、路徑跟隨、偏移、翻轉」工具（無多餘自動地板）。',
                      'Click the "3D" icon for box/sphere/cylinder/cone primitives plus Push-Pull, Follow-Me, Offset, and Flip.'
                    )}
                  </li>
                  <li>
                    <strong className="text-slate-800">{tr('自動生成地板與調色：', 'Auto Floor & Color: ')}</strong>
                    {tr(
                      '封閉牆體可於右側「結構牆體 → 地板規格與光線」按「自動生成地板」，並提供「純色塗裝」與自訂色票調色盤，改變地板材質與顏色。',
                      'Generate slabs for closed walls in Structure → Flooring & Lighting, and switch between textures or solid custom colors.'
                    )}
                  </li>
                  <li>
                    <strong className="text-slate-800">{tr('油漆刷連續上色：', 'Paint Brush Mode: ')}</strong>
                    {tr(
                      '在右側「材質紋理」點選色票或紋理後，游標會變成油漆刷：單選物件或全選牆體（Ctrl+A）後點擊即可套用，點選自動地板亦可直接變色（右鍵/Esc 取消）。',
                      'Select any color/texture in Materials to activate the Paint Brush cursor; click walls, floors, or multi-selected objects continuously (Right-click/Esc to exit).'
                    )}
                  </li>
                </ul>
              </div>
            </section>
          )}

          {/* 二、平面墨線圖轉 3D 與描圖專業輔助工具 */}
          {showSection('floorplan') && (
            <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                <DraftingCompass className="h-4 w-4 text-indigo-600" />
                {tr(
                  '二、平面墨線圖轉 3D 辨識 ＋ 專業描圖尺規工具',
                  '2. Floor Plan AI Recognition & CAD Tracing Helpers'
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-5">
                {/* 流程圖解 SVG */}
                <div className="md:col-span-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
                  <svg viewBox="0 0 260 148" className="w-full h-auto">
                    <rect x="0" y="0" width="260" height="148" rx="8" fill="#f8fafc" />
                    {/* 上方尺規 */}
                    <rect x="20" y="6" width="232" height="12" fill="#0f172a" />
                    <rect x="8" y="18" width="12" height="122" fill="#0f172a" />
                    <text x="55" y="14" fontSize="6" fill="#94a3b8" fontFamily="monospace">0m</text>
                    <text x="125" y="14" fontSize="6" fill="#94a3b8" fontFamily="monospace">5m</text>
                    <text x="195" y="14" fontSize="6" fill="#94a3b8" fontFamily="monospace">10m</text>
                    {/* 淡色底圖與藍色掃描框 */}
                    <rect x="26" y="24" width="218" height="110" fill="#ffffff" stroke="#e2e8f0" />
                    <rect x="44" y="34" width="150" height="84" fill="#f1f5f9" stroke="#0284c7" strokeWidth="1.5" strokeDasharray="3 2" />
                    {/* 四角控點 */}
                    <rect x="41" y="31" width="6" height="6" fill="#38bdf8" />
                    <rect x="191" y="31" width="6" height="6" fill="#38bdf8" />
                    <rect x="41" y="115" width="6" height="6" fill="#38bdf8" />
                    <rect x="191" y="115" width="6" height="6" fill="#38bdf8" />
                    {/* 十字準心與參考虛線 */}
                    <line x1="120" y1="18" x2="120" y2="138" stroke="#38bdf8" strokeWidth="0.9" strokeDasharray="3 2" />
                    <line x1="20" y1="74" x2="248" y2="74" stroke="#38bdf8" strokeWidth="0.9" strokeDasharray="3 2" />
                    {/* 兩點量測線 */}
                    <line x1="58" y1="96" x2="168" y2="96" stroke="#10b981" strokeWidth="1.5" />
                    <circle cx="58" cy="96" r="2.5" fill="#10b981" />
                    <circle cx="168" cy="96" r="2.5" fill="#10b981" />
                    <rect x="93" y="83" width="42" height="11" rx="2" fill="#0f172a" />
                    <text x="114" y="90.5" fontSize="6" fill="#6ee7b7" textAnchor="middle" fontFamily="monospace">550cm · 0°</text>
                    {/* 輔助工具列徽章 */}
                    <rect x="52" y="123" width="166" height="13" rx="4" fill="#0f172a" />
                    <text x="135" y="131.5" fontSize="6" fill="#7dd3fc" textAnchor="middle">
                      {isEn ? 'Ruler | Ortho F8 | Guides | Measure | Align' : '尺規準心 · 正交 F8 · 參考線 · 量測尺 · 底圖微調'}
                    </text>
                  </svg>
                  <p className="mt-1.5 text-center text-[10px] text-slate-400">
                    {tr('墊入底圖時自動展開 CAD 描圖輔助工具列', 'CAD tracing toolbar auto-activates with underlay')}
                  </p>
                </div>

                <ul className="md:col-span-3 list-disc space-y-1.5 pl-4">
                  <li>
                    <strong className="text-slate-800">{tr('掃描框與兩點比例校正：', 'Scan Box & 2-Pt Calibration: ')}</strong>
                    {tr(
                      '上傳 PNG/JPG 墨線圖後，拖曳藍色掃描框貼齊外牆（裁掉尺寸標註字），再用「兩點校正比例尺」點選已知牆長反算真實公尺寬度。',
                      'Drag the blue scan box closely around the walls and use "2-Pt Calibrate" on a known dimension for exact scale.'
                    )}
                  </li>
                  <li>
                    <strong className="text-slate-800">{tr('生成項目選擇（含獨立樓梯開關）：', 'Layer Toggles (incl. Stairs): ')}</strong>
                    {tr(
                      '可個別勾選牆體、門窗、家具與「樓梯辨識」（預設不勾選，避免單層一樓誤判樓梯；多層透天或有階梯符號時再勾選）。',
                      'Toggle Walls, Openings, Furniture, and standalone Stairs Recognition (off by default to prevent false stairs on 1F plans).'
                    )}
                  </li>
                  <li>
                    <strong className="text-slate-800">{tr('人工描圖專業輔助工具（畫布自動出現）：', 'CAD Tracing Helpers: ')}</strong>
                    {tr(
                      '按下「僅墊入為 2D 描圖底圖」或「含描圖底圖生成」後，畫布自動開啟「尺規與全螢幕十字準心」、「正交 90° 鎖定（F8）」；也可點擊放置「水平/垂直參考線」、「即時量測尺」與微調底圖 X/Y 位移及 ±0.5° 旋轉校正。',
                      'Includes dynamic Rulers & Crosshair, Ortho 90° Lock (F8), H/V Guide Lines, Measure Tool, and Underlay X/Y + ±0.5° rotation alignment.'
                    )}
                  </li>
                </ul>
              </div>
            </section>
          )}

          {/* 三、匯入 GLB/USDZ、零件著色與自製元件 */}
          {showSection('glb') && (
            <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                <Box className="h-4 w-4 text-amber-600" />
                {tr(
                  '三、GLB / USDZ 模型匯入、零件材質編輯與自製元件庫',
                  '3. GLB/USDZ Import, Part Coloring & Custom Component Library'
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-5">
                <div className="md:col-span-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
                  <svg viewBox="0 0 260 136" className="w-full h-auto">
                    <rect x="0" y="0" width="260" height="136" rx="8" fill="#f8fafc" />
                    {/* 3D 物件縮放 */}
                    <rect x="12" y="14" width="114" height="108" rx="6" fill="#eef2ff" stroke="#c7d2fe" />
                    <rect x="44" y="42" width="48" height="40" rx="4" fill="#c7d2fe" stroke="#4f46e5" strokeWidth="1.2" />
                    {/* Gizmo 軸 */}
                    <line x1="68" y1="62" x2="68" y2="30" stroke="#16a34a" strokeWidth="1.8" />
                    <line x1="68" y1="62" x2="100" y2="62" stroke="#dc2626" strokeWidth="1.8" />
                    <line x1="68" y1="62" x2="48" y2="80" stroke="#2563eb" strokeWidth="1.8" />
                    <text x="69" y="114" fontSize="6.5" fill="#3730a3" textAnchor="middle">
                      {isEn ? '3D Scale ↔ 2D Sync' : '3D 比例/位移 ↔ 2D 同步'}
                    </text>

                    {/* 右側零件樹與自製元件 */}
                    <rect x="134" y="14" width="116" height="108" rx="6" fill="#0f172a" />
                    <text x="142" y="28" fontSize="6.5" fill="#38bdf8" fontWeight="bold">Mesh Parts &amp; Custom</text>
                    <rect x="142" y="34" width="100" height="14" rx="3" fill="#1e293b" />
                    <text x="147" y="43" fontSize="6" fill="#e2e8f0">▸ Bed_Frame</text>
                    <rect x="142" y="51" width="100" height="14" rx="3" fill="#4f46e5" />
                    <text x="147" y="60" fontSize="6" fill="#ffffff">▾ Nightstand_L</text>
                    {/* 色票 + 粗糙度 */}
                    <circle cx="150" cy="76" r="4" fill="#c89b6e" />
                    <circle cx="162" cy="76" r="4" fill="#334155" />
                    <circle cx="174" cy="76" r="4" fill="#0284c7" />
                    <rect x="184" y="74" width="54" height="4" rx="2" fill="#334155" />
                    <rect x="184" y="74" width="32" height="4" rx="2" fill="#38bdf8" />
                    {/* 自製元件按鈕 */}
                    <rect x="142" y="92" width="100" height="18" rx="4" fill="#0284c7" />
                    <text x="192" y="103.5" fontSize="6.5" fill="#ffffff" textAnchor="middle" fontWeight="bold">
                      {isEn ? '+ Save Custom Component' : '+ 自製元件 (個人分類)'}
                    </text>
                  </svg>
                  <p className="mt-1.5 text-center text-[10px] text-slate-400">
                    {tr('單獨選取 GLB 子零件變色，並可存為個人自製元件', 'Color individual GLB meshes & save to personal categories')}
                  </p>
                </div>

                <ul className="md:col-span-3 list-disc space-y-1.5 pl-4">
                  <li>
                    <strong className="text-slate-800">{tr('3D 變形同步 2D 尺寸：', '3D ↔ 2D Sync: ')}</strong>
                    {tr(
                      '在 3D 瀏覽器中對匯入的 GLB 執行「位移」或「比例縮放」時，左側 2D 畫布的物件位置與佔地尺寸會即時同步等比更新（旋轉保持 2D 上視方便對位）。',
                      'Moving or scaling an imported GLB in 3D automatically updates its position and footprint in the 2D plan.'
                    )}
                  </li>
                  <li>
                    <strong className="text-slate-800">{tr('標籤零件獨立著色與材質：', 'Per-Part Mesh Coloring: ')}</strong>
                    {tr(
                      '於右側「設備元件 → 匯入 3D 模型與組件」展開模型樹狀列表並點選任一零件（或直接在 3D 中點擊），即可針對該零件單獨更換顏色、套用 PBR 紋理及調整粗糙度／金屬度。',
                      'Expand the part hierarchy under Components → Imported 3D Models or click a sub-mesh in 3D to customize its color, texture, roughness, and metalness.'
                    )}
                  </li>
                  <li>
                    <strong className="text-slate-800">{tr('自製元件（個人專屬資料庫）：', 'Custom Components (Per-Account): ')}</strong>
                    {tr(
                      '從頂部「設備元件 → 自製元件」可匯入 GLB/USDZ、命名、設定寬/深/高與方向角度（支持數值輸入旋轉），並歸類至右側欄現有分類或自創分類（儲存在個人帳號瀏覽器環境中，不與他人混淆）。',
                      'Open Components → Custom Component to import GLB/USDZ, set dimensions & numeric orientation angle, and save into custom or built-in sidebar categories per account.'
                    )}
                  </li>
                </ul>
              </div>
            </section>
          )}

          {/* 四、3D 沉浸式導覽 */}
          {showSection('tour') && (
            <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                <Footprints className="h-4 w-4 text-emerald-600" />
                {tr(
                  '四、3D 沉浸式導覽（熱鍵 N・WASD 行走・自動開門與電梯）',
                  '4. 3D Interactive Tour (Hotkey N · WASD · Auto Doors & Elevator HUD)'
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-5">
                <div className="md:col-span-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
                  <svg viewBox="0 0 260 124" className="w-full h-auto">
                    <rect x="0" y="0" width="260" height="124" rx="8" fill="#0f172a" />
                    {/* 導覽指示膠囊 */}
                    <rect x="52" y="10" width="156" height="16" rx="8" fill="#1e293b" stroke="#38bdf8" strokeWidth="0.8" />
                    <text x="130" y="20.5" fontSize="6.5" fill="#bae6fd" textAnchor="middle">
                      {isEn ? '3D Tour (Walk) · Hotkey N' : '3D 導覽進行中 · 熱鍵 N 開關'}
                    </text>
                    {/* WASD 鍵盤與人偶 */}
                    <rect x="26" y="42" width="16" height="14" rx="3" fill="#334155" />
                    <text x="34" y="51.5" fontSize="7" fill="#ffffff" textAnchor="middle" fontWeight="bold">W</text>
                    <rect x="8" y="59" width="16" height="14" rx="3" fill="#334155" />
                    <text x="16" y="68.5" fontSize="7" fill="#ffffff" textAnchor="middle" fontWeight="bold">A</text>
                    <rect x="26" y="59" width="16" height="14" rx="3" fill="#334155" />
                    <text x="34" y="68.5" fontSize="7" fill="#ffffff" textAnchor="middle" fontWeight="bold">S</text>
                    <rect x="44" y="59" width="16" height="14" rx="3" fill="#334155" />
                    <text x="52" y="68.5" fontSize="7" fill="#ffffff" textAnchor="middle" fontWeight="bold">D</text>

                    {/* 半透明小人 */}
                    <circle cx="105" cy="54" r="7" fill="#38bdf8" fillOpacity="0.65" />
                    <path d="M96 86 L105 63 L114 86 M97 72 L113 72" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" fill="none" />
                    <text x="105" y="102" fontSize="6" fill="#94a3b8" textAnchor="middle">{isEn ? '1st / 3rd Person' : '第一 / 三人稱'}</text>

                    {/* 電梯 HUD */}
                    <rect x="192" y="36" width="52" height="72" rx="8" fill="#1e293b" stroke="#38bdf8" strokeWidth="0.8" />
                    <text x="218" y="47" fontSize="6" fill="#7dd3fc" textAnchor="middle" fontWeight="bold">ELEVATOR</text>
                    <rect x="200" y="52" width="36" height="13" rx="3" fill="#334155" />
                    <text x="218" y="61" fontSize="6.5" fill="#ffffff" textAnchor="middle">3F</text>
                    <rect x="200" y="68" width="36" height="13" rx="3" fill="#0284c7" />
                    <text x="218" y="77" fontSize="6.5" fill="#ffffff" textAnchor="middle" fontWeight="bold">2F</text>
                    <rect x="200" y="84" width="36" height="13" rx="3" fill="#334155" />
                    <text x="218" y="93" fontSize="6.5" fill="#ffffff" textAnchor="middle">1F</text>
                  </svg>
                </div>

                <ul className="md:col-span-3 list-disc space-y-1.5 pl-4">
                  <li>
                    <strong className="text-slate-800">{tr('多種快速啟動方式：', 'Quick Activation: ')}</strong>
                    {tr(
                      '按下鍵盤熱鍵「N」、從頂部「工具 → 3D 導覽」彈出式次選單，或於右側「門窗電梯 → 導覽」卡片即可開啟／關閉導覽。',
                      'Press hotkey "N", open Tools → 3D Tour submenu, or toggle 3D Tour in the Openings & Stairs sidebar tab.'
                    )}
                  </li>
                  <li>
                    <strong className="text-slate-800">{tr('雙視角與雙模式：', 'Views & Modes: ')}</strong>
                    {tr(
                      '支援「第一人稱 / 第三人稱」切換，以及「走路 / 環視」模式；使用鍵盤 W/A/S/D 控制前後左右移動，滑鼠拖曳轉動視角。',
                      'Switch between 1st/3rd Person and Walk/Look modes. Move with W/A/S/D and drag mouse to turn the camera.'
                    )}
                  </li>
                  <li>
                    <strong className="text-slate-800">{tr('門窗・樓梯・電梯即時互動：', 'Interactive Architecture: ')}</strong>
                    {tr(
                      '透明人體模型靠近門會自動推開、走上樓梯可自然上下樓層；進入電梯時會自動彈出樓層選擇 HUD，點擊樓層即可搭電梯升降。',
                      'Doors open automatically on approach, stairs climb seamlessly between floors, and entering an elevator opens a floor-selector HUD.'
                    )}
                  </li>
                </ul>
              </div>
            </section>
          )}

          {/* 五、專業工程圖紙輸出 (A3/A4) 與 AR 雲端輸出 */}
          {showSection('export') && (
            <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                <Printer className="h-4 w-4 text-sky-600" />
                {tr(
                  '五、專業工程圖紙輸出（A3 / A4 圖簽與簽名）及 AR 雲端掃描',
                  '5. Professional Blueprint Export (A3/A4 Title Block) & AR Preview'
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-5">
                <div className="md:col-span-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
                  <svg viewBox="0 0 260 148" className="w-full h-auto">
                    {/* A3 白底工程圖紙 */}
                    <rect x="4" y="4" width="252" height="140" fill="#ffffff" stroke="#94a3b8" strokeWidth="1" />
                    <rect x="14" y="10" width="236" height="128" fill="none" stroke="#0f172a" strokeWidth="1.2" />
                    <rect x="18" y="14" width="228" height="120" fill="none" stroke="#0f172a" strokeWidth="0.5" />
                    {/* 分區座標 */}
                    <text x="65" y="13.2" fontSize="4.5" fill="#0f172a" textAnchor="middle">1</text>
                    <text x="135" y="13.2" fontSize="4.5" fill="#0f172a" textAnchor="middle">2</text>
                    <text x="205" y="13.2" fontSize="4.5" fill="#0f172a" textAnchor="middle">3</text>
                    {/* 指北針 */}
                    <circle cx="232" cy="26" r="7" fill="none" stroke="#0f172a" strokeWidth="0.6" />
                    <polygon points="232,20 230,27 232,25.5 234,27" fill="#0f172a" />
                    {/* 建築墨線 */}
                    <rect x="48" y="28" width="110" height="62" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.8" />
                    <line x1="102" y1="28" x2="102" y2="90" stroke="#0f172a" strokeWidth="1.2" />
                    {/* 比例尺條 */}
                    <rect x="24" y="122" width="10" height="3" fill="#0f172a" />
                    <rect x="34" y="122" width="10" height="3" fill="#ffffff" stroke="#0f172a" strokeWidth="0.4" />
                    <rect x="44" y="122" width="10" height="3" fill="#0f172a" />
                    <text x="58" y="125" fontSize="5" fill="#0f172a" fontFamily="monospace">1:100</text>
                    {/* 右下角圖簽與簽名欄 */}
                    <rect x="144" y="92" width="102" height="42" fill="#ffffff" stroke="#0f172a" strokeWidth="0.9" />
                    <line x1="144" y1="102" x2="246" y2="102" stroke="#0f172a" strokeWidth="0.5" />
                    <line x1="144" y1="112" x2="246" y2="112" stroke="#0f172a" strokeWidth="0.5" />
                    <line x1="144" y1="121" x2="246" y2="121" stroke="#0f172a" strokeWidth="0.5" />
                    <line x1="202" y1="92" x2="202" y2="134" stroke="#0f172a" strokeWidth="0.5" />
                    <text x="147" y="99" fontSize="5.2" fill="#0f172a" fontWeight="bold">{isEn ? 'PROJECT NAME' : '林公館室內裝修工程'}</text>
                    <text x="205" y="99" fontSize="4.8" fill="#0f172a">A-101</text>
                    <text x="147" y="109" fontSize="4.5" fill="#334155">1F 平面配置墨線圖</text>
                    <text x="147" y="127" fontSize="4.2" fill="#64748b">{isEn ? 'Client Sign:' : '業主確認簽名:'}</text>
                    <path d="M168 131 Q175 124 182 130 T196 128" fill="none" stroke="#0284c7" strokeWidth="0.9" />
                  </svg>
                  <p className="mt-1.5 text-center text-[10px] text-slate-400">
                    {tr('雙層工程圖框 + 分區座標 + 圖簽 + 手寫業主簽核', 'Double border + zone index + title block + client signature')}
                  </p>
                </div>

                <ul className="md:col-span-3 list-disc space-y-1.5 pl-4">
                  <li>
                    <strong className="text-slate-800">{tr('專業工程圖紙輸出（檔案選單）：', 'Blueprint Export (File Menu): ')}</strong>
                    {tr(
                      '由「檔案 → 專業工程圖紙輸出 (A3/A4 PDF)...」開啟，可選 A3 / A4 橫直式、專業黑白墨線或彩色平面、Fit / 1:50 / 1:100 比例及多樓層批次輸出。',
                      'Open File → Export Blueprint Sheet to select A3/A4, Portrait/Landscape, Monochrome/Colored, standard scales, and multi-floor PDF.'
                    )}
                  </li>
                  <li>
                    <strong className="text-slate-800">{tr('專案圖簽與業主手寫簽名：', 'Title Block & Signatures: ')}</strong>
                    {tr(
                      '可填寫案名、業主、地點、圖號與版次（自動記憶），並支援留白供紙本親簽或直接在視窗內手寫「業主確認簽名」與「設計簽章」壓印輸出 PDF / PNG / SVG / DXF / MD 清單。',
                      'Fill in project/client/drawing fields and either leave blank for print signing or draw digital Client & Designer signatures directly onto PDF/PNG/SVG/DXF/MD.'
                    )}
                  </li>
                  <li>
                    <strong className="text-slate-800">{tr('AR 雲端掃描與 3D 檔案：', 'AR QR & 3D Formats: ')}</strong>
                    {tr(
                      '「AR 輸出」支援 GLB / USDZ / OBJ / FBX / DAE；右上角「AR 眼鏡」可產生手機 QR Code（自動偵測 iOS Quick Look 或 Android WebXR）。',
                      'AR Export supports GLB, USDZ, OBJ, FBX, and DAE; the top-right AR Glasses button creates a QR code for iOS Quick Look & Android WebXR.'
                    )}
                  </li>
                </ul>
              </div>
            </section>
          )}

          {/* 六、AI 場景分析與透視圖渲染（含 API 模型設定與免費／付費差異） */}
          {showSection('ai') && (
            <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                {tr(
                  '六、AI 場景分析與透視圖渲染（API 模型設定說明）',
                  '6. AI Scene Analysis & Perspective Render (API Model Settings)'
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-5">
                {/* AI 設定與免費/付費比較示意 SVG */}
                <div className="md:col-span-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
                  <svg viewBox="0 0 260 152" className="w-full h-auto">
                    <rect x="0" y="0" width="260" height="152" rx="8" fill="#f8fafc" />
                    {/* 頂部設定齒輪入口 */}
                    <rect x="10" y="10" width="240" height="22" rx="6" fill="#0f172a" />
                    <text x="20" y="24" fontSize="6.5" fill="#e2e8f0" fontWeight="bold">
                      {isEn ? 'Top Bar → AI Render  |  ⚙ API Settings' : '頂部「AI 渲染」  ｜  右上方「⚙ 設定」填寫金鑰'}
                    </text>

                    {/* 左側：免費版 API */}
                    <rect x="10" y="42" width="114" height="98" rx="8" fill="#ffffff" stroke="#94a3b8" strokeWidth="1" />
                    <rect x="10" y="42" width="114" height="20" rx="8" fill="#e2e8f0" />
                    <rect x="10" y="54" width="114" height="8" fill="#e2e8f0" />
                    <text x="67" y="55" fontSize="7" fill="#334155" textAnchor="middle" fontWeight="bold">
                      {isEn ? 'Free API Key' : '免費版 API 金鑰'}
                    </text>
                    <rect x="20" y="70" width="94" height="24" rx="4" fill="#f1f5f9" />
                    <text x="67" y="81" fontSize="6.2" fill="#0f172a" textAnchor="middle" fontWeight="bold">
                      {isEn ? '✓ Text Analysis' : '✓ 文字分析與辨識'}
                    </text>
                    <text x="67" y="90" fontSize="5.2" fill="#64748b" textAnchor="middle">
                      {isEn ? 'Layout / Light / Advice' : '空間建議・配置檢討'}
                    </text>
                    <rect x="20" y="100" width="94" height="24" rx="4" fill="#fef2f2" stroke="#fecaca" />
                    <text x="67" y="111" fontSize="6.2" fill="#b91c1c" textAnchor="middle" fontWeight="bold">
                      {isEn ? '✕ No Image Render' : '✕ 無透視圖渲染'}
                    </text>
                    <text x="67" y="120" fontSize="5" fill="#dc2626" textAnchor="middle">
                      {isEn ? 'Image quota = 0' : '影像渲染額度為 0'}
                    </text>

                    {/* 右側：付費版 API */}
                    <rect x="136" y="42" width="114" height="98" rx="8" fill="#ffffff" stroke="#4f46e5" strokeWidth="1.4" />
                    <rect x="136" y="42" width="114" height="20" rx="8" fill="#4f46e5" />
                    <rect x="136" y="54" width="114" height="8" fill="#4f46e5" />
                    <text x="193" y="55" fontSize="7" fill="#ffffff" textAnchor="middle" fontWeight="bold">
                      {isEn ? 'Paid API Key' : '付費版 API（已開通計費）'}
                    </text>
                    <rect x="146" y="70" width="94" height="22" rx="4" fill="#eef2ff" />
                    <text x="193" y="83" fontSize="6.2" fill="#3730a3" textAnchor="middle" fontWeight="bold">
                      {isEn ? '✓ Text Analysis' : '✓ 文字分析與辨識'}
                    </text>
                    <rect x="146" y="96" width="94" height="36" rx="4" fill="#ecfdf5" stroke="#6ee7b7" />
                    <text x="193" y="108" fontSize="6.2" fill="#047857" textAnchor="middle" fontWeight="bold">
                      {isEn ? '✓ 3D Perspective Render' : '✓ 寫實透視圖渲染'}
                    </text>
                    {/* 小型室內渲染示意 */}
                    <polygon points="164,126 193,114 222,126" fill="#a7f3d0" stroke="#059669" strokeWidth="0.7" />
                    <rect x="176" y="120" width="14" height="8" fill="#fef3c7" stroke="#d97706" strokeWidth="0.5" />
                    <rect x="198" y="119" width="12" height="9" fill="#bfdbfe" stroke="#2563eb" strokeWidth="0.5" />
                  </svg>
                  <p className="mt-1.5 text-center text-[10px] text-slate-400">
                    {tr('免費版僅文字分析；開通計費的付費版才能渲染透視圖', 'Free API: text analysis only · Paid API: enables image rendering')}
                  </p>
                </div>

                <ul className="md:col-span-3 list-disc space-y-1.5 pl-4">
                  <li>
                    <strong className="text-slate-800">{tr('步驟 1 — 設定 API 金鑰與選擇模型：', 'Step 1 — API Key & Model Selection: ')}</strong>
                    {tr(
                      '點擊編輯器右上角「齒輪（設定）」圖示，填入您的 Gemini（或 OpenAI）API 金鑰，並選擇「文字分析模型」與「影像渲染模型」（金鑰僅安全保存在您的本機瀏覽器中）。',
                      'Click the top-right gear icon to enter your Gemini (or OpenAI) API key and select both the Analysis model and Image Render model (stored locally in your browser).'
                    )}
                  </li>
                  <li>
                    <strong className="text-slate-800">{tr('步驟 2 — 執行 AI 分析與渲染：', 'Step 2 — Run AI Analysis & Render: ')}</strong>
                    {tr(
                      '先將 2D/3D 畫面調整到想檢視的角度，點選頂部「AI 渲染」輸入風格描述或上傳參考圖後送出，系統會自動擷取當前畫面進行智慧分析與出圖。',
                      'Frame your 3D view, click "AI Render" in the top bar, add your style prompt or reference images, and submit.'
                    )}
                  </li>
                  <li>
                    <strong className="text-amber-800">{tr('重要 — 免費版與付費版 API 差異：', 'Important — Free vs Paid API: ')}</strong>
                    {tr(
                      '使用「免費版 API 金鑰」時，僅能使用「文字分析與模型辨識建議」（影像渲染額度為 0，無法產生透視圖）。若需要產出「AI 寫實透視效果圖」，必須在 Google AI Studio 開通計費（Billing）或改用已付費的影像生成模型金鑰。',
                      'Free-tier API keys only support text-based analysis and recognition (0 image generation quota). To generate realistic perspective renders, you must enable billing on your API project or use a paid image-generation key.'
                    )}
                  </li>
                </ul>
              </div>
            </section>
          )}

          {/* 七、常用快捷鍵與客服聯絡 */}
          {showSection('shortcuts') && (
            <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                <Keyboard className="h-4 w-4 text-amber-600" />
                {tr('七、常用快捷鍵一覽與系統支援', '7. Keyboard Shortcuts & Support')}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-[11px] text-slate-700">
                <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                  <span className="font-bold text-sky-700">N</span> — {tr('開關 3D 導覽', 'Toggle 3D Tour')}
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                  <span className="font-bold text-sky-700">F8</span> — {tr('正交 90° 鎖定', 'Ortho 90° Lock')}
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                  <span className="font-bold text-sky-700">1 / 2 / 3</span> — {tr('2D / 雙分割 / 3D', 'Switch View')}
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                  <span className="font-bold text-sky-700">Ctrl + Z / Y</span> — {tr('復原 / 重做', 'Undo / Redo')}
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                  <span className="font-bold text-sky-700">Ctrl + G / U</span> — {tr('群組 / 解散群組', 'Group / Ungroup')}
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                  <span className="font-bold text-sky-700">Ctrl + S / I</span> — {tr('存檔 / 匯入 2D', 'Save / Import 2D')}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[11px] text-slate-600">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  {tr(
                    '小提示：在編輯器頂部「關於 → 完整操作手冊」可隨時重開本說明。',
                    'Tip: Re-open this guide anytime from About → Full User Guide in the editor.'
                  )}
                </span>
                <span>
                  {tr('技術與客服信箱：', 'Support: ')}
                  <a
                    href="mailto:imazylab@gmail.com"
                    className="font-semibold text-sky-700 hover:underline"
                  >
                    imazylab@gmail.com
                  </a>
                </span>
              </div>
            </section>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-6 py-3">
          <div className="hidden sm:flex items-center gap-4 text-[11px] text-slate-500">
            <span className="flex items-center gap-1"><Ruler className="h-3.5 w-3.5 text-sky-600" />{tr('尺規描圖', 'CAD Helpers')}</span>
            <span className="flex items-center gap-1"><Paintbrush className="h-3.5 w-3.5 text-pink-600" />{tr('油漆刷上色', 'Paint Brush')}</span>
            <span className="flex items-center gap-1"><Sparkles className="h-3.5 w-3.5 text-indigo-600" />{tr('AI 墨線辨識', 'AI Floor Plan')}</span>
            <span className="flex items-center gap-1"><Compass className="h-3.5 w-3.5 text-amber-600" />{tr('圖框與簽核', 'Title Block')}</span>
            <span className="flex items-center gap-1"><Smartphone className="h-3.5 w-3.5 text-emerald-600" />{tr('AR 預覽', 'AR Preview')}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto rounded-xl bg-sky-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-500"
          >
            {tr('我知道了', 'Got it')}
          </button>
        </div>
      </div>
    </div>
  );
};
