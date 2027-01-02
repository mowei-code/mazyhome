import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface IntroThreeSplashProps {
  isEn?: boolean;
  onComplete: () => void;
}

const BUILD_MS = 3500; // 前 3.5 秒完成迷宮線條組裝與縮小就位
const HOLD_MS = 3300; // 接著完整定格暫停 3.3 秒（僅外圍金屬環持續旋轉）
const INTRO_DURATION_MS = BUILD_MS + HOLD_MS; // 總計 6.8 秒
const FADEOUT_MS = 550;

/**
 * MazyHome 3D 動態金屬迷宮 Logo 開場動畫（懸浮重疊於主頁之上，約 2/3 螢幕尺寸）
 * - 中間完全透明（無白色底板），直接透視後方主頁
 * - 牆角轉彎處向外延伸半牆寬（無任何切口或接縫），並於轉角補齊圓潤金屬接點
 * - 100% 還原 mazylab-logo.png 迷宮幾何結構，最後定格暫停數秒後自動淡出進入主頁
 */
export const IntroThreeSplash: React.FC<IntroThreeSplashProps> = ({
  onComplete,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const [fadingOut, setFadingOut] = useState(false);
  const [revealStage, setRevealStage] = useState<0 | 1 | 2>(0);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setFadingOut(true);
    window.setTimeout(() => {
      onCompleteRef.current();
    }, FADEOUT_MS);
  };

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      onCompleteRef.current();
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    completedRef.current = false;
    setFadingOut(false);
    setRevealStage(0);

    const t1 = window.setTimeout(() => setRevealStage(1), 600);
    const t2 = window.setTimeout(() => setRevealStage(2), 1800);

    let renderer: THREE.WebGLRenderer | null = null;
    let rafId = 0;

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      if (!renderer.getContext()) throw new Error('no webgl');
      const w0 = container.clientWidth || 720;
      const h0 = container.clientHeight || 520;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w0, h0);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.32;
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(38, w0 / h0, 0.1, 100);

      // 棚拍級金屬反射光源（在透明背景上仍具銳利金屬光澤）
      scene.add(new THREE.AmbientLight(0xdbeafe, 1.1));

      const keyLight = new THREE.DirectionalLight(0xffffff, 2.8);
      keyLight.position.set(4, 7, 10);
      scene.add(keyLight);

      const rimBlue = new THREE.PointLight(0x38bdf8, 22, 22);
      rimBlue.position.set(-4.5, 2.5, 4.5);
      scene.add(rimBlue);

      const rimSilver = new THREE.PointLight(0xffffff, 16, 22);
      rimSilver.position.set(4.5, -1.5, 4.5);
      scene.add(rimSilver);

      const root = new THREE.Group();
      scene.add(root);

      // 材質：深邃黑鈦金屬牆線、鈦銀外環、原版電藍發光環（無多餘接縫線）
      const blackChromeMat = new THREE.MeshPhysicalMaterial({
        color: 0x111827,
        metalness: 0.88,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
      });

      const titaniumMat = new THREE.MeshPhysicalMaterial({
        color: 0xd1dbe8,
        metalness: 0.92,
        roughness: 0.14,
        clearcoat: 1.0,
      });

      const electricBlueMat = new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.35,
      });

      // ★ 100% 依原版 mazylab-logo.png 結構建立透明鏤空 3D 立體金屬迷宮 Logo
      const mazeLogoGroup = new THREE.Group();
      mazeLogoGroup.position.set(0, 0.2, 0);
      root.add(mazeLogoGroup);

      const BAR_THICK = 0.17;
      const BAR_HALF = BAR_THICK / 2;
      const BAR_DEPTH = 0.24;

      // 原圖精確迷宮線段：[x1, y1, x2, y2, order]（座標 [-1.75, 1.75]）
      // 每一段於起點退 BAR_HALF、終點進 BAR_HALF，確保所有 90° 轉角 100% 無切口飽滿密合
      const STROKES: [number, number, number, number, number][] = [
        // 1. 最外框（左上->右上->右下，底下正中留缺口）
        [-1.75, 1.75, 1.75, 1.75, 0.02],
        [-1.75, 1.75, -1.75, -1.75, 0.05],
        [1.75, 1.75, 1.75, -1.75, 0.08],
        [-1.75, -1.75, -0.25, -1.75, 0.11],
        [0.25, -1.75, 1.75, -1.75, 0.13],

        // 2. 上中連下短線、左中連內短線
        [0.0, 1.75, 0.0, 1.22, 0.16],
        [-1.75, 0.0, -1.22, 0.0, 0.18],

        // 3. 第一圈內迷宮（左側直牆貫通至左下再右折，右側直牆連至右下再左折）
        [-1.22, 1.22, 1.22, 1.22, 0.21],
        [-1.22, 1.22, -1.22, -1.22, 0.24],
        [-1.22, -1.22, -0.25, -1.22, 0.27],
        [1.22, 1.22, 1.22, -1.22, 0.3],
        [1.22, -1.22, 0.25, -1.22, 0.32],

        // 4. 第二圈內迷宮（圍繞中央大圓與下方出口通道）
        [-0.72, 0.72, 0.72, 0.72, 0.35],
        [-0.72, 0.72, -0.72, -0.68, 0.38],
        [0.72, 0.72, 0.72, -0.72, 0.41],
        [0.44, 0.0, 1.22, 0.0, 0.44],
        [-0.25, -1.75, -0.25, -0.52, 0.46],
        [0.25, -1.75, 0.25, -0.52, 0.48],
        [0.25, -0.72, 0.72, -0.72, 0.5],
      ];

      const strokeMeshes: THREE.Mesh[] = [];
      STROKES.forEach(([x1, y1, x2, y2, order]) => {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const rawLen = Math.sqrt(dx * dx + dy * dy);
        const fullLen = rawLen + BAR_THICK; // 兩端各補半牆寬，徹底消除轉角切口！
        const ang = Math.atan2(dy, dx);
        const ux = dx / rawLen;
        const uy = dy / rawLen;

        const geo = new THREE.BoxGeometry(1, BAR_THICK, BAR_DEPTH);
        geo.translate(0.5, 0, 0);
        const bar = new THREE.Mesh(geo, blackChromeMat);
        // 起點往反方向退半牆寬
        bar.position.set(x1 - ux * BAR_HALF, y1 - uy * BAR_HALF, 0);
        bar.rotation.z = ang;
        bar.scale.set(0.001, 1, 1);
        bar.userData = { len: fullLen, order };
        mazeLogoGroup.add(bar);
        strokeMeshes.push(bar);
      });

      // 輔助建構：完全對應原圖的「黑外框 + 電藍環 + 內黑環/藍芯」立體節點
      const createLogoNode = (
        x: number,
        y: number,
        outerR: number,
        order: number,
        isCenter = false
      ) => {
        const g = new THREE.Group();
        g.position.set(x, y, 0.02);
        g.scale.setScalar(0.001);
        g.userData = { order, isCenter };

        const outerBlack = new THREE.Mesh(
          new THREE.CylinderGeometry(outerR, outerR, 0.26, 40),
          blackChromeMat
        );
        outerBlack.rotation.x = Math.PI / 2;
        g.add(outerBlack);

        const blueDisc = new THREE.Mesh(
          new THREE.CylinderGeometry(outerR * 0.74, outerR * 0.74, 0.28, 40),
          electricBlueMat
        );
        blueDisc.rotation.x = Math.PI / 2;
        g.add(blueDisc);

        const innerBlack = new THREE.Mesh(
          new THREE.CylinderGeometry(outerR * 0.4, outerR * 0.4, 0.3, 36),
          blackChromeMat
        );
        innerBlack.rotation.x = Math.PI / 2;
        g.add(innerBlack);

        if (isCenter) {
          const coreBlue = new THREE.Mesh(
            new THREE.CylinderGeometry(outerR * 0.18, outerR * 0.18, 0.32, 28),
            electricBlueMat
          );
          coreBlue.rotation.x = Math.PI / 2;
          g.add(coreBlue);
        }

        mazeLogoGroup.add(g);
        return g;
      };

      const logoNodes: THREE.Group[] = [
        createLogoNode(0, 0, 0.5, 0.0, true),
        createLogoNode(-1.75, 1.75, 0.27, 0.06),
        createLogoNode(0, 1.75, 0.27, 0.1),
        createLogoNode(1.75, 1.75, 0.27, 0.14),
        createLogoNode(-1.75, 0, 0.27, 0.18),
        createLogoNode(1.75, 0, 0.27, 0.22),
        createLogoNode(-1.75, -1.75, 0.27, 0.26),
        createLogoNode(1.75, -1.75, 0.27, 0.3),
      ];

      // 外圍細緻鈦金屬光環（襯托科技立體感）
      const outerGyro = new THREE.Mesh(
        new THREE.TorusGeometry(2.82, 0.026, 16, 96),
        titaniumMat
      );
      outerGyro.position.set(0, 0.2, -0.25);
      root.add(outerGyro);

      const onResize = () => {
        if (!renderer || !container) return;
        const w = container.clientWidth || 720;
        const h = container.clientHeight || 520;
        renderer.setSize(w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      window.addEventListener('resize', onResize);

      const startAt = performance.now();
      const animate = () => {
        const elapsed = performance.now() - startAt;
        const p = Math.min(1, elapsed / INTRO_DURATION_MS);

        if (progressRef.current) {
          progressRef.current.style.width = `${(p * 100).toFixed(1)}%`;
        }

        // 前 BUILD_MS (3.5s) 完成迷宮線條生長與縮小就位；之後 3.3s 完全定格（僅金屬環旋轉）
        const buildPhase = Math.min(1, elapsed / BUILD_MS);

        logoNodes.forEach((n) => {
          const local = Math.max(
            0,
            Math.min(1, (buildPhase - n.userData.order) / 0.24)
          );
          const eased = 1 - Math.pow(1 - local, 3);
          n.scale.setScalar(Math.max(0.001, eased));
        });

        strokeMeshes.forEach((bar) => {
          const local = Math.max(
            0,
            Math.min(1, (buildPhase - bar.userData.order) / 0.3)
          );
          const eased = 1 - Math.pow(1 - local, 3);
          bar.scale.x = Math.max(0.001, bar.userData.len * eased);
          bar.scale.z = 0.2 + 0.8 * eased;
        });

        // 全程正對觀眾清楚展示 Logo 線條生長，於 3.5s 前完全歸零定格
        const turnEase = 1 - Math.pow(1 - buildPhase, 3);
        mazeLogoGroup.rotation.y = (1 - turnEase) * 0.12;
        mazeLogoGroup.rotation.x = (1 - turnEase) * -0.06;

        // 縮小並退至 MazyHome 後上方，3.5s 時完全定格不動
        const shrinkPhase = Math.max(0, Math.min(1, (buildPhase - 0.55) / 0.45));
        const shrinkEase = shrinkPhase * shrinkPhase * (3 - 2 * shrinkPhase);
        const logoScale = 1.0 - shrinkEase * 0.32;
        mazeLogoGroup.scale.setScalar(logoScale);
        mazeLogoGroup.position.y = 0.25 + shrinkEase * 0.45;
        mazeLogoGroup.position.z = -shrinkEase * 0.6;

        // 外圍金屬環：組裝後即使 Logo 定格暫停 3.3 秒，金屬環仍持續優雅旋轉！
        const gyroEase = 1 - Math.pow(1 - Math.min(1, buildPhase / 0.8), 3);
        outerGyro.scale.setScalar(Math.max(0.001, gyroEase * logoScale));
        outerGyro.position.y = mazeLogoGroup.position.y;
        outerGyro.position.z = mazeLogoGroup.position.z - 0.25;
        outerGyro.rotation.x = Math.PI * 0.35 + Math.sin(elapsed * 0.0008) * 0.14;
        outerGyro.rotation.y = elapsed * 0.0012;

        // 高光於定格期間固定在最佳角度（只有金屬環在轉）
        const lightT = Math.min(elapsed, BUILD_MS);
        rimBlue.position.x = Math.cos(lightT * 0.0018) * 5.0;
        rimSilver.position.x = Math.cos(lightT * 0.0015 + Math.PI) * 5.0;

        // 進入 3 秒定格前的瞬間（3.35s ~ 3.95s），寶藍色部分閃亮一下燈光
        const flashP = Math.max(0, Math.min(1, (elapsed - (BUILD_MS - 150)) / 600));
        const flashWave = flashP > 0 && flashP < 1 ? Math.sin(flashP * Math.PI) : 0;
        electricBlueMat.emissiveIntensity = 0.9 + flashWave * 2.8;

        const camEase = 1 - Math.pow(1 - buildPhase, 2.4);
        const radius = 8.4 + camEase * 0.6;
        camera.position.set(0, 0.2 + (1 - camEase) * 0.4, radius);
        camera.lookAt(0, 0.05, 0);

        renderer?.render(scene, camera);

        if (elapsed >= INTRO_DURATION_MS) {
          finish();
          return;
        }
        rafId = requestAnimationFrame(animate);
      };
      rafId = requestAnimationFrame(animate);

      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', onResize);
        if (renderer) {
          if (renderer.domElement.parentNode === container) {
            container.removeChild(renderer.domElement);
          }
          renderer.dispose();
        }
      };
    } catch {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      onCompleteRef.current();
      return;
    }
  }, []);

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-[80] flex items-center justify-center p-4 transition-opacity duration-500 ${
        fadingOut ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* 緊緻比例的懸浮視窗，減少左右多餘黑色留白，適度霧化後方主頁 */}
      <div
        className="pointer-events-auto relative flex h-[min(66vh,540px)] w-[min(78vw,540px)] flex-col items-center justify-end overflow-hidden rounded-3xl border border-white/20 pb-7 shadow-[0_28px_80px_rgba(2,6,23,0.55)] backdrop-blur-md"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(15, 20, 32, 0.78) 0%, rgba(9, 13, 22, 0.86) 100%)',
        }}
      >
        {/* 透明背景上的 3D 動態金屬迷宮 Logo */}
        <div ref={containerRef} className="absolute inset-0" aria-hidden="true" />

        {/* 底部極簡品牌字標與進度條（無中文） */}
        <div
          className={`relative z-10 flex flex-col items-center px-6 text-center transition-all duration-700 ${
            revealStage >= 1 ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
          }`}
        >
          <h1 className="bg-gradient-to-b from-white via-slate-100 to-slate-300 bg-clip-text text-2xl font-black tracking-tight text-transparent drop-shadow-[0_2px_10px_rgba(15,23,42,0.45)] sm:text-3xl">
            Mazy<span className="text-sky-400">Home</span>
          </h1>

          <p
            style={{ color: '#e2e8f0' }}
            className={`mt-1 text-[10px] font-semibold uppercase tracking-[0.26em] transition-all duration-700 sm:text-xs ${
              revealStage >= 2 ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
            }`}
          >
            IMAZYLAB · SPATIAL 3D STUDIO
          </p>

          <div
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.72)' }}
            className="mt-3.5 h-1 w-44 overflow-hidden rounded-full ring-1 ring-white/20"
          >
            <div
              ref={progressRef}
              className="h-full w-0 rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-white shadow-[0_0_12px_rgba(56,189,248,0.9)]"
            />
          </div>
        </div>

        {/* 右下角通用 Skip 按鈕 */}
        <button
          type="button"
          onClick={finish}
          style={{
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            color: '#f1f5f9',
          }}
          className="absolute bottom-4 right-5 z-20 rounded-full border border-white/25 px-3.5 py-1 text-xs font-bold shadow-md backdrop-blur-md transition hover:border-sky-400"
        >
          Skip →
        </button>
      </div>
    </div>
  );
};
