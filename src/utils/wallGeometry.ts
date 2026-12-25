import type { Point2D } from '../types/scene';

const round4 = (n: number): number => Math.round(n * 10000) / 10000;

/** 計算二維向量長度 */
function vecLen(x: number, y: number): number {
  return Math.hypot(x, y);
}

/** 計算線段方向與左側法向量 */
function getSegmentNormal(
  a: Point2D,
  b: Point2D
): { dx: number; dy: number; nx: number; ny: number } | null {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len = vecLen(vx, vy);
  if (len < 1e-6) return null;
  const dx = vx / len;
  const dy = vy / len;
  return { dx, dy, nx: -dy, ny: dx };
}

/**
 * 計算開放路徑（直線、折線、自由曲線、弧線）的雙側偏移閉合外框（PolyLine Offset + Miter Join）
 * @param centerline 中心線頂點陣列（至少 2 點）
 * @param thickness 牆體總厚度（公尺）
 */
export function computeOpenWallOutline(
  centerline: Point2D[],
  thickness: number
): Point2D[] {
  if (centerline.length < 2) return [];
  const half = thickness / 2;

  // 過濾掉重複過近的點，避免法向量退化
  const pts: Point2D[] = [centerline[0]];
  for (let i = 1; i < centerline.length; i++) {
    const prev = pts[pts.length - 1];
    if (vecLen(centerline[i].x - prev.x, centerline[i].y - prev.y) > 1e-4) {
      pts.push(centerline[i]);
    }
  }
  if (pts.length < 2) return [];

  const leftSide: Point2D[] = [];
  const rightSide: Point2D[] = [];

  for (let i = 0; i < pts.length; i++) {
    if (i === 0) {
      const seg = getSegmentNormal(pts[0], pts[1]);
      if (!seg) continue;
      // 端點方頭延伸半個牆厚（square cap），確保 L 型轉角與 T 字接合不缺角
      const extX = pts[0].x - seg.dx * half;
      const extY = pts[0].y - seg.dy * half;
      leftSide.push({
        x: round4(extX + seg.nx * half),
        y: round4(extY + seg.ny * half),
      });
      rightSide.push({
        x: round4(extX - seg.nx * half),
        y: round4(extY - seg.ny * half),
      });
    } else if (i === pts.length - 1) {
      const seg = getSegmentNormal(pts[i - 1], pts[i]);
      if (!seg) continue;
      const extX = pts[i].x + seg.dx * half;
      const extY = pts[i].y + seg.dy * half;
      leftSide.push({
        x: round4(extX + seg.nx * half),
        y: round4(extY + seg.ny * half),
      });
      rightSide.push({
        x: round4(extX - seg.nx * half),
        y: round4(extY - seg.ny * half),
      });
    } else {
      const segPrev = getSegmentNormal(pts[i - 1], pts[i]);
      const segNext = getSegmentNormal(pts[i], pts[i + 1]);
      if (!segPrev || !segNext) continue;

      // 轉角角平分線（Miter Join）
      const bx = segPrev.nx + segNext.nx;
      const by = segPrev.ny + segNext.ny;
      const bLen = vecLen(bx, by);

      if (bLen < 1e-4) {
        // 180 度反折時回退為法線偏移
        leftSide.push({
          x: round4(pts[i].x + segPrev.nx * half),
          y: round4(pts[i].y + segPrev.ny * half),
        });
        rightSide.push({
          x: round4(pts[i].x - segPrev.nx * half),
          y: round4(pts[i].y - segPrev.ny * half),
        });
      } else {
        const ux = bx / bLen;
        const uy = by / bLen;
        const dot = ux * segNext.nx + uy * segNext.ny;
        // 限制斜接最大倍率為 2.5 倍，避免極端銳角尖刺破面
        const miterLen = half / Math.max(0.4, Math.abs(dot));

        leftSide.push({
          x: round4(pts[i].x + ux * miterLen),
          y: round4(pts[i].y + uy * miterLen),
        });
        rightSide.push({
          x: round4(pts[i].x - ux * miterLen),
          y: round4(pts[i].y - uy * miterLen),
        });
      }
    }
  }

  return [...leftSide, ...rightSide.reverse()];
}

/** 計算多邊形有向面積（正值表示逆時針 CCW，負值表示順時針 CW） */
export function getSignedArea(points: Point2D[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

/**
 * 將閉合圖形轉換為中空環形牆體（外環 + 內環挖空）
 * @param contour 閉合圖形外輪廓
 * @param thickness 牆體厚度（公尺）
 */
export function computeClosedWallRings(
  contour: Point2D[],
  thickness: number
): { outer: Point2D[]; inner: Point2D[] } {
  if (contour.length < 3) return { outer: contour, inner: [] };

  // 統一正規化為逆時針（CCW）方向，使左側法向量固定指向多邊形內部
  const area = getSignedArea(contour);
  const outer = area >= 0 ? [...contour] : [...contour].reverse();

  // 檢查尺寸是否足夠容納內縮，避免極小圖形內環翻轉
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of outer) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const maxAllowedThickness = Math.min(maxX - minX, maxY - minY) * 0.42;
  const effThickness = Math.min(thickness, Math.max(0.02, maxAllowedThickness));

  const n = outer.length;
  const inner: Point2D[] = [];

  for (let i = 0; i < n; i++) {
    const prev = outer[(i - 1 + n) % n];
    const curr = outer[i];
    const next = outer[(i + 1) % n];

    const segPrev = getSegmentNormal(prev, curr);
    const segNext = getSegmentNormal(curr, next);
    if (!segPrev || !segNext) continue;

    const bx = segPrev.nx + segNext.nx;
    const by = segPrev.ny + segNext.ny;
    const bLen = vecLen(bx, by);

    if (bLen < 1e-4) {
      inner.push({
        x: round4(curr.x + segNext.nx * effThickness),
        y: round4(curr.y + segNext.ny * effThickness),
      });
    } else {
      const ux = bx / bLen;
      const uy = by / bLen;
      const dot = ux * segNext.nx + uy * segNext.ny;
      const miterLen = effThickness / Math.max(0.4, Math.abs(dot));
      inner.push({
        x: round4(curr.x + ux * miterLen),
        y: round4(curr.y + uy * miterLen),
      });
    }
  }

  return { outer, inner };
}

/** 判斷點是否在折線附近（用於選取開放牆體） */
export function isPointNearPolyline(
  pt: Point2D,
  polyline: Point2D[],
  tolerance: number
): boolean {
  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-8) continue;

    const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
    const projX = a.x + t * dx;
    const projY = a.y + t * dy;
    if (Math.hypot(pt.x - projX, pt.y - projY) <= tolerance) {
      return true;
    }
  }
  return false;
}

