import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Mail,
  User,
  X,
} from 'lucide-react';
import { Hero3DScene, type Hero3DSceneHandle } from './Hero3DScene';
import './landingPrototype.css';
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
  const [activeStage, setActiveStage] = useState<number>(0);
  const heroSceneRef = useRef<Hero3DSceneHandle>(null);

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

  const handleJumpToStage = (stageIdx: number) => {
    setActiveStage(stageIdx);
    heroSceneRef.current?.jumpToStage(stageIdx);
  };

  const featureCards = [
    {
      no: '01',
      title: tr('簡單 3D 畫牆體 · 墨線轉3D', 'Easy 3D Walls · Ink Lines to 3D'),
      desc: tr(
        '自己拉線畫牆、門窗直接放；或平面墨線輸入，直接變成 3D 空間。',
        'Draw walls line by line and drop doors and windows on; or feed in a floor-plan ink drawing and turn it straight into a 3D space.'
      ),
    },
    {
      no: '02',
      title: tr('整合外部 GLB', 'Integrate External GLB'),
      desc: tr(
        'Blender、SketchUp 等軟體匯出的 GLB 模型，匯入後一起配置。',
        'Import GLB models exported from Blender, SketchUp and other 3D software, then arrange them together.'
      ),
    },
    {
      no: '03',
      title: tr('家具配置', 'Furniture Layout'),
      desc: tr(
        '32 款內建 GLB 家具，與你自己的模型一起擺；AI 渲染輔助光線。',
        '32 built-in GLB furniture pieces alongside your own models, with AI rendering for light.'
      ),
    },
    {
      no: '04',
      title: tr('AR 預覽 · 模型輸出', 'AR Preview · Model Export'),
      desc: tr(
        '手機掃描預覽，匯出 GLB / USDZ / OBJ / FBX / DAE。',
        'Scan to preview on your phone; export GLB / USDZ / OBJ / FBX / DAE.'
      ),
    },
  ];

  return (
    <div className="mazy-landing-root">
      {/* 頂部淺灰毛玻璃導覽列（迷宮 Logo + MazyHome + v0.0.34 + EN + 登入） */}
      <header className="ml-header">
        <div className="ml-brand">
          <svg width="42" height="42" viewBox="0 0 48 48" aria-hidden="true">
            <g fill="none" stroke="#14161a" strokeWidth="3" strokeLinecap="square">
              <path d="M6 42 V6 H42 V30 H20 V20 H32" />
              <path d="M6 30 H14 V42" />
            </g>
            <circle cx="6" cy="6" r="3.4" fill="#1f4fd8" />
            <circle cx="42" cy="30" r="3.4" fill="#1f4fd8" />
            <circle cx="20" cy="20" r="3.4" fill="#1f4fd8" />
          </svg>
          <span className="ml-brand-name">MazyHome</span>
          <span className="ml-version">v{versionInfo.version}</span>
        </div>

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
            <p className="ml-eyebrow">● 3D WALLS · GLB INTEGRATION · AR EXPORT</p>
            <h1 className="ml-h1">
              <span>{tr('自己畫牆體，整合你的', 'Draw your own walls, integrate your')}</span>{' '}
              <span className="ml-blue">{tr('3D 模型', '3D models')}</span>
            </h1>
            <p className="ml-subtitle">
              {tr(
                '不用學複雜的 3D 軟體，簡單畫出牆體與空間；匯入 Blender、SketchUp 等軟體匯出的 GLB 模型，在 MazyHome 裡整合配置，再輸出 AR 預覽與模型檔。',
                'No complex 3D software to learn: draw walls and spaces simply, import GLB models exported from Blender, SketchUp and more, arrange everything together in MazyHome, then export AR previews and model files.'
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

            <div className="ml-stats">
              <div className="ml-stat">
                <b>
                  <span className="ml-blue">9</span> {tr('種', 'types')}
                </b>
                <span>{tr('建築門窗', 'Architectural doors & windows')}</span>
              </div>
              <div className="ml-stat">
                <b>
                  <span className="ml-blue">GLB</span>
                </b>
                <span>{tr('外部模型匯入整合', 'External model import')}</span>
              </div>
              <div className="ml-stat">
                <b>AR</b>
                <span>{tr('iOS / Android 即時掃描', 'iOS / Android live scan')}</span>
              </div>
            </div>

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
              onClick={() => handleJumpToStage(idx)}
              onMouseEnter={() => {
                if (typeof window !== 'undefined' && window.matchMedia('(hover:hover)').matches) {
                  handleJumpToStage(idx);
                }
              }}
              onFocus={() => handleJumpToStage(idx)}
              className={`ml-card ${activeStage === idx ? 'active' : ''}`}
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
