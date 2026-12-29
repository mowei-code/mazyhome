import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { SceneLightItem } from '../types/scene';

export type Export3DFormat = 'glb' | 'gltf' | 'usdz' | 'obj' | 'fbx' | 'dae';

export interface Export3DOptions {
  includeHidden?: boolean;
  mergeCoplanar?: boolean;
  exportOutlines?: boolean;
  embedTextures?: boolean;
  maxTextureSize?: number;
  textureFormat?: 'webp-png' | 'png' | 'jpeg';
  dracoCompression?: boolean;
  dracoLevel?: number;
  includeAnimations?: boolean;
  includeLights?: boolean;
}

/** 觸發瀏覽器下載二進位檔案 */
function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.style.display = 'none';
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function subtreeHasSkinnedMesh(obj: THREE.Object3D): boolean {
  let found = false;
  obj.traverse((n) => {
    if ((n as THREE.SkinnedMesh).isSkinnedMesh) found = true;
  });
  return found;
}

/**
 * 複製單一樓層群組內的每個子物件：
 * - 若子物件含有 SkinnedMesh（骨架動畫 GLB/FBX），僅對該子物件使用 SkeletonUtils.clone
 * - 一般繪製圖形與牆體使用標準 clone(true)，避免跨兄弟節點骨架克隆導致匯入模型遺失
 */
function cloneFloorChildSafely(
  floorObj: THREE.Object3D,
  includeAnimations: boolean,
  seenClipUuids: Set<string>,
  animations: THREE.AnimationClip[]
): THREE.Object3D {
  const floorClone = new THREE.Group();
  floorClone.name = floorObj.name;
  floorClone.position.copy(floorObj.position);
  floorClone.rotation.copy(floorObj.rotation);
  floorClone.scale.copy(floorObj.scale);
  floorClone.visible = floorObj.visible;

  for (const child of floorObj.children) {
    if (includeAnimations) {
      child.traverse((origNode) => {
        const nodeAnims = origNode.userData?.animations;
        if (Array.isArray(nodeAnims)) {
          for (const clip of nodeAnims) {
            if (clip instanceof THREE.AnimationClip && !seenClipUuids.has(clip.uuid)) {
              seenClipUuids.add(clip.uuid);
              animations.push(clip);
            }
          }
        }
      });
    }

    const clonedChild = subtreeHasSkinnedMesh(child)
      ? cloneSkinned(child)
      : child.clone(true);
    floorClone.add(clonedChild);
  }

  return floorClone;
}

/**
 * 驗證並建構純淨的匯出群組：
 * - 僅允許 export-root 內的使用者模型（含繪製牆體/造型與匯入的 GLB/FBX/USDZ 模型）
 * - 嚴禁包含燈光、座標軸、網格地板、相機與選取線框輔助體
 * - 過濾空幾何體避免 glTF accessor 產生 Infinity/NaN
 * - 若匯入模型含非標準材質，自動轉換為 MeshStandardMaterial 確保成功匯出
 */
