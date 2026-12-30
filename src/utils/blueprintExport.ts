import { jsPDF } from 'jspdf';
import type {
  DimensionUnit,
  FloorLevel,
  FurnitureItem,
  ImportedModelItem,
  OpeningItem,
  Point2D,
  Shape2DItem,
  VerticalItem,
} from '../types/scene';
import type { AppLanguage } from '../utils/i18n';
import { computeClosedWallRings, computeOpenWallOutline } from './wallGeometry';

export type BlueprintPaperSize = 'a3' | 'a4';
export type BlueprintOrientation = 'landscape' | 'portrait';
export type BlueprintColorStyle = 'monochrome' | 'colored';
export type BlueprintScaleMode = 'fit' | '1:50' | '1:100' | '1:150' | '1:200';
export type BlueprintFormat = 'pdf' | 'png' | 'svg' | 'dxf' | 'md';

export interface BlueprintMetadata {
  projectName: string;
  clientName: string;
  location: string;
  drawingTitle: string;
  drawingNo: string;
  revision: string;
  designer: string;
  date: string;
  notes: string;
  clientSignatureDataUrl?: string;
  designerSignatureDataUrl?: string;
}

export interface BlueprintOptions {
  paperSize: BlueprintPaperSize;
  orientation: BlueprintOrientation;
  colorStyle: BlueprintColorStyle;
  scaleMode: BlueprintScaleMode;
  includeGrid: boolean;
  includeDimensions: boolean;
  includeOpenings: boolean;
  includeCirculations: boolean;
  includeFurniture: boolean;
  northAngleDeg: number;
  unit: DimensionUnit;
  language: AppLanguage;
}

export interface BlueprintFloorPayload {
  floor: FloorLevel;
  shapes: Shape2DItem[];
  openings: OpeningItem[];
  circulations: VerticalItem[];
  furnitures: FurnitureItem[];
  importedModels: ImportedModelItem[];
}

const META_STORAGE_KEY = 'mazyhome_blueprint_meta_v1';

export function getDefaultBlueprintMetadata(floorName = '1F'): BlueprintMetadata {
  const today = new Date().toISOString().slice(0, 10);
  const base: BlueprintMetadata = {
    projectName: '室內空間設計專案',
    clientName: '',
    location: '',
    drawingTitle: `${floorName} 平面配置墨線圖`,
    drawingNo: 'A-101',
    revision: 'Rev.01',
    designer: 'MazyHome Studio',
    date: today,
    notes: '1. 本圖尺寸單位為公分(cm)，實際施作應以現場丈量為準。\n2. 結構牆體不得任意拆除或變更。',
  };
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<BlueprintMetadata>;
    return {
      ...base,
      ...saved,
      date: today,
      drawingTitle: saved.drawingTitle || base.drawingTitle,
    };
  } catch {
    return base;
  }
}

export function saveBlueprintMetadata(meta: BlueprintMetadata): void {
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // 忽略儲存空間配額錯誤
  }
}

export function getPaperDimensionsMm(
  paperSize: BlueprintPaperSize,
  orientation: BlueprintOrientation
): { widthMm: number; heightMm: number } {
  const shortSide = paperSize === 'a3' ? 297 : 210;
  const longSide = paperSize === 'a3' ? 420 : 297;
  return orientation === 'landscape'
    ? { widthMm: longSide, heightMm: shortSide }
    : { widthMm: shortSide, heightMm: longSide };
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function collectFloorBounds(
  payload: BlueprintFloorPayload,
  opts: BlueprintOptions
): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const pushPt = (p: Point2D) => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  };

  for (const s of payload.shapes) {
    if (s.hidden) continue;
    if (s.isAnnotation && !opts.includeDimensions) continue;
    for (const p of s.points) pushPt(p);
  }

  if (opts.includeCirculations) {
    for (const c of payload.circulations) {
      const r = Math.max(1.2, (c.widthCm || 100) / 100);
      pushPt({ x: c.position.x - r, y: c.position.y - r });
      pushPt({ x: c.position.x + r, y: c.position.y + r });
    }
  }

  if (opts.includeFurniture) {
    for (const f of payload.furnitures) {
      const r = Math.max(f.widthCm, f.depthCm) / 200;
      pushPt({ x: f.position.x - r, y: f.position.y - r });
      pushPt({ x: f.position.x + r, y: f.position.y + r });
    }
    for (const m of payload.importedModels) {
      if (m.hidden) continue;
      const rx = ((m.widthM || 1) * Math.abs(m.scaleX ?? m.scale ?? 1)) / 2;
      const ry = ((m.depthM || 1) * Math.abs(m.scaleZ ?? m.scale ?? 1)) / 2;
      pushPt({ x: m.position.x - rx, y: m.position.y - ry });
      pushPt({ x: m.position.x + rx, y: m.position.y + ry });
    }
  }

  if (!Number.isFinite(minX)) {
    return { minX: -5, minY: -4, maxX: 5, maxY: 4 };
  }
  return { minX, minY, maxX, maxY };
}

function niceScaleBarMeters(targetWorldMeters: number): number {
  const candidates = [0.5, 1, 2, 3, 5, 10, 15, 20, 50];
  for (const c of candidates) {
    if (c >= targetWorldMeters * 0.75) return c;
  }
  return 10;
}

/**
 * 產生符合建築／室內設計規範的純向量 SVG 圖紙（單位為 mm）
 */
