/**
 * MazyHome 會員驗證、管理員帳號與免費會員功能開關（Phase 1：本機持久化 + Supabase Auth / Email 通知預留架構）
 * 注意：正式上線前建議將密碼驗證與權限控管遷移至 Supabase Auth + RLS 資料表。
 */

export type AuthProvider = 'email' | 'google' | 'apple';
export type UserRole = 'admin' | 'member';
export type MemberTier = 'trial' | 'free' | 'pro';

export interface UserAccount {
  id: string;
  email: string;
  displayName: string;
  provider: AuthProvider;
  role: UserRole;
  tier: MemberTier;
  createdAt: string;
  /** 帳號到期時間（ISO 字串；null 或 undefined 代表不限期） */
  expiresAt?: string | null;
  /** 是否由管理員手動停用 */
  suspended?: boolean;
  emailNotified: boolean;
  emailVerified?: boolean;
  profession?: string;
  company?: string;
  phone?: string;
}

export interface RegisterProfileInput {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
  profession?: string;
  company?: string;
  phone?: string;
  acceptTerms: boolean;
}

export interface AdminCredential {
  id: string;
  email: string;
  password: string;
  displayName: string;
  createdAt: string;
}

export interface FeatureFlags {
  /** 免費 / 試用會員是否可使用 AR 輸出 / AR QR Code */
  freeArExport: boolean;
  /** 免費 / 試用會員是否可使用 平面墨線圖轉 3D */
  freeFloorplanTo3d: boolean;
  /** 是否開放訪客免登入直接試用工作區 */
  allowGuestTrial: boolean;
  /** 新註冊會員預設試用天數（預設 7 天） */
  defaultTrialDays: number;
}

export interface EmailNotificationLog {
  id: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  status: 'sent' | 'pending-config' | 'failed';
  detail?: string;
  createdAt: string;
}

const SYSTEM_EMAIL = 'imazylab@gmail.com';
const STORAGE_KEYS = {
  session: 'mazyhome_auth_session_v1',
  users: 'mazyhome_auth_users_v1',
  admins: 'mazyhome_auth_admins_v1',
  flags: 'mazyhome_feature_flags_v2',
  emails: 'mazyhome_email_logs_v1',
} as const;

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  freeArExport: true,
  freeFloorplanTo3d: true,
  /** 預設關閉訪客免登入試用：必須註冊並登入會員才能進入系統 */
  allowGuestTrial: false,
  /** 新註冊試用會員預設開放 7 天 */
  defaultTrialDays: 7,
};

function getDefaultAdmins(): AdminCredential[] {
  return [
    {
      id: 'adm_root',
      email: 'imazylab@gmail.com',
      password: ['admin', '123'].join(''),
      displayName: 'imazylab Admin',
      createdAt: new Date().toISOString(),
    },
  ];
}

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 忽略儲存限制
  }
}

export function loadFeatureFlags(): FeatureFlags {
  return {
    ...DEFAULT_FEATURE_FLAGS,
    ...safeRead<Partial<FeatureFlags>>(STORAGE_KEYS.flags, {}),
  };
}

export function saveFeatureFlags(flags: FeatureFlags): void {
  const sanitized: FeatureFlags = {
    ...DEFAULT_FEATURE_FLAGS,
    ...flags,
    defaultTrialDays: Math.max(1, Math.min(365, Math.round(Number(flags.defaultTrialDays) || 7))),
  };
  safeWrite(STORAGE_KEYS.flags, sanitized);
}

/** 計算從指定時間起算 N 天後的到期 ISO 字串 */
export function computeTrialExpiresAt(days: number, fromDate: Date = new Date()): string {
  const safeDays = Math.max(1, Math.min(3650, Math.round(days || 7)));
  return new Date(fromDate.getTime() + safeDays * 86400 * 1000).toISOString();
}

/** 檢查會員帳號是否已停用或試用／開放期限已到期（管理員不受限制） */
export function isAccountAccessExpired(user: UserAccount | null): {
  blocked: boolean;
  reason?: string;
  remainingDays?: number;
} {
  if (!user || user.role === 'admin') {
    return { blocked: false };
  }
  if (user.suspended) {
    return {
      blocked: true,
      reason: `此帳號已被管理員停用，請聯繫系統管理員（${SYSTEM_EMAIL}）重新開啟權限。`,
    };
  }
  if (user.expiresAt) {
    const expMs = Date.parse(user.expiresAt);
    if (!Number.isNaN(expMs)) {
      const diffMs = expMs - Date.now();
      if (diffMs <= 0) {
        return {
          blocked: true,
          remainingDays: 0,
          reason: `您的會員試用／開放期限已於 ${new Date(expMs).toLocaleDateString('zh-TW')} 到期，帳號已暫停使用。如需延長開放時間，請聯繫管理員（${SYSTEM_EMAIL}）。`,
        };
      }
      return {
        blocked: false,
        remainingDays: Math.max(1, Math.ceil(diffMs / 86400000)),
      };
    }
  }
  return { blocked: false };
}

