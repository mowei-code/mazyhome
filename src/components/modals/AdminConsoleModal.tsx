import React, { useEffect, useState } from 'react';
import {
  Copy,
  KeyRound,
  Mail,
  Plus,
  RefreshCw,
  Save,
  Shield,
  Sliders,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  createLicenseRecord,
  deleteLicenseRecord,
  fetchAllLicenses,
  sendLicenseIssuedEmail,
  sendLicenseStatusEmail,
  updateLicenseRevoked,
  type LicenseRecord,
} from '../../utils/licenseStore';
import {
  addAdminAccount,
  computeTrialExpiresAt,
  deleteMemberAccount,
  fetchCloudMembers,
  isAccountAccessExpired,
  loadAdmins,
  loadEmailLogs,
  loadUsers,
  persistRemoteFeatureFlags,
  removeAdminAccount,
  updateAdminAccount,
  updateMemberAccount,
  type AdminCredential,
  type EmailNotificationLog,
  type FeatureFlags,
  type MemberTier,
  type UserAccount,
} from '../../utils/authStore';
import { useLanguage } from '../../utils/i18n';

interface AdminConsoleModalProps {
  isOpen: boolean;
  currentAdminId: string;
  featureFlags: FeatureFlags;
  onChangeFeatureFlags: (next: FeatureFlags) => void;
  onClose: () => void;
}

type AdminTab = 'flags' | 'admins' | 'members' | 'licenses';

/**
 * MazyHome 管理員後台控制台
 * - 控制免費會員功能開關（AR 輸出、墨線轉 3D、訪客試用）
 * - 新增／修改／刪除管理員帳號與密碼
 * - 檢視註冊會員清單與系統信箱 imazylab@gmail.com 發送的註冊通知信紀錄
 */
