export interface PendingMaterialPaint {
  color?: string;
  materialId?: string;
  roughness?: number;
  metalness?: number;
  bumpScale?: number;
  materialKind?: 'standard' | 'physical';
  label: string;
}

function svgToCursor(svg: string, hotX = 4, hotY = 4): string {
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") ${hotX} ${hotY}, crosshair`;
}

/** 產生油漆刷游標（刷頭帶上所選顏色） */
export function getPaintBrushCursor(colorHex?: string): string {
  const tip = colorHex && /^#[0-9a-fA-F]{3,8}$/.test(colorHex) ? colorHex : '#38bdf8';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
    <path d="M5 23c1.5 0 3.2-.8 4.1-2.2l1.2-1.8-3.3-3.3-1.8 1.2C3.8 17.8 3 19.5 3 21c0 .8-.5 1.5-1 2 1 .2 2 .2 3 0z" fill="${tip}" stroke="#0f172a" stroke-width="1.4"/>
    <path d="M10.3 19L23.5 5.8a1.8 1.8 0 0 0-2.5-2.5L7.8 16.5l2.5 2.5z" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.4"/>
  </svg>`;
  return svgToCursor(svg, 4, 22);
}

/** 產生門窗放置游標 */
export function getOpeningCursor(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26">
    <rect x="4" y="3" width="18" height="20" rx="2" fill="#fef3c7" stroke="#b45309" stroke-width="1.8"/>
    <path d="M9 3v20M14 13h2" stroke="#b45309" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`;
  return svgToCursor(svg, 13, 13);
}

/** 產生電梯／樓梯放置游標 */
export function getCirculationCursor(isElevator: boolean): string {
  const svg = isElevator
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26">
        <rect x="4" y="3" width="18" height="20" rx="2" fill="#e0f2fe" stroke="#0369a1" stroke-width="1.8"/>
        <path d="M13 6v14M9.5 9.5L13 6l3.5 3.5M9.5 16.5L13 20l3.5-3.5" stroke="#0369a1" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      </svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26">
        <path d="M4 21h5v-5h5v-5h5V6h3v15H4z" fill="#e0f2fe" stroke="#0369a1" stroke-width="1.7" stroke-linejoin="round"/>
      </svg>`;
  return svgToCursor(svg, 13, 13);
}

/** 產生家具設備放置游標 */
export function getFurnitureCursor(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26">
    <path d="M6 12V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v5M4 12h18v6H4v-6zm2 6v3m14-3v3" fill="#dcfce7" stroke="#15803d" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
  return svgToCursor(svg, 13, 13);
}
