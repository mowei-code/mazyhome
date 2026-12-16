import * as THREE from 'three';

export type ArchSurfaceCategory = 'floor' | 'ceiling' | 'roof' | 'wall' | 'metal' | 'fabric';

export interface ProceduralMaterialPreset {
  id: string;
  category: ArchSurfaceCategory;
  label: string;
  baseColor: string;
  defaultRoughness: number;
  metalness: number;
  bumpScale: number;
}

export const FLOOR_MATERIALS: ProceduralMaterialPreset[] = [
  {
    id: 'oak-wood',
    category: 'floor',
    label: '溫潤原木地板',
    baseColor: '#c28f5c',
    defaultRoughness: 0.62,
    metalness: 0.04,
    bumpScale: 0.018,
  },
  {
    id: 'marble-tile',
    category: 'floor',
    label: '拋光大理石磚',
    baseColor: '#e8eaed',
    defaultRoughness: 0.22,
    metalness: 0.05,
    bumpScale: 0.012,
  },
  {
    id: 'matte-concrete',
    category: 'floor',
    label: '霧面清水模',
    baseColor: '#9aa3ad',
    defaultRoughness: 0.88,
    metalness: 0.03,
    bumpScale: 0.022,
  },
  {
    id: 'hex-mosaic',
    category: 'floor',
    label: '復古六角花磚',
    baseColor: '#cbd5e1',
    defaultRoughness: 0.45,
    metalness: 0.04,
    bumpScale: 0.025,
  },
  {
    id: 'deck-wood',
    category: 'floor',
    label: '戶外防腐木甲板',
    baseColor: '#7c5338',
    defaultRoughness: 0.78,
    metalness: 0.03,
    bumpScale: 0.03,
  },
  {
    id: 'walnut-wood',
    category: 'floor',
    label: '深胡桃木',
    baseColor: '#5c3a24',
    defaultRoughness: 0.52,
    metalness: 0.05,
    bumpScale: 0.02,
  },
  {
    id: 'herringbone-wood',
    category: 'floor',
    label: '人字拼木紋',
    baseColor: '#b98552',
    defaultRoughness: 0.56,
    metalness: 0.04,
    bumpScale: 0.022,
  },
  {
    id: 'black-marble',
    category: 'floor',
    label: '黑金花大理石',
    baseColor: '#1e242b',
    defaultRoughness: 0.16,
    metalness: 0.08,
    bumpScale: 0.012,
  },
  {
    id: 'terrazzo',
    category: 'floor',
    label: '水磨石 Terrazzo',
    baseColor: '#e2ded5',
    defaultRoughness: 0.36,
    metalness: 0.04,
    bumpScale: 0.014,
  },
  {
    id: 'slate-stone',
    category: 'floor',
    label: '深灰板岩',
    baseColor: '#475569',
    defaultRoughness: 0.84,
    metalness: 0.05,
    bumpScale: 0.035,
  },
];

export const CEILING_MATERIALS: ProceduralMaterialPreset[] = [
  {
    id: 'white-latex',
    category: 'ceiling',
    label: '純白平光乳膠漆',
    baseColor: '#f8fafc',
    defaultRoughness: 0.9,
    metalness: 0.0,
    bumpScale: 0.005,
  },
  {
    id: 'warm-gypsum',
    category: 'ceiling',
    label: '暖白石膏板',
    baseColor: '#f5efe6',
    defaultRoughness: 0.86,
    metalness: 0.0,
    bumpScale: 0.01,
  },
  {
    id: 'wood-grille',
    category: 'ceiling',
    label: '木格柵造型天花',
    baseColor: '#a47148',
    defaultRoughness: 0.68,
    metalness: 0.04,
    bumpScale: 0.04,
  },
  {
    id: 'industrial-dark',
    category: 'ceiling',
    label: '工業風深灰裸頂',
    baseColor: '#475569',
    defaultRoughness: 0.85,
    metalness: 0.12,
    bumpScale: 0.02,
  },
];

