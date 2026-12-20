import type { OpeningItem, Point2D, Shape2DItem } from '../types/scene';
import { computeClosedWallRings } from './wallGeometry';

export interface WallSnapResult {
  wallId: string;
  segmentIndex: number;
  t: number;
  center: Point2D;
  angleRad: number;
  segmentLengthMeters: number;
  leftDistCm: number;
  rightDistCm: number;
  wallThickness: number;
  wallHeight: number;
}

/** 判斷圖形是否可作為門窗 / 開孔的依附牆體（含正式牆體，以及已拉出高度的單面薄牆或立體造型） */
export function isOpeningHost(shape: Shape2DItem): boolean {
  if (shape.hidden || shape.isAnnotation || shape.isSlab || shape.isFloorZone) {
    return false;
  }
  const minPts = shape.isOpenPath ? 2 : 3;
  if (shape.points.length < minPts) return false;
  return Boolean(shape.isWall) || shape.depth > 0.01;
}

/** 取得門窗依附牆體的有效厚度（公尺） */
export function getHostWallThickness(wall: Shape2DItem): number {
  if (wall.isWall) return wall.wallThickness ?? 0.15;
  return wall.isOpenPath ? 0.02 : 0.15;
}

/**
 * 取得牆體中心線的線段起點與終點：
 * - 開放牆體 / 開放線段薄牆：points 本身即為中心線
 * - 閉合非牆體立體造型：取外輪廓邊線
 * - 閉合環形牆體：取外環與內環的中點作為牆體正中央線段
 */
export function getWallSegment(
  wall: Shape2DItem,
  segmentIndex: number
): { a: Point2D; b: Point2D } | null {
  const pts = wall.points;
  if (pts.length < 2) return null;

  if (wall.isOpenPath) {
    if (segmentIndex < 0 || segmentIndex >= pts.length - 1) return null;
    return { a: pts[segmentIndex], b: pts[segmentIndex + 1] };
  }

  if (pts.length < 3) return null;
  if (!wall.isWall) {
    if (segmentIndex < 0 || segmentIndex >= pts.length) return null;
    const idxB = (segmentIndex + 1) % pts.length;
    return { a: pts[segmentIndex], b: pts[idxB] };
  }

  const thickness = wall.wallThickness ?? 0.15;
  const { outer, inner } = computeClosedWallRings(pts, thickness);
  if (outer.length < 3 || inner.length !== outer.length) {
    const idxA = segmentIndex % pts.length;
    const idxB = (segmentIndex + 1) % pts.length;
    return { a: pts[idxA], b: pts[idxB] };
  }

  const n = outer.length;
  if (segmentIndex < 0 || segmentIndex >= n) return null;
  const nextIdx = (segmentIndex + 1) % n;

  return {
    a: {
      x: (outer[segmentIndex].x + inner[segmentIndex].x) / 2,
      y: (outer[segmentIndex].y + inner[segmentIndex].y) / 2,
    },
    b: {
      x: (outer[nextIdx].x + inner[nextIdx].x) / 2,
      y: (outer[nextIdx].y + inner[nextIdx].y) / 2,
    },
  };
}

/** 計算門窗中心在牆段上的安全比例 t（確保不超出牆段端點） */
function clampTForWidth(
  rawT: number,
  segLen: number,
  openingWidthMeters: number
): number {
  const margin = Math.min(0.48, (openingWidthMeters / 2 + 0.04) / Math.max(0.01, segLen));
  if (margin >= 0.48) return 0.5;
  return Math.max(margin, Math.min(1 - margin, rawT));
}

/** 尋找滑鼠附近最適合吸附門窗的牆體線段 */
export function findNearestWallSnap(
  point: Point2D,
  shapes: Shape2DItem[],
  openingWidthMeters: number,
  maxDistanceMeters = 1.2
): WallSnapResult | null {
  let best: WallSnapResult | null = null;
  let bestDist = maxDistanceMeters;

  for (const wall of shapes) {
    if (!isOpeningHost(wall)) continue;
    const segCount = wall.isOpenPath ? wall.points.length - 1 : wall.points.length;

    for (let i = 0; i < segCount; i++) {
      const seg = getWallSegment(wall, i);
      if (!seg) continue;

      const dx = seg.b.x - seg.a.x;
      const dy = seg.b.y - seg.a.y;
      const lenSq = dx * dx + dy * dy;
      const segLen = Math.sqrt(lenSq);
      // 允許圓形、圓弧、自由曲線等細分牆體的短線段（門檻降為 2 cm）
      if (segLen < 0.02) continue;

      const rawT = Math.max(
        0,
        Math.min(1, ((point.x - seg.a.x) * dx + (point.y - seg.a.y) * dy) / lenSq)
      );
      const t = clampTForWidth(rawT, segLen, openingWidthMeters);

      const cx = seg.a.x + t * dx;
      const cy = seg.a.y + t * dy;
      // 使用點到線段投影點距離作為命中判斷，避免多段曲線牆體吸附跳動
      const projX = seg.a.x + rawT * dx;
      const projY = seg.a.y + rawT * dy;
      const dist = Math.hypot(point.x - projX, point.y - projY);

      if (dist <= bestDist) {
        bestDist = dist;
        const angleRad = Math.atan2(dy, dx);
        const halfW = openingWidthMeters / 2;
        const leftDistCm = Math.max(0, Math.round((t * segLen - halfW) * 100));
        const rightDistCm = Math.max(
          0,
          Math.round(((1 - t) * segLen - halfW) * 100)
        );

        best = {
          wallId: wall.id,
          segmentIndex: i,
          t,
          center: { x: cx, y: cy },
          angleRad,
          segmentLengthMeters: segLen,
          leftDistCm,
          rightDistCm,
          wallThickness: getHostWallThickness(wall),
          wallHeight: wall.depth,
        };
      }
    }
  }

  return best;
}

/** 依據已放置的門窗資料，計算其於 2D/3D 中的位置、角度與左右端點距離 */
export function getOpeningWorldPose(
  opening: OpeningItem,
  wall: Shape2DItem
): WallSnapResult | null {
  const seg = getWallSegment(wall, opening.segmentIndex);
  if (!seg) return null;

  const dx = seg.b.x - seg.a.x;
  const dy = seg.b.y - seg.a.y;
  const segLen = Math.hypot(dx, dy);
  if (segLen < 1e-4) return null;

  const widthM = opening.widthCm / 100;
  const t = clampTForWidth(opening.t, segLen, widthM);
  const cx = seg.a.x + t * dx;
  const cy = seg.a.y + t * dy;
  const angleRad = Math.atan2(dy, dx);
  const halfW = widthM / 2;

  return {
    wallId: wall.id,
    segmentIndex: opening.segmentIndex,
    t,
    center: { x: cx, y: cy },
    angleRad,
    segmentLengthMeters: segLen,
    leftDistCm: Math.max(0, Math.round((t * segLen - halfW) * 100)),
    rightDistCm: Math.max(0, Math.round(((1 - t) * segLen - halfW) * 100)),
    wallThickness: getHostWallThickness(wall),
    wallHeight: wall.depth,
  };
}