export function buildBlueprintSvg(
  payload: BlueprintFloorPayload,
  meta: BlueprintMetadata,
  opts: BlueprintOptions,
  pageIndex = 0,
  totalPages = 1
): { svg: string; widthMm: number; heightMm: number; computedScaleLabel: string } {
  const isEn = opts.language === 'en-US';
  const mono = opts.colorStyle === 'monochrome';
  const { widthMm, heightMm } = getPaperDimensionsMm(opts.paperSize, opts.orientation);

  const marginLeft = opts.paperSize === 'a3' ? 18 : 14;
  const marginOther = opts.paperSize === 'a3' ? 10 : 8;
  const frameX = marginLeft;
  const frameY = marginOther;
  const frameW = widthMm - marginLeft - marginOther;
  const frameH = heightMm - marginOther * 2;
  const innerPad = 3.5;
  const innerX = frameX + innerPad;
  const innerY = frameY + innerPad;
  const innerW = frameW - innerPad * 2;
  const innerH = frameH - innerPad * 2;

  // 右下角標題欄（圖簽）尺寸（mm）
  const tbW = opts.paperSize === 'a3' ? 132 : opts.orientation === 'landscape' ? 114 : 104;
  const tbH = opts.paperSize === 'a3' ? 56 : 50;
  const tbX = innerX + innerW - tbW;
  const tbY = innerY + innerH - tbH;

  // 圖面繪圖區（上方避開標題欄，四周留安全內距）
  const drawX = innerX + 6;
  const drawY = innerY + 8;
  const drawW = innerW - 12;
  const drawH = innerH - tbH - 14;

  const bounds = collectFloorBounds(payload, opts);
  const worldW = Math.max(1, bounds.maxX - bounds.minX);
  const worldH = Math.max(1, bounds.maxY - bounds.minY);
  const worldCx = (bounds.minX + bounds.maxX) / 2;
  const worldCy = (bounds.minY + bounds.maxY) / 2;

  // 1 公尺在圖紙上的毫米數：例如 1:100 => 1m = 10mm；1:50 => 1m = 20mm
  let mmPerMeter: number;
  let computedScaleLabel: string;
  if (opts.scaleMode === 'fit') {
    const padFactor = 0.88;
    mmPerMeter = Math.min((drawW * padFactor) / worldW, (drawH * padFactor) / worldH);
    const approxRatio = Math.max(1, Math.round(1000 / mmPerMeter));
    computedScaleLabel = `FIT (~1:${approxRatio})`;
  } else {
    const denom = Number(opts.scaleMode.split(':')[1] || '100');
    mmPerMeter = 1000 / denom;
    computedScaleLabel = opts.scaleMode;
  }

  const drawCx = drawX + drawW / 2;
  const drawCy = drawY + drawH / 2;
  const toPaper = (p: Point2D): Point2D => ({
    x: drawCx + (p.x - worldCx) * mmPerMeter,
    y: drawCy + (p.y - worldCy) * mmPerMeter,
  });

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${widthMm}mm" height="${heightMm}mm" viewBox="0 0 ${widthMm} ${heightMm}">`
  );

  // 定義建築剖面斜線紋理與剪裁區
  parts.push(`<defs>
    <clipPath id="bp-draw-clip">
      <rect x="${innerX}" y="${innerY}" width="${innerW}" height="${innerH}" />
    </clipPath>
    <pattern id="bp-wall-hatch" width="2.2" height="2.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="2.2" height="2.2" fill="${mono ? '#e2e8f0' : '#dbeafe'}" />
      <line x1="0" y1="0" x2="0" y2="2.2" stroke="${mono ? '#334155' : '#1d4ed8'}" stroke-width="0.35" />
    </pattern>
  </defs>`);

  // 純白紙張底色
  parts.push(`<rect x="0" y="0" width="${widthMm}" height="${heightMm}" fill="#ffffff" />`);

  // 圖面內容層（裁切於內框內）
  parts.push(`<g clip-path="url(#bp-draw-clip)">`);

  // 選配淡灰網格 (每 1m 一格)
  if (opts.includeGrid && mmPerMeter >= 2) {
    const startX = Math.floor((worldCx - drawW / 2 / mmPerMeter));
    const endX = Math.ceil((worldCx + drawW / 2 / mmPerMeter));
    const startY = Math.floor((worldCy - drawH / 2 / mmPerMeter));
    const endY = Math.ceil((worldCy + drawH / 2 / mmPerMeter));
    const gridLines: string[] = [];
    for (let gx = startX; gx <= endX; gx++) {
      const px = drawCx + (gx - worldCx) * mmPerMeter;
      gridLines.push(
        `<line x1="${px.toFixed(2)}" y1="${innerY}" x2="${px.toFixed(2)}" y2="${innerY + innerH}" stroke="#f1f5f9" stroke-width="${gx === 0 ? 0.3 : 0.15}" />`
      );
    }
    for (let gy = startY; gy <= endY; gy++) {
      const py = drawCy + (gy - worldCy) * mmPerMeter;
      gridLines.push(
        `<line x1="${innerX}" y1="${py.toFixed(2)}" x2="${innerX + innerW}" y2="${py.toFixed(2)}" stroke="#f1f5f9" stroke-width="${gy === 0 ? 0.3 : 0.15}" />`
      );
    }
    parts.push(`<g id="bp-grid">${gridLines.join('')}</g>`);
  }

  // 1. 牆體與多邊形圖元
  const shapeElements: string[] = [];
  for (const s of payload.shapes) {
    if (s.hidden || s.isAnnotation) continue;
    if (s.points.length < 2) continue;

    if (s.isWall && s.isOpenPath) {
      const poly = computeOpenWallOutline(s.points, s.wallThickness || 0.15);
      if (poly.length >= 3) {
        const ptsStr = poly
          .map((pt: Point2D) => {
            const p = toPaper(pt);
            return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
          })
          .join(' ');
        const fill = mono ? 'url(#bp-wall-hatch)' : s.color || '#cbd5e1';
        const stroke = mono ? '#0f172a' : '#1e293b';
        shapeElements.push(
          `<polygon points="${ptsStr}" fill="${fill}" fill-opacity="${mono ? 1 : 0.35}" stroke="${stroke}" stroke-width="0.45" stroke-linejoin="miter" />`
        );
        continue;
      }
    } else if (s.isWall && !s.isOpenPath && s.points.length >= 3) {
      const rings = computeClosedWallRings(s.points, s.wallThickness || 0.15);
      if (rings.outer.length >= 3 && rings.inner.length >= 3) {
        const outerStr = rings.outer
          .map((pt: Point2D) => {
            const p = toPaper(pt);
            return `L ${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
          })
          .join(' ')
          .replace(/^L /, 'M ');
        const innerStr = [...rings.inner]
          .reverse()
          .map((pt: Point2D) => {
            const p = toPaper(pt);
            return `L ${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
          })
          .join(' ')
          .replace(/^L /, 'M ');
        const fill = mono ? 'url(#bp-wall-hatch)' : s.color || '#cbd5e1';
        const stroke = mono ? '#0f172a' : '#1e293b';
        shapeElements.push(
          `<path d="${outerStr} Z ${innerStr} Z" fill="${fill}" fill-rule="evenodd" fill-opacity="${mono ? 1 : 0.35}" stroke="${stroke}" stroke-width="0.45" stroke-linejoin="miter" />`
        );
        continue;
      }
    }

    const ptsStr = s.points
      .map((pt) => {
        const p = toPaper(pt);
        return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
      })
      .join(' ');

    if (s.isOpenPath) {
      shapeElements.push(
        `<polyline points="${ptsStr}" fill="none" stroke="${mono ? '#0f172a' : s.color || '#0f172a'}" stroke-width="0.35" stroke-linecap="round" stroke-linejoin="round" />`
      );
    } else {
      const fill = mono ? 'none' : s.color || '#e2e8f0';
      shapeElements.push(
        `<polygon points="${ptsStr}" fill="${fill}" fill-opacity="${mono ? 0 : 0.28}" stroke="${mono ? '#0f172a' : s.color || '#0f172a'}" stroke-width="0.38" stroke-linejoin="round" />`
      );
    }
  }
  parts.push(`<g id="bp-walls">${shapeElements.join('')}</g>`);

  // 2. 門窗開口符號
  if (opts.includeOpenings) {
    const openingEls: string[] = [];
    for (const op of payload.openings) {
      const host = payload.shapes.find((s) => s.id === op.wallId);
      if (!host || host.points.length < 2) continue;
      const pA = host.points[op.segmentIndex];
      const pB = host.points[(op.segmentIndex + 1) % host.points.length];
      if (!pA || !pB) continue;

      const dx = pB.x - pA.x;
      const dy = pB.y - pA.y;
      const segLen = Math.hypot(dx, dy);
      if (segLen < 0.05) continue;
      const ux = dx / segLen;
      const uy = dy / segLen;
      const nx = -uy;
      const ny = ux;

      const centerWorld: Point2D = {
        x: pA.x + dx * op.t,
        y: pA.y + dy * op.t,
      };
      const halfW = (op.widthCm / 100) / 2;
      const wallThick = Math.max(0.08, host.wallThickness || 0.15);
      const startW = { x: centerWorld.x - ux * halfW, y: centerWorld.y - uy * halfW };
      const endW = { x: centerWorld.x + ux * halfW, y: centerWorld.y + uy * halfW };
      const p1 = toPaper(startW);
      const p2 = toPaper(endW);

      const strokeCol = mono ? '#0f172a' : '#0284c7';
      const clearThickMm = Math.max(0.6, wallThick * mmPerMeter + 0.35);

      // 白底清除牆線形成開口
      openingEls.push(
        `<line x1="${p1.x.toFixed(2)}" y1="${p1.y.toFixed(2)}" x2="${p2.x.toFixed(2)}" y2="${p2.y.toFixed(2)}" stroke="#ffffff" stroke-width="${clearThickMm.toFixed(2)}" />`
      );

      if (op.type.includes('window')) {
        // 窗戶三線條建築符號
        const offMm = Math.max(0.5, (wallThick * mmPerMeter) / 2);
        const ox = nx * offMm;
        const oy = ny * offMm;
        openingEls.push(
          `<line x1="${(p1.x + ox).toFixed(2)}" y1="${(p1.y + oy).toFixed(2)}" x2="${(p2.x + ox).toFixed(2)}" y2="${(p2.y + oy).toFixed(2)}" stroke="${strokeCol}" stroke-width="0.22" />` +
          `<line x1="${p1.x.toFixed(2)}" y1="${p1.y.toFixed(2)}" x2="${p2.x.toFixed(2)}" y2="${p2.y.toFixed(2)}" stroke="${strokeCol}" stroke-width="0.3" />` +
          `<line x1="${(p1.x - ox).toFixed(2)}" y1="${(p1.y - oy).toFixed(2)}" x2="${(p2.x - ox).toFixed(2)}" y2="${(p2.y - oy).toFixed(2)}" stroke="${strokeCol}" stroke-width="0.22" />`
        );
      } else if (op.type === 'single-door') {
        const hinge = op.swingHinge === 'right' ? p2 : p1;
        const latch = op.swingHinge === 'right' ? p1 : p2;
        const rMm = Math.hypot(latch.x - hinge.x, latch.y - hinge.y);
        const dirSign = op.swingSide === 'outward' ? -1 : 1;
        const tip = {
          x: hinge.x + nx * rMm * dirSign,
          y: hinge.y + ny * rMm * dirSign,
        };
        const sweep =
          (hinge === p1 ? 1 : -1) * dirSign > 0 ? 1 : 0;
        openingEls.push(
          `<line x1="${hinge.x.toFixed(2)}" y1="${hinge.y.toFixed(2)}" x2="${tip.x.toFixed(2)}" y2="${tip.y.toFixed(2)}" stroke="${strokeCol}" stroke-width="0.28" />` +
          `<path d="M ${tip.x.toFixed(2)} ${tip.y.toFixed(2)} A ${rMm.toFixed(2)} ${rMm.toFixed(2)} 0 0 ${sweep} ${latch.x.toFixed(2)} ${latch.y.toFixed(2)}" fill="none" stroke="${strokeCol}" stroke-width="0.18" stroke-dasharray="0.9 0.7" />`
        );
      } else if (op.type === 'double-door') {
        const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
        const rMm = Math.hypot(mid.x - p1.x, mid.y - p1.y);
        const dirSign = op.swingSide === 'outward' ? -1 : 1;
        const tip1 = { x: p1.x + nx * rMm * dirSign, y: p1.y + ny * rMm * dirSign };
        const tip2 = { x: p2.x + nx * rMm * dirSign, y: p2.y + ny * rMm * dirSign };
        openingEls.push(
          `<line x1="${p1.x.toFixed(2)}" y1="${p1.y.toFixed(2)}" x2="${tip1.x.toFixed(2)}" y2="${tip1.y.toFixed(2)}" stroke="${strokeCol}" stroke-width="0.25" />` +
          `<line x1="${p2.x.toFixed(2)}" y1="${p2.y.toFixed(2)}" x2="${tip2.x.toFixed(2)}" y2="${tip2.y.toFixed(2)}" stroke="${strokeCol}" stroke-width="0.25" />` +
          `<path d="M ${tip1.x.toFixed(2)} ${tip1.y.toFixed(2)} A ${rMm.toFixed(2)} ${rMm.toFixed(2)} 0 0 ${dirSign > 0 ? 1 : 0} ${mid.x.toFixed(2)} ${mid.y.toFixed(2)}" fill="none" stroke="${strokeCol}" stroke-width="0.18" stroke-dasharray="0.8 0.6" />` +
          `<path d="M ${tip2.x.toFixed(2)} ${tip2.y.toFixed(2)} A ${rMm.toFixed(2)} ${rMm.toFixed(2)} 0 0 ${dirSign > 0 ? 0 : 1} ${mid.x.toFixed(2)} ${mid.y.toFixed(2)}" fill="none" stroke="${strokeCol}" stroke-width="0.18" stroke-dasharray="0.8 0.6" />`
        );
      } else {
        // 推拉門 / 折疊門 / 門洞
        openingEls.push(
          `<line x1="${p1.x.toFixed(2)}" y1="${p1.y.toFixed(2)}" x2="${p2.x.toFixed(2)}" y2="${p2.y.toFixed(2)}" stroke="${strokeCol}" stroke-width="0.24" stroke-dasharray="1.2 0.8" />`
        );
      }
    }
    parts.push(`<g id="bp-openings">${openingEls.join('')}</g>`);
  }

  // 3. 樓梯與電梯符號
  if (opts.includeCirculations) {
    const circEls: string[] = [];
    for (const c of payload.circulations) {
      const p = toPaper(c.position);
      const wMm = Math.max(4, ((c.widthCm || 100) / 100) * mmPerMeter);
      const dMm = wMm * (c.type === 'elevator' ? 1 : 2.2);
      const rot = c.rotationDeg || 0;
      const stroke = mono ? '#1e293b' : '#0f766e';
      circEls.push(`<g transform="translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${rot})">`);
      circEls.push(
        `<rect x="${(-wMm / 2).toFixed(2)}" y="${(-dMm / 2).toFixed(2)}" width="${wMm.toFixed(2)}" height="${dMm.toFixed(2)}" fill="#ffffff" stroke="${stroke}" stroke-width="0.28" />`
      );
      if (c.type === 'elevator') {
        circEls.push(
          `<line x1="${(-wMm / 2).toFixed(2)}" y1="${(-dMm / 2).toFixed(2)}" x2="${(wMm / 2).toFixed(2)}" y2="${(dMm / 2).toFixed(2)}" stroke="${stroke}" stroke-width="0.2" />` +
          `<line x1="${(wMm / 2).toFixed(2)}" y1="${(-dMm / 2).toFixed(2)}" x2="${(-wMm / 2).toFixed(2)}" y2="${(dMm / 2).toFixed(2)}" stroke="${stroke}" stroke-width="0.2" />`
        );
      } else {
        const steps = 8;
        for (let i = 1; i < steps; i++) {
          const sy = -dMm / 2 + (dMm * i) / steps;
          circEls.push(
            `<line x1="${(-wMm / 2).toFixed(2)}" y1="${sy.toFixed(2)}" x2="${(wMm / 2).toFixed(2)}" y2="${sy.toFixed(2)}" stroke="${stroke}" stroke-width="0.18" />`
          );
        }
        circEls.push(
          `<line x1="0" y1="${(dMm / 2 - 1).toFixed(2)}" x2="0" y2="${(-dMm / 2 + 1).toFixed(2)}" stroke="${stroke}" stroke-width="0.22" />`
        );
      }
      circEls.push(`</g>`);
    }
    parts.push(`<g id="bp-circulations">${circEls.join('')}</g>`);
  }

  // 4. 家具與匯入模型外框
  if (opts.includeFurniture) {
    const furnEls: string[] = [];
    const stroke = mono ? '#475569' : '#92400e';
    for (const f of payload.furnitures) {
      const p = toPaper(f.position);
      const wMm = Math.max(1.5, (f.widthCm / 100) * mmPerMeter);
      const dMm = Math.max(1.5, (f.depthCm / 100) * mmPerMeter);
      furnEls.push(
        `<g transform="translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${f.rotationDeg || 0})">` +
          `<rect x="${(-wMm / 2).toFixed(2)}" y="${(-dMm / 2).toFixed(2)}" width="${wMm.toFixed(2)}" height="${dMm.toFixed(2)}" fill="${mono ? '#f8fafc' : '#fef3c7'}" fill-opacity="0.7" stroke="${stroke}" stroke-width="0.2" rx="0.3" />` +
          `<text x="0" y="0.7" text-anchor="middle" font-size="${Math.min(2.2, Math.max(1.3, wMm * 0.22)).toFixed(2)}" fill="${stroke}" font-family="sans-serif">${escapeXml(f.name.slice(0, 6))}</text>` +
        `</g>`
      );
    }
    for (const m of payload.importedModels) {
      if (m.hidden) continue;
      const p = toPaper(m.position);
      const wMm = Math.max(2, (m.widthM || 1) * Math.abs(m.scaleX ?? m.scale ?? 1) * mmPerMeter);
      const dMm = Math.max(2, (m.depthM || 1) * Math.abs(m.scaleZ ?? m.scale ?? 1) * mmPerMeter);
      furnEls.push(
        `<g transform="translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${m.rotationDeg || 0})">` +
          `<rect x="${(-wMm / 2).toFixed(2)}" y="${(-dMm / 2).toFixed(2)}" width="${wMm.toFixed(2)}" height="${dMm.toFixed(2)}" fill="none" stroke="${stroke}" stroke-width="0.22" stroke-dasharray="0.9 0.5" />` +
          `<text x="0" y="0.7" text-anchor="middle" font-size="1.8" fill="${stroke}" font-family="sans-serif">${escapeXml(m.name.slice(0, 8))}</text>` +
        `</g>`
      );
    }
    parts.push(`<g id="bp-furniture">${furnEls.join('')}</g>`);
  }

  // 5. 尺寸標註與文字註解
  if (opts.includeDimensions) {
    const dimEls: string[] = [];
    for (const s of payload.shapes) {
      if (s.hidden || !s.isAnnotation) continue;
      if (s.annotationKind === 'text' && s.points[0]) {
        const p = toPaper(s.points[0]);
        dimEls.push(
          `<text x="${p.x.toFixed(2)}" y="${p.y.toFixed(2)}" font-size="2.6" fill="#0f172a" font-family="sans-serif">${escapeXml(s.text || s.name)}</text>`
        );
      } else if (s.points.length >= 2) {
        const p1 = toPaper(s.points[0]);
        const p2 = toPaper(s.points[1]);
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2;
        const distM = Math.hypot(
          s.points[1].x - s.points[0].x,
          s.points[1].y - s.points[0].y
        );
        const dimLabel =
          s.text ||
          (opts.unit === 'cm'
            ? `${Math.round(distM * 100)} cm`
            : `${distM.toFixed(2)} m`);
        dimEls.push(
          `<line x1="${p1.x.toFixed(2)}" y1="${p1.y.toFixed(2)}" x2="${p2.x.toFixed(2)}" y2="${p2.y.toFixed(2)}" stroke="#334155" stroke-width="0.2" />` +
          `<circle cx="${p1.x.toFixed(2)}" cy="${p1.y.toFixed(2)}" r="0.45" fill="#334155" />` +
          `<circle cx="${p2.x.toFixed(2)}" cy="${p2.y.toFixed(2)}" r="0.45" fill="#334155" />` +
          `<rect x="${(mx - 6).toFixed(2)}" y="${(my - 2).toFixed(2)}" width="12" height="3.2" fill="#ffffff" fill-opacity="0.88" />` +
          `<text x="${mx.toFixed(2)}" y="${(my + 0.4).toFixed(2)}" text-anchor="middle" font-size="2.2" fill="#0f172a" font-family="monospace">${escapeXml(dimLabel)}</text>`
        );
      }
    }
    parts.push(`<g id="bp-annotations">${dimEls.join('')}</g>`);
  }

  parts.push(`</g>`); // 結束圖面裁切區

  // 6. 雙層標準工程圖框 + A-D / 1-4 座標索引刻度
  const borderEls: string[] = [];
  borderEls.push(
    `<rect x="${frameX}" y="${frameY}" width="${frameW}" height="${frameH}" fill="none" stroke="#0f172a" stroke-width="0.65" />`
  );
  borderEls.push(
    `<rect x="${innerX}" y="${innerY}" width="${innerW}" height="${innerH}" fill="none" stroke="#0f172a" stroke-width="0.3" />`
  );

  // 上下數字分區 (1..6) 與左右英文字母分區 (A..D)
  const cols = 6;
  for (let i = 0; i < cols; i++) {
    const cx = innerX + (innerW * (i + 0.5)) / cols;
    const divX = innerX + (innerW * i) / cols;
    if (i > 0) {
      borderEls.push(
        `<line x1="${divX.toFixed(2)}" y1="${frameY}" x2="${divX.toFixed(2)}" y2="${innerY}" stroke="#0f172a" stroke-width="0.22" />` +
        `<line x1="${divX.toFixed(2)}" y1="${innerY + innerH}" x2="${divX.toFixed(2)}" y2="${frameY + frameH}" stroke="#0f172a" stroke-width="0.22" />`
      );
    }
    borderEls.push(
      `<text x="${cx.toFixed(2)}" y="${(frameY + innerPad * 0.72).toFixed(2)}" text-anchor="middle" font-size="2.2" fill="#0f172a" font-family="monospace">${i + 1}</text>` +
      `<text x="${cx.toFixed(2)}" y="${(innerY + innerH + innerPad * 0.75).toFixed(2)}" text-anchor="middle" font-size="2.2" fill="#0f172a" font-family="monospace">${i + 1}</text>`
    );
  }
  const rows = 4;
  const rowLabels = ['A', 'B', 'C', 'D'];
  for (let j = 0; j < rows; j++) {
    const cy = innerY + (innerH * (j + 0.5)) / rows + 0.7;
    const divY = innerY + (innerH * j) / rows;
    if (j > 0) {
      borderEls.push(
        `<line x1="${frameX}" y1="${divY.toFixed(2)}" x2="${innerX}" y2="${divY.toFixed(2)}" stroke="#0f172a" stroke-width="0.22" />` +
        `<line x1="${innerX + innerW}" y1="${divY.toFixed(2)}" x2="${frameX + frameH ? frameX + frameW : frameX + frameW}" y2="${divY.toFixed(2)}" stroke="#0f172a" stroke-width="0.22" />`
      );
    }
    borderEls.push(
      `<text x="${(frameX + innerPad * 0.5).toFixed(2)}" y="${cy.toFixed(2)}" text-anchor="middle" font-size="2.2" fill="#0f172a" font-family="monospace">${rowLabels[j]}</text>` +
      `<text x="${(innerX + innerW + innerPad * 0.5).toFixed(2)}" y="${cy.toFixed(2)}" text-anchor="middle" font-size="2.2" fill="#0f172a" font-family="monospace">${rowLabels[j]}</text>`
    );
  }
  parts.push(`<g id="bp-frame">${borderEls.join('')}</g>`);

  // 7. 左下角：動態比例尺條 + 圖名
  const sbX = innerX + 6;
  const sbY = innerY + innerH - 10;
  const sbMeters = niceScaleBarMeters(28 / Math.max(0.5, mmPerMeter));
  const sbTotalMm = Math.min(55, Math.max(18, sbMeters * mmPerMeter));
  const sbSegMm = sbTotalMm / 4;
  const sbEls: string[] = [];
  sbEls.push(
    `<text x="${sbX}" y="${sbY - 4.5}" font-size="3.4" font-weight="bold" fill="#0f172a" font-family="sans-serif">${escapeXml(payload.floor.name)} — ${escapeXml(meta.drawingTitle)}</text>`
  );
  for (let k = 0; k < 4; k++) {
    sbEls.push(
      `<rect x="${(sbX + k * sbSegMm).toFixed(2)}" y="${sbY}" width="${sbSegMm.toFixed(2)}" height="1.8" fill="${k % 2 === 0 ? '#0f172a' : '#ffffff'}" stroke="#0f172a" stroke-width="0.22" />`
    );
  }
  sbEls.push(
    `<text x="${sbX}" y="${sbY + 4.4}" font-size="2.1" fill="#334155" font-family="monospace">0</text>` +
    `<text x="${(sbX + sbTotalMm / 2).toFixed(2)}" y="${sbY + 4.4}" text-anchor="middle" font-size="2.1" fill="#334155" font-family="monospace">${(sbMeters / 2).toFixed(sbMeters < 2 ? 1 : 0)}m</text>` +
    `<text x="${(sbX + sbTotalMm).toFixed(2)}" y="${sbY + 4.4}" text-anchor="end" font-size="2.1" fill="#334155" font-family="monospace">${sbMeters}m</text>` +
    `<text x="${(sbX + sbTotalMm + 3).toFixed(2)}" y="${sbY + 1.8}" font-size="2.4" font-weight="bold" fill="#0f172a" font-family="monospace">SCALE ${escapeXml(computedScaleLabel)}</text>`
  );
  parts.push(`<g id="bp-scalebar">${sbEls.join('')}</g>`);

  // 8. 右上角：指北針（連動場景 northAngleDeg）
  const naX = innerX + innerW - 11;
  const naY = innerY + 11;
  parts.push(
    `<g id="bp-north" transform="translate(${naX} ${naY}) rotate(${opts.northAngleDeg || 0})">` +
      `<circle cx="0" cy="0" r="6" fill="#ffffff" stroke="#0f172a" stroke-width="0.3" />` +
      `<polygon points="0,-5.2 -2,2 0,0.6 2,2" fill="#0f172a" />` +
      `<text x="0" y="-6.6" text-anchor="middle" font-size="2.6" font-weight="bold" fill="#0f172a" font-family="sans-serif">N</text>` +
    `</g>`
  );

  // 9. 右下角：專業工程標題欄（圖簽）與專案業主簽名欄
  const c1 = tbW * 0.56;
  const r1 = tbH * 0.24; // 專案名稱
  const r2 = tbH * 0.44; // 圖面名稱 & 圖號
  const r3 = tbH * 0.64; // 業主 / 設計 / 日期 / 比例
  // r3 -> tbH 為雙欄簽核區（業主確認簽名 + 設計核准簽章）

  const sheetNoLabel = totalPages > 1 ? `${meta.drawingNo} (${pageIndex + 1}/${totalPages})` : meta.drawingNo;
  const tbEls: string[] = [];
  tbEls.push(
    `<rect x="${tbX}" y="${tbY}" width="${tbW}" height="${tbH}" fill="#ffffff" stroke="#0f172a" stroke-width="0.5" />`
  );
  // 水平分隔線
  tbEls.push(
    `<line x1="${tbX}" y1="${(tbY + r1).toFixed(2)}" x2="${tbX + tbW}" y2="${(tbY + r1).toFixed(2)}" stroke="#0f172a" stroke-width="0.3" />` +
    `<line x1="${tbX}" y1="${(tbY + r2).toFixed(2)}" x2="${tbX + tbW}" y2="${(tbY + r2).toFixed(2)}" stroke="#0f172a" stroke-width="0.3" />` +
    `<line x1="${tbX}" y1="${(tbY + r3).toFixed(2)}" x2="${tbX + tbW}" y2="${(tbY + r3).toFixed(2)}" stroke="#0f172a" stroke-width="0.35" />`
  );
  // 垂直分隔線
  tbEls.push(
    `<line x1="${(tbX + c1).toFixed(2)}" y1="${tbY}" x2="${(tbX + c1).toFixed(2)}" y2="${tbY + tbH}" stroke="#0f172a" stroke-width="0.3" />`
  );

  // 第一列：專案名稱 & 設計單位
  tbEls.push(
    `<text x="${tbX + 2}" y="${tbY + 3.4}" font-size="1.9" fill="#64748b" font-family="sans-serif">${isEn ? 'PROJECT' : '專案名稱 / 案名'}</text>` +
    `<text x="${tbX + 2}" y="${tbY + 8.6}" font-size="3.6" font-weight="bold" fill="#0f172a" font-family="sans-serif">${escapeXml(meta.projectName || '-')}</text>` +
    `<text x="${tbX + c1 + 2}" y="${tbY + 3.4}" font-size="1.9" fill="#64748b" font-family="sans-serif">${isEn ? 'DESIGNER' : '設計 / 繪圖單位'}</text>` +
    `<text x="${tbX + c1 + 2}" y="${tbY + 8.4}" font-size="2.7" font-weight="bold" fill="#0f172a" font-family="sans-serif">${escapeXml(meta.designer || '-')}</text>`
  );

  // 第二列：圖面名稱 & 圖號/版次
  tbEls.push(
    `<text x="${tbX + 2}" y="${tbY + r1 + 3.2}" font-size="1.9" fill="#64748b" font-family="sans-serif">${isEn ? 'DRAWING TITLE' : '圖面名稱'}</text>` +
    `<text x="${tbX + 2}" y="${tbY + r1 + 7.8}" font-size="3.0" font-weight="bold" fill="#0f172a" font-family="sans-serif">${escapeXml(`${payload.floor.name} · ${meta.drawingTitle}`)}</text>` +
    `<text x="${tbX + c1 + 2}" y="${tbY + r1 + 3.2}" font-size="1.9" fill="#64748b" font-family="sans-serif">${isEn ? 'DWG NO. / REV' : '圖號 / 版次'}</text>` +
    `<text x="${tbX + c1 + 2}" y="${tbY + r1 + 7.8}" font-size="2.9" font-weight="bold" fill="#0f172a" font-family="monospace">${escapeXml(sheetNoLabel)} · ${escapeXml(meta.revision)}</text>`
  );

  // 第三列：業主／地點 & 比例／日期
  tbEls.push(
    `<text x="${tbX + 2}" y="${tbY + r2 + 3.2}" font-size="1.9" fill="#64748b" font-family="sans-serif">${isEn ? 'CLIENT / LOCATION' : '專案業主 / 地點'}</text>` +
    `<text x="${tbX + 2}" y="${tbY + r2 + 7.6}" font-size="2.5" fill="#0f172a" font-family="sans-serif">${escapeXml([meta.clientName, meta.location].filter(Boolean).join(' · ') || '—')}</text>` +
    `<text x="${tbX + c1 + 2}" y="${tbY + r2 + 3.2}" font-size="1.9" fill="#64748b" font-family="sans-serif">${isEn ? 'SCALE / DATE' : '比例 / 出圖日期'}</text>` +
    `<text x="${tbX + c1 + 2}" y="${tbY + r2 + 7.6}" font-size="2.4" fill="#0f172a" font-family="monospace">${escapeXml(computedScaleLabel)} · ${escapeXml(meta.date)}</text>`
  );

  // 第四列：雙欄簽核區（左：專案業主確認簽名 / 右：設計者簽章）
  const sigAreaH = tbH - r3;
  tbEls.push(
    `<text x="${tbX + 2}" y="${tbY + r3 + 3.2}" font-size="1.9" font-weight="bold" fill="#334155" font-family="sans-serif">${isEn ? 'CLIENT APPROVAL &amp; SIGNATURE' : '專案業主確認簽名 (Client Signature)'}</text>` +
    `<text x="${tbX + c1 - 2}" y="${tbY + tbH - 2}" text-anchor="end" font-size="1.9" fill="#64748b" font-family="sans-serif">${isEn ? 'Date: ____/____/____' : '簽署日期：____/____/____'}</text>` +
    `<text x="${tbX + c1 + 2}" y="${tbY + r3 + 3.2}" font-size="1.9" font-weight="bold" fill="#334155" font-family="sans-serif">${isEn ? 'DESIGNER SIGNATURE' : '設計 / 核准簽章'}</text>` +
    `<text x="${tbX + tbW - 2}" y="${tbY + tbH - 2}" text-anchor="end" font-size="1.9" fill="#64748b" font-family="sans-serif">${isEn ? 'Date: ____/____/____' : '日期：____/____/____'}</text>`
  );

  if (meta.clientSignatureDataUrl) {
    tbEls.push(
      `<image href="${escapeXml(meta.clientSignatureDataUrl)}" x="${tbX + 3}" y="${tbY + r3 + 3.8}" width="${Math.max(18, c1 - 26)}" height="${Math.max(8, sigAreaH - 7.5)}" preserveAspectRatio="xMidYMid meet" />`
    );
  }
  if (meta.designerSignatureDataUrl) {
    tbEls.push(
      `<image href="${escapeXml(meta.designerSignatureDataUrl)}" x="${tbX + c1 + 3}" y="${tbY + r3 + 3.8}" width="${Math.max(18, tbW - c1 - 20)}" height="${Math.max(8, sigAreaH - 7.5)}" preserveAspectRatio="xMidYMid meet" />`
    );
  }

  parts.push(`<g id="bp-title-block">${tbEls.join('')}</g>`);
  parts.push(`</svg>`);

  return {
    svg: parts.join(''),
    widthMm,
    heightMm,
    computedScaleLabel,
  };
}

