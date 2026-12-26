import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';

export interface Hero3DSceneHandle {
  jumpToStage: (stageIndex: number) => void;
  resetCycle: () => void;
  scrollIntoView: () => void;
}

interface Hero3DSceneProps {
  activeStage: number;
  onStageChange: (stageIndex: number) => void;
  isEn: boolean;
}

const STAGE_MS = 3500;
const CYCLE_MS = STAGE_MS * 4;

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

function seg(t: number, a: number, b: number) {
  return clamp((t - a) / (b - a), 0, 1);
}

function smooth(x: number) {
  return x * x * (3 - 2 * x);
}

function easeOut(x: number) {
  return 1 - Math.pow(1 - x, 3);
}

function createWoodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#dcbd93';
    g.fillRect(0, 0, 512, 512);
    const palette = ['#e2c298', '#d8b989', '#e6c9a2', '#dbbb8f'];
    for (let r = 0; r < 8; r++) {
      g.fillStyle = palette[r % 4];
      g.fillRect(0, r * 64, 512, 62);
      g.fillStyle = 'rgba(140,100,60,.35)';
      g.fillRect(0, r * 64 + 62, 512, 2);
      g.fillRect((r * 197) % 512, r * 64, 2, 62);
      g.strokeStyle = 'rgba(160,115,70,.18)';
      g.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        const y = r * 64 + 10 + i * 12;
        g.moveTo(0, y);
        g.bezierCurveTo(150, y + 3, 340, y - 3, 512, y + 2);
        g.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * MazyHome 首頁互動 3D 四階段循環動畫（沿用專案現有 Three.js 0.187.0）
 * Stage 0: 01 · 畫牆體 · 墨線轉3D
 * Stage 1: 02 · 匯入外部模型（Blender / SketchUp / my-model .glb 飛入落位＋縮放框）
 * Stage 2: 03 · 整合配置（內建家具加入＋AI 渲染光線掃描）
 * Stage 3: 04 · 輸出（AR 手機掃描框＋GLB/USDZ/OBJ/FBX/DAE 徽章）
 */
export const Hero3DScene = React.forwardRef<Hero3DSceneHandle, Hero3DSceneProps>(
  ({ activeStage, onStageChange, isEn }, ref) => {
    const visualRef = useRef<HTMLDivElement>(null);
    const hudBarRef = useRef<HTMLElement>(null);
    const veilRef = useRef<HTMLDivElement>(null);
    const [noWebGL, setNoWebGL] = useState(false);
    const [isDragging, setIsDragging] = useState(false);

    const stageCallbackRef = useRef(onStageChange);
    stageCallbackRef.current = onStageChange;

    const controllerRef = useRef<{
      jumpToStage: (idx: number) => void;
      resetCycle: () => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      jumpToStage: (idx: number) => {
        controllerRef.current?.jumpToStage(idx);
      },
      resetCycle: () => {
        controllerRef.current?.resetCycle();
      },
      scrollIntoView: () => {
        const reduced =
          window.matchMedia &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        visualRef.current?.scrollIntoView({
          behavior: reduced ? 'auto' : 'smooth',
          block: 'nearest',
        });
      },
    }));

    useEffect(() => {
      const visual = visualRef.current;
      if (!visual) return;

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      let startAt = performance.now();
      let frozenT: number | null = reduced ? STAGE_MS * 3 - 60 : null;
      let lastStage = reduced ? 2 : 0;
      let rafId = 0;

      let renderer: THREE.WebGLRenderer | null = null;
      let scene: THREE.Scene | null = null;
      let camera: THREE.PerspectiveCamera | null = null;
      let sunLight: THREE.DirectionalLight | null = null;

      const planLines: THREE.Mesh[] = [];
      const wallMeshes: THREE.Mesh[] = [];
      const nodes: THREE.Mesh[] = [];
      const furniture: THREE.Group[] = [];
      const dimLines: THREE.Mesh[] = [];
      let arGroup: THREE.Group | null = null;
      let arMat: THREE.MeshBasicMaterial | null = null;
      let floorMesh: THREE.Mesh | null = null;
      let tileMesh: THREE.Mesh | null = null;
      let glassMat: THREE.MeshPhysicalMaterial | null = null;
      let sunMat: THREE.MeshBasicMaterial | null = null;
      let scanMesh: THREE.Mesh | null = null;
      let cursorTool: THREE.Group | null = null;
      let selGroup: THREE.Group | null = null;
      let selMats: THREE.Material[] = [];
      const selEdges: THREE.LineSegments[] = [];
      let doorPivot: THREE.Group | null = null;
      let wallPath: number[][] = [];

      let yaw = 0;
      let pitch = 0;
      let targetYaw = 0;
      let targetPitch = 0;
      let parX = 0;
      let parY = 0;
      let dragging = false;
      let dragId: number | null = null;
      let lastX = 0;
      let lastY = 0;
      let reducedInterval: number | null = null;

      const nowT = () => {
        if (frozenT !== null) return frozenT;
        return (performance.now() - startAt) % CYCLE_MS;
      };

      const initScene = () => {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        if (!renderer.getContext()) throw new Error('no webgl');
        const small = Math.min(window.innerWidth, window.innerHeight) < 700;
        renderer.setPixelRatio(
          Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75)
        );
        renderer.shadowMap.enabled = !small;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;
        visual.insertBefore(renderer.domElement, visual.firstChild);

        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(37, 1.4, 0.1, 100);

        scene.add(new THREE.HemisphereLight(0xffffff, 0xe8dfcf, 1.3));
        sunLight = new THREE.DirectionalLight(0xffe3b3, 1.5);
        sunLight.position.set(-6, 11, -7);
        sunLight.castShadow = !small;
        sunLight.shadow.mapSize.set(2048, 2048);
        sunLight.shadow.camera.left = -9;
        sunLight.shadow.camera.right = 9;
        sunLight.shadow.camera.top = 9;
        sunLight.shadow.camera.bottom = -9;
        sunLight.shadow.bias = -0.0004;
        scene.add(sunLight);

        const fill = new THREE.DirectionalLight(0xdfe9ff, 0.55);
        fill.position.set(8, 7, 9);
        scene.add(fill);

        const M = {
          wall: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }),
          wallEdge: new THREE.LineBasicMaterial({ color: 0xcfc8b8 }),
          ink: new THREE.MeshBasicMaterial({ color: 0x1b1e24, transparent: true }),
          dim: new THREE.MeshBasicMaterial({ color: 0x7d8aa8, transparent: true }),
          blue: new THREE.MeshStandardMaterial({
            color: 0x1f4fd8,
            roughness: 0.35,
            emissive: 0x0d2f8f,
            emissiveIntensity: 0.35,
          }),
          slab: new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.95 }),
          white: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }),
          oak: new THREE.MeshStandardMaterial({ color: 0xc9a87c, roughness: 0.75 }),
          walnut: new THREE.MeshStandardMaterial({ color: 0x8a6844, roughness: 0.7 }),
          sofa: new THREE.MeshStandardMaterial({ color: 0x7e93b8, roughness: 0.95 }),
          sofaDark: new THREE.MeshStandardMaterial({ color: 0x64799c, roughness: 0.95 }),
          cream: new THREE.MeshStandardMaterial({ color: 0xf3ead9, roughness: 0.95 }),
          blanket: new THREE.MeshStandardMaterial({ color: 0x3f66c9, roughness: 0.95 }),
          sage: new THREE.MeshStandardMaterial({ color: 0x9db08a, roughness: 0.95 }),
          leaf: new THREE.MeshStandardMaterial({ color: 0x4d7c4f, roughness: 0.9 }),
          leaf2: new THREE.MeshStandardMaterial({ color: 0x63915f, roughness: 0.9 }),
          terra: new THREE.MeshStandardMaterial({ color: 0xb96a4a, roughness: 0.85 }),
          dark: new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.5 }),
          steel: new THREE.MeshStandardMaterial({
            color: 0xb9c0c9,
            roughness: 0.35,
            metalness: 0.7,
          }),
          rug: new THREE.MeshStandardMaterial({ color: 0xe7ddcb, roughness: 1 }),
          tile: new THREE.MeshStandardMaterial({
            color: 0xd7e4ea,
            roughness: 0.6,
            transparent: true,
            opacity: 0,
          }),
        };

        glassMat = new THREE.MeshPhysicalMaterial({
          color: 0xbcd6f7,
          roughness: 0.08,
          transparent: true,
          opacity: 0.38,
          depthWrite: false,
        });
        sunMat = new THREE.MeshBasicMaterial({
          color: 0xffd98f,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
        });

        const root = new THREE.Group();
        scene.add(root);

        const slab = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.22, 8.4), M.slab);
        slab.position.y = -0.24;
        slab.receiveShadow = true;
        root.add(slab);

        floorMesh = new THREE.Mesh(
          new THREE.BoxGeometry(10, 0.16, 7),
          new THREE.MeshStandardMaterial({
            map: createWoodTexture(),
            roughness: 0.8,
            transparent: true,
            opacity: 0.25,
          })
        );
        floorMesh.position.y = -0.08;
        floorMesh.receiveShadow = true;
        root.add(floorMesh);

        tileMesh = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.03, 2.5), M.tile);
        tileMesh.position.set(4.0, 0.015, 2.2);
        tileMesh.receiveShadow = true;
        root.add(tileMesh);

        const WALLS = [
          [-5, -3.5, -3.2, -3.5, 2.5],
          [-1.2, -3.5, 0.8, -3.5, 2.5],
          [2.8, -3.5, 5, -3.5, 2.5],
          [-5, -3.5, -5, 3.5, 2.5],
          [-5, 3.5, 5, 3.5, 0.5],
          [5, -3.5, 5, 3.5, 0.5],
          [1.6, -3.5, 1.6, 0.6, 1.7],
          [1.6, 0.6, 2.6, 0.6, 1.7],
          [3.5, 0.6, 5, 0.6, 1.7],
          [3.05, 0.6, 3.05, 3.5, 1.7],
        ];
        const wallGroup = new THREE.Group();
        root.add(wallGroup);
        wallPath = WALLS;

        WALLS.forEach((w, idx) => {
          const dx = w[2] - w[0];
          const dz = w[3] - w[1];
          const len = Math.sqrt(dx * dx + dz * dz);
          const ang = Math.atan2(dz, dx);

          const lg = new THREE.BoxGeometry(1, 0.05, 0.21);
          lg.translate(0.5, 0, 0);
          const line = new THREE.Mesh(lg, M.ink.clone());
          line.position.set(w[0], 0.03, w[1]);
          line.rotation.y = -ang;
          line.userData = { len, order: idx / WALLS.length };
          line.scale.x = 0.0001;
          root.add(line);
          planLines.push(line);

          const wg = new THREE.BoxGeometry(len, 1, 0.16);
          wg.translate(0, 0.5, 0);
          const wall = new THREE.Mesh(wg, M.wall);
          wall.position.set((w[0] + w[2]) / 2, 0, (w[1] + w[3]) / 2);
          wall.rotation.y = -ang;
          wall.castShadow = true;
          wall.receiveShadow = true;
          wall.userData = { h: w[4], order: idx / WALLS.length };
          wall.scale.y = 0.0001;
          const edges = new THREE.LineSegments(new THREE.EdgesGeometry(wg), M.wallEdge);
          wall.add(edges);
          wallGroup.add(wall);
          wallMeshes.push(wall);
        });

        [
          [-3.2, -1.2],
          [0.8, 2.8],
        ].forEach((gap) => {
          const cx = (gap[0] + gap[1]) / 2;
          const wdt = gap[1] - gap[0];
          [
            [0.35, 0.7],
            [2.3, 0.4],
          ].forEach((part) => {
            const m = new THREE.Mesh(new THREE.BoxGeometry(wdt, 1, 0.16), M.wall);
            m.geometry.translate(0, 0.5, 0);
            m.position.set(cx, part[0] - part[1] / 2, -3.5);
            m.castShadow = true;
            m.userData = { h: part[1], order: 0.15 };
            m.scale.y = 0.0001;
            wallGroup.add(m);
            wallMeshes.push(m);
          });

          const glass = new THREE.Mesh(new THREE.PlaneGeometry(wdt, 1.4), glassMat!);
          glass.position.set(cx, 1.4, -3.5);
          glass.renderOrder = 3;
          root.add(glass);

          for (let i = 0; i <= 2; i++) {
            const mull = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.4, 0.07), M.dark);
            mull.position.set(gap[0] + (wdt / 2) * i, 1.4, -3.5);
            mull.userData = { h: 1, fixed: true, baseY: 1.4 };
            root.add(mull);
            wallMeshes.push(mull);
          }

          const glow = new THREE.Mesh(new THREE.PlaneGeometry(wdt + 0.6, 2.6), sunMat!);
          glow.position.set(cx, 1.3, -3.85);
          glow.renderOrder = 2;
          root.add(glow);
        });

        doorPivot = new THREE.Group();
        doorPivot.position.set(2.62, 0, 0.6);
        root.add(doorPivot);
        const doorPanel = new THREE.Mesh(
          new THREE.BoxGeometry(0.86, 1, 0.07),
          new THREE.MeshStandardMaterial({ color: 0xc9a87c, roughness: 0.7 })
        );
        doorPanel.geometry.translate(0.43, 0.5, 0);
        doorPanel.castShadow = true;
        doorPanel.userData = { h: 1.62, order: 0.86 };
        doorPanel.scale.y = 0.0001;
        doorPanel.visible = false;
        doorPivot.add(doorPanel);
        wallMeshes.push(doorPanel);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), M.dark);
        knob.position.set(0.76, 0.95, 0.07);
        doorPanel.add(knob);
        doorPivot.rotation.y = -0.55;

        const addDimLine = (x1: number, z1: number, x2: number, z2: number, order: number) => {
          const dx = x2 - x1;
          const dz = z2 - z1;
          const len = Math.sqrt(dx * dx + dz * dz);
          const g = new THREE.BoxGeometry(1, 0.02, 0.035);
          g.translate(0.5, 0, 0);
          const m = new THREE.Mesh(g, M.dim.clone());
          m.position.set(x1, 0.03, z1);
          m.rotation.y = -Math.atan2(dz, dx);
          m.userData = { len, order };
          m.scale.x = 0.0001;
          root.add(m);
          dimLines.push(m);

          [
            [x1, z1],
            [x2, z2],
          ].forEach((p) => {
            const tick = new THREE.Mesh(
              new THREE.BoxGeometry(0.035, 0.02, 0.34),
              M.dim.clone()
            );
            tick.position.set(p[0], 0.03, p[1]);
            tick.rotation.y = -Math.atan2(dz, dx);
            tick.userData = { order: order + 0.12 };
            tick.visible = false;
            root.add(tick);
            dimLines.push(tick);
          });
        };
        addDimLine(-5, -4.25, 5, -4.25, 0.55);
        addDimLine(-5.75, -3.5, -5.75, 3.5, 0.68);
        addDimLine(1.6, -4.25, 1.6, -3.7, 0.8);

        [
          [-5, -3.5],
          [5, -3.5],
          [-5, 3.5],
          [5, 3.5],
          [1.6, -3.5],
          [1.6, 0.6],
          [3.05, 0.6],
          [-3.2, -3.5],
          [2.8, -3.5],
        ].forEach((p, i) => {
          const n = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), M.blue);
          n.position.set(p[0], 0.12, p[1]);
          n.scale.setScalar(0.0001);
          n.userData = { order: 0.25 + i * 0.07 };
          root.add(n);
          nodes.push(n);
        });

        const box = (
          parent: THREE.Object3D,
          w: number,
          h: number,
          d: number,
          mat: THREE.Material,
          x: number,
          y: number,
          z: number,
          ry = 0
        ) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
          m.position.set(x, y, z);
          if (ry) m.rotation.y = ry;
          m.castShadow = true;
          m.receiveShadow = true;
          parent.add(m);
          return m;
        };

        const cyl = (
          parent: THREE.Object3D,
          r1: number,
          r2: number,
          h: number,
          mat: THREE.Material,
          x: number,
          y: number,
          z: number
        ) => {
          const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 24), mat);
          m.position.set(x, y, z);
          m.castShadow = true;
          m.receiveShadow = true;
          parent.add(m);
          return m;
        };

        const addItem = (x: number, z: number, ry = 0, external = false) => {
          const g = new THREE.Group();
          g.position.set(x, 0, z);
          if (ry) g.rotation.y = ry;
          g.userData = { baseX: x, baseZ: z, baseRy: ry, external };
          g.visible = false;
          root.add(g);
          furniture.push(g);
          return g;
        };

        const kitchen = addItem(-3.1, -3.05, 0);
        box(kitchen, 3.4, 0.86, 0.68, M.white, 0, 0.43, 0);
        box(kitchen, 3.5, 0.07, 0.74, M.oak, 0, 0.9, 0);
        box(kitchen, 0.8, 0.04, 0.45, M.steel, -0.9, 0.95, 0);
        [
          [0.55, -0.14],
          [0.95, 0.14],
          [0.55, 0.16],
          [0.95, -0.16],
        ].forEach((p) => {
          cyl(kitchen, 0.13, 0.13, 0.025, M.dark, p[0], 0.95, p[1]);
        });
        box(kitchen, 0.7, 1.9, 0.66, M.steel, 1.95, 0.95, 0);
        box(kitchen, 0.62, 0.05, 0.05, M.dark, 1.95, 1.25, 0.36);

        const island = addItem(-3.0, -1.55, 0);
        box(island, 2.1, 0.84, 0.8, M.sage, 0, 0.42, 0);
        box(island, 2.3, 0.08, 0.95, M.white, 0, 0.88, 0);
        [-0.65, 0, 0.65].forEach((x) => {
          cyl(island, 0.21, 0.21, 0.07, M.oak, x, 0.62, 0.78);
          cyl(island, 0.035, 0.035, 0.6, M.dark, x, 0.3, 0.78);
        });
        cyl(island, 0.16, 0.1, 0.12, M.terra, -0.5, 0.98, 0);

        const dining = addItem(-0.35, -1.7, 0, true);
        box(dining, 1.9, 0.08, 1.0, M.oak, 0, 0.74, 0);
        [
          [-0.85, -0.4],
          [0.85, -0.4],
          [-0.85, 0.4],
          [0.85, 0.4],
        ].forEach((p) => {
          box(dining, 0.08, 0.72, 0.08, M.walnut, p[0], 0.36, p[1]);
        });
        [
          [-0.5, -0.78, 0],
          [0.5, -0.78, 0],
          [-0.5, 0.78, Math.PI],
          [0.5, 0.78, Math.PI],
        ].forEach((p) => {
          const ch = new THREE.Group();
          ch.position.set(p[0], 0, p[1]);
          ch.rotation.y = p[2];
          dining.add(ch);
          box(ch, 0.46, 0.06, 0.44, M.cream, 0, 0.46, 0);
          box(ch, 0.46, 0.55, 0.06, M.cream, 0, 0.78, -0.2);
          [
            [-0.19, -0.18],
            [0.19, -0.18],
            [-0.19, 0.18],
            [0.19, 0.18],
          ].forEach((l) => {
            box(ch, 0.05, 0.46, 0.05, M.walnut, l[0], 0.23, l[1]);
          });
        });
        cyl(dining, 0.09, 0.13, 0.26, M.blue, 0, 0.91, 0);

        const living = addItem(-2.7, 1.9, 0, true);
        const rug = box(living, 3.4, 0.03, 2.3, M.rug, 0.1, 0.015, 0.1);
        rug.castShadow = false;
        box(living, 2.5, 0.42, 1.0, M.sofa, -0.2, 0.32, 0.55);
        box(living, 2.5, 0.62, 0.24, M.sofaDark, -0.2, 0.72, 0.98);
        box(living, 0.26, 0.34, 1.0, M.sofaDark, -1.58, 0.62, 0.55);
        box(living, 0.26, 0.34, 1.0, M.sofaDark, 1.18, 0.62, 0.55);
        box(living, 1.05, 0.16, 0.78, M.cream, -0.78, 0.58, 0.48);
        box(living, 1.05, 0.16, 0.78, M.cream, 0.38, 0.58, 0.48);
        box(living, 0.42, 0.42, 0.14, M.blanket, -1.05, 0.78, 0.82, 0.2);
        box(living, 1.25, 0.07, 0.62, M.oak, -0.2, 0.36, -0.42);
        [
          [-0.75, -0.66],
          [0.35, -0.66],
          [-0.75, -0.18],
          [0.35, -0.18],
        ].forEach((p) => {
          box(living, 0.06, 0.34, 0.06, M.walnut, p[0], 0.17, p[1]);
        });
        box(living, 0.34, 0.05, 0.26, M.blue, -0.45, 0.42, -0.42, 0.3);
        box(living, 2.0, 0.42, 0.4, M.walnut, -0.2, 0.21, -1.55);
        box(living, 1.7, 0.95, 0.06, M.dark, -0.2, 1.0, -1.62);
        box(
          living,
          1.58,
          0.84,
          0.02,
          new THREE.MeshStandardMaterial({
            color: 0x9fc0e8,
            roughness: 0.25,
            emissive: 0x33507e,
            emissiveIntensity: 0.5,
          }),
          -0.2,
          1.0,
          -1.58
        );

        const lamp = addItem(-4.45, 2.85, 0);
        cyl(lamp, 0.2, 0.24, 0.05, M.dark, 0, 0.025, 0);
        cyl(lamp, 0.03, 0.03, 1.5, M.dark, 0, 0.78, 0);
        cyl(lamp, 0.24, 0.3, 0.38, M.cream, 0, 1.62, 0);

        const bed = addItem(3.35, -2.15, 0, true);
        box(bed, 1.9, 0.32, 2.5, M.walnut, 0, 0.16, 0.1);
        box(bed, 1.9, 0.95, 0.14, M.walnut, 0, 0.62, -1.2);
        box(bed, 1.76, 0.26, 2.34, M.white, 0, 0.45, 0.12);
        box(bed, 1.8, 0.14, 1.5, M.blanket, 0, 0.56, 0.55);
        box(bed, 0.68, 0.16, 0.44, M.cream, -0.46, 0.62, -0.82);
        box(bed, 0.68, 0.16, 0.44, M.cream, 0.46, 0.62, -0.82);
        [-1.28, 1.28].forEach((x) => {
          box(bed, 0.44, 0.46, 0.4, M.oak, x, 0.23, -0.95);
          cyl(bed, 0.13, 0.17, 0.24, M.cream, x, 0.62, -0.95);
        });

        const wardrobe = addItem(4.62, -0.15, 0);
        box(wardrobe, 0.62, 2.05, 1.7, M.white, 0, 1.025, 0);
        box(wardrobe, 0.04, 1.85, 0.03, M.steel, -0.32, 1.0, 0);
        box(wardrobe, 0.04, 0.5, 0.05, M.dark, -0.33, 1.05, -0.14);
        box(wardrobe, 0.04, 0.5, 0.05, M.dark, -0.33, 1.05, 0.14);

        const desk = addItem(2.15, -0.05, 0);
        box(desk, 1.15, 0.06, 0.55, M.oak, 0, 0.73, 0);
        [
          [-0.5, -0.2],
          [0.5, -0.2],
          [-0.5, 0.2],
          [0.5, 0.2],
        ].forEach((p) => {
          box(desk, 0.06, 0.72, 0.06, M.dark, p[0], 0.36, p[1]);
        });
        box(desk, 0.62, 0.4, 0.04, M.dark, -0.1, 1.02, -0.14);
        box(desk, 0.44, 0.03, 0.3, M.white, 0.05, 0.78, 0.05);
        box(desk, 0.46, 0.06, 0.44, M.sage, 0.05, 0.46, 0.52);
        box(desk, 0.46, 0.5, 0.06, M.sage, 0.05, 0.78, 0.74);

        const bath = addItem(4.0, 2.2, 0);
        box(bath, 0.85, 0.55, 1.8, M.white, 0.42, 0.275, 0.1);
        box(
          bath,
          0.66,
          0.06,
          1.6,
          new THREE.MeshStandardMaterial({ color: 0xa9cbe8, roughness: 0.2 }),
          0.42,
          0.53,
          0.1
        );
        cyl(bath, 0.24, 0.19, 0.42, M.white, -0.55, 0.21, 0.85);
        box(bath, 0.48, 0.55, 0.18, M.white, -0.55, 0.62, 1.12);
        box(bath, 0.95, 0.72, 0.5, M.oak, -0.4, 0.36, -0.85);
        cyl(bath, 0.26, 0.2, 0.14, M.white, -0.4, 0.79, -0.85);
        box(bath, 0.8, 0.85, 0.04, M.steel, -0.4, 1.45, -1.08);

        const addPlant = (x: number, z: number, s: number) => {
          const g = addItem(x, z, 0);
          cyl(g, 0.2 * s, 0.15 * s, 0.34 * s, M.terra, 0, 0.17 * s, 0);
          cyl(g, 0.035 * s, 0.05 * s, 0.55 * s, M.walnut, 0, 0.55 * s, 0);
          [
            [0, 1.05, 0, 0.42],
            [0.28, 0.88, 0.1, 0.3],
            [-0.27, 0.9, -0.08, 0.32],
            [0.05, 0.82, 0.28, 0.27],
            [-0.08, 1.28, 0.05, 0.3],
          ].forEach((p, i) => {
            const leaf = new THREE.Mesh(
              new THREE.SphereGeometry(p[3] * s, 18, 14),
              i % 2 ? M.leaf2 : M.leaf
            );
            leaf.position.set(p[0] * s, p[1] * s, p[2] * s);
            leaf.castShadow = true;
            g.add(leaf);
          });
        };
        addPlant(-4.5, -0.4, 1.15);
        addPlant(0.95, 2.95, 0.95);
        addPlant(2.0, -3.0, 0.8);

        cursorTool = new THREE.Group();
        root.add(cursorTool);
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.34, 0.035, 12, 40),
          new THREE.MeshBasicMaterial({
            color: 0x1f4fd8,
            transparent: true,
            opacity: 0.95,
          })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.06;
        cursorTool.add(ring);
        const penTip = new THREE.Mesh(
          new THREE.ConeGeometry(0.13, 0.5, 20),
          new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.4 })
        );
        penTip.rotation.x = Math.PI;
        penTip.position.y = 0.42;
        penTip.castShadow = true;
        cursorTool.add(penTip);
        const penBody = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.11, 0.55, 20),
          M.blue
        );
        penBody.position.y = 0.92;
        cursorTool.add(penBody);
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.022, 2.6, 10),
          new THREE.MeshBasicMaterial({
            color: 0x1f4fd8,
            transparent: true,
            opacity: 0.4,
            depthWrite: false,
          })
        );
        beam.position.y = 1.3;
        cursorTool.add(beam);
        cursorTool.visible = false;

        selGroup = new THREE.Group();
        selGroup.visible = false;
        root.add(selGroup);
        const selMat = new THREE.LineBasicMaterial({
          color: 0x1f4fd8,
          transparent: true,
          opacity: 0,
        });
        const selBox = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(3.1, 1.25, 1.7)),
          selMat
        );
        selBox.position.set(-2.9, 0.63, 2.35);
        selGroup.add(selBox);
        const handleMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0,
        });
        const handleEdge = new THREE.MeshBasicMaterial({
          color: 0x1f4fd8,
          transparent: true,
          opacity: 0,
        });
        [
          [-4.45, 0.06, 1.5],
          [-1.35, 0.06, 1.5],
          [-4.45, 0.06, 3.2],
          [-1.35, 0.06, 3.2],
          [-4.45, 1.26, 1.5],
          [-1.35, 1.26, 1.5],
          [-4.45, 1.26, 3.2],
          [-1.35, 1.26, 3.2],
        ].forEach((pt) => {
          const hnd = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), handleMat);
          hnd.position.set(pt[0], pt[1], pt[2]);
          selGroup!.add(hnd);
          const he = new THREE.LineSegments(
            new THREE.EdgesGeometry(hnd.geometry),
            new THREE.LineBasicMaterial({
              color: 0x1f4fd8,
              transparent: true,
              opacity: 0,
            })
          );
          he.position.copy(hnd.position);
          selGroup!.add(he);
          selEdges.push(he);
        });
        const rotRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.42, 0.03, 10, 40),
          handleEdge
        );
        rotRing.rotation.x = Math.PI / 2;
        rotRing.position.set(-2.9, 1.75, 2.35);
        selGroup.add(rotRing);
        const rotDot = new THREE.Mesh(
          new THREE.SphereGeometry(0.09, 16, 12),
          handleEdge
        );
        rotDot.position.set(-2.48, 1.75, 2.35);
        selGroup.add(rotDot);
        selMats = [selMat, handleMat, handleEdge];

        scanMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, 2.7, 7.1),
          new THREE.MeshBasicMaterial({
            color: 0x1f4fd8,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          })
        );
        scanMesh.position.set(-5.4, 1.35, 0);
        scanMesh.renderOrder = 5;
        root.add(scanMesh);

        arGroup = new THREE.Group();
        arGroup.visible = false;
        root.add(arGroup);
        arMat = new THREE.MeshBasicMaterial({
          color: 0x1f4fd8,
          transparent: true,
          opacity: 0,
        });
        [
          [-5.7, -4.2],
          [5.7, -4.2],
          [-5.7, 4.2],
          [5.7, 4.2],
        ].forEach((c) => {
          const sx = c[0] > 0 ? -1 : 1;
          const sz = c[1] > 0 ? -1 : 1;
          [
            [0, 0.05, 0, 1.15, 0.09, 0.09, sx * 0.57, 0],
            [0, 0.05, 0, 0.09, 0.09, 1.15, 0, sz * 0.57],
            [0, 3.0, 0, 1.15, 0.09, 0.09, sx * 0.57, 0],
            [0, 3.0, 0, 0.09, 0.09, 1.15, 0, sz * 0.57],
            [0, 1.5, 0, 0.09, 3.0, 0.09, 0, 0],
          ].forEach((s) => {
            const m = new THREE.Mesh(new THREE.BoxGeometry(s[3], s[4], s[5]), arMat!);
            m.position.set(c[0] + s[6], s[1], c[1] + s[7]);
            arGroup!.add(m);
          });
          const n = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), arMat!);
          n.position.set(c[0], 3.0, c[1]);
          arGroup!.add(n);
        });
        [
          [0, -4.2],
          [0, 4.2],
          [-5.7, 0],
          [5.7, 0],
        ].forEach((p) => {
          const n = new THREE.Mesh(new THREE.SphereGeometry(0.1, 18, 14), arMat!);
          n.position.set(p[0], 0.4, p[1]);
          arGroup!.add(n);
        });
      };

      const resize = () => {
        if (!renderer || !camera || !visual) return;
        const w = visual.clientWidth;
        const h = visual.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };

      const applyState = (t: number) => {
        const stage = Math.min(3, Math.floor(t / STAGE_MS));
        if (stage !== lastStage) {
          lastStage = stage;
          stageCallbackRef.current(stage);
        }
        if (hudBarRef.current) {
          hudBarRef.current.style.width = `${(((t % STAGE_MS) / STAGE_MS) * 100).toFixed(1)}%`;
        }

        const p1 = seg(t, 0, STAGE_MS);
        const p2 = seg(t, STAGE_MS, STAGE_MS * 2);
        const p3 = seg(t, STAGE_MS * 2, STAGE_MS * 3);
        const p4 = seg(t, STAGE_MS * 3, STAGE_MS * 4);

        planLines.forEach((l) => {
          const local = seg(p1, l.userData.order * 0.78, l.userData.order * 0.78 + 0.16);
          l.scale.x = Math.max(0.0001, l.userData.len * easeOut(local));
          const mat = l.material as THREE.MeshBasicMaterial;
          mat.opacity = (1 - seg(p1, 0.86, 1)) * 0.85;
          l.visible = local > 0.01 && mat.opacity > 0.02;
        });

        dimLines.forEach((d) => {
          if (d.userData.len) {
            const local = seg(p1, 0.55 + d.userData.order * 0.3, 0.75 + d.userData.order * 0.3);
            d.scale.x = Math.max(0.0001, d.userData.len * easeOut(local));
            d.visible = local > 0.01;
          } else {
            d.visible = p1 > 0.55 + d.userData.order * 0.3;
          }
          const mat = d.material as THREE.MeshBasicMaterial;
          mat.opacity = (1 - seg(p1, 0.9, 1)) * 0.8;
          if (mat.opacity <= 0.02) d.visible = false;
        });

        nodes.forEach((n) => {
          const s = easeOut(seg(p1, n.userData.order * 0.8, n.userData.order * 0.8 + 0.1));
          n.scale.setScalar(Math.max(0.0001, s * (1 - seg(p2, 0, 0.5) * 0.5)));
          n.position.y = 0.12;
          n.visible = s > 0.01;
        });

        wallMeshes.forEach((w) => {
          if (w.userData.fixed) {
            const s = smooth(seg(p1, 0.68, 0.96));
            w.scale.y = Math.max(0.0001, s);
            w.visible = s > 0.01;
            return;
          }
          const local = smooth(seg(p1, w.userData.order * 0.72, w.userData.order * 0.72 + 0.26));
          w.scale.y = Math.max(0.0001, w.userData.h * local);
          w.visible = local > 0.005;
        });

        if (floorMesh) {
          (floorMesh.material as THREE.MeshStandardMaterial).opacity =
            0.1 + 0.9 * smooth(seg(p1, 0.08, 0.55));
        }
        if (tileMesh) {
          (tileMesh.material as THREE.MeshStandardMaterial).opacity = smooth(seg(p1, 0.4, 0.85));
        }
        if (glassMat) {
          glassMat.opacity = 0.38 * smooth(seg(p1, 0.7, 0.98));
        }
        if (sunMat) {
          sunMat.opacity =
            0.3 * smooth(seg(p1, 0.75, 1)) * (0.85 + 0.15 * Math.sin(t / 900));
        }
        if (sunLight) {
          sunLight.intensity = 1.2 + 0.55 * smooth(seg(p3, 0.2, 0.9));
        }

        if (cursorTool) {
          const showCursor = p1 > 0.01 && p1 < 0.995;
          cursorTool.visible = showCursor;
          if (showCursor && wallPath.length) {
            const total = wallPath.length;
            const pos = clamp(p1, 0, 0.999) * total;
            const idx = Math.min(total - 1, Math.floor(pos));
            const frac = smooth(clamp(pos - idx, 0, 1));
            const wseg = wallPath[idx];
            cursorTool.position.set(
              wseg[0] + (wseg[2] - wseg[0]) * frac,
              Math.sin(t / 240) * 0.05,
              wseg[1] + (wseg[3] - wseg[1]) * frac
            );
            const pulse = 1 + Math.sin(t / 200) * 0.08;
            cursorTool.scale.set(pulse, 1, pulse);
          }
        }

        const extList = furniture.filter((g) => g.userData.external);
        const inList = furniture.filter((g) => !g.userData.external);
        const placeItem = (g: THREE.Group, phase: number, order: number, count: number) => {
          const start = (order / Math.max(1, count)) * 0.6;
          const local = seg(phase, start, start + 0.32);
          if (local <= 0) {
            g.visible = false;
            return;
          }
          g.visible = true;
          const drop = Math.pow(1 - easeOut(local), 2) * 1.6;
          g.position.y = drop;
          const sq = 1 + Math.sin(local * Math.PI) * 0.015;
          g.scale.set(sq, 1 / sq, sq);
          if (local >= 1) {
            g.position.y = 0;
            g.scale.set(1, 1, 1);
          }
        };

        extList.forEach((g, i) => {
          placeItem(g, p2, i, extList.length);
          if (g.visible) {
            const settle = smooth(seg(p3, 0.05 + i * 0.12, 0.45 + i * 0.12));
            g.position.x = g.userData.baseX + (1 - settle) * 0.22 * (i % 2 ? -1 : 1);
            g.position.z = g.userData.baseZ + (1 - settle) * 0.16;
            g.rotation.y = g.userData.baseRy + (1 - settle) * 0.1 * (i % 2 ? 1 : -1);
            if (p3 >= 1) {
              g.position.x = g.userData.baseX;
              g.position.z = g.userData.baseZ;
              g.rotation.y = g.userData.baseRy;
            }
          }
        });
        inList.forEach((g, i) => placeItem(g, p3, i, inList.length));

        if (selGroup) {
          const selIn = smooth(seg(p2, 0.42, 0.62)) * (1 - seg(p3, 0.05, 0.3));
          selGroup.visible = selIn > 0.01;
          selMats.forEach((m) => {
            (m as THREE.Material & { opacity: number }).opacity = selIn * 0.95;
          });
          selEdges.forEach((e) => {
            (e.material as THREE.LineBasicMaterial).opacity = selIn * 0.95;
          });
          const hs = 1 + Math.sin(t / 320) * 0.012;
          selGroup.scale.set(hs, 1, hs);
        }

        if (scanMesh) {
          const sweep = seg(p3, 0.5, 1);
          scanMesh.position.x = -5.4 + sweep * 10.8;
          (scanMesh.material as THREE.MeshBasicMaterial).opacity =
            sweep > 0 && sweep < 1 ? Math.sin(sweep * Math.PI) * 0.35 : 0;
        }

        if (arGroup && arMat) {
          const arIn = smooth(seg(p4, 0.05, 0.3)) * (1 - seg(p4, 0.88, 1));
          arGroup.visible = arIn > 0.01;
          arMat.opacity = arIn * 0.95;
          arGroup.position.y = Math.sin(t / 650) * 0.05 * arIn;
        }

        if (veilRef.current) {
          veilRef.current.style.opacity = (seg(p4, 0.9, 1) * 0.85).toFixed(3);
        }
      };

      const placeCamera = (t: number) => {
        if (!camera) return;
        const push =
          smooth(seg(t, STAGE_MS, STAGE_MS * 2)) * 0.05 +
          smooth(seg(t, STAGE_MS * 3, STAGE_MS * 4)) * 0.03;
        const aspect = camera.aspect || 1.4;
        const radius =
          (aspect < 1.0 ? 24.5 : aspect < 1.3 ? 20.5 : 18.4) * (1 - push);
        const az = 0.72 + yaw + parX * 0.05;
        const pol = 0.98 + pitch + parY * 0.035;
        camera.position.set(
          radius * Math.sin(pol) * Math.sin(az),
          radius * Math.cos(pol),
          radius * Math.sin(pol) * Math.cos(az)
        );
        camera.lookAt(0, 0.35, 0);
      };

      const renderOnce = () => {
        if (!renderer || !scene || !camera) return;
        const t = nowT();
        applyState(t);
        placeCamera(t);
        renderer.render(scene, camera);
      };

      const loop = () => {
        rafId = requestAnimationFrame(loop);
        if (!dragging) {
          targetYaw *= 0.94;
          targetPitch *= 0.94;
          if (Math.abs(targetYaw) < 0.0005) targetYaw = 0;
          if (Math.abs(targetPitch) < 0.0005) targetPitch = 0;
        }
        yaw += (targetYaw - yaw) * 0.08;
        pitch += (targetPitch - pitch) * 0.08;
        renderOnce();
      };

      controllerRef.current = {
        jumpToStage: (idx: number) => {
          const safeIdx = clamp(idx, 0, 3);
          if (reduced) {
            frozenT = safeIdx * STAGE_MS + STAGE_MS - 60;
            renderOnce();
          } else {
            startAt = performance.now() - safeIdx * STAGE_MS - 30;
          }
          lastStage = safeIdx;
          stageCallbackRef.current(safeIdx);
        },
        resetCycle: () => {
          if (reduced) {
            frozenT = STAGE_MS * 3 - 60;
            renderOnce();
            lastStage = 2;
            stageCallbackRef.current(2);
          } else {
            startAt = performance.now();
            lastStage = 0;
            stageCallbackRef.current(0);
          }
        },
      };

      const onPointerDown = (e: PointerEvent) => {
        dragId = e.pointerId;
        dragging = true;
        setIsDragging(true);
        lastX = e.clientX;
        lastY = e.clientY;
        try {
          visual.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        const r = visual.getBoundingClientRect();
        parX = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1);
        parY = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1);
        if (!dragging || e.pointerId !== dragId) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        targetYaw = clamp(targetYaw + dx * 0.004, -0.5, 0.5);
        targetPitch = clamp(targetPitch - dy * 0.003, -0.22, 0.28);
        if (reduced) {
          yaw = targetYaw;
          pitch = targetPitch;
          renderOnce();
        }
      };

      const onEndDrag = (e: PointerEvent) => {
        if (e.pointerId !== dragId) return;
        dragging = false;
        dragId = null;
        setIsDragging(false);
        if (reduced) {
          if (reducedInterval !== null) window.clearInterval(reducedInterval);
          reducedInterval = window.setInterval(() => {
            targetYaw *= 0.85;
            targetPitch *= 0.85;
            yaw = targetYaw;
            pitch = targetPitch;
            renderOnce();
            if (Math.abs(targetYaw) < 0.005 && Math.abs(targetPitch) < 0.005) {
              if (reducedInterval !== null) window.clearInterval(reducedInterval);
              reducedInterval = null;
            }
          }, 30);
        }
      };

      const onPointerLeave = () => {
        parX = 0;
        parY = 0;
      };

      const onResize = () => {
        resize();
        renderOnce();
      };

      try {
        initScene();
        resize();
        visual.addEventListener('pointerdown', onPointerDown);
        visual.addEventListener('pointermove', onPointerMove);
        visual.addEventListener('pointerup', onEndDrag);
        visual.addEventListener('pointercancel', onEndDrag);
        visual.addEventListener('pointerleave', onPointerLeave);
        window.addEventListener('resize', onResize);

        if (reduced) {
          renderOnce();
          stageCallbackRef.current(2);
          if (hudBarRef.current) hudBarRef.current.style.width = '100%';
        } else {
          stageCallbackRef.current(0);
          loop();
        }
      } catch {
        setNoWebGL(true);
        stageCallbackRef.current(2);
        if (hudBarRef.current) hudBarRef.current.style.width = '100%';
      }

      return () => {
        cancelAnimationFrame(rafId);
        if (reducedInterval !== null) window.clearInterval(reducedInterval);
        visual.removeEventListener('pointerdown', onPointerDown);
        visual.removeEventListener('pointermove', onPointerMove);
        visual.removeEventListener('pointerup', onEndDrag);
        visual.removeEventListener('pointercancel', onEndDrag);
        visual.removeEventListener('pointerleave', onPointerLeave);
        window.removeEventListener('resize', onResize);
        if (renderer) {
          if (renderer.domElement.parentNode === visual) {
            visual.removeChild(renderer.domElement);
          }
          renderer.dispose();
        }
      };
    }, []);

    const stageLabels = isEn
      ? [
          '01 · Draw walls · Ink lines to 3D',
          '02 · Import external models',
          '03 · Integrate & arrange',
          '04 · Export',
        ]
      : [
          '01 · 畫牆體 · 墨線轉3D',
          '02 · 匯入外部模型',
          '03 · 整合配置',
          '04 · 輸出',
        ];

    const stageClass = [
      'stage-0',
      'stage-1',
      'stage-2',
      'stage-3 stage-ar',
    ][activeStage] ?? 'stage-0';

    return (
      <div
        ref={visualRef}
        id="visual"
        className={`ml-visual ${stageClass} ${isDragging ? 'dragging' : ''} ${noWebGL ? 'no-webgl' : ''}`}
        aria-label={
          isEn
            ? 'MazyHome interactive 3D demo: draw walls, import external GLB models, arrange, and export'
            : 'MazyHome 互動 3D 範例：自己畫牆體、匯入外部 GLB 模型、整合配置再輸出'
        }
      >
        <div className="ml-fallback" aria-hidden="true">
          <svg viewBox="0 0 560 380" width="100%" style={{ maxWidth: 560 }}>
            <polygon points="90,300 280,205 470,300 280,360" fill="#e8d9bd" />
            <polygon points="90,300 90,150 280,60 280,205" fill="#ffffff" stroke="#d8d2c4" />
            <polygon points="280,205 280,60 470,150 470,300" fill="#f3efe6" stroke="#d8d2c4" />
            <polygon points="140,262 205,230 240,248 175,282" fill="#8fa3c8" />
            <polygon points="300,250 370,215 405,235 335,272" fill="#c9a87c" />
            <polygon points="330,190 400,155 430,172 360,208" fill="#dfe7f5" />
            <rect x="150" y="130" width="70" height="46" fill="#bcd2f7" transform="skewY(-14)" />
            <circle cx="90" cy="150" r="6" fill="#1f4fd8" />
            <circle cx="470" cy="150" r="6" fill="#1f4fd8" />
            <circle cx="280" cy="60" r="6" fill="#1f4fd8" />
          </svg>
        </div>

        <div ref={veilRef} className="ml-fade-veil" />

        <div className="ml-stage-chip ml-tool-chip" aria-hidden="true">
          <span className="pen" />
          <span>
            {isEn
              ? 'Easy 3D wall tool · draw a line, get a wall'
              : '簡單 3D 畫牆工具 · 拉線成牆'}
          </span>
        </div>

        <div className="ml-stage-chip ml-file-cards" aria-hidden="true">
          <div className="ml-file-card">
            <b>
              Blender <span className="ext">.glb</span>
            </b>
            <span>
              {isEn ? 'Exported GLB, imported & integrated' : '匯出的 GLB 匯入整合'}
            </span>
          </div>
          <div className="ml-file-card">
            <b>
              SketchUp <span className="ext">.glb</span>
            </b>
            <span>
              {isEn ? 'Exported GLB, imported & integrated' : '匯出的 GLB 匯入整合'}
            </span>
          </div>
          <div className="ml-file-card">
            <b>
              my-model<span className="ext">.glb</span>
            </b>
            <span>{isEn ? 'Scale · rotate · arrange' : '縮放 · 旋轉 · 配置'}</span>
          </div>
        </div>

        <div className="ml-stage-chip ml-ink-inset" aria-hidden="true">
          <svg width="64" height="46" viewBox="0 0 64 46">
            <g fill="none" stroke="#14161a" strokeWidth="2.4">
              <path d="M6 40 H58 M6 40 V14 H34 M34 14 H58 V40" />
            </g>
            <rect
              className="ink-wall"
              x="6"
              y="8"
              width="28"
              height="32"
              fill="rgba(31,79,216,.18)"
              stroke="#1f4fd8"
              strokeWidth="1.6"
            />
            <rect
              className="ink-wall w2"
              x="34"
              y="16"
              width="24"
              height="24"
              fill="rgba(31,79,216,.10)"
              stroke="#1f4fd8"
              strokeWidth="1.6"
            />
            <circle cx="6" cy="14" r="2.6" fill="#1f4fd8" />
            <circle cx="58" cy="40" r="2.6" fill="#1f4fd8" />
          </svg>
          <div>
            <b>{isEn ? 'Ink Lines to 3D' : '墨線轉3D'}</b>
            <span>
              {isEn
                ? 'Floor-plan ink input → 3D space'
                : '平面墨線輸入 → 3D 空間'}
            </span>
          </div>
        </div>

        <div className="ml-stage-chip ml-ai-chip" aria-hidden="true">
          {isEn ? 'AI rendering assist' : 'AI 渲染輔助'}
        </div>

        <div className="ml-stage-chip ml-export-badges" aria-hidden="true">
          <span>{isEn ? 'Export' : '輸出'}</span>
          <span>GLB</span>
          <span>USDZ</span>
          <span>OBJ</span>
          <span>FBX</span>
          <span>DAE</span>
        </div>

        <div className="ml-drag-tip">
          {isEn
            ? 'Drag to rotate · Move for parallax'
            : '拖曳旋轉 · 移動視差'}
        </div>

        <div className="ml-ar-phone" aria-hidden="true">
          <div className="scan" />
          <div className="tag">
            {isEn ? 'AR iOS / Android live scan' : 'AR iOS / Android 即時掃描'}
          </div>
        </div>

        <div className="ml-hud" aria-live="polite">
          <span className="dot" />
          <span>{stageLabels[activeStage] ?? stageLabels[0]}</span>
          <span className="bar">
            <i ref={hudBarRef} />
          </span>
        </div>
      </div>
    );
  }
);
Hero3DScene.displayName = 'Hero3DScene';
