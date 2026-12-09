export interface RefImageData {
  data: string; // pure base64 without data: prefix
  mimeType: string;
}

export interface AIResponse {
  analysis: string;
  prompt: string;
  advice: string[];
}

export interface DesignAnalysisPayload {
  projectName: string;
  summaryText: string;
  entities: unknown;
  aiRequest: string;
  directionDeg: number;
  layoutImage?: string; // dataURL
  referenceImage?: RefImageData | null;
  referenceImage2?: RefImageData | null;
}

export interface ProviderConfig {
  apiKey: string;
  modelId: string;
  systemInstruction?: string;
}

export interface ApiKeys {
  gemini: string;
  openai: string;
  anthropic: string;
}

export interface AiProviderConfig {
  analysisProvider: 'gemini' | 'anthropic';
  renderProvider: 'gemini' | 'openai';
  geminiAnalysisModel: string;
  geminiRenderModel: string;
  openaiRenderModel: string;
  anthropicAnalysisModel: string;
}

export const AI_STORAGE_KEYS = {
  geminiKey: 'gemini_api_key',
  openaiKey: 'openai_api_key',
  anthropicKey: 'anthropic_api_key',
  config: 'ai_config',
  geminiAnalysisModel: 'gemini_analysis_model',
  geminiRenderModel: 'gemini_render_model',
  openaiRenderModel: 'openai_render_model',
  anthropicAnalysisModel: 'anthropic_analysis_model',
} as const;

export const DEFAULT_GEMINI_ANALYSIS_MODEL = 'gemini-2.5-flash';
export const DEFAULT_GEMINI_RENDER_MODEL = 'gemini-2.5-flash-image';

const RETIRED_ANALYSIS_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-1.0-pro',
  'gemini-2.0-flash-exp',
]);

const RETIRED_RENDER_MODELS = new Set([
  'imagen-3',
  'imagen-3.0-generate-001',
]);

export function loadStoredApiKeys(): ApiKeys {
  return {
    gemini:
      localStorage.getItem(AI_STORAGE_KEYS.geminiKey) ||
      localStorage.getItem('mazyhome_gemini_api_key') ||
      '',
    openai: localStorage.getItem(AI_STORAGE_KEYS.openaiKey) || '',
    anthropic: localStorage.getItem(AI_STORAGE_KEYS.anthropicKey) || '',
  };
}

export function loadStoredAiConfig(): AiProviderConfig {
  let analysisProvider: 'gemini' | 'anthropic' = 'gemini';
  let renderProvider: 'gemini' | 'openai' = 'gemini';
  try {
    const raw = localStorage.getItem(AI_STORAGE_KEYS.config);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.analysisProvider === 'anthropic') analysisProvider = 'anthropic';
      if (parsed.renderProvider === 'openai') renderProvider = 'openai';
    }
  } catch {
    // ignore malformed json
  }

  const savedAnalysis =
    localStorage.getItem(AI_STORAGE_KEYS.geminiAnalysisModel) ||
    DEFAULT_GEMINI_ANALYSIS_MODEL;
  const savedRender =
    localStorage.getItem(AI_STORAGE_KEYS.geminiRenderModel) ||
    DEFAULT_GEMINI_RENDER_MODEL;

  return {
    analysisProvider,
    renderProvider,
    geminiAnalysisModel: RETIRED_ANALYSIS_MODELS.has(savedAnalysis)
      ? DEFAULT_GEMINI_ANALYSIS_MODEL
      : savedAnalysis,
    geminiRenderModel: RETIRED_RENDER_MODELS.has(savedRender)
      ? DEFAULT_GEMINI_RENDER_MODEL
      : savedRender,
    openaiRenderModel:
      localStorage.getItem(AI_STORAGE_KEYS.openaiRenderModel) || 'dall-e-3',
    anthropicAnalysisModel:
      localStorage.getItem(AI_STORAGE_KEYS.anthropicAnalysisModel) ||
      'claude-3-5-sonnet-20240620',
  };
}

