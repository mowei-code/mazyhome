import {
  FURNITURE_PRESETS,
  OPENING_PRESETS,
  type CirculationType,
  type FurnitureItem,
  type FurnitureType,
  type OpeningItem,
  type OpeningType,
  type Point2D,
  type Shape2DItem,
  type SwingHinge,
  type SwingSide,
  type VerticalItem,
} from '../types/scene';
import {
  loadStoredAiConfig,
  loadStoredApiKeys,
} from '../services/aiService';

export interface FloorplanRawWall {
  x1: number; // 0..1 normalized image X
  y1: number; // 0..1 normalized image Y
  x2: number;
  y2: number;
  thicknessCm?: number;
  label?: string;
}

export interface FloorplanRawOpening {
  x: number; // 0..1 normalized center X
  y: number; // 0..1 normalized center Y
  type: OpeningType;
  widthCm?: number;
  swingHinge?: SwingHinge;
  swingSide?: SwingSide;
  label?: string;
}

export interface FloorplanRawFurniture {
  x: number; // 0..1 normalized center X
  y: number; // 0..1 normalized center Y
  type: FurnitureType;
  rotationDeg?: number;
  widthCm?: number;
  depthCm?: number;
  materialId?: 'wood' | 'fabric-gray' | 'leather-brown' | 'white';
  label?: string;
}

export interface FloorplanRawStair {
  x: number; // 0..1 normalized center X
  y: number; // 0..1 normalized center Y
  type: Exclude<CirculationType, 'elevator'>;
  rotationDeg?: number;
  widthCm?: number;
  label?: string;
}

export interface FloorplanRecognitionRaw {
  summary?: string;
  /** 若圖面上標示了建築總寬尺寸（例如 12.5m），AI 回傳對應「整張圖片寬度」的估算公尺數 */
  estimatedImageWidthM?: number;
  walls: FloorplanRawWall[];
  openings: FloorplanRawOpening[];
  furnitures: FloorplanRawFurniture[];
  stairs?: FloorplanRawStair[];
}

export type FloorplanScanMode = 'precision' | 'fast';

export interface FloorplanRecognizeOptions {
  forceRefresh?: boolean;
  scanMode?: FloorplanScanMode;
  inkBoost?: number; // 1.0 = normal, 1.3 = medium, 1.6 = high
  onProgress?: (stage: 'walls' | 'furniture' | 'done') => void;
}

export interface FloorplanBuildOptions {
  /** 圖片實際寬度對應的真實世界公尺數（例如 10m） */
  realWidthM: number;
  /** 圖片原始寬高比 height / width */
  aspectRatio: number;
  /** 目標樓層 ID */
  floorId: string;
  /** 預設牆高（公分） */
  wallHeightCm: number;
  /** 預設牆厚（公分） */
  defaultWallThicknessCm: number;
  /** 是否套用正交拉直與端點吸附 */
  orthogonalSnap?: boolean;
  /** 最短保留牆段長度（公分，預設 15） */
  minWallLengthCm?: number;
  /** 正交拉直容許角度（度，預設 6） */
  orthoToleranceDeg?: number;
  /** 牆角端點吸附距離（公分，預設 24） */
  cornerSnapCm?: number;
  includeWalls: boolean;
  includeOpenings: boolean;
  includeFurniture: boolean;
  includeStairs?: boolean;
}

export interface FloorplanBuildResult {
  shapes: Shape2DItem[];
  openings: OpeningItem[];
  furnitures: FurnitureItem[];
  circulations: VerticalItem[];
  summary: string;
}

const VALID_OPENING_TYPES: OpeningType[] = [
  'single-door',
  'double-door',
  'sliding-door',
  'folding-door',
  'standard-window',
  'floor-window',
  'bay-window',
  'fixed-window',
  'wall-opening',
];

const VALID_FURNITURE_TYPES: FurnitureType[] = FURNITURE_PRESETS.map(
  (p) => p.type
);

function getOpeningCatalogText(): string {
  return OPENING_PRESETS.map(
    (p) => `${p.type}(${p.label}, 預設寬${p.widthCm}cm)`
  ).join('、');
}

function getFurnitureCatalogText(): string {
  return FURNITURE_PRESETS.map(
    (p) => `${p.type}(${p.label}, ${p.widthCm}x${p.depthCm}cm)`
  ).join('、');
}