export const ROOF_MATERIALS: ProceduralMaterialPreset[] = [
  {
    id: 'asphalt-shingle',
    category: 'roof',
    label: '深灰文化瓦/瀝青瓦',
    baseColor: '#3f4756',
    defaultRoughness: 0.86,
    metalness: 0.05,
    bumpScale: 0.035,
  },
  {
    id: 'red-terracotta',
    category: 'roof',
    label: '紅陶傳統瓦片',
    baseColor: '#b4533c',
    defaultRoughness: 0.76,
    metalness: 0.04,
    bumpScale: 0.04,
  },
  {
    id: 'metal-corrugated',
    category: 'roof',
    label: '現代金屬鋁鋅浪板',
    baseColor: '#64748b',
    defaultRoughness: 0.35,
    metalness: 0.78,
    bumpScale: 0.035,
  },
  {
    id: 'waterproof-concrete',
    category: 'roof',
    label: '防水隔熱淺灰混凝土',
    baseColor: '#cbd5e1',
    defaultRoughness: 0.9,
    metalness: 0.02,
    bumpScale: 0.018,
  },
];

export const WALL_TEXTURE_MATERIALS: ProceduralMaterialPreset[] = [
  {
    id: 'wall-white-paint',
    category: 'wall',
    label: '純白乳膠漆',
    baseColor: '#f1f5f9',
    defaultRoughness: 0.88,
    metalness: 0.0,
    bumpScale: 0.005,
  },
  {
    id: 'wall-concrete',
    category: 'wall',
    label: '清水模灰',
    baseColor: '#94a3b8',
    defaultRoughness: 0.92,
    metalness: 0.05,
    bumpScale: 0.022,
  },
  {
    id: 'wall-red-brick',
    category: 'wall',
    label: '經典紅磚牆',
    baseColor: '#b84a39',
    defaultRoughness: 0.9,
    metalness: 0.02,
    bumpScale: 0.045,
  },
  {
    id: 'wall-culture-brick',
    category: 'wall',
    label: '淺灰文化磚',
    baseColor: '#cbd5e1',
    defaultRoughness: 0.88,
    metalness: 0.02,
    bumpScale: 0.042,
  },
  {
    id: 'wall-wood-partition',
    category: 'wall',
    label: '木質隔間',
    baseColor: '#b47b48',
    defaultRoughness: 0.75,
    metalness: 0.04,
    bumpScale: 0.028,
  },
  {
    id: 'wall-metal-brushed',
    category: 'wall',
    label: '拉絲金屬板',
    baseColor: '#94a3b8',
    defaultRoughness: 0.3,
    metalness: 0.82,
    bumpScale: 0.018,
  },
  {
    id: 'wall-metal-dark',
    category: 'wall',
    label: '黑鐵金屬牆',
    baseColor: '#334155',
    defaultRoughness: 0.42,
    metalness: 0.78,
    bumpScale: 0.02,
  },
  {
    id: 'wall-glass-curtain',
    category: 'wall',
    label: '玻璃帷幕牆',
    baseColor: '#bae6fd',
    defaultRoughness: 0.08,
    metalness: 0.12,
    bumpScale: 0.008,
  },
  {
    id: 'plaster-beige',
    category: 'wall',
    label: '暖杏藝術漆',
    baseColor: '#dfd3c3',
    defaultRoughness: 0.85,
    metalness: 0.01,
    bumpScale: 0.018,
  },
  {
    id: 'brushed-brass',
    category: 'metal',
    label: '拉絲香檳金',
    baseColor: '#c9a66b',
    defaultRoughness: 0.26,
    metalness: 0.88,
    bumpScale: 0.012,
  },
  {
    id: 'linen-fabric',
    category: 'fabric',
    label: '亞麻織布',
    baseColor: '#d6cfc2',
    defaultRoughness: 0.94,
    metalness: 0.0,
    bumpScale: 0.028,
  },
  {
    id: 'velvet-navy',
    category: 'fabric',
    label: '絲絨深藍',
    baseColor: '#1e3a5f',
    defaultRoughness: 0.88,
    metalness: 0.04,
    bumpScale: 0.02,
  },
  {
    id: 'frosted-glass',
    category: 'wall',
    label: '長虹磨砂玻璃',
    baseColor: '#dbeafe',
    defaultRoughness: 0.34,
    metalness: 0.08,
    bumpScale: 0.032,
  },
];

