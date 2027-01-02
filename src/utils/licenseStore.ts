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

/** 判斷授權紀錄是否為試用金鑰（7 天內皆視為試用，不自動享有 Pro 全權限） */
export function isTrialLicense(rec: LicenseRecord | null): boolean {
  if (!rec) return true;
  return (rec.validDays || 0) <= 7;
}

/** 遮罩顯示金鑰（例如 imazy••••••LJE），兼顧安全與辨識度 */
export function maskLicenseKey(key: string): string {
  const k = (key || '').trim();
  if (k.length <= 9) return k;
  return `${k.slice(0, 5)}••••••${k.slice(-3)}`;
}

/**
 * 首次啟用成功後，寄送 Email 通知金鑰持有人（若已寄過同組金鑰則不再重複寄送）
 */
export async function sendLicenseActivatedEmail(
  rec: LicenseRecord
): Promise<boolean> {
  const to = (rec.holderEmail || '').trim();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return false;

  const sentFlagKey = `mazyhome_lic_mail_sent_${rec.key}`;
  try {
    if (localStorage.getItem(sentFlagKey) === '1') return false;
  } catch {
    // ignore storage errors
  }

  const webOrigin = (
    (import.meta.env.VITE_MAZY_WEB_ORIGIN as string | undefined)?.trim() ||
    'https://mazyhome.vercel.app'
  ).replace(/\/+$/, '');
  const endpoint = isDesktopApp()
    ? `${webOrigin}/api/send-registration-email`
    : '/api/send-registration-email';

  const tierLabel = isTrialLicense(rec) ? '試用授權版' : '專業版 (Pro)';
  const expText = rec.expiresAt
    ? new Date(rec.expiresAt).toLocaleDateString('zh-TW')
    : '無期限';
  const activatedAt = new Date().toLocaleString('zh-TW');

  const subject = `【MazyHome】您的桌面版授權金鑰已成功啟用（${tierLabel}）`;
  const text = [
    `親愛的 ${rec.holderName || '用戶'} 您好：`,
    '',
    '感謝您使用 MazyHome！您的桌面安裝版授權金鑰已於剛剛成功啟用：',
    '',
    `• 授權金鑰：${maskLicenseKey(rec.key)}`,
    `• 授權等級：${tierLabel}`,
    `• 啟用時間：${activatedAt}`,
    `• 有效期限至：${expText}`,
    '',
    '提醒您：請妥善保管您的授權金鑰；若非您本人操作或使用上有任何需要協助之處，請隨時回覆此信或聯繫系統信箱 imazylab@gmail.com，我們將竭誠為您處理。',
    '',
    '© 2026 imazylab. All rights reserved.',
  ].join('\n');

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, subject, text }),
    });
    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as { sent?: boolean };
      if (data?.sent) {
        try {
          localStorage.setItem(sentFlagKey, '1');
        } catch {
          // ignore
        }
        return true;
      }
    }
  } catch {
    // 寄信失敗不阻斷使用者啟用與進入軟體
  }
  return false;
}

/**
 * 管理員核發金鑰時，寄送完整 18 碼啟用金鑰 Email 給購買者／申請者
 */
export async function sendLicenseIssuedEmail(
  rec: LicenseRecord
): Promise<{ sent: boolean; message?: string }> {
  const to = (rec.holderEmail || '').trim();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { sent: false, message: '未填寫有效的收件人 Email。' };
  }

  const webOrigin = (
    (import.meta.env.VITE_MAZY_WEB_ORIGIN as string | undefined)?.trim() ||
    'https://mazyhome.vercel.app'
  ).replace(/\/+$/, '');
  const endpoint = isDesktopApp()
    ? `${webOrigin}/api/send-registration-email`
    : '/api/send-registration-email';

  const tierLabel = isTrialLicense(rec) ? '試用授權版' : '專業版 (Pro)';
  const expText = rec.expiresAt
    ? new Date(rec.expiresAt).toLocaleDateString('zh-TW')
    : '無期限';

  const subject = `【MazyHome】您的桌面版 18 碼授權啟用金鑰（${tierLabel}）`;
  const text = [
    `親愛的 ${rec.holderName || '用戶'} 您好：`,
    '',
    '感謝您申請／訂閱 MazyHome 桌面安裝版！以下為您的專屬 18 碼授權啟用金鑰：',
    '',
    `• 授權金鑰：${rec.key}`,
    `• 授權等級：${tierLabel}（${rec.validDays} 天）`,
    `• 有效期限至：${expText}`,
    '',
    '使用方式：開啟 MazyHome Windows 桌面版 App，於啟用畫面貼上上方 18 碼金鑰即可直接登入使用。',
    '',
    '重要提醒：此金鑰屬於您的個人授權，請妥善保管、切勿任意外流。如有任何安裝、啟用或使用上的疑問需要幫助，歡迎隨時回覆此信或聯繫 imazylab@gmail.com 要求系統協助！',
    '',
    '© 2026 imazylab. All rights reserved.',
  ].join('\n');

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, subject, text }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      sent?: boolean;
      message?: string;
    };
    return { sent: Boolean(res.ok && data?.sent), message: data?.message };
  } catch (err) {
    return {
      sent: false,
      message: err instanceof Error ? err.message : '寄送失敗',
    };
  }
}

export type LicenseStatusNoticeKind = 'revoked' | 'restored' | 'deleted' | 'expired';

const EXPIRED_MAIL_SENT_KEY = 'mazyhome_license_expired_mail_sent_v1';

