/** 2D 畫布平面座標（單位：公尺，以畫布中心為原點） */
export interface Point2D {
  x: number;
  y: number;
}

/** 材質類型：僅允許 MeshStandardMaterial 與 MeshPhysicalMaterial 以確保 GLB/USDZ 相容性 */
export type MaterialKind = 'standard' | 'physical';

/** 應用程式模式：一般造型模式 vs 建築格局模式 */
export type AppMode = 'shape' | 'architecture';

/** 畫布視圖顯示模式 */
export type ViewMode = '2d' | 'split' | '3d';

/** 尺寸標註顯示單位（公制：cm/m/mm · 英制：in/ft） */
export type DimensionUnit = 'cm' | 'm' | 'mm' | 'in' | 'ft';

/** 3D 方向光與環境光設定 */
export interface LightConfig {
  azimuthDeg: number; // 水平方位角 (0 ~ 360)
  elevationDeg: number; // 仰角 (10 ~ 85)
  ambientIntensity?: number; // 環境補光強度 (0.1 ~ 1.5)
  sunIntensity?: number; // 主太陽光強度 (0.2 ~ 3.0)
}

/** 場景自訂光點類型 */
export type SceneLightType = 'point' | 'spot' | 'area';

/** 3D 場景可互動光點燈源（支援選取、位移、旋轉光軸、縮放範圍/光束角） */
export interface SceneLightItem {
  id: string;
  name: string;
  type: SceneLightType;
  enabled: boolean;
  position: [number, number, number];
  rotation: [number, number, number];
  color: string;
  intensity: number;
  distance: number;
  angleDeg: number;
  penumbra: number;
  castShadow: boolean;
}

/** 2D 繪圖工具類型 */
export type DrawTool =
  | 'select'
  | 'polygon'
  | 'freehand'
  | 'arc'
  | 'rectangle'
  | 'circle'
  | 'semicircle'
  | 'pentagon'
  | 'hexagon'
  | 'star'
  | 'primitive-box'
  | 'primitive-sphere'
  | 'primitive-cylinder'
  | 'primitive-cone'
  | 'push-pull'
  | 'follow-me'
  | 'offset'
  | 'slab-cutout'
  | 'floor-zone'
  | 'text'
  | 'dimension'
  | 'leader'
  | 'compass';

/** 標準化圖形/牆體類型 */
export type ShapeType = Exclude<
  DrawTool,
  | 'select'
  | 'push-pull'
  | 'follow-me'
  | 'offset'
  | 'slab-cutout'
  | 'floor-zone'
  | 'text'
  | 'dimension'
  | 'leader'
  | 'compass'
>;

export type Primitive3DKind = 'box' | 'sphere' | 'cylinder' | 'cone';

export interface FollowMeProfile {
  shape: 'round' | 'rect' | 'molding';
  widthCm: number;
  heightCm: number;
}

/**
 * 2D 轉 3D 核心標準化資料結構
 * 支援一般閉合造型與建築牆體（開放中心線牆體 / 閉合中空環形牆體）
 */
export interface Shape2DItem {
  id: string;
  name: string;
  type: ShapeType;
  points: Point2D[];
  depth: number; // 擠出高度（公尺）
  color: string;
  materialKind: MaterialKind;
  roughness: number;
  metalness: number;
  /** 所屬樓層 ID（未指定則視為 1F） */
  floorId?: string;
  /** 是否為建築牆體 */
  isWall?: boolean;
  /** 是否為開放中心線路徑（true: PolyLine Offset 雙側偏移；false: 閉合環形挖空或實心擠出） */
  isOpenPath?: boolean;
  /** 牆體厚度（公尺，例如 0.15 代表 15 cm） */
  wallThickness?: number;
  /** 是否為樓板（Slab） */
  isSlab?: boolean;
  /** 是否為手動繪製分區地板（Floor Zone） */
  isFloorZone?: boolean;
  /** 程式化 PBR 材質預設 ID */
  materialId?: string;
  /** 紋理重複縮放比例 */
  uvScale?: number;
  /** 自訂凹凸深度 */
  bumpScale?: number;
  /** 擠出倒角大小（公尺，預設 0） */
  bevelSize?: number;
  /** 群組 ID（Ctrl+G 編組） */
  groupId?: string;
  /** 3D 空間 X/Z 軸傾斜角度（弧度，支援 3D 自由 360° 旋轉） */
  tiltX?: number;
  tiltZ?: number;
  /** 3D 基本圖形種類（立方體/球體/圓柱體/圓錐體） */
  primitive3D?: Primitive3DKind;
  /** 3D CSG 布林運算後的真實三維網格資料（相對於中心點之三角形頂點） */
  csgGeometry?: {
    positions: number[];
    baseW: number;
    baseH: number;
    baseD: number;
  };
  /** 路徑跟隨截面設定（沿邊線路徑延伸表面） */
  followMeProfile?: FollowMeProfile;
  /** 是否隱藏（Ctrl+H 隱藏 / Shift+Ctrl+H 顯示全部） */
  hidden?: boolean;
  /** 2D 標註與文字圖元 */
  isAnnotation?: boolean;
  annotationKind?: 'text' | 'dimension' | 'leader' | 'compass';
  text?: string;
  fontSize?: number;
}