/** 將 SVG 字串轉為 300 DPI 高解析白底 PNG DataURL */
export async function renderBlueprintSvgToPngDataUrl(
  svg: string,
  widthMm: number,
  heightMm: number,
  dpi = 220
): Promise<string> {
  const pxW = Math.round((widthMm / 25.4) * dpi);
  const pxH = Math.round((heightMm / 25.4) * dpi);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = pxW;
    canvas.height = pxH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pxW, pxH);
    ctx.drawImage(img, 0, 0, pxW, pxH);
    return canvas.toDataURL('image/png', 1.0);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportBlueprintSvg(
  payload: BlueprintFloorPayload,
  meta: BlueprintMetadata,
  opts: BlueprintOptions
): void {
  const { svg } = buildBlueprintSvg(payload, meta, opts, 0, 1);
  const safeName = (meta.drawingNo || 'blueprint').replace(/[^\w\u4e00-\u9fff-]+/g, '_');
  triggerDownload(
    new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
    `${safeName}_${payload.floor.name}.svg`
  );
}

export async function exportBlueprintPng(
  payload: BlueprintFloorPayload,
  meta: BlueprintMetadata,
  opts: BlueprintOptions
): Promise<void> {
  const { svg, widthMm, heightMm } = buildBlueprintSvg(payload, meta, opts, 0, 1);
  const dataUrl = await renderBlueprintSvgToPngDataUrl(svg, widthMm, heightMm, 250);
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const safeName = (meta.drawingNo || 'blueprint').replace(/[^\w\u4e00-\u9fff-]+/g, '_');
  triggerDownload(blob, `${safeName}_${payload.floor.name}.png`);
}