function prepareExportGroup(
  exportRoot: THREE.Group,
  options: Export3DOptions = {}
): {
  cleanGroup: THREE.Group;
  animations: THREE.AnimationClip[];
} {
  if (exportRoot.name !== 'export-root') {
    throw new Error('匯出根節點名稱必須為 "export-root"。');
  }

  if (exportRoot.children.length === 0) {
    throw new Error('目前場景中沒有任何可匯出的 3D 模型。');
  }

  exportRoot.updateMatrixWorld(true);

  const includeHidden = Boolean(options.includeHidden);
  const embedTextures = options.embedTextures !== false;
  const includeAnimations = options.includeAnimations !== false;

  const cleanGroup = new THREE.Group();
  cleanGroup.name = 'MazyHomeScene';
  const animations: THREE.AnimationClip[] = [];
  const seenClipUuids = new Set<string>();

  exportRoot.children.forEach((child) => {
    const cloned =
      child instanceof THREE.Group && !subtreeHasSkinnedMesh(child) && child.children.length > 0
        ? cloneFloorChildSafely(child, includeAnimations, seenClipUuids, animations)
        : (() => {
            // 若該層內含 SkinnedMesh，仍逐子物件獨立克隆，確保一般繪製物件與匯入 GLB 皆完整保留
            if (child instanceof THREE.Group && child.children.length > 0) {
              return cloneFloorChildSafely(child, includeAnimations, seenClipUuids, animations);
            }
            if (includeAnimations) {
              child.traverse((origNode) => {
                const nodeAnims = origNode.userData?.animations;
                if (Array.isArray(nodeAnims)) {
                  for (const clip of nodeAnims) {
                    if (
                      clip instanceof THREE.AnimationClip &&
                      !seenClipUuids.has(clip.uuid)
                    ) {
                      seenClipUuids.add(clip.uuid);
                      animations.push(clip);
                    }
                  }
                }
              });
            }
            return subtreeHasSkinnedMesh(child)
              ? cloneSkinned(child)
              : child.clone(true);
          })();

    // 過濾掉任何非模型輔助節點（燈光、相機、GridHelper、AxesHelper、選取框、空幾何等）
    const toRemove: THREE.Object3D[] = [];
    cloned.traverse((node) => {
      if (node.name.includes('天花板') || includeHidden) {
        node.visible = true;
      }
      if (
        node.userData?.isExportHelper ||
        node.name === '__selection-helper__' ||
        node instanceof THREE.Light ||
        node instanceof THREE.Camera ||
        node instanceof THREE.GridHelper ||
        node instanceof THREE.AxesHelper
      ) {
        toRemove.push(node);
        return;
      }

      if (node instanceof THREE.Mesh) {
        const posAttr = node.geometry?.getAttribute?.('position');
        if (!posAttr || posAttr.count === 0) {
          toRemove.push(node);
          return;
        }

        const materials = Array.isArray(node.material)
          ? node.material
          : [node.material];

        const nextMaterials = materials.map((mat) => {
          let stdMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
          if (
            mat instanceof THREE.MeshStandardMaterial ||
            mat instanceof THREE.MeshPhysicalMaterial
          ) {
            stdMat = embedTextures ? mat : mat.clone();
          } else {
            const anyMat = mat as THREE.MeshBasicMaterial;
            stdMat = new THREE.MeshStandardMaterial({
              color: anyMat?.color ?? '#cbd5e1',
              map: embedTextures ? (anyMat?.map ?? null) : null,
              roughness: 0.65,
              metalness: 0.1,
              transparent: Boolean(anyMat?.transparent),
              opacity: anyMat?.opacity ?? 1,
              side: anyMat?.side ?? THREE.FrontSide,
            });
          }

          if (!embedTextures) {
            stdMat.map = null;
            stdMat.bumpMap = null;
            stdMat.normalMap = null;
            stdMat.roughnessMap = null;
            stdMat.metalnessMap = null;
            stdMat.aoMap = null;
            stdMat.emissiveMap = null;
          }
          return stdMat;
        });

        node.material = Array.isArray(node.material)
          ? nextMaterials
          : nextMaterials[0];
      }
    });

    toRemove.forEach((n) => n.parent?.remove(n));
    cleanGroup.add(cloned);
  });

  // 附帶場景自訂光源（供 GLB/GLTF KHR_lights_punctual 與 AR 預覽使用）
  if (options.includeLights !== false) {
    const sceneLights = exportRoot.userData?.sceneLights as SceneLightItem[] | undefined;
    if (Array.isArray(sceneLights) && sceneLights.length > 0) {
      const lightsGroup = new THREE.Group();
      lightsGroup.name = 'MazyHomeLights';
      for (const l of sceneLights) {
        if (!l.enabled) continue;
        const lNode = new THREE.Group();
        lNode.name = l.name || l.id;
        lNode.position.set(l.position[0], l.position[1], l.position[2]);
        lNode.rotation.set(l.rotation[0], l.rotation[1], l.rotation[2]);

        if (l.type === 'spot') {
          const spot = new THREE.SpotLight(
            l.color,
            l.intensity * 8,
            l.distance,
            (l.angleDeg * Math.PI) / 180,
            l.penumbra,
            1.2
          );
          spot.castShadow = Boolean(l.castShadow);
          const target = new THREE.Object3D();
          target.position.set(0, -1, 0);
          lNode.add(target);
          spot.target = target;
          lNode.add(spot);
        } else {
          const point = new THREE.PointLight(
            l.color,
            l.type === 'area' ? l.intensity * 2.2 : l.intensity * 2.6,
            l.distance,
            l.type === 'area' ? 1.0 : 1.5
          );
          point.castShadow = Boolean(l.castShadow);
          lNode.add(point);
        }
        lightsGroup.add(lNode);
      }
      if (lightsGroup.children.length > 0) {
        cleanGroup.add(lightsGroup);
      }
    }
  }

  cleanGroup.updateMatrixWorld(true);
  return { cleanGroup, animations };
}