function buildWallsAndOpeningsPrompt(): string {
  const openingCatalog = getOpeningCatalogText();
  return `你是一位資深建築 CAD 結構識圖專家。這次任務**只辨識「所有牆體」與「所有門窗」**，請忽略所有家具、汽車、指北針與尺寸線。

### 關鍵座標規則（非常重要）
- 所有座標均使用「圖片正規化座標」（左上角為 0,0，右下角為 1,1）。
- 務必精準對應圖片上實際牆體的**中心線**位置，不要憑空偏移或省略。
- **不可只回傳最外圈 4 面牆**！一張住宅平面圖通常有 **12 ~ 28 道牆段**（含外牆、所有房間/衛浴/廚房/陽台/玄關/車庫的隔間牆與短牆）。

### walls（實心黑牆與斜線剖面牆皆須辨識！）
- 格式：{ x1, y1, x2, y2, thicknessCm, label }
- 牆體的常見畫法包含：
  - 黑色實心粗線 / 深色填充長條
  - **雙平行線中間填滿斜線（hatch）或灰色網底的標準建築剖面牆**
- 請依序逐區掃描，每一道都要列出：
  1. 最外圈外牆（含凹凸轉角與陽台/車庫圍牆，thicknessCm 約 18~20）
  2. 所有室內隔間牆（臥室間、衛浴間、衛浴與走道、廚房與陽台、客廳電視牆／隔屏、玄關左右短牆、衣櫃旁短牆，thicknessCm 約 10~15）
  3. 遇到轉角或 T 字交會處，請讓牆段端點準確對齊交會點。

### openings（所有門與窗皆須列出）
- 只允許使用以下 9 種內建類型：${openingCatalog}。
- 格式：{ x, y, type, widthCm, swingHinge("left"|"right"), swingSide("inward"|"outward"), label }
- 辨識準則：
  - 單扇弧線開門 → single-door
  - 對稱雙弧雙開門 → double-door
  - 雙軌平行拉門（廚房/陽台/更衣室）→ sliding-door
  - 手風琴折線門 → folding-door
  - 外牆上的雙層平行窗框線 → standard-window（大面落地採光 → floor-window；外凸飄窗 → bay-window；無開扇大片玻璃 → fixed-window）
  - 無門扇純通道開口（如車庫大門/走道開口）→ wall-opening
- (x, y) 務必精確落在該門窗所在的牆中心線上。

### stairs（樓梯辨識，若有階梯符號請務必列出）
- 類型只允許：straight-stair（直跑梯，一排平行踏階+箭頭）、l-stair（L型轉角梯）、u-stair（U型雙跑折返梯）、spiral-stair（螺旋圓梯）。
- 格式：{ x, y, type, rotationDeg, widthCm, label }。
  - (x, y) 為樓梯佔據矩形的中心點（0.00~1.00 正規化座標）。
  - rotationDeg：0=上樓方向朝上方(-Y)；90=朝右(+X)；180=朝下(+Y)；270=朝左(-X)。

### estimatedImageWidthM（比例尺自動偵測）
- 若圖面上有清楚標示尺寸（例如 12.5m、1250cm、或各房間分段相加 4.5+3.5+4.5=12.5m），請依該「建築寬度 ÷ 建築佔圖片寬度比例」推算出**整張送出圖片總寬**對應的真實公尺數（數字，例如 20）；若圖面完全沒有尺寸標註則省略此欄位。
- summary：以一句正體中文簡述空間格局（例如：三房兩廳兩衛含廚房陽台與車庫）。

請只回傳純 JSON（不要 Markdown、不要程式碼圍欄、不要額外說明）：
{
  "summary": "...",
  "estimatedImageWidthM": 0,
  "walls": [],
  "openings": [],
  "stairs": []
}`;
}

function buildFurnitureOnlyPrompt(): string {
  const furnitureCatalog = getFurnitureCatalogText();
  return `你是一位資深室內設計平面配置識圖專家。這次任務**只辨識「室內家具與設備」**，請忽略牆體、尺寸線與文字。

### 關鍵座標規則（非常重要）
- 所有座標均使用「0.00 ~ 1.00 的小數正規化座標」（左上角為 0.0, 0.0，右下角為 1.0, 1.0，例如 {"x": 0.24, "y": 0.36}；**嚴禁**使用 0~1000 整數或像素座標）。
- 只允許使用以下內建家具類型（嚴格禁止編造清單外的 type）：${furnitureCatalog}。
- 格式：{ x, y, type, rotationDeg, widthCm, depthCm, label }。
- 請逐房掃描，不要漏掉也不要重複多算：
  - 客廳／玄關：沙發（L型用 l-sofa）、扶手椅、茶幾、電視櫃、鞋櫃、盆栽（plant-pot）、立燈（floor-lamp）
  - 臥室：雙人床／單人床、床頭櫃、衣櫃（畫有斜線或吊衣桿的長條櫃體）、梳妝台
  - 餐廳／廚房／陽台：餐桌椅組、中島、流理台（含水槽/爐台）、冰箱、洗衣機（陽台方形含圓圈）
  - 衛浴：馬桶、洗手台浴櫃、淋浴間（含花灑斜線）、浴缸
  - 書房／辦公：書桌（desk）、L型辦公桌（l-desk）、書椅/辦公椅（office-chair）、書櫃、會議桌、檔案櫃、接待櫃台
- rotationDeg（順時針角度）：0=背靠上方牆/正面朝下；90=背靠右牆/正面朝左；180=背靠下方牆/正面朝上；270=背靠左牆/正面朝右。
- 中心點 (x, y) 務必依照圖面實際位置獨立計算每個房間內家具的正中心，不可把不同房間家具擠在同一座標（例如左上主臥約 x:0.15~0.35, y:0.15~0.40；右下廚房約 x:0.65~0.88, y:0.55~0.85）。

請只回傳純 JSON（不要 Markdown、不要程式碼圍欄、不要額外說明）：
{
  "furnitures": []
}`;
}

