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
      <Effects />
    </>
  );
}

export default function Workspace() {
  return (
    <Canvas
      className="absolute inset-0"
      shadows="percentage"
      flat
      dpr={[1, 2]}
      camera={{ position: [18, 16, 22], fov: 40, near: 0.1, far: 800 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMapping: THREE.NoToneMapping }}
    >
      <Scene />
    </Canvas>
  );
}
