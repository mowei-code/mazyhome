import DxfParser from 'dxf-parser';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { USDZLoader } from 'three/examples/jsm/loaders/USDZLoader.js';
import type {
  ImportedModelItem,
  ModelPartInfo,
  Point2D,
  Shape2DItem,
} from '../types/scene';

/** 將匯入點群置中並自動縮放到合理的建築畫布尺度（公尺） */
function normalizeImportedPolylines(
  rawPolylines: { points: Point2D[]; closed: boolean; label: string }[],
  floorId: string,
  asWall: boolean
): Shape2DItem[] {
  const allPts = rawPolylines.flatMap((p) => p.points);
  if (allPts.length === 0) return [];

  const minX = Math.min(...allPts.map((p) => p.x));
  const maxX = Math.max(...allPts.map((p) => p.x));
  const minY = Math.min(...allPts.map((p) => p.y));
  const maxY = Math.max(...allPts.map((p) => p.y));
  const w = Math.max(0.001, maxX - minX);
  const h = Math.max(0.001, maxY - minY);
  const maxSpan = Math.max(w, h);

  // 若原始單位是 mm（通常大於 500）或 cm（通常大於 50），自動縮放至合理公尺尺度
  let scale = 1;
  if (maxSpan > 500) scale = 0.001;
  else if (maxSpan > 40) scale = 0.01;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  return rawPolylines
    .filter((item) => item.points.length >= 2)
    .map((item, idx) => {
      const normPts = item.points.map((p) => ({
        x: Number(((p.x - cx) * scale).toFixed(3)),
        y: Number((-(p.y - cy) * scale).toFixed(3)),
      }));
      return {
        id: `import-2d-${Date.now()}-${idx}`,
        name: item.label,
        type: item.closed ? 'polygon' : 'polygon',
        points: normPts,
        depth: asWall ? 2.8 : 0.4,
        color: asWall ? '#f1f5f9' : '#38bdf8',
        materialKind: 'standard',
        roughness: asWall ? 0.88 : 0.45,
        metalness: 0.05,
        floorId,
        isWall: asWall,
        isOpenPath: !item.closed,
        wallThickness: asWall ? 0.15 : undefined,
        materialId: asWall ? 'wall-white-paint' : undefined,
      };
    });
}

/** 解析 .dxf 為 2D 向量圖元或牆體 */
export function parseDxfToShapes(
  dxfText: string,
  floorId: string,
  asWall = false
): Shape2DItem[] {
  const parser = new DxfParser();
  const doc = parser.parseSync(dxfText);
  if (!doc || !doc.entities) return [];

  const polylines: { points: Point2D[]; closed: boolean; label: string }[] = [];

  for (const ent of doc.entities) {
    if (ent.type === 'LINE' && ent.vertices && ent.vertices.length >= 2) {
      polylines.push({
        points: [
          { x: ent.vertices[0].x, y: ent.vertices[0].y },
          { x: ent.vertices[1].x, y: ent.vertices[1].y },
        ],
        closed: false,
        label: 'DXF 線段',
      });
    } else if (
      (ent.type === 'LWPOLYLINE' || ent.type === 'POLYLINE') &&
      ent.vertices &&
      ent.vertices.length >= 2
    ) {
      polylines.push({
        points: ent.vertices.map((v) => ({ x: v.x, y: v.y })),
        closed: false,
        label: 'DXF 折線',
      });
    } else if (ent.type === 'CIRCLE' && ent.center && ent.radius) {
      const pts: Point2D[] = [];
      const segs = 28;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push({
          x: ent.center.x + Math.cos(a) * ent.radius,
          y: ent.center.y + Math.sin(a) * ent.radius,
        });
      }
      polylines.push({ points: pts, closed: true, label: 'DXF 圓形' });
    } else if (ent.type === 'ARC' && ent.center && ent.radius) {
      const start = ((ent.startAngle ?? 0) * Math.PI) / 180;
      let end = ((ent.endAngle ?? 180) * Math.PI) / 180;
      if (end <= start) end += Math.PI * 2;
      const pts: Point2D[] = [];
      const segs = 16;
      for (let i = 0; i <= segs; i++) {
        const a = start + ((end - start) * i) / segs;
        pts.push({
          x: ent.center.x + Math.cos(a) * ent.radius,
          y: ent.center.y + Math.sin(a) * ent.radius,
        });
      }
      polylines.push({ points: pts, closed: false, label: 'DXF 圓弧' });
    }
  }

  return normalizeImportedPolylines(polylines, floorId, asWall);
}

