import polygonClipping from 'polygon-clipping';
import * as THREE from 'three';
import { ADDITION, Brush, Evaluator, INTERSECTION, SUBTRACTION } from 'three-bvh-csg';
import type { Point2D, Shape2DItem } from '../types/scene';
import { computeClosedWallRings, computeOpenWallOutline } from './wallGeometry';

export type SolidBooleanOp = 'union' | 'subtract' | 'trim' | 'intersect';

type Ring = [number, number][];
type Poly = Ring[];
type MultiPoly = Poly[];

function toOrientedVec2(pts: Point2D[], clockwise: boolean): THREE.Vector2[] {
  const vecs = pts.map((p) => new THREE.Vector2(p.x, -p.y));
  const isCw = THREE.ShapeUtils.isClockWise(vecs);
  if (isCw !== clockwise) vecs.reverse();
  return vecs;
}

function getShapeBounds(points: Point2D[]): {
  centerX: number;
  centerZ: number;
  boundsW: number;
  boundsD: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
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
    centerX: (minX + maxX) / 2,
    centerZ: (minY + maxY) / 2,
    boundsW: Math.max(0.05, maxX - minX),
    boundsD: Math.max(0.05, maxY - minY),
    minX,
    maxX,
    minY,
    maxY,
  };
}

function ensureUvAndNormal(geo: THREE.BufferGeometry): void {
  const posAttr = geo.getAttribute('position');
  if (!posAttr) return;
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  if (!geo.getAttribute('uv')) {
    const uvs = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      uvs[i * 2] = posAttr.getX(i) * 0.5;
      uvs[i * 2 + 1] = posAttr.getZ(i) * 0.5;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
}

function buildShapeBrush(item: Shape2DItem): Brush | null {
  if (!item.points || item.points.length < 3) return null;
  const { centerX, centerZ, boundsW, boundsD } = getShapeBounds(item.points);
  let geo: THREE.BufferGeometry | null = null;

  if (item.csgGeometry && item.csgGeometry.positions.length >= 9) {
    const rawGeo = new THREE.BufferGeometry();
    rawGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(item.csgGeometry.positions, 3)
    );
    const sx = boundsW / Math.max(0.05, item.csgGeometry.baseW);
    const sy =
      (item.depth > 0.01 ? item.depth : item.csgGeometry.baseH) /
      Math.max(0.05, item.csgGeometry.baseH);
    const sz = boundsD / Math.max(0.05, item.csgGeometry.baseD);
    if (Math.abs(sx - 1) > 1e-4 || Math.abs(sy - 1) > 1e-4 || Math.abs(sz - 1) > 1e-4) {
      rawGeo.scale(sx, sy, sz);
    }
    rawGeo.computeVertexNormals();
    ensureUvAndNormal(rawGeo);
    geo = rawGeo;
  } else if (item.primitive3D) {
    const h = Math.max(0.05, item.depth > 0.01 ? item.depth : Math.min(boundsW, boundsD));
    if (item.primitive3D === 'sphere') {
      geo = new THREE.SphereGeometry(0.5, 28, 20);
      geo.scale(boundsW, h, boundsD);
    } else if (item.primitive3D === 'cylinder') {
      geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 28);
      geo.scale(boundsW, h, boundsD);
    } else if (item.primitive3D === 'cone') {
      geo = new THREE.ConeGeometry(0.5, 1, 28);
      geo.scale(boundsW, h, boundsD);
    } else {
      geo = new THREE.BoxGeometry(boundsW, h, boundsD);
    }
    geo.translate(0, h / 2, 0);
    geo.computeVertexNormals();
  } else {
    const thickness = item.wallThickness ?? 0.15;
    const shape = new THREE.Shape();
    if (item.isWall) {
      if (item.isOpenPath) {
        const outline = computeOpenWallOutline(item.points, thickness);
        if (outline.length >= 3) {
          shape.setFromPoints(toOrientedVec2(outline, false));
          shape.closePath();
        }
      } else {
        const { outer, inner } = computeClosedWallRings(item.points, thickness);
        if (outer.length >= 3) {
          shape.setFromPoints(toOrientedVec2(outer, false));
          shape.closePath();
          if (inner.length >= 3) {
            const hole = new THREE.Path();
            hole.setFromPoints(toOrientedVec2(inner, true));
            hole.closePath();
            shape.holes.push(hole);
          }
        }
      }
    } else {
      shape.setFromPoints(toOrientedVec2(item.points, false));
      shape.closePath();
    }
    const extrudeDepth = Math.max(0.01, item.depth || 0.2);
    geo = new THREE.ExtrudeGeometry(shape, {
      depth: extrudeDepth,
      bevelEnabled: false,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(-centerX, 0, -centerZ);
    geo.computeVertexNormals();
  }

  if (!geo) return null;
  ensureUvAndNormal(geo);
  const brush = new Brush(geo);
  brush.position.set(centerX, 0, centerZ);
  brush.rotation.set(item.tiltX ?? 0, 0, item.tiltZ ?? 0);
  brush.updateMatrixWorld(true);
  return brush;
}

function fitFootprintToBounds(
  pts: Point2D[],
  cx: number,
  cz: number,
  w: number,
  d: number
): Point2D[] {
  if (pts.length < 3) {
    const hw = w / 2;
    const hd = d / 2;
    return [
      { x: Number((cx - hw).toFixed(4)), y: Number((cz - hd).toFixed(4)) },
      { x: Number((cx + hw).toFixed(4)), y: Number((cz - hd).toFixed(4)) },
      { x: Number((cx + hw).toFixed(4)), y: Number((cz + hd).toFixed(4)) },
      { x: Number((cx - hw).toFixed(4)), y: Number((cz + hd).toFixed(4)) },
    ];
  }
  const b = getShapeBounds(pts);
  const sx = w / Math.max(1e-4, b.boundsW);
  const sz = d / Math.max(1e-4, b.boundsD);
  return pts.map((p) => ({
    x: Number((cx + (p.x - b.centerX) * sx).toFixed(4)),
    y: Number((cz + (p.y - b.centerZ) * sz).toFixed(4)),
  }));
}

function requires3DCSG(shapes: Shape2DItem[]): boolean {
  const firstDepth = shapes[0]?.depth ?? 0;
  return shapes.some(
    (s) =>
      Boolean(s.primitive3D) ||
      Boolean(s.csgGeometry) ||
      Boolean(s.followMeProfile) ||
      Math.abs(s.tiltX ?? 0) > 1e-4 ||
      Math.abs(s.tiltZ ?? 0) > 1e-4 ||
      Math.abs((s.depth ?? 0) - firstDepth) > 1e-3
  );
}

function shapeToMultiPoly(shape: Shape2DItem): MultiPoly {
  if (!shape.points || shape.points.length < 3) return [];
  const ring: Ring = shape.points.map((p) => [
    Number(p.x.toFixed(5)),
    Number(p.y.toFixed(5)),
  ]);
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([first[0], first[1]]);
  }
  return [[ring]];
}

