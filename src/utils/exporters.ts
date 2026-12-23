import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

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

/**
 * 驗證並建構純淨的匯出群組：
 * - 僅允許 export-root 內的使用者模型
 * - 嚴禁包含燈光、座標軸、網格地板或相機
 * - 過濾空幾何體避免 glTF accessor 產生 Infinity/NaN
 * - 強制確認材質皆為 MeshStandardMaterial 或 MeshPhysicalMaterial
 */
function prepareExportGroup(exportRoot: THREE.Group): {
  cleanGroup: THREE.Group;
  animations: THREE.AnimationClip[];
} {
  if (exportRoot.name !== 'export-root') {
    throw new Error('匯出根節點名稱必須為 "export-root"。');
  }

  if (exportRoot.children.length === 0) {
    throw new Error('目前場景中沒有任何可匯出的 3D 模型。');
  }

  const cleanGroup = new THREE.Group();
  cleanGroup.name = 'MazyHomeScene';
  const animations: THREE.AnimationClip[] = [];

  exportRoot.children.forEach((child) => {
    // 收集原始子樹上的所有 AnimationClip（支援 SkinnedMesh 與普通動畫）
    let hasSkinnedMesh = false;
    child.traverse((origNode) => {
      if ((origNode as THREE.SkinnedMesh).isSkinnedMesh) {
        hasSkinnedMesh = true;
      }
      const nodeAnims = origNode.userData?.animations;
      if (Array.isArray(nodeAnims)) {
        for (const clip of nodeAnims) {
          if (clip instanceof THREE.AnimationClip) {
            animations.push(clip);
          }
        }
      }
    });

    const cloned = hasSkinnedMesh ? cloneSkinned(child) : child.clone(true);

    // 過濾掉任何非模型輔助節點（燈光、相機、GridHelper、AxesHelper、空幾何等）
    const toRemove: THREE.Object3D[] = [];
    cloned.traverse((node) => {
      // 確保因俯視自動隱藏的天花板在匯出時恢復完整實體
      if (node.name.includes('天花板')) {
        node.visible = true;
      }
      if (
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
        for (const mat of materials) {
          if (
            !(mat instanceof THREE.MeshStandardMaterial) &&
            !(mat instanceof THREE.MeshPhysicalMaterial)
          ) {
            throw new Error(
              `物件 "${node.name || '未命名'}" 使用了不相容的材質，必須為 MeshStandardMaterial 或 MeshPhysicalMaterial。`
            );
          }
        }
      }
    });

    toRemove.forEach((n) => n.parent?.remove(n));
    cleanGroup.add(cloned);
  });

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
  exportRoot: THREE.Group
): Promise<Blob> {
  const { cleanGroup, animations } = prepareExportGroup(exportRoot);
  const exporter = new GLTFExporter();

  // 注意：three.js GLTFExporter 會檢查 options.animations.length，不可傳入 undefined
  const result = await exporter.parseAsync(cleanGroup, {
    binary: true,
    onlyVisible: true,
    maxTextureSize: 2048,
    animations,
  });

  if (result instanceof ArrayBuffer) {
    return new Blob([result], { type: 'model/gltf-binary' });
  }
  throw new Error('GLB 匯出格式異常，預期為二進位 ArrayBuffer。');
}

/** 匯出為 .glb 格式（完整保留動畫片段與骨架綁定） */
export async function exportSceneToGLB(
  exportRoot: THREE.Group,
  filename = 'mazyhome-model.glb'
): Promise<void> {
  const blob = await exportSceneToGLBBlob(exportRoot);
  triggerDownload(blob, filename);
}

/** 匯出為 .usdz 二進位 Blob（供下載或 iOS AR Quick Look 使用） */
export async function exportSceneToUSDZBlob(
  exportRoot: THREE.Group
): Promise<Blob> {
  const { cleanGroup } = prepareExportGroup(exportRoot);
  downgradePhysicalToStandard(cleanGroup);
  const exporter = new USDZExporter();

  const arrayBuffer = await exporter.parseAsync(cleanGroup);
  return new Blob([arrayBuffer], { type: 'model/vnd.usdz+zip' });
}

/** 匯出為 .usdz 格式（相容 iOS Quick Look 與其他 3D 軟體） */
export async function exportSceneToUSDZ(
  exportRoot: THREE.Group,
  filename = 'mazyhome-model.usdz'
): Promise<void> {
  const blob = await exportSceneToUSDZBlob(exportRoot);
  triggerDownload(blob, filename);
}