/** 解析 .svg 基礎向量圖元為 2D 形狀 */
export function parseSvgToShapes(
  svgText: string,
  floorId: string,
  asWall = false
): Shape2DItem[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const polylines: { points: Point2D[]; closed: boolean; label: string }[] = [];

  doc.querySelectorAll('line').forEach((el) => {
    const x1 = parseFloat(el.getAttribute('x1') || '0');
    const y1 = parseFloat(el.getAttribute('y1') || '0');
    const x2 = parseFloat(el.getAttribute('x2') || '0');
    const y2 = parseFloat(el.getAttribute('y2') || '0');
    polylines.push({
      points: [
        { x: x1, y: -y1 },
        { x: x2, y: -y2 },
      ],
      closed: false,
      label: 'SVG 線條',
    });
  });

  doc.querySelectorAll('rect').forEach((el) => {
    const x = parseFloat(el.getAttribute('x') || '0');
    const y = parseFloat(el.getAttribute('y') || '0');
    const w = parseFloat(el.getAttribute('width') || '0');
    const h = parseFloat(el.getAttribute('height') || '0');
    if (w > 0 && h > 0) {
      polylines.push({
        points: [
          { x, y: -y },
          { x: x + w, y: -y },
          { x: x + w, y: -(y + h) },
          { x, y: -(y + h) },
        ],
        closed: true,
        label: 'SVG 矩形',
      });
    }
  });

  doc.querySelectorAll('polygon, polyline').forEach((el) => {
    const raw = (el.getAttribute('points') || '').trim();
    const nums = raw
      .split(/[\s,]+/)
      .map(Number)
      .filter((n) => !Number.isNaN(n));
    const pts: Point2D[] = [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      pts.push({ x: nums[i], y: -nums[i + 1] });
    }
    if (pts.length >= 2) {
      polylines.push({
        points: pts,
        closed: el.tagName.toLowerCase() === 'polygon',
        label: 'SVG 多邊形',
      });
    }
  });

  doc.querySelectorAll('circle').forEach((el) => {
    const cx = parseFloat(el.getAttribute('cx') || '0');
    const cy = parseFloat(el.getAttribute('cy') || '0');
    const r = parseFloat(el.getAttribute('r') || '0');
    if (r > 0) {
      const pts: Point2D[] = [];
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        pts.push({ x: cx + Math.cos(a) * r, y: -(cy + Math.sin(a) * r) });
      }
      polylines.push({ points: pts, closed: true, label: 'SVG 圓形' });
    }
  });

  return normalizeImportedPolylines(polylines, floorId, asWall);
}

