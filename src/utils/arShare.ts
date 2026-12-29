import {
  DEFAULT_FLOORS,
  type FloorLevel,
  type FurnitureItem,
  type LightConfig,
  type OpeningItem,
  type Point2D,
  type SceneLightItem,
  type Shape2DItem,
  type ShapeType,
  type VerticalItem,
} from '../types/scene';
import { generateCirclePoints } from './geometry2d';

export interface ArScenePayload {
  v: 1;
  shapes: Shape2DItem[];
  openings: OpeningItem[];
  circulations: VerticalItem[];
  furnitures: FurnitureItem[];
  floors: FloorLevel[];
  lightConfig?: LightConfig;
  sceneLights?: SceneLightItem[];
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

interface CompactShapeV2 {
  t: ShapeType;
  /** 若為圓形/球體/圓柱/圓錐等 36 點圓，僅存 [cx, cy, radius]；否則存 [x0,y0, x1,y1, ...] */
  p: number[];
  /** p 的類型：1 = 圓形參數 [cx, cy, r]，0 = 扁平頂點陣列 */
  c?: 1;
  d: number; // depth
  k: string; // color
  f?: string; // floorId
  w?: 1; // isWall
  o?: 1; // isOpenPath
  wt?: number; // wallThickness
  m?: string; // materialId
  p3?: Shape2DItem['primitive3D'];
  fm?: Shape2DItem['followMeProfile'];
  tx?: number; // tiltX
  tz?: number; // tiltZ
}

interface CompactPayloadV2 {
  v: 2;
  s: CompactShapeV2[];
  op?: OpeningItem[];
  ci?: VerticalItem[];
  fu?: FurnitureItem[];
  fl?: Array<{ id: string; idx: number; h: number; fe: boolean }>;
  lc?: LightConfig;
  sl?: SceneLightItem[];
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded =
    str.replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function packShape(s: Shape2DItem): CompactShapeV2 {
  const isCircular =
    (s.type === 'circle' ||
      s.type === 'primitive-sphere' ||
      s.type === 'primitive-cylinder' ||
      s.type === 'primitive-cone') &&
    s.points.length >= 16;

  let p: number[];
  let c: 1 | undefined;
  if (isCircular) {
    const xs = s.points.map((pt) => pt.x);
    const ys = s.points.map((pt) => pt.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const rx = (Math.max(...xs) - Math.min(...xs)) / 2;
    p = [r2(cx), r2(cy), r2(rx)];
    c = 1;
  } else {
    p = [];
    for (const pt of s.points) {
      p.push(r2(pt.x), r2(pt.y));
    }
  }

  const out: CompactShapeV2 = {
    t: s.type,
    p,
    d: r2(s.depth),
    k: s.color,
  };
  if (c) out.c = 1;
  if (s.floorId && s.floorId !== 'floor-1') out.f = s.floorId;
  if (s.isWall) out.w = 1;
  if (s.isOpenPath) out.o = 1;
  if (s.wallThickness && s.wallThickness !== 0.15) out.wt = r2(s.wallThickness);
  if (s.materialId) out.m = s.materialId;
  if (s.primitive3D) out.p3 = s.primitive3D;
  if (s.followMeProfile) out.fm = s.followMeProfile;
  if (s.tiltX) out.tx = r2(s.tiltX);
  if (s.tiltZ) out.tz = r2(s.tiltZ);
  return out;
}

function unpackShape(cs: CompactShapeV2, idx: number): Shape2DItem {
  let points: Point2D[] = [];
  if (cs.c === 1 && cs.p.length >= 3) {
    points = generateCirclePoints({ x: cs.p[0], y: cs.p[1] }, cs.p[2]);
  } else {
    for (let i = 0; i + 1 < cs.p.length; i += 2) {
      points.push({ x: cs.p[i], y: cs.p[i + 1] });
    }
  }
  return {
    id: `ar-shape-${idx}`,
    name: `AR Object ${idx + 1}`,
    type: cs.t,
    points,
    depth: cs.d,
    color: cs.k,
    materialKind: 'standard',
    roughness: 0.45,
    metalness: 0.1,
    floorId: cs.f ?? 'floor-1',
    isWall: Boolean(cs.w),
    isOpenPath: Boolean(cs.o),
    wallThickness: cs.wt ?? 0.15,
    materialId: cs.m,
    primitive3D: cs.p3,
    followMeProfile: cs.fm,
    tiltX: cs.tx,
    tiltZ: cs.tz,
  };
}

/** 將目前 3D 場景壓縮編碼為極簡 QR Code 短字串（通常僅 150~450 字元） */
export async function encodeArScenePayload(
  payload: ArScenePayload
): Promise<string> {
  const visibleShapes = payload.shapes.filter((s) => !s.hidden && !s.isAnnotation);
  const compactV2: CompactPayloadV2 = {
    v: 2,
    s: visibleShapes.map(packShape),
  };
  if (payload.openings.length > 0) compactV2.op = payload.openings;
  if (payload.circulations.length > 0) compactV2.ci = payload.circulations;
  if (payload.furnitures.length > 0) compactV2.fu = payload.furnitures;
  if (payload.lightConfig) compactV2.lc = payload.lightConfig;
  if (payload.sceneLights && payload.sceneLights.length > 0) {
    compactV2.sl = payload.sceneLights.filter((l) => l.enabled);
  }

  const activeFloor = payload.floors[0];
  if (
    payload.floors.length > 1 ||
    (activeFloor && !activeFloor.flooring.enabled)
  ) {
    compactV2.fl = payload.floors.map((f) => ({
      id: f.id,
      idx: f.levelIndex,
      h: f.floorHeightCm,
      fe: f.flooring.enabled,
    }));
  }

  const jsonBytes = new TextEncoder().encode(JSON.stringify(compactV2));

  if (typeof CompressionStream !== 'undefined') {
    try {
      const stream = new Blob([jsonBytes])
        .stream()
        .pipeThrough(new CompressionStream('gzip'));
      const compressedBuf = await new Response(stream).arrayBuffer();
      return 'gz_' + bytesToBase64Url(new Uint8Array(compressedBuf));
    } catch {
      // Fallback to raw base64url if gzip stream fails
    }
  }
  return 'raw_' + bytesToBase64Url(jsonBytes);
}

/** 從網址 Hash 解碼 AR 3D 場景資料（向下相容 v1 與精簡版 v2） */
export async function decodeArScenePayload(
  hashToken: string
): Promise<ArScenePayload | null> {
  try {
    let text = '';
    if (hashToken.startsWith('gz_') && typeof DecompressionStream !== 'undefined') {
      const bytes = base64UrlToBytes(hashToken.slice(3));
      const stream = new Blob([bytes as unknown as BlobPart])
        .stream()
        .pipeThrough(new DecompressionStream('gzip'));
      text = await new Response(stream).text();
    } else {
      const rawPart = hashToken.startsWith('raw_') ? hashToken.slice(4) : hashToken;
      text = new TextDecoder().decode(base64UrlToBytes(rawPart));
    }

    const parsed = JSON.parse(text) as ArScenePayload | CompactPayloadV2;
    if (parsed.v === 2) {
      const v2 = parsed as CompactPayloadV2;
      const baseFloor = DEFAULT_FLOORS[0];
      const floors: FloorLevel[] = v2.fl?.length
        ? v2.fl.map((f) => ({
            ...baseFloor,
            id: f.id,
            name: `${f.idx + 1}F`,
            levelIndex: f.idx,
            floorHeightCm: f.h,
            flooring: { ...baseFloor.flooring, enabled: f.fe },
            visible: true,
            slabCutouts: [],
          }))
        : DEFAULT_FLOORS;
      return {
        v: 1,
        shapes: (v2.s ?? []).map((cs, i) => unpackShape(cs, i)),
        openings: v2.op ?? [],
        circulations: v2.ci ?? [],
        furnitures: v2.fu ?? [],
        floors,
        lightConfig: v2.lc,
        sceneLights: v2.sl ?? [],
      };
    }
    return parsed as ArScenePayload;
  } catch (err) {
    console.error('[arShare] Failed to decode AR scene payload:', err);
    return null;
  }
}

export function extractArHashToken(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  const match = hash.match(/ar=([^&]+)/);
  if (match && match[1]) return decodeURIComponent(match[1]);
  return null;
}

export function extractCloudArUrls(): { glbUrl: string | null; usdzUrl: string | null } {
  if (typeof window === 'undefined') return { glbUrl: null, usdzUrl: null };
  const params = new URLSearchParams(window.location.search);
  return {
    glbUrl: params.get('glb'),
    usdzUrl: params.get('usdz'),
  };
}

export function isArViewerMode(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return (
    params.get('mode') === 'ar' ||
    Boolean(params.get('glb')) ||
    Boolean(params.get('usdz')) ||
    Boolean(extractArHashToken())
  );
}

/** 組合完整的 AR 預覽網址（含壓縮後的 3D 模型資料） */
export function buildArViewerUrl(baseOriginUrl: string, encodedToken: string): string {
  try {
    const u = new URL(baseOriginUrl.trim() || window.location.origin);
    u.searchParams.set('mode', 'ar');
    u.hash = `ar=${encodedToken}`;
    return u.toString();
  } catch {
    const cleanBase = baseOriginUrl.replace(/#.*$/, '').replace(/\?.*$/, '');
    return `${cleanBase}?mode=ar#ar=${encodedToken}`;
  }
}
