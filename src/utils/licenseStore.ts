/**
 * MazyHome 桌面安裝版授權金鑰管理（imazy 開頭 18 碼）
 * - 格式：imazy + 13 碼大寫英數（排除易混淆字元 0/O/1/I），總長度精準 18 碼
 * - 若環境有設定 Supabase，會同步寫入/查詢 mazyhome_licenses 資料表；
 *   若尚未建立雲端表或暫時離線，則自動退回本機 localStorage，確保功能可用不中斷。
 */

export interface LicenseRecord {
  id: string;
  key: string; // imazy + 13 chars = 18 chars
  holderName: string;
  holderEmail: string;
  validDays: number;
  createdAt: string;
  expiresAt: string;
  revoked: boolean;
  note?: string;
}

const LICENSES_STORAGE_KEY = 'mazyhome_licenses_v1';
const DESKTOP_ACTIVATION_KEY = 'mazyhome_desktop_activation_v1';
const KEY_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function isDesktopApp(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.protocol === 'file:' ||
    Boolean(
      (window as unknown as { __MAZY_DESKTOP__?: { isDesktop?: boolean } })
        .__MAZY_DESKTOP__?.isDesktop
    )
  );
}

/** 產生 imazy 開頭的 18 碼授權金鑰 */
export function generateImazyLicenseKey(): string {
  const bytes = new Uint8Array(13);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 13; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let suffix = '';
  for (let i = 0; i < 13; i++) {
    suffix += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
  }
  return `imazy${suffix}`;
}

export function isValidImazyKeyFormat(raw: string): boolean {
  return /^imazy[A-Za-z0-9]{13}$/.test(raw.trim());
}

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = String(import.meta.env.VITE_MAZY_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = String(import.meta.env.VITE_MAZY_SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) return null;
  return { url, key };
}

export function loadLocalLicenses(): LicenseRecord[] {
  try {
    const raw = localStorage.getItem(LICENSES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LicenseRecord[]) : [];
  } catch {
    return [];
  }
}

function saveLocalLicenses(list: LicenseRecord[]): void {
  try {
    localStorage.setItem(LICENSES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export function loadDesktopActivation(): LicenseRecord | null {
  try {
    const raw = localStorage.getItem(DESKTOP_ACTIVATION_KEY);
    if (!raw) return null;
    const rec = JSON.parse(raw) as LicenseRecord;
    if (!rec?.key || rec.revoked) return null;
    if (rec.expiresAt && new Date(rec.expiresAt).getTime() < Date.now()) {
      return null;
    }
    return rec;
  } catch {
    return null;
  }
}

export function saveDesktopActivation(rec: LicenseRecord | null): void {
  try {
    if (!rec) localStorage.removeItem(DESKTOP_ACTIVATION_KEY);
    else localStorage.setItem(DESKTOP_ACTIVATION_KEY, JSON.stringify(rec));
  } catch {
    // ignore
  }
}

export async function fetchAllLicenses(): Promise<{
  list: LicenseRecord[];
  source: 'cloud' | 'local';
}> {
  const local = loadLocalLicenses();
  const cfg = getSupabaseConfig();
  if (!cfg) return { list: local, source: 'local' };

  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/mazyhome_licenses?select=*&order=created_at.desc`,
      {
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
        },
      }
    );
    if (!res.ok) return { list: local, source: 'local' };
    const rows = (await res.json()) as Array<{
      id: string;
      license_key: string;
      holder_name?: string;
      holder_email?: string;
      valid_days?: number;
      created_at?: string;
      expires_at?: string;
      revoked?: boolean;
      note?: string;
    }>;
    if (!Array.isArray(rows)) return { list: local, source: 'local' };
    const mapped: LicenseRecord[] = rows.map((r) => ({
      id: r.id,
      key: r.license_key,
      holderName: r.holder_name || '',
      holderEmail: r.holder_email || '',
      validDays: r.valid_days || 365,
      createdAt: r.created_at || new Date().toISOString(),
      expiresAt:
        r.expires_at ||
        new Date(Date.now() + 365 * 86400 * 1000).toISOString(),
      revoked: Boolean(r.revoked),
      note: r.note || '',
    }));
    saveLocalLicenses(mapped);
    return { list: mapped, source: 'cloud' };
  } catch {
    return { list: local, source: 'local' };
  }
}

export async function createLicenseRecord(params: {
  holderName: string;
  holderEmail: string;
  validDays: number;
  note?: string;
}): Promise<{ record: LicenseRecord; synced: boolean }> {
  const now = new Date();
  const days = Math.max(1, Math.min(3650, Math.round(params.validDays || 365)));
  const record: LicenseRecord = {
    id: `lic_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    key: generateImazyLicenseKey(),
    holderName: params.holderName.trim() || '訂閱用戶',
    holderEmail: params.holderEmail.trim(),
    validDays: days,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + days * 86400 * 1000).toISOString(),
    revoked: false,
    note: params.note?.trim() || '',
  };

  const next = [record, ...loadLocalLicenses()];
  saveLocalLicenses(next);

  const cfg = getSupabaseConfig();
  if (!cfg) return { record, synced: false };

  try {
    const res = await fetch(`${cfg.url}/rest/v1/mazyhome_licenses`, {
      method: 'POST',
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        id: record.id,
        license_key: record.key,
        holder_name: record.holderName,
        holder_email: record.holderEmail,
        valid_days: record.validDays,
        created_at: record.createdAt,
        expires_at: record.expiresAt,
        revoked: false,
        note: record.note,
      }),
    });
    return { record, synced: res.ok };
  } catch {
    return { record, synced: false };
  }
}

