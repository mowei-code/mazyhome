import type {
  FloorLevel,
  Point2D,
  Shape2DItem,
  VerticalItem,
} from '../types/scene';

export interface StairMetrics {
  totalRiseM: number;
  stepCount: number;
  riserHeightM: number;
  treadDepthM: number;
  widthM: number;
}

/** 計算指定樓層的基準地板高度（1F levelIndex=0 為 0m，2F+ 向上累加，B1- 向下遞減） */
export function getFloorElevationM(
  floors: FloorLevel[],
  floorId: string
): number {
  const target = floors.find((f) => f.id === floorId);
  if (!target) return 0;
  const targetIdx = target.levelIndex;

  let elev = 0;
  if (targetIdx > 0) {
    for (const f of floors) {
      if (f.levelIndex >= 0 && f.levelIndex < targetIdx) {
        elev += (f.floorHeightCm + f.slabThicknessCm) / 100;
      }
    }
  } else if (targetIdx < 0) {
    for (const f of floors) {
      if (f.levelIndex < 0 && f.levelIndex >= targetIdx) {
        elev -= (f.floorHeightCm + f.slabThicknessCm) / 100;
      }
    }
  }
  return elev;
}

/** 取得樓層排序位置、基準高度與總爬升高度（floorHeight + slabThickness） */
export function getFloorClimbInfo(
  floors: FloorLevel[],
  floorId: string
): {
  floorIndex: number;
  levelIndex: number;
  baseElevationM: number;
  totalRiseM: number;
} {
  const sorted = [...floors].sort((a, b) => a.levelIndex - b.levelIndex);
  const idx = sorted.findIndex((f) => f.id === floorId);
  const target = sorted[idx] ?? sorted[0];
  if (!target) {
    return {
      floorIndex: 0,
      levelIndex: 0,
      baseElevationM: 0,
      totalRiseM: 2.95,
    };
  }
  return {
    floorIndex: idx >= 0 ? idx : 0,
    levelIndex: target.levelIndex,
    baseElevationM: getFloorElevationM(floors, target.id),
    totalRiseM: (target.floorHeightCm + target.slabThicknessCm) / 100,
  };
}

/** 偵測指定樓層（或下層）的外牆輪廓，產生自動樓板外框 */
export function computeAutoSlabContour(
  shapes: Shape2DItem[],
  floors: FloorLevel[],
  targetFloor: FloorLevel
): Point2D[] | null {
  const sameFloorWalls = shapes.filter(
    (s) => s.isWall && (s.floorId ?? floors[0]?.id) === targetFloor.id
  );
  // 若本層有單一閉合房間外牆，優先直接沿用其外輪廓作為樓板外框
  const closedWall = sameFloorWalls.find(
    (w) => !w.isOpenPath && w.points.length >= 3
  );
  if (closedWall) {
    return closedWall.points;
  }

  // 否則依據本層或下層牆體的包圍盒產生矩形樓板
  const lowerFloor = floors.find(
    (f) => f.levelIndex === targetFloor.levelIndex - 1
  );
  const lowerClosedWall = lowerFloor
    ? shapes.find(
        (s) =>
          s.isWall && !s.isOpenPath && s.floorId === lowerFloor.id && s.points.length >= 3
      )
    : undefined;
  if (sameFloorWalls.length === 0 && lowerClosedWall) {
    return lowerClosedWall.points;
  }

  const refWalls =
    sameFloorWalls.length > 0
      ? sameFloorWalls
      : lowerFloor
        ? shapes.filter((s) => s.isWall && s.floorId === lowerFloor.id)
        : [];
  const pts = refWalls.flatMap((w) => w.points);
  if (pts.length < 2) return null;

  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  if (maxX - minX < 0.3 || maxY - minY < 0.3) return null;

  return [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];
}

/**
 * 智慧樓高自動適配（Auto-Fit Floor Height）
 * 依人體工學目標單階高度 18cm 自動計算最適合的階數與精準單階高度
 */