/**
 * 查詢當前 Google AI Studio API Key 實際可用於 generateContent 與影像生成的模型清單
 */
export async function listAvailableGeminiModels(apiKey: string): Promise<{
  textModels: string[];
  imageModels: string[];
}> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
      apiKey.trim()
    )}`
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `API Key 驗證失敗 (${res.status})`);
  }

  const models = Array.isArray(data?.models) ? data.models : [];
  const textModels: string[] = [];
  const imageModels: string[] = [];

  for (const m of models) {
    const name = String(m?.name || '').replace(/^models\//, '');
    const methods: string[] = Array.isArray(m?.supportedGenerationMethods)
      ? m.supportedGenerationMethods
      : [];
    if (!name) continue;
    if (name.includes('image') || name.includes('imagen')) {
      imageModels.push(name);
    } else if (
      methods.includes('generateContent') &&
      name.startsWith('gemini') &&
      !name.includes('embedding') &&
      !name.includes('tts') &&
      !name.includes('live')
    ) {
      textModels.push(name);
    }
  }

  return { textModels, imageModels };
}

export const getDefaultSystemInstruction = () => `
你是一位世界級的「室內設計總監」與「空間幾何分析師」。
你的首要任務是：解析 2D/3D 空間佈局圖（Layout Blueprint）與參考圖的結構、風格與材質，生成高品質的 3D 寫實渲染指令，同時提供深度的專業設計報告。

# 分析報告要求
- 提供 250-400 字的詳盡診斷。
- 涵蓋：空間流動性、採光策略、色彩心理學、空間效率與材質搭配。
- 語氣必須專業、優雅且具權威性。

# 輸出規範
- 始終以繁體中文回應 analysis 與 advice 欄位。
- 回應必須是純 JSON 格式，包含：
  - "analysis": string (250-400 字完整分析段落)
  - "prompt": string (以英文撰寫的寫實渲染提示詞，強調 "Photorealistic architectural interior photograph, 8k, natural lighting, clean finish")
  - "advice": string[] (3-5 條具體可執行的設計建議)
