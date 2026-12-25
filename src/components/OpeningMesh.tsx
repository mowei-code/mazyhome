import React from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import type { OpeningItem, Shape2DItem } from '../types/scene';
import { getOpeningWorldPose } from '../utils/openingPlacement';

interface OpeningMeshProps {
  opening: OpeningItem;
  wall: Shape2DItem;
  isSelected: boolean;
  onSelect: (id: string) => void;
}

/**
 * 3D 門窗實體模型（置於 <group name="export-root"> 內）
 * 材質嚴格使用 MeshStandardMaterial 與 MeshPhysicalMaterial
 */
export const OpeningMesh: React.FC<OpeningMeshProps> = ({
  opening,
  wall,
  isSelected,
  onSelect,
}) => {
  const pose = getOpeningWorldPose(opening, wall);
  if (!pose) return null;

  // 純牆體開孔無實體門窗框
  if (opening.type === 'wall-opening') return null;

  const w = opening.widthCm / 100;
  const h = opening.heightCm / 100;
  const sill = opening.sillHeightCm / 100;
  const t = pose.wallThickness + 0.02;
  const frameThick = 0.05;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(opening.id);
  };

  const frameColor = isSelected ? '#818cf8' : '#334155';

  return (
    <group
      name={opening.name}
      position={[pose.center.x, sill, pose.center.y]}
      rotation={[0, -pose.angleRad, 0]}
      onClick={handleClick}
    >
      {/* 外框：左右兩側 + 頂部 */}
      <mesh position={[-w / 2 + frameThick / 2, h / 2, 0]} castShadow receiveShadow name="左框">
        <boxGeometry args={[frameThick, h, t]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh position={[w / 2 - frameThick / 2, h / 2, 0]} castShadow receiveShadow name="右框">
        <boxGeometry args={[frameThick, h, t]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh position={[0, h - frameThick / 2, 0]} castShadow receiveShadow name="上框">
        <boxGeometry args={[w - frameThick * 2, frameThick, t]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} metalness={0.2} />
      </mesh>

      {/* 窗戶加裝下窗台框 */}
      {(opening.type === 'standard-window' || opening.type === 'floor-window') && (
        <mesh position={[0, frameThick / 2, 0]} castShadow receiveShadow name="下框">
          <boxGeometry args={[w - frameThick * 2, frameThick, t]} />
          <meshStandardMaterial color={frameColor} roughness={0.6} metalness={0.2} />
        </mesh>
      )}

      {/* 單開門門扇（依開啟方向微開 25 度方便辨識） */}
      {opening.type === 'single-door' && (() => {
        const leafW = Math.max(0.2, w - frameThick * 2);
        const leafH = Math.max(0.2, h - frameThick);
        const hingeX = opening.swingHinge === 'left' ? -leafW / 2 : leafW / 2;
        const swingSign =
          (opening.swingHinge === 'left' ? 1 : -1) *
          (opening.swingSide === 'inward' ? -1 : 1);
        const swingAngle = swingSign * (Math.PI / 7);

        return (
          <group position={[hingeX, leafH / 2, 0]} rotation={[0, swingAngle, 0]} name="門扇軸心">
            <mesh
              position={[opening.swingHinge === 'left' ? leafW / 2 : -leafW / 2, 0, 0]}
              castShadow
              receiveShadow
              name="門扇"
            >
              <boxGeometry args={[leafW, leafH, 0.045]} />
              <meshStandardMaterial color="#92400e" roughness={0.65} metalness={0.05} />
            </mesh>
            {/* 金屬門把 */}
            <mesh
              position={[
                opening.swingHinge === 'left' ? leafW - 0.1 : -leafW + 0.1,
                0,
                0.035,
              ]}
              castShadow
              name="門把"
            >
              <sphereGeometry args={[0.025, 12, 12]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.85} />
            </mesh>
          </group>
        );
      })()}

      {/* 雙開門（雙扇木門微縫 + 門把） */}
      {opening.type === 'double-door' && (() => {
        const leafW = Math.max(0.2, (w - frameThick * 2) / 2);
        const leafH = Math.max(0.2, h - frameThick);
        return (
          <group name="雙開門扇">
            <mesh position={[-leafW / 2 - 0.005, leafH / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[leafW - 0.01, leafH, 0.045]} />
              <meshStandardMaterial color="#92400e" roughness={0.65} metalness={0.05} />
            </mesh>
            <mesh position={[leafW / 2 + 0.005, leafH / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[leafW - 0.01, leafH, 0.045]} />
              <meshStandardMaterial color="#92400e" roughness={0.65} metalness={0.05} />
            </mesh>
            <mesh position={[-0.08, leafH * 0.46, 0.035]} castShadow>
              <sphereGeometry args={[0.022, 10, 10]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.85} />
            </mesh>
            <mesh position={[0.08, leafH * 0.46, 0.035]} castShadow>
              <sphereGeometry args={[0.022, 10, 10]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.85} />
            </mesh>
          </group>
        );
      })()}

      {/* 推拉門（雙軌鋁框玻璃門扇） */}
      {opening.type === 'sliding-door' && (() => {
        const leafW = Math.max(0.25, (w - frameThick * 2) * 0.54);
        const leafH = Math.max(0.2, h - frameThick);
        return (
          <group name="推拉門扇">
            {/* 後軌左門扇 */}
            <mesh position={[-(w - frameThick * 2) / 2 + leafW / 2, leafH / 2, -0.025]} castShadow>
              <boxGeometry args={[leafW, leafH, 0.026]} />
              <meshPhysicalMaterial
                color="#bae6fd"
                roughness={0.08}
                metalness={0.05}
                transparent
                opacity={0.36}
                clearcoat={0.8}
              />
            </mesh>
            {/* 前軌右門扇 */}
            <mesh position={[(w - frameThick * 2) / 2 - leafW / 2, leafH / 2, 0.025]} castShadow>
              <boxGeometry args={[leafW, leafH, 0.026]} />
              <meshPhysicalMaterial
                color="#bae6fd"
                roughness={0.08}
                metalness={0.05}
                transparent
                opacity={0.36}
                clearcoat={0.8}
              />
            </mesh>
            {/* 軌道與門框中梃 */}
            <mesh position={[0, frameThick / 2, 0]}>
              <boxGeometry args={[w - frameThick * 2, 0.02, t * 0.7]} />
              <meshStandardMaterial color={frameColor} roughness={0.5} metalness={0.35} />
            </mesh>
            <mesh position={[0, leafH / 2, 0.025]} castShadow>
              <boxGeometry args={[0.035, leafH, 0.032]} />
              <meshStandardMaterial color={frameColor} roughness={0.5} metalness={0.3} />
            </mesh>
          </group>
        );
      })()}

      {/* 標準窗戶 / 落地窗（中央窗櫺 + 半透明玻璃） */}
      {(opening.type === 'standard-window' || opening.type === 'floor-window') && (
        <group name="窗扇">
          <mesh position={[0, h / 2, 0]} castShadow name="窗櫺">
            <boxGeometry args={[0.035, h - frameThick * 2, 0.04]} />
            <meshStandardMaterial color={frameColor} roughness={0.5} metalness={0.3} />
          </mesh>
          <mesh position={[0, h / 2, 0]} name="玻璃">
            <boxGeometry args={[w - frameThick * 2, h - frameThick * 2, 0.014]} />
            <meshPhysicalMaterial
              color="#bae6fd"
              roughness={0.06}
              metalness={0.05}
              transparent
              opacity={0.32}
              clearcoat={0.9}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};
