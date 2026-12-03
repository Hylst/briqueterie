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
  const attributes: WebGLContextAttributes = {
    alpha: true,
    antialias: !COMPAT,
    depth: true,
    stencil: false,
    powerPreference: COMPAT ? 'default' : 'high-performance',
    preserveDrawingBuffer: false,
    failIfMajorPerformanceCaveat: false,
  };

  const context = canvas.getContext('webgl2', attributes);
  if (!context) {
    throw new Error('WEBGL_UNAVAILABLE');
  }

  const renderer = new THREE.WebGLRenderer({
    ...defaults,
    canvas,
    context,
    alpha: true,
    antialias: attributes.antialias,
    powerPreference: attributes.powerPreference,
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
