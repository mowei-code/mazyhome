import type {
  DimensionUnit,
  ImportedModelItem,
  Point2D,
  Shape2DItem,
} from '../types/scene';

/** 依公制 / 英制單位格式化長度（傳入值為公尺） */
export function formatDimensionLabel(
  meters: number,
  unit: DimensionUnit = 'cm'
): string {
  switch (unit) {
    case 'm':
      return `${meters.toFixed(2)} m`;
    case 'mm':
      return `${Math.round(meters * 1000)} mm`;
    case 'in':
      return `${(meters * 39.3701).toFixed(1)} in`;
    case 'ft':
      return `${(meters * 3.28084).toFixed(2)} ft`;
    case 'cm':
    default:
      return `${Math.round(meters * 100)} cm`;
  }
}

const imageCache = new Map<string, HTMLImageElement>();

/** 繪製匯入 3D 模型的 2D 自動正交上視圖 (透明底 PNG + 邊界框) */
export function drawImportedModelTopView(
  ctx: CanvasRenderingContext2D,
  model: ImportedModelItem,
  isSelected: boolean,
  worldToScreen: (pt: Point2D) => { x: number; y: number },
  pixelsPerMeter: number,
  onImageLoad?: () => void
) {
  if (model.hidden) return;
  const center = worldToScreen(model.position);
  const baseScale = model.baseScale ?? 1;
  const rx = (model.scaleX ?? model.scale ?? baseScale) / baseScale;
  const rz = (model.scaleZ ?? model.scale ?? baseScale) / baseScale;
  const wPx = Math.max(16, model.widthM * rx * pixelsPerMeter);
  const dPx = Math.max(16, model.depthM * rz * pixelsPerMeter);
  const rad = (model.rotationDeg * Math.PI) / 180;

  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate(rad);

  // 透明底正交上視圖 PNG
  if (model.topViewDataUrl) {
    let img = imageCache.get(model.topViewDataUrl);
    if (!img) {
      img = new Image();
      img.onload = () => onImageLoad?.();
      img.src = model.topViewDataUrl;
      imageCache.set(model.topViewDataUrl, img);
    }
    if (img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -wPx / 2, -dPx / 2, wPx, dPx);
    }
  }

  // 邊界框與選取高亮
  ctx.strokeStyle = isSelected ? '#818cf8' : 'rgba(56, 189, 248, 0.75)';
  ctx.lineWidth = isSelected ? 2 : 1.2;
  ctx.setLineDash(isSelected ? [] : [4, 3]);
  ctx.strokeRect(-wPx / 2, -dPx / 2, wPx, dPx);
  ctx.setLineDash([]);

  ctx.fillStyle = isSelected ? '#e0e7ff' : '#7dd3fc';
  ctx.font = '10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(model.name, 0, dPx / 2 + 12);

  ctx.restore();
}

/** 繪製 2D 標註圖元（文字、尺寸標註線、引線、指南針） */
export function drawAnnotationShape(
  ctx: CanvasRenderingContext2D,
  shape: Shape2DItem,
  isSelected: boolean,
  worldToScreen: (pt: Point2D) => { x: number; y: number },
  dimensionUnit: DimensionUnit = 'cm'
) {
  if (!shape.isAnnotation || shape.points.length === 0) return;
  const p0 = worldToScreen(shape.points[0]);
  const p1 = shape.points[1] ? worldToScreen(shape.points[1]) : p0;

  ctx.save();
  const color = isSelected ? '#818cf8' : shape.color || '#f8fafc';

  if (shape.annotationKind === 'text') {
    ctx.fillStyle = color;
    ctx.font = `${shape.fontSize ?? 14}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(shape.text || shape.name || '文字註解', p0.x, p0.y);
    if (isSelected) {
      ctx.strokeStyle = '#6366f1';
      ctx.strokeRect(p0.x - 4, p0.y - 12, 90, 24);
    }
  } else if (shape.annotationKind === 'dimension') {
    const distM = shape.points[1]
      ? Math.hypot(
          shape.points[1].x - shape.points[0].x,
          shape.points[1].y - shape.points[0].y
        )
      : 0;
    const label = formatDimensionLabel(distM, dimensionUnit);

    ctx.strokeStyle = color;
    ctx.lineWidth = isSelected ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();

    // 端點短線
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p0.x, p0.y, 3, 0, Math.PI * 2);
    ctx.arc(p1.x, p1.y, 3, 0, Math.PI * 2);
    ctx.fill();

    const mx = (p0.x + p1.x) / 2;
    const my = (p0.y + p1.y) / 2;
    ctx.font = '11px monospace';
    const textW = Math.max(52, ctx.measureText(label).width + 10);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(mx - textW / 2, my - 9, textW, 18);
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, mx, my);
  } else if (shape.annotationKind === 'leader') {
    ctx.strokeStyle = color;
    ctx.lineWidth = isSelected ? 2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p1.x + 42, p1.y);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p0.x, p0.y, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(shape.text || '引線說明', p1.x + 4, p1.y - 3);
  } else if (shape.annotationKind === 'compass') {
    const r = 24;
    ctx.translate(p0.x, p0.y);
    ctx.strokeStyle = isSelected ? '#818cf8' : '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // 指北針箭頭
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(0, -r + 3);
    ctx.lineTo(6, 2);
    ctx.lineTo(-6, 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(0, r - 3);
    ctx.lineTo(5, 2);
    ctx.lineTo(-5, 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', 0, -r - 4);
  }

  ctx.restore();
}
