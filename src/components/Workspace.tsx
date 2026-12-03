import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { getVisible, useBuilderStore } from '../store/useBuilderStore';
import { Board, SymmetryAxes } from './Board';
import { BrickInstances, BrickOverlay } from './Brick3D';
import { CameraRig } from './CameraRig';
import { Interaction } from './Interaction';
import { SceneEnv } from './SceneEnv';
import { CaptureManager, Effects, PhysicsDriver } from './SceneSystems';

/** Mode compatibilité : ?compat=1, pour les GPU ou pilotes qui refusent les réglages par défaut. */
function isCompatMode(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('compat') === '1';
}

const COMPAT = isCompatMode();

/** Même forme que les réglages par défaut passés par React Three Fiber. */
type RendererDefaults = Omit<THREE.WebGLRendererParameters, 'canvas'> & {
  canvas: HTMLCanvasElement | EventTarget;
};

/**
 * Crée le renderer nous-mêmes pour deux raisons :
 * - un contexte refusé par le navigateur produit un message clair, pas une
 *   trace Three.jsillisible ;
 * - le mode compatibilité baisse les exigences (pas d'antialias, GPU par
 *   défaut, densité 1) sans toucher au reste du jeu.
 */
function createRenderer(defaults: RendererDefaults): THREE.WebGLRenderer {
  const canvas = defaults.canvas as HTMLCanvasElement;
  const primaryAttributes: WebGLContextAttributes = {
    alpha: true,
    antialias: !COMPAT,
    depth: true,
    stencil: false,
    powerPreference: COMPAT ? 'default' : 'high-performance',
    preserveDrawingBuffer: false,
    failIfMajorPerformanceCaveat: false,
  };
  const compatAttributes: WebGLContextAttributes = {
    ...primaryAttributes,
    antialias: false,
    powerPreference: 'default',
  };

  // Deux essais : les réglages normaux, puis les réglages modestes. Certains
  // pilotes refusent l'antialias ou le mode haute performance mais acceptent
  // un contexte plus simple ; inutile de renvoyer l'utilisateur au rechargement.
  const attempts = COMPAT ? [compatAttributes] : [primaryAttributes, compatAttributes];
  let context: WebGL2RenderingContext | null = null;
  let used: WebGLContextAttributes | null = null;
  for (const attributes of attempts) {
    context = canvas.getContext('webgl2', attributes);
    if (context) {
      used = attributes;
      break;
    }
  }
  if (!context || !used) {
    throw new Error('WEBGL_UNAVAILABLE');
  }

  const renderer = new THREE.WebGLRenderer({
    ...defaults,
    canvas,
    context,
    alpha: true,
    antialias: used.antialias,
    powerPreference: used.powerPreference,
  });

  // Un contexte peut être perdu en cours de partie (GPU, veille, pilote).
  // Le jeu previent l'interface au lieu de laisser un canvas noir.
  renderer.domElement.addEventListener(
    'webglcontextlost',
    (event) => {
      event.preventDefault();
      window.dispatchEvent(new Event('briqueterie:webgl-lost'));
    },
    { once: true },
  );

  return renderer;
}

/** Briques visibles (selon la notice de montage) + surbrillance de l'étape courante. */
function BrickLayer() {
  const bricks = useBuilderStore((s) => s.bricks);
  const manual = useBuilderStore((s) => s.manualStep);
  const vis = useMemo(() => getVisible(bricks, manual), [bricks, manual]);
  const current = useMemo(() => {
    if (manual === null || manual <= 0 || manual >= bricks.length) return null;
    return vis.list.find((b) => b.stepIndex === vis.threshold) ?? null;
  }, [vis, manual, bricks.length]);
  return (
    <>
      <BrickInstances bricks={vis.list} />
      {current && <BrickOverlay brick={current} kind="step" />}
    </>
  );
}

function Scene() {
  const capturing = useBuilderStore((s) => s.capturing);
  return (
    <>
      <SceneEnv />
      <Board />
      <BrickLayer />
      <SymmetryAxes />
      {!capturing && <Interaction />}
      <PhysicsDriver />
      <CameraRig />
      <CaptureManager />
      {!COMPAT && <Effects />}
    </>
  );
}

export default function Workspace() {
  return (
    <Canvas
      className="absolute inset-0"
      shadows={COMPAT ? false : 'percentage'}
      flat
      dpr={COMPAT ? 1 : [1, 2]}
      camera={{ position: [18, 16, 22], fov: 40, near: 0.1, far: 800 }}
      gl={createRenderer}
    >
      <Scene />
    </Canvas>
  );
}
