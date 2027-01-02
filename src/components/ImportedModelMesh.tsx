import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { USDZLoader } from 'three/examples/jsm/loaders/USDZLoader.js';
import type { FloorLevel, ImportedModelItem, ModelPartInfo } from '../types/scene';
import {
  findMaterialPreset,
  getScaledTexturePair,
} from '../utils/proceduralMaterials';

function findNearestPartId(obj: THREE.Object3D | null): string | null {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (typeof curr.userData?.partId === 'string' && curr.userData.partId) {
      return curr.userData.partId;
    }
    curr = curr.parent;
  }
  return null;
}

interface ImportedModelMeshProps {
  item: ImportedModelItem;
  floor: FloorLevel;
  isSelected: boolean;
  selectedPartId: string | null;
  wireframe?: boolean;
  isPainting?: boolean;
  onSelect: (id: string, partId?: string | null, shiftKey?: boolean) => void;
  onSyncTime?: (id: string, time: number, duration: number) => void;
  onPartsDetected?: (id: string, parts: ModelPartInfo[]) => void;
  onRegisterObject?: (key: string, obj: THREE.Object3D | null) => void;
}

/**
 * 匯入外部 3D 模型渲染元件（支援 GLB / GLTF / FBX / USDZ 與骨架/形變動畫）
 * - 統一置於 <group name="export-root"> 內部，強制轉為 MeshStandardMaterial 確保匯出相容
 * - 將 AnimationClip[] 掛載於 userData.animations 供 GLTFExporter 完整保留動畫匯出
 * - 支援單獨選取並覆寫模型內部子組件（隱藏/顏色/粗糙度/金屬度/位移旋轉縮放）
 */
