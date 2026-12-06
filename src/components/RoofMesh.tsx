import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { FloorLevel, Shape2DItem } from '../types/scene';
import {
  findMaterialPreset,
  getScaledTexturePair,
} from '../utils/proceduralMaterials';

interface RoofMeshProps {
  floor: FloorLevel;
  floorShapes: Shape2DItem[];
}

/** 計算樓層牆體包圍盒（若無牆體則回傳預設 6m x 6m 範圍） */
function computeWallBounds(floorShapes: Shape2DItem[]) {
  const wallPts = floorShapes
    .filter((s) => s.isWall)
    .flatMap((s) => s.points);
  if (wallPts.length < 2) {
    return { minX: -3, maxX: 3, minZ: -3, maxZ: 3 };
  }
  return {
    minX: Math.min(...wallPts.map((p) => p.x)),
    maxX: Math.max(...wallPts.map((p) => p.x)),
    minZ: Math.min(...wallPts.map((p) => p.y)),
    maxZ: Math.max(...wallPts.map((p) => p.y)),
  };
}

/** 建構封閉四坡屋頂（Hip Roof）BufferGeometry（non-indexed 以確保每個面法線銳利正確） */
function createHipRoofGeometry(
  w: number,
  d: number,
  rise: number,
  thickness: number
): THREE.BufferGeometry {
  const hw = w / 2;
  const hd = d / 2;
  // 屋脊沿較長軸延伸
  const alongX = w >= d;
  const ridgeHalf = alongX
    ? Math.max(0.05, hw - hd)
    : Math.max(0.05, hd - hw);

  const b0 = new THREE.Vector3(-hw, 0, hd);
  const b1 = new THREE.Vector3(hw, 0, hd);
  const b2 = new THREE.Vector3(hw, 0, -hd);
  const b3 = new THREE.Vector3(-hw, 0, -hd);

  const r0 = alongX
    ? new THREE.Vector3(-ridgeHalf, rise, 0)
    : new THREE.Vector3(0, rise, ridgeHalf);
  const r1 = alongX
    ? new THREE.Vector3(ridgeHalf, rise, 0)
    : new THREE.Vector3(0, rise, -ridgeHalf);

  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uvs.push(a.x * 0.5, a.z * 0.5, b.x * 0.5, b.z * 0.5, c.x * 0.5, c.z * 0.5);
  };

  if (alongX) {
    // 前坡 (+Z)
    pushTri(b0, b1, r1);
    pushTri(b0, r1, r0);
    // 後坡 (-Z)
    pushTri(b2, b3, r0);
    pushTri(b2, r0, r1);
    // 左坡 (-X)
    pushTri(b3, b0, r0);
    // 右坡 (+X)
    pushTri(b1, b2, r1);
  } else {
    // 左坡 (-X)
    pushTri(b3, b0, r0);
    pushTri(b3, r0, r1);
    // 右坡 (+X)
    pushTri(b1, b2, r1);
    pushTri(b1, r1, r0);
    // 前坡 (+Z)
    pushTri(b0, b1, r0);
    // 後坡 (-Z)
    pushTri(b2, b3, r1);
  }

  // 底面封閉
  pushTri(b0, b3, b2);
  pushTri(b0, b2, b1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.translate(0, thickness, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 樓層屋頂生成器（平屋頂 / 雙坡 / 四坡 / 單坡）
 * 統一置於 <group name="export-root"> 內部，使用程式化 MeshStandardMaterial
 */
export const RoofMesh: React.FC<RoofMeshProps> = ({ floor, floorShapes }) => {
  const { roof } = floor;
  const bounds = useMemo(() => computeWallBounds(floorShapes), [floorShapes]);

  const baseW = bounds.maxX - bounds.minX;
  const baseD = bounds.maxZ - bounds.minZ;
  const overhang = roof.overhangCm / 100;
  const thick = Math.max(0.05, roof.thicknessCm / 100);
  const w = baseW + overhang * 2;
  const d = baseD + overhang * 2;
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;
  const topY = floor.floorHeightCm / 100;

  const pitchRad = (Math.max(1, roof.pitchAngle) * Math.PI) / 180;
  const preset = findMaterialPreset(roof.materialId);
  const texPair = useMemo(
    () => getScaledTexturePair(roof.materialId, roof.uvScale),
    [roof.materialId, roof.uvScale]
  );

  // 雙坡山牆三角幾何（支援 X 軸 / Z 軸屋脊方向）
  const ridgeAlongZ = (roof.ridgeAxis ?? 'x') === 'z';
  const gableSpan = ridgeAlongZ ? baseW : baseD;
  const gableLen = ridgeAlongZ ? baseD : baseW;

  const gableWallGeo = useMemo(() => {
    if (roof.type !== 'gable' && roof.type !== 'pitched-tile') return null;
    const rise = (gableSpan / 2) * Math.tan(pitchRad);
    const shape = new THREE.Shape();
    shape.moveTo(-gableSpan / 2, 0);
    shape.lineTo(gableSpan / 2, 0);
    shape.lineTo(0, rise);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: gableLen,
      bevelEnabled: false,
    });
    geo.translate(0, 0, -gableLen / 2);
    return geo;
  }, [roof.type, gableSpan, gableLen, pitchRad]);

  // 四坡幾何
  const hipGeo = useMemo(() => {
    if (roof.type !== 'hip') return null;
    const span = Math.min(w, d);
    const rise = Math.max(0.15, (span / 2) * Math.tan(pitchRad));
    return createHipRoofGeometry(w, d, rise, thick * 0.4);
  }, [roof.type, w, d, pitchRad, thick]);

  useEffect(() => {
    return () => {
      gableWallGeo?.dispose();
      hipGeo?.dispose();
    };
  }, [gableWallGeo, hipGeo]);

  if (!roof.enabled) return null;

  const matProps = {
    color: roof.tintColor,
    map: texPair.map,
    bumpMap: texPair.bumpMap,
    bumpScale: preset.bumpScale,
    roughness: roof.roughness,
    metalness: preset.metalness,
  };

  // 1. 平屋頂（含周邊矮女兒牆與內層防水隔熱層）
  if (roof.type === 'flat') {
    const parapetH = 0.45;
    const parapetT = 0.14;
    const innerW = Math.max(0.4, w - parapetT * 2.1);
    const innerD = Math.max(0.4, d - parapetT * 2.1);
    return (
      <group position={[cx, topY, cz]} name={`${floor.name}-平屋頂`}>
        <mesh position={[0, thick / 2, 0]} castShadow receiveShadow name="屋頂平版">
          <boxGeometry args={[w, thick, d]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        {/* 防水隔熱層 */}
        <mesh position={[0, thick + 0.015, 0]} receiveShadow name="防水隔熱層">
          <boxGeometry args={[innerW, 0.03, innerD]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.92} metalness={0.02} />
        </mesh>
        {/* 四周女兒牆 */}
        <mesh position={[0, thick + parapetH / 2, d / 2 - parapetT / 2]} castShadow receiveShadow>
          <boxGeometry args={[w, parapetH, parapetT]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        <mesh position={[0, thick + parapetH / 2, -d / 2 + parapetT / 2]} castShadow receiveShadow>
          <boxGeometry args={[w, parapetH, parapetT]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        <mesh position={[-w / 2 + parapetT / 2, thick + parapetH / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[parapetT, parapetH, d - parapetT * 2]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        <mesh position={[w / 2 - parapetT / 2, thick + parapetH / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[parapetT, parapetH, d - parapetT * 2]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
      </group>
    );
  }

  // 2. 雙坡人字斜屋頂 (Gable，支援切換屋脊方向 X / Z 軸)
  if (roof.type === 'gable') {
    const spanW = ridgeAlongZ ? w : d;
    const lenD = ridgeAlongZ ? d : w;
    const halfSpan = spanW / 2;
    const slopeLen = halfSpan / Math.cos(pitchRad);
    const rise = halfSpan * Math.tan(pitchRad);

    return (
      <group
        position={[cx, topY, cz]}
        rotation={[0, ridgeAlongZ ? 0 : Math.PI / 2, 0]}
        name={`${floor.name}-雙坡屋頂`}
      >
        {gableWallGeo && (
          <mesh geometry={gableWallGeo} castShadow receiveShadow name="山牆結構">
            <meshStandardMaterial color="#e2e8f0" roughness={0.88} metalness={0.0} />
          </mesh>
        )}
        {/* 左斜坡 */}
        <mesh
          position={[-halfSpan / 2, rise / 2 + thick / 2, 0]}
          rotation={[0, 0, pitchRad]}
          castShadow
          receiveShadow
          name="左斜坡面"
        >
          <boxGeometry args={[slopeLen + 0.04, thick, lenD]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        {/* 右斜坡 */}
        <mesh
          position={[halfSpan / 2, rise / 2 + thick / 2, 0]}
          rotation={[0, 0, -pitchRad]}
          castShadow
          receiveShadow
          name="右斜坡面"
        >
          <boxGeometry args={[slopeLen + 0.04, thick, lenD]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
      </group>
    );
  }

  // 3. 四坡歇山屋頂 (Hip)
  if (roof.type === 'hip' && hipGeo) {
    return (
      <group position={[cx, topY, cz]} name={`${floor.name}-四坡屋頂`}>
        <mesh position={[0, thick * 0.2, 0]} castShadow receiveShadow name="屋簷底板">
          <boxGeometry args={[w, thick * 0.4, d]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
        <mesh geometry={hipGeo} castShadow receiveShadow name="四坡屋面">
          <meshStandardMaterial {...matProps} />
        </mesh>
      </group>
    );
  }

  // 4. 單坡現代屋頂 (Shed，支援 4 個傾斜方向)
  if (roof.type === 'shed') {
    const dir = roof.shedDirection ?? 'south';
    const rotY =
      dir === 'south'
        ? 0
        : dir === 'north'
          ? Math.PI
          : dir === 'east'
            ? Math.PI / 2
            : -Math.PI / 2;
    const spanW = dir === 'east' || dir === 'west' ? d : w;
    const spanD = dir === 'east' || dir === 'west' ? w : d;
    const slopeLen = spanD / Math.cos(pitchRad);
    const rise = spanD * Math.tan(pitchRad);
    return (
      <group
        position={[cx, topY, cz]}
        rotation={[0, rotY, 0]}
        name={`${floor.name}-單坡屋頂`}
      >
        <mesh
          position={[0, rise / 2 + thick / 2, 0]}
          rotation={[pitchRad, 0, 0]}
          castShadow
          receiveShadow
          name="單坡屋面"
        >
          <boxGeometry args={[spanW, thick, slopeLen]} />
          <meshStandardMaterial {...matProps} />
        </mesh>
      </group>
    );
  }

  // 5. 中式 / 日式傳統斜瓦屋頂（Pitched Tile，含飛簷起翹、瓦楞與中脊）
  const spanW = ridgeAlongZ ? w : d;
  const lenD = ridgeAlongZ ? d : w;
  const halfSpan = spanW / 2;
  const slopeLen = halfSpan / Math.cos(pitchRad);
  const rise = halfSpan * Math.tan(pitchRad);
  const ribCount = Math.max(4, Math.floor(lenD / 0.36));
  const ribOffsets = Array.from({ length: ribCount }, (_, i) => {
    const t = ribCount === 1 ? 0 : i / (ribCount - 1) - 0.5;
    return t * (lenD - 0.14);
  });

  return (
    <group
      position={[cx, topY, cz]}
      rotation={[0, ridgeAlongZ ? 0 : Math.PI / 2, 0]}
      name={`${floor.name}-傳統斜瓦屋頂`}
    >
      {gableWallGeo && (
        <mesh geometry={gableWallGeo} castShadow receiveShadow name="傳統山牆">
          <meshStandardMaterial color="#e2e8f0" roughness={0.88} metalness={0.0} />
        </mesh>
      )}
      {/* 左斜坡 */}
      <mesh
        position={[-halfSpan / 2, rise / 2 + thick / 2, 0]}
        rotation={[0, 0, pitchRad]}
        castShadow
        receiveShadow
        name="左斜瓦屋面"
      >
        <boxGeometry args={[slopeLen + 0.06, thick, lenD]} />
        <meshStandardMaterial {...matProps} />
      </mesh>
      {/* 右斜坡 */}
      <mesh
        position={[halfSpan / 2, rise / 2 + thick / 2, 0]}
        rotation={[0, 0, -pitchRad]}
        castShadow
        receiveShadow
        name="右斜瓦屋面"
      >
        <boxGeometry args={[slopeLen + 0.06, thick, lenD]} />
        <meshStandardMaterial {...matProps} />
      </mesh>
      {/* 起翹飛簷（左右屋簷翼角） */}
      <mesh
        position={[-halfSpan - 0.14, 0.06, 0]}
        rotation={[0, 0, -0.22]}
        castShadow
        receiveShadow
        name="左起翹屋簷"
      >
        <boxGeometry args={[0.36, thick * 0.72, lenD + 0.12]} />
        <meshStandardMaterial {...matProps} />
      </mesh>
      <mesh
        position={[halfSpan + 0.14, 0.06, 0]}
        rotation={[0, 0, 0.22]}
        castShadow
        receiveShadow
        name="右起翹屋簷"
      >
        <boxGeometry args={[0.36, thick * 0.72, lenD + 0.12]} />
        <meshStandardMaterial {...matProps} />
      </mesh>
      {/* 立體瓦楞條紋（避免 Z-fighting，略微凸出屋面） */}
      {ribOffsets.map((zOff, idx) => (
        <React.Fragment key={idx}>
          <mesh
            position={[-halfSpan / 2, rise / 2 + thick + 0.015, zOff]}
            rotation={[0, 0, pitchRad]}
            castShadow
          >
            <boxGeometry args={[slopeLen + 0.04, 0.032, 0.055]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
          <mesh
            position={[halfSpan / 2, rise / 2 + thick + 0.015, zOff]}
            rotation={[0, 0, -pitchRad]}
            castShadow
          >
            <boxGeometry args={[slopeLen + 0.04, 0.032, 0.055]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
        </React.Fragment>
      ))}
      {/* 屋頂正脊與兩端翹脊飾塊 */}
      <mesh position={[0, rise + thick + 0.07, 0]} castShadow receiveShadow name="正脊">
        <boxGeometry args={[0.18, 0.14, lenD + 0.16]} />
        <meshStandardMaterial {...matProps} />
      </mesh>
      <mesh position={[0, rise + thick + 0.16, lenD / 2 + 0.04]} castShadow name="正脊前端飾">
        <boxGeometry args={[0.2, 0.12, 0.14]} />
        <meshStandardMaterial {...matProps} />
      </mesh>
      <mesh position={[0, rise + thick + 0.16, -lenD / 2 - 0.04]} castShadow name="正脊後端飾">
        <boxGeometry args={[0.2, 0.12, 0.14]} />
        <meshStandardMaterial {...matProps} />
      </mesh>
    </group>
  );
};
