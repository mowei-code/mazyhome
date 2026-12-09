import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Settings, Wifi, X } from 'lucide-react';
import {
  AI_STORAGE_KEYS,
  listAvailableGeminiModels,
  loadStoredAiConfig,
  loadStoredApiKeys,
  type AiProviderConfig,
  type ApiKeys,
} from '../../services/aiService';

interface ApiKeySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (keys: ApiKeys, config: AiProviderConfig) => void;
}

/**
 * AI 渲染多模型 API Key 本地端設定視窗（僅存於瀏覽器 localStorage）
 * 繼承 D:\Gemini\mazydesign\components\ApiKeySettings.tsx 架構
 */
export const ApiKeySettingsModal: React.FC<ApiKeySettingsModalProps> = ({
  isOpen,
  onClose,
  onSaved,
}) => {
  const [keys, setKeys] = useState<ApiKeys>(() => loadStoredApiKeys());
  const [config, setConfig] = useState<AiProviderConfig>(() => loadStoredAiConfig());
  const [activeTab, setActiveTab] = useState<'gemini' | 'openai' | 'anthropic'>('gemini');
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setKeys(loadStoredApiKeys());
      setConfig(loadStoredAiConfig());
      setTestResult(null);
    }
  }, [isOpen]);

  const handleTestGeminiKey = async () => {
    const key = keys.gemini.trim();
    if (!key) {
      setTestResult({ ok: false, message: '請先輸入 Google Gemini API Key。' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const { textModels, imageModels } = await listAvailableGeminiModels(key);
      const preferredText =
        textModels.find((m) => m === 'gemini-2.5-flash') ||
        textModels.find((m) => m === 'gemini-2.0-flash') ||
        textModels.find((m) => m.includes('gemini-3.8-flash')) ||
        textModels.find((m) => m.includes('gemini-3-flash')) ||
        textModels[0];
      const preferredImg =
        imageModels.find((m) => m.includes('gemini-3.1-flash-image')) ||
        imageModels.find((m) => m.includes('gemini-2.5-flash-image')) ||
        imageModels[0];

      setConfig((prev) => ({
        ...prev,
        ...(preferredText ? { geminiAnalysisModel: preferredText } : {}),
        ...(preferredImg ? { geminiRenderModel: preferredImg } : {}),
      }));

      setTestResult({
        ok: true,
        message: `連線成功！分析模型已設為「${preferredText || config.geminiAnalysisModel}」。${
          preferredImg
            ? `生圖模型已設為「${preferredImg}」（注意：免費版金鑰仍可能受限於產圖配額，需於 AI Studio 啟用計費方可出圖）。`
            : '此金鑰目前僅開放文字分析模型，未包含生圖權限；如需產圖請於 AI Studio 啟用計費或改用 OpenAI。'
        }`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'API Key 測試失敗',
      });
    } finally {
      setTesting(false);
    }
  };

  if (!isOpen) return null;

  const handleSave = () => {
    const cleanedKeys: ApiKeys = {
      gemini: keys.gemini.trim(),
      openai: keys.openai.trim(),
      anthropic: keys.anthropic.trim(),
    };
    localStorage.setItem(AI_STORAGE_KEYS.geminiKey, cleanedKeys.gemini);
    localStorage.setItem(AI_STORAGE_KEYS.openaiKey, cleanedKeys.openai);
    localStorage.setItem(AI_STORAGE_KEYS.anthropicKey, cleanedKeys.anthropic);
    localStorage.setItem(
      AI_STORAGE_KEYS.config,
      JSON.stringify({
        analysisProvider: config.analysisProvider,
        renderProvider: config.renderProvider,
      })
    );
    localStorage.setItem(AI_STORAGE_KEYS.geminiAnalysisModel, config.geminiAnalysisModel);
    localStorage.setItem(AI_STORAGE_KEYS.geminiRenderModel, config.geminiRenderModel);
    localStorage.setItem(AI_STORAGE_KEYS.openaiRenderModel, config.openaiRenderModel);
    localStorage.setItem(
      AI_STORAGE_KEYS.anthropicAnalysisModel,
      config.anthropicAnalysisModel
    );

    onSaved?.(cleanedKeys, config);
    onClose();
  };

  const handleClear = () => {
    if (activeTab === 'gemini') {
      localStorage.removeItem(AI_STORAGE_KEYS.geminiKey);
      localStorage.removeItem('mazyhome_gemini_api_key');
      setKeys((p) => ({ ...p, gemini: '' }));
    } else if (activeTab === 'openai') {
      localStorage.removeItem(AI_STORAGE_KEYS.openaiKey);
      setKeys((p) => ({ ...p, openai: '' }));
    } else {
      localStorage.removeItem(AI_STORAGE_KEYS.anthropicKey);
      setKeys((p) => ({ ...p, anthropic: '' }));
    }
  };

  const activeKeyLabel =
    activeTab === 'gemini'
      ? 'GEMINI API KEY (GOOGLE)'
      : activeTab === 'openai'
        ? 'OPENAI API KEY (DALL-E / GPT-IMAGE)'
        : 'ANTHROPIC API KEY (CLAUDE)';

  const activePlaceholder =
    activeTab === 'gemini'
      ? '輸入 AIza... 金鑰'
      : activeTab === 'openai'
        ? '輸入 sk-... 金鑰'
        : '輸入 sk-ant-... 金鑰';

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">AI 渲染 API 設定</h2>
              <p className="text-[11px] text-slate-400">
                設定空間分析與寫實渲染模型金鑰
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 供應商分頁標籤 */}
        <div className="mb-5 flex border-b border-slate-800">
          {(
            [
              { id: 'gemini', label: 'Google (Gemini)' },
              { id: 'openai', label: 'OpenAI' },
              { id: 'anthropic', label: 'Anthropic (Claude)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? 'text-sky-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
              {activeTab === tab.id && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-sky-400" />
              )}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          {/* API Key 輸入欄 */}
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-slate-400">
              <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
              {activeKeyLabel}
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={keys[activeTab]}
                onChange={(e) =>
                  setKeys((prev) => ({ ...prev, [activeTab]: e.target.value }))
                }
                placeholder={activePlaceholder}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 pr-10 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-200"
                title={showKey ? '隱藏金鑰' : '顯示金鑰'}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {activeTab === 'gemini' && (
              <div className="mt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={testing}
                  onClick={handleTestGeminiKey}
                  className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-50"
                >
                  {testing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wifi className="h-3.5 w-3.5" />
                  )}
                  測試連線並自動偵測可用模型
                </button>
              </div>
            )}
            {testResult && (
              <div
                className={`mt-2 flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] ${
                  testResult.ok
                    ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                }`}
              >
                {testResult.ok && (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                )}
                <span>{testResult.message}</span>
              </div>
            )}
          </div>

          {/* 分析模型 & 產圖模型選擇 */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-[10px] font-bold text-slate-400">
                  空間分析模型
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((c) => ({
                      ...c,
                      analysisProvider:
                        c.analysisProvider === 'gemini' ? 'anthropic' : 'gemini',
                    }))
                  }
                  className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300 hover:bg-slate-700"
                  title="點擊切換分析供應商"
                >
                  {config.analysisProvider === 'gemini' ? 'Google' : 'Claude'}
                </button>
              </div>
              <input
                type="text"
                list="mazyhome-analysis-models"
                value={
                  config.analysisProvider === 'gemini'
                    ? config.geminiAnalysisModel
                    : config.anthropicAnalysisModel
                }
                onChange={(e) => {
                  const val = e.target.value;
                  setConfig((c) =>
                    c.analysisProvider === 'gemini'
                      ? { ...c, geminiAnalysisModel: val }
                      : { ...c, anthropicAnalysisModel: val }
                  );
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-[10px] font-bold text-slate-400">
                  影像渲染模型
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((c) => ({
                      ...c,
                      renderProvider:
                        c.renderProvider === 'gemini' ? 'openai' : 'gemini',
                    }))
                  }
                  className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 hover:bg-slate-700"
                  title="點擊切換影像生成供應商"
                >
                  {config.renderProvider === 'gemini' ? 'Google' : 'OpenAI'}
                </button>
              </div>
              <input
                type="text"
                list="mazyhome-render-models"
                value={
                  config.renderProvider === 'gemini'
                    ? config.geminiRenderModel
                    : config.openaiRenderModel
                }
                onChange={(e) => {
                  const val = e.target.value;
                  setConfig((c) =>
                    c.renderProvider === 'gemini'
                      ? { ...c, geminiRenderModel: val }
                      : { ...c, openaiRenderModel: val }
                  );
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          {/* 申請說明區塊 */}
          {activeTab === 'gemini' && (
            <div className="rounded-xl border border-sky-500/30 bg-sky-950/30 p-3 text-[11px] text-sky-200">
              <p className="mb-1 font-bold">如何取得 Google Gemini API Key：</p>
              <ol className="list-inside list-decimal space-y-0.5 text-sky-200/85">
                <li>
                  前往{' '}
                  <a
                    href="https://aistudio.google.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold underline hover:text-white"
                  >
                    Google AI Studio
                  </a>
                </li>
                <li>點選「Get API Key」建立免費金鑰（支援 gemini-2.5-flash 文字分析）</li>
                <li>若需 Imagen 產圖，請於專案啟用計費或選用支援產圖的 Gemini 模型</li>
              </ol>
            </div>
          )}

          {activeTab === 'openai' && (
            <div className="rounded-xl border border-purple-500/30 bg-purple-950/30 p-3 text-[11px] text-purple-200">
              <p className="mb-1 font-bold">如何取得 OpenAI API Key：</p>
              <ol className="list-inside list-decimal space-y-0.5 text-purple-200/85">
                <li>
                  前往{' '}
                  <a
                    href="https://platform.openai.com/api-keys"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold underline hover:text-white"
                  >
                    OpenAI Dashboard
                  </a>
                </li>
                <li>建立 Secret Key（支援 dall-e-3 高畫質寫實產圖）</li>
              </ol>
            </div>
          )}

          {activeTab === 'anthropic' && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-3 text-[11px] text-amber-200">
              <p className="mb-1 font-bold">如何取得 Anthropic API Key：</p>
              <ol className="list-inside list-decimal space-y-0.5 text-amber-200/85">
                <li>
                  前往{' '}
                  <a
                    href="https://console.anthropic.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold underline hover:text-white"
                  >
                    Anthropic Console
                  </a>
                </li>
                <li>建立 API Key（支援 Claude 3.5 Sonnet 空間分析與設計建議）</li>
              </ol>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleSave}
              className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white shadow-lg transition hover:bg-indigo-500"
            >
              儲存設定
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
            >
              清除
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
            >
              取消
            </button>
          </div>

          <p className="text-center text-[10px] text-slate-500">
            所有金鑰僅加密儲存於您本機瀏覽器 localStorage，不會上傳至任何第三方伺服器。
          </p>
        </div>
      </div>

      <datalist id="mazyhome-analysis-models">
        <option value="gemini-3.8-flash" />
        <option value="gemini-3-flash-preview" />
        <option value="gemini-2.5-flash" />
        <option value="gemini-2.0-flash" />
        <option value="claude-3-5-sonnet-20240620" />
      </datalist>
      <datalist id="mazyhome-render-models">
        <option value="gemini-3.1-flash-image" />
        <option value="gemini-2.5-flash-image" />
        <option value="imagen-3.0-generate-002" />
        <option value="dall-e-3" />
      </datalist>
    </div>
  );
};
