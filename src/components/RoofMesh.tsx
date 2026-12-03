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

  // 雙坡山牆三角幾何
  const gableWallGeo = useMemo(() => {
    if (roof.type !== 'gable') return null;
    const span = baseW;
    const rise = (span / 2) * Math.tan(pitchRad);
    const shape = new THREE.Shape();
    shape.moveTo(-span / 2, 0);
    shape.lineTo(span / 2, 0);
    shape.lineTo(0, rise);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: baseD,
      bevelEnabled: false,
    });
    geo.translate(0, 0, -baseD / 2);
    return geo;
  }, [roof.type, baseW, baseD, pitchRad]);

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

  // 1. 平屋頂（含周邊矮女兒牆）
  if (roof.type === 'flat') {
    const parapetH = 0.45;
    const parapetT = 0.14;
    return (
      <group position={[cx, topY, cz]} name={`${floor.name}-平屋頂`}>
        <mesh position={[0, thick / 2, 0]} castShadow receiveShadow name="屋頂平版">
          <boxGeometry args={[w, thick, d]} />
          <meshStandardMaterial {...matProps} />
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

  // 2. 雙坡人字斜屋頂 (Gable)
  if (roof.type === 'gable') {
    const halfSpan = w / 2;
    const slopeLen = halfSpan / Math.cos(pitchRad);
    const rise = (w / 2) * Math.tan(pitchRad);

    return (
      <group position={[cx, topY, cz]} name={`${floor.name}-雙坡屋頂`}>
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
          <boxGeometry args={[slopeLen + 0.04, thick, d]} />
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
          <boxGeometry args={[slopeLen + 0.04, thick, d]} />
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

  // 4. 單坡現代屋頂 (Shed)
  const slopeLen = d / Math.cos(pitchRad);
  const rise = d * Math.tan(pitchRad);
  return (
    <group position={[cx, topY, cz]} name={`${floor.name}-單坡屋頂`}>
      <mesh
        position={[0, rise / 2 + thick / 2, 0]}
        rotation={[pitchRad, 0, 0]}
        castShadow
        receiveShadow
        name="單坡屋面"
      >
        <boxGeometry args={[w, thick, slopeLen]} />
        <meshStandardMaterial {...matProps} />
      </mesh>
    </group>
  );
};
