import * as THREE from 'three';
import type { Point2D, Shape2DItem } from '../types/scene';

/**
 * 共用的圓弧／圓形牆面映射資訊
 * 供門窗、開孔以及未來任何參數化牆面構件（踢腳線、線板、格柵、壁龕等）沿弧度貼牆使用。
 */
export interface CurvedWallArc {
  /** 圓心 X（世界座標 X / 2D X） */
  cx: number;
  /** 圓心 Z（世界座標 Z / 2D Y） */
  cz: number;
  /** 牆體中心線半徑（公尺） */
  radius: number;
  /** 構件中心角度（弧度，atan2(z - cz, x - cx)） */
  centerAngle: number;
  /** 構件沿弧線所佔的總圓心角（弧度） */
  spanAngle: number;
  /** 起始角度（弧度） */
  startAngle: number;
  /** 結束角度（弧度） */
  endAngle: number;
  /** 建議細分段數 */
  segments: number;
  /** 牆體厚度（公尺） */
  wallThickness: number;
}

/**
 * 偵測宿主牆體是否為圓形／弧形牆，並回傳此構件在圓弧上的映射參數。
 * 直牆、矩形或多邊形轉角牆將回傳 null，確保原有直牆邏輯 100% 不受影響。
 */
export function detectCurvedWallArc(
  wall: Shape2DItem,
  center: Point2D,
  widthM: number,
  wallThickness: number
): CurvedWallArc | null {
  const pts = wall.points;
  if (!pts || pts.length < 12) return null;
  if (wall.isOpenPath) return null;

  // 計算頂點平均中心（圓心）
  let sumX = 0;
  let sumY = 0;
  for (const p of pts) {
    sumX += p.x;
    sumY += p.y;
  }
  const cx = sumX / pts.length;
  const cz = sumY / pts.length;

  // 驗證所有頂點到圓心的距離是否一致（誤差 < 8% 才視為圓形牆）
  let sumR = 0;
  const dists: number[] = [];
  for (const p of pts) {
    const d = Math.hypot(p.x - cx, p.y - cz);
    dists.push(d);
    sumR += d;
  }
  const avgR = sumR / pts.length;
  if (avgR < 0.25) return null;

  let maxErr = 0;
  for (const d of dists) {
    const err = Math.abs(d - avgR);
    if (err > maxErr) maxErr = err;
  }
  if (maxErr / avgR > 0.08) return null;

  // 使用開孔／門窗的「牆體中心線」位置計算精準中心半徑
  const radius = Math.hypot(center.x - cx, center.y - cz);
  if (radius < 0.25) return null;

  const spanAngle = Math.min(Math.PI * 1.9, Math.max(0, widthM / radius));
  // 弧角太小時視覺上已接近直線，維持高速直牆路徑即可
  if (spanAngle < 0.04) return null;

  const centerAngle = Math.atan2(center.y - cz, center.x - cx);
  const startAngle = centerAngle - spanAngle / 2;
  const endAngle = centerAngle + spanAngle / 2;
  const segments = Math.max(10, Math.min(36, Math.ceil(spanAngle / 0.065)));

  return {
    cx,
    cz,
    radius,
    centerAngle,
    spanAngle,
    startAngle,
    endAngle,
    segments,
    wallThickness,
  };
}

/** 計算圓弧上某角度與徑向偏移的世界 2D 座標 (x, y) -> 3D (x, z) */
export function pointOnCurvedArc(
  arc: CurvedWallArc,
  angle: number,
  radialOffset = 0
): Point2D {
  const r = arc.radius + radialOffset;
  return {
    x: arc.cx + Math.cos(angle) * r,
    y: arc.cz + Math.sin(angle) * r,
  };
}

/**
 * 建立貼合圓弧牆面的 3D 環形扇區幾何體（世界 XZ 座標、Y 由 yBottom 延伸至 yTop）。
 * 所有門框、窗框、玻璃、軌道、踢腳線、線板等未來構件皆可直接共用此函式。
 */