export const ALL_ARCH_MATERIALS: ProceduralMaterialPreset[] = [
  ...FLOOR_MATERIALS,
  ...CEILING_MATERIALS,
  ...ROOF_MATERIALS,
  ...WALL_TEXTURE_MATERIALS,
];

export function findMaterialPreset(id: string): ProceduralMaterialPreset {
  return (
    ALL_ARCH_MATERIALS.find((m) => m.id === id) ?? FLOOR_MATERIALS[0]
  );
}

interface TexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const baseTextureCache = new Map<string, TexturePair>();

/** 建立 512x512 Canvas 繪製高精細程式化無縫紋理與凹凸貼圖 */
function generateBaseTexturePair(presetId: string): TexturePair {
  const cached = baseTextureCache.get(presetId);
  if (cached) return cached;

  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const preset = findMaterialPreset(presetId);
  cctx.fillStyle = preset.baseColor;
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  if (presetId === 'oak-wood' || presetId === 'deck-wood' || presetId === 'walnut-wood') {
    const planks = presetId === 'deck-wood' ? 6 : 4;
    const plankH = size / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * plankH;
      const shade = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
      cctx.fillStyle = shade;
      cctx.fillRect(0, y, size, plankH);

      // 木紋細線
      cctx.strokeStyle = 'rgba(0,0,0,0.08)';
      cctx.lineWidth = 1;
      for (let g = 0; g < 6; g++) {
        const gy = y + ((g + 0.5) / 6) * plankH;
        cctx.beginPath();
        cctx.moveTo(0, gy);
        cctx.bezierCurveTo(size * 0.33, gy + 2, size * 0.66, gy - 2, size, gy);
        cctx.stroke();
      }

      // 拼縫溝槽
      cctx.fillStyle = 'rgba(0,0,0,0.28)';
      cctx.fillRect(0, y, size, 2);
      bctx.fillStyle = '#202020';
      bctx.fillRect(0, y, size, 3);

      const jointX = ((i * 97) % (size - 40)) + 20;
      cctx.fillRect(jointX, y, 2, plankH);
      bctx.fillRect(jointX, y, 3, plankH);
    }
  } else if (presetId === 'marble-tile') {
    const tiles = 2;
    const tileS = size / tiles;
    // 大理石脈絡
    cctx.strokeStyle = 'rgba(148,163,184,0.32)';
    cctx.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      cctx.beginPath();
      cctx.moveTo((i * 45) % size, 0);
      cctx.bezierCurveTo(
        ((i * 75) % size) + 20,
        size * 0.4,
        ((i * 110) % size) - 20,
        size * 0.7,
        (i * 60 + 40) % size,
        size
      );
      cctx.stroke();
    }
    // 磁磚縫
    cctx.strokeStyle = 'rgba(100,116,139,0.45)';
    cctx.lineWidth = 2;
    bctx.strokeStyle = '#303030';
    bctx.lineWidth = 2;
    for (let i = 0; i < tiles; i++) {
      const p = i * tileS;
      cctx.strokeRect(p, 0, tileS, size);
      cctx.strokeRect(0, p, size, tileS);
      bctx.strokeRect(p, 0, tileS, size);
      bctx.strokeRect(0, p, size, tileS);
    }
  } else if (
    presetId === 'matte-concrete' ||
    presetId === 'industrial-dark' ||
    presetId === 'waterproof-concrete'
  ) {
    // 細緻混凝土顆粒與模孔
    for (let i = 0; i < 600; i++) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      const alpha = (i % 5) * 0.02 + 0.02;
      cctx.fillStyle = i % 2 === 0 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`;
      cctx.fillRect(x, y, 2, 2);
      bctx.fillStyle = i % 2 === 0 ? '#686868' : '#969696';
      bctx.fillRect(x, y, 2, 2);
    }
    // 清水模對拉螺桿孔
    cctx.fillStyle = 'rgba(0,0,0,0.22)';
    bctx.fillStyle = '#383838';
    [64, 192].forEach((px) => {
      [64, 192].forEach((py) => {
        cctx.beginPath();
        cctx.arc(px, py, 3.5, 0, Math.PI * 2);
        cctx.fill();
        bctx.beginPath();
        bctx.arc(px, py, 3.5, 0, Math.PI * 2);
        bctx.fill();
      });
    });
  } else if (presetId === 'hex-mosaic') {
    const r = 24;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);
    const colors = ['#e2e8f0', '#94a3b8', '#cbd5e1', '#64748b'];
    let idx = 0;
    for (let col = -1; col < size / dx + 2; col++) {
      for (let row = -1; row < size / dy + 2; row++) {
        const cx = col * dx;
        const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
        cctx.beginPath();
        bctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const vx = cx + Math.cos(a) * (r - 1.5);
          const vy = cy + Math.sin(a) * (r - 1.5);
          if (k === 0) {
            cctx.moveTo(vx, vy);
            bctx.moveTo(vx, vy);
          } else {
            cctx.lineTo(vx, vy);
            bctx.lineTo(vx, vy);
          }
        }
        cctx.closePath();
        bctx.closePath();
        cctx.fillStyle = colors[idx % colors.length];
        cctx.fill();
        cctx.strokeStyle = '#334155';
        cctx.lineWidth = 2;
        cctx.stroke();

        bctx.fillStyle = '#a0a0a0';
        bctx.fill();
        bctx.strokeStyle = '#282828';
        bctx.lineWidth = 2;
        bctx.stroke();
        idx++;
      }
    }
  } else if (presetId === 'wood-grille' || presetId === 'metal-corrugated') {
    const strips = 8;
    const sw = size / strips;
    for (let i = 0; i < strips; i++) {
      const x = i * sw;
      cctx.fillStyle = 'rgba(0,0,0,0.32)';
      cctx.fillRect(x, 0, sw * 0.25, size);
      cctx.fillStyle = 'rgba(255,255,255,0.08)';
      cctx.fillRect(x + sw * 0.25, 0, sw * 0.2, size);

      bctx.fillStyle = '#303030';
      bctx.fillRect(x, 0, sw * 0.28, size);
      bctx.fillStyle = '#c0c0c0';
      bctx.fillRect(x + sw * 0.28, 0, sw * 0.72, size);
    }
  } else if (presetId === 'asphalt-shingle' || presetId === 'red-terracotta') {
    const rows = 6;
    const cols = 4;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const offsetX = r % 2 === 0 ? 0 : cw / 2;
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + offsetX;
        cctx.fillStyle =
          (r + c) % 2 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
        cctx.fillRect(x, y, cw, rh);
        cctx.strokeStyle = 'rgba(0,0,0,0.32)';
        cctx.lineWidth = 2;
        cctx.strokeRect(x, y, cw, rh);

        bctx.fillStyle = '#989898';
        bctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
        bctx.strokeStyle = '#252525';
        bctx.lineWidth = 3;
        bctx.strokeRect(x, y, cw, rh);
      }
    }
  } else if (presetId === 'warm-gypsum' || presetId === 'white-latex' || presetId === 'wall-white-paint') {
    // 微細石膏與乳膠漆質感
    for (let i = 0; i < 200; i++) {
      const x = (i * 89) % size;
      const y = (i * 151) % size;
      cctx.fillStyle = 'rgba(0,0,0,0.015)';
      cctx.fillRect(x, y, 2, 2);
      bctx.fillStyle = '#7c7c7c';
      bctx.fillRect(x, y, 2, 2);
    }
  } else if (presetId === 'wall-concrete') {
    for (let i = 0; i < 500; i++) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      cctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)';
      cctx.fillRect(x, y, 2, 2);
      bctx.fillStyle = i % 2 === 0 ? '#6a6a6a' : '#949494';
      bctx.fillRect(x, y, 2, 2);
    }
    cctx.fillStyle = 'rgba(0,0,0,0.2)';
    bctx.fillStyle = '#383838';
    [64, 192].forEach((px) => {
      [64, 192].forEach((py) => {
        cctx.beginPath();
        cctx.arc(px, py, 3.5, 0, Math.PI * 2);
        cctx.fill();
        bctx.beginPath();
        bctx.arc(px, py, 3.5, 0, Math.PI * 2);
        bctx.fill();
      });
    });
  } else if (presetId === 'wall-red-brick' || presetId === 'wall-culture-brick') {
    // 經典交錯砌磚紋理 + 灰漿勾縫
    const rows = 8;
    const cols = 4;
    const rh = size / rows;
    const cw = size / cols;
    const mortarColor = presetId === 'wall-red-brick' ? '#cbd5e1' : '#94a3b8';
    cctx.fillStyle = mortarColor;
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#242424';
    bctx.fillRect(0, 0, size, size);

    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : cw / 2;
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + offset;
        const y = r * rh;
        const tone = ((r * 7 + c * 13) % 5) - 2;
        if (presetId === 'wall-red-brick') {
          const red = Math.min(220, Math.max(145, 180 + tone * 8));
          const green = Math.min(100, Math.max(58, 74 + tone * 4));
          cctx.fillStyle = `rgb(${red}, ${green}, 54)`;
        } else {
          const v = Math.min(230, Math.max(175, 204 + tone * 7));
          cctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 5})`;
        }
        cctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);
        bctx.fillStyle = '#b8b8b8';
        bctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);
      }
    }
  } else if (presetId === 'wall-wood-partition') {
    const slats = 8;
    const sw = size / slats;
    for (let i = 0; i < slats; i++) {
      const x = i * sw;
      cctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
      cctx.fillRect(x, 0, sw, size);
      cctx.fillStyle = 'rgba(0,0,0,0.25)';
      cctx.fillRect(x, 0, 2, size);
      bctx.fillStyle = '#2c2c2c';
      bctx.fillRect(x, 0, 3, size);
    }
  } else if (presetId === 'wall-metal-brushed' || presetId === 'wall-metal-dark') {
    // 純淨金屬拉絲紋理（無分格格線）
    for (let y = 0; y < size; y += 2) {
      const a = ((y * 17) % 10) * 0.008;
      cctx.fillStyle = y % 4 === 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      cctx.fillRect(0, y, size, 1);
      bctx.fillStyle = y % 4 === 0 ? '#8c8c8c' : '#747474';
      bctx.fillRect(0, y, size, 1);
    }
  } else if (presetId === 'wall-glass-curtain') {
    // 純淨無格線高透光淡青玻璃
    cctx.clearRect(0, 0, size, size);
    cctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
    cctx.fillRect(0, 0, size, size);
  } else if (presetId === 'herringbone-wood') {
    const step = 64;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const alt = ((x + y) / step) % 2 === 0;
        cctx.fillStyle = alt ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
        cctx.fillRect(x, y, step, step);
        cctx.strokeStyle = 'rgba(0,0,0,0.22)';
        cctx.lineWidth = 2;
        cctx.strokeRect(x, y, step, step);
        bctx.strokeStyle = '#303030';
        bctx.lineWidth = 2;
        bctx.strokeRect(x, y, step, step);
      }
    }
  } else if (presetId === 'black-marble') {
    cctx.strokeStyle = 'rgba(234, 179, 8, 0.48)';
    cctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      cctx.beginPath();
      cctx.moveTo((i * 71) % size, 0);
      cctx.bezierCurveTo(
        ((i * 93) % size) + 30,
        size * 0.35,
        ((i * 141) % size) - 30,
        size * 0.68,
        (i * 88 + 40) % size,
        size
      );
      cctx.stroke();
    }
  } else if (presetId === 'terrazzo') {
    const chipColors = ['#94a3b8', '#b45309', '#334155', '#cbd5e1', '#d97706'];
    for (let i = 0; i < 240; i++) {
      const cx = (i * 137) % size;
      const cy = (i * 223) % size;
      const r = 3 + (i % 7);
      cctx.fillStyle = chipColors[i % chipColors.length];
      cctx.beginPath();
      cctx.arc(cx, cy, r, 0, Math.PI * 2);
      cctx.fill();
      bctx.fillStyle = '#909090';
      bctx.beginPath();
      bctx.arc(cx, cy, r, 0, Math.PI * 2);
      bctx.fill();
    }
  } else if (presetId === 'slate-stone' || presetId === 'plaster-beige') {
    for (let i = 0; i < 420; i++) {
      const x = (i * 89) % size;
      const y = (i * 149) % size;
      const w = 16 + (i % 36);
      const h = 10 + (i % 24);
      cctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
      cctx.fillRect(x, y, w, h);
      bctx.fillStyle = i % 2 === 0 ? '#8c8c8c' : '#737373';
      bctx.fillRect(x, y, w, h);
    }
  } else if (presetId === 'brushed-brass') {
    for (let y = 0; y < size; y += 2) {
      const a = ((y * 19) % 10) * 0.012;
      cctx.fillStyle = y % 4 === 0 ? `rgba(255,248,220,${a})` : `rgba(80,50,10,${a})`;
      cctx.fillRect(0, y, size, 1);
      bctx.fillStyle = y % 4 === 0 ? '#8a8a8a' : '#747474';
      bctx.fillRect(0, y, size, 1);
    }
  } else if (presetId === 'linen-fabric' || presetId === 'velvet-navy') {
    for (let i = 0; i < size; i += 4) {
      cctx.fillStyle = i % 8 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
      cctx.fillRect(i, 0, 1, size);
      cctx.fillRect(0, i, size, 1);
      bctx.fillStyle = i % 8 === 0 ? '#929292' : '#6e6e6e';
      bctx.fillRect(i, 0, 1, size);
      bctx.fillRect(0, i, size, 1);
    }
  } else if (presetId === 'frosted-glass') {
    for (let x = 0; x < size; x += 16) {
      cctx.fillStyle = 'rgba(255,255,255,0.16)';
      cctx.fillRect(x, 0, 8, size);
      bctx.fillStyle = '#b0b0b0';
      bctx.fillRect(x, 0, 8, size);
      bctx.fillStyle = '#505050';
      bctx.fillRect(x + 8, 0, 8, size);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.needsUpdate = true;

  const pair = { map, bumpMap };
  baseTextureCache.set(presetId, pair);
  return pair;
}

/** 取得套用指定 UV 縮放密度的貼圖對（避免互相覆蓋 repeat） */
export function getScaledTexturePair(
  presetId: string,
  uvScale = 1
): TexturePair {
  const base = generateBaseTexturePair(presetId);
  const scale = Math.max(0.1, uvScale);
  if (Math.abs(scale - 1) < 0.01) {
    return base;
  }

  const map = base.map.clone();
  map.repeat.set(scale, scale);
  map.needsUpdate = true;

  const bumpMap = base.bumpMap.clone();
  bumpMap.repeat.set(scale, scale);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}
