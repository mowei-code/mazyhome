/**
 * Vercel Serverless Function: /api/admin-users
 * 直接管理 MazyHome 專屬獨立會員表 public.mazyhome_members（讀取、更新等級與開放期限、停用、永久刪除），
 * 完全不碰另一個共用專案的 auth.users 與資料表，徹底避免混雜與無法刪除的問題。
 *
 * 所需 Vercel 環境變數：
 * - VITE_MAZY_SUPABASE_URL（或 SUPABASE_URL）
 * - SUPABASE_SERVICE_ROLE_KEY
 */

interface MazyMemberRow {
  id: string;
  email: string;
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

function toPublicUser(row: MazyMemberRow) {
  return {
    id: row.id,
    email: String(row.email || '').toLowerCase(),
    displayName: row.display_name || String(row.email || '').split('@')[0] || 'Member',
    provider:
      row.provider === 'google'
        ? 'google'
        : row.provider === 'apple'
          ? 'apple'
          : 'email',
    role: row.role === 'admin' ? 'admin' : 'member',
    tier:
      row.tier === 'pro' ? 'pro' : row.tier === 'free' ? 'free' : 'trial',
    createdAt: row.created_at || new Date().toISOString(),
    expiresAt: row.expires_at ?? null,
    suspended: Boolean(row.suspended),
    emailNotified: true,
    emailVerified: true,
    profession: row.profession || '',
    company: row.company || '',
    phone: row.phone || '',
    source: 'mazyhome_members',
  };
}

export default async function handler(req: any, res: any) {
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
    return res.status(200).json({
      configured: false,
      users: [],
      message:
        '尚未在 Vercel 設定 SUPABASE_SERVICE_ROLE_KEY，暫時無法從管理後台直接讀取或刪除雲端會員。',
    });
  }

  const adminHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };

  if (req.method === 'GET') {
    try {
      const listRes = await fetch(
        `${supabaseUrl}/rest/v1/mazyhome_members?select=id,email,display_name,provider,role,tier,expires_at,suspended,profession,company,phone,created_at&order=created_at.desc`,
        { headers: adminHeaders }
      );
      const data = await listRes.json().catch(() => ({}));
      if (!listRes.ok) {
        const msg = data?.message || `讀取 MazyHome 會員失敗 (${listRes.status})`;
        return res.status(200).json({
          configured: false,
          tableMissing: /mazyhome_members/i.test(msg),
          users: [],
          message: /mazyhome_members/i.test(msg)
            ? '尚未在 Supabase 建立 mazyhome_members 資料表，請先至 Supabase SQL Editor 執行建表 SQL。'
            : msg,
        });
      }

      const rows: MazyMemberRow[] = Array.isArray(data) ? data : [];
      return res.status(200).json({
        configured: true,
        users: rows.map(toPublicUser),
      });
    } catch (err: any) {
      return res.status(500).json({
        configured: true,
        users: [],
        message: err?.message || '讀取 MazyHome 會員清單時發生錯誤',
      });
    }
  }

  if (req.method === 'PATCH') {
    const body =
      typeof req.body === 'string'
        ? JSON.parse(req.body || '{}')
        : req.body || {};
    const userId = String(body.userId || '').trim();
    if (!userId) {
      return res.status(400).json({ updated: false, message: '缺少 userId 參數' });
    }

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (body.tier !== undefined) patch.tier = body.tier;
    if (body.expiresAt !== undefined) patch.expires_at = body.expiresAt;
    if (body.suspended !== undefined) patch.suspended = Boolean(body.suspended);

    try {
      const updRes = await fetch(
        `${supabaseUrl}/rest/v1/mazyhome_members?id=eq.${encodeURIComponent(userId)}`,
        {
          method: 'PATCH',
          headers: {
            ...adminHeaders,
            Prefer: 'return=representation',
          },
          body: JSON.stringify(patch),
        }
      );
      const rows = (await updRes.json().catch(() => [])) as MazyMemberRow[];
      if (!updRes.ok) {
        return res.status(updRes.status).json({
          updated: false,
          message: (rows as any)?.message || `更新會員資料失敗 (${updRes.status})`,
        });
      }
      return res.status(200).json({
        updated: true,
        user: rows?.[0] ? toPublicUser(rows[0]) : null,
      });
    } catch (err: any) {
      return res.status(500).json({
        updated: false,
        message: err?.message || '更新雲端會員資料時發生錯誤',
      });
    }
  }

  if (req.method === 'DELETE') {
    const body =
      typeof req.body === 'string'
        ? JSON.parse(req.body || '{}')
        : req.body || {};
    const userId = String(body.userId || req.query?.userId || '').trim();
    if (!userId) {
      return res.status(400).json({ deleted: false, message: '缺少 userId 參數' });
    }

    try {
      if (!userId.startsWith('usr_')) {
        const delRes = await fetch(
          `${supabaseUrl}/rest/v1/mazyhome_members?id=eq.${encodeURIComponent(userId)}`,
          {
            method: 'DELETE',
            headers: adminHeaders,
          }
        );
        if (!delRes.ok && delRes.status !== 404) {
          const errData = await delRes.json().catch(() => ({}));
          return res.status(delRes.status).json({
            deleted: false,
            message: errData?.message || `刪除會員失敗 (${delRes.status})`,
          });
        }
      }

      return res.status(200).json({
        deleted: true,
        userId,
        message: '已永久刪除該 MazyHome 會員帳號（完全不影響其他專案）',
      });
    } catch (err: any) {
      return res.status(500).json({
        deleted: false,
        message: err?.message || '刪除會員時發生錯誤',
      });
    }
  }

  return res.status(405).json({ message: 'Method Not Allowed' });
}
