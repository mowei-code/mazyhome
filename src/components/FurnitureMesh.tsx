import React, { Component, Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import {
  FURNITURE_MATERIAL_OPTIONS,
  type FloorLevel,
  type FurnitureItem,
  type FurnitureType,
} from '../types/scene';
import {
  findMaterialPreset,
  getScaledTexturePair,
} from '../utils/proceduralMaterials';

/** 內建精緻 GLB 家具對照表（MazyDesign 精選 + Kenney Furniture Kit CC0，全 32 種覆蓋，異常自動退回程序化模型） */
const FURNITURE_GLB_MAP: Partial<Record<FurnitureType, string>> = {
  // 客廳玄關
  'sofa-3': './models/furniture/Safa01.glb',
  'sofa-2': './models/furniture/Safa01.glb',
  'l-sofa': './models/furniture/kenney/loungeDesignSofaCorner.glb',
  armchair: './models/furniture/chair_sheen.glb',
  'coffee-table': './models/furniture/kenney/tableCoffeeGlass.glb',
  'side-table': './models/furniture/kenney/sideTable.glb',
  'tv-stand': './models/furniture/tv_set01.glb',
  'shoe-cabinet': './models/furniture/kenney/cabinetTelevisionDoors.glb',
  'floor-lamp': './models/furniture/kenney/lampRoundFloor.glb',
  'plant-pot': './models/furniture/kenney/pottedPlant.glb',
  // 臥室
  'double-bed': './models/furniture/bed01.glb',
  'single-bed': './models/furniture/kenney/bedSingle.glb',
  wardrobe: './models/furniture/kenney/bookcaseClosedDoors.glb',
  nightstand: './models/furniture/kenney/cabinetBedDrawer.glb',
  'dressing-table': './models/furniture/kenney/desk.glb',
  // 餐廚陽台
  'dining-set': './models/furniture/kenney/table.glb',
  'round-dining-set': './models/furniture/kenney/tableRound.glb',
  'island-bar': './models/furniture/kenney/kitchenBar.glb',
  'kitchen-counter': './models/furniture/kenney/kitchenSink.glb',
  fridge: './models/furniture/kenney/kitchenFridgeLarge.glb',
  'washing-machine': './models/furniture/kenney/washer.glb',
  // 書房辦公
  desk: './models/furniture/kenney/desk.glb',
  'l-desk': './models/furniture/kenney/deskCorner.glb',
  'office-chair': './models/furniture/chair_room.glb',
  bookshelf: './models/furniture/kenney/bookcaseOpen.glb',
  'conference-table': './models/furniture/meeting_table.glb',
  'filing-cabinet': './models/furniture/kenney/cabinetBedDrawerTable.glb',
  'reception-desk': './models/furniture/kenney/kitchenBar.glb',
  // 衛浴
  toilet: './models/furniture/Toilet.glb',
  vanity: './models/furniture/kenney/bathroomSinkSquare.glb',
  shower: './models/furniture/kenney/shower.glb',
  bathtub: './models/furniture/kenney/bathtub.glb',
};

interface GlbErrorBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

class GlbErrorBoundary extends Component<
  GlbErrorBoundaryProps,
  { hasError: boolean }
> {
  constructor(props: GlbErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

interface GlbFurnitureInstanceProps {
  url: string;
  targetW: number;
  targetD: number;
  targetH: number;
  isSelected: boolean;
  wireframe: boolean;
  customColor?: string;
  textureId?: string;
  roughness?: number;
  metalness?: number;
  uvScale?: number;
}

const GlbFurnitureInstance: React.FC<GlbFurnitureInstanceProps> = ({
  url,
  targetW,
  targetD,
  targetH,
  isSelected,
  wireframe,
  customColor,
  textureId,
  roughness,
  metalness,
  uvScale = 1,
}) => {
  const { scene } = useGLTF(url);

  const normalized = useMemo(() => {
    const clone = scene.clone(true);
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const sx = size.x > 0.001 ? targetW / size.x : 1;
    const sz = size.z > 0.001 ? targetD / size.z : 1;
    const sy = size.y > 0.001 ? targetH / size.y : 1;
    const uniformScale = Math.min(sx, sz, Math.max(sx, sz, sy));

    clone.scale.set(uniformScale, uniformScale, uniformScale);
    clone.position.set(
      -center.x * uniformScale,
      -box.min.y * uniformScale,
      -center.z * uniformScale
    );

    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.material) {
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => m.clone());
          } else {
            mesh.material = mesh.material.clone();
          }
          mesh.userData.__origMaterial = Array.isArray(mesh.material)
            ? mesh.material.map((m) => m.clone())
            : mesh.material.clone();
        }
      }
    });

    return clone;
  }, [scene, targetW, targetD, targetH]);

  const texPair = useMemo(
    () => (textureId ? getScaledTexturePair(textureId, uvScale) : null),
    [textureId, uvScale]
  );
  const preset = textureId ? findMaterialPreset(textureId) : null;

  useEffect(() => {
    const hasOverride = Boolean(
      customColor ||
        textureId ||
        roughness !== undefined ||
        metalness !== undefined
    );
    normalized.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const orig = mesh.userData.__origMaterial as
          | THREE.Material
          | THREE.Material[]
          | undefined;
        if (orig) {
          mesh.material = Array.isArray(orig)
            ? orig.map((m) => m.clone())
            : orig.clone();
        }
        const mat = mesh.material;
        const apply = (m: THREE.Material) => {
          const std = m as THREE.MeshStandardMaterial;
          if (hasOverride && 'color' in std) {
            if (customColor) {
              std.color.set(customColor);
              if (!textureId) {
                std.map = null;
              }
            } else if (textureId) {
              std.color.set('#ffffff');
            }
            if (texPair) {
              std.map = texPair.map;
              std.bumpMap = texPair.bumpMap;
              std.bumpScale = preset?.bumpScale ?? 0.015;
            }
            if (roughness !== undefined) std.roughness = roughness;
            else if (preset) std.roughness = preset.defaultRoughness;
            if (metalness !== undefined) std.metalness = metalness;
            else if (preset) std.metalness = preset.metalness;
            std.needsUpdate = true;
          }
          if ('wireframe' in m) {
            std.wireframe = Boolean(wireframe);
          }
          if ('emissive' in m) {
            std.emissive.set(isSelected ? '#312e81' : '#000000');
            std.emissiveIntensity = isSelected ? 0.25 : 0;
          }
        };
        if (Array.isArray(mat)) mat.forEach(apply);
        else if (mat) apply(mat);
      }
    });
  }, [
    normalized,
    isSelected,
    wireframe,
    customColor,
    textureId,
    roughness,
    metalness,
    texPair,
    preset,
  ]);

  return <primitive object={normalized} />;
};

