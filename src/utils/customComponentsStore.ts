import type { ModelPartInfo } from '../types/scene';

export interface CustomComponentCategory {
  id: string;
  label: string;
}

export interface CustomComponentItem {
  id: string;
  name: string;
  format: 'glb' | 'gltf' | 'fbx' | 'usdz';
  categoryId: string;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  defaultRotationDeg?: number;
  rawWidthM: number;
  rawDepthM: number;
  rawHeightM: number;
  baseScale: number;
  topViewDataUrl?: string;
  parts?: ModelPartInfo[];
  createdAt: string;
}

const ITEMS_KEY = 'mazyhome_custom_components_v1';
const CATS_KEY = 'mazyhome_custom_categories_v1';
const IDB_NAME = 'mazyhome_custom_models_idb';
const IDB_STORE = 'blobs';

const memoryBlobs = new Map<string, Blob>();
const cachedObjectUrls = new Map<string, string>();

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function putBlobToIdb(id: string, blob: Blob): Promise<void> {
  memoryBlobs.set(id, blob);
  const db = await openIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function getBlobFromIdb(id: string): Promise<Blob | null> {
  const mem = memoryBlobs.get(id);
  if (mem) return mem;
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => {
        const res = req.result;
        resolve(res instanceof Blob ? res : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function deleteBlobFromIdb(id: string): Promise<void> {
  memoryBlobs.delete(id);
  const prevUrl = cachedObjectUrls.get(id);
  if (prevUrl) {
    URL.revokeObjectURL(prevUrl);
    cachedObjectUrls.delete(id);
  }
  const db = await openIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function loadCustomCategories(): CustomComponentCategory[] {
  try {
    const raw = localStorage.getItem(CATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomCategory(label: string): CustomComponentCategory {
  const trimmed = label.trim();
  const list = loadCustomCategories();
  const existing = list.find(
    (c) => c.label.trim().toLowerCase() === trimmed.toLowerCase()
  );
  if (existing) return existing;
  const created: CustomComponentCategory = {
    id: `custom-cat-${Date.now().toString(36)}`,
    label: trimmed,
  };
  try {
    localStorage.setItem(CATS_KEY, JSON.stringify([...list, created]));
  } catch {
    // ignore storage quota errors
  }
  return created;
}

export function loadCustomComponents(): CustomComponentItem[] {
  try {
    const raw = localStorage.getItem(ITEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveCustomComponent(
  item: CustomComponentItem,
  fileBlob: Blob
): Promise<CustomComponentItem[]> {
  await putBlobToIdb(item.id, fileBlob);
  const existing = loadCustomComponents().filter((c) => c.id !== item.id);
  const next = [item, ...existing];
  try {
    localStorage.setItem(ITEMS_KEY, JSON.stringify(next));
  } catch {
    // 若容量不足，嘗試移除 topViewDataUrl 後再儲存
    const slim = next.map((c) =>
      c.id === item.id ? { ...c, topViewDataUrl: undefined } : c
    );
    try {
      localStorage.setItem(ITEMS_KEY, JSON.stringify(slim));
    } catch {
      // ignore
    }
  }
  return next;
}

export async function deleteCustomComponent(
  id: string
): Promise<CustomComponentItem[]> {
  await deleteBlobFromIdb(id);
  const next = loadCustomComponents().filter((c) => c.id !== id);
  try {
    localStorage.setItem(ITEMS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export async function getCustomComponentObjectUrl(
  id: string
): Promise<string | null> {
  const cached = cachedObjectUrls.get(id);
  if (cached) return cached;
  const blob = await getBlobFromIdb(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  cachedObjectUrls.set(id, url);
  return url;
}
