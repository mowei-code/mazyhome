import type { FurnitureItem, Point2D } from '../types/scene';

/** 計算家具旋轉後的 2D 矩形四個頂點（世界座標） */
export function getFurnitureFootprint(item: FurnitureItem): Point2D[] {
  const hw = item.widthCm / 200;
  const hd = item.depthCm / 200;
  const rad = (item.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const corners = [
    { x: -hw, y: -hd },
    { x: hw, y: -hd },
    { x: hw, y: hd },
    { x: -hw, y: hd },
  ];

  return corners.map((c) => ({
    x: item.position.x + c.x * cos - c.y * sin,
    y: item.position.y + c.x * sin + c.y * cos,
  }));
}

/** 在 2D 畫布繪製家具平面俯視圖例 */
export function drawFurnitureSymbol(
  ctx: CanvasRenderingContext2D,
  item: FurnitureItem,
  isSelected: boolean,
  isPreview: boolean,
  worldToScreen: (pt: Point2D) => { x: number; y: number },
  pixelsPerMeter: number
) {
  const center = worldToScreen(item.position);
  const wPx = (item.widthCm / 100) * pixelsPerMeter;
  const dPx = (item.depthCm / 100) * pixelsPerMeter;
  const rad = (item.rotationDeg * Math.PI) / 180;

  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate(rad);

  ctx.globalAlpha = isPreview ? 0.55 : 0.92;
  ctx.fillStyle = isSelected
    ? 'rgba(99, 102, 241, 0.25)'
    : 'rgba(148, 163, 184, 0.16)';
  ctx.strokeStyle = isSelected ? '#818cf8' : '#cbd5e1';
  ctx.lineWidth = isSelected ? 2 : 1.25;

  // 主體外框
  ctx.fillRect(-wPx / 2, -dPx / 2, wPx, dPx);
  ctx.strokeRect(-wPx / 2, -dPx / 2, wPx, dPx);

  // 依據類型繪製建築圖例特徵線
  ctx.strokeStyle = isSelected ? '#c7d2fe' : '#94a3b8';
  ctx.lineWidth = 1;
  switch (item.type) {
    case 'sofa-3':
    case 'armchair': {
      // 靠背線與左右扶手
      ctx.strokeRect(-wPx / 2, -dPx / 2, wPx, dPx * 0.24);
      ctx.strokeRect(-wPx / 2, -dPx / 2, wPx * 0.14, dPx);
      ctx.strokeRect(wPx / 2 - wPx * 0.14, -dPx / 2, wPx * 0.14, dPx);
      break;
    }
    case 'double-bed':
    case 'single-bed': {
      // 床頭板與枕頭
      ctx.strokeRect(-wPx / 2, -dPx / 2, wPx, dPx * 0.1);
      const pillows = item.type === 'double-bed' ? 2 : 1;
      const pw = wPx * 0.34;
      const pd = dPx * 0.18;
      if (pillows === 2) {
        ctx.strokeRect(-wPx * 0.42, -dPx / 2 + dPx * 0.14, pw, pd);
        ctx.strokeRect(wPx * 0.08, -dPx / 2 + dPx * 0.14, pw, pd);
      } else {
        ctx.strokeRect(-pw / 2, -dPx / 2 + dPx * 0.14, pw, pd);
      }
      // 被線
      ctx.beginPath();
      ctx.moveTo(-wPx / 2, -dPx * 0.05);
      ctx.lineTo(wPx / 2, -dPx * 0.05);
      ctx.stroke();
      break;
    }
    case 'dining-set': {
      ctx.strokeRect(-wPx * 0.36, -dPx * 0.28, wPx * 0.72, dPx * 0.56);
      break;
    }
    case 'toilet': {
      ctx.strokeRect(-wPx / 2, -dPx / 2, wPx, dPx * 0.3);
      ctx.beginPath();
      ctx.ellipse(0, dPx * 0.14, wPx * 0.36, dPx * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'bathtub': {
      ctx.strokeRect(
        -wPx / 2 + 4,
        -dPx / 2 + 4,
        Math.max(4, wPx - 8),
        Math.max(4, dPx - 8)
      );
      break;
    }
    case 'kitchen-counter':
    case 'vanity': {
      // 水槽示意
      ctx.strokeRect(-wPx * 0.3, -dPx * 0.28, wPx * 0.32, dPx * 0.56);
      break;
    }
    default:
      break;
  }

  // 名稱標註
  if (wPx >= 26) {
    ctx.fillStyle = isSelected ? '#e0e7ff' : '#cbd5e1';
    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.name, 0, 0, Math.max(16, wPx - 6));
  }

  ctx.restore();
}
