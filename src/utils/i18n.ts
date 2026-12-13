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