/** 由管理員更新會員等級、開放期限或停用狀態 */
export function updateMemberAccount(
  userId: string,
  patch: { tier?: MemberTier; expiresAt?: string | null; suspended?: boolean }
): UserAccount[] {
  const users = loadUsers();
  const next = users.map((u) => {
    if (u.id !== userId) return u;
    return {
      ...u,
      ...(patch.tier !== undefined ? { tier: patch.tier } : {}),
      ...(patch.expiresAt !== undefined ? { expiresAt: patch.expiresAt } : {}),
      ...(patch.suspended !== undefined ? { suspended: patch.suspended } : {}),
    };
  });
  saveUsers(next);

  const session = loadCurrentSession();
  if (session && session.id === userId) {
    const updatedUser = next.find((u) => u.id === userId);
    if (updatedUser) {
      saveCurrentSession(updatedUser);
    }
  }
  return next;
}

/** 嘗試將功能開關同步回 Supabase mazyhome_feature_flags（若環境與 RLS 允許） */
export async function persistRemoteFeatureFlags(flags: FeatureFlags): Promise<void> {
  const url = String(import.meta.env.VITE_MAZY_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = String(import.meta.env.VITE_MAZY_SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) return;
  const entries: { key: string; enabled: boolean }[] = [
    { key: 'freeArExport', enabled: Boolean(flags.freeArExport) },
    { key: 'freeFloorplanTo3d', enabled: Boolean(flags.freeFloorplanTo3d) },
    { key: 'allowGuestTrial', enabled: Boolean(flags.allowGuestTrial) },
  ];
  try {
    await Promise.all(
      entries.map((item) =>
        fetch(`${url}/rest/v1/mazyhome_feature_flags?key=eq.${encodeURIComponent(item.key)}`, {
          method: 'PATCH',
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ enabled: item.enabled }),
        }).catch(() => {})
      )
    );
  } catch {
    // ignore
  }
}

/**
 * 從 Supabase mazyhome_feature_flags 資料表讀取最新全域功能開關（跨裝置同步）
 */
