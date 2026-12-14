import React, { useRef, useState } from 'react';
import { Home } from 'lucide-react';
import type { CameraViewPreset } from './SceneCanvas';
import { I18N, type AppLanguage } from '../utils/i18n';

interface ViewCubeProps {
  cubeRef: React.RefObject<HTMLDivElement>;
  compassRef: React.RefObject<HTMLDivElement>;
  language?: AppLanguage;
  onSelectPreset: (preset: CameraViewPreset) => void;
  onOrbitDelta: (yawDeltaRad: number, pitchDeltaRad: number) => void;
}

/**
 * 3D 瀏覽器右上角視角導覽方塊（ViewCube）
 * - 左上角小房子按鈕：一鍵回到預設透視原點
 * - 中央六面立方體：支援滑鼠與觸控按住 360° 旋轉 3D 視角；輕點前/後/上/下/左/右即可切換視角
 * - 底部羅盤環：滑鼠移入或按住時亮起，按住拖曳可東西南北旋轉 3D 視角
 */
export const ViewCube: React.FC<ViewCubeProps> = ({
  cubeRef,
  compassRef,
  language = 'zh-TW',
  onSelectPreset,
  onOrbitDelta,
}) => {
  const t = I18N[language];
  const half = 21; // 42px 立方體
  const ringContainerRef = useRef<HTMLDivElement>(null);
  const lastAngleRef = useRef<number | null>(null);
  const dragMovedRef = useRef(false);
  const [isDraggingRing, setIsDraggingRing] = useState(false);
  const [isHoverRing, setIsHoverRing] = useState(false);

  // 3D 方塊觸控 / 鼠標按住 360° 拖曳旋轉狀態
  const cubePointerRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    captured: boolean;
  } | null>(null);
  const cubeDraggedRef = useRef(false);
  const [isDraggingCube, setIsDraggingCube] = useState(false);

  const faceBase = `viewcube-face absolute inset-0 flex items-center justify-center border text-[11px] font-semibold text-slate-100 select-none transition-colors hover:bg-indigo-500/90 hover:text-white backface-visible ${
    isDraggingCube
      ? 'cursor-grabbing border-sky-400 bg-indigo-600/75'
      : 'cursor-grab border-slate-400/70 bg-slate-600/85'
  }`;

  // ── 底部羅盤環事件 ───────────────────────────────────────
  const handleRingPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = ringContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    lastAngleRef.current = Math.atan2(e.clientY - cy, e.clientX - cx);
    dragMovedRef.current = false;
    setIsDraggingRing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleRingPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lastAngleRef.current === null || !ringContainerRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = ringContainerRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const angle = Math.atan2(e.clientY - cy, e.clientX - cx);
    let delta = angle - lastAngleRef.current;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    if (Math.abs(delta) > 0.002) {
      dragMovedRef.current = true;
      onOrbitDelta(-delta, 0);
      lastAngleRef.current = angle;
    }
  };

  const handleRingPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lastAngleRef.current === null) return;
    e.stopPropagation();
    lastAngleRef.current = null;
    setIsDraggingRing(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleCardinalClick = (
    e: React.MouseEvent,
    preset: CameraViewPreset
  ) => {
    e.stopPropagation();
    if (dragMovedRef.current) return;
    onSelectPreset(preset);
  };

  // ── 3D 立方體按住 360° 旋轉事件（支援滑鼠與觸控手指） ────────
  const handleCubePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    cubeDraggedRef.current = false;
    cubePointerRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      captured: false,
    };
  };

  const handleCubePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = cubePointerRef.current;
    if (!st || st.pointerId !== e.pointerId) return;

    const totalDist = Math.hypot(e.clientX - st.startX, e.clientY - st.startY);
    if (!st.captured && totalDist >= 4) {
      st.captured = true;
      cubeDraggedRef.current = true;
      setIsDraggingCube(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }

    if (!st.captured) return;
    e.preventDefault();
    e.stopPropagation();

    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;

    // 靈敏度：每像素約 0.015 rad，支援水平 360° 與垂直俯仰自由旋轉
    onOrbitDelta(-dx * 0.015, -dy * 0.015);
  };

  const handleCubePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = cubePointerRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    e.stopPropagation();
    if (st.captured && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    cubePointerRef.current = null;
    setIsDraggingCube(false);
    // 延後清除標記，確保隨後的 onClick 能準確判斷是否為拖曳結束
    window.setTimeout(() => {
      cubeDraggedRef.current = false;
    }, 0);
  };

  const handleFaceClick = (
    e: React.MouseEvent,
    preset: CameraViewPreset
  ) => {
    e.stopPropagation();
    if (cubeDraggedRef.current) return;
    onSelectPreset(preset);
  };

  const ringActive = isDraggingRing || isHoverRing;

  return (
    <div className="pointer-events-auto absolute right-3 top-3 z-20 flex flex-col items-center select-none">
      {/* 左上角小房子按鈕：回到透視原點 */}
      <button
        type="button"
        onClick={() => onSelectPreset('home')}
        className="viewcube-home absolute -left-5 -top-1 z-30 flex h-7 w-7 items-center justify-center rounded-lg border border-indigo-400/80 bg-slate-800/95 text-slate-100 shadow-lg transition hover:border-indigo-300 hover:bg-indigo-600 hover:text-white"
        title={language === 'en-US' ? 'Reset to default perspective' : '回到預設透視原點'}
      >
        <Home className="h-3.5 w-3.5" />
      </button>

      {/* 3D 立方體 + 底部羅盤環容器 */}
      <div
        ref={ringContainerRef}
        className="relative flex h-28 w-28 items-center justify-center pb-3"
        style={{ perspective: '420px' }}
      >
        {/* 底部東南西北羅盤環：移入/按住亮起，按住拖曳旋轉東西南北 */}
        <div
          ref={compassRef}
          onPointerEnter={() => setIsHoverRing(true)}
          onPointerLeave={() => {
            if (!isDraggingRing) setIsHoverRing(false);
          }}
          onPointerDown={handleRingPointerDown}
          onPointerMove={handleRingPointerMove}
          onPointerUp={handleRingPointerUp}
          onPointerCancel={handleRingPointerUp}
          title={
            language === 'en-US'
              ? 'Drag to orbit N/S/E/W or click a direction'
              : '按住拖曳旋轉東西南北視角，或點擊方位文字切換視角'
          }
          className={`viewcube-ring pointer-events-auto absolute bottom-0 h-[76px] w-[76px] rounded-full border-[5px] transition-colors duration-150 ${
            isDraggingRing
              ? 'cursor-grabbing border-sky-400 bg-sky-500/20 shadow-[0_0_18px_rgba(56,189,248,0.75)] ring-2 ring-sky-300/60'
              : isHoverRing
              ? 'cursor-grab border-sky-400/90 bg-sky-500/10 shadow-[0_0_12px_rgba(56,189,248,0.5)]'
              : 'cursor-grab border-slate-600/65 bg-slate-900/20'
          }`}
          style={{
            transform: 'rotateX(68deg) rotateZ(0deg)',
            transformStyle: 'preserve-3d',
            touchAction: 'none',
          }}
        >
          <button
            type="button"
            onClick={(e) => handleCardinalClick(e, 'back')}
            className={`absolute -top-[18px] left-1/2 -translate-x-1/2 rounded px-1 text-[10px] font-bold drop-shadow transition ${
              ringActive ? 'text-rose-300 hover:text-rose-200' : 'text-rose-400/90'
            }`}
            title={language === 'en-US' ? 'North View' : '北方視角'}
          >
            {t.dirNorth}
          </button>
          <button
            type="button"
            onClick={(e) => handleCardinalClick(e, 'front')}
            className={`absolute -bottom-[18px] left-1/2 -translate-x-1/2 rounded px-1 text-[10px] font-bold drop-shadow transition ${
              ringActive ? 'text-sky-200 hover:text-white' : 'text-slate-300'
            }`}
            title={language === 'en-US' ? 'South View' : '南方視角'}
          >
            {t.dirSouth}
          </button>
          <button
            type="button"
            onClick={(e) => handleCardinalClick(e, 'right')}
            className={`absolute -right-[18px] top-1/2 -translate-y-1/2 rounded px-1 text-[10px] font-bold drop-shadow transition ${
              ringActive ? 'text-sky-200 hover:text-white' : 'text-slate-300'
            }`}
            title={language === 'en-US' ? 'East View' : '東方視角'}
          >
            {t.dirEast}
          </button>
          <button
            type="button"
            onClick={(e) => handleCardinalClick(e, 'left')}
            className={`absolute -left-[18px] top-1/2 -translate-y-1/2 rounded px-1 text-[10px] font-bold drop-shadow transition ${
              ringActive ? 'text-sky-200 hover:text-white' : 'text-slate-300'
            }`}
            title={language === 'en-US' ? 'West View' : '西方視角'}
          >
            {t.dirWest}
          </button>
        </div>

        {/* 六面體 ViewCube：按住拖曳可 360° 旋轉，輕點切換標準視角 */}
        <div
          ref={cubeRef}
          onPointerDown={handleCubePointerDown}
          onPointerMove={handleCubePointerMove}
          onPointerUp={handleCubePointerUp}
          onPointerCancel={handleCubePointerUp}
          title={
            language === 'en-US'
              ? 'Drag to orbit 360° or click a face for standard view'
              : '按住拖曳 360° 旋轉視角，輕點各面切換標準視角'
          }
          className="pointer-events-auto relative h-[42px] w-[42px]"
          style={{
            transformStyle: 'preserve-3d',
            transform: 'rotateX(-28deg) rotateY(-45deg)',
            touchAction: 'none',
          }}
        >
          <button
            type="button"
            onClick={(e) => handleFaceClick(e, 'front')}
            className={faceBase}
            style={{ transform: `translateZ(${half}px)` }}
            title={language === 'en-US' ? 'Front View' : '前視角'}
          >
            {t.cubeFront}
          </button>
          <button
            type="button"
            onClick={(e) => handleFaceClick(e, 'back')}
            className={faceBase}
            style={{ transform: `rotateY(180deg) translateZ(${half}px)` }}
            title={language === 'en-US' ? 'Back View' : '後視角'}
          >
            {t.cubeBack}
          </button>
          <button
            type="button"
            onClick={(e) => handleFaceClick(e, 'right')}
            className={faceBase}
            style={{ transform: `rotateY(90deg) translateZ(${half}px)` }}
            title={language === 'en-US' ? 'Right View' : '右視角'}
          >
            {t.cubeRight}
          </button>
          <button
            type="button"
            onClick={(e) => handleFaceClick(e, 'left')}
            className={faceBase}
            style={{ transform: `rotateY(-90deg) translateZ(${half}px)` }}
            title={language === 'en-US' ? 'Left View' : '左視角'}
          >
            {t.cubeLeft}
          </button>
          <button
            type="button"
            onClick={(e) => handleFaceClick(e, 'top')}
            className={faceBase}
            style={{ transform: `rotateX(90deg) translateZ(${half}px)` }}
            title={language === 'en-US' ? 'Top View' : '上視角 (俯視)'}
          >
            {t.cubeTop}
          </button>
          <button
            type="button"
            onClick={(e) => handleFaceClick(e, 'bottom')}
            className={faceBase}
            style={{ transform: `rotateX(-90deg) translateZ(${half}px)` }}
            title={language === 'en-US' ? 'Bottom View' : '下視角 (仰視)'}
          >
            {t.cubeBottom}
          </button>
        </div>
      </div>
    </div>
  );
};