export function computeStairMetrics(
  totalRiseM: number,
  widthCm: number,
  treadDepthCm: number
): StairMetrics {
  const safeRise = Math.max(0.5, totalRiseM);
  const stepCount = Math.max(4, Math.round(safeRise / 0.18));
  const riserHeightM = safeRise / stepCount;
  return {
    totalRiseM: safeRise,
    stepCount,
    riserHeightM,
    treadDepthM: Math.max(0.18, treadDepthCm / 100),
    widthM: Math.max(0.6, widthCm / 100),
  };
}

/** 將局部 2D 點轉換為世界座標（套用鏡像、旋轉與平移） */
export function transformLocalPoint(
  local: Point2D,
  item: Pick<VerticalItem, 'position' | 'rotationDeg' | 'mirror'>
): Point2D {
  const mx = item.mirror ? -local.x : local.x;
  const my = local.y;
  const rad = (item.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: item.position.x + mx * cos - my * sin,
    y: item.position.y + mx * sin + my * cos,
  };
}

/**
 * 取得樓梯或電梯在 2D 平面上的投影外輪廓多邊形（用於 2D 選取與上層樓板自動開孔）
 * 局部座標定義：
 * - straight-stair: 寬度沿 X，行進方向沿 -Y（從 +len/2 往 -len/2 上樓）
 * - l-stair: 第一段沿 -Y 上樓至轉角平台，第二段轉向 +X（mirror 時轉向 -X）
 * - u-stair: 第一段沿 -Y，轉 180° 休息平台後沿 +Y 折返
 * - spiral-stair: 以圓心 (0,0) 為中心的外接正多邊形
 * - elevator: 以 (0,0) 為中心的正方形井道
 */
export function getCirculationLocalFootprint(
  item: VerticalItem,
  totalRiseM: number,
  paddingM = 0
): Point2D[] {
  const metrics = computeStairMetrics(
    totalRiseM,
    item.widthCm,
    item.treadDepthCm
  );
  const w = metrics.widthM;
  const d = metrics.treadDepthM;
  const n = metrics.stepCount;
  const p = paddingM;

  if (item.type === 'straight-stair') {
    const len = n * d;
    const hw = w / 2 + p;
    const hl = len / 2 + p;
    return [
      { x: -hw, y: hl },
      { x: hw, y: hl },
      { x: hw, y: -hl },
      { x: -hw, y: -hl },
    ];
  }

  if (item.type === 'l-stair') {
    const firstSteps = Math.floor(n / 2);
    const secondSteps = n - firstSteps - 1; // 平台本身佔 1 階
    const run1 = firstSteps * d;
    const run2 = secondSteps * d;
    // L 型外框（以轉角平台中心附近為基準置中）
    const minX = -w / 2 - p;
    const maxX = w / 2 + run2 + p;
    const minY = -w / 2 - p;
    const maxY = w / 2 + run1 + p;
    return [
      { x: minX, y: maxY },
      { x: w / 2 + p, y: maxY },
      { x: w / 2 + p, y: w / 2 + p },
      { x: maxX, y: w / 2 + p },
      { x: maxX, y: minY },
      { x: minX, y: minY },
    ];
  }

  if (item.type === 'u-stair') {
    const halfSteps = Math.floor((n - 1) / 2);
    const runLen = Math.max(2, halfSteps) * d;
    const gap = 0.12;
    const totalW = w * 2 + gap;
    const hw = totalW / 2 + p;
    const minY = -(w + runLen) / 2 - p;
    const maxY = (w + runLen) / 2 + p;
    return [
      { x: -hw, y: maxY },
      { x: hw, y: maxY },
      { x: hw, y: minY },
      { x: -hw, y: minY },
    ];
  }

  if (item.type === 'spiral-stair') {
    const r = w + 0.15 + p;
    const pts: Point2D[] = [];
    const segs = 20;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    return pts;
  }

  // elevator
  const hw = w / 2 + p;
  return [
    { x: -hw, y: hw },
    { x: hw, y: hw },
    { x: hw, y: -hw },
    { x: -hw, y: -hw },
  ];
}

/** 取得轉換至 2D 世界座標的投影輪廓 */
export function getCirculationWorldFootprint(
  item: VerticalItem,
  totalRiseM: number,
  paddingM = 0
): Point2D[] {
  const localPts = getCirculationLocalFootprint(item, totalRiseM, paddingM);
  return localPts.map((pt) => transformLocalPoint(pt, item));
}