/** 匯出目前圖形與牆體為簡易 DXF 字串 */
export function exportShapesToDxf(shapes: Shape2DItem[]): string {
  const lines: string[] = [
    '0',
    'SECTION',
    '2',
    'ENTITIES',
  ];

  for (const s of shapes) {
    if (s.isSlab || s.isAnnotation || s.hidden || s.points.length < 2) continue;
    const count = s.isOpenPath ? s.points.length - 1 : s.points.length;
    for (let i = 0; i < count; i++) {
      const a = s.points[i];
      const b = s.points[(i + 1) % s.points.length];
      lines.push(
        '0',
        'LINE',
        '8',
        s.isWall ? 'WALL' : 'SHAPE',
        '10',
        String(Number((a.x * 100).toFixed(2))),
        '20',
        String(Number((-a.y * 100).toFixed(2))),
        '11',
        String(Number((b.x * 100).toFixed(2))),
        '21',
        String(Number((-b.y * 100).toFixed(2)))
      );
    }
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');
  return lines.join('\n');
}

/** 匯出目前圖形與牆體為 SVG 向量圖 */
export function exportShapesToSvg(shapes: Shape2DItem[]): string {
  const visible = shapes.filter((s) => !s.isSlab && !s.hidden && s.points.length >= 2);
  const allPts = visible.flatMap((s) => s.points);
  const minX = allPts.length ? Math.min(...allPts.map((p) => p.x)) - 1 : -5;
  const maxX = allPts.length ? Math.max(...allPts.map((p) => p.x)) + 1 : 5;
  const minY = allPts.length ? Math.min(...allPts.map((p) => p.y)) - 1 : -5;
  const maxY = allPts.length ? Math.max(...allPts.map((p) => p.y)) + 1 : 5;
  const w = Math.max(2, maxX - minX) * 100;
  const h = Math.max(2, maxY - minY) * 100;

  const elements = visible
    .map((s) => {
      const ptsAttr = s.points
        .map((p) => `${((p.x - minX) * 100).toFixed(1)},${((p.y - minY) * 100).toFixed(1)}`)
        .join(' ');
      const tag = s.isOpenPath ? 'polyline' : 'polygon';
      return `<${tag} points="${ptsAttr}" fill="${s.isOpenPath ? 'none' : s.color}" fill-opacity="0.2" stroke="${s.isWall ? '#0f172a' : s.color}" stroke-width="${s.isWall ? (s.wallThickness ?? 0.15) * 100 : 3}" />`;
    })
    .join('\n  ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}">
  <rect width="100%" height="100%" fill="#ffffff" />
  ${elements}
</svg>`;
}

/**
 * 匯入外部 3D 模型 (.glb / .gltf / .fbx / .usdz)
 * - 完整偵測 animations[] 與骨架/網格包圍盒
 * - 透過離屏正交相機自動擷取透明底平面上視圖 (PNG DataURL)
 */
export async function import3DModelWithTopView(
  file: File,
  floorId: string
): Promise<ImportedModelItem> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? 'glb';
  const format: ImportedModelItem['format'] =
    ext === 'fbx'
      ? 'fbx'
      : ext === 'usdz'
        ? 'usdz'
        : ext === 'gltf'
          ? 'gltf'
          : 'glb';

  const objectUrl = URL.createObjectURL(file);
  let root: THREE.Object3D;
  let animations: THREE.AnimationClip[] = [];

  if (format === 'fbx') {
    const loader = new FBXLoader();
    const fbx = await loader.loadAsync(objectUrl);
    root = fbx;
    animations = fbx.animations ?? [];
  } else if (format === 'usdz') {
    const loader = new USDZLoader();
    root = await loader.loadAsync(objectUrl);
  } else {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(objectUrl);
    root = gltf.scene;
    animations = gltf.animations ?? [];
  }

  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // 若為公分/公釐模型（例如 FBX 常見 cm，高度 > 10m），自動正規化尺度
  let autoScale = 1;
  if (Math.max(size.x, size.y, size.z) > 25) {
    autoScale = 0.01;
  }

  const widthM = Math.max(0.2, Number((size.x * autoScale).toFixed(2)));
  const depthM = Math.max(0.2, Number((size.z * autoScale).toFixed(2)));
  const heightM = Math.max(0.2, Number((size.y * autoScale).toFixed(2)));

  // 離屏正交相機擷取透明底 2D 上視圖
  let topViewDataUrl: string | undefined;
  try {
    const snapshotScene = new THREE.Scene();
    snapshotScene.add(new THREE.AmbientLight(0xffffff, 2.0));
    const dir = new THREE.DirectionalLight(0xffffff, 1.4);
    dir.position.set(10, 30, 10);
    snapshotScene.add(dir);

    const clone = root.clone();
    clone.position.sub(center);
    clone.updateMatrixWorld(true);
    snapshotScene.add(clone);

    const basePx = 256;
    const rawW = Math.max(0.01, size.x);
    const rawD = Math.max(0.01, size.z);
    const snapW = rawW >= rawD ? basePx : Math.max(64, Math.round(basePx * (rawW / rawD)));
    const snapH = rawD >= rawW ? basePx : Math.max(64, Math.round(basePx * (rawD / rawW)));

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(snapW, snapH);
    renderer.setClearColor(0x000000, 0);

    const pad = 1.08;
    const cam = new THREE.OrthographicCamera(
      (-rawW / 2) * pad,
      (rawW / 2) * pad,
      (rawD / 2) * pad,
      (-rawD / 2) * pad,
      0.1,
      Math.max(500, size.y * 4)
    );
    cam.position.set(0, Math.max(size.y * 2, 50), 0);
    cam.up.set(0, 0, -1);
    cam.lookAt(0, 0, 0);

    renderer.render(snapshotScene, cam);
    topViewDataUrl = renderer.domElement.toDataURL('image/png');
    renderer.dispose();
  } catch (err) {
    console.warn('離屏 2D 上視圖擷取失敗，改用邊界框顯示:', err);
  }

  const animNames = animations.map((clip, i) => clip.name || `Animation_${i + 1}`);
  const firstClip = animations[0];

  // 建立簡潔的父子樹狀組件清單（避免列出過細微的節點，預設穿透單一空殼根節點並限制深度）
  let nodeCounter = 0;
  const buildTree = (obj: THREE.Object3D, depth: number): ModelPartInfo[] => {
    const result: ModelPartInfo[] = [];
    for (const child of obj.children) {
      let hasMesh = false;
      child.traverse((n) => {
        if ((n as THREE.Mesh).isMesh) hasMesh = true;
      });
      if (!hasMesh) continue;

      const partId = `part-${nodeCounter++}`;
      const children =
        depth < 2 && child.children.length > 0 ? buildTree(child, depth + 1) : undefined;
      result.push({
        id: partId,
        name: child.name?.trim() || `組件 ${nodeCounter}`,
        children: children && children.length > 0 ? children : undefined,
      });
    }
    return result;
  };

  let entryRoot: THREE.Object3D = root;
  while (
    entryRoot.children.length === 1 &&
    !(entryRoot.children[0] as THREE.Mesh).isMesh
  ) {
    entryRoot = entryRoot.children[0];
  }
  const parts = buildTree(entryRoot, 0);

  return {
    id: `model-${Date.now()}`,
    name: file.name.replace(/\.[^.]+$/, ''),
    format,
    objectUrl,
    floorId,
    position: { x: 0, y: 0 },
    rotationDeg: 0,
    scale: autoScale,
    baseScale: autoScale,
    widthM,
    depthM,
    heightM,
    topViewDataUrl,
    availableAnimations: animNames,
    activeAnimation: animNames[0] ?? null,
    isPlaying: animNames.length > 0,
    loopMode: 'repeat',
    playbackSpeed: 1,
    currentTime: 0,
    duration: firstClip ? firstClip.duration : 0,
    parts,
    partOverrides: {},
  };
}
