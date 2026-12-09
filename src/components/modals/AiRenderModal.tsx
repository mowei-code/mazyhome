import React, { useState } from 'react';
import { KeyRound, Sparkles, X } from 'lucide-react';
import type { Shape2DItem } from '../../types/scene';

interface AiRenderModalProps {
  isOpen: boolean;
  onClose: () => void;
  shapes: Shape2DItem[];
  floorCount: number;
}

const STORAGE_KEY = 'mazyhome_gemini_api_key';

/**
 * AI 空間分析與渲染提案彈窗（支援本地端 Gemini API Key 儲存，繼承 mazydesign AI 渲染功能）
 */
export const AiRenderModal: React.FC<AiRenderModalProps> = ({
  isOpen,
  onClose,
  shapes,
  floorCount,
}) => {
  const [apiKey, setApiKey] = useState(
    () => localStorage.getItem(STORAGE_KEY) ?? ''
  );
  const [prompt, setPrompt] = useState(
    '現代北歐溫暖原木風格，自然採光，高質感室內設計提案'
  );
  const [loading, setLoading] = useState(false);
  const [resultText, setResultText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSaveKey = () => {
    localStorage.setItem(STORAGE_KEY, apiKey.trim());
    setErrorMsg(null);
  };

  const handleAnalyze = async () => {
    const key = apiKey.trim();
    if (!key) {
      setErrorMsg('請先輸入並儲存 Gemini API Key（僅儲存於本機瀏覽器）。');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setResultText(null);

    try {
      const wallCount = shapes.filter((s) => s.isWall).length;
      const summary = `目前專案共 ${floorCount} 個樓層、${wallCount} 段建築牆體、${shapes.length} 個幾何物件。使用者風格需求：${prompt}`;
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `你是一位資深室內建築設計師。請根據以下空間數據與風格需求，以繁體中文提供精簡專業的：1. 空間格局與動線分析 2. 材質與燈光搭配建議 3. 寫實渲染攝影提示詞（英文 Prompt）。\n\n${summary}`,
                  },
                ],
              },
            ],
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || 'AI 請求失敗');
      }
      const text =
        data?.candidates?.[0]?.content?.parts?.[0]?.text ??
        '未取得回覆內容，請稍後再試。';
      setResultText(text);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'AI 分析失敗，請確認 API Key。'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-white">
              AI 空間設計分析與渲染提案
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="ipad-scroll flex-1 space-y-3 overflow-y-auto p-5 text-xs">
          <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
              <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
              Gemini API Key（僅存於您的瀏覽器）
            </label>
            <div className="flex gap-1.5">
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="輸入 AIza... 金鑰"
                className="flex-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 font-mono text-[11px] text-slate-100"
              />
              <button
                type="button"
                onClick={handleSaveKey}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-[11px] text-slate-200 hover:bg-slate-700"
              >
                儲存
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">
              空間風格與渲染描述
            </label>
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 p-2.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleAnalyze}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-amber-600 py-2 font-semibold text-white shadow transition hover:opacity-95 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'AI 分析與生成提案中...' : '產生 AI 空間建議與渲染 Prompt'}
          </button>

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-[11px] text-rose-300">
              {errorMsg}
            </div>
          )}

          {resultText && (
            <div className="whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-[11px] leading-relaxed text-slate-200">
              {resultText}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