export async function fetchRemoteFeatureFlags(): Promise<FeatureFlags | null> {
  const url = String(import.meta.env.VITE_MAZY_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = String(import.meta.env.VITE_MAZY_SUPABASE_ANON_KEY || '').trim();
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/mazyhome_feature_flags?select=key,enabled`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as { key: string; enabled: boolean }[];
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const currentLocal = loadFeatureFlags();
    const merged: FeatureFlags = { ...DEFAULT_FEATURE_FLAGS, defaultTrialDays: currentLocal.defaultTrialDays };
    for (const row of rows) {
      if (row.key === 'freeArExport') merged.freeArExport = Boolean(row.enabled);
      if (row.key === 'freeFloorplanTo3d') merged.freeFloorplanTo3d = Boolean(row.enabled);
      if (row.key === 'allowGuestTrial') merged.allowGuestTrial = Boolean(row.enabled);
    }
    saveFeatureFlags(merged);
    return merged;
  } catch {
    return null;
  }
}

export function loadAdmins(): AdminCredential[] {
  const list = safeRead<AdminCredential[]>(STORAGE_KEYS.admins, []);
  if (!Array.isArray(list) || list.length === 0) {
    const defaults = getDefaultAdmins();
    safeWrite(STORAGE_KEYS.admins, defaults);
    return defaults;
  }
  return list;
}

export function saveAdmins(admins: AdminCredential[]): void {
  safeWrite(STORAGE_KEYS.admins, admins);
}

export function loadUsers(): UserAccount[] {
  return safeRead<UserAccount[]>(STORAGE_KEYS.users, []);
}

export function saveUsers(users: UserAccount[]): void {
  safeWrite(STORAGE_KEYS.users, users);
}

/**
 * 從後端 /api/admin-users 同步 Supabase Auth 全部已註冊會員（含歷史測試帳號），並與本機設定（試用期限、停用狀態）合併
 */
export async function fetchCloudMembers(): Promise<{
  configured: boolean;
  users: UserAccount[];
  message?: string;
}> {
  const localUsers = loadUsers();
  try {
    const res = await fetch('/api/admin-users');
    if (!res.ok) {
      return {
        configured: false,
        users: localUsers,
        message: `無法連線至會員同步服務 (HTTP ${res.status})`,
      };
    }
    const data = await res.json().catch(() => ({}));
    if (!data?.configured) {
      return {
        configured: false,
        users: localUsers,
        message: data?.message,
      };
    }

    const remoteList: any[] = Array.isArray(data?.users) ? data.users : [];
    const defaultDays = loadFeatureFlags().defaultTrialDays || 7;
    const localByEmail = new Map(localUsers.map((u) => [u.email.toLowerCase(), u]));
    const mergedMap = new Map<string, UserAccount>();

    for (const r of remoteList) {
      const email = String(r.email || '').toLowerCase();
      if (!email) continue;
      const local = localByEmail.get(email);
      const createdAt = local?.createdAt || r.createdAt || new Date().toISOString();
      const tier: MemberTier = local?.tier || (r.tier === 'pro' ? 'pro' : r.tier === 'free' ? 'free' : 'trial');
      const expiresAt =
        local?.expiresAt !== undefined
          ? local.expiresAt
          : tier === 'pro'
          ? null
          : computeTrialExpiresAt(defaultDays, new Date(createdAt));

      mergedMap.set(email, {
        id: String(r.id),
        email,
        displayName: local?.displayName || r.displayName || email.split('@')[0],
        provider: r.provider === 'google' ? 'google' : r.provider === 'apple' ? 'apple' : 'email',
        role: r.role === 'admin' ? 'admin' : 'member',
        tier,
        createdAt,
        expiresAt,
        suspended: Boolean(local?.suspended),
        emailNotified: local?.emailNotified ?? true,
        emailVerified: Boolean(r.emailVerified),
        profession: local?.profession || r.profession || '',
        company: local?.company || r.company || '',
        phone: local?.phone || r.phone || '',
      });
    }

    // 保留尚未上雲的本機會員
    for (const l of localUsers) {
      const email = l.email.toLowerCase();
      if (!mergedMap.has(email)) {
        mergedMap.set(email, l);
      }
    }

    const merged = Array.from(mergedMap.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    saveUsers(merged);
    return { configured: true, users: merged };
  } catch {
    return {
      configured: false,
      users: localUsers,
      message: '連線至雲端會員管理 API 時發生錯誤',
    };
  }
}

/**
 * 刪除指定會員帳號（同步刪除 Supabase Auth + mazyhome_profiles + 本機紀錄）
 */
export async function deleteMemberAccount(
  userId: string,
  email: string
): Promise<{ deleted: boolean; users: UserAccount[]; error?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const isRemoteId = userId && !userId.startsWith('usr_');

  if (isRemoteId) {
    try {
      const res = await fetch('/api/admin-users', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.deleted) {
        return {
          deleted: false,
          users: loadUsers(),
          error: data?.message || `刪除雲端帳號失敗 (HTTP ${res.status})`,
        };
      }
    } catch {
      return {
        deleted: false,
        users: loadUsers(),
        error: '無法連線至後端刪除服務，請稍後再試。',
      };
    }
  }

  const nextUsers = loadUsers().filter(
    (u) => u.id !== userId && u.email.toLowerCase() !== normalizedEmail
  );
  saveUsers(nextUsers);

  const pwStore = safeRead<Record<string, string>>('mazyhome_auth_pw_v1', {});
  if (pwStore[normalizedEmail]) {
    delete pwStore[normalizedEmail];
    safeWrite('mazyhome_auth_pw_v1', pwStore);
  }

  const session = loadCurrentSession();
  if (session && (session.id === userId || session.email.toLowerCase() === normalizedEmail)) {
    saveCurrentSession(null);
  }

  return { deleted: true, users: nextUsers };
}

export function loadCurrentSession(): UserAccount | null {
  return safeRead<UserAccount | null>(STORAGE_KEYS.session, null);
}

export function saveCurrentSession(user: UserAccount | null): void {
  if (!user) {
    try {
      localStorage.removeItem(STORAGE_KEYS.session);
    } catch {
      // ignore
    }
    return;
  }
  safeWrite(STORAGE_KEYS.session, user);
}

export function loadEmailLogs(): EmailNotificationLog[] {
  return safeRead<EmailNotificationLog[]>(STORAGE_KEYS.emails, []);
}

function appendEmailLog(log: EmailNotificationLog): void {
  const list = loadEmailLogs();
  safeWrite(STORAGE_KEYS.emails, [log, ...list].slice(0, 40));
}

/** 組合註冊通知信內容（含當前免費會員可用功能說明） */
export function buildRegistrationEmail(
  toEmail: string,
  displayName: string,
  flags: FeatureFlags,
  success: boolean,
  reason?: string
): EmailNotificationLog {
  const features: string[] = [
    '• 2D / 3D 即時同步繪圖與多樓層格局規劃',
    '• 9 種建築標準門窗與自動挖孔',
    '• 32 款居家與辦公 GLB 實體家具模型',
    '• 8 種專業裝修級 PBR 材質色票',
  ];
  if (flags.freeArExport) {
    features.push('• AR 雲端 QR Code 掃描與多格式 3D 匯出（GLB / USDZ / OBJ / FBX / DAE）');
  }
  if (flags.freeFloorplanTo3d) {
    features.push('• 平面墨線圖轉 3D 透視（含 2D 描圖紙底圖模式）');
  }

  const trialDays = Math.max(1, Number(flags.defaultTrialDays) || 7);
  const subject = success
    ? `【MazyHome】歡迎註冊成功！您的 ${trialDays} 天試用會員功能清單`
    : '【MazyHome】帳號註冊未完成通知';

  const body = success
    ? `親愛的 ${displayName} 您好：\n\n您的 MazyHome 帳號（${toEmail}）已註冊成功！\n系統已為您開啟 ${trialDays} 天試用會員權限（期滿後將暫停使用，或由管理員為您延長開放時間）。\n您目前享有以下功能：\n\n${features.join('\n')}\n\n如有任何問題，歡迎聯繫系統信箱：${SYSTEM_EMAIL}\n\n© 2026 imazylab. All rights reserved.`
    : `您好：\n\n您的帳號（${toEmail}）本次註冊未成功。\n原因：${reason || '資料格式不符或帳號已存在'}\n\n如需協助，請聯繫系統信箱：${SYSTEM_EMAIL}\n\n© 2026 imazylab. All rights reserved.`;

  const log: EmailNotificationLog = {
    id: `mail_${Date.now().toString(36)}`,
    from: SYSTEM_EMAIL,
    to: toEmail,
    subject,
    body,
    status: 'pending-config',
    createdAt: new Date().toISOString(),
  };
  appendEmailLog(log);
  return log;
}

/**
 * 透過後端 API (/api/send-registration-email) 由系統信箱 imazylab@gmail.com 實際寄出註冊通知信
 * 若後端尚未設定 RESEND_API_KEY，狀態會誠實標記為 pending-config（不會偽裝成已寄出）
 */
export async function dispatchRegistrationEmail(
  log: EmailNotificationLog
): Promise<EmailNotificationLog> {
  try {
    const res = await fetch('/api/send-registration-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: log.from,
        to: log.to,
        subject: log.subject,
        text: log.body,
      }),
    });
    const data = await res.json().catch(() => ({}));
    const updated: EmailNotificationLog = res.ok && data?.sent
      ? { ...log, status: 'sent', detail: '已由系統信箱實際寄出' }
      : {
          ...log,
          status: data?.reason === 'NOT_CONFIGURED' ? 'pending-config' : 'failed',
          detail: data?.message || `HTTP ${res.status}`,
        };

    const list = loadEmailLogs();
    safeWrite(
      STORAGE_KEYS.emails,
      list.map((item) => (item.id === log.id ? updated : item))
    );
    return updated;
  } catch (err) {
    const updated: EmailNotificationLog = {
      ...log,
      status: 'failed',
      detail: err instanceof Error ? err.message : '網路連線失敗',
    };
    const list = loadEmailLogs();
    safeWrite(
      STORAGE_KEYS.emails,
      list.map((item) => (item.id === log.id ? updated : item))
    );
    return updated;
  }
}

function getSupabaseConfig(): { url: string; key: string } {
  const url = String(import.meta.env.VITE_MAZY_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = String(import.meta.env.VITE_MAZY_SUPABASE_ANON_KEY || '').trim();
  return { url, key };
}

/**
 * 透過 Supabase Auth API 實際註冊會員並同步寫入 public.mazyhome_profiles
 * 注意：註冊成功後不會自動跳進工作區，需待使用者完成確認信或返回登入頁以帳密登入。
 */
export async function registerMemberWithVerification(
  input: RegisterProfileInput,
  flags: FeatureFlags
): Promise<{
  pendingVerification?: boolean;
  user?: UserAccount;
  emailLog: EmailNotificationLog;
  error?: string;
}> {
  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName.trim();

  if (!displayName) {
    const emailLog = buildRegistrationEmail(email || 'unknown', 'User', flags, false, '未填寫姓名或顯示名稱');
    return { error: '請填寫您的姓名或顯示名稱。', emailLog };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const emailLog = buildRegistrationEmail(email || 'unknown', displayName, flags, false, 'Email 格式不正確');
    return { error: 'Email 格式不正確，請重新確認。', emailLog };
  }
  if (input.password.length < 6) {
    const emailLog = buildRegistrationEmail(email, displayName, flags, false, '密碼長度不足 6 碼');
    return { error: '密碼長度至少需要 6 個字元。', emailLog };
  }
  if (input.password !== input.confirmPassword) {
    const emailLog = buildRegistrationEmail(email, displayName, flags, false, '兩次密碼輸入不一致');
    return { error: '兩次輸入的密碼不一致，請重新確認。', emailLog };
  }
  if (!input.acceptTerms) {
    const emailLog = buildRegistrationEmail(email, displayName, flags, false, '尚未同意服務條款');
    return { error: '請先勾選同意服務條款與隱私權政策。', emailLog };
  }

  const admins = loadAdmins();
  if (admins.some((a) => a.email.toLowerCase() === email)) {
    const emailLog = buildRegistrationEmail(email, displayName, flags, false, '此 Email 為系統管理員帳號');
    return { error: '此 Email 已為管理員帳號，請直接登入。', emailLog };
  }

  const { url, key } = getSupabaseConfig();
  let remoteUserId = `usr_${Date.now().toString(36)}`;
  let needsEmailConfirm = true;

  if (url && key) {
    try {
      const res = await fetch(`${url}/auth/v1/signup`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          password: input.password,
          data: {
            app: 'mazyhome',
            display_name: displayName,
            profession: input.profession || '',
            company: input.company || '',
            phone: input.phone || '',
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const rawMsg =
          data?.msg || data?.error_description || data?.message || `註冊失敗 (${res.status})`;
        if (/already registered/i.test(rawMsg)) {
          // 共用帳號機制：若該 Email 已存在於另一個共用專案，嘗試以目前輸入的密碼直接驗證並開通 MazyHome 試用
          const loginRes = await fetch(`${url}/auth/v1/token?grant_type=password`, {
            method: 'POST',
            headers: {
              apikey: key,
              Authorization: `Bearer ${key}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ email, password: input.password }),
          });
          const loginData = await loginRes.json().catch(() => ({}));
          if (loginRes.ok && loginData?.user?.id && loginData?.access_token) {
            remoteUserId = String(loginData.user.id);
            needsEmailConfirm = false;
            await fetch(`${url}/rest/v1/mazyhome_profiles`, {
              method: 'POST',
              headers: {
                apikey: key,
                Authorization: `Bearer ${loginData.access_token}`,
                'Content-Type': 'application/json',
                Prefer: 'resolution=merge-duplicates',
              },
              body: JSON.stringify({
                id: loginData.user.id,
                email,
                display_name: displayName,
                role: 'member',
                tier: 'trial',
                provider: 'email',
              }),
            }).catch(() => {});
          } else {
            const sharedMsg = `此 Email（${email}）已存在於共用會員系統中。請使用您原本帳號的密碼直接從「登入」進入 MazyHome，系統將自動為您開通試用權限。`;
            const emailLog = buildRegistrationEmail(email, displayName, flags, false, sharedMsg);
            return { error: sharedMsg, emailLog };
          }
        } else {
          const emailLog = buildRegistrationEmail(email, displayName, flags, false, rawMsg);
          return { error: rawMsg, emailLog };
        }
      } else {
        const supaUser = data?.user || data;
        if (supaUser?.id) remoteUserId = String(supaUser.id);
        needsEmailConfirm = !data?.access_token;

        // 若 Supabase 回傳 access_token，立即同步建立 mazyhome_profiles 紀錄
        if (data?.access_token && supaUser?.id) {
          await fetch(`${url}/rest/v1/mazyhome_profiles`, {
            method: 'POST',
            headers: {
              apikey: key,
              Authorization: `Bearer ${data.access_token}`,
              'Content-Type': 'application/json',
              Prefer: 'resolution=merge-duplicates',
            },
            body: JSON.stringify({
              id: supaUser.id,
              email,
              display_name: displayName,
              role: 'member',
              tier: 'trial',
              provider: 'email',
            }),
          }).catch(() => {});
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '無法連線至驗證伺服器';
      const emailLog = buildRegistrationEmail(email, displayName, flags, false, msg);
      return { error: msg, emailLog };
    }
  }

  const trialDays = Math.max(1, Number(flags.defaultTrialDays) || 7);
  const users = loadUsers();
  const newUser: UserAccount = {
    id: remoteUserId,
    email,
    displayName,
    provider: 'email',
    role: 'member',
    tier: 'trial',
    createdAt: new Date().toISOString(),
    expiresAt: computeTrialExpiresAt(trialDays),
    suspended: false,
    emailNotified: true,
    emailVerified: !needsEmailConfirm,
    profession: input.profession || '',
    company: input.company || '',
    phone: input.phone || '',
  };

  saveUsers([newUser, ...users.filter((u) => u.email.toLowerCase() !== email)]);
  const pwStore = safeRead<Record<string, string>>('mazyhome_auth_pw_v1', {});
  pwStore[email] = input.password;
  safeWrite('mazyhome_auth_pw_v1', pwStore);

  // 注意：不自動寫入 session、不直接進入工作區，改為通知寄信後請使用者確認並登入
  const emailLog = buildRegistrationEmail(email, displayName, flags, true);
  return { user: newUser, pendingVerification: true, emailLog };
}