/** 建築格局牆體全域參數設定 */
export interface WallSettings {
  /** 直接畫牆模式是否啟用（在建築格局模式下預設開啟） */
  directWallMode: boolean;
  /** 牆體厚度（公分，5 ~ 50 cm） */
  thicknessCm: number;
  /** 牆體高度（公分，50 ~ 600 cm） */
  heightCm: number;
  /** 牆體顏色 */
  color: string;
  /** 粗糙度 */
  roughness: number;
  /** 金屬度 */
  metalness: number;
  /** 是否顯示尺寸標註與夾角 */
  showDimensions: boolean;
  /** 是否啟用端點自動吸附與轉角接合 */
  cornerSnap: boolean;
  /** 是否顯示下層樓層參考底圖（描圖紙模式） */
  showLowerFloorRef: boolean;
  /** 牆體程式化材質預設 ID */
  materialId?: string;
  /** 牆體紋理縮放倍率 */
  uvScale?: number;
}

/** 建築牆體預設材質清單（統一使用 MeshStandardMaterial） */
export interface WallMaterialPreset {
  id: string;
  materialId: string;
  label: string;
  color: string;
  roughness: number;
  metalness: number;
  transparent?: boolean;
  opacity?: number;
}

export const WALL_MATERIAL_PRESETS: WallMaterialPreset[] = [
  {
    id: 'white-paint',
    materialId: 'wall-white-paint',
    label: '純白乳膠漆',
    color: '#f1f5f9',
    roughness: 0.88,
    metalness: 0.0,
  },
  {
    id: 'concrete',
    materialId: 'wall-concrete',
    label: '清水模灰',
    color: '#94a3b8',
    roughness: 0.92,
    metalness: 0.05,
  },
  {
    id: 'red-brick',
    materialId: 'wall-red-brick',
    label: '經典紅磚牆',
    color: '#c2593f',
    roughness: 0.9,
    metalness: 0.02,
  },
  {
    id: 'culture-brick',
    materialId: 'wall-culture-brick',
    label: '淺灰文化磚',
    color: '#cbd5e1',
    roughness: 0.88,
    metalness: 0.02,
  },
  {
    id: 'wood-partition',
    materialId: 'wall-wood-partition',
    label: '木質隔間',
    color: '#b47b48',
    roughness: 0.75,
    metalness: 0.04,
  },
  {
    id: 'metal-brushed',
    materialId: 'wall-metal-brushed',
    label: '拉絲金屬板',
    color: '#94a3b8',
    roughness: 0.3,
    metalness: 0.82,
  },
  {
    id: 'metal-dark',
    materialId: 'wall-metal-dark',
    label: '黑鐵金屬牆',
    color: '#334155',
    roughness: 0.42,
    metalness: 0.78,
  },
  {
    id: 'glass-curtain',
    materialId: 'wall-glass-curtain',
    label: '玻璃帷幕牆',
    color: '#bae6fd',
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.42,
  },
];

export const DEFAULT_WALL_SETTINGS: WallSettings = {
  directWallMode: true,
  thicknessCm: 15,
  heightCm: 280,
  color: WALL_MATERIAL_PRESETS[0].color,
  roughness: WALL_MATERIAL_PRESETS[0].roughness,
  metalness: WALL_MATERIAL_PRESETS[0].metalness,
  showDimensions: true,
  cornerSnap: true,
  showLowerFloorRef: true,
  materialId: WALL_MATERIAL_PRESETS[0].materialId,
  uvScale: 1.0,
};