interface FurnitureMeshProps {
  item: FurnitureItem;
  floor: FloorLevel;
  isSelected: boolean;
  wireframe?: boolean;
  onSelect: (id: string) => void;
  onRegisterObject?: (key: string, obj: THREE.Object3D | null) => void;
}

/**
 * 程式化低多邊形精緻 3D 家具模型（統一使用 MeshStandardMaterial，確保 GLB / USDZ 完美匯出）
 */
export const FurnitureMesh: React.FC<FurnitureMeshProps> = ({
  item,
  floor,
  isSelected,
  wireframe = false,
  onSelect,
  onRegisterObject,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  useEffect(() => {
    if (!onRegisterObject) return;
    onRegisterObject(`furniture:${item.id}`, groupRef.current);
    return () => onRegisterObject(`furniture:${item.id}`, null);
  }, [item.id, onRegisterObject]);

  useEffect(() => {
    const g = groupRef.current;
    if (!g) return;
    g.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mat = (child as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            if ('wireframe' in m) {
              (m as THREE.MeshStandardMaterial).wireframe = Boolean(wireframe);
            }
          });
        } else if (mat && 'wireframe' in mat) {
          (mat as THREE.MeshStandardMaterial).wireframe = Boolean(wireframe);
        }
      }
    });
  }, [wireframe, item.type, item.materialId]);
  const w = Math.max(0.2, item.widthCm / 100);
  const d = Math.max(0.2, item.depthCm / 100);
  const h = Math.max(0.2, item.heightCm / 100);

  const matSpec =
    FURNITURE_MATERIAL_OPTIONS.find((m) => m.id === item.materialId) ??
    FURNITURE_MATERIAL_OPTIONS[0];

  const floorTopY = floor.flooring.enabled
    ? floor.flooring.thicknessCm / 100 + 0.002
    : 0.002;

  const rotY = (-item.rotationDeg * Math.PI) / 180;
  const emissive = isSelected ? '#312e81' : '#000000';
  const emissiveIntensity = isSelected ? 0.25 : 0;

  const furPreset = item.textureId ? findMaterialPreset(item.textureId) : null;
  const furTexPair = useMemo(
    () =>
      item.textureId
        ? getScaledTexturePair(item.textureId, item.uvScale ?? 1)
        : null,
    [item.textureId, item.uvScale]
  );

  const mainMat = {
    color: item.customColor || (furPreset ? '#ffffff' : matSpec.color),
    map: furTexPair?.map ?? null,
    bumpMap: furTexPair?.bumpMap ?? null,
    bumpScale: furPreset?.bumpScale ?? 0,
    roughness: item.roughness ?? furPreset?.defaultRoughness ?? matSpec.roughness,
    metalness: item.metalness ?? furPreset?.metalness ?? matSpec.metalness,
    emissive,
    emissiveIntensity,
  };

  const woodAccent = {
    color: '#8b5a2b',
    roughness: 0.68,
    metalness: 0.04,
    emissive,
    emissiveIntensity,
  };

  const metalAccent = {
    color: '#94a3b8',
    roughness: 0.3,
    metalness: 0.78,
    emissive,
    emissiveIntensity,
  };

  const whiteCeramic = {
    color: '#f8fafc',
    roughness: 0.28,
    metalness: 0.05,
    emissive,
    emissiveIntensity,
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(item.id);
  };

  const renderBody = () => {
    switch (item.type) {
      case 'sofa-3':
      case 'sofa-2':
      case 'armchair': {
        const armW =
          item.type === 'sofa-3' ? 0.14 : item.type === 'sofa-2' ? 0.13 : 0.11;
        const backD = 0.16;
        const seatH = h * 0.48;
        return (
          <>
            {/* 底座 */}
            <mesh position={[0, seatH / 2 + 0.05, 0.04]} castShadow receiveShadow>
              <boxGeometry args={[w - armW * 2, seatH - 0.05, d - backD]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 椅背 */}
            <mesh position={[0, h / 2 + 0.02, -d / 2 + backD / 2]} castShadow receiveShadow>
              <boxGeometry args={[w, h - 0.04, backD]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 左右扶手 */}
            <mesh position={[-w / 2 + armW / 2, h * 0.36, 0]} castShadow receiveShadow>
              <boxGeometry args={[armW, h * 0.62, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            <mesh position={[w / 2 - armW / 2, h * 0.36, 0]} castShadow receiveShadow>
              <boxGeometry args={[armW, h * 0.62, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 桌腳 */}
            <mesh position={[-w / 2 + 0.08, 0.025, -d / 2 + 0.08]} castShadow>
              <boxGeometry args={[0.05, 0.05, 0.05]} />
              <meshStandardMaterial {...woodAccent} />
            </mesh>
            <mesh position={[w / 2 - 0.08, 0.025, -d / 2 + 0.08]} castShadow>
              <boxGeometry args={[0.05, 0.05, 0.05]} />
              <meshStandardMaterial {...woodAccent} />
            </mesh>
            <mesh position={[-w / 2 + 0.08, 0.025, d / 2 - 0.08]} castShadow>
              <boxGeometry args={[0.05, 0.05, 0.05]} />
              <meshStandardMaterial {...woodAccent} />
            </mesh>
            <mesh position={[w / 2 - 0.08, 0.025, d / 2 - 0.08]} castShadow>
              <boxGeometry args={[0.05, 0.05, 0.05]} />
              <meshStandardMaterial {...woodAccent} />
            </mesh>
          </>
        );
      }

      case 'coffee-table': {
        const legH = h - 0.05;
        return (
          <>
            <mesh position={[0, h - 0.025, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, 0.05, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {[
              [-w / 2 + 0.06, -d / 2 + 0.06],
              [w / 2 - 0.06, -d / 2 + 0.06],
              [-w / 2 + 0.06, d / 2 - 0.06],
              [w / 2 - 0.06, d / 2 - 0.06],
            ].map(([lx, lz], i) => (
              <mesh key={i} position={[lx, legH / 2, lz]} castShadow>
                <boxGeometry args={[0.05, legH, 0.05]} />
                <meshStandardMaterial {...woodAccent} />
              </mesh>
            ))}
          </>
        );
      }

      case 'tv-stand':
        return (
          <>
            <mesh position={[0, h * 0.45, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, h * 0.8, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 電視螢幕示意 */}
            <mesh position={[0, h + 0.36, -d * 0.15]} castShadow>
              <boxGeometry args={[w * 0.72, 0.62, 0.04]} />
              <meshStandardMaterial color="#1e293b" roughness={0.25} metalness={0.35} />
            </mesh>
            <mesh position={[0, h + 0.03, -d * 0.15]} castShadow>
              <boxGeometry args={[0.26, 0.06, 0.14]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
          </>
        );

      case 'double-bed':
      case 'single-bed': {
        const pillowCount = item.type === 'double-bed' ? 2 : 1;
        return (
          <>
            {/* 床架 */}
            <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, 0.24, d]} />
              <meshStandardMaterial {...woodAccent} />
            </mesh>
            {/* 床頭板 */}
            <mesh position={[0, h / 2, -d / 2 + 0.05]} castShadow receiveShadow>
              <boxGeometry args={[w, h, 0.1]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 床墊 */}
            <mesh position={[0, 0.36, 0.04]} castShadow receiveShadow>
              <boxGeometry args={[w - 0.06, 0.18, d - 0.14]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.85} metalness={0.0} />
            </mesh>
            {/* 被子 */}
            <mesh position={[0, 0.46, d * 0.14]} castShadow receiveShadow>
              <boxGeometry args={[w - 0.04, 0.04, d * 0.62]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 枕頭 */}
            {Array.from({ length: pillowCount }, (_, i) => {
              const px =
                pillowCount === 2 ? (i === 0 ? -w * 0.22 : w * 0.22) : 0;
              return (
                <mesh
                  key={i}
                  position={[px, 0.49, -d / 2 + 0.32]}
                  castShadow
                  receiveShadow
                >
                  <boxGeometry args={[w * 0.36, 0.08, 0.32]} />
                  <meshStandardMaterial color="#ffffff" roughness={0.9} metalness={0.0} />
                </mesh>
              );
            })}
          </>
        );
      }

      case 'wardrobe':
        return (
          <>
            <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 雙開門縫與把手 */}
            <mesh position={[-0.06, h * 0.5, d / 2 + 0.012]} castShadow>
              <boxGeometry args={[0.02, 0.24, 0.02]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
            <mesh position={[0.06, h * 0.5, d / 2 + 0.012]} castShadow>
              <boxGeometry args={[0.02, 0.24, 0.02]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
          </>
        );

      case 'nightstand':
        return (
          <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial {...mainMat} />
          </mesh>
        );

      case 'dining-set': {
        const tableW = w * 0.72;
        const tableD = d * 0.56;
        return (
          <>
            {/* 餐桌面 */}
            <mesh position={[0, h - 0.025, 0]} castShadow receiveShadow>
              <boxGeometry args={[tableW, 0.05, tableD]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 四腳 */}
            {[
              [-tableW / 2 + 0.05, -tableD / 2 + 0.05],
              [tableW / 2 - 0.05, -tableD / 2 + 0.05],
              [-tableW / 2 + 0.05, tableD / 2 - 0.05],
              [tableW / 2 - 0.05, tableD / 2 - 0.05],
            ].map(([lx, lz], i) => (
              <mesh key={i} position={[lx, (h - 0.05) / 2, lz]} castShadow>
                <boxGeometry args={[0.05, h - 0.05, 0.05]} />
                <meshStandardMaterial {...woodAccent} />
              </mesh>
            ))}
            {/* 四張餐椅 */}
            {[
              [-tableW * 0.25, -tableD / 2 - 0.22, 0],
              [tableW * 0.25, -tableD / 2 - 0.22, 0],
              [-tableW * 0.25, tableD / 2 + 0.22, Math.PI],
              [tableW * 0.25, tableD / 2 + 0.22, Math.PI],
            ].map(([cx, cz, ry], idx) => (
              <group key={idx} position={[cx, 0, cz]} rotation={[0, ry, 0]}>
                <mesh position={[0, 0.44, 0]} castShadow>
                  <boxGeometry args={[0.4, 0.05, 0.4]} />
                  <meshStandardMaterial {...mainMat} />
                </mesh>
                <mesh position={[0, 0.68, -0.17]} castShadow>
                  <boxGeometry args={[0.4, 0.44, 0.05]} />
                  <meshStandardMaterial {...mainMat} />
                </mesh>
                <mesh position={[0, 0.22, 0]} castShadow>
                  <boxGeometry args={[0.32, 0.44, 0.32]} />
                  <meshStandardMaterial {...woodAccent} />
                </mesh>
              </group>
            ))}
          </>
        );
      }

      case 'island-bar':
        return (
          <>
            <mesh position={[0, (h - 0.05) / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[w - 0.08, h - 0.05, d - 0.16]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            <mesh position={[0, h - 0.025, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, 0.05, d]} />
              <meshStandardMaterial {...whiteCeramic} />
            </mesh>
          </>
        );

      case 'kitchen-counter':
        return (
          <>
            <mesh position={[0, (h - 0.05) / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, h - 0.05, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            <mesh position={[0, h - 0.025, 0]} castShadow receiveShadow>
              <boxGeometry args={[w + 0.02, 0.05, d + 0.02]} />
              <meshStandardMaterial {...whiteCeramic} />
            </mesh>
            {/* 水槽與水龍頭 */}
            <mesh position={[-w * 0.22, h + 0.004, 0]}>
              <boxGeometry args={[0.52, 0.01, 0.38]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
            <mesh position={[-w * 0.22, h + 0.14, -d * 0.3]} castShadow>
              <boxGeometry args={[0.04, 0.26, 0.04]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
          </>
        );

      case 'fridge':
        return (
          <>
            <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            <mesh position={[w * 0.36, h * 0.55, d / 2 + 0.015]} castShadow>
              <boxGeometry args={[0.03, 0.5, 0.02]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
          </>
        );

      case 'toilet':
        return (
          <>
            {/* 底座與馬桶身 */}
            <mesh position={[0, 0.2, 0.08]} castShadow receiveShadow>
              <boxGeometry args={[w * 0.82, 0.4, d * 0.68]} />
              <meshStandardMaterial {...whiteCeramic} />
            </mesh>
            {/* 水箱 */}
            <mesh position={[0, h * 0.55, -d / 2 + 0.11]} castShadow receiveShadow>
              <boxGeometry args={[w, h * 0.72, 0.2]} />
              <meshStandardMaterial {...whiteCeramic} />
            </mesh>
          </>
        );

      case 'vanity':
        return (
          <>
            <mesh position={[0, h * 0.44, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, h * 0.86, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            <mesh position={[0, h - 0.03, 0]} castShadow receiveShadow>
              <boxGeometry args={[w + 0.02, 0.06, d + 0.02]} />
              <meshStandardMaterial {...whiteCeramic} />
            </mesh>
            {/* 鏡櫃 */}
            <mesh position={[0, h + 0.48, -d / 2 + 0.03]} castShadow>
              <boxGeometry args={[w * 0.88, 0.7, 0.04]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.12} metalness={0.85} />
            </mesh>
          </>
        );

      case 'shower':
        return (
          <>
            {/* 止水門檻底座 */}
            <mesh position={[0, 0.04, 0]} receiveShadow>
              <boxGeometry args={[w, 0.08, d]} />
              <meshStandardMaterial {...whiteCeramic} />
            </mesh>
            {/* 兩側鋁框玻璃屏風 */}
            <mesh position={[w / 2 - 0.015, h / 2, 0]}>
              <boxGeometry args={[0.025, h, d]} />
              <meshStandardMaterial
                color="#bae6fd"
                transparent
                opacity={0.35}
                roughness={0.1}
                metalness={0.1}
              />
            </mesh>
            <mesh position={[0, h / 2, d / 2 - 0.015]}>
              <boxGeometry args={[w, h, 0.025]} />
              <meshStandardMaterial
                color="#bae6fd"
                transparent
                opacity={0.35}
                roughness={0.1}
                metalness={0.1}
              />
            </mesh>
          </>
        );

      case 'l-sofa': {
        const mainD = Math.min(0.92, d * 0.56);
        const chaiseW = Math.min(0.95, w * 0.36);
        const armW = 0.13;
        const backD = 0.16;
        const seatH = h * 0.48;
        return (
          <>
            {/* 主座 */}
            <mesh position={[-chaiseW / 2 + armW / 2, seatH / 2 + 0.05, -d / 2 + mainD / 2 + 0.04]} castShadow receiveShadow>
              <boxGeometry args={[w - chaiseW - armW, seatH - 0.05, mainD - backD]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 貴妃延伸座 */}
            <mesh position={[w / 2 - chaiseW / 2, seatH / 2 + 0.05, 0.04]} castShadow receiveShadow>
              <boxGeometry args={[chaiseW - armW * 0.5, seatH - 0.05, d - backD]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 後背靠墊 */}
            <mesh position={[0, h / 2 + 0.02, -d / 2 + backD / 2]} castShadow receiveShadow>
              <boxGeometry args={[w, h - 0.04, backD]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 左右扶手 */}
            <mesh position={[-w / 2 + armW / 2, h * 0.36, -d / 2 + mainD / 2]} castShadow receiveShadow>
              <boxGeometry args={[armW, h * 0.62, mainD]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            <mesh position={[w / 2 - armW / 2, h * 0.36, -d / 2 + mainD / 2]} castShadow receiveShadow>
              <boxGeometry args={[armW, h * 0.62, mainD]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
          </>
        );
      }

      case 'shoe-cabinet':
        return (
          <>
            <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            <mesh position={[0, h - 0.02, 0]} castShadow receiveShadow>
              <boxGeometry args={[w + 0.02, 0.04, d + 0.02]} />
              <meshStandardMaterial {...woodAccent} />
            </mesh>
            <mesh position={[-w * 0.06, h * 0.62, d / 2 + 0.012]} castShadow>
              <boxGeometry args={[0.02, 0.16, 0.02]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
            <mesh position={[w * 0.06, h * 0.62, d / 2 + 0.012]} castShadow>
              <boxGeometry args={[0.02, 0.16, 0.02]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
          </>
        );

      case 'round-dining-set': {
        const radius = Math.min(w, d) * 0.36;
        return (
          <>
            <mesh position={[0, h - 0.025, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[radius, radius, 0.05, 24]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            <mesh position={[0, (h - 0.05) / 2, 0]} castShadow>
              <cylinderGeometry args={[0.07, 0.22, h - 0.05, 16]} />
              <meshStandardMaterial {...woodAccent} />
            </mesh>
            {[0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2].map((ang, idx) => {
              const dist = radius + 0.24;
              return (
                <group
                  key={idx}
                  position={[Math.sin(ang) * dist, 0, Math.cos(ang) * dist]}
                  rotation={[0, ang + Math.PI, 0]}
                >
                  <mesh position={[0, 0.44, 0]} castShadow>
                    <boxGeometry args={[0.38, 0.05, 0.38]} />
                    <meshStandardMaterial {...mainMat} />
                  </mesh>
                  <mesh position={[0, 0.68, -0.16]} castShadow>
                    <boxGeometry args={[0.38, 0.44, 0.05]} />
                    <meshStandardMaterial {...mainMat} />
                  </mesh>
                  <mesh position={[0, 0.22, 0]} castShadow>
                    <boxGeometry args={[0.3, 0.44, 0.3]} />
                    <meshStandardMaterial {...woodAccent} />
                  </mesh>
                </group>
              );
            })}
          </>
        );
      }

      case 'washing-machine':
        return (
          <>
            <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial {...whiteCeramic} />
            </mesh>
            {/* 滾筒玻璃門 */}
            <mesh position={[0, h * 0.44, d / 2 + 0.012]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[Math.min(w, h) * 0.27, Math.min(w, h) * 0.27, 0.024, 20]} />
              <meshStandardMaterial color="#334155" roughness={0.2} metalness={0.6} />
            </mesh>
            {/* 控制面板 */}
            <mesh position={[0, h * 0.86, d / 2 + 0.008]}>
              <boxGeometry args={[w * 0.86, h * 0.14, 0.02]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
          </>
        );

      case 'desk':
        return (
          <>
            <mesh position={[0, h - 0.025, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, 0.05, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 右側抽屜櫃 */}
            <mesh position={[w / 2 - 0.2, (h - 0.05) / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.38, h - 0.05, d - 0.08]} />
              <meshStandardMaterial {...woodAccent} />
            </mesh>
            {/* 左側桌腳 */}
            <mesh position={[-w / 2 + 0.06, (h - 0.05) / 2, -d / 2 + 0.06]} castShadow>
              <boxGeometry args={[0.05, h - 0.05, 0.05]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
            <mesh position={[-w / 2 + 0.06, (h - 0.05) / 2, d / 2 - 0.06]} castShadow>
              <boxGeometry args={[0.05, h - 0.05, 0.05]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
          </>
        );

      case 'office-chair':
        return (
          <>
            <mesh position={[0, 0.46, 0]} castShadow receiveShadow>
              <boxGeometry args={[w * 0.78, 0.07, d * 0.78]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            <mesh position={[0, 0.74, -d * 0.32]} castShadow receiveShadow>
              <boxGeometry args={[w * 0.74, 0.52, 0.07]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            <mesh position={[0, 0.24, 0]} castShadow>
              <cylinderGeometry args={[0.035, 0.035, 0.42, 12]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
            <mesh position={[0, 0.04, 0]} castShadow>
              <cylinderGeometry args={[w * 0.42, w * 0.42, 0.04, 5]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
          </>
        );

      case 'bookshelf':
        return (
          <>
            {/* 外側背板與兩側板 */}
            <mesh position={[0, h / 2, -d / 2 + 0.015]} castShadow receiveShadow>
              <boxGeometry args={[w, h, 0.03]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            <mesh position={[-w / 2 + 0.02, h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.04, h, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            <mesh position={[w / 2 - 0.02, h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.04, h, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 五層層板 */}
            {[0.02, 0.26, 0.5, 0.74, 0.98].map((ratio, idx) => (
              <mesh key={idx} position={[0, h * ratio, 0]} castShadow receiveShadow>
                <boxGeometry args={[w, 0.035, d]} />
                <meshStandardMaterial {...mainMat} />
              </mesh>
            ))}
          </>
        );

      case 'side-table':
        return (
          <>
            <mesh position={[0, h - 0.02, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[w / 2, w / 2, 0.04, 24]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            <mesh position={[0, (h - 0.04) / 2, 0]} castShadow>
              <cylinderGeometry args={[0.03, 0.03, h - 0.04, 12]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
            <mesh position={[0, 0.015, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[w * 0.36, w * 0.38, 0.03, 20]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
          </>
        );

      case 'floor-lamp':
        return (
          <>
            <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[w * 0.42, w * 0.44, 0.04, 20]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            <mesh position={[0, h * 0.48, 0]} castShadow>
              <cylinderGeometry args={[0.018, 0.022, h * 0.9, 12]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
            {/* 亞麻燈罩 */}
            <mesh position={[0, h - 0.16, 0]} castShadow>
              <cylinderGeometry args={[w * 0.32, w * 0.48, 0.32, 20]} />
              <meshStandardMaterial
                color="#fef3c7"
                roughness={0.82}
                metalness={0.0}
                emissive="#fde68a"
                emissiveIntensity={0.35}
              />
            </mesh>
          </>
        );

      case 'plant-pot':
        return (
          <>
            {/* 陶瓷花盆 */}
            <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[w * 0.34, w * 0.24, 0.44, 18]} />
              <meshStandardMaterial {...whiteCeramic} />
            </mesh>
            {/* 土壤與主莖 */}
            <mesh position={[0, 0.43, 0]}>
              <cylinderGeometry args={[w * 0.31, w * 0.31, 0.03, 16]} />
              <meshStandardMaterial color="#44352a" roughness={0.95} metalness={0.0} />
            </mesh>
            <mesh position={[0, h * 0.56, 0]} castShadow>
              <cylinderGeometry args={[0.022, 0.034, h * 0.35, 10]} />
              <meshStandardMaterial color="#5c4033" roughness={0.85} metalness={0.0} />
            </mesh>
            {/* 層次葉冠 */}
            <mesh position={[0, h * 0.72, 0]} castShadow>
              <sphereGeometry args={[w * 0.44, 14, 12]} />
              <meshStandardMaterial color="#4d7c54" roughness={0.78} metalness={0.0} />
            </mesh>
            <mesh position={[-w * 0.18, h * 0.84, w * 0.12]} castShadow>
              <sphereGeometry args={[w * 0.28, 12, 10]} />
              <meshStandardMaterial color="#5f9466" roughness={0.76} metalness={0.0} />
            </mesh>
            <mesh position={[w * 0.18, h * 0.8, -w * 0.1]} castShadow>
              <sphereGeometry args={[w * 0.25, 12, 10]} />
              <meshStandardMaterial color="#3f6a46" roughness={0.8} metalness={0.0} />
            </mesh>
          </>
        );

      case 'dressing-table':
        return (
          <>
            <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, 0.1, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {[
              [-w / 2 + 0.06, -d / 2 + 0.06],
              [w / 2 - 0.06, -d / 2 + 0.06],
              [-w / 2 + 0.06, d / 2 - 0.06],
              [w / 2 - 0.06, d / 2 - 0.06],
            ].map(([lx, lz], i) => (
              <mesh key={i} position={[lx, 0.34, lz]} castShadow>
                <boxGeometry args={[0.045, 0.68, 0.045]} />
                <meshStandardMaterial {...woodAccent} />
              </mesh>
            ))}
            {/* 圓形化妝鏡 */}
            <mesh position={[0, 1.08, -d / 2 + 0.04]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.26, 0.26, 0.03, 24]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.12} metalness={0.88} />
            </mesh>
          </>
        );

      case 'l-desk':
        return (
          <>
            {/* 主桌面 */}
            <mesh position={[0, h - 0.025, -d / 2 + 0.36]} castShadow receiveShadow>
              <boxGeometry args={[w, 0.05, 0.72]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 右側延伸工作台 */}
            <mesh position={[w / 2 - 0.32, h - 0.025, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.64, 0.05, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 側櫃與桌腳 */}
            <mesh position={[w / 2 - 0.32, (h - 0.05) / 2, d / 2 - 0.28]} castShadow receiveShadow>
              <boxGeometry args={[0.56, h - 0.05, 0.5]} />
              <meshStandardMaterial {...woodAccent} />
            </mesh>
            <mesh position={[-w / 2 + 0.06, (h - 0.05) / 2, -d / 2 + 0.08]} castShadow>
              <boxGeometry args={[0.05, h - 0.05, 0.05]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
            <mesh position={[-w / 2 + 0.06, (h - 0.05) / 2, -d / 2 + 0.64]} castShadow>
              <boxGeometry args={[0.05, h - 0.05, 0.05]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
            {/* 雙螢幕顯示器 */}
            <mesh position={[-0.22, h + 0.22, -d / 2 + 0.16]} castShadow>
              <boxGeometry args={[0.52, 0.32, 0.028]} />
              <meshStandardMaterial color="#1e293b" roughness={0.25} metalness={0.4} />
            </mesh>
            <mesh position={[0.34, h + 0.22, -d / 2 + 0.18]} rotation={[0, -0.25, 0]} castShadow>
              <boxGeometry args={[0.52, 0.32, 0.028]} />
              <meshStandardMaterial color="#1e293b" roughness={0.25} metalness={0.4} />
            </mesh>
          </>
        );

      case 'conference-table':
        return (
          <>
            <mesh position={[0, h - 0.03, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, 0.06, d * 0.72]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 鋼製雙柱底座 */}
            <mesh position={[-w * 0.3, (h - 0.06) / 2, 0]} castShadow>
              <boxGeometry args={[0.1, h - 0.06, d * 0.45]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
            <mesh position={[w * 0.3, (h - 0.06) / 2, 0]} castShadow>
              <boxGeometry args={[0.1, h - 0.06, d * 0.45]} />
              <meshStandardMaterial {...metalAccent} />
            </mesh>
            {/* 六張會議椅 */}
            {[-w * 0.32, 0, w * 0.32].map((cx, i) => (
              <React.Fragment key={i}>
                <group position={[cx, 0, -d * 0.46]}>
                  <mesh position={[0, 0.44, 0]} castShadow>
                    <boxGeometry args={[0.42, 0.05, 0.42]} />
                    <meshStandardMaterial color="#334155" roughness={0.85} metalness={0.05} />
                  </mesh>
                  <mesh position={[0, 0.72, -0.18]} castShadow>
                    <boxGeometry args={[0.42, 0.48, 0.05]} />
                    <meshStandardMaterial color="#334155" roughness={0.85} metalness={0.05} />
                  </mesh>
                </group>
                <group position={[cx, 0, d * 0.46]} rotation={[0, Math.PI, 0]}>
                  <mesh position={[0, 0.44, 0]} castShadow>
                    <boxGeometry args={[0.42, 0.05, 0.42]} />
                    <meshStandardMaterial color="#334155" roughness={0.85} metalness={0.05} />
                  </mesh>
                  <mesh position={[0, 0.72, -0.18]} castShadow>
                    <boxGeometry args={[0.42, 0.48, 0.05]} />
                    <meshStandardMaterial color="#334155" roughness={0.85} metalness={0.05} />
                  </mesh>
                </group>
              </React.Fragment>
            ))}
          </>
        );

      case 'filing-cabinet':
        return (
          <>
            <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {[0.22, 0.52, 0.82].map((ratio, idx) => (
              <mesh key={idx} position={[0, h * ratio, d / 2 + 0.012]} castShadow>
                <boxGeometry args={[0.18, 0.024, 0.02]} />
                <meshStandardMaterial {...metalAccent} />
              </mesh>
            ))}
          </>
        );

      case 'reception-desk':
        return (
          <>
            <mesh position={[0, h * 0.36, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, h * 0.72, d]} />
              <meshStandardMaterial {...mainMat} />
            </mesh>
            {/* 前緣挑高接待台 */}
            <mesh position={[0, h - 0.14, d / 2 - 0.14]} castShadow receiveShadow>
              <boxGeometry args={[w, 0.28, 0.28]} />
              <meshStandardMaterial {...whiteCeramic} />
            </mesh>
          </>
        );

      case 'bathtub':
        return (
          <>
            <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial {...whiteCeramic} />
            </mesh>
            {/* 內凹水深示意 */}
            <mesh position={[0, h - 0.015, 0]}>
              <boxGeometry args={[w - 0.16, 0.03, d - 0.16]} />
              <meshStandardMaterial color="#bae6fd" roughness={0.15} metalness={0.1} />
            </mesh>
          </>
        );
    }
  };

  const glbUrl = FURNITURE_GLB_MAP[item.type];
  const fallbackBody = renderBody();

  return (
    <group
      ref={groupRef}
      name={item.name}
      position={[item.position.x, floorTopY, item.position.y]}
      rotation={[0, rotY, 0]}
      onClick={handleClick}
    >
      {glbUrl ? (
        <GlbErrorBoundary fallback={fallbackBody}>
          <Suspense fallback={fallbackBody}>
            <GlbFurnitureInstance
              url={glbUrl}
              targetW={w}
              targetD={d}
              targetH={h}
              isSelected={isSelected}
              wireframe={wireframe}
              customColor={item.customColor}
              textureId={item.textureId}
              roughness={item.roughness}
              metalness={item.metalness}
              uvScale={item.uvScale}
            />
          </Suspense>
        </GlbErrorBoundary>
      ) : (
        fallbackBody
      )}
    </group>
  );
};