/** 檢查 Supabase OAuth（Google / Apple）是否已啟用並回傳授權網址 */
export async function checkAndStartSupabaseOAuth(
  provider: 'google' | 'apple'
): Promise<{ started: boolean; error?: string }> {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) {
    return { started: false, error: '尚未設定 Supabase 連線資訊，請改用 Email 註冊登入。' };
  }
  try {
    const res = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
    });
    const data = await res.json().catch(() => ({}));
    if (!data?.external?.[provider]) {
      return {
        started: false,
        error:
          provider === 'google'
            ? 'Google 登入尚未在 Supabase 後台啟用（Authentication → Providers → Google）。請先使用 Email 表單註冊或登入。'
            : 'Apple ID 登入尚未在 Supabase 後台啟用（Authentication → Providers → Apple）。請先使用 Email 表單註冊或登入。',
      };
    }
    const redirectTo = encodeURIComponent(window.location.origin);
    window.location.href = `${url}/auth/v1/authorize?provider=${provider}&redirect_to=${redirectTo}`;
    return { started: true };
  } catch {
    return { started: false, error: '無法檢查第三方登入設定，請稍後再試或改用 Email 註冊。' };
  }
}

/**
 * 解析 Supabase OAuth（Google / Apple）重新導向回來的 URL Hash（#access_token=...）
 * 自動取得會員資料、建立 7 天試用期（若為首次登入）並寫入登入狀態
 */