/** 各形狀類型的中文名稱與預設調色盤 */
export const SHAPE_LABELS: Record<ShapeType, string> = {
  polygon: '多邊形',
  freehand: '自由曲線',
  arc: '圓弧線',
  rectangle: '矩形',
  circle: '圓形',
  semicircle: '半圓形',
  pentagon: '正五邊形',
  hexagon: '正六邊形',
  star: '五角星',
  'primitive-box': '3D 立方體',
  'primitive-sphere': '3D 球體',
  'primitive-cylinder': '3D 圓柱體',
  'primitive-cone': '3D 圓錐體',
};

export const SHAPE_PALETTE = [
  '#6366f1',
  '#38bdf8',
  '#34d399',
  '#fbbf24',
  '#f472b6',
  '#a78bfa',
  '#fb7185',
  '#2dd4bf',
];

/** 門窗元件類型（9 種建築標準門窗） */
export type OpeningType =
  | 'single-door'
  | 'double-door'
  | 'sliding-door'
  | 'folding-door'
  | 'standard-window'
  | 'floor-window'
  | 'bay-window'
  | 'fixed-window'
  | 'wall-opening';

/** 門窗開啟方向 */
export type SwingHinge = 'left' | 'right';
export type SwingSide = 'inward' | 'outward';

/** 放置於牆體上的門窗實體資料 */
export interface OpeningItem {
  id: string;
  wallId: string;
  segmentIndex: number;
  /** 沿該線段的位置比例 (0 ~ 1) */
  t: number;
  type: OpeningType;
  name: string;
  widthCm: number;
  heightCm: number;
  sillHeightCm: number;
  swingHinge: SwingHinge;
  swingSide: SwingSide;
  /** 純開孔造型：矩形或拱門 */
  archTop: boolean;
  /** 自訂外框／門扇顏色 */
  color?: string;
  /** 程式化 PBR 材質預設 ID */
  materialId?: string;
  roughness?: number;
  metalness?: number;
  uvScale?: number;
}

/** 門窗元件庫預設規格 */
export interface OpeningPreset {
  type: OpeningType;
  label: string;
  widthCm: number;
  heightCm: number;
  sillHeightCm: number;
  archTop: boolean;
}

export const OPENING_PRESETS: OpeningPreset[] = [
  {
    type: 'single-door',
    label: '單開門',
    widthCm: 90,
    heightCm: 210,
    sillHeightCm: 0,
    archTop: false,
  },
  {
    type: 'double-door',
    label: '雙開門',
    widthCm: 160,
    heightCm: 210,
    sillHeightCm: 0,
    archTop: false,
  },
  {
    type: 'sliding-door',
    label: '推拉門',
    widthCm: 180,
    heightCm: 210,
    sillHeightCm: 0,
    archTop: false,
  },
  {
    type: 'folding-door',
    label: '摺疊門',
    widthCm: 240,
    heightCm: 220,
    sillHeightCm: 0,
    archTop: false,
  },
  {
    type: 'standard-window',
    label: '標準窗',
    widthCm: 120,
    heightCm: 110,
    sillHeightCm: 90,
    archTop: false,
  },
  {
    type: 'floor-window',
    label: '落地窗',
    widthCm: 200,
    heightCm: 240,
    sillHeightCm: 10,
    archTop: false,
  },
  {
    type: 'bay-window',
    label: '凸窗（飄窗）',
    widthCm: 180,
    heightCm: 140,
    sillHeightCm: 50,
    archTop: false,
  },
  {
    type: 'fixed-window',
    label: '固定景觀窗',
    widthCm: 160,
    heightCm: 150,
    sillHeightCm: 75,
    archTop: false,
  },
  {
    type: 'wall-opening',
    label: '矩形開孔',
    widthCm: 100,
    heightCm: 220,
    sillHeightCm: 0,
    archTop: false,
  },
  {
    type: 'wall-opening',
    label: '拱形門洞',
    widthCm: 110,
    heightCm: 230,
    sillHeightCm: 0,
    archTop: true,
  },
];

/** 地板層設定 */
export interface FlooringConfig {
  enabled: boolean;
  thicknessCm: number; // 預設 5 cm
  materialId: string;
  tintColor: string;
  roughness: number;
  uvScale: number;
}

/** 天花板造型形式 */
export type CeilingStyle = 'flat' | 'cove' | 'wood-slat' | 'none';