export async function exportBlueprintPdf(
  payloads: BlueprintFloorPayload[],
  meta: BlueprintMetadata,
  opts: BlueprintOptions
): Promise<void> {
  if (payloads.length === 0) return;
  const { widthMm, heightMm } = getPaperDimensionsMm(opts.paperSize, opts.orientation);
  const pdf = new jsPDF({
    orientation: opts.orientation,
    unit: 'mm',
    format: opts.paperSize,
    compress: true,
  });

  for (let i = 0; i < payloads.length; i++) {
    if (i > 0) pdf.addPage(opts.paperSize, opts.orientation);
    const { svg } = buildBlueprintSvg(payloads[i], meta, opts, i, payloads.length);
    const dataUrl = await renderBlueprintSvgToPngDataUrl(svg, widthMm, heightMm, 240);
    pdf.addImage(dataUrl, 'PNG', 0, 0, widthMm, heightMm, undefined, 'FAST');
  }

  const safeName = (meta.projectName || meta.drawingNo || 'MazyHome_Blueprint').replace(
    /[^\w\u4e00-\u9fff-]+/g,
    '_'
  );
  pdf.save(`${safeName}_${opts.paperSize.toUpperCase()}.pdf`);
}

export function exportBlueprintDxf(
  payload: BlueprintFloorPayload,
  meta: BlueprintMetadata,
  opts: BlueprintOptions
): void {
  const lines: string[] = ['0', 'SECTION', '2', 'ENTITIES'];

  const addLine = (layer: string, x1: number, y1: number, x2: number, y2: number) => {
    lines.push(
      '0', 'LINE', '8', layer,
      '10', x1.toFixed(4), '20', (-y1).toFixed(4), '30', '0',
      '11', x2.toFixed(4), '21', (-y2).toFixed(4), '31', '0'
    );
  };
  const addText = (layer: string, x: number, y: number, h: number, text: string) => {
    lines.push(
      '0', 'TEXT', '8', layer,
      '10', x.toFixed(4), '20', (-y).toFixed(4), '30', '0',
      '40', h.toFixed(3), '1', text
    );
  };

  for (const s of payload.shapes) {
    if (s.hidden || s.points.length < 2) continue;
    const layer = s.isAnnotation ? 'ANNOTATIONS' : 'WALLS';
    const count = s.isOpenPath ? s.points.length - 1 : s.points.length;
    for (let i = 0; i < count; i++) {
      const a = s.points[i];
      const b = s.points[(i + 1) % s.points.length];
      addLine(layer, a.x, a.y, b.x, b.y);
    }
  }

  // 外加獨立 TITLE_BLOCK 圖層
  const b = collectFloorBounds(payload, opts);
  const pad = 1.8;
  const fx1 = b.minX - pad;
  const fy1 = b.minY - pad;
  const fx2 = b.maxX + pad;
  const fy2 = b.maxY + pad + 1.4;
  addLine('TITLE_BLOCK', fx1, fy1, fx2, fy1);
  addLine('TITLE_BLOCK', fx2, fy1, fx2, fy2);
  addLine('TITLE_BLOCK', fx2, fy2, fx1, fy2);
  addLine('TITLE_BLOCK', fx1, fy2, fx1, fy1);
  addText(
    'TITLE_BLOCK',
    fx1 + 0.2,
    fy2 - 0.5,
    0.35,
    `${meta.projectName} | ${payload.floor.name} ${meta.drawingTitle} | ${meta.drawingNo} | Client: ${meta.clientName || '-'}`
  );

  lines.push('0', 'ENDSEC', '0', 'EOF');
  const safeName = (meta.drawingNo || 'blueprint').replace(/[^\w\u4e00-\u9fff-]+/g, '_');
  triggerDownload(
    new Blob([lines.join('\n')], { type: 'application/dxf' }),
    `${safeName}_${payload.floor.name}.dxf`
  );
}