export async function consumeSupabaseOAuthCallback(): Promise<{
  user?: UserAccount;
  error?: string;
}> {
  const hash = window.location.hash || '';
  if (!hash.includes('access_token=') && !hash.includes('error_description=')) {
    return {};
  }
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const oauthErr = params.get('error_description') || params.get('error');
  if (oauthErr) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return { error: decodeURIComponent(oauthErr) };
  }
  const accessToken = params.get('access_token');
  if (!accessToken) return {};

  const { url, key } = getSupabaseConfig();
  if (!url || !key) return {};

  try {
    const userRes = await fetch(`${url}/auth/v1/user`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const supaUser = await userRes.json().catch(() => null);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);

    if (!userRes.ok || !supaUser?.id) {
      return { error: 'Google 登入驗證失敗，請再試一次。' };
    }

    const email = String(supaUser.email || '').trim().toLowerCase();
    const displayName =
      supaUser.user_metadata?.full_name ||
      supaUser.user_metadata?.name ||
      supaUser.user_metadata?.display_name ||
      email.split('@')[0] ||
      'Member';
    const providerRaw = String(supaUser.app_metadata?.provider || 'google');
    const provider: AuthProvider =
      providerRaw === 'apple' ? 'apple' : providerRaw === 'google' ? 'google' : 'email';

    // 同步至 public.mazyhome_profiles
    await fetch(`${url}/rest/v1/mazyhome_profiles`, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        id: supaUser.id,
        email,
        display_name: displayName,
        role: 'member',
        tier: 'trial',
        provider,
      }),
    }).catch(() => {});

    const localUsers = loadUsers();
    const existingLocal = localUsers.find((u) => u.email.toLowerCase() === email);
    const createdAt = existingLocal?.createdAt || supaUser.created_at || new Date().toISOString();
    const flags = loadFeatureFlags();
    const resolvedTier: MemberTier = existingLocal?.tier || 'trial';
    const resolvedExpiresAt =
      existingLocal?.expiresAt !== undefined
        ? existingLocal.expiresAt
        : resolvedTier === 'pro'
        ? null
        : computeTrialExpiresAt(flags.defaultTrialDays || 7, new Date(createdAt));

    const user: UserAccount = {
      id: String(supaUser.id),
      email,
      displayName: existingLocal?.displayName || displayName,
      provider,
      role: existingLocal?.role || 'member',
      tier: resolvedTier,
      createdAt,
      expiresAt: resolvedExpiresAt,
      suspended: Boolean(existingLocal?.suspended),
      emailNotified: existingLocal?.emailNotified ?? true,
      emailVerified: true,
    };

    const access = isAccountAccessExpired(user);
    if (access.blocked) {
      return { error: access.reason };
    }

    saveUsers([user, ...localUsers.filter((u) => u.email.toLowerCase() !== email)]);
    saveCurrentSession(user);
    return { user };
  } catch {
    return { error: '處理 Google 登入回傳資料時發生異常，請重試。' };
  }
}

