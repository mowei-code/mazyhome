import {
  FURNITURE_PRESETS,
  OPENING_PRESETS,
  type FurnitureItem,
  type FurnitureType,
  type OpeningItem,
  type OpeningType,
  type Point2D,
  type Shape2DItem,
  type SwingHinge,
  type SwingSide,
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

export interface FloorplanRecognitionRaw {
  summary?: string;
  walls: FloorplanRawWall[];
  openings: FloorplanRawOpening[];
  furnitures: FloorplanRawFurniture[];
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
  includeWalls: boolean;
  includeOpenings: boolean;
  includeFurniture: boolean;
}

export interface FloorplanBuildResult {
  shapes: Shape2DItem[];
  openings: OpeningItem[];
  furnitures: FurnitureItem[];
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

function buildRecognitionPrompt(): string {
  const openingCatalog = OPENING_PRESETS.map(
    (p) => `${p.type}(${p.label}, 預設寬${p.widthCm}cm)`
  ).join('、');

  const furnitureCatalog = FURNITURE_PRESETS.map(
    (p) => `${p.type}(${p.label}, ${p.widthCm}x${p.depthCm}cm)`
  ).join('、');

  return `你是一位資深建築與室內設計 CAD 識圖專家。請仔細辨識這張「平面墨線圖（Floor Plan）」，並以嚴格 JSON 格式輸出其中的牆體、門窗與家具布置。

### 輸出座標規範
- 所有座標均使用「圖片正規化座標」（左上角為 0,0，右下角為 1,1）。
- walls：每一道實牆或隔間牆以中心線線段表示 { x1, y1, x2, y2, thicknessCm, label }。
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
- summary：以一句正體中文簡述空間格局（例如：三房兩廳兩衛含陽台）。

請只回傳純 JSON（不要 Markdown、不要程式碼圍欄、不要額外說明）：
{
  "summary": "...",
  "walls": [],
  "openings": [],
  "furnitures": []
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

/** 呼叫 Gemini Vision 辨識平面墨線圖（支援確定性輸出、同圖快取與自動模型備援） */
export async function recognizeFloorplanImage(
  base64Data: string,
  mimeType: string,
  options?: { forceRefresh?: boolean }
): Promise<FloorplanRecognitionRaw> {
  const fingerprint = computeImageFingerprint(base64Data);
  if (!options?.forceRefresh) {
    const cached = readCachedRecognition(fingerprint);
    if (cached && (cached.walls.length > 0 || cached.furnitures.length > 0)) {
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

  let data: Record<string, any> = {};
  let lastErrorMsg = '';

  for (const modelId of fallbackModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelId
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 35000);

    try {
      const generationConfig: Record<string, unknown> = {
        temperature: 0,
        topK: 1,
        seed: 42,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',
      };
      // Gemini 2.5 關閉冗長 thinking，平面圖 JSON 擷取速度提升 4~6 倍
      if (modelId.startsWith('gemini-2.5')) {
        generationConfig.thinkingConfig = { thinkingBudget: 0 };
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
                { text: buildRecognitionPrompt() },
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
        data = json;
        lastErrorMsg = '';
        break;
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
        lastErrorMsg = '辨識逾時（超過 35 秒），請稍後再試或改用較清晰的截圖。';
        continue;
      }
      throw err;
    } finally {
      window.clearTimeout(timer);
    }
  }

  if (lastErrorMsg) {
    throw new Error(lastErrorMsg);
  }

  const rawText: string =
    data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text || '')
      .join('') || '';

  if (!rawText) {
    throw new Error('AI 未回傳任何辨識結果，請確認圖片清晰度後重試。');
  }

  let parsed: Partial<FloorplanRecognitionRaw>;
  try {
    parsed = JSON.parse(extractJsonObject(rawText)) as Partial<FloorplanRecognitionRaw>;
  } catch (parseErr) {
    console.warn('[floorplanTo3d] Raw AI response parse error:', parseErr, rawText.slice(0, 500));
    throw new Error('AI 回傳格式不完整（可能圖面線條過於複雜），請裁剪或降低細節後再試一次。');
  }

  const normalized: FloorplanRecognitionRaw = {
    summary: typeof parsed.summary === 'string' ? parsed.summary : '',
    walls: Array.isArray(parsed.walls) ? parsed.walls : [],
    openings: Array.isArray(parsed.openings) ? parsed.openings : [],
    furnitures: Array.isArray(parsed.furnitures) ? parsed.furnitures : [],
  };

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

/** 將正規化辨識結果轉為可編輯的 MazyHome 2D/3D 實體 */
export function buildFloorplanEntities(
  raw: FloorplanRecognitionRaw,
  opts: FloorplanBuildOptions
): FloorplanBuildResult {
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
      if (dist(p1, p2) < 0.15) continue;

      if (opts.orthogonalSnap !== false) {
        const dx = Math.abs(p2.x - p1.x);
        const dy = Math.abs(p2.y - p1.y);
        const angleRad = Math.atan2(dy, dx);
        const deg = (angleRad * 180) / Math.PI;
        if (deg < 6) {
          const avgY = (p1.y + p2.y) / 2;
          p1.y = avgY;
          p2.y = avgY;
        } else if (deg > 84) {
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

    // 端點群聚吸附（0.24m 內合併為同一牆角點）
    if (opts.orthogonalSnap !== false) {
      const anchors: Point2D[] = [];
      const snapPoint = (pt: Point2D): Point2D => {
        for (const a of anchors) {
          if (dist(pt, a) <= 0.24) {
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
    }

    const wallDepthM = Math.max(0.5, Math.min(6, opts.wallHeightCm / 100));
    wallSegments.forEach((seg, idx) => {
      if (dist(seg.p1, seg.p2) < 0.12) return;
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

  return {
    shapes,
    openings,
    furnitures,
    summary: raw.summary || '',
  };
}
