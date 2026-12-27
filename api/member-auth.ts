import crypto from 'node:crypto';

/**
 * Vercel Serverless Function: /api/member-auth
 * MazyHome 專屬獨立會員系統（讀寫 public.mazyhome_members），
 * 完全不與共用專案的 auth.users 混用，確保帳號、試用期限與刪除完全獨立。
 *
 * 所需 Vercel 環境變數：
 * - VITE_MAZY_SUPABASE_URL（或 SUPABASE_URL）
 * - SUPABASE_SERVICE_ROLE_KEY
 */

interface MazyMemberRow {
  id: string;
  email: string;
  password_hash: string;
  display_name: string;
  provider: string;
  role: string;
  tier: string;
  expires_at: string | null;
  suspended: boolean;
  profession?: string;
  company?: string;
  phone?: string;
  created_at: string;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function toPublicUser(row: MazyMemberRow) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name || row.email.split('@')[0] || 'Member',
    provider:
      row.provider === 'google'
        ? 'google'
        : row.provider === 'apple'
          ? 'apple'
          : 'email',
    role: row.role === 'admin' ? 'admin' : 'member',
    tier:
      row.tier === 'pro' ? 'pro' : row.tier === 'free' ? 'free' : 'trial',
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    suspended: Boolean(row.suspended),
    emailNotified: true,
    emailVerified: true,
    profession: row.profession || '',
    company: row.company || '',
    phone: row.phone || '',
  };
}

function checkAccess(row: MazyMemberRow): { blocked: boolean; reason?: string } {
  if (row.role === 'admin') return { blocked: false };
  if (row.suspended) {
    return {
      blocked: true,
      reason: '此帳號已被管理員停用，請聯繫系統管理員（imazylab@gmail.com）重新開啟權限。',
    };
  }
  if (row.expires_at) {
    const expMs = Date.parse(row.expires_at);
    if (!Number.isNaN(expMs) && expMs <= Date.now()) {
      return {
        blocked: true,
        reason: `您的會員試用／開放期限已於 ${new Date(expMs).toLocaleDateString('zh-TW')} 到期，帳號已暫停使用。如需延長開放時間，請聯繫管理員（imazylab@gmail.com）。`,
      };
    }
  }
  return { blocked: false };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Method Not Allowed' });
  }

  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_MAZY_SUPABASE_URL ||
    ''
  )
    .replace(/\/+$/, '')
    .trim();
  const serviceRoleKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VITE_SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(500).json({
      ok: false,
      code: 'NOT_CONFIGURED',
      message: '伺服器尚未設定 Supabase 連線金鑰（SUPABASE_SERVICE_ROLE_KEY）。',
    });
  }

  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };

  const body =
    typeof req.body === 'string'
      ? JSON.parse(req.body || '{}')
      : req.body || {};
  const action = String(body.action || '').trim();
  const email = String(body.email || '').trim().toLowerCase();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, message: 'Email 格式不正確。' });
  }

  try {
    // 先查詢 mazyhome_members 是否已有此帳號
    const lookupRes = await fetch(
      `${supabaseUrl}/rest/v1/mazyhome_members?email=eq.${encodeURIComponent(email)}&select=*`,
      { headers }
    );
    if (!lookupRes.ok) {
      const errData = await lookupRes.json().catch(() => ({}));
      const msg = errData?.message || `讀取會員資料失敗 (${lookupRes.status})`;
      if (/mazyhome_members/i.test(msg) && /does not exist|not find/i.test(msg)) {
        return res.status(503).json({
          ok: false,
          code: 'TABLE_MISSING',
          message: '尚未在 Supabase 建立 mazyhome_members 資料表，請先執行建表 SQL。',
        });
      }
      return res.status(500).json({ ok: false, message: msg });
    }

    const existingRows = (await lookupRes.json().catch(() => [])) as MazyMemberRow[];
    const existing = existingRows[0];

    if (action === 'register') {
      if (existing) {
        return res.status(409).json({
          ok: false,
          message: `此 Email（${email}）已在 MazyHome 註冊過，請直接登入或於管理後台刪除後重新註冊。`,
        });
      }

      const displayName = String(body.displayName || '').trim() || email.split('@')[0];
      const password = String(body.password || '');
      if (password.length < 6) {
        return res.status(400).json({ ok: false, message: '密碼長度至少需要 6 個字元。' });
      }

      const trialDays = Math.max(1, Math.min(365, Math.round(Number(body.trialDays) || 7)));
      const expiresAt = new Date(Date.now() + trialDays * 86400 * 1000).toISOString();

      const insertRes = await fetch(`${supabaseUrl}/rest/v1/mazyhome_members`, {
        method: 'POST',
        headers: {
          ...headers,
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          email,
          password_hash: hashPassword(password),
          display_name: displayName,
          provider: 'email',
          role: 'member',
          tier: 'trial',
          expires_at: expiresAt,
          suspended: false,
          profession: String(body.profession || ''),
          company: String(body.company || ''),
          phone: String(body.phone || ''),
        }),
      });

      const inserted = (await insertRes.json().catch(() => [])) as MazyMemberRow[];
      if (!insertRes.ok || !Array.isArray(inserted) || !inserted[0]) {
        return res.status(500).json({
          ok: false,
          message: (inserted as any)?.message || `註冊寫入失敗 (${insertRes.status})`,
        });
      }

      return res.status(200).json({ ok: true, user: toPublicUser(inserted[0]) });
    }

    if (action === 'login') {
      const password = String(body.password || '');
      if (!existing) {
        return res.status(401).json({
          ok: false,
          message: '查無此 MazyHome 會員帳號，請先點擊「免費註冊開始」完成註冊。',
        });
      }
      if (!verifyPassword(password, existing.password_hash)) {
        return res.status(401).json({
          ok: false,
          message: '密碼錯誤，請重新確認。',
        });
      }
      const access = checkAccess(existing);
      if (access.blocked) {
        return res.status(403).json({ ok: false, message: access.reason });
      }
      return res.status(200).json({ ok: true, user: toPublicUser(existing) });
    }

    if (action === 'oauth-sync') {
      const displayName = String(body.displayName || '').trim() || email.split('@')[0];
      const provider = body.provider === 'apple' ? 'apple' : 'google';
      const trialDays = Math.max(1, Math.min(365, Math.round(Number(body.trialDays) || 7)));

      if (existing) {
        const access = checkAccess(existing);
        if (access.blocked) {
          return res.status(403).json({ ok: false, message: access.reason });
        }
        return res.status(200).json({ ok: true, user: toPublicUser(existing) });
      }

      const expiresAt = new Date(Date.now() + trialDays * 86400 * 1000).toISOString();
      const insertRes = await fetch(`${supabaseUrl}/rest/v1/mazyhome_members`, {
        method: 'POST',
        headers: {
          ...headers,
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          email,
          password_hash: hashPassword(crypto.randomBytes(24).toString('hex')),
          display_name: displayName,
          provider,
          role: 'member',
          tier: 'trial',
          expires_at: expiresAt,
          suspended: false,
        }),
      });
      const inserted = (await insertRes.json().catch(() => [])) as MazyMemberRow[];
      if (!insertRes.ok || !Array.isArray(inserted) || !inserted[0]) {
        return res.status(500).json({
          ok: false,
          message: (inserted as any)?.message || '建立 Google 會員資料失敗',
        });
      }
      return res.status(200).json({ ok: true, user: toPublicUser(inserted[0]) });
    }

    return res.status(400).json({ ok: false, message: '無效的操作類型' });
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      message: err?.message || '會員系統處理時發生異常',
    });
  }
}
