declare module 'dxf-parser' {
  export interface DxfVertex {
    x: number;
    y: number;
    z?: number;
  }
  export interface DxfEntity {
    type: string;
    vertices?: DxfVertex[];
    center?: DxfVertex;
    radius?: number;
    startAngle?: number;
    endAngle?: number;
  }
  export interface DxfDocument {
    entities?: DxfEntity[];
  }
  export default class DxfParser {
    parseSync(dxfString: string): DxfDocument | null;
  }
}
