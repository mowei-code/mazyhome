import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Mail,
  User,
  X,
} from 'lucide-react';
import { Hero3DScene, type Hero3DSceneHandle } from './Hero3DScene';
import { IntroThreeSplash } from './IntroThreeSplash';
import './landingPrototype.css';
import { UserGuideModal } from '../modals/UserGuideModal';
import versionInfo from '../../version.json';
import {
  checkAndStartSupabaseOAuth,
  dispatchRegistrationEmail,
  getSystemEmailAddress,
  loginWithEmailOrAdminAsync,
  registerMemberWithVerification,
  resendVerificationEmail,
  verifyEmailWithToken,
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
  const [needsVerification, setNeedsVerification] = useState<boolean>(false);
  const [isResending, setIsResending] = useState<boolean>(false);
  const [verifyNotice, setVerifyNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [emailNotice, setEmailNotice] = useState<EmailNotificationLog | null>(null);
  const [showUserGuide, setShowUserGuide] = useState<boolean>(false);
  const [activeStage, setActiveStage] = useState<number>(0);
  const [showIntro, setShowIntro] = useState<boolean>(true);
  const heroSceneRef = useRef<Hero3DSceneHandle>(null);

  // 偵測信箱確認連結（?verify_email=...），自動呼叫後端驗證並開通帳號
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verifyToken = params.get('verify_email');
    if (!verifyToken) return;

    setShowIntro(false);
    setAuthMode('login');
    setShowAuthModal(true);

    const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
    window.history.replaceState({}, document.title, cleanUrl);

    verifyEmailWithToken(verifyToken).then((res) => {
      if (res.user?.email) {
        setEmail(res.user.email);
      }
      setVerifyNotice({ ok: res.ok, text: res.message });
    });
  }, []);

  const handleIntroComplete = () => {
    setShowIntro(false);
  };

  const handleResendVerification = async () => {
    if (!email.trim()) {
      setErrorMsg(tr('請先輸入註冊時的 Email 信箱。', 'Please enter your registered email first.'));
      return;
    }
    setIsResending(true);
    setErrorMsg('');
    setVerifyNotice(null);
    try {
      const res = await resendVerificationEmail(email, featureFlags);
      if (res.emailLog) setEmailNotice(res.emailLog);
      setVerifyNotice({ ok: res.ok, text: res.message });
      if (res.ok) setNeedsVerification(false);
    } finally {
      setIsResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNeedsVerification(false);
    setVerifyNotice(null);
    setIsSubmitting(true);
    try {
      if (authMode === 'login') {
        const res = await loginWithEmailOrAdminAsync(email, password);
        if (res.error || !res.user) {
          setErrorMsg(res.error || tr('登入失敗', 'Sign in failed'));
          setNeedsVerification(Boolean(res.needsVerification));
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

  const handleJumpToStage = (stageIdx: number) => {
    setActiveStage(stageIdx);
    heroSceneRef.current?.jumpToStage(stageIdx);
  };

  const featureCards = [
    {
      no: '01',
      title: tr('簡單 3D 畫牆 · 墨線轉 3D', 'Easy 3D Walls · Ink to 3D'),
      desc: tr('拉線成牆、放門窗，或墨線圖轉 3D', 'Draw walls or turn ink plans to 3D'),
    },
    {
      no: '02',
      title: tr('整合外部 GLB', 'External GLB'),
      desc: tr('匯入 Blender / SketchUp 模型整合', 'Import Blender / SketchUp GLB files'),
    },
    {
      no: '03',
      title: tr('家具配置', 'Furniture Layout'),
      desc: tr('32 款內建家具 · AI 渲染輔助', '32 GLB furniture · AI light assist'),
    },
    {
      no: '04',
      title: tr('AR 預覽 · 模型輸出', 'AR & Model Export'),
      desc: tr('手機 AR 掃描 · 匯出 5 種 3D 格式', 'Mobile AR · GLB/USDZ/OBJ/FBX/DAE'),
    },
    {
      no: '05',
      title: tr('AI 場景分析 · 透視渲染', 'AI Analysis & Render'),
      desc: tr('智慧分析空間配置，一鍵生成 AI 透視效果圖', 'Analyze 3D scenes & render AI perspectives'),
    },
  ];

  return (
    <div className="mazy-landing-root">
      {showIntro && (
        <IntroThreeSplash isEn={isEn} onComplete={handleIntroComplete} />
      )}
      {/* 頂部淺灰毛玻璃導覽列（原版 imazylab Logo + MazyHome + 版本號 + EN + 登入） */}
      <header className="ml-header">
        <button
          type="button"
          onClick={() => setShowIntro(true)}
          className="ml-brand border-0 bg-transparent p-0 text-left"
          title={tr('重播 3D 開場動畫', 'Replay 3D Intro')}
        >
          <img
            src="./mazylab-logo.png"
            alt="imazylab"
            className="h-10 w-10 rounded-lg object-contain"
          />
          <span className="ml-brand-name">MazyHome</span>
          <span className="ml-version">v{versionInfo.version}</span>
        </button>

        <div className="ml-header-actions">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="ml-btn-en"
            aria-label="Switch language"
          >
            {isEn ? '中文' : 'EN'}
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('login');
              setErrorMsg('');
              setShowAuthModal(true);
            }}
            className="ml-btn-login"
            style={{ color: '#ffffff' }}
          >
            {tr('登入', 'Log in')}
          </button>
        </div>
      </header>

      <main className="ml-main">
        <section className="ml-hero">
          <div className="ml-hero-text">
            <p className="ml-eyebrow">● 3D WALLS · GLB · AR</p>
            <h1 className="ml-h1">
              {tr('你的生活藍圖，', 'Your living blueprint,')}
              <br />
              <span className="ml-blue">
                {tr('立體走進眼前', 'brought to life.')}
              </span>
            </h1>
            <p className="ml-subtitle">
              {tr(
                '拉線畫牆、匯入 Blender / SketchUp GLB 整合配置，輸出 AR 與模型檔。',
                'Draw walls simply, integrate Blender / SketchUp GLBs, and export AR or 3D files.'
              )}
            </p>

            <div className="ml-cta-row">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setErrorMsg('');
                  setShowAuthModal(true);
                }}
                className="ml-btn-primary"
                style={{ color: '#ffffff' }}
              >
                {tr('免費註冊開始 →', 'Start free →')}
              </button>

              <button
                type="button"
                onClick={() => {
                  heroSceneRef.current?.resetCycle();
                  heroSceneRef.current?.scrollIntoView();
                }}
                className="ml-btn-secondary"
              >
                {tr('免登入看互動範例', 'View interactive demo')}
              </button>

              {featureFlags.allowGuestTrial && (
                <button
                  type="button"
                  onClick={onEnterAsGuest}
                  className="ml-btn-secondary"
                >
                  {tr('直接試用編輯器', 'Try editor')}
                </button>
              )}
            </div>

            <div aria-hidden="true" className="h-16 sm:h-24" />

            <p className="ml-mobile-hint">
              {tr(
                '建議使用電腦或 iPad 開啟編輯，畫面更寬敞。',
                'For editing, a computer or iPad gives you a much wider canvas.'
              )}
            </p>

            {emailNotice && (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3.5 text-xs text-emerald-900">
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

          <Hero3DScene
            ref={heroSceneRef}
            activeStage={activeStage}
            onStageChange={setActiveStage}
            isEn={isEn}
          />
        </section>

        {/* 四張功能卡：點擊或懸停切換對應 3D 動畫階段 */}
        <section className="ml-cards" aria-label={tr('功能', 'Features')}>
          {featureCards.map((card, idx) => (
            <button
              key={card.no}
              type="button"
              onClick={() => handleJumpToStage(idx >= 4 ? 2 : idx)}
              onMouseEnter={() => {
                if (typeof window !== 'undefined' && window.matchMedia('(hover:hover)').matches) {
                  handleJumpToStage(idx >= 4 ? 2 : idx);
                }
              }}
              onFocus={() => handleJumpToStage(idx >= 4 ? 2 : idx)}
              className={`ml-card ${activeStage === idx || (idx === 4 && activeStage === 2) ? 'active' : ''}`}
            >
              <span className="no">{card.no}</span>
              <h2>{card.title}</h2>
              <p>{card.desc}</p>
            </button>
          ))}
        </section>
      </main>

      <footer className="ml-footer">
        <span>
          © 2026 <strong>imazylab</strong>. All rights reserved. · {getSystemEmailAddress()}
        </span>
        <span>{tr('桌面與 iPad 體驗最佳', 'Best on desktop and iPad')}</span>
      </footer>

      <button
        type="button"
        onClick={() => setShowUserGuide(true)}
        className="ml-btn-help"
      >
        {tr('使用說明', 'Guide')}
      </button>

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
                <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div className="space-y-1">
                    <div className="text-sm font-semibold">
                      {tr('請至信箱點擊確認連結以開通帳號', 'Click the Confirmation Link to Activate')}
                    </div>
                    <p className="leading-relaxed text-amber-900">
                      {tr(
                        `我們已將確認信寄至 ${email}（發信信箱：${getSystemEmailAddress()}）。帳號目前尚未開通，請點擊信中的確認連結完成驗證後，系統才會正式開通帳號並開始計算試用期。`,
                        `A confirmation link has been sent to ${email} from ${getSystemEmailAddress()}. Your account is inactive until you click the verification link in your email.`
                      )}
                    </p>
                  </div>
                </div>

                {verifyNotice && (
                  <p
                    className={`rounded-lg px-3 py-2 text-[11px] font-medium ${
                      verifyNotice.ok
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-600'
                    }`}
                  >
                    {verifyNotice.text}
                  </p>
                )}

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
                            ? tr('待設寄信金鑰', 'Awaiting Email Config')
                            : tr('寄送失敗（見管理後台）', 'Failed (check Admin)')}
                      </span>
                    </div>
                    {emailNotice.detail && (
                      <p className="mt-1 text-zinc-500">{emailNotice.detail}</p>
                    )}
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isResending}
                    onClick={handleResendVerification}
                    className="flex-1 rounded-xl border border-[#E6E4DF] bg-white py-2.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
                  >
                    {isResending
                      ? tr('寄送中...', 'Sending...')
                      : tr('重新寄送確認信', 'Resend Link')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg('');
                      setVerifyNotice(null);
                      setAuthMode('login');
                    }}
                    className="flex-1 rounded-xl bg-[#141619] py-2.5 text-xs font-semibold text-white transition hover:bg-zinc-800"
                  >
                    {tr('返回登入頁面', 'Back to Sign In')}
                  </button>
                </div>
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

                  {verifyNotice && (
                    <p
                      className={`rounded-lg px-2.5 py-2 text-[11px] font-medium leading-snug ${
                        verifyNotice.ok
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border border-rose-200 bg-rose-50 text-rose-600'
                      }`}
                    >
                      {verifyNotice.text}
                    </p>
                  )}

                  {errorMsg && (
                    <div className="space-y-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] leading-snug text-rose-600">
                      <p>{errorMsg}</p>
                      {needsVerification && (
                        <button
                          type="button"
                          disabled={isResending}
                          onClick={handleResendVerification}
                          className="font-semibold text-[#2563EB] underline hover:text-blue-700 disabled:opacity-50"
                        >
                          {isResending
                            ? tr('重新寄送中...', 'Resending...')
                            : tr('重新寄送確認連結信 →', 'Resend verification link →')}
                        </button>
                      )}
                    </div>
                  )}

                  {authMode === 'register' && (
                    <p className="rounded-lg bg-sky-50 px-2.5 py-1.5 text-[10px] leading-snug text-sky-800">
                      {tr(
                        `送出後由 ${getSystemEmailAddress()} 寄發確認連結信；點擊確認連結完成驗證後即自動開通 ${featureFlags.defaultTrialDays || 7} 天試用。`,
                        `Confirmation link sent from ${getSystemEmailAddress()}; click the link to activate your ${featureFlags.defaultTrialDays || 7}-day trial.`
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
