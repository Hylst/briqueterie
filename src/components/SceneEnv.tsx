import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ENVIRONMENTS } from '../constants/palette';
import { useBuilderStore } from '../store/useBuilderStore';
import { applyEnvironmentToMaterials } from '../utils/materials';

function gradientTexture(top: string, bottom: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 512;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Fond, lumières, ombres douces et reflets (environnement procédural, sans fichier HDR). */
export function SceneEnv() {
  const env = useBuilderStore((s) => s.environment);
  const size = useBuilderStore((s) => s.boardSize);
  const transparentCapture = useBuilderStore((s) => s.capturing && !!s.captureReq?.transparent);
  const { gl, scene } = useThree();
  const cfg = ENVIRONMENTS[env];

  // Carte d'environnement pour les reflets (clearcoat, métal)
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const rt = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = rt.texture;
    return () => {
      scene.environment = null;
      rt.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  useEffect(() => {
    scene.environmentIntensity = cfg.envIntensity;
    applyEnvironmentToMaterials(env);
  }, [scene, env, cfg.envIntensity]);

  const bg = useMemo(() => gradientTexture(cfg.bgTop, cfg.bgBottom), [cfg.bgTop, cfg.bgBottom]);
  useEffect(() => {
    scene.background = transparentCapture ? null : bg;
    return () => {
      scene.background = null;
    };
  }, [scene, bg, transparentCapture]);

  const S = Math.max(14, size * 0.62);

  const light = {
    day: { sky: '#ffffff', ground: '#b5c3d6', hemi: 0.75, sun: '#fff6e8', sunI: 2.1, pos: [0.7, 1.25, 0.55] },
    night: { sky: '#4a5cc0', ground: '#0d1030', hemi: 0.7, sun: '#8ea6ff', sunI: 1.0, pos: [-0.5, 1.2, 0.7] },
    blueprint: { sky: '#ffffff', ground: '#6f9be0', hemi: 0.9, sun: '#eaf2ff', sunI: 1.7, pos: [0.6, 1.3, 0.6] },
  }[env];

  return (
    <>
      <hemisphereLight args={[light.sky, light.ground, light.hemi]} />
      <directionalLight
        key={`${env}-${size}`}
        color={light.sun}
        intensity={light.sunI}
        position={[light.pos[0] * S * 1.1, light.pos[1] * S * 1.1, light.pos[2] * S * 1.1]}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={4}
        shadow-camera-left={-S}
        shadow-camera-right={S}
        shadow-camera-top={S}
        shadow-camera-bottom={-S}
        shadow-camera-near={1}
        shadow-camera-far={S * 5}
      />
      {env === 'night' && (
        <>
          <pointLight position={[0, 9, 0]} intensity={60} color="#ffb070" distance={40} decay={2} />
          <pointLight position={[-9, 5, 9]} intensity={30} color="#6aa0ff" distance={40} decay={2} />
        </>
      )}
    </>
  );
}