export const CEILING_STYLE_OPTIONS: { id: CeilingStyle; label: string }[] = [
  { id: 'flat', label: '平釘石膏板' },
  { id: 'cove', label: '間接照明層板' },
  { id: 'wood-slat', label: '現代木格柵' },
  { id: 'none', label: '無天花板(裸頂)' },
];

export const CEILING_COLOR_OPTIONS: { id: string; label: string; color: string; materialId: string }[] = [
  { id: 'pure-white', label: '純白', color: '#ffffff', materialId: 'white-latex' },
  { id: 'warm-white', label: '暖白', color: '#f5efe6', materialId: 'warm-gypsum' },
  { id: 'natural-wood', label: '原木色', color: '#c89b6e', materialId: 'wood-grille' },
  { id: 'concrete', label: '清水模', color: '#94a3b8', materialId: 'industrial-dark' },
];

/** 天花板層設定 */
export interface CeilingConfig {
  enabled: boolean;
  style?: CeilingStyle; // 預設 'flat'
  thicknessCm: number; // 預設 10 cm
  heightOffsetCm: number; // 挑高(+)或降板(-)偏移，預設 0 cm
  materialId: string;
  tintColor: string;
  roughness: number;
  uvScale: number;
  /** 俯視檢視時是否維持顯示（false = 俯視或室內檢視時自動隱藏） */
  visibleInTopView: boolean;
}

/** 屋頂類型（含 5 種建築屋頂形式） */
export type RoofType = 'flat' | 'gable' | 'hip' | 'shed' | 'pitched-tile';

/** 屋頂結構設定 */
export interface RoofConfig {
  enabled: boolean;
  type: RoofType;
  pitchAngle: number; // 坡度 0 ~ 45 度
  overhangCm: number; // 屋簷出挑深度，預設 40 cm
  thicknessCm: number; // 屋頂厚度，預設 15 cm
  ridgeAxis?: 'x' | 'z'; // 雙坡屋脊方向
  shedDirection?: 'north' | 'south' | 'east' | 'west'; // 單坡傾斜方向
  materialId: string;
  tintColor: string;
  roughness: number;
  uvScale: number;
}

export const DEFAULT_FLOORING_CONFIG: FlooringConfig = {
  enabled: true,
  thicknessCm: 5,
  materialId: 'oak-wood',
  tintColor: '#ffffff',
  roughness: 0.65,
  uvScale: 1.0,
};

export const DEFAULT_CEILING_CONFIG: CeilingConfig = {
  enabled: false,
  style: 'flat',
  thicknessCm: 10,
  heightOffsetCm: 0,
  materialId: 'white-latex',
  tintColor: '#ffffff',
  roughness: 0.88,
  uvScale: 1.0,
  visibleInTopView: false,
};

export const DEFAULT_ROOF_CONFIG: RoofConfig = {
  enabled: false,
  type: 'gable',
  pitchAngle: 25,
  overhangCm: 40,
  thicknessCm: 15,
  ridgeAxis: 'x',
  shedDirection: 'south',
  materialId: 'asphalt-shingle',
  tintColor: '#ffffff',
  roughness: 0.85,
  uvScale: 1.0,
};

/** 樓層定義 */
export interface FloorLevel {
  id: string;
  name: string; // 例如 '1F 一樓', '2F 二樓', 'B1 地下室'
  levelIndex: number; // 0 為 1F, 1 為 2F, -1 為 B1
  floorHeightCm: number; // 淨高（預設 280 cm）
  slabThicknessCm: number; // 樓板厚度（預設 15 cm）
  visible: boolean; // 3D 視圖顯示開關
  slabCutouts: Point2D[][]; // 手動繪製的樓板開孔 / 挑高天井
  flooring: FlooringConfig;
  ceiling: CeilingConfig;
  roof: RoofConfig;
}

/** 不同規格地板預設清單 */
export interface FloorSpecPreset {
  id: string;
  label: string;
  desc: string;
  materialId: string;
  thicknessCm: number;
  roughness: number;
  uvScale: number;
}