function ringArea(ring: Ring): number {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(area) / 2;
}

function multiPolyToShapes(
  mp: MultiPoly,
  template: Shape2DItem,
  opLabel: string
): Shape2DItem[] {
  const out: Shape2DItem[] = [];
  const stamp = Date.now();
  let idx = 0;
  for (const poly of mp) {
    const outer = poly[0];
    if (!outer || outer.length < 4 || ringArea(outer) < 1e-4) continue;
    const pts: Point2D[] = outer.slice(0, -1).map(([x, y]) => ({
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
    }));
    if (pts.length < 3) continue;
    idx += 1;
    out.push({
      ...template,
      id: `bool-${stamp}-${idx}`,
      name: `${template.name} (${opLabel})`,
      type: 'polygon',
      primitive3D: undefined,
      followMeProfile: undefined,
      isOpenPath: false,
      groupId: undefined,
      points: pts,
    });
  }
  return out;
}

/**
 * 當選取物件包含 3D 基本圖形（球體/圓錐/圓柱/立方體）、傾斜角度或不同高度時，
 * 使用 three-bvh-csg 執行真正三維空間的 CSG 布林運算，保留球面、錐面與立體切割凹槽。
 */
function apply3DSolidBoolean(
  op: SolidBooleanOp,
  allShapes: Shape2DItem[],
  selectedShapes: Shape2DItem[],
  orderedSelectedIds: string[],
  isEn: boolean
): { nextShapes: Shape2DItem[]; resultIds: string[]; error?: string } {
  const evaluator = new Evaluator();
  evaluator.useGroups = false;
  const brushes: Brush[] = [];

  try {
    let resultBrush: Brush | null = null;
    const polys = selectedShapes.map(shapeToMultiPoly);
    let footprintMp: MultiPoly = [];

    if (op === 'union') {
      const b0 = buildShapeBrush(selectedShapes[0]);
      if (!b0) throw new Error('Invalid base geometry');
      brushes.push(b0);
      let current: Brush = b0;
      for (let i = 1; i < selectedShapes.length; i++) {
        const bi = buildShapeBrush(selectedShapes[i]);
        if (!bi) continue;
        brushes.push(bi);
        const next: Brush = evaluator.evaluate(current, bi, ADDITION);
        brushes.push(next);
        current = next;
      }
      resultBrush = current;
      footprintMp = polygonClipping.union(polys[0], ...polys.slice(1)) as MultiPoly;
    } else if (op === 'intersect') {
      const b0 = buildShapeBrush(selectedShapes[0]);
      if (!b0) throw new Error('Invalid base geometry');
      brushes.push(b0);
      let current: Brush = b0;
      for (let i = 1; i < selectedShapes.length; i++) {
        const bi = buildShapeBrush(selectedShapes[i]);
        if (!bi) continue;
        brushes.push(bi);
        const next: Brush = evaluator.evaluate(current, bi, INTERSECTION);
        brushes.push(next);
        current = next;
      }
      resultBrush = current;
      let acc = polys[0];
      for (let i = 1; i < polys.length; i++) {
        acc = polygonClipping.intersection(acc, polys[i]) as MultiPoly;
      }
      footprintMp = acc;
    } else {
      // Subtract & Trim: 以第一個物件為刀具，對最後一個目標物件進行 3D 空間切割
      const cutterShape = selectedShapes[0];
      const targetShape = selectedShapes[selectedShapes.length - 1];
      const cutterBrush = buildShapeBrush(cutterShape);
      const targetBrush = buildShapeBrush(targetShape);
      if (!cutterBrush || !targetBrush) throw new Error('Invalid solid geometry');
      brushes.push(cutterBrush, targetBrush);
      resultBrush = evaluator.evaluate(targetBrush, cutterBrush, SUBTRACTION);
      brushes.push(resultBrush);
      footprintMp = polygonClipping.difference(
        polys[polys.length - 1],
        polys[0]
      ) as MultiPoly;
    }

    if (!resultBrush) {
      return {
        nextShapes: allShapes,
        resultIds: orderedSelectedIds,
        error: isEn ? '3D Boolean produced no geometry' : '3D 布林運算未產生有效幾何',
      };
    }

    const finalGeo = resultBrush.geometry.index
      ? resultBrush.geometry.toNonIndexed()
      : resultBrush.geometry.clone();

    const posAttr = finalGeo.getAttribute('position');
    if (!posAttr || posAttr.count < 3) {
      finalGeo.dispose();
      return {
        nextShapes: allShapes,
        resultIds: orderedSelectedIds,
        error: isEn
          ? 'Selected 3D objects do not overlap or were completely removed'
          : '選取的 3D 物件未重疊或已完全切除，無剩餘立體幾何',
      };
    }

    finalGeo.computeBoundingBox();
    const bb = finalGeo.boundingBox;
    if (!bb) {
      finalGeo.dispose();
      return {
        nextShapes: allShapes,
        resultIds: orderedSelectedIds,
        error: isEn ? 'Invalid 3D bounding box' : '無效的 3D 邊界框',
      };
    }

    const cx = (bb.min.x + bb.max.x) / 2;
    const cz = (bb.min.z + bb.max.z) / 2;
    const baseW = Math.max(0.05, bb.max.x - bb.min.x);
    const baseH = Math.max(0.05, bb.max.y - bb.min.y);
    const baseD = Math.max(0.05, bb.max.z - bb.min.z);

    finalGeo.translate(-cx, 0, -cz);
    const centeredPos = finalGeo.getAttribute('position');
    const positions: number[] = new Array(centeredPos.count * 3);
    for (let i = 0; i < centeredPos.count; i++) {
      positions[i * 3] = Number(centeredPos.getX(i).toFixed(4));
      positions[i * 3 + 1] = Number(centeredPos.getY(i).toFixed(4));
      positions[i * 3 + 2] = Number(centeredPos.getZ(i).toFixed(4));
    }
    finalGeo.dispose();

    const template =
      op === 'subtract' || op === 'trim'
        ? selectedShapes[selectedShapes.length - 1]
        : selectedShapes[0];

    let rawFootprint: Point2D[] = [];
    if (footprintMp.length > 0 && footprintMp[0][0]?.length >= 4) {
      // 取面積最大的外環作為 2D 畫布輪廓
      let bestRing = footprintMp[0][0];
      let bestArea = ringArea(bestRing);
      for (const poly of footprintMp) {
        if (poly[0] && poly[0].length >= 4) {
          const a = ringArea(poly[0]);
          if (a > bestArea) {
            bestArea = a;
            bestRing = poly[0];
          }
        }
      }
      rawFootprint = bestRing.slice(0, -1).map(([x, y]) => ({ x, y }));
    } else if (op === 'subtract' || op === 'trim') {
      rawFootprint = template.points;
    }

    const fittedPts = fitFootprintToBounds(rawFootprint, cx, cz, baseW, baseD);
    const opLabelMap: Record<SolidBooleanOp, string> = isEn
      ? { union: 'Union', subtract: 'Subtract', trim: 'Trim', intersect: 'Intersect' }
      : { union: '聯集', subtract: '差集', trim: '修剪', intersect: '交集' };

    const has3DPrimitive = selectedShapes.some(
      (s) => Boolean(s.primitive3D) || Boolean(s.csgGeometry)
    );

    const resultShape: Shape2DItem = {
      ...template,
      id: `bool3d-${Date.now()}`,
      name: `${template.name} (${opLabelMap[op]})`,
      type: 'polygon',
      isWall: has3DPrimitive ? false : template.isWall,
      primitive3D: undefined,
      followMeProfile: undefined,
      isOpenPath: false,
      groupId: undefined,
      tiltX: undefined,
      tiltZ: undefined,
      depth: Number(baseH.toFixed(4)),
      points: fittedPts,
      csgGeometry: {
        positions,
        baseW: Number(baseW.toFixed(4)),
        baseH: Number(baseH.toFixed(4)),
        baseD: Number(baseD.toFixed(4)),
      },
    };

    if (op === 'subtract') {
      const cutterId = selectedShapes[0].id;
      const targetId = selectedShapes[selectedShapes.length - 1].id;
      const kept = allShapes.filter((s) => s.id !== cutterId && s.id !== targetId);
      return {
        nextShapes: [...kept, resultShape],
        resultIds: [resultShape.id],
      };
    }

    if (op === 'trim') {
      const targetId = selectedShapes[selectedShapes.length - 1].id;
      const kept = allShapes.filter((s) => s.id !== targetId);
      return {
        nextShapes: [...kept, resultShape],
        resultIds: [resultShape.id],
      };
    }

    const selectedSet = new Set(selectedShapes.map((s) => s.id));
    const kept = allShapes.filter((s) => !selectedSet.has(s.id));
    return {
      nextShapes: [...kept, resultShape],
      resultIds: [resultShape.id],
    };
  } catch (err) {
    console.error('[solidBoolean] 3D CSG failed:', err);
    return {
      nextShapes: allShapes,
      resultIds: orderedSelectedIds,
      error: isEn ? '3D Boolean operation failed' : '3D 實體布林運算失敗，請確認物件位置與大小',
    };
  } finally {
    for (const b of brushes) {
      b.geometry?.dispose?.();
    }
  }
}