export function createCurvedBandGeometry(
  arc: CurvedWallArc,
  startAngle: number,
  endAngle: number,
  radialOffset: number,
  depth: number,
  yBottom: number,
  yTop: number,
  segments?: number
): THREE.BufferGeometry {
  const height = Math.max(0.002, yTop - yBottom);
  const rCenter = arc.radius + radialOffset;
  const rInner = Math.max(0.05, rCenter - depth / 2);
  const rOuter = rCenter + depth / 2;
  const segs =
    segments ??
    Math.max(4, Math.min(36, Math.ceil(Math.abs(endAngle - startAngle) / 0.065)));

  // 注意：ExtrudeGeometry 經 rotateX(-PI/2) 後，2D shape (sx, sy) 會對應世界 (sx, height, -sy)
  // 因此 sy 必須設為 -(cz + r * sin(a)) 才能精準對齊世界 (cx + r*cos(a), y, cz + r*sin(a))
  const shape = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = startAngle + (endAngle - startAngle) * t;
    const sx = arc.cx + Math.cos(a) * rOuter;
    const sy = -(arc.cz + Math.sin(a) * rOuter);
    if (i === 0) shape.moveTo(sx, sy);
    else shape.lineTo(sx, sy);
  }
  for (let i = segs; i >= 0; i--) {
    const t = i / segs;
    const a = startAngle + (endAngle - startAngle) * t;
    const sx = arc.cx + Math.cos(a) * rInner;
    const sy = -(arc.cz + Math.sin(a) * rInner);
    shape.lineTo(sx, sy);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: segs,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yBottom, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 建立貼合圓弧牆面的 CSG 開孔切割幾何體。
 * 矩形開口回傳平滑環形扇區；拱形門洞回傳頂部隨圓弧彎曲的平滑拱頂隧道幾何體。
 */
export function createCurvedCutoutGeometry(
  arc: CurvedWallArc,
  sill: number,
  height: number,
  cutDepth: number,
  archTop?: boolean
): THREE.BufferGeometry {
  if (!archTop) {
    return createCurvedBandGeometry(
      arc,
      arc.startAngle,
      arc.endAngle,
      0,
      cutDepth,
      sill,
      sill + height,
      arc.segments
    );
  }

  // 拱形門洞：沿弧線每一切片計算精準半圓拱頂高度，組合成水密環形拱頂隧道
  const segs = Math.max(18, arc.segments);
  const archR = Math.min((arc.spanAngle * arc.radius) / 2, height * 0.48);
  const springY = sill + height - archR;
  const rInner = Math.max(0.05, arc.radius - cutDepth / 2);
  const rOuter = arc.radius + cutDepth / 2;

  const positions: number[] = [];
  const pushTri = (a: number[], b: number[], c: number[]) => {
    positions.push(...a, ...b, ...c);
  };
  const pushQuad = (a: number[], b: number[], c: number[], d: number[]) => {
    pushTri(a, b, c);
    pushTri(a, c, d);
  };

  const getYTop = (u: number): number => {
    // u ∈ [0, 1] -> 半圓拱高
    const k = u * 2 - 1;
    const hArc = Math.sqrt(Math.max(0, 1 - k * k)) * archR;
    return springY + hArc;
  };

  for (let i = 0; i < segs; i++) {
    const u0 = i / segs;
    const u1 = (i + 1) / segs;
    const a0 = arc.startAngle + arc.spanAngle * u0;
    const a1 = arc.startAngle + arc.spanAngle * u1;

    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    const yt0 = getYTop(u0);
    const yt1 = getYTop(u1);

    const ob0 = [arc.cx + c0 * rOuter, sill, arc.cz + s0 * rOuter];
    const ob1 = [arc.cx + c1 * rOuter, sill, arc.cz + s1 * rOuter];
    const ot0 = [arc.cx + c0 * rOuter, yt0, arc.cz + s0 * rOuter];
    const ot1 = [arc.cx + c1 * rOuter, yt1, arc.cz + s1 * rOuter];

    const ib0 = [arc.cx + c0 * rInner, sill, arc.cz + s0 * rInner];
    const ib1 = [arc.cx + c1 * rInner, sill, arc.cz + s1 * rInner];
    const it0 = [arc.cx + c0 * rInner, yt0, arc.cz + s0 * rInner];
    const it1 = [arc.cx + c1 * rInner, yt1, arc.cz + s1 * rInner];

    // 外弧面
    pushQuad(ob0, ot0, ot1, ob1);
    // 內弧面
    pushQuad(ib1, it1, it0, ib0);
    // 拱頂內面
    pushQuad(ot0, it0, it1, ot1);
    // 底部平面
    pushQuad(ib0, ob0, ob1, ib1);

    // 左端封口
    if (i === 0) pushQuad(ib0, it0, ot0, ob0);
    // 右端封口
    if (i === segs - 1) pushQuad(ob1, ot1, it1, ib1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}
