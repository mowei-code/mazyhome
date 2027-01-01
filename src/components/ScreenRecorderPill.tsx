import React, { useEffect, useRef, useState } from 'react';
import { Box, Monitor, Square, Video, X } from 'lucide-react';
import type { AppLanguage } from '../utils/i18n';

interface ScreenRecorderPillProps {
  language: AppLanguage;
}

/**
 * 浮動操作錄影膠囊（由管理員功能開關控管，預設僅管理員可見）
 * 支援：
 * 1. 全畫面操作錄製（含 2D / 3D / 選單）
 * 2. 純 3D 畫布錄製（無 UI 干擾）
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

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  return (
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
    </div>
  );
};
