/**
 * 雲端 AR 模型上傳工具（使用 Supabase Storage REST API，無須額外套件）
 * - 與 D:\Gemini\mazydesign 共用 ar-models bucket
 * - 內建「自動清理覆蓋機制」：每次上傳新版前自動刪除同裝置上一筆暫存的 .glb / .usdz，
 *   避免舊檔在 Supabase Storage 無限累積（且不刪除剛產生的連結，確保手機掃描下載不會中斷）。
 */

const SUPABASE_BUCKET = 'ar-models';
const SESSION_ID_KEY = 'mazyhome_ar_session_id';
const LAST_PATHS_KEY = 'mazyhome_last_ar_paths';

function getSupabaseConfig(): { url: string; key: string } {
  const url = String(import.meta.env.VITE_MAZY_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = String(import.meta.env.VITE_MAZY_SUPABASE_ANON_KEY || '').trim();
  return { url, key };
}

export function isCloudArUploadConfigured(): boolean {
  const { url, key } = getSupabaseConfig();
  return Boolean(url && key);
}

function getOrCreateSessionId(): string {
  if (typeof localStorage === 'undefined') return 'anon';
  let sid = localStorage.getItem(SESSION_ID_KEY);
  if (!sid) {
    sid = `mh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem(SESSION_ID_KEY, sid);
  }
  return sid;
}

function getLastUploadedPaths(): Record<string, string> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(LAST_PATHS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveLastUploadedPath(slot: 'glb' | 'usdz', path: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const map = getLastUploadedPaths();
    map[slot] = path;
    localStorage.setItem(LAST_PATHS_KEY, JSON.stringify(map));
  } catch {
    // 忽略 localStorage 寫入例外
  }
}

/** 刪除 Supabase Storage 中指定的舊暫存檔 */
export async function deleteArObjectFromSupabase(objectPath: string): Promise<boolean> {
  const { url, key } = getSupabaseConfig();
  if (!url || !key || !objectPath) return false;
  try {
    const endpoint = `${url}/storage/v1/object/${SUPABASE_BUCKET}/${objectPath}`;
    const res = await fetch(endpoint, {
      method: 'DELETE',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * 上傳單一 GLB / USDZ Blob 至 Supabase Storage 並回傳公開網址
 * 自動依 slot（glb / usdz）刪除該裝置上一筆舊檔，確保每個裝置永遠只保留最新一組檔案
 */
export async function uploadArBlobToSupabase(
  blob: Blob,
  filename: string
): Promise<string> {
  const { url: supabaseUrl, key: supabaseAnonKey } = getSupabaseConfig();

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('尚未設定雲端儲存環境變數（VITE_MAZY_SUPABASE_URL / VITE_MAZY_SUPABASE_ANON_KEY）。');
  }

  const isUsdz = filename.toLowerCase().endsWith('.usdz');
  const slot: 'glb' | 'usdz' = isUsdz ? 'usdz' : 'glb';
  const sessionId = getOrCreateSessionId();
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const prevPath = getLastUploadedPaths()[slot];

  // 先嘗試直接覆蓋同路徑（x-upsert: true）；若權限拒絕 UPDATE RLS，則改用新檔名上傳並刪除舊檔
  const fixedPath = `mazyhome/sessions/${sessionId}/${safeName}`;
  const contentType =
    blob.type || (isUsdz ? 'model/vnd.usdz+zip' : 'model/gltf-binary');

  let finalPath = fixedPath;
  let res = await fetch(
    `${supabaseUrl}/storage/v1/object/${SUPABASE_BUCKET}/${fixedPath}`,
    {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        'Content-Type': contentType,
        'x-upsert': 'true',
        'cache-control': '60',
      },
      body: blob,
    }
  );

  if (!res.ok) {
    // 備援方案（anon 無 UPDATE 權限時）：上傳帶時間戳新檔 + 背景刪除上一筆舊檔
    const fallbackPath = `mazyhome/sessions/${sessionId}/${Date.now()}_${safeName}`;
    finalPath = fallbackPath;
    res = await fetch(
      `${supabaseUrl}/storage/v1/object/${SUPABASE_BUCKET}/${fallbackPath}`,
      {
        method: 'POST',
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          'Content-Type': contentType,
          'x-upsert': 'false',
          'cache-control': '60',
        },
        body: blob,
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(`雲端上傳失敗 (${res.status}): ${errText}`);
    }

    if (prevPath && prevPath !== finalPath) {
      deleteArObjectFromSupabase(prevPath).catch(() => {});
    }
  } else if (prevPath && prevPath !== finalPath) {
    deleteArObjectFromSupabase(prevPath).catch(() => {});
  }

  saveLastUploadedPath(slot, finalPath);
  const buster = Date.now().toString().slice(-6);
  return `${supabaseUrl}/storage/v1/object/public/${SUPABASE_BUCKET}/${finalPath}?v=${buster}`;
}

/** 組合直連真實雲端 GLB / USDZ 檔案的短網址（QR Code 極度清晰易掃描） */
export function buildCloudArViewerUrl(
  baseOriginUrl: string,
  glbUrl: string,
  usdzUrl?: string
): string {
  const cleanOrigin = (baseOriginUrl.trim() || window.location.origin).replace(/\/+$/, '');
  try {
    const u = new URL(cleanOrigin);
    u.searchParams.set('mode', 'ar');
    u.searchParams.set('glb', glbUrl);
    if (usdzUrl) u.searchParams.set('usdz', usdzUrl);
    u.hash = '';
    return u.toString();
  } catch {
    const params = new URLSearchParams({ mode: 'ar', glb: glbUrl });
    if (usdzUrl) params.set('usdz', usdzUrl);
    return `${cleanOrigin}/?${params.toString()}`;
  }
}