export const FLOOR_SPEC_PRESETS: FloorSpecPreset[] = [
  {
    id: 'spec-oak-thin',
    label: '超耐磨實木地板',
    desc: '厚 2 cm · 原木拼縫',
    materialId: 'oak-wood',
    thicknessCm: 2,
    roughness: 0.62,
    uvScale: 1.4,
  },
  {
    id: 'spec-oak-raised',
    label: '架高和室木地板',
    desc: '厚 12 cm · 架高收納',
    materialId: 'oak-wood',
    thicknessCm: 12,
    roughness: 0.65,
    uvScale: 1.2,
  },
  {
    id: 'spec-marble',
    label: '拋光大理石磚',
    desc: '厚 3 cm · 80×80 大磚',
    materialId: 'marble-tile',
    thicknessCm: 3,
    roughness: 0.22,
    uvScale: 1.0,
  },
  {
    id: 'spec-concrete',
    label: '清水模無縫地坪',
    desc: '厚 5 cm · 霧面微粒',
    materialId: 'matte-concrete',
    thicknessCm: 5,
    roughness: 0.88,
    uvScale: 1.0,
  },
  {
    id: 'spec-hex',
    label: '復古六角花磚',
    desc: '厚 2 cm · 衛浴/玄關',
    materialId: 'hex-mosaic',
    thicknessCm: 2,
    roughness: 0.45,
    uvScale: 1.8,
  },
  {
    id: 'spec-deck',
    label: '戶外防腐木甲板',
    desc: '厚 6 cm · 陽台/露台',
    materialId: 'deck-wood',
    thicknessCm: 6,
    roughness: 0.78,
    uvScale: 1.2,
  },
];

export const DEFAULT_FLOORS: FloorLevel[] = [
  {
    id: 'floor-1',
    name: '1F 一樓',
    levelIndex: 0,
    floorHeightCm: 280,
    slabThicknessCm: 15,
    visible: true,
    slabCutouts: [],
    flooring: { ...DEFAULT_FLOORING_CONFIG },
    ceiling: { ...DEFAULT_CEILING_CONFIG },
    roof: { ...DEFAULT_ROOF_CONFIG },
  },
];

/** 垂直動線元件類型 */
export type CirculationType =
  | 'straight-stair'
  | 'l-stair'
  | 'u-stair'
  | 'spiral-stair'
  | 'elevator';

/** 扶手樣式 */
export type HandrailStyle = 'none' | 'single' | 'double' | 'glass';

/** 垂直動線材質預設 */
export type CirculationMaterialId =
  | 'wood'
  | 'concrete'
  | 'metal'
  | 'glass-modern';

export interface CirculationMaterialSpec {
  id: CirculationMaterialId;
  label: string;
  stepColor: string;
  frameColor: string;
  roughness: number;
  metalness: number;
}

export const CIRCULATION_MATERIALS: CirculationMaterialSpec[] = [
  {
    id: 'wood',
    label: '原木踏階',
    stepColor: '#b47b48',
    frameColor: '#334155',
    roughness: 0.65,
    metalness: 0.08,
  },
  {
    id: 'concrete',
    label: '清水模',
    stepColor: '#94a3b8',
    frameColor: '#475569',
    roughness: 0.9,
    metalness: 0.05,
  },
  {
    id: 'metal',
    label: '金屬工業風',
    stepColor: '#334155',
    frameColor: '#1e293b',
    roughness: 0.35,
    metalness: 0.8,
  },
  {
    id: 'glass-modern',
    label: '玻璃現代風',
    stepColor: '#cbd5e1',
    frameColor: '#64748b',
    roughness: 0.2,
    metalness: 0.6,
  },
];

/** 樓梯與電梯實體資料 */
export interface VerticalItem {
  id: string;
  name: string;
  type: CirculationType;
  floorId: string; // 起始樓層 ID
  /** 電梯專用：貫穿起始與結束樓層索引 */
  startFloorIndex: number;
  endFloorIndex: number;
  position: Point2D;
  rotationDeg: number; // 0, 90, 180, 270 或吸附牆面角度
  mirror: boolean; // 左右轉向鏡像
  widthCm: number; // 梯寬或電梯井寬（預設 100 / 160 cm）
  treadDepthCm: number; // 踏深（預設 26 cm）
  handrailStyle: HandrailStyle;
  materialId: CirculationMaterialId;
  elevatorShaftType: 'solid' | 'glass';
  /** 是否自動在上層樓板建立樓梯井/電梯井開孔 */
  autoCutSlab: boolean;
}

export interface CirculationPreset {
  type: CirculationType;
  label: string;
  desc: string;
  defaultWidthCm: number;
  defaultTreadDepthCm: number;
  elevatorShaftType?: 'solid' | 'glass';
}