/** 計算轉角夾角（度數 0 ~ 180） */
export function computeCornerAngleDeg(
  prev: Point2D,
  curr: Point2D,
  next: Point2D
): number {
  const v1x = prev.x - curr.x;
  const v1y = prev.y - curr.y;
  const v2x = next.x - curr.x;
  const v2y = next.y - curr.y;
  const l1 = vecLen(v1x, v1y);
  const l2 = vecLen(v2x, v2y);
  if (l1 < 1e-5 || l2 < 1e-5) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
  return Math.round((Math.acos(cos) * 180) / Math.PI);
}

/**
 * 計算圖形輪廓偏移點位（用於 Offset 偏移工具：建立外擴輪廓或內凹輪廓）
 * @param points 原始頂點
 * @param offsetMeters 偏移距離（公尺；閉合圖形正值為外擴、負值為內縮）
 * @param isOpenPath 是否為開放線段
 */
export function computeOffsetContour(
  points: Point2D[],
  offsetMeters: number,
  isOpenPath: boolean
): Point2D[] {
  if (Math.abs(offsetMeters) < 1e-4) return points;
  if (isOpenPath) {
    if (points.length < 2) return points;
    const out: Point2D[] = [];
    for (let i = 0; i < points.length; i++) {
      if (i === 0) {
        const seg = getSegmentNormal(points[0], points[1]);
        if (!seg) continue;
        out.push({
          x: round4(points[0].x + seg.nx * offsetMeters),
          y: round4(points[0].y + seg.ny * offsetMeters),
        });
      } else if (i === points.length - 1) {
        const seg = getSegmentNormal(points[i - 1], points[i]);
        if (!seg) continue;
        out.push({
          x: round4(points[i].x + seg.nx * offsetMeters),
          y: round4(points[i].y + seg.ny * offsetMeters),
        });
      } else {
        const segPrev = getSegmentNormal(points[i - 1], points[i]);
        const segNext = getSegmentNormal(points[i], points[i + 1]);
        if (!segPrev || !segNext) continue;
        const bx = segPrev.nx + segNext.nx;
        const by = segPrev.ny + segNext.ny;
        const bLen = vecLen(bx, by);
        if (bLen < 1e-4) {
          out.push({
            x: round4(points[i].x + segPrev.nx * offsetMeters),
            y: round4(points[i].y + segPrev.ny * offsetMeters),
          });
        } else {
          const ux = bx / bLen;
          const uy = by / bLen;
          const dot = ux * segNext.nx + uy * segNext.ny;
          const miterLen = offsetMeters / Math.max(0.4, Math.abs(dot));
          out.push({
            x: round4(points[i].x + ux * miterLen),
            y: round4(points[i].y + uy * miterLen),
          });
        }
      }
    }
    return out;
  }

  if (points.length < 3) return points;
  const area = getSignedArea(points);
  const ccw = area >= 0 ? [...points] : [...points].reverse();
  const n = ccw.length;
  // In CCW orientation, left normal points INWARD, so outward is -normal * offsetMeters
  const xs = ccw.map((p) => p.x);
  const ys = ccw.map((p) => p.y);
  const minSpan = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const clampedOffset = offsetMeters < 0 ? Math.max(offsetMeters, -(minSpan * 0.46)) : offsetMeters;

  const result: Point2D[] = [];
  for (let i = 0; i < n; i++) {
    const prev = ccw[(i - 1 + n) % n];
    const curr = ccw[i];
    const next = ccw[(i + 1) % n];
    const segPrev = getSegmentNormal(prev, curr);
    const segNext = getSegmentNormal(curr, next);
    if (!segPrev || !segNext) {
      result.push(curr);
      continue;
    }
    const bx = segPrev.nx + segNext.nx;
    const by = segPrev.ny + segNext.ny;
    const bLen = vecLen(bx, by);
    if (bLen < 1e-4) {
      result.push({
        x: round4(curr.x - segPrev.nx * clampedOffset),
        y: round4(curr.y - segPrev.ny * clampedOffset),
      });
    } else {
      const ux = bx / bLen;
      const uy = by / bLen;
      const dot = ux * segNext.nx + uy * segNext.ny;
      const miterLen = clampedOffset / Math.max(0.4, Math.abs(dot));
      result.push({
        x: round4(curr.x - ux * miterLen),
        y: round4(curr.y - uy * miterLen),
      });
    }
  }
  return result;
}
