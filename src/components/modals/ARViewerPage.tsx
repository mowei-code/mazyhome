import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, Box, Download, Loader2, Scan } from 'lucide-react';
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

const DEFAULT_LIGHT: LightConfig = {
  azimuthDeg: 45,
  elevationDeg: 55,
  ambientIntensity: 0.6,
  sunIntensity: 1.25,
};

export const ARViewerPage: React.FC<ARViewerPageProps> = ({
  directExportRoot,
  onExit,
}) => {
  const { tr, language } = useLanguage();
  const exportRootRef = useRef<THREE.Group>(null);
  const modelViewerRef = useRef<HTMLElement & { activateAR?: () => void }>(null);

  const [payload, setPayload] = useState<ArScenePayload | null>(null);
  const [glbUrl, setGlbUrl] = useState<string>('');
  const [usdzUrl, setUsdzUrl] = useState<string>('');
  const [status, setStatus] = useState<'decoding' | 'building' | 'ready' | 'error'>(
    directExportRoot ? 'building' : 'decoding'
  );
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [viewerReady, setViewerReady] = useState(false);

  // 1. 動態載入 @google/model-viewer
  useEffect(() => {
    if (customElements.get('model-viewer')) {
      setViewerReady(true);
      return;
    }
    const script = document.createElement('script');
    script.type = 'module';
    script.src =
      'https://ajax.googleapis.com/ajax/libs/model-viewer/4.0.0/model-viewer.min.js';
    script.onload = () => setViewerReady(true);
    script.onerror = () =>
      setErrorMsg(
        tr(
          '無法載入 model-viewer 元件，請檢查網路連線。',
          'Failed to load model-viewer component.'
        )
      );
    document.body.appendChild(script);
  }, [tr]);

  // 2. 若沒有 directExportRoot，從網址 Hash 解碼 AR 3D 場景
  useEffect(() => {
    if (directExportRoot) return;
    const token = extractArHashToken();
    if (!token) {
      setStatus('error');
      setErrorMsg(
        tr(
          '未偵測到 AR 模型資料，請從編輯器重新掃描 QR Code。',
          'No AR model data found in URL. Please re-scan from the editor.'
        )
      );
      return;
    }
    decodeArScenePayload(token).then((decoded) => {
      if (!decoded || (!decoded.shapes.length && !decoded.furnitures.length && !decoded.circulations.length)) {
        setStatus('error');
        setErrorMsg(
          tr(
            'AR 模型資料解析失敗或場景為空。',
            'Failed to decode AR model or scene is empty.'
          )
        );
        return;
      }
      setPayload(decoded);
      setStatus('building');
    });
  }, [directExportRoot, tr]);

  // 3. 取得 Three.js export-root 後產出真實 .glb 與 .usdz Blob URL
  useEffect(() => {
    if (status !== 'building') return;
    let cancelled = false;
    let createdGlb = '';
    let createdUsdz = '';

    const buildBlobs = async () => {
      // 等待離屏 SceneCanvas 完成首次幾何建構
      await new Promise((r) => setTimeout(r, directExportRoot ? 50 : 350));
      const root = directExportRoot ?? exportRootRef.current;
      if (!root || root.children.length === 0) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(tr('場景沒有可產出的 3D 模型。', 'No 3D objects to build AR model.'));
        }
        return;
      }

      try {
        const glbBlob = await exportSceneToGLBBlob(root);
        createdGlb = URL.createObjectURL(glbBlob);
        let usdzBlobUrl = '';
        try {
          const usdzBlob = await exportSceneToUSDZBlob(root);
          createdUsdz = URL.createObjectURL(usdzBlob);
          usdzBlobUrl = createdUsdz;
        } catch (uErr) {
          console.warn('[ARViewerPage] USDZ generation skipped:', uErr);
        }
        if (!cancelled) {
          setGlbUrl(createdGlb);
          setUsdzUrl(usdzBlobUrl);
          setStatus('ready');
        }
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(
            err instanceof Error
              ? err.message
              : tr('AR 模型產出失敗', 'Failed to generate AR model')
          );
        }
      }
    };

    buildBlobs();
    return () => {
      cancelled = true;
      if (createdGlb) URL.revokeObjectURL(createdGlb);
      if (createdUsdz) URL.revokeObjectURL(createdUsdz);
    };
  }, [status, directExportRoot, tr]);

  const floors: FloorLevel[] = payload?.floors?.length ? payload.floors : DEFAULT_FLOORS;
  const shapes: Shape2DItem[] = payload?.shapes ?? [];
  const openings: OpeningItem[] = payload?.openings ?? [];
  const circulations: VerticalItem[] = payload?.circulations ?? [];
  const furnitures: FurnitureItem[] = payload?.furnitures ?? [];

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
            <span>{tr('返回設計器', 'Back')}</span>
          </button>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-sky-400">
            <Box className="h-4 w-4" />
            {tr('MazyHome AR 空間模型預覽', 'MazyHome AR Model Viewer')}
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

      {/* 主預覽區 */}
      <main className="relative flex-1 overflow-hidden bg-slate-900">
        {status !== 'ready' && status !== 'error' && (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-300">
            <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
            <p className="text-xs">
              {status === 'decoding'
                ? tr('正在解析 AR 空間資料...', 'Decoding AR scene...')
                : tr('正在生成 3D GLB / USDZ AR 模型...', 'Building GLB / USDZ AR model...')}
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
              {tr('開啟 MazyHome 編輯器', 'Open MazyHome Editor')}
            </button>
          </div>
        )}

        {status === 'ready' && viewerReady && glbUrl && (
          <>
            {React.createElement('model-viewer', {
              ref: modelViewerRef,
              src: glbUrl,
              'ios-src': usdzUrl || undefined,
              alt: 'MazyHome 3D AR Model',
              ar: true,
              'ar-modes': 'webxr scene-viewer quick-look',
              'camera-controls': true,
              'auto-rotate': true,
              'shadow-intensity': '1',
              loading: 'eager',
              reveal: 'auto',
              style: { width: '100%', height: '100%', background: '#0f172a' },
            })}

            <div className="pointer-events-none absolute bottom-5 inset-x-0 flex justify-center px-4">
              <button
                type="button"
                onClick={() => modelViewerRef.current?.activateAR?.()}
                className="pointer-events-auto flex items-center gap-2 rounded-full bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-xl transition hover:bg-sky-400 active:scale-95"
              >
                <Scan className="h-4 w-4" />
                <span>{tr('開啟手機 AR 實景放置', 'Launch AR Placement')}</span>
              </button>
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