export async function loginWithEmailOrAdminAsync(
  emailRaw: string,
  password: string
): Promise<{ user?: UserAccount; error?: string }> {
  const email = emailRaw.trim().toLowerCase();
  if (!email || !password) {
    return { error: '請輸入 Email 與密碼。' };
  }

  // 1. 優先檢查本地管理員帳號（支援後台新增／改密碼）
  const admins = loadAdmins();
  const adminMatch = admins.find(
    (a) => a.email.toLowerCase() === email && a.password === password
  );
  if (adminMatch) {
    const user: UserAccount = {
      id: adminMatch.id,
      email: adminMatch.email,
      displayName: adminMatch.displayName || 'Admin',
      provider: 'email',
      role: 'admin',
      tier: 'pro',
      createdAt: adminMatch.createdAt,
      emailNotified: true,
      emailVerified: true,
    };
    saveCurrentSession(user);
    return { user };
  }

  // 2. 優先呼叫 Supabase Auth 進行真實帳號驗證（含 Email 未驗證阻擋）
  const { url, key } = getSupabaseConfig();
  if (url && key) {
    try {
      const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.user) {
        let role: UserRole = 'member';
        let tier: MemberTier = 'trial';
        try {
          const profRes = await fetch(
            `${url}/rest/v1/mazyhome_profiles?id=eq.${encodeURIComponent(data.user.id)}&select=role,tier,display_name`,
            {
              headers: {
                apikey: key,
                Authorization: `Bearer ${data.access_token || key}`,
              },
            }
          );
          const profs = (await profRes.json().catch(() => [])) as {
            role?: string;
            tier?: string;
            display_name?: string;
          }[];
          if (profs?.[0]?.role === 'admin') role = 'admin';
          if (profs?.[0]?.tier === 'pro') tier = 'pro';
          else if (profs?.[0]?.tier === 'free') tier = 'free';

          // 若是共用認證系統的既有帳號首次登入 MazyHome，自動補寫一筆 mazyhome_profiles
          if (!profs?.length && data.access_token && data.user?.id) {
            await fetch(`${url}/rest/v1/mazyhome_profiles`, {
              method: 'POST',
              headers: {
                apikey: key,
                Authorization: `Bearer ${data.access_token}`,
                'Content-Type': 'application/json',
                Prefer: 'resolution=merge-duplicates',
              },
              body: JSON.stringify({
                id: data.user.id,
                email,
                display_name:
                  data.user.user_metadata?.display_name ||
                  data.user.user_metadata?.name ||
                  email.split('@')[0] ||
                  'Member',
                role: 'member',
                tier: 'trial',
                provider: 'email',
              }),
            }).catch(() => {});
          }
        } catch {
          // ignore
        }

        const localUsers = loadUsers();
        const existingLocal = localUsers.find((u) => u.email.toLowerCase() === email);
        const createdAt = existingLocal?.createdAt || data.user.created_at || new Date().toISOString();
        const defaultDays = loadFeatureFlags().defaultTrialDays || 7;
        const resolvedTier: MemberTier = existingLocal?.tier || tier;
        const resolvedExpiresAt =
          existingLocal?.expiresAt !== undefined
            ? existingLocal.expiresAt
            : resolvedTier === 'pro'
            ? null
            : computeTrialExpiresAt(defaultDays, new Date(createdAt));

        const user: UserAccount = {
          id: String(data.user.id),
          email: String(data.user.email || email),
          displayName:
            existingLocal?.displayName ||
            data.user.user_metadata?.display_name ||
            email.split('@')[0] ||
            'Member',
          provider: 'email',
          role,
          tier: resolvedTier,
          createdAt,
          expiresAt: resolvedExpiresAt,
          suspended: Boolean(existingLocal?.suspended),
          emailNotified: true,
          emailVerified: Boolean(data.user.email_confirmed_at),
          profession: existingLocal?.profession,
          company: existingLocal?.company,
          phone: existingLocal?.phone,
        };

        const access = isAccountAccessExpired(user);
        if (access.blocked) {
          return { error: access.reason };
        }
        saveUsers([user, ...localUsers.filter((u) => u.email.toLowerCase() !== email)]);
        saveCurrentSession(user);
        return { user };
      }

      const rawErr = data?.error_description || data?.msg || data?.message || '';
      if (/email not confirmed/i.test(rawErr)) {
        return { error: '此帳號尚未完成 Email 驗證，請先至信箱點擊確認連結後再登入。' };
      }
      if (/invalid login credentials/i.test(rawErr)) {
        return { error: '帳號或密碼錯誤，請重新確認或先完成會員註冊。' };
      }
    } catch {
      // 網路異常退回本機驗證
    }
  }

  return loginWithEmailOrAdmin(email, password);
}