function buildRecognitionPrompt(): string {
  const openingCatalog = getOpeningCatalogText();
  const furnitureCatalog = getFurnitureCatalogText();

  return `你是一位資深建築與室內設計 CAD 識圖專家。請仔細辨識這張「平面墨線圖（Floor Plan）」，並以嚴格 JSON 格式輸出其中的牆體、門窗與家具布置。

### 輸出座標規範
- 所有座標均使用「圖片正規化座標」（左上角為 0,0，右下角為 1,1）。
- walls：每一道實牆或隔間牆以中心線線段表示 { x1, y1, x2, y2, thicknessCm, label }。
  - 所有黑色粗線與深色實心長條皆為牆體（包含外牆、浴室/廚房/陽台隔間牆與玄關短牆）。
  - 外牆厚度約 15~20cm，室內隔間牆約 10~15cm。
  - 務必將牆體端點盡量對齊在轉角交會處。
  - 忽略尺寸標註線、文字引線、指北針、圖框邊線。
- openings：只允許使用以下門窗類型：${openingCatalog}。
  - 格式：{ x, y, type, widthCm, swingHinge("left"|"right"), swingSide("inward"|"outward"), label }。
  - (x, y) 為該門窗位於牆體上的中心點。
  - 廚房/陽台雙軌推拉門請優先辨識為 sliding-door；單扇弧線開門為 single-door；對稱雙扇開門為 double-door；一般窗戶為 standard-window；陽台大面窗為 floor-window；無門扇門洞為 wall-opening。
- furnitures：只允許使用以下內建家具類型（嚴格禁止編造清單外的 type）：${furnitureCatalog}。
  - 格式：{ x, y, type, rotationDeg, widthCm, depthCm, label }。
  - rotationDeg 為該家具順時針旋轉角度（0 代表背靠上方牆、正面朝下；90 代表正面朝左；180 代表背靠下方牆、正面朝上；270 代表正面朝右）。
  - widthCm / depthCm 若圖面上清晰可估則填入合理公分值，否則省略由系統採用標準尺寸。
- stairs：若圖面上有樓梯階梯符號（straight-stair / l-stair / u-stair / spiral-stair），輸出 { x, y, type, rotationDeg, widthCm, label }。
- summary：以一句正體中文簡述空間格局（例如：三房兩廳兩衛含陽台）。

請只回傳純 JSON（不要 Markdown、不要程式碼圍欄、不要額外說明）：
{
  "summary": "...",
  "walls": [],
  "openings": [],
  "furnitures": [],
  "stairs": []
}`;
}

function extractJsonObject(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return candidate.slice(start, end + 1);
  }
  return candidate;
}