export const CIRCULATION_PRESETS: CirculationPreset[] = [
  {
    type: 'straight-stair',
    label: '直跑梯',
    desc: '單向直線踏階',
    defaultWidthCm: 100,
    defaultTreadDepthCm: 26,
  },
  {
    type: 'l-stair',
    label: 'L 型轉角梯',
    desc: '含 90° 轉角平台',
    defaultWidthCm: 100,
    defaultTreadDepthCm: 26,
  },
  {
    type: 'u-stair',
    label: 'U 型折返梯',
    desc: '雙跑 180° 平台',
    defaultWidthCm: 100,
    defaultTreadDepthCm: 26,
  },
  {
    type: 'spiral-stair',
    label: '螺旋旋轉梯',
    desc: '中柱扇形踏階',
    defaultWidthCm: 95,
    defaultTreadDepthCm: 26,
  },
  {
    type: 'elevator',
    label: '標準家用電梯',
    desc: '實心井道/對開門',
    defaultWidthCm: 150,
    defaultTreadDepthCm: 26,
    elevatorShaftType: 'solid',
  },
  {
    type: 'elevator',
    label: '全景玻璃電梯',
    desc: '透明井道/觀光車廂',
    defaultWidthCm: 160,
    defaultTreadDepthCm: 26,
    elevatorShaftType: 'glass',
  },
];

/** 室內家具分類 */
export type FurnitureCategory = 'living' | 'bedroom' | 'dining' | 'bathroom' | 'study';

/** 室內家具類型（32 種精選低多邊形居家與辦公家具） */
export type FurnitureType =
  | 'sofa-3'
  | 'sofa-2'
  | 'l-sofa'
  | 'armchair'
  | 'coffee-table'
  | 'side-table'
  | 'tv-stand'
  | 'shoe-cabinet'
  | 'floor-lamp'
  | 'plant-pot'
  | 'double-bed'
  | 'single-bed'
  | 'wardrobe'
  | 'nightstand'
  | 'dressing-table'
  | 'dining-set'
  | 'round-dining-set'
  | 'island-bar'
  | 'kitchen-counter'
  | 'fridge'
  | 'washing-machine'
  | 'toilet'
  | 'vanity'
  | 'shower'
  | 'bathtub'
  | 'desk'
  | 'l-desk'
  | 'office-chair'
  | 'bookshelf'
  | 'conference-table'
  | 'filing-cabinet'
  | 'reception-desk';

/** 家具主要材質色票（8 種專業裝修 PBR 色票） */
export type FurnitureMaterialId =
  | 'wood'
  | 'oak-light'
  | 'walnut'
  | 'fabric-gray'
  | 'fabric-beige'
  | 'leather-brown'
  | 'matte-black'
  | 'white';

export interface FurnitureMaterialOption {
  id: FurnitureMaterialId;
  label: string;
  color: string;
  roughness: number;
  metalness: number;
}

export const FURNITURE_MATERIAL_OPTIONS: FurnitureMaterialOption[] = [
  { id: 'wood', label: '溫潤原木', color: '#b88456', roughness: 0.58, metalness: 0.04 },
  { id: 'oak-light', label: '淺橡木', color: '#d4b48c', roughness: 0.62, metalness: 0.03 },
  { id: 'walnut', label: '胡桃深木', color: '#5c3d28', roughness: 0.52, metalness: 0.06 },
  { id: 'fabric-gray', label: '亞麻布灰', color: '#788292', roughness: 0.92, metalness: 0.0 },
  { id: 'fabric-beige', label: '米杏布藝', color: '#d6cbb9', roughness: 0.92, metalness: 0.0 },
  { id: 'leather-brown', label: '焦糖皮革', color: '#7c4825', roughness: 0.42, metalness: 0.08 },
  { id: 'matte-black', label: '消光黑鐵', color: '#272c35', roughness: 0.36, metalness: 0.68 },
  { id: 'white', label: '消光純白', color: '#f1f5f9', roughness: 0.38, metalness: 0.04 },
];

/** 家具實體資料 */
export interface FurnitureItem {
  id: string;
  name: string;
  type: FurnitureType;
  category: FurnitureCategory;
  floorId: string;
  position: Point2D;
  rotationDeg: number; // 0, 90, 180, 270 或牆邊吸附角度
  widthCm: number; // 寬度 (X)
  depthCm: number; // 深度 (Z/Y)
  heightCm: number; // 高度 (Y)
  materialId: FurnitureMaterialId;
  /** 自訂覆蓋顏色（由材質調色盤或油漆刷指定） */
  customColor?: string;
  /** 程式化 PBR 紋理材質 ID */
  textureId?: string;
  roughness?: number;
  metalness?: number;
  uvScale?: number;
}

