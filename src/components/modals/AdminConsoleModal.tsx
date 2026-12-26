import React, { useEffect, useState } from 'react';
import {
  Mail,
  Plus,
  Save,
  Shield,
  Sliders,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  addAdminAccount,
  loadAdmins,
  loadEmailLogs,
  loadUsers,
  removeAdminAccount,
  updateAdminAccount,
  type AdminCredential,
  type EmailNotificationLog,
  type FeatureFlags,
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

type AdminTab = 'flags' | 'admins' | 'members';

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
  const [emailLogs, setEmailLogs] = useState<EmailNotificationLog[]>([]);

  const [newEmail, setNewEmail] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newName, setNewName] = useState('');

  const [editId, setEditId] = useState<string | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editName, setEditName] = useState('');
  const [editPass, setEditPass] = useState('');

  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setAdmins(loadAdmins());
    setUsers(loadUsers());
    setEmailLogs(loadEmailLogs());
    setNotice(null);
    setEditId(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleFlag = (key: keyof FeatureFlags) => {
    onChangeFeatureFlags({ ...featureFlags, [key]: !featureFlags[key] });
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
                      <div className="text-sm font-bold text-slate-900">{row.title}</div>
                      <p className="mt-0.5 text-[11px] text-slate-500">{row.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFlag(row.key)}
                      className={`relative h-7 w-13 shrink-0 rounded-full transition ${
                        enabled ? 'bg-sky-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
                          enabled ? 'left-7' : 'left-1'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}

              <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-800">
                {tr(
                  '提示：開關變更會立即套用至當前瀏覽器介面。正式跨裝置同步可於下一階段串接 Supabase feature_flags 資料表與 RLS。',
                  'Tip: Toggles apply immediately in this browser. Connect Supabase feature_flags table in Phase 2 for cross-device sync.'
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
                <h3 className="mb-2 font-bold text-slate-800">
                  {tr('已註冊會員清單', 'Registered Members')}
                </h3>
                {users.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-slate-400">
                    {tr('尚無會員註冊紀錄。', 'No members registered yet.')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {users.map((u) => (
                      <div
                        key={u.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                      >
                        <div>
                          <div className="font-semibold text-slate-800">{u.displayName}</div>
                          <div className="font-mono text-[11px] text-slate-500">{u.email}</div>
                        </div>
                        <div className="flex items-center gap-2 text-[10px]">
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 font-medium uppercase text-slate-700">
                            {u.provider}
                          </span>
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-700">
                            {u.tier.toUpperCase()}
                          </span>
                        </div>
                      </div>
                    ))}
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
        </div>
      </div>
    </div>
  );
};
