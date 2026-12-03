import type { Point2D } from '../types/scene';

/** 四捨五入至小數點後三位 */
const round3 = (n: number): number => Math.round(n * 1000) / 1000;

/** 網格吸附：將數值對齊至最近的網格間距 */
export function snapPoint(
  pt: Point2D,
  enabled: boolean,
  step = 0.25
): Point2D {
  if (!enabled) return pt;
  return {
    x: round3(Math.round(pt.x / step) * step),
    y: round3(Math.round(pt.y / step) * step),
  };
}

/** 產生矩形頂點（支援 Shift 鎖定為正方形） */
export function generateRectanglePoints(
  start: Point2D,
  end: Point2D,
  lockSquare: boolean
): Point2D[] {
  let dx = end.x - start.x;
  let dy = end.y - start.y;

  if (lockSquare) {
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    dx = dx >= 0 ? size : -size;
    dy = dy >= 0 ? size : -size;
  }

  const x1 = round3(start.x);
  const y1 = round3(start.y);
  const x2 = round3(start.x + dx);
  const y2 = round3(start.y + dy);

  return [
    { x: x1, y: y1 },
    { x: x2, y: y1 },
    { x: x2, y: y2 },
    { x: x1, y: y2 },
  ];
}

/** 產生正圓形高解析度多邊形頂點 */
export function generateCirclePoints(
  center: Point2D,
  radius: number,
  segments = 48
): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    pts.push({
      x: round3(center.x + Math.cos(angle) * radius),
      y: round3(center.y + Math.sin(angle) * radius),
    });
  }
  return pts;
}

/** 產生平底半圓形頂點（底邊水平，圓弧朝上方延伸） */
export function generateSemicirclePoints(
  center: Point2D,
  radius: number,
  segments = 32
): Point2D[] {
  const pts: Point2D[] = [];
  // 在畫布座標中 Y 軸向下，-Y 為畫布上方；從角度 0 (右) 掃描到 -PI (左)
  for (let i = 0; i <= segments; i++) {
    const angle = -(i / segments) * Math.PI;
    pts.push({
      x: round3(center.x + Math.cos(angle) * radius),
      y: round3(center.y + Math.sin(angle) * radius),
    });
  }
  return pts;
}

/** 產生開放圓弧路徑頂點（供弧形牆體使用） */
export function generateArcPoints(
  center: Point2D,
  end: Point2D,
  segments = 24
): Point2D[] {
  const radius = Math.hypot(end.x - center.x, end.y - center.y);
  if (radius < 0.05) return [];
  const baseAngle = Math.atan2(end.y - center.y, end.x - center.x);
  const pts: Point2D[] = [];
  // 以滑鼠拖曳方向為起角，畫出 120 度圓弧
  const sweep = (Math.PI * 2) / 3;
  for (let i = 0; i <= segments; i++) {
    const angle = baseAngle + (i / segments) * sweep;
    pts.push({
      x: round3(center.x + Math.cos(angle) * radius),
      y: round3(center.y + Math.sin(angle) * radius),
    });
  }
  return pts;
}

/** 產生正多邊形頂點（五邊形、六邊形等） */
export function generateRegularPolygonPoints(
  center: Point2D,
  radius: number,
  sides: number
): Point2D[] {
  const pts: Point2D[] = [];
  const startAngle = -Math.PI / 2; // 頂點朝上
  for (let i = 0; i < sides; i++) {
    const angle = startAngle + (i / sides) * Math.PI * 2;
    pts.push({
      x: round3(center.x + Math.cos(angle) * radius),
      y: round3(center.y + Math.sin(angle) * radius),
    });
  }
  return pts;
}

/** 產生星形頂點（預設五角星） */
export function generateStarPoints(
  center: Point2D,
  outerRadius: number,
  spikes = 5,
  innerRatio = 0.45
): Point2D[] {
  const pts: Point2D[] = [];
  const innerRadius = outerRadius * innerRatio;
  const total = spikes * 2;
  const startAngle = -Math.PI / 2;

  for (let i = 0; i < total; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = startAngle + (i / total) * Math.PI * 2;
    pts.push({
      x: round3(center.x + Math.cos(angle) * r),
      y: round3(center.y + Math.sin(angle) * r),
    });
  }
  return pts;
}