/** 計算簡易圖片指紋，讓同一張平面圖在調整比例尺或重新套用時維持 100% 一致結果 */
function computeImageFingerprint(base64Data: string): string {
  const len = base64Data.length;
  const head = base64Data.slice(0, 64);
  const mid = base64Data.slice(Math.floor(len / 2), Math.floor(len / 2) + 64);
  const tail = base64Data.slice(-64);
  let hash = 2166136261;
  const sample = `${len}:${head}:${mid}:${tail}`;
  for (let i = 0; i < sample.length; i++) {
    hash ^= sample.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fp_${(hash >>> 0).toString(36)}_${len}`;
}

const RECOGNITION_CACHE_KEY = 'mazyhome_floorplan_cache_v1';

function readCachedRecognition(fingerprint: string): FloorplanRecognitionRaw | null {
  try {
    const raw = localStorage.getItem(RECOGNITION_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, FloorplanRecognitionRaw>;
    return map[fingerprint] || null;
  } catch {
    return null;
  }
}

function saveCachedRecognition(fingerprint: string, result: FloorplanRecognitionRaw): void {
  try {
    const raw = localStorage.getItem(RECOGNITION_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, FloorplanRecognitionRaw>) : {};
    const keys = Object.keys(map);
    if (keys.length >= 8) {
      delete map[keys[0]];
    }
    map[fingerprint] = result;
    localStorage.setItem(RECOGNITION_CACHE_KEY, JSON.stringify(map));
  } catch {
    // 忽略容量限制
  }
}

async function callGeminiJson(
  apiKey: string,
  fallbackModels: string[],
  prompt: string,
  base64Data: string,
  mimeType: string,
  thinkingBudget: number
): Promise<Record<string, any>> {
  let lastErrorMsg = '';

  for (const modelId of fallbackModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelId
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 45000);

    try {
      const generationConfig: Record<string, unknown> = {
        temperature: 0,
        topK: 1,
        seed: 42,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',
      };
      if (modelId.startsWith('gemini-2.5')) {
        generationConfig.thinkingConfig = { thinkingBudget };
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: mimeType || 'image/jpeg',
                    data: base64Data,
                  },
                },
              ],
            },
          ],
          generationConfig,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        const rawText: string =
          json?.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p.text || '')
            .join('') || '';
        if (!rawText) {
          throw new Error('AI 未回傳任何辨識結果，請確認圖片清晰度後重試。');
        }
        try {
          return JSON.parse(extractJsonObject(rawText)) as Record<string, any>;
        } catch (parseErr) {
          console.warn(
            '[floorplanTo3d] Raw AI response parse error:',
            parseErr,
            rawText.slice(0, 500)
          );
          throw new Error(
            'AI 回傳格式不完整（可能圖面線條過於複雜），請縮小掃描框或改用高精度雙階段模式重試。'
          );
        }
      }

      lastErrorMsg =
        json?.error?.message || `平面圖辨識失敗（HTTP ${res.status}）`;
      if (
        res.status === 404 ||
        res.status === 429 ||
        res.status === 503 ||
        res.status === 500 ||
        /not found|unsupported|deprecated|thinkingConfig|high demand|overloaded|quota|unavailable/i.test(
          lastErrorMsg
        )
      ) {
        continue;
      }
      throw new Error(lastErrorMsg);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        lastErrorMsg = '辨識逾時（超過 45 秒），請稍後再試或改用較清晰的截圖。';
        continue;
      }
      throw err;
    } finally {
      window.clearTimeout(timer);
    }
  }

  throw new Error(lastErrorMsg || '平面圖辨識失敗。');
}

/** 呼叫 Gemini Vision 辨識平面墨線圖（支援高精度雙階段、確定性輸出、同圖快取與自動模型備援） */
export async function recognizeFloorplanImage(
  base64Data: string,
  mimeType: string,
  options?: FloorplanRecognizeOptions
): Promise<FloorplanRecognitionRaw> {
  const scanMode: FloorplanScanMode = options?.scanMode ?? 'precision';
  const inkBoostTag = Math.round((options?.inkBoost ?? 1) * 100);
  const fingerprint = `${computeImageFingerprint(base64Data)}_${scanMode}_${inkBoostTag}`;

  if (!options?.forceRefresh) {
    const cached = readCachedRecognition(fingerprint);
    if (cached && (cached.walls.length > 0 || cached.furnitures.length > 0)) {
      options?.onProgress?.('done');
      return cached;
    }
  }

  const keys = loadStoredApiKeys();
  const apiKey = keys.gemini.trim();
  if (!apiKey) {
    throw new Error(
      '尚未設定 Gemini API Key，請先至上方「設定 → AI API 金鑰」填入金鑰後再試。'
    );
  }

  const aiCfg = loadStoredAiConfig();
  const preferredModel = aiCfg.geminiAnalysisModel || 'gemini-2.5-flash';
  const fallbackModels = Array.from(
    new Set([
      preferredModel,
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-2.0-flash',
    ])
  );

  let normalized: FloorplanRecognitionRaw;

  if (scanMode === 'precision') {
    options?.onProgress?.('walls');
    const wallPart = await callGeminiJson(
      apiKey,
      fallbackModels,
      buildWallsAndOpeningsPrompt(),
      base64Data,
      mimeType,
      512
    );

    options?.onProgress?.('furniture');
    const furnPart = await callGeminiJson(
      apiKey,
      fallbackModels,
      buildFurnitureOnlyPrompt(),
      base64Data,
      mimeType,
      256
    );

    normalized = normalizeRawCoordinates({
      summary: typeof wallPart.summary === 'string' ? wallPart.summary : '',
      estimatedImageWidthM:
        typeof wallPart.estimatedImageWidthM === 'number' &&
        Number.isFinite(wallPart.estimatedImageWidthM) &&
        wallPart.estimatedImageWidthM >= 4 &&
        wallPart.estimatedImageWidthM <= 80
          ? Math.round(wallPart.estimatedImageWidthM * 2) / 2
          : undefined,
      walls: Array.isArray(wallPart.walls) ? wallPart.walls : [],
      openings: Array.isArray(wallPart.openings) ? wallPart.openings : [],
      furnitures: Array.isArray(furnPart.furnitures) ? furnPart.furnitures : [],
      stairs: Array.isArray(wallPart.stairs) ? wallPart.stairs : [],
    });
  } else {
    options?.onProgress?.('walls');
    const parsed = await callGeminiJson(
      apiKey,
      fallbackModels,
      buildRecognitionPrompt(),
      base64Data,
      mimeType,
      0
    );
    normalized = normalizeRawCoordinates({
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      walls: Array.isArray(parsed.walls) ? parsed.walls : [],
      openings: Array.isArray(parsed.openings) ? parsed.openings : [],
      furnitures: Array.isArray(parsed.furnitures) ? parsed.furnitures : [],
      stairs: Array.isArray(parsed.stairs) ? parsed.stairs : [],
    });
  }

  options?.onProgress?.('done');
  if (normalized.walls.length > 0 || normalized.furnitures.length > 0) {
    saveCachedRecognition(fingerprint, normalized);
  }
  return normalized;
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 投影點至線段並回傳參數 t (0..1) 與垂直距離 */
function projectPointToSegment(
  p: Point2D,
  a: Point2D,
  b: Point2D
): { t: number; distance: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return { t: 0.5, distance: dist(p, a) };
  }
  const rawT = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  const t = Math.max(0.06, Math.min(0.94, rawT));
  const proj = { x: a.x + dx * t, y: a.y + dy * t };
  return { t, distance: dist(p, proj) };
}

/**
 * 以多數決＋P90 百分位自動偵測 AI 回傳座標尺度：
 * - 若超過半數座標在 [0, 1.15] 內，則確定為 0..1 小數尺度（避免單一 1.08 離群值誤觸發 /100 導致所有家具縮成一團）
 * - 否則依序判斷 0..100（百分比）、0..1000（Gemini 空間座標）或像素尺度，最後統一安全限制於 [0, 1]
 */
function inferCoordScale(values: number[]): number {
  const valid = values
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)
    .sort((a, b) => a - b);
  if (valid.length === 0) return 1;
  const unitCount = valid.filter((v) => v <= 1.15).length;
  if (unitCount >= Math.ceil(valid.length * 0.6)) return 1;

  const p90 = valid[Math.min(valid.length - 1, Math.floor(valid.length * 0.9))];
  if (p90 <= 1.15) return 1;
  if (p90 <= 100.5) return 100;
  if (p90 <= 1000.5) return 1000;
  return Math.max(1, valid[valid.length - 1]);
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function normalizeRawCoordinates(
  raw: FloorplanRecognitionRaw
): FloorplanRecognitionRaw {
  const safeWalls = (raw.walls || []).filter(
    (w): w is FloorplanRawWall =>
      Boolean(
        w &&
          typeof w === 'object' &&
          typeof w.x1 === 'number' &&
          Number.isFinite(w.x1) &&
          typeof w.y1 === 'number' &&
          Number.isFinite(w.y1) &&
          typeof w.x2 === 'number' &&
          Number.isFinite(w.x2) &&
          typeof w.y2 === 'number' &&
          Number.isFinite(w.y2)
      )
  );
  const safeOpenings = (raw.openings || []).filter(
    (o): o is FloorplanRawOpening =>
      Boolean(
        o &&
          typeof o === 'object' &&
          typeof o.x === 'number' &&
          Number.isFinite(o.x) &&
          typeof o.y === 'number' &&
          Number.isFinite(o.y)
      )
  );
  const safeFurnitures = (raw.furnitures || []).filter(
    (f): f is FloorplanRawFurniture =>
      Boolean(
        f &&
          typeof f === 'object' &&
          typeof f.x === 'number' &&
          Number.isFinite(f.x) &&
          typeof f.y === 'number' &&
          Number.isFinite(f.y)
      )
  );
  const safeStairs = (raw.stairs || []).filter(
    (st): st is FloorplanRawStair =>
      Boolean(
        st &&
          typeof st === 'object' &&
          typeof st.x === 'number' &&
          Number.isFinite(st.x) &&
          typeof st.y === 'number' &&
          Number.isFinite(st.y)
      )
  );

  const wallVals: number[] = [];
  for (const w of safeWalls) wallVals.push(w.x1, w.y1, w.x2, w.y2);
  const wallScale = inferCoordScale(wallVals);

  const openVals: number[] = [];
  for (const o of safeOpenings) openVals.push(o.x, o.y);
  const openScale = inferCoordScale(openVals);

  const furnVals: number[] = [];
  for (const f of safeFurnitures) furnVals.push(f.x, f.y);
  const furnScale = inferCoordScale(furnVals);

  const stairVals: number[] = [];
  for (const st of safeStairs) stairVals.push(st.x, st.y);
  const stairScale = inferCoordScale(stairVals);

  return {
    ...raw,
    walls: safeWalls.map((w) => ({
      ...w,
      x1: clamp01(w.x1 / wallScale),
      y1: clamp01(w.y1 / wallScale),
      x2: clamp01(w.x2 / wallScale),
      y2: clamp01(w.y2 / wallScale),
    })),
    openings: safeOpenings.map((o) => ({
      ...o,
      x: clamp01(o.x / openScale),
      y: clamp01(o.y / openScale),
    })),
    furnitures: safeFurnitures.map((f) => ({
      ...f,
      x: clamp01(f.x / furnScale),
      y: clamp01(f.y / furnScale),
    })),
    stairs: safeStairs.map((st) => ({
      ...st,
      x: clamp01(st.x / stairScale),
      y: clamp01(st.y / stairScale),
    })),
  };
}

/** 將正規化辨識結果轉為可編輯的 MazyHome 2D/3D 實體 */
export function buildFloorplanEntities(
  rawInput: FloorplanRecognitionRaw,
  opts: FloorplanBuildOptions
): FloorplanBuildResult {
  const raw = normalizeRawCoordinates(rawInput);
  const realW = Math.max(2, opts.realWidthM || 10);
  const realH = realW * Math.max(0.3, Math.min(3, opts.aspectRatio || 0.75));
  const toWorld = (nx: number, ny: number): Point2D => ({
    x: (Math.max(0, Math.min(1, nx)) - 0.5) * realW,
    y: (Math.max(0, Math.min(1, ny)) - 0.5) * realH,
  });

  const ts = Date.now().toString(36);
  const shapes: Shape2DItem[] = [];
  const openings: OpeningItem[] = [];
  const furnitures: FurnitureItem[] = [];

  // 1. 建立牆體（含正交拉直 + 端點吸附合併）
  const wallSegments: { p1: Point2D; p2: Point2D; thicknessM: number; label: string }[] = [];
  const minWallM = Math.max(0.08, (opts.minWallLengthCm ?? 15) / 100);
  const orthoTolDeg = Math.max(1, Math.min(20, opts.orthoToleranceDeg ?? 6));
  const snapDistM = Math.max(0.05, (opts.cornerSnapCm ?? 24) / 100);

  if (opts.includeWalls) {
    for (const w of raw.walls || []) {
      if (
        typeof w.x1 !== 'number' ||
        typeof w.y1 !== 'number' ||
        typeof w.x2 !== 'number' ||
        typeof w.y2 !== 'number'
      ) {
        continue;
      }
      const p1 = toWorld(w.x1, w.y1);
      const p2 = toWorld(w.x2, w.y2);
      if (dist(p1, p2) < minWallM) continue;

      if (opts.orthogonalSnap !== false) {
        const dx = Math.abs(p2.x - p1.x);
        const dy = Math.abs(p2.y - p1.y);
        const angleRad = Math.atan2(dy, dx);
        const deg = (angleRad * 180) / Math.PI;
        if (deg < orthoTolDeg) {
          const avgY = (p1.y + p2.y) / 2;
          p1.y = avgY;
          p2.y = avgY;
        } else if (deg > 90 - orthoTolDeg) {
          const avgX = (p1.x + p2.x) / 2;
          p1.x = avgX;
          p2.x = avgX;
        }
      }

      const rawThickCm =
        typeof w.thicknessCm === 'number' && Number.isFinite(w.thicknessCm)
          ? w.thicknessCm
          : opts.defaultWallThicknessCm;
      const thicknessM = Math.max(0.08, Math.min(0.35, rawThickCm / 100));

      wallSegments.push({
        p1,
        p2,
        thicknessM,
        label: w.label || '',
      });
    }

    // 端點群聚吸附（依參數合併為同一牆角點）
    if (opts.orthogonalSnap !== false) {
      const anchors: Point2D[] = [];
      const snapPoint = (pt: Point2D): Point2D => {
        for (const a of anchors) {
          if (dist(pt, a) <= snapDistM) {
            return { x: a.x, y: a.y };
          }
        }
        anchors.push({ x: pt.x, y: pt.y });
        return pt;
      };
      for (const seg of wallSegments) {
        seg.p1 = snapPoint(seg.p1);
        seg.p2 = snapPoint(seg.p2);
      }

      // T 字交會吸附：若某牆端點距離另一道垂直牆的線段中心線很近，自動延伸貼齊該中心線
      const tSnapPt = (
        pt: Point2D,
        selfIdx: number,
        otherEnd: Point2D
      ): Point2D => {
        const sDx = pt.x - otherEnd.x;
        const sDy = pt.y - otherEnd.y;
        const sLen = Math.hypot(sDx, sDy);
        if (sLen < 1e-4) return pt;

        let best: Point2D | null = null;
        let bestDist = snapDistM;

        for (let j = 0; j < wallSegments.length; j++) {
          if (j === selfIdx) continue;
          const o = wallSegments[j];
          const oDx = o.p2.x - o.p1.x;
          const oDy = o.p2.y - o.p1.y;
          const oLenSq = oDx * oDx + oDy * oDy;
          if (oLenSq < 1e-4) continue;
          const oLen = Math.sqrt(oLenSq);

          // 僅對近似垂直（或交角 > 35°）的牆做 T 字吸附
          const cos = Math.abs((sDx * oDx + sDy * oDy) / (sLen * oLen));
          if (cos > 0.8) continue;

          const t = ((pt.x - o.p1.x) * oDx + (pt.y - o.p1.y) * oDy) / oLenSq;
          if (t < -0.05 || t > 1.05) continue;
          const tc = Math.max(0, Math.min(1, t));
          const px = o.p1.x + oDx * tc;
          const py = o.p1.y + oDy * tc;
          const d = Math.hypot(pt.x - px, pt.y - py);
          if (d < bestDist) {
            bestDist = d;
            best = { x: px, y: py };
          }
        }
        return best ?? pt;
      };

      for (let i = 0; i < wallSegments.length; i++) {
        const seg = wallSegments[i];
        seg.p1 = tSnapPt(seg.p1, i, seg.p2);
        seg.p2 = tSnapPt(seg.p2, i, seg.p1);
      }

      // 共線重疊牆段合併去重：消除平行距離過近的雙重重複牆
      const mergedWalls: typeof wallSegments = [];
      for (const seg of wallSegments) {
        const len = dist(seg.p1, seg.p2);
        if (len < Math.max(0.08, minWallM * 0.8)) continue;
        const isHoriz = Math.abs(seg.p2.y - seg.p1.y) <= Math.abs(seg.p2.x - seg.p1.x);
        const dupIdx = mergedWalls.findIndex((m) => {
          const mHoriz = Math.abs(m.p2.y - m.p1.y) <= Math.abs(m.p2.x - m.p1.x);
          if (isHoriz !== mHoriz) return false;
          if (isHoriz) {
            const perpDist = Math.abs((seg.p1.y + seg.p2.y) / 2 - (m.p1.y + m.p2.y) / 2);
            if (perpDist > 0.22) return false;
            const aMin = Math.min(seg.p1.x, seg.p2.x);
            const aMax = Math.max(seg.p1.x, seg.p2.x);
            const bMin = Math.min(m.p1.x, m.p2.x);
            const bMax = Math.max(m.p1.x, m.p2.x);
            const overlap = Math.min(aMax, bMax) - Math.max(aMin, bMin);
            return overlap > Math.min(aMax - aMin, bMax - bMin) * 0.6;
          } else {
            const perpDist = Math.abs((seg.p1.x + seg.p2.x) / 2 - (m.p1.x + m.p2.x) / 2);
            if (perpDist > 0.22) return false;
            const aMin = Math.min(seg.p1.y, seg.p2.y);
            const aMax = Math.max(seg.p1.y, seg.p2.y);
            const bMin = Math.min(m.p1.y, m.p2.y);
            const bMax = Math.max(m.p1.y, m.p2.y);
            const overlap = Math.min(aMax, bMax) - Math.max(aMin, bMin);
            return overlap > Math.min(aMax - aMin, bMax - bMin) * 0.6;
          }
        });

        if (dupIdx >= 0) {
          const m = mergedWalls[dupIdx];
          if (isHoriz) {
            const avgY = (m.p1.y + m.p2.y + seg.p1.y + seg.p2.y) / 4;
            m.p1 = { x: Math.min(m.p1.x, m.p2.x, seg.p1.x, seg.p2.x), y: avgY };
            m.p2 = { x: Math.max(m.p1.x, m.p2.x, seg.p1.x, seg.p2.x), y: avgY };
          } else {
            const avgX = (m.p1.x + m.p2.x + seg.p1.x + seg.p2.x) / 4;
            m.p1 = { x: avgX, y: Math.min(m.p1.y, m.p2.y, seg.p1.y, seg.p2.y) };
            m.p2 = { x: avgX, y: Math.max(m.p1.y, m.p2.y, seg.p1.y, seg.p2.y) };
          }
          m.thicknessM = Math.max(m.thicknessM, seg.thicknessM);
        } else {
          mergedWalls.push({ ...seg });
        }
      }
      wallSegments.length = 0;
      wallSegments.push(...mergedWalls);
    }

    const wallDepthM = Math.max(0.5, Math.min(6, opts.wallHeightCm / 100));
    wallSegments.forEach((seg, idx) => {
      if (dist(seg.p1, seg.p2) < Math.max(0.08, minWallM * 0.8)) return;
      shapes.push({
        id: `fp_wall_${ts}_${idx}`,
        name: seg.label ? `牆體-${seg.label}` : `辨識牆體 ${idx + 1}`,
        type: 'freehand',
        points: [seg.p1, seg.p2],
        depth: wallDepthM,
        color: '#f1f5f9',
        materialKind: 'standard',
        roughness: 0.88,
        metalness: 0.0,
        floorId: opts.floorId,
        isWall: true,
        isOpenPath: true,
        wallThickness: seg.thicknessM,
        materialId: 'wall-white-paint',
      });
    });
  }

  // 2. 建立門窗（自動投影吸附至最近牆段）
  if (opts.includeOpenings && shapes.length > 0) {
    (raw.openings || []).forEach((op, idx) => {
      if (typeof op.x !== 'number' || typeof op.y !== 'number') return;
      if (!VALID_OPENING_TYPES.includes(op.type)) return;

      const worldPt = toWorld(op.x, op.y);
      let bestWall: Shape2DItem | null = null;
      let bestT = 0.5;
      let bestDist = Infinity;

      for (const wall of shapes) {
        if (wall.points.length < 2) continue;
        const proj = projectPointToSegment(worldPt, wall.points[0], wall.points[1]);
        if (proj.distance < bestDist) {
          bestDist = proj.distance;
          bestWall = wall;
          bestT = proj.t;
        }
      }

      if (!bestWall || bestDist > 1.8) return;

      const preset =
        OPENING_PRESETS.find((p) => p.type === op.type) || OPENING_PRESETS[0];
      const wallLenCm = dist(bestWall.points[0], bestWall.points[1]) * 100;
      const desiredW =
        typeof op.widthCm === 'number' && op.widthCm >= 40
          ? op.widthCm
          : preset.widthCm;
      const widthCm = Math.max(
        45,
        Math.min(Math.max(50, wallLenCm - 12), Math.round(desiredW))
      );

      openings.push({
        id: `fp_open_${ts}_${idx}`,
        wallId: bestWall.id,
        segmentIndex: 0,
        t: bestT,
        type: op.type,
        name: op.label || preset.label,
        widthCm,
        heightCm: preset.heightCm,
        sillHeightCm: preset.sillHeightCm,
        swingHinge: op.swingHinge === 'right' ? 'right' : 'left',
        swingSide: op.swingSide === 'outward' ? 'outward' : 'inward',
        archTop: preset.archTop,
      });
    });
  }

  // 3. 建立家具（嚴格限定在 24 種內建元件白名單；僅在座標越出外牆範圍時拉回室內，不影響正常家具位置）
  const wallBounds =
    shapes.length > 0
      ? shapes.reduce(
          (acc, s) => {
            for (const p of s.points) {
              acc.minX = Math.min(acc.minX, p.x);
              acc.maxX = Math.max(acc.maxX, p.x);
              acc.minY = Math.min(acc.minY, p.y);
              acc.maxY = Math.max(acc.maxY, p.y);
            }
            return acc;
          },
          { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
        )
      : null;

  if (opts.includeFurniture) {
    (raw.furnitures || []).forEach((f, idx) => {
      if (typeof f.x !== 'number' || typeof f.y !== 'number') return;
      if (!VALID_FURNITURE_TYPES.includes(f.type)) return;

      const preset = FURNITURE_PRESETS.find((p) => p.type === f.type);
      if (!preset) return;

      const pos = toWorld(f.x, f.y);
      const widthCm =
        typeof f.widthCm === 'number' && f.widthCm >= 30 && f.widthCm <= 450
          ? Math.round(f.widthCm)
          : preset.widthCm;
      const depthCm =
        typeof f.depthCm === 'number' && f.depthCm >= 25 && f.depthCm <= 400
          ? Math.round(f.depthCm)
          : preset.depthCm;
      const rotationDeg =
        typeof f.rotationDeg === 'number' && Number.isFinite(f.rotationDeg)
          ? Math.round(((f.rotationDeg % 360) + 360) % 360)
          : 0;

      // 防止 AI 將家具誤標至整棟建築外牆之外
      if (
        wallBounds &&
        Number.isFinite(wallBounds.minX) &&
        wallBounds.maxX - wallBounds.minX > 1.5 &&
        wallBounds.maxY - wallBounds.minY > 1.5
      ) {
        const rad = (rotationDeg * Math.PI) / 180;
        const halfW =
          (Math.abs(Math.cos(rad)) * widthCm +
            Math.abs(Math.sin(rad)) * depthCm) /
          200;
        const halfD =
          (Math.abs(Math.sin(rad)) * widthCm +
            Math.abs(Math.cos(rad)) * depthCm) /
          200;
        const margin = 0.14;
        const loX = wallBounds.minX + halfW + margin;
        const hiX = wallBounds.maxX - halfW - margin;
        const loY = wallBounds.minY + halfD + margin;
        const hiY = wallBounds.maxY - halfD - margin;
        if (loX <= hiX) pos.x = Math.max(loX, Math.min(hiX, pos.x));
        if (loY <= hiY) pos.y = Math.max(loY, Math.min(hiY, pos.y));
      }

      // 去重：避免 AI 在同一位置重複輸出兩件相同類型（或距離過近的同類）家具
      const isDuplicate = furnitures.some(
        (existing) =>
          existing.type === preset.type &&
          dist(existing.position, pos) < 0.65
      );
      if (isDuplicate) return;

      // 輕量防疊推開：若不同類型家具中心點完全重疊（< 0.3m），微調錯開避免穿插成一團
      for (const existing of furnitures) {
        const d = dist(existing.position, pos);
        if (d < 0.32) {
          const angle = (idx * 137.5 * Math.PI) / 180;
          pos.x = Number((pos.x + Math.cos(angle) * 0.42).toFixed(3));
          pos.y = Number((pos.y + Math.sin(angle) * 0.42).toFixed(3));
        }
      }

      furnitures.push({
        id: `fp_furn_${ts}_${idx}`,
        name: f.label || preset.label,
        type: preset.type,
        category: preset.category,
        floorId: opts.floorId,
        position: pos,
        rotationDeg,
        widthCm,
        depthCm,
        heightCm: preset.heightCm,
        materialId: preset.defaultMaterialId,
      });
    });
  }

  // 4. 建立樓梯（VerticalItem）
  const circulations: VerticalItem[] = [];
  const VALID_STAIR_TYPES: Array<Exclude<CirculationType, 'elevator'>> = [
    'straight-stair',
    'l-stair',
    'u-stair',
    'spiral-stair',
  ];
  if (opts.includeStairs !== false) {
    (raw.stairs || []).forEach((st, idx) => {
      if (typeof st.x !== 'number' || typeof st.y !== 'number') return;
      const stairType = VALID_STAIR_TYPES.includes(st.type)
        ? st.type
        : 'straight-stair';
      const pos = toWorld(st.x, st.y);
      const widthCm =
        typeof st.widthCm === 'number' && st.widthCm >= 70 && st.widthCm <= 240
          ? Math.round(st.widthCm)
          : 100;
      const rotationDeg =
        typeof st.rotationDeg === 'number' && Number.isFinite(st.rotationDeg)
          ? Math.round(((st.rotationDeg % 360) + 360) % 360)
          : 0;
      circulations.push({
        id: `fp_stair_${ts}_${idx}`,
        name: st.label || `樓梯 ${idx + 1}`,
        type: stairType,
        floorId: opts.floorId,
        startFloorIndex: 0,
        endFloorIndex: 1,
        position: pos,
        rotationDeg,
        mirror: false,
        widthCm,
        treadDepthCm: 28,
        handrailStyle: 'double',
        materialId: 'wood',
        elevatorShaftType: 'solid',
        autoCutSlab: true,
      });
    });
  }

  return {
    shapes,
    openings,
    furnitures,
    circulations,
    summary: raw.summary || '',
  };
}
