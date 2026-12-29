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

function getVerifySecret(serviceRoleKey: string): string {
  return (process.env.MAZY_VERIFY_SECRET || serviceRoleKey).trim();
}

function getRequestOrigin(req: any): string {
  const originHeader = String(req.headers?.origin || '').trim();
  if (/^https?:\/\//i.test(originHeader)) {
    return originHeader.replace(/\/+$/, '');
  }
  const proto = String(req.headers?.['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers?.['x-forwarded-host'] || req.headers?.host || '').split(',')[0].trim();
  if (host) {
    return `${proto}://${host}`;
  }
  return 'https://mazyhome.vercel.app';
}

function createVerifyToken(
  payload: { id: string; email: string; trialDays: number; exp: number },
  secret: string
): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyEmailToken(
  token: string,
  secret: string
): { valid: true; payload: { id: string; email: string; trialDays: number; exp: number } } | { valid: false; reason: string } {
  const parts = String(token || '').trim().split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: '驗證連結格式無效，請重新申請或重寄確認信。' };
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: '驗證連結簽章無效，請重新申請或重寄確認信。' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed?.email || !parsed?.exp || Date.now() > Number(parsed.exp)) {
      return { valid: false, reason: '此確認連結已超過 24 小時效期，請於登入畫面點擊「重新寄送確認信」。' };
    }
    return {
      valid: true,
      payload: {
        id: String(parsed.id || ''),
        email: String(parsed.email).trim().toLowerCase(),
        trialDays: Math.max(1, Math.min(365, Math.round(Number(parsed.trialDays) || 7))),
        exp: Number(parsed.exp),
      },
    };
  } catch {
    return { valid: false, reason: '無法解析驗證連結內容，請重新寄送確認信。' };
  }
}

function isPendingEmailVerification(row: MazyMemberRow): boolean {
  return row.provider === 'email' && Boolean(row.suspended) && !row.expires_at;
}

function toPublicUser(row: MazyMemberRow) {
  const emailVerified = !isPendingEmailVerification(row);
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
    emailVerified,
    profession: row.profession || '',
    company: row.company || '',
    phone: row.phone || '',
  };
}

function checkAccess(row: MazyMemberRow): { blocked: boolean; code?: string; reason?: string } {
  if (row.role === 'admin') return { blocked: false };
  if (isPendingEmailVerification(row)) {
    return {
      blocked: true,
      code: 'EMAIL_NOT_VERIFIED',
      reason: '此帳號尚未完成信箱驗證，請先至您的電子信箱點擊確認連結後再登入。',
    };
  }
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
  const verifySecret = getVerifySecret(serviceRoleKey);

  // 點擊信箱確認連結開通帳號（不需前端傳 email，直接從簽章 token 取得）
  if (action === 'verify-email') {
    const token = String(body.token || '').trim();
    const verified = verifyEmailToken(token, verifySecret);
    if (!verified.valid) {
      return res.status(400).json({ ok: false, message: verified.reason });
    }
    const { email: tokenEmail, trialDays } = verified.payload;
    try {
      const lookupRes = await fetch(
        `${supabaseUrl}/rest/v1/mazyhome_members?email=eq.${encodeURIComponent(tokenEmail)}&select=*`,
        { headers }
      );
      if (!lookupRes.ok) {
        return res.status(500).json({ ok: false, message: '讀取會員資料失敗，請稍後再試。' });
      }
      const rows = (await lookupRes.json().catch(() => [])) as MazyMemberRow[];
      const target = rows[0];
      if (!target) {
        return res.status(404).json({ ok: false, message: '查無此會員帳號，可能已被刪除，請重新註冊。' });
      }
      if (!isPendingEmailVerification(target)) {
        return res.status(200).json({
          ok: true,
          alreadyVerified: true,
          user: toPublicUser(target),
          message: '此信箱已完成驗證開通，您可直接登入使用。',
        });
      }
      const expiresAt = new Date(Date.now() + trialDays * 86400 * 1000).toISOString();
      const patchRes = await fetch(
        `${supabaseUrl}/rest/v1/mazyhome_members?id=eq.${encodeURIComponent(target.id)}`,
        {
          method: 'PATCH',
          headers: {
            ...headers,
            Prefer: 'return=representation',
          },
          body: JSON.stringify({
            suspended: false,
            expires_at: expiresAt,
          }),
        }
      );
      const updated = (await patchRes.json().catch(() => [])) as MazyMemberRow[];
      if (!patchRes.ok || !Array.isArray(updated) || !updated[0]) {
        return res.status(500).json({ ok: false, message: '開通帳號失敗，請稍後再試。' });
      }
      return res.status(200).json({
        ok: true,
        user: toPublicUser(updated[0]),
        message: '信箱驗證成功！您的 MazyHome 帳號已開通，現在即可登入使用。',
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, message: err?.message || '驗證信箱時發生異常' });
    }
  }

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

      // 先以「待信箱驗證（suspended: true, expires_at: null）」寫入，待使用者點擊確認連結後才開通並開始計算試用期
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
          expires_at: null,
          suspended: true,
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

      const token = createVerifyToken(
        {
          id: inserted[0].id,
          email: inserted[0].email,
          trialDays,
          exp: Date.now() + 24 * 3600 * 1000,
        },
        verifySecret
      );
      const origin = getRequestOrigin(req);
      const verifyUrl = `${origin}/?verify_email=${encodeURIComponent(token)}`;

      return res.status(200).json({
        ok: true,
        pendingVerification: true,
        verifyUrl,
        user: toPublicUser(inserted[0]),
      });
    }

    if (action === 'resend-verification') {
      if (!existing) {
        return res.status(404).json({ ok: false, message: '查無此註冊信箱，請先註冊帳號。' });
      }
      if (!isPendingEmailVerification(existing)) {
        return res.status(400).json({ ok: false, message: '此帳號已完成驗證開通，請直接登入。' });
      }
      const trialDays = Math.max(1, Math.min(365, Math.round(Number(body.trialDays) || 7)));
      const token = createVerifyToken(
        {
          id: existing.id,
          email: existing.email,
          trialDays,
          exp: Date.now() + 24 * 3600 * 1000,
        },
        verifySecret
      );
      const origin = getRequestOrigin(req);
      const verifyUrl = `${origin}/?verify_email=${encodeURIComponent(token)}`;
      return res.status(200).json({
        ok: true,
        verifyUrl,
        user: toPublicUser(existing),
      });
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
        return res.status(403).json({
          ok: false,
          code: access.code,
          message: access.reason,
        });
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
