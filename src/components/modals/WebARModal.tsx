import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import QRCode from 'qrcode';
import {
  Cloud,
  Copy,
  Download,
  Eye,
  Globe,
  Loader2,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';
import { useLanguage } from '../../utils/i18n';
import {
  buildArViewerUrl,
  encodeArScenePayload,
  type ArScenePayload,
} from '../../utils/arShare';
import {
  buildCloudArViewerUrl,
  isCloudArUploadConfigured,
  uploadArBlobToSupabase,
} from '../../utils/arCloudUpload';
import {
  exportSceneToGLBBlob,
  exportSceneToUSDZBlob,
} from '../../utils/exporters';

interface WebARModalProps {
  isOpen: boolean;
  exportRootRef?: React.RefObject<THREE.Group | null>;
  scenePayload: ArScenePayload;
  hasSceneContent: boolean;
  hasImportedModels?: boolean;
  onClose: () => void;
  onOpenDirectPreview: () => void;
  onExportGLB: () => void;
  onExportUSDZ: () => void;
}

declare const __LOCAL_LAN_IP__: string;

const WEBAR_REMOTE_URL_KEY = 'mazyhome_webar_remote_url';

function getLanOrigin(): string {
  if (typeof window === 'undefined') return '';
  const lanIp = typeof __LOCAL_LAN_IP__ === 'string' ? __LOCAL_LAN_IP__ : '';
  if (!lanIp) return '';
  const port = window.location.port ? `:${window.location.port}` : '';
  return `${window.location.protocol}//${lanIp}${port}`;
}

const DEFAULT_REMOTE_ORIGIN =
  (import.meta.env.VITE_MAZY_WEB_ORIGIN as string | undefined)?.trim() ||
  'https://mazyhome.vercel.app';

function getInitialBaseOrigin(): string {
  if (typeof window === 'undefined') return DEFAULT_REMOTE_ORIGIN;
  const isFileOrDesktop =
    window.location.protocol === 'file:' ||
    Boolean((window as unknown as { __MAZY_DESKTOP__?: { isDesktop?: boolean } }).__MAZY_DESKTOP__?.isDesktop);
  const savedRemote = localStorage.getItem(WEBAR_REMOTE_URL_KEY);
  if (isFileOrDesktop) {
    return savedRemote && savedRemote.trim()
      ? savedRemote.trim()
      : DEFAULT_REMOTE_ORIGIN;
  }
  const current = window.location.origin;
  const isLocal =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';
  if (!isLocal) return current;
  if (savedRemote && savedRemote.trim()) return savedRemote.trim();
  const lanOrigin = getLanOrigin();
  return lanOrigin || current;
}

/**
 * WebAR 手機預覽連線浮動視窗（可拖曳移動）
 * - 若已設定 Supabase 雲端儲存：自動將「繪製牆體 + 匯入 GLB」完整合併檔上傳，產生極短、高辨識率的 QR Code
 * - 若未設定雲端儲存：自動降級為網址壓縮編碼模式（僅含繪製幾何）
 */
export const WebARModal: React.FC<WebARModalProps> = ({
  isOpen,
  exportRootRef,
  scenePayload,
  hasSceneContent,
  hasImportedModels = false,
  onClose,
  onOpenDirectPreview,
  onExportGLB,
  onExportUSDZ,
}) => {
  const { tr } = useLanguage();
  const panelRef = useRef<HTMLDivElement>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [baseOrigin, setBaseOrigin] = useState<string>(getInitialBaseOrigin);
  const [arFullUrl, setArFullUrl] = useState<string>('');
  const [qrTooLarge, setQrTooLarge] = useState(false);
  const [cloudMode, setCloudMode] = useState<'idle' | 'uploading' | 'ready' | 'fallback'>('idle');
  const [usdzSyncing, setUsdzSyncing] = useState(false);
  const [uploadedSizeText, setUploadedSizeText] = useState<string>('');
  const [cloudError, setCloudError] = useState<string>('');
  const [uploadNonce, setUploadNonce] = useState(0);
  const [showLightBulbs, setShowLightBulbs] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
  } | null>(null);

  const cloudConfigured = isCloudArUploadConfigured();
  const payloadKey = useMemo(() => JSON.stringify(scenePayload), [scenePayload]);

  // 關閉時重置狀態，下次打開重新同步最新合併場景
  useEffect(() => {
    if (!isOpen) {
      setCloudMode('idle');
      setCloudError('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (!hasSceneContent) {
      setQrDataUrl('');
      setArFullUrl('');
      setQrTooLarge(false);
      setCloudMode('idle');
      return;
    }

    let cancelled = false;

    const renderQrForUrl = async (url: string) => {
      setArFullUrl(url);
      if (url.length > 2600) {
        setQrTooLarge(true);
        setQrDataUrl('');
        return;
      }
      setQrTooLarge(false);
      const dataUrl = await QRCode.toDataURL(url, {
        width: 220,
        margin: 3,
        errorCorrectionLevel: 'M',
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      if (!cancelled) setQrDataUrl(dataUrl);
    };

    const run = async () => {
      // 1. 優先使用雲端儲存：先快速匯出並上傳 .glb（貼圖限制 1024px 加速），完成立刻顯示 QR Code！
      //    同時在背景非阻塞補傳 iOS 用 .usdz，完成後自動升級 QR Code 連結
      if (cloudConfigured && exportRootRef?.current && exportRootRef.current.children.length > 0) {
        setCloudMode('uploading');
        setUsdzSyncing(false);
        setUploadedSizeText('');
        setCloudError('');
        setQrDataUrl('');
        try {
          const fastArOpts = {
            maxTextureSize: 1024,
            includeAnimations: true,
            includeLights: true,
            showLightBulbs,
          };
          const glbBlob = await exportSceneToGLBBlob(exportRootRef.current, fastArOpts);
          const sizeLabel =
            glbBlob.size >= 1024 * 1024
              ? `${(glbBlob.size / (1024 * 1024)).toFixed(1)} MB`
              : `${Math.max(1, Math.round(glbBlob.size / 1024))} KB`;

          // 背景同步開始匯出並上傳 USDZ，不阻塞 GLB QR Code 顯示
          const usdzTask = (async () => {
            try {
              const usdzBlob = await exportSceneToUSDZBlob(
                exportRootRef.current!,
                fastArOpts
              );
              return await uploadArBlobToSupabase(usdzBlob, 'mazyhome-ar.usdz');
            } catch (uErr) {
              console.warn('[WebARModal] USDZ upload skipped:', uErr);
              return undefined;
            }
          })();

          const glbPublicUrl = await uploadArBlobToSupabase(
            glbBlob,
            'mazyhome-ar.glb'
          );

          if (cancelled) return;
          const initialUrl = buildCloudArViewerUrl(baseOrigin, glbPublicUrl);
          await renderQrForUrl(initialUrl);
          if (!cancelled) {
            setUploadedSizeText(sizeLabel);
            setCloudMode('ready');
            setUsdzSyncing(true);
          }

          const usdzPublicUrl = await usdzTask;
          if (!cancelled) {
            setUsdzSyncing(false);
            if (usdzPublicUrl) {
              const upgradedUrl = buildCloudArViewerUrl(
                baseOrigin,
                glbPublicUrl,
                usdzPublicUrl
              );
              await renderQrForUrl(upgradedUrl);
            }
          }
          return;
        } catch (err) {
          console.warn('[WebARModal] Cloud AR upload failed, using URL fallback:', err);
          if (!cancelled) {
            setUsdzSyncing(false);
            setCloudError(err instanceof Error ? err.message : String(err));
            setCloudMode('fallback');
          }
        }
      }

      // 2. 備援模式：壓縮繪製幾何寫入網址 Hash
      const token = await encodeArScenePayload(scenePayload);
      if (cancelled) return;
      const fullUrl = buildArViewerUrl(baseOrigin, token);
      await renderQrForUrl(fullUrl);
      if (!cancelled && cloudMode === 'idle') {
        setCloudMode('fallback');
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [isOpen, baseOrigin, payloadKey, hasSceneContent, cloudConfigured, uploadNonce, showLightBulbs]);

  // 點擊視窗外部自動關閉
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isLocalUrl =
    /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(baseOrigin.trim());

  const handleChangeBase = (val: string) => {
    setBaseOrigin(val);
    const trimmed = val.trim();
    if (trimmed && !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(trimmed)) {
      localStorage.setItem(WEBAR_REMOTE_URL_KEY, trimmed);
    }
  };

  return (
    <div
      ref={panelRef}
      style={
        pos
          ? { left: `${pos.left}px`, top: `${pos.top}px` }
          : { right: '12px', top: '56px' }
      }
      className="fixed z-50 w-80 overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/95 shadow-2xl backdrop-blur-md"
    >
      <div
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          const el = panelRef.current;
          if (!el) return;
          const rect = el.getBoundingClientRect();
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origLeft: rect.left,
            origTop: rect.top,
          };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current || !panelRef.current) return;
          const rect = panelRef.current.getBoundingClientRect();
          const nextLeft = Math.max(
            8,
            Math.min(
              window.innerWidth - rect.width - 8,
              dragRef.current.origLeft + (e.clientX - dragRef.current.startX)
            )
          );
          const nextTop = Math.max(
            8,
            Math.min(
              window.innerHeight - rect.height - 8,
              dragRef.current.origTop + (e.clientY - dragRef.current.startY)
            )
          );
          setPos({ left: nextLeft, top: nextTop });
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
        className="flex cursor-grab select-none items-center justify-between border-b border-slate-800 px-4 py-2.5 touch-none active:cursor-grabbing"
        title={tr('按住拖曳移動視窗', 'Drag to move window')}
      >
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-sky-400" />
          <h2 className="text-xs font-semibold text-slate-100">
            {tr('AR 模型掃描預覽', 'AR Model QR Preview')}
          </h2>
        </div>
        <div className="flex items-center gap-1">
          {cloudConfigured && hasSceneContent && (
            <button
              type="button"
              onClick={() => setUploadNonce((n) => n + 1)}
              className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-sky-400"
              title={tr('重新上傳並更新 QR Code', 'Re-upload & refresh QR Code')}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${cloudMode === 'uploading' ? 'animate-spin text-sky-400' : ''}`}
              />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-3 p-3.5 text-xs">
        <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          {!hasSceneContent ? (
            <div className="flex h-36 w-full items-center justify-center rounded-lg px-3 text-center text-[11px] text-slate-400">
              {tr(
                '請先建立至少一個 3D 物件或牆體，即可生成 AR 模型掃描碼',
                'Create at least one 3D object or wall to generate an AR QR code'
              )}
            </div>
          ) : cloudMode === 'uploading' ? (
            <div className="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-lg text-[11px] text-sky-300">
              <Loader2 className="h-6 w-6 animate-spin" />
              <span>
                {tr(
                  '正在上傳完整合併 GLB / USDZ 雲端模型...',
                  'Uploading combined GLB / USDZ to cloud...'
                )}
              </span>
            </div>
          ) : qrTooLarge ? (
            <div className="flex h-36 w-full items-center justify-center rounded-lg px-3 text-center text-[11px] text-amber-400">
              {tr(
                '模型資料量較大，超過 QR Code 容量上限；請改用下方直接匯出 GLB / USDZ 檔案。',
                'Scene exceeds QR code capacity; please export GLB / USDZ directly below.'
              )}
            </div>
          ) : qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="WebAR Model QR Code"
              className="h-40 w-40 rounded-lg border border-white/10 bg-white p-1"
            />
          ) : (
            <div className="flex h-40 w-40 items-center justify-center rounded-lg bg-slate-800 text-[11px] text-slate-400">
              {tr('生成 AR 模型碼中...', 'Encoding AR model...')}
            </div>
          )}

          {cloudMode === 'ready' ? (
            <p className="flex items-center gap-1 text-center text-[10px] font-medium text-emerald-400">
              <Cloud className="h-3 w-3 shrink-0" />
              {usdzSyncing
                ? tr(
                    `已就緒可掃描 (${uploadedSizeText}) · iOS USDZ 背景同步中...`,
                    `Ready to scan (${uploadedSizeText}) · Syncing iOS USDZ...`
                  )
                : tr(
                    `已上傳完整合併 AR 檔案 (${uploadedSizeText})`,
                    `Combined AR model ready (${uploadedSizeText})`
                  )}
            </p>
          ) : (
            <p className="text-center text-[10px] leading-snug text-slate-400">
              {tr(
                '掃描後直接開啟目前 3D 空間模型的 AR 實景檢視器',
                'Scan to open the current 3D model directly in mobile AR viewer'
              )}
            </p>
          )}

          <label className="flex cursor-pointer items-center justify-center gap-1.5 text-[10px] text-slate-300">
            <input
              type="checkbox"
              checked={showLightBulbs}
              onChange={(e) => {
                setShowLightBulbs(e.target.checked);
                setUploadNonce((n) => n + 1);
              }}
            />
            <span>
              {tr(
                'AR 顯示燈泡發光體（可隱藏）',
                'Show Glowing Light Bulbs in AR'
              )}
            </span>
          </label>

          {cloudMode === 'fallback' && hasImportedModels && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-center text-[10px] leading-snug text-amber-300">
              {cloudError
                ? tr(
                    '雲端上傳失敗，已暫時切換為離線幾何 QR 碼（不含匯入 GLB）',
                    'Cloud upload failed; fallback QR excludes imported GLB.'
                  )
                : tr(
                    '未設定雲端儲存金鑰，QR 僅含繪製造型；完整合併模型請下載下方 .glb / .usdz',
                    'No cloud storage key set; QR excludes imported GLB.'
                  )}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span className="flex items-center gap-1">
              <Globe className="h-3 w-3 text-sky-400" />
              {tr('遠端網域 / 區網伺服器', 'Remote / LAN Host')}
            </span>
            {isLocalUrl ? (
              <span className="text-amber-500">
                {tr('手機掃描請填遠端/區網網址', 'Use remote/LAN URL for phone')}
              </span>
            ) : getLanOrigin() && baseOrigin !== getLanOrigin() ? (
              <button
                type="button"
                onClick={() => setBaseOrigin(getLanOrigin())}
                className="text-sky-400 underline hover:text-sky-300"
              >
                {tr('切回區網 IP', 'Use LAN IP')}
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={baseOrigin}
              onChange={(e) => handleChangeBase(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 font-mono text-[10px] text-slate-200"
              placeholder="https://mazyhome.vercel.app"
            />
            <button
              type="button"
              disabled={!arFullUrl}
              onClick={() => {
                if (!arFullUrl) return;
                navigator.clipboard?.writeText(arFullUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="flex shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              title={tr('複製完整 AR 模型連結', 'Copy full AR model link')}
            >
              <Copy className="h-3 w-3" />
              {copied ? tr('已複製', 'Copied') : tr('複製', 'Copy')}
            </button>
          </div>
        </div>

        {hasSceneContent && (
          <button
            type="button"
            onClick={onOpenDirectPreview}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 py-1.5 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/25"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{tr('本機直接預覽 AR 模型視窗', 'Preview AR Model Here')}</span>
          </button>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onExportGLB}
            className="flex items-center justify-center gap-1 rounded-lg bg-indigo-600 py-1.5 text-[11px] font-medium text-white hover:bg-indigo-500"
          >
            <Download className="h-3 w-3" />
            {tr('Android (.glb)', 'Android (.glb)')}
          </button>
          <button
            type="button"
            onClick={onExportUSDZ}
            className="flex items-center justify-center gap-1 rounded-lg bg-sky-600 py-1.5 text-[11px] font-medium text-white hover:bg-sky-500"
          >
            <Download className="h-3 w-3" />
            {tr('iOS AR (.usdz)', 'iOS AR (.usdz)')}
          </button>
        </div>
      </div>
    </div>
  );
};