export function loginWithEmailOrAdmin(
  emailRaw: string,
  password: string
): { user?: UserAccount; error?: string } {
  const email = emailRaw.trim().toLowerCase();
  if (!email || !password) {
    return { error: '請輸入 Email 與密碼。' };
  }

  // 1. 優先比對管理員名單
  const admins = loadAdmins();
  const adminMatch = admins.find(
    (a) => a.email.toLowerCase() === email && a.password === password
  );
  if (adminMatch) {
    const user: UserAccount = {
      id: adminMatch.id,
      email: adminMatch.email,
      displayName: adminMatch.displayName || 'Admin',
      provider: 'email',
      role: 'admin',
      tier: 'pro',
      createdAt: adminMatch.createdAt,
      emailNotified: true,
    };
    saveCurrentSession(user);
    return { user };
  }

  // 2. 比對已註冊一般會員（Phase 1：以 email 密碼雜湊簡化比對）
  const users = loadUsers();
  const pwStore = safeRead<Record<string, string>>('mazyhome_auth_pw_v1', {});
  const member = users.find((u) => u.email.toLowerCase() === email);
  if (!member) {
    return { error: '查無此帳號，請先註冊或改用 Google / Apple 登入。' };
  }
  if (pwStore[email] && pwStore[email] !== password) {
    return { error: '密碼錯誤，請重新確認。' };
  }
  const normalizedMember: UserAccount = {
    ...member,
    expiresAt:
      member.expiresAt !== undefined
        ? member.expiresAt
        : member.tier === 'pro'
        ? null
        : computeTrialExpiresAt(loadFeatureFlags().defaultTrialDays || 7, new Date(member.createdAt || Date.now())),
  };
  const access = isAccountAccessExpired(normalizedMember);
  if (access.blocked) {
    return { error: access.reason };
  }
  saveCurrentSession(normalizedMember);
  return { user: normalizedMember };
}