/**
 * 執行 2D/3D 實體布林運算（Union 聯集 / Subtract 差集 / Trim 修剪 / Intersect 交集）
 * - selectedIds 順序：[物件1 (工具/主體), 物件2 (目標)]
 * - Union: 合併所有選取物件
 * - Subtract: 從最後選取的目標物件中減去前面物件（並移除前面物件）
 * - Trim: 以第一個物件修剪第二個物件（保留第一個物件）
 * - Intersect: 僅保留重疊交集區域
 */
export function applySolidBoolean(
  op: SolidBooleanOp,
  allShapes: Shape2DItem[],
  orderedSelectedIds: string[],
  isEn: boolean
): { nextShapes: Shape2DItem[]; resultIds: string[]; error?: string } {
  const selectedShapes = orderedSelectedIds
    .map((id) => allShapes.find((s) => s.id === id))
    .filter(
      (s): s is Shape2DItem =>
        Boolean(s && !s.hidden && !s.isSlab && !s.isAnnotation && s.points.length >= 3)
    );

  if (selectedShapes.length < 2) {
    return {
      nextShapes: allShapes,
      resultIds: orderedSelectedIds,
      error: isEn
        ? 'Please select at least 2 closed shapes (Hold Shift + click)'
        : '請先選取至少 2 個封閉圖形／實體（可按住 Shift 依序點選）',
    };
  }

  if (requires3DCSG(selectedShapes)) {
    return apply3DSolidBoolean(op, allShapes, selectedShapes, orderedSelectedIds, isEn);
  }

  const polys = selectedShapes.map(shapeToMultiPoly);
  const selectedSet = new Set(selectedShapes.map((s) => s.id));

  if (op === 'union') {
    const res = polygonClipping.union(polys[0], ...polys.slice(1)) as MultiPoly;
    const created = multiPolyToShapes(
      res,
      selectedShapes[0],
      isEn ? 'Union' : '聯集'
    );
    if (created.length === 0) {
      return {
        nextShapes: allShapes,
        resultIds: orderedSelectedIds,
        error: isEn ? 'Union produced no valid geometry' : '聯集運算未產生有效圖形',
      };
    }
    const kept = allShapes.filter((s) => !selectedSet.has(s.id));
    return {
      nextShapes: [...kept, ...created],
      resultIds: created.map((c) => c.id),
    };
  }

  if (op === 'intersect') {
    let acc = polys[0];
    for (let i = 1; i < polys.length; i++) {
      acc = polygonClipping.intersection(acc, polys[i]) as MultiPoly;
    }
    const created = multiPolyToShapes(
      acc,
      selectedShapes[0],
      isEn ? 'Intersect' : '交集'
    );
    if (created.length === 0) {
      return {
        nextShapes: allShapes,
        resultIds: orderedSelectedIds,
        error: isEn ? 'Selected objects do not overlap' : '選取的物件沒有重疊交集區域',
      };
    }
    const kept = allShapes.filter((s) => !selectedSet.has(s.id));
    return {
      nextShapes: [...kept, ...created],
      resultIds: created.map((c) => c.id),
    };
  }

  // Subtract & Trim: 以第一個物件為刀具 (cutter)，對後續目標物件進行切割
  const cutterShape = selectedShapes[0];
  const targetShape = selectedShapes[selectedShapes.length - 1];
  const cutterPoly = polys[0];
  const targetPoly = polys[polys.length - 1];
  const diffRes = polygonClipping.difference(targetPoly, cutterPoly) as MultiPoly;
  const created = multiPolyToShapes(
    diffRes,
    targetShape,
    op === 'subtract' ? (isEn ? 'Subtract' : '差集') : isEn ? 'Trim' : '修剪'
  );

  if (created.length === 0) {
    return {
      nextShapes: allShapes,
      resultIds: orderedSelectedIds,
      error: isEn
        ? 'No overlapping area to subtract/trim'
        : '兩物件未重疊或被完全切除，無剩餘圖形',
    };
  }

  if (op === 'subtract') {
    // 差集：移除刀具與原目標，保留切割後的新目標
    const removeIds = new Set([cutterShape.id, targetShape.id]);
    const kept = allShapes.filter((s) => !removeIds.has(s.id));
    return {
      nextShapes: [...kept, ...created],
      resultIds: created.map((c) => c.id),
    };
  }

  // Trim 修剪：保留刀具物件，僅替換目標物件
  const kept = allShapes.filter((s) => s.id !== targetShape.id);
  return {
    nextShapes: [...kept, ...created],
    resultIds: created.map((c) => c.id),
  };
}