export const ImportedModelMesh: React.FC<ImportedModelMeshProps> = ({
  item,
  floor,
  isSelected,
  selectedPartId,
  wireframe = false,
  isPainting = false,
  onSelect,
  onSyncTime,
  onPartsDetected,
  onRegisterObject,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const [loadedScene, setLoadedScene] = useState<THREE.Object3D | null>(null);
  const [clips, setClips] = useState<THREE.AnimationClip[]>([]);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionRef = useRef<THREE.AnimationAction | null>(null);
  const partMapRef = useRef<Map<string, THREE.Object3D>>(new Map());

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        let root: THREE.Object3D;
        let anims: THREE.AnimationClip[] = [];

        if (item.format === 'fbx') {
          const fbx = await new FBXLoader().loadAsync(item.objectUrl);
          root = fbx;
          anims = fbx.animations ?? [];
        } else if (item.format === 'usdz') {
          root = await new USDZLoader().loadAsync(item.objectUrl);
        } else {
          const gltf = await new GLTFLoader().loadAsync(item.objectUrl);
          root = gltf.scene;
          anims = gltf.animations ?? [];
        }

        if (cancelled) return;

        const pMap = new Map<string, THREE.Object3D>();

        // 1. 先將所有 Mesh 轉為 MeshStandardMaterial 並記錄初始材質資訊
        root.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            node.castShadow = true;
            node.receiveShadow = true;
            const mats = Array.isArray(node.material)
              ? node.material
              : [node.material];
            const converted = mats.map((m) => {
              if (
                m instanceof THREE.MeshStandardMaterial ||
                m instanceof THREE.MeshPhysicalMaterial
              ) {
                const clonedMat = m.clone();
                clonedMat.userData.origColor = clonedMat.color.getHexString();
                clonedMat.userData.origRoughness = clonedMat.roughness;
                clonedMat.userData.origMetalness = clonedMat.metalness;
                clonedMat.userData.origMap = clonedMat.map ?? null;
                clonedMat.userData.origBumpMap = clonedMat.bumpMap ?? null;
                clonedMat.userData.origBumpScale = clonedMat.bumpScale ?? 0.015;
                return clonedMat;
              }
              const std = new THREE.MeshStandardMaterial({
                color: (m as THREE.MeshBasicMaterial)?.color ?? '#cbd5e1',
                map: (m as THREE.MeshBasicMaterial)?.map ?? null,
                roughness: 0.65,
                metalness: 0.1,
              });
              std.userData.origColor = std.color.getHexString();
              std.userData.origRoughness = std.roughness;
              std.userData.origMetalness = std.metalness;
              std.userData.origMap = std.map ?? null;
              std.userData.origBumpMap = null;
              std.userData.origBumpScale = 0.015;
              return std;
            });
            node.material = Array.isArray(node.material)
              ? converted
              : converted[0];
          }
        });

        // 2. 建立父子樹狀組件清單（穿透單一空殼根節點，限制深度 2 層，避免清單過長）
        let nodeCounter = 0;
        const buildTree = (obj: THREE.Object3D, depth: number): ModelPartInfo[] => {
          const result: ModelPartInfo[] = [];
          for (const child of obj.children) {
            let hasMesh = false;
            child.traverse((n) => {
              if ((n as THREE.Mesh).isMesh) hasMesh = true;
            });
            if (!hasMesh) continue;

            const partId = `part-${nodeCounter++}`;
            child.userData.partId = partId;
            child.userData.origPos = child.position.clone();
            child.userData.origRot = child.rotation.clone();
            child.userData.origScale = child.scale.clone();
            pMap.set(partId, child);

            const children =
              depth < 6 && child.children.length > 0
                ? buildTree(child, depth + 1)
                : undefined;
            result.push({
              id: partId,
              name: child.name?.trim() || `組件 ${nodeCounter}`,
              children: children && children.length > 0 ? children : undefined,
            });
          }
          return result;
        };

        let entryRoot: THREE.Object3D = root;
        while (
          entryRoot.children.length === 1 &&
          !(entryRoot.children[0] as THREE.Mesh).isMesh
        ) {
          entryRoot = entryRoot.children[0];
        }
        const detectedParts = buildTree(entryRoot, 0);

        partMapRef.current = pMap;

        // 對齊模型底部至 y = 0
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const center = new THREE.Vector3();
        box.getCenter(center);
        root.position.set(-center.x, -box.min.y, -center.z);

        // 僅於外層 groupRef 掛載動畫片段（避免重複收集 clips 導致 GLB 動畫異常）
        setLoadedScene(root);
        setClips(anims);
        if (onPartsDetected && detectedParts.length > 0) {
          onPartsDetected(item.id, detectedParts);
        }
      } catch (err) {
        console.error('載入外部 3D 模型失敗:', err);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [item.objectUrl, item.format]);

  // 註冊整體或子組件物件 ref 給 3D TransformControls 使用
  useEffect(() => {
    if (!onRegisterObject) return;
    onRegisterObject(`model:${item.id}`, groupRef.current);
    partMapRef.current.forEach((mesh, partId) => {
      onRegisterObject(`part:${item.id}:${partId}`, mesh);
    });
    return () => {
      onRegisterObject(`model:${item.id}`, null);
      partMapRef.current.forEach((_, partId) => {
        onRegisterObject(`part:${item.id}:${partId}`, null);
      });
    };
  }, [item.id, loadedScene, onRegisterObject]);

  // 套用各父子組件的獨立編輯覆寫（隱藏 / 材質顏色 / 位移旋轉縮放 / 線框）
  useEffect(() => {
    if (!loadedScene) return;

    // 先重設所有 Mesh 為原始材質屬性
    loadedScene.traverse((n) => {
      if (n instanceof THREE.Mesh) {
        const mats = Array.isArray(n.material) ? n.material : [n.material];
        mats.forEach((m) => {
          if (
            m instanceof THREE.MeshStandardMaterial ||
            m instanceof THREE.MeshPhysicalMaterial
          ) {
            m.wireframe = wireframe;
            if (m.userData.origColor) m.color.set(`#${m.userData.origColor}`);
            m.roughness = (m.userData.origRoughness as number | undefined) ?? 0.65;
            m.metalness = (m.userData.origMetalness as number | undefined) ?? 0.1;
            if ('origMap' in m.userData) {
              m.map = (m.userData.origMap as THREE.Texture | null) ?? null;
            }
            if ('origBumpMap' in m.userData) {
              m.bumpMap = (m.userData.origBumpMap as THREE.Texture | null) ?? null;
              m.bumpScale = (m.userData.origBumpScale as number | undefined) ?? 0.015;
            }
            m.emissive.set('#000000');
            m.emissiveIntensity = 0;
            m.needsUpdate = true;
          }
        });
      }
    });

    partMapRef.current.forEach((obj, partId) => {
      const ov = item.partOverrides?.[partId];
      obj.visible = ov?.visible ?? true;

      const origPos = obj.userData.origPos as THREE.Vector3 | undefined;
      const origRot = obj.userData.origRot as THREE.Euler | undefined;
      const origScale = obj.userData.origScale as THREE.Vector3 | undefined;

      if (origPos) {
        const off = ov?.positionOffset ?? [0, 0, 0];
        obj.position.set(origPos.x + off[0], origPos.y + off[1], origPos.z + off[2]);
      }
      if (origRot) {
        const roff = ov?.rotationOffset ?? [0, 0, 0];
        obj.rotation.set(
          origRot.x + roff[0],
          origRot.y + roff[1],
          origRot.z + roff[2]
        );
      }
      if (origScale) {
        const sf = ov?.scaleFactor ?? [1, 1, 1];
        obj.scale.set(
          origScale.x * sf[0],
          origScale.y * sf[1],
          origScale.z * sf[2]
        );
      }

      const isPartSel = isSelected && selectedPartId === partId;
      if (
        ov?.color !== undefined ||
        ov?.materialId !== undefined ||
        ov?.roughness !== undefined ||
        ov?.metalness !== undefined ||
        isPartSel
      ) {
        const texPair =
          ov?.materialId && ov.materialId.length > 0
            ? getScaledTexturePair(ov.materialId, ov.uvScale ?? 1)
            : null;
        const preset =
          ov?.materialId && ov.materialId.length > 0
            ? findMaterialPreset(ov.materialId)
            : null;
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach((m) => {
              if (
                m instanceof THREE.MeshStandardMaterial ||
                m instanceof THREE.MeshPhysicalMaterial
              ) {
                if (ov?.materialId === '') {
                  m.map = null;
                  m.bumpMap = null;
                } else if (texPair) {
                  m.map = texPair.map;
                  m.bumpMap = texPair.bumpMap;
                  m.bumpScale = ov?.bumpScale ?? preset?.bumpScale ?? 0.015;
                }
                if (ov?.color) {
                  const tint =
                    texPair &&
                    preset &&
                    ov.color.toLowerCase() === preset.baseColor.toLowerCase()
                      ? '#ffffff'
                      : ov.color;
                  m.color.set(tint);
                } else if (texPair) {
                  m.color.set('#ffffff');
                }
                if (ov?.roughness !== undefined) m.roughness = ov.roughness;
                if (ov?.metalness !== undefined) m.metalness = ov.metalness;
                if (isPartSel) {
                  m.emissive.set('#38bdf8');
                  m.emissiveIntensity = 0.55;
                }
                m.needsUpdate = true;
              }
            });
          }
        });
      }
    });
  }, [item.partOverrides, isSelected, selectedPartId, wireframe, loadedScene]);

  // 初始化或切換動畫片段
  useEffect(() => {
    if (!loadedScene || clips.length === 0) {
      mixerRef.current = null;
      actionRef.current = null;
      return;
    }

    const mixer = new THREE.AnimationMixer(loadedScene);
    mixerRef.current = mixer;

    const targetClip =
      clips.find((c) => c.name === item.activeAnimation) ?? clips[0];
    if (targetClip) {
      const action = mixer.clipAction(targetClip);
      action.setLoop(
        item.loopMode === 'once' ? THREE.LoopOnce : THREE.LoopRepeat,
        Infinity
      );
      action.clampWhenFinished = item.loopMode === 'once';
      action.play();
      action.paused = !item.isPlaying;
      actionRef.current = action;
    }

    return () => {
      mixer.stopAllAction();
    };
  }, [loadedScene, clips, item.activeAnimation, item.loopMode]);

  useEffect(() => {
    if (!actionRef.current) return;
    actionRef.current.paused = !item.isPlaying;
  }, [item.isPlaying]);

  useEffect(() => {
    if (!actionRef.current || !mixerRef.current) return;
    if (Math.abs(actionRef.current.time - item.currentTime) > 0.12) {
      actionRef.current.time = item.currentTime;
      mixerRef.current.update(0);
    }
  }, [item.currentTime]);

  useFrame((_, delta) => {
    const mixer = mixerRef.current;
    const action = actionRef.current;
    if (!mixer || !action || !item.isPlaying) return;
    mixer.update(delta * item.playbackSpeed);
    if (onSyncTime && action.getClip()) {
      const dur = action.getClip().duration || 1;
      onSyncTime(item.id, action.time % dur, dur);
    }
  });

  const floorTopY = useMemo(
    () =>
      floor.flooring.enabled ? floor.flooring.thicknessCm / 100 + 0.002 : 0.002,
    [floor.flooring.enabled, floor.flooring.thicknessCm]
  );

  if (!loadedScene || item.hidden) return null;

  const rotY = (-item.rotationDeg * Math.PI) / 180;
  const baseScale = item.baseScale ?? 1;
  const sx = item.scaleX ?? item.scale ?? baseScale;
  const sy = item.scaleY ?? item.scale ?? baseScale;
  const sz = item.scaleZ ?? item.scale ?? baseScale;

  return (
    <group
      ref={groupRef}
      name={item.name}
      userData={{ animations: clips }}
      position={[item.position.x, floorTopY, item.position.y]}
      rotation={[0, rotY, 0]}
      scale={[sx, sy, sz]}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        const realHit =
          e.intersections?.find(
            (hit) => !hit.object.userData?.isExportHelper
          )?.object ?? e.object;
        if (isPainting) {
          const hitPartId =
            findNearestPartId(realHit) ?? (isSelected ? selectedPartId : null);
          onSelect(item.id, hitPartId, false);
          return;
        }
        // 若已透過雙擊或右側清單進入「子組件編輯模式」，單擊同模型的其他零件即可直接切換選取該零件；
        // 否則單擊預設選取整個匯入模型（確保 3D 位移/比例/旋轉同步至 2D）
        if (isSelected && selectedPartId) {
          const hitPartId = findNearestPartId(realHit);
          if (hitPartId) {
            onSelect(item.id, hitPartId, false);
            return;
          }
        }
        onSelect(item.id, null, Boolean(e.shiftKey || e.ctrlKey || e.metaKey));
      }}
      onDoubleClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        const realHit =
          e.intersections?.find(
            (hit) => !hit.object.userData?.isExportHelper
          )?.object ?? e.object;
        const hitPartId = findNearestPartId(realHit);
        if (hitPartId) {
          onSelect(item.id, hitPartId, false);
        }
      }}
    >
      <primitive object={loadedScene} />
      {isSelected && selectedPartId && (() => {
        const partObj = partMapRef.current.get(selectedPartId);
        if (!partObj || !groupRef.current) return null;
        groupRef.current.updateMatrixWorld(true);
        const worldBox = new THREE.Box3().setFromObject(partObj);
        if (worldBox.isEmpty()) return null;
        const invMat = new THREE.Matrix4().copy(groupRef.current.matrixWorld).invert();
        const localBox = worldBox.clone().applyMatrix4(invMat);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        localBox.getSize(size);
        localBox.getCenter(center);
        return (
          <mesh
            name="__part-selection-helper__"
            userData={{ isExportHelper: true }}
            raycast={() => null}
            position={[center.x, center.y, center.z]}
          >
            <boxGeometry
              args={[
                Math.max(0.02, size.x + 0.03 / Math.max(0.005, sx)),
                Math.max(0.02, size.y + 0.03 / Math.max(0.005, sy)),
                Math.max(0.02, size.z + 0.03 / Math.max(0.005, sz)),
              ]}
            />
            <meshBasicMaterial
              color="#38bdf8"
              wireframe
              transparent
              opacity={0.85}
              depthTest={false}
            />
          </mesh>
        );
      })()}
      {isSelected && !selectedPartId && (
        <mesh
          name="__selection-helper__"
          userData={{ isExportHelper: true }}
          raycast={() => null}
          position={[0, item.heightM / (2 * baseScale), 0]}
        >
          <boxGeometry
            args={[
              item.widthM / baseScale + 0.08 / Math.max(0.005, sx),
              item.heightM / baseScale + 0.08 / Math.max(0.005, sy),
              item.depthM / baseScale + 0.08 / Math.max(0.005, sz),
            ]}
          />
          <meshStandardMaterial
            color="#6366f1"
            wireframe
            transparent
            opacity={0.45}
          />
        </mesh>
      )}
    </group>
  );
};