export function exportBlueprintMarkdown(
  payloads: BlueprintFloorPayload[],
  meta: BlueprintMetadata,
  opts: BlueprintOptions
): void {
  const md: string[] = [];
  md.push(`# ${meta.projectName || 'MazyHome 工程設計說明書'}`);
  md.push('');
  md.push(`- **圖面名稱**：${meta.drawingTitle}`);
  md.push(`- **圖號 / 版次**：${meta.drawingNo} (${meta.revision})`);
  md.push(`- **專案業主**：${meta.clientName || '（未填寫）'}`);
  md.push(`- **工程地點**：${meta.location || '（未填寫）'}`);
  md.push(`- **設計 / 繪圖單位**：${meta.designer}`);
  md.push(`- **出圖規格**：${opts.paperSize.toUpperCase()} ${opts.orientation === 'landscape' ? '橫式' : '直式'} / 比例 ${opts.scaleMode}`);
  md.push(`- **出圖日期**：${meta.date}`);
  md.push('');

  for (const p of payloads) {
    const walls = p.shapes.filter((s) => !s.hidden && !s.isAnnotation);
    md.push(`## ${p.floor.name}（樓層高度 ${p.floor.floorHeightCm} cm）`);
    md.push('');
    md.push(`- 牆體 / 結構圖元：${walls.length} 組`);
    md.push(`- 門窗開口：${p.openings.length} 組`);
    md.push(`- 樓梯 / 電梯：${p.circulations.length} 組`);
    md.push(`- 家具設備：${p.furnitures.length} 件`);
    md.push(`- 匯入 3D 模型：${p.importedModels.filter((m) => !m.hidden).length} 件`);
    md.push('');

    if (p.openings.length > 0) {
      md.push('### 門窗明細');
      md.push('| 名稱 | 類型 | 寬 × 高 (cm) |');
      md.push('| :--- | :--- | :---: |');
      for (const o of p.openings) {
        md.push(`| ${o.name} | ${o.type} | ${o.widthCm} × ${o.heightCm} |`);
      }
      md.push('');
    }

    if (p.furnitures.length > 0) {
      md.push('### 家具與設備清單');
      md.push('| 名稱 | 尺寸 寬×深×高 (cm) |');
      md.push('| :--- | :---: |');
      for (const f of p.furnitures) {
        md.push(`| ${f.name} | ${f.widthCm} × ${f.depthCm} × ${f.heightCm} |`);
      }
      md.push('');
    }
  }

  if (meta.notes.trim()) {
    md.push('## 施工備註與核簽');
    md.push(meta.notes);
    md.push('');
  }
  md.push('---');
  md.push('專案業主簽認：____________________　　日期：____/____/____');

  const safeName = (meta.drawingNo || 'blueprint').replace(/[^\w\u4e00-\u9fff-]+/g, '_');
  triggerDownload(
    new Blob([md.join('\n')], { type: 'text/markdown;charset=utf-8' }),
    `${safeName}_工程清單.md`
  );
}