/** 家具元件庫預設規格 */
export interface FurniturePreset {
  type: FurnitureType;
  category: FurnitureCategory;
  label: string;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  defaultMaterialId: FurnitureMaterialId;
}

export const FURNITURE_CATEGORIES: { id: FurnitureCategory; label: string }[] = [
  { id: 'living', label: '客廳玄關' },
  { id: 'bedroom', label: '臥室家具' },
  { id: 'dining', label: '餐廚陽台' },
  { id: 'study', label: '書房辦公' },
  { id: 'bathroom', label: '衛浴設備' },
];

export const FURNITURE_PRESETS: FurniturePreset[] = [
  // 客廳玄關
  { type: 'sofa-3', category: 'living', label: '三人沙發', widthCm: 210, depthCm: 90, heightCm: 80, defaultMaterialId: 'fabric-gray' },
  { type: 'sofa-2', category: 'living', label: '雙人沙發', widthCm: 160, depthCm: 85, heightCm: 80, defaultMaterialId: 'fabric-gray' },
  { type: 'l-sofa', category: 'living', label: 'L型沙發', widthCm: 260, depthCm: 170, heightCm: 82, defaultMaterialId: 'fabric-gray' },
  { type: 'armchair', category: 'living', label: '單人扶手椅', widthCm: 85, depthCm: 85, heightCm: 80, defaultMaterialId: 'leather-brown' },
  { type: 'coffee-table', category: 'living', label: '茶幾', widthCm: 120, depthCm: 60, heightCm: 42, defaultMaterialId: 'walnut' },
  { type: 'side-table', category: 'living', label: '圓形邊幾', widthCm: 48, depthCm: 48, heightCm: 54, defaultMaterialId: 'oak-light' },
  { type: 'tv-stand', category: 'living', label: '電視櫃', widthCm: 180, depthCm: 45, heightCm: 50, defaultMaterialId: 'walnut' },
  { type: 'shoe-cabinet', category: 'living', label: '玄關鞋櫃', widthCm: 120, depthCm: 38, heightCm: 110, defaultMaterialId: 'oak-light' },
  { type: 'floor-lamp', category: 'living', label: '落地立燈', widthCm: 42, depthCm: 42, heightCm: 165, defaultMaterialId: 'matte-black' },
  { type: 'plant-pot', category: 'living', label: '室內植栽', widthCm: 55, depthCm: 55, heightCm: 135, defaultMaterialId: 'white' },
  // 臥室
  { type: 'double-bed', category: 'bedroom', label: '雙人床', widthCm: 180, depthCm: 200, heightCm: 95, defaultMaterialId: 'fabric-beige' },
  { type: 'single-bed', category: 'bedroom', label: '單人床', widthCm: 110, depthCm: 200, heightCm: 90, defaultMaterialId: 'oak-light' },
  { type: 'wardrobe', category: 'bedroom', label: '衣櫃', widthCm: 150, depthCm: 60, heightCm: 210, defaultMaterialId: 'oak-light' },
  { type: 'nightstand', category: 'bedroom', label: '床頭櫃', widthCm: 50, depthCm: 45, heightCm: 55, defaultMaterialId: 'oak-light' },
  { type: 'dressing-table', category: 'bedroom', label: '梳妝台', widthCm: 100, depthCm: 48, heightCm: 135, defaultMaterialId: 'oak-light' },
  // 餐廚陽台
  { type: 'dining-set', category: 'dining', label: '四人餐桌椅組', widthCm: 150, depthCm: 120, heightCm: 76, defaultMaterialId: 'wood' },
  { type: 'round-dining-set', category: 'dining', label: '圓餐桌組', widthCm: 130, depthCm: 130, heightCm: 76, defaultMaterialId: 'oak-light' },
  { type: 'island-bar', category: 'dining', label: '中島吧台', widthCm: 180, depthCm: 90, heightCm: 90, defaultMaterialId: 'white' },
  { type: 'kitchen-counter', category: 'dining', label: '流理台櫥櫃', widthCm: 220, depthCm: 65, heightCm: 86, defaultMaterialId: 'white' },
  { type: 'fridge', category: 'dining', label: '冰箱', widthCm: 80, depthCm: 75, heightCm: 180, defaultMaterialId: 'white' },
  { type: 'washing-machine', category: 'dining', label: '洗衣機', widthCm: 65, depthCm: 65, heightCm: 88, defaultMaterialId: 'white' },
  // 書房辦公
  { type: 'desk', category: 'study', label: '書桌', widthCm: 140, depthCm: 70, heightCm: 75, defaultMaterialId: 'oak-light' },
  { type: 'l-desk', category: 'study', label: 'L型辦公桌', widthCm: 180, depthCm: 150, heightCm: 75, defaultMaterialId: 'walnut' },
  { type: 'office-chair', category: 'study', label: '辦公椅', widthCm: 60, depthCm: 60, heightCm: 95, defaultMaterialId: 'matte-black' },
  { type: 'bookshelf', category: 'study', label: '書櫃', widthCm: 120, depthCm: 35, heightCm: 190, defaultMaterialId: 'walnut' },
  { type: 'conference-table', category: 'study', label: '六人會議桌', widthCm: 240, depthCm: 120, heightCm: 76, defaultMaterialId: 'walnut' },
  { type: 'filing-cabinet', category: 'study', label: '檔案櫃', widthCm: 80, depthCm: 45, heightCm: 120, defaultMaterialId: 'white' },
  { type: 'reception-desk', category: 'study', label: '接待櫃台', widthCm: 200, depthCm: 70, heightCm: 105, defaultMaterialId: 'wood' },
  // 衛浴
  { type: 'toilet', category: 'bathroom', label: '馬桶', widthCm: 45, depthCm: 70, heightCm: 78, defaultMaterialId: 'white' },
  { type: 'vanity', category: 'bathroom', label: '洗手台浴櫃', widthCm: 90, depthCm: 50, heightCm: 85, defaultMaterialId: 'white' },
  { type: 'shower', category: 'bathroom', label: '淋浴間', widthCm: 100, depthCm: 100, heightCm: 210, defaultMaterialId: 'white' },
  { type: 'bathtub', category: 'bathroom', label: '浴缸', widthCm: 160, depthCm: 80, heightCm: 58, defaultMaterialId: 'white' },
];

