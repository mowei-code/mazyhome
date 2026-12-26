import React, { useState } from 'react';
import {
  ArrowRight,
  Box,
  CheckCircle2,
  HelpCircle,
  Lock,
  Mail,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { Hero3DScene } from './Hero3DScene';
import { UserGuideModal } from '../modals/UserGuideModal';
import versionInfo from '../../version.json';
import {
  checkAndStartSupabaseOAuth,
  dispatchRegistrationEmail,
  getSystemEmailAddress,
  loginWithEmailOrAdminAsync,
  registerMemberWithVerification,
  type EmailNotificationLog,
  type FeatureFlags,
  type UserAccount,
} from '../../utils/authStore';
import { useLanguage } from '../../utils/i18n';

interface LandingAuthPageProps {
  featureFlags: FeatureFlags;
  onAuthenticated: (user: UserAccount) => void;
  onEnterAsGuest: () => void;
  onToggleLanguage: () => void;
}

/**
 * MazyHome by imazylab — Daylight Studio 極簡明亮建築工作室風格首頁
 * 由 Stitch MCP 規劃設計（#F9F9F7 暖米白畫布、#E6E4DF 極細邊線、#141619 銳利字體）
 * 支援「陽光建築 3D 主視覺（視差動態）」與「即時 Three.js 互動 3D 場景」一鍵切換
 */
export const LandingAuthPage: React.FC<LandingAuthPageProps> = ({
  featureFlags,
  onAuthenticated,
  onEnterAsGuest,
  onToggleLanguage,
}) => {
  const { isEn, tr } = useLanguage();
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'pending'>('login');
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [displayName, setDisplayName] = useState<string>('');
  const [profession, setProfession] = useState<string>('homeowner');
  const [company, setCompany] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [acceptTerms, setAcceptTerms] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [emailNotice, setEmailNotice] = useState<EmailNotificationLog | null>(null);
  const [showUserGuide, setShowUserGuide] = useState<boolean>(false);
  const [interactive3D, setInteractive3D] = useState<boolean>(false);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      if (authMode === 'login') {
        const res = await loginWithEmailOrAdminAsync(email, password);
        if (res.error || !res.user) {
          setErrorMsg(res.error || tr('登入失敗', 'Sign in failed'));
          return;
        }
        setShowAuthModal(false);
        onAuthenticated(res.user);
      } else if (authMode === 'register') {
        const res = await registerMemberWithVerification(
          {
            displayName,
            email,
            password,
            confirmPassword,
            profession,
            company,
            phone,
            acceptTerms,
          },
          featureFlags
        );
        setEmailNotice(res.emailLog);
        // 呼叫後端 /api/send-registration-email 實際寄出註冊成功／失敗通知信
        dispatchRegistrationEmail(res.emailLog).then((updated) => {
          setEmailNotice(updated);
        });
        if (res.error || !res.user) {
          setErrorMsg(res.error || tr('註冊失敗', 'Registration failed'));
          return;
        }
        // 不直接跳進工作區！改顯示「註冊申請已送出 / 請查收確認信」畫面
        setPassword('');
        setConfirmPassword('');
        setAuthMode('pending');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOAuthClick = async (provider: 'google' | 'apple') => {
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const res = await checkAndStartSupabaseOAuth(provider);
      if (!res.started && res.error) {
        setErrorMsg(res.error);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (interactive3D) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -ny * 4, ry: nx * 5 });
  };

  return (
    <div
      className="flex min-h-screen flex-col bg-[#F9F9F7] text-[#141619]"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(20,22,25,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(20,22,25,0.03) 1px, transparent 1px)',
        backgroundSize: '48px 48px',
      }}
    >
      {/* 極簡漂浮頂部導覽 */}
      <header className="mx-auto flex w-full max-w-[1380px] items-center justify-between px-6 py-5 sm:px-10">
        <div className="flex items-center gap-3">
          <img
            src="/mazylab-logo.png"
            alt="imazylab"
            className="h-8 w-8 rounded-lg object-contain"
          />
          <div className="flex items-baseline gap-2.5">
            <span className="text-[17px] font-semibold tracking-tight text-[#141619]">
              MazyHome
            </span>
            <span className="rounded-full border border-[#E6E4DF] bg-white/80 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-500">
              v{versionInfo.version}
            </span>
          </div>
        </div>

        <nav className="flex items-center gap-2 sm:gap-5">
          <button
            type="button"
            onClick={() => setShowUserGuide(true)}
            className="hidden text-xs font-medium text-zinc-500 transition hover:text-[#141619] sm:inline-block"
          >
            {tr('使用說明', 'Guide')}
          </button>
          <button
            type="button"
            onClick={onToggleLanguage}
            className="rounded-full border border-[#E6E4DF] bg-white/90 px-3 py-1.5 text-[11px] font-medium text-zinc-600 transition hover:border-zinc-400 hover:text-[#141619]"
          >
            {isEn ? '繁中' : 'EN'}
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('login');
              setErrorMsg('');
              setShowAuthModal(true);
            }}
            className="rounded-full bg-[#141619] px-4 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-zinc-800"
            style={{ color: '#ffffff' }}
          >
            {tr('登入', 'Sign In')}
          </button>
        </nav>
      </header>

      {/* 不對稱雙欄主視覺（Daylight Studio 風格） */}
      <main className="mx-auto grid w-full max-w-[1380px] flex-1 grid-cols-1 items-center gap-10 px-6 pb-8 pt-2 sm:px-10 lg:grid-cols-[0.82fr_1.18fr] lg:gap-12">
        {/* 左欄：精煉建築工作室排版 */}
        <div className="max-w-lg space-y-7">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#2563EB]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
            <span>
              {tr('SPATIAL DESIGN STUDIO · IMAZYLAB', 'SPATIAL DESIGN STUDIO · IMAZYLAB')}
            </span>
          </div>

          <h1 className="text-[40px] font-semibold leading-[1.08] tracking-[-0.03em] text-[#141619] sm:text-[52px]">
            {tr('把平面草圖，', 'Turn floor plans')}
            <br />
            {tr('化為明亮真實的', 'into living')}
            <br />
            <span className="text-[#2563EB]">
              {tr('3D 空間', '3D spaces.')}
            </span>
          </h1>

          <p className="max-w-md text-[15px] leading-relaxed text-zinc-600">
            {tr(
              '整合 2D 精確墨線描圖、32 款輕量 GLB 實體家具與手機一掃即開的 WebAR 預覽。直覺、明亮、專為建築與室內設計而生。',
              'Draft crisp 2D floor plans, place 32 real GLB furniture assets, and launch instant mobile WebAR previews inside one calm, sunlit workspace.'
            )}
          </p>

          {/* 俐落雙按鈕 */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setErrorMsg('');
                setShowAuthModal(true);
              }}
              className="flex items-center gap-2 rounded-full bg-[#141619] px-6 py-3 text-sm font-medium text-white shadow-[0_8px_24px_-6px_rgba(20,22,25,0.28)] transition hover:bg-zinc-800"
            >
              <span>{tr('免費註冊開始', 'Get Started Free')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            {featureFlags.allowGuestTrial && (
              <button
                type="button"
                onClick={onEnterAsGuest}
                className="rounded-full border border-[#D8D6D0] bg-white/85 px-6 py-3 text-sm font-medium text-[#141619] transition hover:border-zinc-500 hover:bg-white"
              >
                {tr('試用工作區', 'Try Workspace')}
              </button>
            )}
          </div>

          {/* 極簡單行數據列（取代厚重方框卡片） */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#E6E4DF] pt-5 text-xs font-medium text-zinc-500">
            <span>
              <strong className="font-mono text-[#141619]">9</strong>{' '}
              {tr('種建築門窗', 'Openings')}
            </span>
            <span className="h-3 w-px bg-[#D8D6D0]" />
            <span>
              <strong className="font-mono text-[#141619]">32</strong>{' '}
              {tr('款 GLB 家具', 'GLB Assets')}
            </span>
            <span className="h-3 w-px bg-[#D8D6D0]" />
            <span>
              <strong className="font-mono text-[#141619]">AR</strong>{' '}
              {tr('iOS / Android 即時掃描', 'Instant Preview')}
            </span>
          </div>

          {/* 註冊通知信預覽提示 */}
          {emailNotice && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3.5 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <div className="font-semibold">{emailNotice.subject}</div>
                <div className="mt-0.5 text-[11px] text-emerald-700">
                  {tr(
                    `已由 ${emailNotice.from} 記錄通知至 ${emailNotice.to}`,
                    `Logged from ${emailNotice.from} to ${emailNotice.to}`
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 右欄：無框陽光建築 3D 展示（預設 Stitch 渲染主視覺 + 一鍵切換即時 Three.js） */}
        <div
          className="relative h-[400px] w-full sm:h-[490px] lg:h-[560px]"
          onMouseMove={handleHeroMouseMove}
          onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
          style={{ perspective: '1200px' }}
        >
          {interactive3D ? (
            <Hero3DScene />
          ) : (
            <div
              className="relative h-full w-full overflow-hidden rounded-[28px] border border-[#E6E4DF] bg-[#F9F9F7] shadow-[0_24px_60px_-18px_rgba(20,22,25,0.12)] transition-transform duration-300 ease-out"
              style={{
                transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              }}
            >
              <img
                src="/hero-daylight-studio.jpg"
                alt="MazyHome sunlit 3D isometric apartment cutaway"
                draggable={false}
                className="h-full w-full object-cover object-center"
              />
            </div>
          )}

          {/* 左下角漂浮毛玻璃切換標籤 */}
          <button
            type="button"
            onClick={() => setInteractive3D((v) => !v)}
            className="absolute bottom-4 left-4 flex items-center gap-2 rounded-full border border-[#E6E4DF]/90 bg-white/88 px-3.5 py-1.5 text-[11px] font-medium text-[#141619] shadow-[0_8px_24px_-4px_rgba(20,22,25,0.08)] backdrop-blur-md transition hover:bg-white"
          >
            {interactive3D ? (
              <>
                <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>{tr('切回建築主視覺', 'Show Studio Render')}</span>
              </>
            ) : (
              <>
                <Box className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>
                  {tr('互動 3D 預覽 · 點擊拖曳旋轉', 'Interactive 3D · Click to orbit')}
                </span>
              </>
            )}
          </button>
        </div>
      </main>

      {/* 極簡版權宣告頁尾（含圓形問號「?」使用說明按鈕） */}
      <footer className="mx-auto flex w-full max-w-[1380px] flex-wrap items-center justify-between gap-3 border-t border-[#E6E4DF] px-6 py-4 text-xs text-zinc-500 sm:px-10">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span>
            © 2026 <strong className="font-semibold text-[#141619]">imazylab</strong>. All rights reserved.
          </span>
          <span className="text-zinc-300">·</span>
          <a
            href={`mailto:${getSystemEmailAddress()}`}
            className="font-mono text-[11px] text-zinc-600 transition hover:text-[#2563EB] hover:underline"
          >
            {getSystemEmailAddress()}
          </a>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowUserGuide(true)}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-[#D8D6D0] bg-white text-zinc-600 shadow-sm transition hover:border-[#2563EB] hover:text-[#2563EB]"
            title={tr('使用說明', 'User Guide')}
            aria-label={tr('使用說明', 'User Guide')}
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
        </div>
      </footer>

      {/* 登入／註冊彈窗（極簡明亮風） */}
      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141619]/35 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowAuthModal(false);
          }}
        >
          <div className="max-h-[92vh] w-full max-w-[420px] overflow-y-auto rounded-2xl border border-[#E6E4DF] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3">
              <div>
                <h2 className="text-sm font-semibold text-[#141619]">
                  {authMode === 'pending'
                    ? tr('註冊申請已送出', 'Registration Submitted')
                    : authMode === 'login'
                      ? tr('登入 MazyHome 帳號', 'Sign in to MazyHome')
                      : tr('註冊試用會員', 'Create Trial Account')}
                </h2>
                <p className="text-[11px] text-zinc-500">
                  {authMode === 'pending'
                    ? tr(
                        '請確認您的電子郵件通知後再返回登入',
                        'Check your email confirmation before signing in'
                      )
                    : tr(
                        `支援 Google、Apple ID 或 Email（新會員享 ${featureFlags.defaultTrialDays || 7} 天試用）`,
                        `Google, Apple ID, or Email (${featureFlags.defaultTrialDays || 7}-day trial)`
                      )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {authMode === 'pending' ? (
              <div className="space-y-4 p-6 text-xs text-zinc-600">
                <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div className="space-y-1">
                    <div className="text-sm font-semibold">
                      {tr('歡迎加入 MazyHome！', 'Welcome to MazyHome!')}
                    </div>
                    <p className="leading-relaxed text-emerald-800">
                      {tr(
                        `我們已為 ${email} 建立會員資料，並由系統信箱 ${getSystemEmailAddress()} 觸發註冊成功通知信。請確認信箱驗證完成後再返回登入使用。`,
                        `Your account (${email}) has been created and a notification was triggered from ${getSystemEmailAddress()}. Please verify your email before signing in.`
                      )}
                    </p>
                  </div>
                </div>

                {emailNotice && (
                  <div className="rounded-xl border border-[#E6E4DF] bg-zinc-50 p-3 text-[11px]">
                    <div className="flex items-center justify-between font-semibold text-zinc-800">
                      <span>{tr('系統寄信狀態', 'Email Status')}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] ${
                          emailNotice.status === 'sent'
                            ? 'bg-emerald-100 text-emerald-700'
                            : emailNotice.status === 'pending-config'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {emailNotice.status === 'sent'
                          ? tr('已寄出', 'Sent')
                          : emailNotice.status === 'pending-config'
                            ? tr('待設 RESEND_API_KEY', 'Awaiting RESEND_API_KEY')
                            : tr('寄送失敗（見管理後台）', 'Failed (check Admin)')}
                      </span>
                    </div>
                    {emailNotice.detail && (
                      <p className="mt-1 text-zinc-500">{emailNotice.detail}</p>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setAuthMode('login');
                  }}
                  className="w-full rounded-xl bg-[#141619] py-2.5 text-xs font-semibold text-white transition hover:bg-zinc-800"
                >
                  {tr('返回登入頁面', 'Back to Sign In')}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 p-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleOAuthClick('google')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-[#E6E4DF] bg-white py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
                  >
                    <span className="font-bold text-[#2563EB]">G</span>
                    Google
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleOAuthClick('apple')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-[#141619] bg-[#141619] py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50"
                  >
                    <span></span>
                    Apple ID
                  </button>
                </div>

                <div className="flex items-center gap-2.5 text-[10px] text-zinc-400">
                  <div className="h-px flex-1 bg-zinc-200" />
                  <span>{tr('或使用 Email 註冊／登入', 'or with Email')}</span>
                  <div className="h-px flex-1 bg-zinc-200" />
                </div>

                <form onSubmit={handleSubmit} className="space-y-2">
                  {authMode === 'register' && (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-0.5">
                          <span className="text-[11px] font-medium text-zinc-700">
                            {tr('姓名／顯示名稱 *', 'Full Name *')}
                          </span>
                          <div className="flex items-center gap-1.5 rounded-lg border border-[#E6E4DF] bg-zinc-50 px-2.5 py-1.5 focus-within:border-[#2563EB] focus-within:bg-white">
                            <User className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                            <input
                              type="text"
                              required
                              value={displayName}
                              onChange={(e) => setDisplayName(e.target.value)}
                              placeholder={tr('例：王小明', 'e.g. Alex Chen')}
                              className="w-full bg-transparent text-xs text-[#141619] outline-none"
                            />
                          </div>
                        </label>
                        <label className="block space-y-0.5">
                          <span className="text-[11px] font-medium text-zinc-700">
                            {tr('身分別', 'Role')}
                          </span>
                          <select
                            value={profession}
                            onChange={(e) => setProfession(e.target.value)}
                            className="w-full rounded-lg border border-[#E6E4DF] bg-zinc-50 px-2 py-1.5 text-xs text-[#141619] outline-none focus:border-[#2563EB] focus:bg-white"
                          >
                            <option value="homeowner">{tr('屋主／自用', 'Homeowner')}</option>
                            <option value="interior-designer">{tr('室內設計師', 'Interior Designer')}</option>
                            <option value="architect">{tr('建築師', 'Architect')}</option>
                            <option value="student">{tr('學生／研究', 'Student')}</option>
                          </select>
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-0.5">
                          <span className="text-[11px] font-medium text-zinc-700">
                            {tr('聯絡電話（選填）', 'Phone (opt.)')}
                          </span>
                          <input
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="0912-345-678"
                            className="w-full rounded-lg border border-[#E6E4DF] bg-zinc-50 px-2.5 py-1.5 text-xs text-[#141619] outline-none focus:border-[#2563EB] focus:bg-white"
                          />
                        </label>
                        <label className="block space-y-0.5">
                          <span className="text-[11px] font-medium text-zinc-700">
                            {tr('公司／工作室（選填）', 'Company (opt.)')}
                          </span>
                          <input
                            type="text"
                            value={company}
                            onChange={(e) => setCompany(e.target.value)}
                            placeholder={tr('工作室名稱', 'Studio Name')}
                            className="w-full rounded-lg border border-[#E6E4DF] bg-zinc-50 px-2.5 py-1.5 text-xs text-[#141619] outline-none focus:border-[#2563EB] focus:bg-white"
                          />
                        </label>
                      </div>
                    </>
                  )}

                  <label className="block space-y-0.5">
                    <span className="text-[11px] font-medium text-zinc-700">Email *</span>
                    <div className="flex items-center gap-1.5 rounded-lg border border-[#E6E4DF] bg-zinc-50 px-2.5 py-1.5 focus-within:border-[#2563EB] focus-within:bg-white">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full bg-transparent text-xs text-[#141619] outline-none"
                      />
                    </div>
                  </label>

                  {authMode === 'register' ? (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-0.5">
                        <span className="text-[11px] font-medium text-zinc-700">
                          {tr('密碼 *', 'Password *')}
                        </span>
                        <div className="flex items-center gap-1.5 rounded-lg border border-[#E6E4DF] bg-zinc-50 px-2.5 py-1.5 focus-within:border-[#2563EB] focus-within:bg-white">
                          <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder={tr('至少 6 碼', 'Min 6 chars')}
                            className="w-full bg-transparent text-xs text-[#141619] outline-none"
                          />
                        </div>
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[11px] font-medium text-zinc-700">
                          {tr('確認密碼 *', 'Confirm *')}
                        </span>
                        <div className="flex items-center gap-1.5 rounded-lg border border-[#E6E4DF] bg-zinc-50 px-2.5 py-1.5 focus-within:border-[#2563EB] focus-within:bg-white">
                          <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder={tr('再輸入一次', 'Re-enter')}
                            className="w-full bg-transparent text-xs text-[#141619] outline-none"
                          />
                        </div>
                      </label>
                    </div>
                  ) : (
                    <label className="block space-y-0.5">
                      <span className="text-[11px] font-medium text-zinc-700">
                        {tr('密碼 *', 'Password *')}
                      </span>
                      <div className="flex items-center gap-1.5 rounded-lg border border-[#E6E4DF] bg-zinc-50 px-2.5 py-1.5 focus-within:border-[#2563EB] focus-within:bg-white">
                        <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        <input
                          type="password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={tr('請輸入密碼', 'Enter password')}
                          className="w-full bg-transparent text-xs text-[#141619] outline-none"
                        />
                      </div>
                    </label>
                  )}

                  {authMode === 'register' && (
                    <label className="flex cursor-pointer items-center gap-1.5 pt-0.5 text-[11px] text-zinc-600">
                      <input
                        type="checkbox"
                        checked={acceptTerms}
                        onChange={(e) => setAcceptTerms(e.target.checked)}
                      />
                      <span>
                        {tr(
                          '我同意 imazylab MazyHome 服務條款與隱私權政策',
                          'I agree to the imazylab MazyHome Terms & Privacy Policy.'
                        )}
                      </span>
                    </label>
                  )}

                  {errorMsg && (
                    <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] leading-snug text-rose-600">
                      {errorMsg}
                    </p>
                  )}

                  {authMode === 'register' && (
                    <p className="rounded-lg bg-sky-50 px-2.5 py-1.5 text-[10px] leading-snug text-sky-800">
                      {tr(
                        `送出後由 ${getSystemEmailAddress()} 寄發通知信；新會員預設開放 ${featureFlags.defaultTrialDays || 7} 天試用。`,
                        `Notification sent from ${getSystemEmailAddress()}; new accounts start with a ${featureFlags.defaultTrialDays || 7}-day trial.`
                      )}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-xl bg-[#141619] py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50"
                  >
                    {isSubmitting
                      ? tr('處理中...', 'Processing...')
                      : authMode === 'login'
                        ? tr('登入系統', 'Sign In')
                        : tr('送出註冊申請', 'Submit Registration')}
                  </button>
                </form>

                <div className="text-center text-xs text-zinc-500">
                  {authMode === 'login' ? (
                    <>
                      {tr('還沒有帳號？', "Don't have an account? ")}
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('register');
                          setErrorMsg('');
                        }}
                        className="font-semibold text-[#2563EB] hover:underline"
                      >
                        {tr('立即註冊', 'Register')}
                      </button>
                    </>
                  ) : (
                    <>
                      {tr('已經有帳號？', 'Already have an account? ')}
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('login');
                          setErrorMsg('');
                        }}
                        className="font-semibold text-[#2563EB] hover:underline"
                      >
                        {tr('返回登入', 'Sign In')}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <UserGuideModal
        isOpen={showUserGuide}
        onClose={() => setShowUserGuide(false)}
      />
    </div>
  );
};
