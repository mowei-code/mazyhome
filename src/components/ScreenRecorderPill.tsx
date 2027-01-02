import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Camera,
  Check,
  Copy,
  Download,
  Monitor,
  PenTool,
  RotateCcw,
  Square,
  Video,
  X,
} from 'lucide-react';
import type { AppLanguage } from '../utils/i18n';

interface ScreenRecorderPillProps {
  language: AppLanguage;
}

const PEN_COLORS = ['#ef4444', '#facc15', '#38bdf8', '#22c55e', '#ffffff'];

/**
 * 浮動「錄製影片 ＋ 截圖標註」雙功能膠囊（由管理員功能開關控管，預設僅管理員可見）
 * - 錄影：支援全畫面操作錄製 / 純 3D 畫布錄製，輸出 .webm
 * - 截圖：支援框選區域、彩色畫筆圈選標註、一鍵複製到剪貼簿（可直接貼上對話）與下載 PNG
 */
export const ScreenRecorderPill: React.FC<ScreenRecorderPillProps> = ({
  language,
}) => {
  const isEn = language === 'en-US';
  const tr = (zh: string, en: string) => (isEn ? en : zh);

  const [menuOpen, setMenuOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  // 截圖標註狀態
  const [shotImage, setShotImage] = useState<HTMLImageElement | null>(null);
  const [cropRect, setCropRect] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const [isSelectingCrop, setIsSelectingCrop] = useState(false);
  const [penColor, setPenColor] = useState('#ef4444');
  const [penWidth, setPenWidth] = useState(4);
  const [strokes, setStrokes] = useState<
    Array<{ color: string; width: number; pts: { x: number; y: number }[] }>
  >([]);
  const [copiedNotice, setCopiedNotice] = useState(false);

  const shotCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropStartRef = useRef<{ x: number; y: number } | null>(null);
  const activeStrokeRef = useRef<{
    color: string;
    width: number;
    pts: { x: number; y: number }[];
  } | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (!isRecording) {
      setElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      try {
        recorderRef.current?.stop();
      } catch {
        // ignore
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // 重繪截圖編輯畫布（底圖 + 暗色遮罩 + 框選亮區 + 彩色畫筆標註）
  useEffect(() => {
    const canvas = shotCanvasRef.current;
    if (!canvas || !shotImage) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(shotImage, 0, 0, w, h);

    if (cropRect && cropRect.w > 4 && cropRect.h > 4) {
      // 四周半透明暗幕
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
      ctx.fillRect(0, 0, w, cropRect.y);
      ctx.fillRect(0, cropRect.y + cropRect.h, w, h - (cropRect.y + cropRect.h));
      ctx.fillRect(0, cropRect.y, cropRect.x, cropRect.h);
      ctx.fillRect(
        cropRect.x + cropRect.w,
        cropRect.y,
        w - (cropRect.x + cropRect.w),
        cropRect.h
      );

      // 框選亮邊框
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.35)';
      ctx.fillRect(0, 0, w, h);
    }

    // 繪製所有畫筆筆跡
    const drawStroke = (st: {
      color: string;
      width: number;
      pts: { x: number; y: number }[];
    }) => {
      if (st.pts.length < 2) return;
      ctx.save();
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(st.pts[0].x, st.pts[0].y);
      for (let i = 1; i < st.pts.length; i++) {
        ctx.lineTo(st.pts[i].x, st.pts[i].y);
      }
      ctx.stroke();
      ctx.restore();
    };

    for (const st of strokes) drawStroke(st);
    if (activeStrokeRef.current) drawStroke(activeStrokeRef.current);
  }, [shotImage, cropRect, strokes]);

  const stopRecording = () => {
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    } catch {
      // ignore
    }
  };

  const startRecording = async (mode: 'screen' | 'canvas3d') => {
    setErrorMsg('');
    setMenuOpen(false);

    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg(tr('此瀏覽器不支援錄影功能', 'MediaRecorder is not supported'));
      return;
    }

    try {
      let stream: MediaStream;
      if (mode === 'screen') {
        if (!navigator.mediaDevices?.getDisplayMedia) {
          throw new Error(
            tr('此瀏覽器不支援螢幕錄製', 'Display capture is not supported')
          );
        }
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: 30 },
          audio: false,
        });
      } else {
        const canvases = Array.from(
          document.querySelectorAll<HTMLCanvasElement>('canvas')
        ).filter((c) => c.width > 100 && c.height > 100);
        const target = canvases[canvases.length - 1] || canvases[0];
        if (!target || typeof target.captureStream !== 'function') {
          throw new Error(
            tr('找不到可錄製的 3D 畫布', 'No active 3D canvas found')
          );
        }
        stream = target.captureStream(30);
      }

      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';

      const recorder = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: 6_000_000,
      });

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        recorderRef.current = null;
        setIsRecording(false);
        if (chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: mime });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `MazyHome_${mode === 'screen' ? '操作錄影' : '3D錄影'}_${new Date()
            .toISOString()
            .slice(0, 19)
            .replace(/[:T]/g, '-')}.webm`;
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 2000);
        }
      };

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopRecording();
        };
      }

      streamRef.current = stream;
      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!/cancel|abort|permission/i.test(msg)) {
        setErrorMsg(msg);
      }
    }
  };

  /** 擷取目前畫面並開啟框選／彩色畫筆標註模式 */
  const startScreenshotCapture = async () => {
    setErrorMsg('');
    setMenuOpen(false);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setErrorMsg(tr('此瀏覽器不支援畫面擷取', 'Screen capture not supported'));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: false,
        preferCurrentTab: true,
      } as MediaStreamConstraints);

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      await new Promise((r) => setTimeout(r, 120));

      const capCanvas = document.createElement('canvas');
      capCanvas.width = video.videoWidth || window.innerWidth;
      capCanvas.height = video.videoHeight || window.innerHeight;
      const capCtx = capCanvas.getContext('2d');
      capCtx?.drawImage(video, 0, 0, capCanvas.width, capCanvas.height);

      stream.getTracks().forEach((t) => t.stop());

      const img = new Image();
      img.onload = () => {
        setShotImage(img);
        setCropRect(null);
        setIsSelectingCrop(true);
        setStrokes([]);
        setCopiedNotice(false);
      };
      img.src = capCanvas.toDataURL('image/png');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!/cancel|abort|permission/i.test(msg)) {
        setErrorMsg(msg);
      }
    }
  };

  const buildCroppedBlob = async (): Promise<Blob | null> => {
    if (!shotImage) return null;
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const rect =
      cropRect && cropRect.w > 10 && cropRect.h > 10
        ? cropRect
        : { x: 0, y: 0, w: viewW, h: viewH };

    const scaleX = shotImage.naturalWidth / viewW;
    const scaleY = shotImage.naturalHeight / viewH;

    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(rect.w * scaleX));
    out.height = Math.max(1, Math.round(rect.h * scaleY));
    const octx = out.getContext('2d');
    if (!octx) return null;

    octx.drawImage(
      shotImage,
      rect.x * scaleX,
      rect.y * scaleY,
      rect.w * scaleX,
      rect.h * scaleY,
      0,
      0,
      out.width,
      out.height
    );

    // 同步繪製筆跡（按螢幕與截圖比例縮放）
    for (const st of strokes) {
      if (st.pts.length < 2) continue;
      octx.save();
      octx.strokeStyle = st.color;
      octx.lineWidth = st.width * ((scaleX + scaleY) / 2);
      octx.lineCap = 'round';
      octx.lineJoin = 'round';
      octx.beginPath();
      octx.moveTo((st.pts[0].x - rect.x) * scaleX, (st.pts[0].y - rect.y) * scaleY);
      for (let i = 1; i < st.pts.length; i++) {
        octx.lineTo(
          (st.pts[i].x - rect.x) * scaleX,
          (st.pts[i].y - rect.y) * scaleY
        );
      }
      octx.stroke();
      octx.restore();
    }

    return await new Promise<Blob | null>((resolve) =>
      out.toBlob((b) => resolve(b), 'image/png')
    );
  };

  const handleCopyScreenshot = async () => {
    const blob = await buildCroppedBlob();
    if (!blob) return;
    try {
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ]);
        setCopiedNotice(true);
        window.setTimeout(() => setCopiedNotice(false), 2200);
      } else {
        throw new Error('Clipboard image not supported');
      }
    } catch {
      // 降級改為直接下載
      await handleDownloadScreenshot();
    }
  };

  const handleDownloadScreenshot = async () => {
    const blob = await buildCroppedBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MazyHome_截圖_${new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[:T]/g, '-')}.png`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const closeScreenshotOverlay = () => {
    setShotImage(null);
    setCropRect(null);
    setIsSelectingCrop(false);
    setStrokes([]);
    activeStrokeRef.current = null;
  };

  const handleShotPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const x = e.clientX;
    const y = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    if (isSelectingCrop) {
      cropStartRef.current = { x, y };
      setCropRect({ x, y, w: 0, h: 0 });
    } else {
      activeStrokeRef.current = {
        color: penColor,
        width: penWidth,
        pts: [{ x, y }],
      };
    }
  };

  const handleShotPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const x = e.clientX;
    const y = e.clientY;
    if (isSelectingCrop && cropStartRef.current) {
      const sx = cropStartRef.current.x;
      const sy = cropStartRef.current.y;
      setCropRect({
        x: Math.min(sx, x),
        y: Math.min(sy, y),
        w: Math.abs(x - sx),
        h: Math.abs(y - sy),
      });
    } else if (activeStrokeRef.current) {
      activeStrokeRef.current.pts.push({ x, y });
      // 觸發重繪
      const canvas = shotCanvasRef.current;
      const ctx = canvas?.getContext('2d');
      const pts = activeStrokeRef.current.pts;
      if (ctx && pts.length >= 2) {
        const a = pts[pts.length - 2];
        const b = pts[pts.length - 1];
        ctx.save();
        ctx.strokeStyle = activeStrokeRef.current.color;
        ctx.lineWidth = activeStrokeRef.current.width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }
    }
  };

  const handleShotPointerUp = () => {
    if (isSelectingCrop && cropStartRef.current) {
      cropStartRef.current = null;
      setIsSelectingCrop(false);
    } else if (activeStrokeRef.current) {
      const finished = activeStrokeRef.current;
      activeStrokeRef.current = null;
      if (finished.pts.length >= 2) {
        setStrokes((prev) => [...prev, finished]);
      }
    }
  };

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  return (
    <>
      {/* 截圖框選與彩色畫筆標註全螢幕覆蓋層 */}
      {shotImage && (
        <div className="fixed inset-0 z-[120] select-none">
          <canvas
            ref={shotCanvasRef}
            onPointerDown={handleShotPointerDown}
            onPointerMove={handleShotPointerMove}
            onPointerUp={handleShotPointerUp}
            className={`block h-full w-full touch-none ${
              isSelectingCrop ? 'cursor-crosshair' : 'cursor-cell'
            }`}
          />

          {/* 頂部操作提示 */}
          <div className="pointer-events-none fixed left-1/2 top-4 -translate-x-1/2 rounded-full border border-sky-400/50 bg-slate-900/90 px-4 py-1.5 text-xs font-medium text-sky-200 shadow-xl backdrop-blur">
            {isSelectingCrop
              ? tr(
                  '請用滑鼠拖曳框選要截圖的區域（放開即可用畫筆圈選標註）',
                  'Drag to select screenshot area (release to annotate with pen)'
                )
              : tr(
                  '可直接用彩色畫筆圈選問題處，完成後「複製貼到對話」或「存檔」',
                  'Draw circles/notes with colored pens, then Copy to Clipboard or Save PNG'
                )}
          </div>

          {/* 底部彩色畫筆與輸出工具列 */}
          <div className="fixed bottom-5 left-1/2 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900/95 px-3.5 py-2 text-xs text-slate-200 shadow-2xl backdrop-blur-md">
            <div className="flex items-center gap-1.5 border-r border-slate-700 pr-2.5">
              <PenTool className="h-3.5 w-3.5 text-sky-400" />
              {PEN_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setIsSelectingCrop(false);
                    setPenColor(c);
                  }}
                  className={`h-5 w-5 rounded-full border transition ${
                    !isSelectingCrop && penColor === c
                      ? 'scale-115 border-white ring-2 ring-sky-400'
                      : 'border-slate-600'
                  }`}
                  style={{ backgroundColor: c }}
                  title={c}
                />
              ))}
              {[3, 6, 10].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => {
                    setIsSelectingCrop(false);
                    setPenWidth(w);
                  }}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                    penWidth === w
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {w === 3 ? tr('細', 'S') : w === 6 ? tr('中', 'M') : tr('粗', 'L')}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setStrokes((prev) => prev.slice(0, -1))}
              disabled={strokes.length === 0}
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] hover:bg-slate-700 disabled:opacity-40"
            >
              <RotateCcw className="h-3 w-3" />
              {tr('復原', 'Undo')}
            </button>

            <button
              type="button"
              onClick={() => {
                setCropRect(null);
                setIsSelectingCrop(true);
              }}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] hover:bg-slate-700"
            >
              {tr('重選範圍', 'Re-crop')}
            </button>

            <button
              type="button"
              onClick={handleCopyScreenshot}
              className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-sky-500"
              title={tr('複製圖片後可直接 Ctrl+V 貼到對話框', 'Copy image and Ctrl+V into chat')}
            >
              {copiedNotice ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  {tr('已複製！可直接貼上', 'Copied!')}
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  {tr('複製貼上溝通', 'Copy')}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadScreenshot}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
            >
              <Download className="h-3.5 w-3.5" />
              {tr('存檔 PNG', 'Save PNG')}
            </button>

            <button
              type="button"
              onClick={closeScreenshotOverlay}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-rose-300 hover:bg-rose-500/20"
            >
              {tr('關閉', 'Close')}
            </button>
          </div>
        </div>
      )}

      {/* 左下角浮動膠囊列 */}
      <div className="fixed bottom-12 left-16 z-40 flex flex-col items-start gap-1.5">
        {errorMsg && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-slate-900/95 px-2.5 py-1 text-[10px] text-rose-300 shadow-lg">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              className="text-slate-400 hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {menuOpen && !isRecording && (
          <div className="w-56 space-y-1.5 rounded-xl border border-slate-700/90 bg-slate-900/95 p-2 text-xs text-slate-200 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-slate-800 pb-1 text-[10px] font-semibold text-sky-300">
              <span>{tr('錄製操作與推廣影片', 'Record Promo / Tutorial')}</span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => startRecording('screen')}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-800/80 px-2.5 py-1.5 text-left text-[11px] hover:border-sky-400 hover:bg-slate-800"
            >
              <Monitor className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <div>
                <div className="font-medium text-slate-100">
                  {tr('全畫面操作錄製', 'Full Workspace Screen')}
                </div>
                <div className="text-[9px] text-slate-400">
                  {tr('含 2D / 3D 與工具列操作', 'Includes 2D, 3D & UI menus')}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => startRecording('canvas3d')}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-800/80 px-2.5 py-1.5 text-left text-[11px] hover:border-emerald-400 hover:bg-slate-800"
            >
              <Box className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <div>
                <div className="font-medium text-slate-100">
                  {tr('純 3D 畫布錄製', 'Clean 3D Canvas Only')}
                </div>
                <div className="text-[9px] text-slate-400">
                  {tr('無按鈕干擾，直接錄 3D 場景', '3D view without UI overlay')}
                </div>
              </div>
            </button>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          {isRecording ? (
            <button
              type="button"
              onClick={stopRecording}
              className="flex items-center gap-2 rounded-full border border-rose-400/70 bg-rose-600/95 px-3 py-1.5 text-[11px] font-bold text-white shadow-xl backdrop-blur-md transition hover:bg-rose-500"
              title={tr('點擊停止並下載錄影檔 (.webm)', 'Stop & Download (.webm)')}
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
              <span className="font-mono">
                REC {mm}:{ss}
              </span>
              <Square className="h-3 w-3 fill-current" />
              <span>{tr('停止下載', 'Stop')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="flex items-center gap-1.5 rounded-full border border-slate-700/90 bg-slate-900/90 px-3 py-1.5 text-[11px] font-semibold text-slate-200 shadow-lg backdrop-blur-md transition hover:border-sky-400 hover:text-white"
              title={tr('錄製操作教學／推廣短片', 'Record workflow video')}
            >
              <Video className="h-3.5 w-3.5 text-sky-400" />
              <span>{tr('錄製影片', 'Record')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={startScreenshotCapture}
            className="flex items-center gap-1.5 rounded-full border border-slate-700/90 bg-slate-900/90 px-3 py-1.5 text-[11px] font-semibold text-slate-200 shadow-lg backdrop-blur-md transition hover:border-amber-400 hover:text-white"
            title={tr(
              '框選截圖並用彩色畫筆標註，支援複製貼上與存檔',
              'Crop screenshot & annotate with colored pens'
            )}
          >
            <Camera className="h-3.5 w-3.5 text-amber-400" />
            <span>{tr('截圖標註', 'Screenshot')}</span>
          </button>
        </div>
      </div>
    </>
  );
};