export async function updateLicenseRevoked(
  id: string,
  revoked: boolean
): Promise<LicenseRecord[]> {
  const next = loadLocalLicenses().map((item) =>
    item.id === id ? { ...item, revoked } : item
  );
  saveLocalLicenses(next);

  const cfg = getSupabaseConfig();
  if (cfg) {
    await fetch(
      `${cfg.url}/rest/v1/mazyhome_licenses?id=eq.${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ revoked }),
      }
    ).catch(() => {});
  }
  return next;
}

export async function deleteLicenseRecord(id: string): Promise<LicenseRecord[]> {
  const next = loadLocalLicenses().filter((item) => item.id !== id);
  saveLocalLicenses(next);

  const cfg = getSupabaseConfig();
  if (cfg) {
    await fetch(
      `${cfg.url}/rest/v1/mazyhome_licenses?id=eq.${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
        },
      }
    ).catch(() => {});
  }
  return next;
}

/** 驗證桌面版輸入的 imazy 18 碼金鑰（優先查詢雲端 Supabase，退回本機記錄） */
export async function verifyDesktopLicenseKey(rawInput: string): Promise<{
  ok: boolean;
  record?: LicenseRecord;
  error?: string;
}> {
  const trimmed = rawInput.trim();
  if (!isValidImazyKeyFormat(trimmed)) {
    return {
      ok: false,
      error: '金鑰格式錯誤：必須為 imazy 開頭的 18 碼英數字（例如 imazy8K3M9P2X7Q4R1）。',
    };
  }

  const normalized = `imazy${trimmed.slice(5).toUpperCase()}`;
  const cfg = getSupabaseConfig();
  let cloudTableMissing = false;
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/mazyhome_licenses?license_key=eq.${encodeURIComponent(
          normalized
        )}&select=*&limit=1`,
        {
          headers: {
            apikey: cfg.key,
            Authorization: `Bearer ${cfg.key}`,
          },
        }
      );
      if (res.status === 404) {
        cloudTableMissing = true;
      } else if (res.ok) {
        const rows = (await res.json()) as Array<{
          id: string;
          license_key: string;
          holder_name?: string;
          holder_email?: string;
          valid_days?: number;
          created_at?: string;
          expires_at?: string;
          revoked?: boolean;
          note?: string;
        }>;
        if (Array.isArray(rows) && rows.length > 0) {
          const r = rows[0];
          const rec: LicenseRecord = {
            id: r.id,
            key: r.license_key,
            holderName: r.holder_name || '',
            holderEmail: r.holder_email || '',
            validDays: r.valid_days || 365,
            createdAt: r.created_at || new Date().toISOString(),
            expiresAt: r.expires_at || '',
            revoked: Boolean(r.revoked),
            note: r.note || '',
          };
          if (rec.revoked) {
            return { ok: false, error: '此金鑰已被停用，請聯繫 imazylab@gmail.com。' };
          }
          if (rec.expiresAt && new Date(rec.expiresAt).getTime() < Date.now()) {
            return { ok: false, error: '此金鑰已過期，請續訂後重新啟用。' };
          }
          saveDesktopActivation(rec);
          return { ok: true, record: rec };
        }
      }
    } catch {
      // fall back to local cache
    }
  }

  const localMatch = loadLocalLicenses().find(
    (item) => item.key.toLowerCase() === normalized.toLowerCase()
  );
  if (!localMatch) {
    return {
      ok: false,
      error: cloudTableMissing
        ? '雲端資料庫尚未建立 mazyhome_licenses 資料表，請管理員先至 Supabase SQL Editor 執行建表 SQL 後再驗證。'
        : '查無此金鑰紀錄，請確認是否已購買訂閱或聯繫管理員核發。',
    };
  }
  if (localMatch.revoked) {
    return { ok: false, error: '此金鑰已被停用，請聯繫 imazylab@gmail.com。' };
  }
  if (
    localMatch.expiresAt &&
    new Date(localMatch.expiresAt).getTime() < Date.now()
  ) {
    return { ok: false, error: '此金鑰已過期，請續訂後重新啟用。' };
  }
  saveDesktopActivation(localMatch);
  return { ok: true, record: localMatch };
}