/** 為了 USDZ 相容性，將 MeshPhysicalMaterial 降級為 MeshStandardMaterial */
function downgradePhysicalToStandard(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    const nextMats = mats.map((mat) => {
      if (mat instanceof THREE.MeshPhysicalMaterial) {
        return new THREE.MeshStandardMaterial({
          color: mat.color,
          map: mat.map,
          roughness: mat.roughness,
          metalness: mat.metalness,
          roughnessMap: mat.roughnessMap,
          metalnessMap: mat.metalnessMap,
          normalMap: mat.normalMap,
          bumpMap: mat.bumpMap,
          bumpScale: mat.bumpScale,
          emissive: mat.emissive,
          emissiveIntensity: mat.emissiveIntensity,
          emissiveMap: mat.emissiveMap,
          aoMap: mat.aoMap,
          aoMapIntensity: mat.aoMapIntensity,
          alphaMap: mat.alphaMap,
          opacity: mat.opacity,
          transparent: mat.transparent,
          side: mat.side,
        });
      }
      return mat;
    });
    node.material = Array.isArray(node.material) ? nextMats : nextMats[0];
  });
}

/** 匯出為 .glb 二進位 Blob（供下載或 WebAR model-viewer 使用） */
export async function exportSceneToGLBBlob(
  exportRoot: THREE.Group,
  options: Export3DOptions = {}
): Promise<Blob> {
  const { cleanGroup, animations } = prepareExportGroup(exportRoot, options);
  const exporter = new GLTFExporter();

  // 注意：three.js GLTFExporter 會檢查 options.animations.length，不可傳入 undefined
  const result = await exporter.parseAsync(cleanGroup, {
    binary: true,
    onlyVisible: !options.includeHidden,
    maxTextureSize: options.maxTextureSize ?? 2048,
    animations: options.includeAnimations === false ? [] : animations,
  });

  if (result instanceof ArrayBuffer) {
    return new Blob([result], { type: 'model/gltf-binary' });
  }
  throw new Error('GLB 匯出格式異常，預期為二進位 ArrayBuffer。');
}

/** 匯出為 .glb 格式（完整保留動畫片段與骨架綁定） */
export async function exportSceneToGLB(
  exportRoot: THREE.Group,
  filename = 'mazyhome-model.glb',
  options: Export3DOptions = {}
): Promise<void> {
  const blob = await exportSceneToGLBBlob(exportRoot, options);
  triggerDownload(blob, filename);
}

/** 匯出為 .gltf JSON 文字格式 */
export async function exportSceneToGLTF(
  exportRoot: THREE.Group,
  filename = 'mazyhome-model.gltf',
  options: Export3DOptions = {}
): Promise<void> {
  const { cleanGroup, animations } = prepareExportGroup(exportRoot, options);
  const exporter = new GLTFExporter();

  const result = await exporter.parseAsync(cleanGroup, {
    binary: false,
    onlyVisible: !options.includeHidden,
    maxTextureSize: options.maxTextureSize ?? 2048,
    animations: options.includeAnimations === false ? [] : animations,
  });

  const json = JSON.stringify(result, null, 2);
  const blob = new Blob([json], { type: 'model/gltf+json' });
  triggerDownload(blob, filename);
}

/** 匯出為 .usdz 二進位 Blob（供下載或 iOS AR Quick Look 使用） */
export async function exportSceneToUSDZBlob(
  exportRoot: THREE.Group,
  options: Export3DOptions = {}
): Promise<Blob> {
  const { cleanGroup } = prepareExportGroup(exportRoot, {
    ...options,
    includeLights: false,
  });
  downgradePhysicalToStandard(cleanGroup);
  const exporter = new USDZExporter();

  const arrayBuffer = await exporter.parseAsync(cleanGroup);
  return new Blob([arrayBuffer], { type: 'model/vnd.usdz+zip' });
}

/** 匯出為 .usdz 格式（相容 iOS Quick Look 與其他 3D 軟體） */
export async function exportSceneToUSDZ(
  exportRoot: THREE.Group,
  filename = 'mazyhome-model.usdz',
  options: Export3DOptions = {}
): Promise<void> {
  const blob = await exportSceneToUSDZBlob(exportRoot, options);
  triggerDownload(blob, filename);
}

/** 匯出為 Wavefront .obj 格式 */
export async function exportSceneToOBJ(
  exportRoot: THREE.Group,
  filename = 'mazyhome-model.obj',
  options: Export3DOptions = {}
): Promise<void> {
  const { cleanGroup } = prepareExportGroup(exportRoot, options);
  const exporter = new OBJExporter();
  const text = exporter.parse(cleanGroup);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, filename);
}