`;

function parseJsonResponse(rawText: string, fallbackPrompt: string): AIResponse {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    return {
      analysis: String(parsed.analysis || cleaned),
      prompt: String(parsed.prompt || fallbackPrompt),
      advice: Array.isArray(parsed.advice)
        ? parsed.advice.map((x: unknown) => String(x))
        : [],
    };
  } catch {
    // 嘗試從夾雜文字中擷取 JSON 物件
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        return {
          analysis: String(parsed.analysis || cleaned),
          prompt: String(parsed.prompt || fallbackPrompt),
          advice: Array.isArray(parsed.advice)
            ? parsed.advice.map((x: unknown) => String(x))
            : [],
        };
      } catch {
        // fallback below
      }
    }
    // 即使模型未回傳嚴格 JSON，仍保留完整文字分析不遺失
    return {
      analysis: cleaned,
      prompt: `Photorealistic interior architecture photograph, ${fallbackPrompt || 'modern warm interior design'}, natural lighting, 8k`,
      advice: [],
    };
  }
}

function extractGeminiText(data: unknown): string {
  const candidates = (data as { candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }> })
    ?.candidates;
  const parts = candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  // 過濾 Gemini 3.x 的 thinking parts，取正式回應文字
  const visibleText = parts
    .filter((p) => !p?.thought && typeof p?.text === 'string')
    .map((p) => p.text as string)
    .join('\n')
    .trim();
  if (visibleText) return visibleText;
  return parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('\n')
    .trim();
}

/**
 * Google Gemini / Nano Banana (Image) 供應商
 */
export class GoogleProvider {
  async analyzeSpace(
    payload: DesignAnalysisPayload,
    config: ProviderConfig
  ): Promise<AIResponse> {
    const parts: Array<Record<string, unknown>> = [
      {
        text: `專案空間摘要：${payload.summaryText}\n幾何資料：${JSON.stringify(payload.entities)}\n正北方位角：${payload.directionDeg}°\n使用者設計需求：${payload.aiRequest || '現代質感室內空間設計'}`,
      },
    ];

    if (payload.layoutImage?.includes('base64,')) {
      const [meta, b64] = payload.layoutImage.split(',');
      const mime = meta.match(/data:(.*?);/)?.[1] || 'image/png';
      parts.push({ inlineData: { mimeType: mime, data: b64 } });
    }
    if (payload.referenceImage?.data) {
      parts.push({ text: '參考圖 1（空間風格參考）：' });
      parts.push({
        inlineData: {
          mimeType: payload.referenceImage.mimeType,
          data: payload.referenceImage.data,
        },
      });
    }
    if (payload.referenceImage2?.data) {
      parts.push({ text: '參考圖 2（材質與色調參考）：' });
      parts.push({
        inlineData: {
          mimeType: payload.referenceImage2.mimeType,
          data: payload.referenceImage2.data,
        },
      });
    }

    const candidatesToTry = Array.from(
      new Set(
        [
          config.modelId || DEFAULT_GEMINI_ANALYSIS_MODEL,
          'gemini-2.5-flash',
          'gemini-2.0-flash',
          'gemini-3.8-flash',
          'gemini-3-flash-preview',
        ].filter(Boolean)
      )
    );

    const errors: string[] = [];

    for (const modelId of candidatesToTry) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            modelId
          )}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              systemInstruction: {
                parts: [
                  {
                    text:
                      config.systemInstruction || getDefaultSystemInstruction(),
                  },
                ],
              },
              contents: [{ role: 'user', parts }],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.7,
              },
            }),
          }
        );

        const data = await res.json();
        if (!res.ok) {
          const msg = data?.error?.message || `HTTP ${res.status}`;
          errors.push(`[${modelId}] ${msg}`);
          continue;
        }

        const text = extractGeminiText(data);
        if (text) {
          return parseJsonResponse(text, payload.aiRequest);
        }
        errors.push(`[${modelId}] 模型未回傳文字內容`);
      } catch (e) {
        errors.push(`[${modelId}] ${e instanceof Error ? e.message : '網路請求失敗'}`);
      }
    }

    throw new Error(errors[0] || 'Gemini 模型請求失敗');
  }

  async generateImage(
    prompt: string,
    refImages: RefImageData[],
    layoutImage: string | undefined,
    config: ProviderConfig
  ): Promise<string> {
    const candidatesToTry = Array.from(
      new Set(
        [
          config.modelId || DEFAULT_GEMINI_RENDER_MODEL,
          'gemini-3.1-flash-image',
          'gemini-2.5-flash-image',
        ].filter(Boolean)
      )
    );

    const errors: string[] = [];

    for (const modelId of candidatesToTry) {
      if (modelId.toLowerCase().startsWith('gemini')) {
        const parts: Array<Record<string, unknown>> = [
          {
            text: `Generate a photorealistic interior architecture rendering image based on this spatial layout and style references: ${prompt}`,
          },
        ];
        if (layoutImage?.includes('base64,')) {
          const [meta, b64] = layoutImage.split(',');
          const mime = meta.match(/data:(.*?);/)?.[1] || 'image/png';
          parts.push({ inlineData: { mimeType: mime, data: b64 } });
        }
        for (const img of refImages) {
          if (img?.data) {
            parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
          }
        }

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            modelId
          )}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              contents: [{ role: 'user', parts }],
              generationConfig: {
                responseModalities: ['IMAGE', 'TEXT'],
              },
            }),
          }
        );

        const data = await res.json();
        if (!res.ok) {
          const msg = data?.error?.message || `HTTP ${res.status}`;
          errors.push(`[${modelId}] ${msg}`);
          continue;
        }

        const outParts = data?.candidates?.[0]?.content?.parts || [];
        for (const p of outParts) {
          if (p?.inlineData?.data) {
            const mime = p.inlineData.mimeType || 'image/png';
            return `data:${mime};base64,${p.inlineData.data}`;
          }
        }
        errors.push(`[${modelId}] 模型未回傳影像資料`);
      } else {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            modelId
          )}:predict?key=${encodeURIComponent(config.apiKey.trim())}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              instances: [
                { prompt: `Photorealistic interior photograph: ${prompt}` },
              ],
              parameters: { sampleCount: 1 },
            }),
          }
        );
        const data = await res.json();
        if (data?.predictions?.[0]?.bytesBase64Encoded) {
          return `data:image/png;base64,${data.predictions[0].bytesBase64Encoded}`;
        }
        errors.push(
          `[${modelId}] ${data?.error?.message || '不支援 predict 端點或無產圖權限'}`
        );
      }
    }

    const joined = errors.join('；');
    const isFreeTierLimit =
      /quota|billing|limit:\s*0|RESOURCE_EXHAUSTED|free tier|not found|not supported/i.test(
        joined
      );
    throw new Error(
      isFreeTierLimit
        ? `您的 Google AI Studio 金鑰目前為免費版或尚未啟用生圖模型計費（Free Tier 僅開放文字空間分析，產圖需啟用 Pay-as-you-go 計費，或可於齒輪設定改用 OpenAI DALL-E 3）。詳細回應：${errors[0] || joined}`
        : joined || '影像生成失敗'
    );
  }
}

/**
 * OpenAI (DALL-E 3 / GPT-Image) 產圖供應商
 */
export class OpenAIProvider {
  async generateImage(
    prompt: string,
    config: ProviderConfig
  ): Promise<string> {
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.modelId || 'dall-e-3',
        prompt: `High-end interior design visualization, photorealistic, 8k, based on description: ${prompt}`,
        n: 1,
        size: '1024x1024',
        quality: 'hd',
      }),
    });
    const result = await res.json();
    if (!res.ok || result.error) {
      throw new Error(
        result?.error?.message || `OpenAI 產圖失敗 (${res.status})`
      );
    }
    if (result?.data?.[0]?.b64_json) {
      return `data:image/png;base64,${result.data[0].b64_json}`;
    }
    return result.data[0].url;
  }
}

/**
 * Anthropic (Claude) 空間分析供應商
 */
export class AnthropicProvider {
  async analyzeSpace(
    payload: DesignAnalysisPayload,
    config: ProviderConfig
  ): Promise<AIResponse> {
    const contentBlocks: Array<Record<string, unknown>> = [
      {
        type: 'text',
        text: `專案空間摘要：${payload.summaryText}\n幾何資料：${JSON.stringify(payload.entities)}\n正北方位角：${payload.directionDeg}°\n使用者設計需求：${payload.aiRequest || '現代質感室內空間設計'}`,
      },
    ];

    if (payload.referenceImage?.data) {
      contentBlocks.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: payload.referenceImage.mimeType,
          data: payload.referenceImage.data,
        },
      });
    }
    if (payload.referenceImage2?.data) {
      contentBlocks.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: payload.referenceImage2.mimeType,
          data: payload.referenceImage2.data,
        },
      });
    }

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: config.modelId || 'claude-3-5-sonnet-20240620',
        max_tokens: 1500,
        system: config.systemInstruction || getDefaultSystemInstruction(),
        messages: [{ role: 'user', content: contentBlocks }],
      }),
    });

    const result = await res.json();
    if (!res.ok || result.error) {
      throw new Error(
        result?.error?.message || `Claude 分析失敗 (${res.status})`
      );
    }
    const text = result?.content?.[0]?.text;
    if (!text) {
      throw new Error('Claude 模型未回傳文字內容。');
    }
    return parseJsonResponse(text, payload.aiRequest);
  }
}
