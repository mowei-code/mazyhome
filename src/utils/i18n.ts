import { createContext, useContext } from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export type AppLanguage = 'zh-TW' | 'en-US';

export const THEME_STORAGE_KEY = 'mazyhome_theme_mode';
export const LANG_STORAGE_KEY = 'mazyhome_app_language';

export function loadStoredThemeMode(): ThemeMode {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  return 'dark';
}

export function loadStoredLanguage(): AppLanguage {
  const saved = localStorage.getItem(LANG_STORAGE_KEY);
  if (saved === 'zh-TW' || saved === 'en-US') return saved;
  return 'zh-TW';
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveTheme(mode: ThemeMode, systemDark: boolean): ResolvedTheme {
  if (mode === 'system') return systemDark ? 'dark' : 'light';
  return mode;
}

export const I18N = {
  'zh-TW': {
    docTitle: 'MazyHome — 3D 居家空間設計與模型匯出',
    brandSubtitle: '3D 空間設計',
    modeShape: '一般造型',
    modeArch: '建築格局',
    navFile: '檔案',
    navEdit: '編輯',
    navTools: '工具',
    navLibrary: '設備元件',
    navAiRender: 'AI 渲染',
    navSettings: '環境設定',
    navAbout: '關於',
    arPreview: 'AR 預覽',
    splitView: '2D/3D',
    apiSettingsTooltip: 'AI 渲染 API Key 設定（Gemini / OpenAI / Claude）',
    langToggleTooltip: '切換語言（中文 / English）',
    themeLabel: '介面外觀主題',
    themeLight: '白天 (淺色)',
    themeDark: '黑夜 (深色)',
    themeSystem: '跟隨系統',
    grid3d: '顯示 3D 網格地板',
    axes: '顯示座標軸',
    dimsAndAngles: '顯示尺寸與夾角',
    cornerSnap: '端點轉角吸附',
    lowerFloorRef: '顯示下層參考底圖',
    snapGrid: '格線黏住',
    snapGridOff: '格線黏住 (關)',
    dimUnit: '尺寸標記單位',
    metric: '公制',
    imperial: '英制',
    tabStructure: '結構牆體',
    tabOpenings: '門窗電梯',
    tabFurniture: '設備元件',
    tabRoof: '天花屋頂',
    hint3D: '左鍵拖曳旋轉視角 · 右鍵平移 · 滾輪縮放 · 點擊物件選取編輯',
    showAllFloors: '顯示全部樓層',
    showCurrentFloorOnly: '僅顯示目前樓層（已掀頂）',
    cubeFront: '前',
    cubeBack: '後',
    cubeLeft: '左',
    cubeRight: '右',
    cubeTop: '上',
    cubeBottom: '下',
    dirNorth: '北',
    dirSouth: '南',
    dirEast: '東',
    dirWest: '西',
    gizmoMove: '位移',
    gizmoRotate: '旋轉',
    gizmoScale: '比例',
    gizmoWireframe: '線框',
    aiGenerate: '產生 AI 渲染',
    aiPlaceholder: '例如：現代北歐風，明亮採光...',
    aiRefStyle: '參考圖 1 (風格)',
    aiRefMat: '參考圖 2 (材質)',
  },
  'en-US': {
    docTitle: 'MazyHome — 3D Home Space Design & Export',
    brandSubtitle: '3D Space Studio',
    modeShape: 'Shape Mode',
    modeArch: 'Architecture',
    navFile: 'File',
    navEdit: 'Edit',
    navTools: 'Tools',
    navLibrary: 'Components',
    navAiRender: 'AI Render',
    navSettings: 'Settings',
    navAbout: 'About',
    arPreview: 'AR View',
    splitView: '2D/3D',
    apiSettingsTooltip: 'AI Render API Key Settings (Gemini / OpenAI / Claude)',
    langToggleTooltip: 'Switch Language (中文 / English)',
    themeLabel: 'Appearance Theme',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeSystem: 'System',
    grid3d: 'Show 3D Grid',
    axes: 'Show Axes',
    dimsAndAngles: 'Dimensions & Angles',
    cornerSnap: 'Corner Snapping',
    lowerFloorRef: 'Lower Floor Underlay',
    snapGrid: 'Grid Snap',
    snapGridOff: 'Grid Snap (Off)',
    dimUnit: 'Dimension Unit',
    metric: 'Metric',
    imperial: 'Imperial',
    tabStructure: 'Structure',
    tabOpenings: 'Openings',
    tabFurniture: 'Components',
    tabRoof: 'Roof',
    hint3D: 'Left-drag orbit · Right-drag pan · Scroll zoom · Click object to edit',
    showAllFloors: 'All Floors',
    showCurrentFloorOnly: 'Active Floor Only',
    cubeFront: 'F',
    cubeBack: 'B',
    cubeLeft: 'L',
    cubeRight: 'R',
    cubeTop: 'Top',
    cubeBottom: 'Btm',
    dirNorth: 'N',
    dirSouth: 'S',
    dirEast: 'E',
    dirWest: 'W',
    gizmoMove: 'Move',
    gizmoRotate: 'Rotate',
    gizmoScale: 'Scale',
    gizmoWireframe: 'Wire',
    aiGenerate: 'Generate AI Render',
    aiPlaceholder: 'e.g. Modern Nordic style, bright daylight...',
    aiRefStyle: 'Ref Image 1 (Style)',
    aiRefMat: 'Ref Image 2 (Material)',
  },
} as const;

const PRESET_LABELS_EN: Record<string, string> = {
  // 門窗預設
  '單開門': 'Single Door',
  '雙開拉門': 'Double Sliding Door',
  '標準窗': 'Standard Window',
  '落地窗': 'Floor Window',
  '矩形開孔': 'Rect Opening',
  '拱形門洞': 'Archway',
  // 電梯與樓梯預設
  '直跑梯': 'Straight Stair',
  'L 型轉角梯': 'L-Shape Stair',
  'U 型折返梯': 'U-Shape Stair',
  '螺旋旋轉梯': 'Spiral Stair',
  '標準家用電梯': 'Home Elevator',
  '全景玻璃電梯': 'Glass Elevator',
  // 家具預設
  '三人沙發': '3-Seat Sofa',
  '單人扶手椅': 'Armchair',
  '茶幾': 'Coffee Table',
  '電視櫃': 'TV Stand',
  '雙人床': 'Double Bed',
  '單人床': 'Single Bed',
  '衣櫃': 'Wardrobe',
  '床頭櫃': 'Nightstand',
  '四人餐桌椅組': 'Dining Set',
  '中島吧台': 'Island Bar',
  '流理台櫥櫃': 'Kitchen Counter',
  '冰箱': 'Refrigerator',
  '馬桶': 'Toilet',
  '洗手台浴櫃': 'Vanity Sink',
  '淋浴間': 'Shower Booth',
  '浴缸': 'Bathtub',
  // 牆面材質預設
  '純白乳膠漆': 'White Paint',
  '清水模灰': 'Exposed Concrete',
  '經典紅磚牆': 'Red Brick',
  '淺灰文化磚': 'Gray Stone',
  '木質隔間': 'Wood Panel',
  '拉絲金屬板': 'Brushed Metal',
  '黑鐵金屬牆': 'Dark Accent',
  '玻璃帷幕牆': 'Glass Curtain',
  // 地板材質預設
  '超耐磨實木地板': 'Hardwood Flooring',
  '溫潤原木地板': 'Warm Oak Flooring',
  '架高和室木地板': 'Raised Tatami Wood',
  '拋光大理石磚': 'Polished Marble Tile',
  '清水模無縫地坪': 'Seamless Concrete Floor',
  '霧面清水模': 'Matte Concrete',
  '復古六角花磚': 'Hexagon Ceramic Tile',
  '戶外防腐木甲板': 'Outdoor Wood Deck',
  '純白平光乳膠漆': 'Matte White Latex',
  '暖白石膏板': 'Warm White Gypsum',
  '木格柵造型天花': 'Wood Slat Ceiling',
  '工業風深灰裸頂': 'Industrial Dark Exposed',
  '深灰文化瓦/瀝青瓦': 'Dark Asphalt Shingle',
  '紅陶傳統瓦片': 'Red Terracotta Tile',
  '現代金屬鋁鋅浪板': 'Corrugated Metal Sheet',
  '防水隔熱淺灰混凝土': 'Waterproof Concrete',
  // 樓梯材質
  '原木踏階': 'Wood Treads',
  '金屬工業風': 'Industrial Metal',
  '玻璃現代風': 'Modern Glass',
  // 天花板色票
  '暖白': 'Warm White',
  '原木色': 'Natural Wood',
  '清水模': 'Concrete',
  // 家具材質
  '原木': 'Wood',
  '布藝灰': 'Gray Fabric',
  '皮革棕': 'Brown Leather',
  '純白': 'Pure White',
  // 天花板與屋頂樣式
  '平釘石膏板': 'Flat Gypsum',
  '間接照明層板': 'Cove Lighting',
  '現代木格柵': 'Wood Slat',
  '無天花板(裸頂)': 'Exposed Ceiling',
  '平屋頂 (女兒牆)': 'Flat Roof',
  '雙坡人字斜屋頂': 'Gable Roof',
  '四坡歇山屋頂': 'Hip Roof',
  '單坡現代屋頂': 'Shed Roof',
  '傳統斜瓦屋頂': 'Pitched Tile Roof',
  // 擴充材質紋理預設
  '深胡桃木': 'Dark Walnut',
  '人字拼木紋': 'Herringbone Oak',
  '黑金花大理石': 'Black Gold Marble',
  '水磨石 Terrazzo': 'Terrazzo Stone',
  '深灰板岩': 'Dark Slate Stone',
  '暖杏藝術漆': 'Warm Beige Plaster',
  '拉絲香檳金': 'Brushed Brass',
  '亞麻織布': 'Linen Fabric',
  '絲絨深藍': 'Navy Velvet',
  '長虹磨砂玻璃': 'Fluted Frosted Glass',
};

export function translateLabel(zhLabel: string, lang: AppLanguage): string {
  if (lang !== 'en-US') return zhLabel;
  return PRESET_LABELS_EN[zhLabel] ?? zhLabel;
}

export function translateFloorName(name: string, lang: AppLanguage): string {
  if (lang !== 'en-US') return name;
  const trimmed = name.trim();
  if (/^B\d+/i.test(trimmed)) {
    const code = trimmed.split(/\s+/)[0];
    return `${code} Basement`;
  }
  const match = trimmed.match(/^(\d+F)\b/i);
  if (match) {
    return match[1];
  }
  return trimmed;
}

const ITEM_NAME_TOKENS_EN: Array<[string, string]> = [
  ['正五邊形牆體', 'Pentagon Wall'],
  ['正六邊形牆體', 'Hexagon Wall'],
  ['自由曲線牆體', 'Freehand Wall'],
  ['多邊形牆體', 'Polygon Wall'],
  ['圓弧線牆體', 'Arc Wall'],
  ['矩形牆體', 'Rectangle Wall'],
  ['圓形牆體', 'Circle Wall'],
  ['半圓形牆體', 'Semicircle Wall'],
  ['五角星牆體', 'Star Wall'],
  ['正五邊形', 'Pentagon'],
  ['正六邊形', 'Hexagon'],
  ['自由曲線', 'Freehand'],
  ['多邊形', 'Polygon'],
  ['圓弧線', 'Arc'],
  ['半圓形', 'Semicircle'],
  ['矩形', 'Rectangle'],
  ['圓形', 'Circle'],
  ['五角星', 'Star'],
  ['分區地板', 'Floor Zone'],
  ['文字註解', 'Text Note'],
  ['尺寸標註', 'Dimension'],
  ['引線說明', 'Leader Callout'],
  ['指北針', 'Compass'],
  ['(複製)', '(Copy)'],
  ['(貼上)', '(Paste)'],
  ['(牆體)', '(Wall)'],
  ['牆體', 'Wall'],
  ['樓板', 'Slab'],
  ['一樓', ''],
  ['二樓', ''],
  ['三樓', ''],
  ['地下室', 'Basement'],
];

export function translateItemName(name: string, lang: AppLanguage): string {
  if (lang !== 'en-US') return name;
  let out = name;
  for (const [zh, en] of Object.entries(PRESET_LABELS_EN)) {
    if (out.includes(zh)) {
      out = out.split(zh).join(en);
    }
  }
  for (const [zh, en] of ITEM_NAME_TOKENS_EN) {
    if (out.includes(zh)) {
      out = out.split(zh).join(en);
    }
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}

export const LanguageContext = createContext<AppLanguage>('zh-TW');

/**
 * 全域統一語系 Hook：所有元件透過 useLanguage() 即時取得當前語系與統一轉譯函數
 */
export function useLanguage(overrideLang?: AppLanguage) {
  const ctxLang = useContext(LanguageContext);
  const language = overrideLang ?? ctxLang;
  const isEn = language === 'en-US';
  return {
    language,
    isEn,
    t: I18N[language],
    tr: (zh: string, en: string) => (isEn ? en : zh),
    translateLabel: (label: string) => translateLabel(label, language),
    translateFloorName: (name: string) => translateFloorName(name, language),
    translateItemName: (name: string) => translateItemName(name, language),
  };
}
