/**
 * 雲端 AR 模型上傳工具（使用 Supabase Storage REST API，無須額外套件）
 * 與 D:\Gemini\mazydesign 共用 ar-models bucket，讓包含匯入 GLB 與繪製牆體的
 * 完整合併模型也能產生極短、高辨識率的 QR Code 供手機即時掃描開啟 AR！
 */

const SUPABASE_BUCKET = 'ar-models';

export function isCloudArUploadConfigured(): boolean {
  const url = import.meta.env.VITE_MAZY_SUPABASE_URL;
  const key = import.meta.env.VITE_MAZY_SUPABASE_ANON_KEY;
  return Boolean(url && key && String(url).trim() && String(key).trim());
}

/** 上傳單一 GLB / USDZ Blob 至 Supabase Storage 並回傳公開網址 */
export async function uploadArBlobToSupabase(
  blob: Blob,
  filename: string
): Promise<string> {
  const supabaseUrl = String(import.meta.env.VITE_MAZY_SUPABASE_URL || '').replace(/\/+$/, '');
  const supabaseAnonKey = String(import.meta.env.VITE_MAZY_SUPABASE_ANON_KEY || '').trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('尚未設定雲端儲存環境變數（VITE_MAZY_SUPABASE_URL / VITE_MAZY_SUPABASE_ANON_KEY）。');
  }

  const uniquePrefix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectPath = `mazyhome/${uniquePrefix}_${safeName}`;
  const contentType =
    blob.type ||
    (safeName.toLowerCase().endsWith('.usdz')
      ? 'model/vnd.usdz+zip'
      : 'model/gltf-binary');

  const uploadEndpoint = `${supabaseUrl}/storage/v1/object/${SUPABASE_BUCKET}/${objectPath}`;
  const res = await fetch(uploadEndpoint, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${supabaseAnonKey}`,
      'Content-Type': contentType,
      'x-upsert': 'false',
      'cache-control': '3600',
    },
    body: blob,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`雲端上傳失敗 (${res.status}): ${errText}`);
  }

  const buster = Date.now().toString().slice(-6);
  return `${supabaseUrl}/storage/v1/object/public/${SUPABASE_BUCKET}/${objectPath}?v=${buster}`;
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