export const AdminConsoleModal: React.FC<AdminConsoleModalProps> = ({
  isOpen,
  currentAdminId,
  featureFlags,
  onChangeFeatureFlags,
  onClose,
}) => {
  const { tr } = useLanguage();
  const [tab, setTab] = useState<AdminTab>('flags');
  const [admins, setAdmins] = useState<AdminCredential[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [licenses, setLicenses] = useState<LicenseRecord[]>([]);
  const [licSource, setLicSource] = useState<'cloud' | 'local'>('local');
  const [licHolderName, setLicHolderName] = useState('');
  const [licHolderEmail, setLicHolderEmail] = useState('');
  const [licValidDays, setLicValidDays] = useState(365);
  const [licNote, setLicNote] = useState('');
  const [licBusy, setLicBusy] = useState(false);
  const [emailLogs, setEmailLogs] = useState<EmailNotificationLog[]>([]);

  const [newEmail, setNewEmail] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newName, setNewName] = useState('');

  const [editId, setEditId] = useState<string | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editName, setEditName] = useState('');
  const [editPass, setEditPass] = useState('');

  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudConfigured, setCloudConfigured] = useState(true);
  const [cloudHint, setCloudHint] = useState('');

  const syncCloudMembers = async () => {
    setCloudLoading(true);
    try {
      const res = await fetchCloudMembers();
      setUsers(res.users);
      setCloudConfigured(res.configured);
      setCloudHint(res.message || '');
    } finally {
      setCloudLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setAdmins(loadAdmins());
    setUsers(loadUsers());
    void fetchAllLicenses().then((res) => {
      setLicenses(res.list);
      setLicSource(res.source);
    });
    setEmailLogs(loadEmailLogs());
    setNotice(null);
    setEditId(null);
    void syncCloudMembers();
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleFlag = (
    key:
      | 'freeArExport'
      | 'freeFloorplanTo3d'
      | 'freeBlueprintExport'
      | 'allowGuestTrial'
  ) => {
    const next: FeatureFlags = { ...featureFlags, [key]: !featureFlags[key] };
    onChangeFeatureFlags(next);
    void persistRemoteFeatureFlags(next);
  };

  const handleTrialDaysChange = (days: number) => {
    const safeDays = Math.max(1, Math.min(365, Math.round(days || 7)));
    onChangeFeatureFlags({ ...featureFlags, defaultTrialDays: safeDays });
  };

  const handleUpdateMember = (
    userId: string,
    patch: { tier?: MemberTier; expiresAt?: string | null; suspended?: boolean },
    msg: string
  ) => {
    const nextUsers = updateMemberAccount(userId, patch);
    setUsers(nextUsers);
    setNotice({ type: 'ok', text: msg });
  };

  const handleDeleteMember = async (user: UserAccount) => {
    if (
      !window.confirm(
        tr(
          `確定要永久刪除會員「${user.displayName} (${user.email})」？刪除後該帳號可重新註冊。`,
          `Permanently delete member "${user.displayName} (${user.email})"?`
        )
      )
    ) {
      return;
    }
    setCloudLoading(true);
    try {
      const res = await deleteMemberAccount(user.id, user.email);
      setUsers(res.users);
      if (!res.deleted) {
        setNotice({ type: 'err', text: res.error || tr('刪除會員失敗', 'Delete failed') });
      } else {
        setNotice({
          type: 'ok',
          text: tr(`已永久刪除會員 ${user.email}`, `Deleted member ${user.email}`),
        });
      }
    } finally {
      setCloudLoading(false);
    }
  };

  const handleAddAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addAdminAccount(newEmail, newPass, newName);
    if (res.error || !res.admins) {
      setNotice({ type: 'err', text: res.error || '新增失敗' });
      return;
    }
    setAdmins(res.admins);
    setNewEmail('');
    setNewPass('');
    setNewName('');
    setNotice({ type: 'ok', text: tr('已新增管理員帳號', 'Admin account added') });
  };

  const handleStartEdit = (adm: AdminCredential) => {
    setEditId(adm.id);
    setEditEmail(adm.email);
    setEditName(adm.displayName);
    setEditPass('');
    setNotice(null);
  };

  const handleSaveEdit = () => {
    if (!editId) return;
    const res = updateAdminAccount(editId, {
      email: editEmail,
      displayName: editName,
      password: editPass || undefined,
    });
    if (res.error || !res.admins) {
      setNotice({ type: 'err', text: res.error || '更新失敗' });
      return;
    }
    setAdmins(res.admins);
    setEditId(null);
    setEditPass('');
    setNotice({ type: 'ok', text: tr('已更新管理員帳號與密碼', 'Admin account updated') });
  };

  const handleDeleteAdmin = (id: string) => {
    const res = removeAdminAccount(id);
    if (res.error || !res.admins) {
      setNotice({ type: 'err', text: res.error || '刪除失敗' });
      return;
    }
    setAdmins(res.admins);
    setNotice({ type: 'ok', text: tr('已移除管理員帳號', 'Admin account removed') });
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
        {/* 頂部標題 */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Shield className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {tr('MazyHome 管理員控制台', 'MazyHome Admin Console')}
              </h2>
              <p className="text-[11px] text-slate-500">
                {tr(
                  '管理免費會員功能開關、管理員帳號與註冊通知信紀錄',
                  'Manage free-tier feature flags, admin accounts & registration email logs'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 分頁標籤 */}
        <div className="flex gap-1 border-b border-slate-100 bg-slate-50 px-6 py-2 text-xs">
          {[
            { id: 'flags' as const, icon: <Sliders className="h-3.5 w-3.5" />, label: tr('功能權限開關', 'Feature Flags') },
            { id: 'admins' as const, icon: <Shield className="h-3.5 w-3.5" />, label: tr('管理員帳號', 'Admin Accounts') },
            { id: 'members' as const, icon: <Users className="h-3.5 w-3.5" />, label: tr(`會員與通知信 (${users.length})`, `Members & Mail (${users.length})`) },
            { id: 'licenses' as const, icon: <KeyRound className="h-3.5 w-3.5" />, label: tr(`桌面金鑰 (${licenses.length})`, `Desktop Keys (${licenses.length})`) },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setNotice(null);
              }}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                tab === item.id
                  ? 'bg-white text-sky-700 shadow-sm ring-1 ring-slate-200'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>

        {/* 內容區 */}
        <div className="flex-1 overflow-y-auto p-6 text-xs">
          {notice && (
            <div
              className={`mb-4 rounded-xl px-3.5 py-2 font-medium ${
                notice.type === 'ok'
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              {notice.text}
            </div>
          )}

          {tab === 'flags' && (
            <div className="space-y-3">
              {[
                {
                  key: 'freeArExport' as const,
                  title: tr('AR 輸出 / AR QR Code 掃描', 'AR Export & QR Code Preview'),
                  desc: tr(
                    '關閉後，免費會員與訪客將隱藏頂部「AR 輸出」與右上角 AR 眼鏡按鈕（管理員仍可使用）。',
                    'When off, free members and guests cannot see AR Export or AR QR buttons (admins keep access).'
                  ),
                },
                {
                  key: 'freeFloorplanTo3d' as const,
                  title: tr('平面墨線圖轉 3D（Plan→3D）', 'Floor Plan Ink Line → 3D'),
                  desc: tr(
                    '關閉後，免費會員與訪客將隱藏頂部「墨線轉3D」與檔案選單入口（管理員仍可使用）。',
                    'When off, free members and guests cannot see the Plan→3D button (admins keep access).'
                  ),
                },
                {
                  key: 'freeBlueprintExport' as const,
                  title: tr('專業工程圖紙輸出（A3/A4 PDF・圖簽）', 'Professional Blueprint Export (A3/A4 PDF)'),
                  desc: tr(
                    '關閉後，免費／試用會員與訪客將隱藏「檔案 → 專業工程圖紙輸出」（管理員與 Pro 專業會員仍可使用）。',
                    'When off, free/trial members and guests cannot access Blueprint Export (admins & Pro keep access).'
                  ),
                },
                {
                  key: 'allowGuestTrial' as const,
                  title: tr('開放訪客免登入先試用工作區', 'Allow Guest Workspace Trial'),
                  desc: tr(
                    '控制首頁是否顯示「免登入先試用工作區」按鈕。',
                    'Controls whether the landing page shows the Guest Trial button.'
                  ),
                },
              ].map((row) => {
                const enabled = featureFlags[row.key];
                return (
                  <div
                    key={row.key}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{row.title}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            enabled
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {enabled
                            ? row.key === 'allowGuestTrial'
                              ? tr('已開啟', 'ON')
                              : tr('開啟：對會員顯示', 'ON: Visible')
                            : row.key === 'allowGuestTrial'
                              ? tr('已關閉', 'OFF')
                              : tr('關閉：對會員隱藏', 'OFF: Hidden')}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">{row.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFlag(row.key)}
                      aria-label={row.title}
                      className={`flex shrink-0 items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                        enabled
                          ? 'border-sky-600 bg-sky-600 text-white'
                          : 'border-slate-300 bg-slate-200 text-slate-600'
                      }`}
                    >
                      <span
                        className={`relative inline-block h-5 w-10 rounded-full transition ${
                          enabled ? 'bg-sky-800/40' : 'bg-slate-400/50'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                            enabled ? 'left-5' : 'left-0.5'
                          }`}
                        />
                      </span>
                      <span>{enabled ? tr('開啟', 'ON') : tr('關閉', 'OFF')}</span>
                    </button>
                  </div>
                );
              })}

              {/* 預設試用期限設定 */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {tr('新註冊會員預設試用天數', 'Default New Member Trial Days')}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {tr(
                      '預設為 7 天（一週）；期滿後該會員帳號將自動暫停使用，管理員可於「會員與通知信」分頁個別延長或切換為進階 Pro。',
                      'Default is 7 days (1 week). Accounts pause automatically after expiry unless extended by an admin.'
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {[7, 14, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleTrialDaysChange(d)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                        (featureFlags.defaultTrialDays || 7) === d
                          ? 'bg-sky-600 text-white'
                          : 'border border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {d} {tr('天', 'd')}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={featureFlags.defaultTrialDays || 7}
                    onChange={(e) => handleTrialDaysChange(Number(e.target.value))}
                    className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-xs font-semibold text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                  <span className="text-[11px] text-slate-500">{tr('天', 'days')}</span>
                </div>
              </div>

              <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-800">
                {tr(
                  '提示：開關關閉時會立即對一般／試用會員隱藏對應功能按鈕（Pro 與管理員不受影響），並同步儲存設定。',
                  'Tip: Turning a switch OFF immediately hides the feature for trial/free members (Pro & Admin retain access).'
                )}
              </p>
            </div>
          )}

          {tab === 'admins' && (
            <div className="space-y-5">
              {/* 現有管理員列表 */}
              <div className="space-y-2">
                {admins.map((adm) => {
                  const isEditing = editId === adm.id;
                  return (
                    <div
                      key={adm.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      {isEditing ? (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <input
                            type="email"
                            value={editEmail}
                            onChange={(e) => setEditEmail(e.target.value)}
                            placeholder="Email"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder={tr('顯示名稱', 'Display Name')}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="password"
                            value={editPass}
                            onChange={(e) => setEditPass(e.target.value)}
                            placeholder={tr('新密碼（留空不變更）', 'New password (optional)')}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <div className="flex items-center gap-2 sm:col-span-3">
                            <button
                              type="button"
                              onClick={handleSaveEdit}
                              className="flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-500"
                            >
                              <Save className="h-3.5 w-3.5" />
                              {tr('儲存變更', 'Save')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditId(null)}
                              className="rounded-lg px-3 py-1.5 text-slate-500 hover:bg-slate-200"
                            >
                              {tr('取消', 'Cancel')}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-900">
                              {adm.displayName}{' '}
                              {adm.id === currentAdminId && (
                                <span className="ml-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                                  {tr('目前登入', 'Current')}
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {adm.email}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(adm)}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                            >
                              {tr('編輯 ID / 密碼', 'Edit ID / Pass')}
                            </button>
                            {admins.length > 1 && adm.id !== currentAdminId && (
                              <button
                                type="button"
                                onClick={() => handleDeleteAdmin(adm.id)}
                                className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                                title={tr('刪除管理員', 'Delete Admin')}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 新增管理員表單 */}
              <form
                onSubmit={handleAddAdmin}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <Plus className="h-4 w-4 text-sky-600" />
                  {tr('新增管理員帳號', 'Add Admin Account')}
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="admin2@example.com"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs focus:border-sky-500 focus:bg-white"
                  />
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={tr('顯示名稱', 'Display Name')}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs focus:border-sky-500 focus:bg-white"
                  />
                  <input
                    type="password"
                    required
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    placeholder={tr('初始密碼（至少 6 碼）', 'Password (min 6 chars)')}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs focus:border-sky-500 focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-500"
                >
                  {tr('新增管理員', 'Create Admin')}
                </button>
              </form>
            </div>
          )}

          {tab === 'members' && (
            <div className="space-y-5">
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-800">
                    {tr('已註冊會員清單（含雲端 Supabase 帳號）', 'Registered Members (Cloud Synced)')}
                  </h3>
                  <button
                    type="button"
                    disabled={cloudLoading}
                    onClick={() => void syncCloudMembers()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${cloudLoading ? 'animate-spin' : ''}`} />
                    {cloudLoading ? tr('同步中...', 'Syncing...') : tr('同步雲端會員', 'Sync Cloud')}
                  </button>
                </div>
                {!cloudConfigured && cloudHint && (
                  <p className="mb-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                    {cloudHint}
                  </p>
                )}
                {users.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-slate-400">
                    {tr('尚無會員註冊紀錄。', 'No members registered yet.')}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {users.map((u) => {
                      const access = isAccountAccessExpired(u);
                      const expDateStr = u.expiresAt ? u.expiresAt.slice(0, 10) : '';
                      return (
                        <div
                          key={u.id}
                          className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2 font-semibold text-slate-800">
                                <span>{u.displayName}</span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    u.suspended
                                      ? 'bg-rose-100 text-rose-700'
                                      : access.blocked
                                        ? 'bg-amber-100 text-amber-700'
                                        : 'bg-emerald-100 text-emerald-700'
                                  }`}
                                >
                                  {u.suspended
                                    ? tr('已停用', 'Suspended')
                                    : access.blocked
                                      ? tr('試用已到期', 'Expired')
                                      : access.remainingDays !== undefined
                                        ? tr(`啟用中（剩 ${access.remainingDays} 天）`, `Active (${access.remainingDays}d left)`)
                                        : tr('啟用中（不限期）', 'Active (Unlimited)')}
                                </span>
                              </div>
                              <div className="font-mono text-[11px] text-slate-500">{u.email}</div>
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px]">
                              <span className="rounded-full bg-slate-200 px-2 py-0.5 font-medium uppercase text-slate-700">
                                {u.provider}
                              </span>
                              <select
                                value={u.tier}
                                onChange={(e) => {
                                  const nextTier = e.target.value as MemberTier;
                                  handleUpdateMember(
                                    u.id,
                                    {
                                      tier: nextTier,
                                      expiresAt: nextTier === 'pro' ? null : u.expiresAt ?? computeTrialExpiresAt(featureFlags.defaultTrialDays || 7),
                                    },
                                    tr(`已將 ${u.displayName} 等級調整為 ${nextTier.toUpperCase()}`, `Updated ${u.displayName} to ${nextTier.toUpperCase()}`)
                                  );
                                }}
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 focus:border-sky-500 focus:outline-none"
                              >
                                <option value="trial">{tr('試用會員 (Trial)', 'Trial')}</option>
                                <option value="free">{tr('免費會員 (Free)', 'Free')}</option>
                                <option value="pro">{tr('進階會員 (Pro)', 'Pro')}</option>
                              </select>
                            </div>
                          </div>

                          {/* 開放時間設定與停用／啟用控制 */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-slate-500">{tr('開放到期日：', 'Expires:')}</span>
                              <input
                                type="date"
                                value={expDateStr}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  handleUpdateMember(
                                    u.id,
                                    {
                                      expiresAt: val ? new Date(`${val}T23:59:59`).toISOString() : null,
                                      suspended: false,
                                    },
                                    tr(`已更新 ${u.displayName} 的開放期限`, `Updated access expiration for ${u.displayName}`)
                                  );
                                }}
                                className="rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-[11px] text-slate-700"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateMember(
                                    u.id,
                                    { expiresAt: computeTrialExpiresAt(7), suspended: false },
                                    tr(`已重設 ${u.displayName} 為 7 天試用`, `Reset ${u.displayName} to 7-day access`)
                                  )
                                }
                                className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-100"
                              >
                                +7 {tr('天', 'd')}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateMember(
                                    u.id,
                                    { expiresAt: computeTrialExpiresAt(30), suspended: false },
                                    tr(`已延長 ${u.displayName} 30 天使用權限`, `Extended ${u.displayName} by 30 days`)
                                  )
                                }
                                className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-100"
                              >
                                +30 {tr('天', 'd')}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateMember(
                                    u.id,
                                    { expiresAt: null, suspended: false },
                                    tr(`已將 ${u.displayName} 設為永久開放`, `Set ${u.displayName} to unlimited access`)
                                  )
                                }
                                className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-100"
                              >
                                {tr('不限期', 'Unlimited')}
                              </button>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateMember(
                                    u.id,
                                    { suspended: !u.suspended },
                                    u.suspended
                                      ? tr(`已重新啟用 ${u.displayName}`, `Reactivated ${u.displayName}`)
                                      : tr(`已停用 ${u.displayName}`, `Suspended ${u.displayName}`)
                                  )
                                }
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                                  u.suspended
                                    ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                                    : 'border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                                }`}
                              >
                                {u.suspended ? tr('重新啟用', 'Reactivate') : tr('停用帳號', 'Suspend')}
                              </button>
                              <button
                                type="button"
                                disabled={cloudLoading}
                                onClick={() => void handleDeleteMember(u)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-100 disabled:opacity-50"
                                title={tr('永久刪除此會員帳號', 'Delete member')}
                              >
                                <Trash2 className="h-3 w-3" />
                                {tr('刪除', 'Delete')}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-2 flex items-center gap-1.5 font-bold text-slate-800">
                  <Mail className="h-4 w-4 text-sky-600" />
                  {tr(
                    '系統 Email 通知紀錄（發件人：imazylab@gmail.com）',
                    'System Email Notification Logs (from: imazylab@gmail.com)'
                  )}
                </h3>
                {emailLogs.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-slate-400">
                    {tr('尚無寄信紀錄。會員註冊成功或失敗時會自動記錄於此。', 'No emails logged yet.')}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {emailLogs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-xl border border-slate-200 bg-white p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-800">{log.subject}</span>
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                log.status === 'sent'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : log.status === 'pending-config'
                                    ? 'bg-amber-100 text-amber-700'
                                    : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {log.status === 'sent'
                                ? tr('已寄出', 'Sent')
                                : log.status === 'pending-config'
                                  ? tr('待設寄信金鑰', 'Needs Key')
                                  : tr('寄送失敗', 'Failed')}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
                              {new Date(log.createdAt).toLocaleString()}
                            </span>
                          </div>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          From: {log.from} → To: {log.to}
                        </div>
                        <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-2.5 font-sans text-[11px] leading-relaxed text-slate-600">
                          {log.body}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          {tab === 'licenses' && (
            <div className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setLicBusy(true);
                  try {
                    const res = await createLicenseRecord({
                      holderName: licHolderName,
                      holderEmail: licHolderEmail,
                      validDays: licValidDays,
                      note: licNote,
                    });
                    setLicenses((prev) => [res.record, ...prev]);
                    setLicHolderName('');
                    setLicHolderEmail('');
                    setLicNote('');
                    navigator.clipboard?.writeText(res.record.key).catch(() => {});
                    let mailNote = '';
                    if (res.record.holderEmail) {
                      const mailRes = await sendLicenseIssuedEmail(res.record);
                      mailNote = mailRes.sent
                        ? tr(' · 已寄送金鑰信', ' · Email sent')
                        : tr(' · 信件未寄出（可按「寄送」重試）', ' · Email not sent');
                    }
                    setNotice({
                      type: 'ok',
                      text: tr(
                        `已產生金鑰 ${res.record.key}（已自動複製）${res.synced ? ' · 已寫入雲端資料庫' : ' · 僅存本機'}${mailNote}`,
                        `Generated ${res.record.key} (copied)${res.synced ? ' · synced to cloud' : ' · local only'}${mailNote}`
                      ),
                    });
                  } finally {
                    setLicBusy(false);
                  }
                }}
                className="space-y-3 rounded-2xl border border-sky-200 bg-sky-50/60 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold text-slate-900">
                    {tr('產生 imazy 開頭 18 碼授權金鑰', 'Generate 18-char imazy License Key')}
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      licSource === 'cloud'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {licSource === 'cloud'
                      ? tr('已連線雲端資料庫', 'Cloud DB Connected')
                      : tr('本機暫存模式（建表後自動同步）', 'Local Storage Mode')}
                  </span>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-4">
                  <input
                    type="text"
                    placeholder={tr('訂閱者姓名', 'Subscriber Name')}
                    value={licHolderName}
                    onChange={(e) => setLicHolderName(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                  />
                  <input
                    type="email"
                    placeholder={tr('申請／購買者 Email', 'Subscriber Email')}
                    value={licHolderEmail}
                    onChange={(e) => setLicHolderEmail(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                  />
                  <select
                    value={licValidDays}
                    onChange={(e) => setLicValidDays(Number(e.target.value))}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                  >
                    <option value={7}>{tr('試用 7 天', '7 Days Trial')}</option>
                    <option value={30}>{tr('月訂 1 個月 (30 天)', '1 Month (30 Days)')}</option>
                    <option value={90}>{tr('季訂 3 個月 (90 天)', '3 Months (90 Days)')}</option>
                    <option value={180}>{tr('半年訂 6 個月 (180 天)', '6 Months (180 Days)')}</option>
                    <option value={365}>{tr('年訂 12 個月 (365 天)', '12 Months (365 Days)')}</option>
                    <option value={3650}>{tr('永久授權 (10年)', 'Lifetime (10y)')}</option>
                  </select>
                  <button
                    type="submit"
                    disabled={licBusy}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {licBusy ? tr('產生中...', 'Generating...') : tr('產生金鑰', 'Generate Key')}
                  </button>
                </div>
                <input
                  type="text"
                  placeholder={tr('備註（例如：匯款單後五碼、訂單編號）', 'Note (e.g. Order ID)')}
                  value={licNote}
                  onChange={(e) => setLicNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
                />
              </form>

              <div className="space-y-2">
                {licenses.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-slate-400">
                    {tr('尚未產生任何桌面版授權金鑰。', 'No desktop license keys generated yet.')}
                  </div>
                ) : (
                  licenses.map((lic) => {
                    const expired =
                      lic.expiresAt && new Date(lic.expiresAt).getTime() < Date.now();
                    return (
                      <div
                        key={lic.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-sky-300">
                              {lic.key}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(lic.key).catch(() => {});
                                setNotice({
                                  type: 'ok',
                                  text: tr(`已複製金鑰：${lic.key}`, `Copied: ${lic.key}`),
                                });
                              }}
                              className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-600 hover:border-sky-400 hover:text-sky-700"
                            >
                              <Copy className="h-3 w-3" />
                              {tr('複製', 'Copy')}
                            </button>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                lic.revoked
                                  ? 'bg-rose-100 text-rose-700'
                                  : expired
                                    ? 'bg-amber-100 text-amber-700'
                                    : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              {lic.revoked
                                ? tr('已停用', 'Revoked')
                                : expired
                                  ? tr('已過期', 'Expired')
                                  : tr('有效', 'Active')}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {lic.holderName || tr('未命名用戶', 'Unnamed')}
                            {lic.holderEmail ? ` · ${lic.holderEmail}` : ''} ·{' '}
                            {tr('到期：', 'Exp: ')}
                            {new Date(lic.expiresAt).toLocaleDateString()}
                            {lic.note ? ` · ${lic.note}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {lic.holderEmail && (
                            <button
                              type="button"
                              onClick={async () => {
                                const mailRes = await sendLicenseIssuedEmail(lic);
                                setNotice(
                                  mailRes.sent
                                    ? {
                                        type: 'ok',
                                        text: tr(
                                          `已將金鑰 ${lic.key} 寄送至 ${lic.holderEmail}`,
                                          `Sent key ${lic.key} to ${lic.holderEmail}`
                                        ),
                                      }
                                    : {
                                        type: 'err',
                                        text:
                                          mailRes.message ||
                                          tr('寄信失敗，請確認 SMTP 設定', 'Failed to send email'),
                                      }
                                );
                              }}
                              className="flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-100"
                              title={tr('寄送金鑰 Email 給持有人', 'Send license email')}
                            >
                              <Mail className="h-3 w-3" />
                              {tr('寄送', 'Email')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              const nextRevoked = !lic.revoked;
                              const next = await updateLicenseRevoked(lic.id, nextRevoked);
                              setLicenses(next);
                              let mailNote = '';
                              if (lic.holderEmail) {
                                const mailRes = await sendLicenseStatusEmail(
                                  lic,
                                  nextRevoked ? 'revoked' : 'restored'
                                );
                                mailNote = mailRes.sent
                                  ? tr(' · 已寄送通知信', ' · Notification sent')
                                  : tr(' · 通知信未寄出', ' · Email not sent');
                              }
                              setNotice({
                                type: 'ok',
                                text: tr(
                                  `${nextRevoked ? '已停用' : '已重新啟用'}金鑰 ${lic.key}${mailNote}`,
                                  `${nextRevoked ? 'Revoked' : 'Restored'} key ${lic.key}${mailNote}`
                                ),
                              });
                            }}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            {lic.revoked ? tr('重新啟用', 'Restore') : tr('停用', 'Revoke')}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(tr('確定刪除此金鑰紀錄？（若有填 Email 將寄送刪除通知信）', 'Delete this license key? (An email notice will be sent if available)'))) return;
                              const next = await deleteLicenseRecord(lic.id);
                              setLicenses(next);
                              let mailNote = '';
                              if (lic.holderEmail) {
                                const mailRes = await sendLicenseStatusEmail(lic, 'deleted');
                                mailNote = mailRes.sent
                                  ? tr(' · 已寄送刪除通知信', ' · Deletion notice sent')
                                  : tr(' · 通知信未寄出', ' · Email not sent');
                              }
                              setNotice({
                                type: 'ok',
                                text: tr(
                                  `已刪除金鑰紀錄 ${lic.key}${mailNote}`,
                                  `Deleted license key ${lic.key}${mailNote}`
                                ),
                              });
                            }}
                            className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