function loadExpiredMailSentSet(): Set<string> {
  try {
    const raw = localStorage.getItem(EXPIRED_MAIL_SENT_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function markExpiredMailSent(key: string): void {
  try {
    const set = loadExpiredMailSentSet();
    set.add(key);
    localStorage.setItem(EXPIRED_MAIL_SENT_KEY, JSON.stringify([...set]));
  } catch {
    // ignore storage errors
  }
}

/**
 * 授權狀態異動（停用、恢復、刪除、到期）時，寄送 Email 主動通知金鑰持有人
 */
export async function sendLicenseStatusEmail(
  rec: LicenseRecord,
  kind: LicenseStatusNoticeKind
): Promise<{ sent: boolean; message?: string }> {
  const to = (rec.holderEmail || '').trim();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { sent: false, message: '未填寫有效的收件人 Email。' };
  }

  const dedupeKey = `${rec.key}:${rec.expiresAt || ''}`;
  if (kind === 'expired' && loadExpiredMailSentSet().has(dedupeKey)) {
    return { sent: false, message: '此組金鑰的到期通知已寄送過。' };
  }

  const webOrigin = (
    (import.meta.env.VITE_MAZY_WEB_ORIGIN as string | undefined)?.trim() ||
    'https://mazyhome.vercel.app'
  ).replace(/\/+$/, '');
  const endpoint = isDesktopApp()
    ? `${webOrigin}/api/send-registration-email`
    : '/api/send-registration-email';

  const masked = maskLicenseKey(rec.key);
  const expText = rec.expiresAt
    ? new Date(rec.expiresAt).toLocaleDateString('zh-TW')
    : '無期限';
  const greeting = `親愛的 ${rec.holderName || '用戶'} 您好：`;
  const footer =
    '如有任何疑問、需要續訂或重新啟用協助，請隨時回覆此信或聯繫 imazylab@gmail.com。\n\n© 2026 imazylab. All rights reserved.';

  const contentMap: Record<LicenseStatusNoticeKind, { subject: string; body: string[] }> = {
    revoked: {
      subject: '【MazyHome】您的桌面版授權金鑰已被停用',
      body: [
        `您的 MazyHome 桌面版授權金鑰（${masked}）已由管理員停用，目前無法登入使用。`,
        `• 原有效期限至：${expText}`,
        '若此停用並非您的預期，或需要恢復使用權限，請聯繫我們協助處理。',
      ],
    },
    restored: {
      subject: '【MazyHome】您的桌面版授權金鑰已重新啟用',
      body: [
        `您的 MazyHome 桌面版授權金鑰（${masked}）已由管理員重新啟用，現在可繼續登入使用。`,
        `• 有效期限至：${expText}`,
      ],
    },
    deleted: {
      subject: '【MazyHome】您的桌面版授權金鑰紀錄已被刪除',
      body: [
        `您的 MazyHome 桌面版授權金鑰（${masked}）已由管理員從系統中刪除，桌面版將無法再使用此金鑰登入。`,
        '若您需要繼續使用 MazyHome 桌面版，請重新申請或訂閱授權金鑰。',
      ],
    },
    expired: {
      subject: '【MazyHome】您的桌面版授權金鑰已到期',
      body: [
        `您的 MazyHome 桌面版授權金鑰（${masked}）已於 ${expText} 到期，桌面版目前已鎖定並需重新啟用授權。`,
        '如需續訂或升級正式版授權，歡迎隨時聯繫我們。',
      ],
    },
  };

  const { subject, body } = contentMap[kind];
  const text = [greeting, '', ...body, '', footer].join('\n');

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, subject, text }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      sent?: boolean;
      message?: string;
    };
    const ok = Boolean(res.ok && data?.sent);
    if (ok && kind === 'expired') {
      markExpiredMailSent(dedupeKey);
    }
    return { sent: ok, message: data?.message };
  } catch (err) {
    return {
      sent: false,
      message: err instanceof Error ? err.message : '寄送失敗',
    };
  }
}

/** 驗證桌面版輸入的 imazy 18 碼金鑰（嚴格以雲端 Supabase 為準，防止本機偽造或已停用金鑰繼續使用） */
export async function verifyDesktopLicenseKey(rawInput: string): Promise<{
  ok: boolean;
  record?: LicenseRecord;
  error?: string;
  expired?: boolean;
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
        return {
          ok: false,
          error:
            '雲端資料庫尚未建立 mazyhome_licenses 資料表，請管理員先至 Supabase SQL Editor 執行建表 SQL 後再驗證。',
        };
      }
      if (!res.ok) {
        return {
          ok: false,
          error: `雲端授權驗證失敗（HTTP ${res.status}），請稍後再試或聯繫 imazylab@gmail.com。`,
        };
      }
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
      if (!Array.isArray(rows) || rows.length === 0) {
        return {
          ok: false,
          error: '查無此金鑰紀錄，或該金鑰已被管理員刪除。請確認訂閱狀態或聯繫 imazylab@gmail.com。',
        };
      }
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
        return { ok: false, expired: true, error: '此金鑰已過期，請續訂後重新啟用。' };
      }
      saveDesktopActivation(rec);
      return { ok: true, record: rec };
    } catch {
      return {
        ok: false,
        error: '無法連線至雲端授權伺服器，請確認網路連線後再試。',
      };
    }
  }

  return {
    ok: false,
    error: '系統尚未設定雲端授權資料庫連線，無法驗證金鑰。',
  };
}
