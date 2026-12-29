import polygonClipping from 'polygon-clipping';
import type { Point2D, Shape2DItem } from '../types/scene';

export type SolidBooleanOp = 'union' | 'subtract' | 'trim' | 'intersect';

type Ring = [number, number][];
type Poly = Ring[];
type MultiPoly = Poly[];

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