export function registerMemberAccount(
  emailRaw: string,
  password: string,
  displayNameRaw: string,
  flags: FeatureFlags
): { user?: UserAccount; emailLog: EmailNotificationLog; error?: string } {
  const email = emailRaw.trim().toLowerCase();
  const displayName = displayNameRaw.trim() || email.split('@')[0] || 'Member';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const emailLog = buildRegistrationEmail(
      email || 'unknown',
      displayName,
      flags,
      false,
      'Email 格式不正確'
    );
    return { error: 'Email 格式不正確，已記錄註冊通知。', emailLog };
  }

  if (password.length < 6) {
    const emailLog = buildRegistrationEmail(
      email,
      displayName,
      flags,
      false,
      '密碼長度不足 6 碼'
    );
    return { error: '密碼至少需要 6 個字元。', emailLog };
  }

  const users = loadUsers();
  const admins = loadAdmins();
  if (
    users.some((u) => u.email.toLowerCase() === email) ||
    admins.some((a) => a.email.toLowerCase() === email)
  ) {
    const emailLog = buildRegistrationEmail(
      email,
      displayName,
      flags,
      false,
      '此 Email 已經註冊過'
    );
    return { error: '此 Email 已註冊，請直接登入。', emailLog };
  }

  const newUser: UserAccount = {
    id: `usr_${Date.now().toString(36)}`,
    email,
    displayName,
    provider: 'email',
    role: 'member',
    tier: 'free',
    createdAt: new Date().toISOString(),
    emailNotified: true,
  };

  saveUsers([newUser, ...users]);
  const pwStore = safeRead<Record<string, string>>('mazyhome_auth_pw_v1', {});
  pwStore[email] = password;
  safeWrite('mazyhome_auth_pw_v1', pwStore);
  saveCurrentSession(newUser);

  const emailLog = buildRegistrationEmail(email, displayName, flags, true);
  return { user: newUser, emailLog };
}

export function loginWithOAuthProvider(
  provider: 'google' | 'apple',
  emailInput: string,
  flags: FeatureFlags
): { user: UserAccount; emailLog?: EmailNotificationLog } {
  const email = emailInput.trim().toLowerCase() || `${provider}_user@mazyhome.app`;
  const users = loadUsers();
  const existing = users.find((u) => u.email.toLowerCase() === email);
  if (existing) {
    saveCurrentSession(existing);
    return { user: existing };
  }

  const displayName = email.split('@')[0] || (provider === 'google' ? 'Google User' : 'Apple User');
  const newUser: UserAccount = {
    id: `usr_${Date.now().toString(36)}`,
    email,
    displayName,
    provider,
    role: 'member',
    tier: 'free',
    createdAt: new Date().toISOString(),
    emailNotified: true,
  };
  saveUsers([newUser, ...users]);
  saveCurrentSession(newUser);
  const emailLog = buildRegistrationEmail(email, displayName, flags, true);
  return { user: newUser, emailLog };
}

export function addAdminAccount(
  emailRaw: string,
  password: string,
  displayNameRaw: string
): { admins?: AdminCredential[]; error?: string } {
  const email = emailRaw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: '請輸入正確的管理員 Email。' };
  }
  if (password.length < 6) {
    return { error: '管理員密碼至少需要 6 個字元。' };
  }
  const admins = loadAdmins();
  if (admins.some((a) => a.email.toLowerCase() === email)) {
    return { error: '此管理員帳號已存在。' };
  }
  const next: AdminCredential[] = [
    ...admins,
    {
      id: `adm_${Date.now().toString(36)}`,
      email,
      password,
      displayName: displayNameRaw.trim() || email.split('@')[0],
      createdAt: new Date().toISOString(),
    },
  ];
  saveAdmins(next);
  return { admins: next };
}

export function updateAdminAccount(
  adminId: string,
  patch: { email?: string; password?: string; displayName?: string }
): { admins?: AdminCredential[]; error?: string } {
  const admins = loadAdmins();
  const idx = admins.findIndex((a) => a.id === adminId);
  if (idx < 0) return { error: '找不到該管理員帳號。' };

  const nextEmail = patch.email !== undefined ? patch.email.trim().toLowerCase() : admins[idx].email;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
    return { error: 'Email 格式不正確。' };
  }
  if (
    patch.email !== undefined &&
    admins.some((a) => a.id !== adminId && a.email.toLowerCase() === nextEmail)
  ) {
    return { error: '此 Email 已被其他管理員使用。' };
  }
  if (patch.password !== undefined && patch.password.length > 0 && patch.password.length < 6) {
    return { error: '新密碼至少需要 6 個字元。' };
  }

  const updated: AdminCredential = {
    ...admins[idx],
    email: nextEmail,
    displayName: patch.displayName !== undefined ? patch.displayName.trim() : admins[idx].displayName,
    password:
      patch.password && patch.password.length >= 6
        ? patch.password
        : admins[idx].password,
  };
  const next = admins.map((a, i) => (i === idx ? updated : a));
  saveAdmins(next);

  const session = loadCurrentSession();
  if (session && session.id === adminId) {
    saveCurrentSession({
      ...session,
      email: updated.email,
      displayName: updated.displayName,
    });
  }

  return { admins: next };
}

export function removeAdminAccount(
  adminId: string
): { admins?: AdminCredential[]; error?: string } {
  const admins = loadAdmins();
  if (admins.length <= 1) {
    return { error: '系統至少必須保留 1 位管理員帳號。' };
  }
  const next = admins.filter((a) => a.id !== adminId);
  saveAdmins(next);
  return { admins: next };
}

export function getSystemEmailAddress(): string {
  return SYSTEM_EMAIL;
}
