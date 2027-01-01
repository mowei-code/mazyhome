import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Box,
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Scan,
  Sliders,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import { SceneCanvas } from '../SceneCanvas';
import {
  DEFAULT_FLOORS,
  type FloorLevel,
  type FurnitureItem,
  type LightConfig,
  type OpeningItem,
  type Shape2DItem,
  type VerticalItem,
} from '../../types/scene';
import {
  decodeArScenePayload,
  extractArHashToken,
  extractCloudArUrls,
  type ArScenePayload,
} from '../../utils/arShare';
import {
  exportSceneToGLBBlob,
  exportSceneToUSDZBlob,
} from '../../utils/exporters';
import { useLanguage } from '../../utils/i18n';

interface ARViewerPageProps {
  /** 若由桌面端「直接預覽 AR」開啟，可直接傳入現有匯出根節點 */
  directExportRoot?: THREE.Group | null;
  onExit: () => void;
}

type MobilePlatform = 'ios' | 'android' | 'desktop';

function detectPlatform(): MobilePlatform {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

const DEFAULT_LIGHT: LightConfig = {
  azimuthDeg: 45,
  elevationDeg: 55,
  ambientIntensity: 0.6,
  sunIntensity: 1.25,
};

/** 1x1 透明圖（iOS Safari Quick Look 規範：<a rel="ar"> 內部必須包含 <img>） */
const TRANSPARENT_IMG =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export const ARViewerPage: React.FC<ARViewerPageProps> = ({
  directExportRoot,
  onExit,
}) => {
  const { isEn, language } = useLanguage();
  const isEnRef = useRef(isEn);
  isEnRef.current = isEn;

  const platform = useMemo<MobilePlatform>(() => detectPlatform(), []);
  const exportRootRef = useRef<THREE.Group>(null);
  const directRootRef = useRef<THREE.Group | null>(directExportRoot ?? null);
  directRootRef.current = directExportRoot ?? null;
  const modelViewerRef = useRef<HTMLElement & { activateAR?: () => void }>(null);
  const startedBuildRef = useRef(false);

  const cloudUrls = useMemo(() => extractCloudArUrls(), []);
  const hasCloudUrls = Boolean(cloudUrls.glbUrl || cloudUrls.usdzUrl);

  const [payload, setPayload] = useState<ArScenePayload | null>(null);
  const [glbUrl, setGlbUrl] = useState<string>(() => cloudUrls.glbUrl ?? '');
  const [usdzUrl, setUsdzUrl] = useState<string>(() => cloudUrls.usdzUrl ?? '');
  const [status, setStatus] = useState<'decoding' | 'building' | 'ready' | 'error'>(
    hasCloudUrls ? 'ready' : directExportRoot ? 'building' : 'decoding'
  );
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [viewerReady, setViewerReady] = useState(
    () => typeof customElements !== 'undefined' && Boolean(customElements.get('model-viewer'))
  );
  const [showArControls, setShowArControls] = useState(false);
  const [exposure, setExposure] = useState(1.0);
  const [shadowIntensity, setShadowIntensity] = useState(1.0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [lightTone, setLightTone] = useState<'natural' | 'warm' | 'cool'>('natural');
  const [hasAnimations, setHasAnimations] = useState(false);
  const [isAnimPlaying, setIsAnimPlaying] = useState(true);
  const [matRoughness, setMatRoughness] = useState(0.6);
  const [matMetallic, setMatMetallic] = useState(0.1);
  const [activeTintHex, setActiveTintHex] = useState<string | null>(null);

  // 1. 動態載入 @google/model-viewer（僅執行一次，不依賴 tr 參考避免無限重跑）
  useEffect(() => {
    if (customElements.get('model-viewer')) {
      setViewerReady(true);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-mazyhome-model-viewer]'
    );
    if (existing) {
      const onLoad = () => setViewerReady(true);
      existing.addEventListener('load', onLoad);
      return () => existing.removeEventListener('load', onLoad);
    }
    const script = document.createElement('script');
    script.type = 'module';
    script.dataset.mazyhomeModelViewer = '1';
    script.src =
      'https://ajax.googleapis.com/ajax/libs/model-viewer/4.0.0/model-viewer.min.js';
    script.onload = () => setViewerReady(true);
    script.onerror = () => {
      console.warn('[ARViewerPage] model-viewer failed to load from CDN');
    };
    document.body.appendChild(script);
  }, []);

  // 2. 若沒有 directExportRoot 且非雲端直連網址，從網址 Hash 解碼 AR 3D 場景（僅執行一次）
  useEffect(() => {
    if (directRootRef.current || hasCloudUrls) return;
    let cancelled = false;
    const token = extractArHashToken();
    if (!token) {
      setStatus('error');
      setErrorMsg(
        isEnRef.current
          ? 'No AR model data found in URL. Please re-scan the QR code from the editor.'
          : '未偵測到 AR 模型資料，請從編輯器重新掃描 QR Code。'
      );
      return;
    }

    decodeArScenePayload(token).then((decoded) => {
      if (cancelled) return;
      if (
        !decoded ||
        (!decoded.shapes.length &&
          !decoded.furnitures.length &&
          !decoded.circulations.length)
      ) {
        setStatus('error');
        setErrorMsg(
          isEnRef.current
            ? 'Failed to decode AR model or scene is empty.'
            : 'AR 模型資料解析失敗或場景為空。'
        );
        return;
      }
      setPayload(decoded);
      setStatus('building');
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // 3. 等待 export-root 建構完成（輪詢最多 8 秒），產出 .glb 與 .usdz Blob URL
  useEffect(() => {
    if (status !== 'building' || startedBuildRef.current) return;
    startedBuildRef.current = true;

    let cancelled = false;
    let createdGlb = '';
    let createdUsdz = '';

    const waitForRoot = async (): Promise<THREE.Group | null> => {
      const maxTries = directRootRef.current ? 5 : 80; // 最多 8 秒（手機離屏建構較慢）
      for (let i = 0; i < maxTries; i++) {
        if (cancelled) return null;
        const root = directRootRef.current ?? exportRootRef.current;
        if (root && root.children.length > 0) {
          // 確認底下至少有一個 Mesh 可匯出
          let meshCount = 0;
          root.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) meshCount += 1;
          });
          if (meshCount > 0) return root;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      return null;
    };

    const buildBlobs = async () => {
      const root = await waitForRoot();
      if (cancelled) return;
      if (!root) {
        setStatus('error');
        setErrorMsg(
          isEnRef.current
            ? 'No 3D geometry ready to build AR model. Please try downloading GLB/USDZ directly.'
            : '場景沒有可產出的 3D 模型幾何，請返回編輯器直接下載 GLB/USDZ。'
        );
        return;
      }

      try {
        // 優先產出目前裝置最需要的格式（iOS: USDZ / Android: GLB）
        let glbBlobUrl = '';
        let usdzBlobUrl = '';

        try {
          const glbBlob = await exportSceneToGLBBlob(root);
          createdGlb = URL.createObjectURL(glbBlob);
          glbBlobUrl = createdGlb;
        } catch (gErr) {
          console.warn('[ARViewerPage] GLB generation error:', gErr);
        }

        try {
          const usdzBlob = await exportSceneToUSDZBlob(root);
          createdUsdz = URL.createObjectURL(usdzBlob);
          usdzBlobUrl = createdUsdz;
        } catch (uErr) {
          console.warn('[ARViewerPage] USDZ generation skipped:', uErr);
        }

        if (!glbBlobUrl && !usdzBlobUrl) {
          throw new Error(
            isEnRef.current
              ? 'Failed to generate both GLB and USDZ files.'
              : '無法產生 GLB 與 USDZ 模型檔案。'
          );
        }

        if (!cancelled) {
          setGlbUrl(glbBlobUrl);
          setUsdzUrl(usdzBlobUrl);
          setStatus('ready');
        }
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(
            err instanceof Error
              ? err.message
              : isEnRef.current
                ? 'Failed to generate AR model'
                : 'AR 模型產出失敗'
          );
        }
      }
    };

    buildBlobs();

    return () => {
      cancelled = true;
      startedBuildRef.current = false;
    };
  }, [status]);

  useEffect(() => {
    const el = modelViewerRef.current as
      | (HTMLElement & {
          availableAnimations?: string[];
          play?: () => void;
          pause?: () => void;
          model?: {
            materials?: Array<{
              pbrMetallicRoughness?: {
                setBaseColorFactor: (rgba: [number, number, number, number]) => void;
                setRoughnessFactor: (v: number) => void;
                setMetallicFactor: (v: number) => void;
              };
            }>;
          };
        })
      | null;
    if (!el || status !== 'ready' || !viewerReady) return;
    const onLoad = () => {
      const anims = el.availableAnimations ?? [];
      setHasAnimations(anims.length > 0);
      if (anims.length > 0 && isAnimPlaying) {
        el.play?.();
      }
    };
    el.addEventListener('load', onLoad);
    return () => el.removeEventListener('load', onLoad);
  }, [status, viewerReady, glbUrl, isAnimPlaying]);

  const applyMaterialOverride = (
    hex: string | null,
    roughness: number,
    metallic: number
  ) => {
    const el = modelViewerRef.current as
      | (HTMLElement & {
          model?: {
            materials?: Array<{
              pbrMetallicRoughness?: {
                setBaseColorFactor: (rgba: [number, number, number, number]) => void;
                setRoughnessFactor: (v: number) => void;
                setMetallicFactor: (v: number) => void;
              };
            }>;
          };
        })
      | null;
    const mats = el?.model?.materials;
    if (!mats || mats.length === 0) return;
    for (const m of mats) {
      const pbr = m.pbrMetallicRoughness;
      if (!pbr) continue;
      pbr.setRoughnessFactor(roughness);
      pbr.setMetallicFactor(metallic);
      if (hex) {
        const c = new THREE.Color(hex);
        pbr.setBaseColorFactor([c.r, c.g, c.b, 1]);
      }
    }
  };

  // 卸載時僅釋放本地生成的 Blob URL（不釋放雲端 https URL）
  useEffect(() => {
    return () => {
      if (glbUrl && glbUrl.startsWith('blob:')) URL.revokeObjectURL(glbUrl);
      if (usdzUrl && usdzUrl.startsWith('blob:')) URL.revokeObjectURL(usdzUrl);
    };
  }, [glbUrl, usdzUrl]);

  const floors: FloorLevel[] = payload?.floors?.length ? payload.floors : DEFAULT_FLOORS;
  const shapes: Shape2DItem[] = payload?.shapes ?? [];
  const openings: OpeningItem[] = payload?.openings ?? [];
  const circulations: VerticalItem[] = payload?.circulations ?? [];
  const furnitures: FurnitureItem[] = payload?.furnitures ?? [];

  const platformBadge =
    platform === 'ios'
      ? isEn
        ? 'iOS Detected · AR Quick Look (.usdz)'
        : '已辨識 iOS 裝置 · Quick Look (.usdz)'
      : platform === 'android'
        ? isEn
          ? 'Android Detected · WebXR / Scene Viewer (.glb)'
          : '已辨識 Android 裝置 · 3D/AR (.glb)'
        : isEn
          ? 'Desktop 3D AR Preview'
          : '桌面端 AR 模型預覽';

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-slate-950 text-slate-100">
      {/* 頂部精簡工具列 */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/95 px-3 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExit}
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>
              {directExportRoot
                ? isEn
                  ? 'Back'
                  : '返回設計器'
                : isEn
                  ? 'Home'
                  : '回到主頁'}
            </span>
          </button>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-sky-400">
            <Box className="h-4 w-4" />
            <span className="hidden sm:inline">
              {isEn ? 'MazyHome AR Model Viewer' : 'MazyHome AR 空間模型預覽'}
            </span>
          </span>
        </div>

        {status === 'ready' && (
          <div className="flex items-center gap-1.5">
            {glbUrl && (
              <a
                href={glbUrl}
                download="mazyhome-ar.glb"
                className="flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
              >
                <Download className="h-3 w-3" />
                GLB
              </a>
            )}
            {usdzUrl && (
              <a
                href={usdzUrl}
                download="mazyhome-ar.usdz"
                className="flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-sky-500"
              >
                <Download className="h-3 w-3" />
                USDZ
              </a>
            )}
          </div>
        )}
      </header>

      {/* 裝置自動辨識提示列 */}
      <div className="flex shrink-0 items-center justify-center gap-1.5 border-b border-slate-800/80 bg-slate-900/70 px-3 py-1.5 text-[11px] text-slate-300">
        <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
        <span>{platformBadge}</span>
      </div>

      {/* 主預覽區 */}
      <main className="relative flex-1 overflow-hidden bg-slate-900">
        {status !== 'ready' && status !== 'error' && (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-300">
            <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
            <p className="text-xs">
              {status === 'decoding'
                ? isEn
                  ? 'Decoding AR scene...'
                  : '正在解析 AR 空間資料...'
                : isEn
                  ? 'Building GLB / USDZ AR model...'
                  : '正在生成 3D GLB / USDZ AR 模型...'}
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="max-w-sm rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              {errorMsg}
            </p>
            <button
              type="button"
              onClick={onExit}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
            >
              {directExportRoot
                ? isEn
                  ? 'Back to Editor'
                  : '返回設計器'
                : isEn
                  ? 'Go to MazyHome Home'
                  : '前往 MazyHome 入口主頁'}
            </button>
          </div>
        )}

        {status === 'ready' && (
          <>
            {viewerReady && glbUrl ? (
              React.createElement('model-viewer', {
                ref: modelViewerRef,
                src: glbUrl,
                'ios-src': usdzUrl || undefined,
                alt: 'MazyHome 3D AR Model',
                ar: true,
                'ar-modes':
                  platform === 'ios'
                    ? 'quick-look webxr scene-viewer'
                    : 'webxr scene-viewer quick-look',
                'camera-controls': true,
                'auto-rotate': autoRotate ? true : undefined,
                autoplay: isAnimPlaying ? true : undefined,
                exposure: String(
                  lightTone === 'warm'
                    ? Math.min(2, exposure * 1.12)
                    : lightTone === 'cool'
                      ? Math.max(0.4, exposure * 0.96)
                      : exposure
                ),
                'shadow-intensity': String(shadowIntensity),
                loading: 'eager',
                reveal: 'auto',
                style: {
                  width: '100%',
                  height: '100%',
                  background:
                    lightTone === 'warm'
                      ? '#1c1917'
                      : lightTone === 'cool'
                        ? '#0b1324'
                        : '#0f172a',
                },
              })
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-xs text-slate-300">
                <Box className="h-10 w-10 text-sky-400" />
                <p>
                  {isEn
                    ? '3D model generated! Tap the button below to launch AR or download.'
                    : '3D 模型已生成！請點擊下方按鈕開啟手機 AR 或下載模型檔。'}
                </p>
              </div>
            )}

            {/* 手機端浮動光線與材質微調按鈕 + 收合式控制面板 */}
            {viewerReady && glbUrl && (
              <div className="absolute right-3 top-3 z-20 flex flex-col items-end gap-2">
                <div className="flex items-center gap-1.5">
                  {hasAnimations && (
                    <button
                      type="button"
                      onClick={() => {
                        const el = modelViewerRef.current as
                          | (HTMLElement & {
                              play?: () => void;
                              pause?: () => void;
                            })
                          | null;
                        if (isAnimPlaying) {
                          el?.pause?.();
                          setIsAnimPlaying(false);
                        } else {
                          el?.play?.();
                          setIsAnimPlaying(true);
                        }
                      }}
                      className="flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-[11px] font-medium text-slate-100 shadow-lg backdrop-blur-md hover:border-sky-400"
                    >
                      {isAnimPlaying ? (
                        <Pause className="h-3.5 w-3.5 text-amber-400" />
                      ) : (
                        <Play className="h-3.5 w-3.5 text-emerald-400" />
                      )}
                      <span>
                        {isAnimPlaying
                          ? isEn
                            ? 'Pause'
                            : '暫停動畫'
                          : isEn
                            ? 'Play'
                            : '播放動畫'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowArControls((v) => !v)}
                    className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold shadow-lg backdrop-blur-md transition ${
                      showArControls
                        ? 'border-sky-400 bg-sky-600 text-white'
                        : 'border-slate-700 bg-slate-900/90 text-slate-100 hover:border-sky-400'
                    }`}
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Light & Mat' : '光線 / 材質'}</span>
                  </button>
                </div>

                {showArControls && (
                  <div className="w-64 space-y-2.5 rounded-2xl border border-slate-700/80 bg-slate-900/95 p-3 text-[11px] text-slate-200 shadow-2xl backdrop-blur-md">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                      <span className="flex items-center gap-1 font-semibold text-sky-300">
                        <Sun className="h-3.5 w-3.5" />
                        {isEn ? 'Mobile AR Controls' : '手機 AR 調光與材質'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowArControls(false)}
                        className="rounded p-0.5 text-slate-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* 光線色溫 */}
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          ['natural', isEn ? 'Natural' : '自然光'],
                          ['warm', isEn ? 'Warm' : '暖黃光'],
                          ['cool', isEn ? 'Cool' : '冷白光'],
                        ] as const
                      ).map(([tone, label]) => (
                        <button
                          key={tone}
                          type="button"
                          onClick={() => setLightTone(tone)}
                          className={`rounded-lg border py-1 text-[10px] font-medium transition ${
                            lightTone === tone
                              ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                              : 'border-slate-700 bg-slate-800 text-slate-300'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {/* 曝光與陰影 */}
                    <div>
                      <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
                        <span>{isEn ? 'Exposure' : '光線亮度'}</span>
                        <span className="font-mono text-sky-300">
                          {exposure.toFixed(1)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.4}
                        max={2.0}
                        step={0.1}
                        value={exposure}
                        onChange={(e) => setExposure(parseFloat(e.target.value))}
                        className="w-full accent-sky-500"
                      />
                    </div>

                    <div>
                      <div className="mb-0.5 flex justify-between text-[10px] text-slate-400">
                        <span>{isEn ? 'Shadow' : '陰影強度'}</span>
                        <span className="font-mono text-sky-300">
                          {shadowIntensity.toFixed(1)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={2.0}
                        step={0.1}
                        value={shadowIntensity}
                        onChange={(e) =>
                          setShadowIntensity(parseFloat(e.target.value))
                        }
                        className="w-full accent-sky-500"
                      />
                    </div>

                    {/* 材質色票 */}
                    <div className="border-t border-slate-800 pt-2">
                      <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
                        <span>{isEn ? 'Material Tint' : '整體材質色調'}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTintHex(null);
                            setMatRoughness(0.6);
                            setMatMetallic(0.1);
                            applyMaterialOverride('#ffffff', 0.6, 0.1);
                          }}
                          className="flex items-center gap-0.5 text-[10px] text-sky-300 hover:underline"
                        >
                          <RotateCcw className="h-2.5 w-2.5" />
                          {isEn ? 'Reset' : '重設'}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          '#ffffff',
                          '#f5efe6',
                          '#d4b48c',
                          '#94a3b8',
                          '#334155',
                          '#38bdf8',
                        ].map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => {
                              setActiveTintHex(hex);
                              applyMaterialOverride(
                                hex,
                                matRoughness,
                                matMetallic
                              );
                            }}
                            className={`h-5 w-5 rounded-full border transition ${
                              activeTintHex === hex
                                ? 'scale-110 border-sky-400 ring-1 ring-sky-400'
                                : 'border-slate-600'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="flex justify-between text-[9px] text-slate-400">
                          <span>{isEn ? 'Rough' : '粗糙'}</span>
                          <span>{matRoughness.toFixed(1)}</span>
                        </div>
                        <input
                          type="range"
                          min={0.05}
                          max={1}
                          step={0.05}
                          value={matRoughness}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value);
                            setMatRoughness(v);
                            applyMaterialOverride(activeTintHex, v, matMetallic);
                          }}
                          className="w-full accent-indigo-500"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[9px] text-slate-400">
                          <span>{isEn ? 'Metal' : '金屬'}</span>
                          <span>{matMetallic.toFixed(1)}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={matMetallic}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value);
                            setMatMetallic(v);
                            applyMaterialOverride(
                              activeTintHex,
                              matRoughness,
                              v
                            );
                          }}
                          className="w-full accent-indigo-500"
                        />
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center justify-between border-t border-slate-800 pt-1.5 text-[10px] text-slate-300">
                      <span>{isEn ? 'Auto Rotate' : '自動旋轉展示'}</span>
                      <input
                        type="checkbox"
                        checked={autoRotate}
                        onChange={(e) => setAutoRotate(e.target.checked)}
                      />
                    </label>
                  </div>
                )}
              </div>
            )}

            {/* 底部依平台自動辨識的 AR 實景啟動按鈕 */}
            <div className="pointer-events-none absolute inset-x-0 bottom-5 flex flex-wrap justify-center gap-2 px-4">
              {platform === 'ios' && usdzUrl ? (
                <a
                  rel="ar"
                  href={usdzUrl}
                  download="mazyhome-ar.usdz"
                  className="pointer-events-auto flex items-center gap-2 rounded-full bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-xl transition hover:bg-sky-400 active:scale-95"
                >
                  <img src={TRANSPARENT_IMG} alt="" className="hidden" />
                  <Scan className="h-4 w-4" />
                  <span>
                    {isEn ? 'Open in iOS AR Quick Look' : '開啟 iPhone/iPad AR 實景'}
                  </span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => modelViewerRef.current?.activateAR?.()}
                  className="pointer-events-auto flex items-center gap-2 rounded-full bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-xl transition hover:bg-sky-400 active:scale-95"
                >
                  <Scan className="h-4 w-4" />
                  <span>
                    {platform === 'android'
                      ? isEn
                        ? 'Launch Android AR'
                        : '開啟 Android AR 實景放置'
                      : isEn
                        ? 'Launch AR Placement'
                        : '開啟手機 AR 實景放置'}
                  </span>
                </button>
              )}
            </div>
          </>
        )}

        {/* 離屏 SceneCanvas：僅用於從解碼後的場景建構 Three.js export-root 實體 */}
        {!directExportRoot && payload && status === 'building' && (
          <div className="pointer-events-none fixed -left-[9999px] top-0 h-[256px] w-[256px] opacity-0">
            <SceneCanvas
              shapes={shapes}
              openings={openings}
              circulations={circulations}
              furnitures={furnitures}
              importedModels={[]}
              floors={floors}
              activeFloorId={floors[0]?.id ?? 'floor-1'}
              showAllFloors
              onToggleShowAllFloors={() => {}}
              selectedId={null}
              selectedOpeningId={null}
              selectedCirculationId={null}
              selectedFurnitureId={null}
              selectedModelId={null}
              selectedPartId={null}
              showGrid={false}
              showAxes={false}
              lightConfig={payload.lightConfig ?? DEFAULT_LIGHT}
              sceneLights={payload.sceneLights ?? []}
              showLightHelpers={false}
              language={language}
              exportRootRef={exportRootRef}
              onSelectShape={() => {}}
              onSelectOpening={() => {}}
              onSelectCirculation={() => {}}
              onSelectFurniture={() => {}}
              onSelectModel={() => {}}
              onUpdateModel={() => {}}
            />
          </div>
        )}
      </main>
    </div>
  );
};
