/**
 * Vercel Serverless Function: /api/admin-users
 * 讓 MazyHome 管理後台可以直接讀取、刪除 Supabase Auth 會員帳號，
 * 不必每次手動登入 Supabase Dashboard 操作。
 *
 * 所需 Vercel 環境變數：
 * - VITE_MAZY_SUPABASE_URL（或 SUPABASE_URL）
 * - SUPABASE_SERVICE_ROLE_KEY（Supabase Project Settings -> API -> service_role secret）
 */

interface SupabaseAuthUser {
  id: string;
  email?: string;
  created_at?: string;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  app_metadata?: { provider?: string };
  user_metadata?: {
    app?: string;
    display_name?: string;
    full_name?: string;
    name?: string;
    profession?: string;
    company?: string;
    phone?: string;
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
        '尚未在 Vercel 設定 SUPABASE_SERVICE_ROLE_KEY，暫時無法從管理後台直接讀取或刪除 Supabase 會員。',
    });
  }

  const adminHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };

  if (req.method === 'GET') {
    try {
      const authRes = await fetch(
        `${supabaseUrl}/auth/v1/admin/users?page=1&per_page=200`,
        { headers: adminHeaders }
      );
      const authData = await authRes.json().catch(() => ({}));
      if (!authRes.ok) {
        return res.status(authRes.status).json({
          configured: true,
          users: [],
          message: authData?.msg || authData?.message || '讀取 Supabase 會員失敗',
        });
      }

      const rawUsers: SupabaseAuthUser[] = Array.isArray(authData?.users)
        ? authData.users
        : [];

      // 一併讀取 mazyhome_profiles 補充角色與等級
      let profileMap = new Map<string, { role?: string; tier?: string; display_name?: string }>();
      try {
        const profRes = await fetch(
          `${supabaseUrl}/rest/v1/mazyhome_profiles?select=id,role,tier,display_name`,
          { headers: adminHeaders }
        );
        if (profRes.ok) {
          const profs = (await profRes.json().catch(() => [])) as {
            id: string;
            role?: string;
            tier?: string;
            display_name?: string;
          }[];
          for (const p of profs) {
            profileMap.set(p.id, p);
          }
        }
      } catch {
        // ignore profile lookup failures
      }

      // 僅列出「曾登入／註冊 MazyHome」或帶有 app:'mazyhome' 標籤的會員，避免暴露或誤刪共用資料庫中其他專案的帳號
      const mazyUsers = rawUsers.filter(
        (u) => profileMap.has(u.id) || u.user_metadata?.app === 'mazyhome'
      );

      const users = mazyUsers.map((u) => {
        const prof = profileMap.get(u.id);
        const email = String(u.email || '').toLowerCase();
        const displayName =
          prof?.display_name ||
          u.user_metadata?.display_name ||
          u.user_metadata?.full_name ||
          u.user_metadata?.name ||
          email.split('@')[0] ||
          'Member';
        const providerRaw = String(u.app_metadata?.provider || 'email');
        const provider =
          providerRaw === 'google' ? 'google' : providerRaw === 'apple' ? 'apple' : 'email';
        return {
          id: u.id,
          email,
          displayName,
          provider,
          role: prof?.role === 'admin' ? 'admin' : 'member',
          tier: prof?.tier === 'pro' ? 'pro' : prof?.tier === 'free' ? 'free' : 'trial',
          createdAt: u.created_at || new Date().toISOString(),
          emailVerified: Boolean(u.email_confirmed_at || u.confirmed_at),
          profession: u.user_metadata?.profession || '',
          company: u.user_metadata?.company || '',
          phone: u.user_metadata?.phone || '',
          source: 'supabase',
        };
      });

      return res.status(200).json({ configured: true, users });
    } catch (err: any) {
      return res.status(500).json({
        configured: true,
        users: [],
        message: err?.message || '讀取 Supabase 會員清單時發生錯誤',
      });
    }
  }

  if (req.method === 'DELETE') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const userId = String(body.userId || req.query?.userId || '').trim();
    if (!userId) {
      return res.status(400).json({ deleted: false, message: '缺少 userId 參數' });
    }

    try {
      // 1. 非純本地 usr_ 開頭 ID 才呼叫 Supabase
      if (!userId.startsWith('usr_')) {
        // 先查詢使用者是否原本從 MazyHome 註冊；若是共用其他專案的帳號，只移除 mazyhome_profiles 權限而不刪除共用 Auth
        let isMazyOrigin = false;
        try {
          const checkRes = await fetch(
            `${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`,
            { headers: adminHeaders }
          );
          if (checkRes.ok) {
            const uData = await checkRes.json().catch(() => null);
            isMazyOrigin = uData?.user_metadata?.app === 'mazyhome';
          }
        } catch {
          // ignore
        }

        // 先移除 MazyHome 專屬會員檔
        await fetch(
          `${supabaseUrl}/rest/v1/mazyhome_profiles?id=eq.${encodeURIComponent(userId)}`,
          {
            method: 'DELETE',
            headers: adminHeaders,
          }
        ).catch(() => {});

        if (isMazyOrigin) {
          const delRes = await fetch(
            `${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`,
            {
              method: 'DELETE',
              headers: adminHeaders,
            }
          );
          if (!delRes.ok && delRes.status !== 404) {
            const errData = await delRes.json().catch(() => ({}));
            return res.status(delRes.status).json({
              deleted: false,
              message: errData?.msg || errData?.message || `刪除 Supabase 帳號失敗 (${delRes.status})`,
            });
          }
        }

        return res.status(200).json({
          deleted: true,
          userId,
          preservedSharedAuth: !isMazyOrigin,
          message: isMazyOrigin
            ? '已永久刪除 MazyHome 會員帳號'
            : '已移除該帳號的 MazyHome 權限（保留其他共用專案的原始帳號）',
        });
      }

      return res.status(200).json({ deleted: true, userId });
    } catch (err: any) {
      return res.status(500).json({
        deleted: false,
        message: err?.message || '刪除會員時發生錯誤',
      });
    }
  }

  return res.status(405).json({ message: 'Method Not Allowed' });
}