/** 簡化自由曲線過密節點（依最小間距抽樣） */
export function simplifyFreehandPoints(
  points: Point2D[],
  minDistance = 0.08
): Point2D[] {
  if (points.length <= 3) return points;
  const result: Point2D[] = [points[0]];
  let last = points[0];

  for (let i = 1; i < points.length - 1; i++) {
    const pt = points[i];
    const dist = Math.hypot(pt.x - last.x, pt.y - last.y);
    if (dist >= minDistance) {
      result.push(pt);
      last = pt;
    }
  }

  const endPt = points[points.length - 1];
  if (Math.hypot(endPt.x - result[0].x, endPt.y - result[0].y) >= minDistance) {
    result.push(endPt);
  }
  return result;
}

/** 射線法判斷點是否位於閉合多邊形內部（供選取工具使用） */
export function isPointInPolygon(pt: Point2D, polygon: Point2D[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** 計算多邊形包圍盒是否足夠大（避免誤點產生極小無效圖形） */
export function hasValidBounds(points: Point2D[], minSize = 0.08): boolean {
  if (points.length < 3) return false;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return maxX - minX >= minSize || maxY - minY >= minSize;
}

export interface PolygonBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

/** 計算多邊形外框包圍盒與中心點 */
export function getPolygonBounds(points: Point2D[]): PolygonBounds {
  if (points.length === 0) {
    return {
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0,
      width: 0,
      height: 0,
      cx: 0,
      cy: 0,
    };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    maxX,
    minY,
    maxY,
    width: Math.max(0.01, round3(maxX - minX)),
    height: Math.max(0.01, round3(maxY - minY)),
    cx: round3((minX + maxX) / 2),
    cy: round3((minY + maxY) / 2),
  };
}

/** 以指定錨點縮放多邊形頂點 */
export function scalePolygon(
  points: Point2D[],
  anchor: Point2D,
  sx: number,
  sy: number
): Point2D[] {
  return points.map((p) => ({
    x: round3(anchor.x + (p.x - anchor.x) * sx),
    y: round3(anchor.y + (p.y - anchor.y) * sy),
  }));
}

/** 繞指定中心旋轉多邊形頂點 */
export function rotatePolygon(
  points: Point2D[],
  center: Point2D,
  angleRad: number
): Point2D[] {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return points.map((p) => {
    const dx = p.x - center.x;
    const dy = p.y - center.y;
    return {
      x: round3(center.x + dx * cos - dy * sin),
      y: round3(center.y + dx * sin + dy * cos),
    };
  });
}

/** 水平或垂直鏡像翻轉多邊形 */
export function mirrorPolygon(
  points: Point2D[],
  axis: 'horizontal' | 'vertical'
): Point2D[] {
  const b = getPolygonBounds(points);
  return points.map((p) => ({
    x: axis === 'horizontal' ? round3(2 * b.cx - p.x) : p.x,
    y: axis === 'vertical' ? round3(2 * b.cy - p.y) : p.y,
  }));
}

/** 平移多邊形使中心點對齊至指定 (newCx, newCy) */
export function translatePolygonToCenter(
  points: Point2D[],
  newCx: number,
  newCy: number
): Point2D[] {
  const b = getPolygonBounds(points);
  const dx = newCx - b.cx;
  const dy = newCy - b.cy;
  return points.map((p) => ({
    x: round3(p.x + dx),
    y: round3(p.y + dy),
  }));
}

/** 調整多邊形至指定寬度與長度（維持中心點不變） */
export function resizePolygonToSize(
  points: Point2D[],
  newWidth: number,
  newHeight: number
): Point2D[] {
  const b = getPolygonBounds(points);
  const sx = b.width > 1e-4 ? Math.max(0.05, newWidth) / b.width : 1;
  const sy = b.height > 1e-4 ? Math.max(0.05, newHeight) / b.height : 1;
  return scalePolygon(points, { x: b.cx, y: b.cy }, sx, sy);
}