/** 匯入 3D 模型的樹狀父子組件節點資訊 */
export interface ModelPartInfo {
  id: string;
  name: string;
  children?: ModelPartInfo[];
}

/** 單一子組件的獨立編輯覆寫狀態 */
export interface ModelPartOverride {
  visible?: boolean;
  color?: string;
  materialId?: string;
  uvScale?: number;
  bumpScale?: number;
  roughness?: number;
  metalness?: number;
  positionOffset?: [number, number, number];
  rotationOffset?: [number, number, number];
  scaleFactor?: [number, number, number];
}

/** 匯入的外部 3D 模型（支援 .glb / .gltf / .fbx / .usdz 與骨架/形變動畫） */
export interface ImportedModelItem {
  id: string;
  name: string;
  format: 'glb' | 'gltf' | 'fbx' | 'usdz';
  objectUrl: string;
  floorId: string;
  position: Point2D;
  rotationDeg: number;
  scale: number;
  baseScale?: number;
  scaleX?: number;
  scaleY?: number;
  scaleZ?: number;
  widthM: number;
  depthM: number;
  heightM: number;
  /** 離屏正交相機自動擷取的透明底 2D 上視圖 PNG DataURL */
  topViewDataUrl?: string;
  /** 動畫資訊 */
  availableAnimations: string[];
  activeAnimation: string | null;
  isPlaying: boolean;
  loopMode: 'repeat' | 'once';
  playbackSpeed: number;
  currentTime: number;
  duration: number;
  /** 隱藏狀態 */
  hidden?: boolean;
  /** 群組 ID（Ctrl+G 與繪製圖形共同編組） */
  groupId?: string;
  /** 模型內部子組件清單與單獨覆寫設定 */
  parts?: ModelPartInfo[];
  partOverrides?: Record<string, ModelPartOverride>;
}

/** 專案存檔與自動草稿快照結構 */
export interface ProjectSnapshot {
  version: string;
  savedAt: string;
  appMode: AppMode;
  floors: FloorLevel[];
  activeFloorId: string;
  shapes: Shape2DItem[];
  openings: OpeningItem[];
  circulations: VerticalItem[];
  furnitures: FurnitureItem[];
  wallSettings: WallSettings;
  lightConfig: LightConfig;
}
