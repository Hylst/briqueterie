import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, SMAA } from '@react-three/postprocessing';
import { useBuilderStore } from '../store/useBuilderStore';
import { audio } from '../utils/audioEngine';
import { world } from '../utils/physics';
import type { CaptureOptions } from '../types/brick';

/** Pilote la physique "Crash Test" : synchronise avec la construction, exécute les commandes, simule. */
export function PhysicsDriver() {
  const tool = useBuilderStore((s) => s.tool);
  const bricks = useBuilderStore((s) => s.bricks);
  const req = useBuilderStore((s) => s.physicsReq);
  const lastFree = useRef(-1);

  useEffect(() => {
    world.onImpact = (v) => audio.thud(v);
    world.onBreak = (n) => audio.crash(n);
    return () => {
      world.onImpact = null;
      world.onBreak = null;
    };
  }, []);

  useEffect(() => {
    if (tool === 'crash') world.setBricks(bricks);
    else {
      world.clear();
      useBuilderStore.setState({ physicsFree: 0 });
    }
  }, [tool, bricks]);

  useEffect(() => {
    if (!req || tool !== 'crash') return;
    const s = useBuilderStore.getState();
    if (req.cmd === 'restore') {
      world.reset();
      audio.success();
      s.toast('Construction restaurée intacte');
    } else if (req.cmd === 'gravity') {
      const n = world.drop();
      if (!n) {
        audio.error();
        s.toast('Structure stable : aucune brique sans support');
      }
    } else {
      const c = world.centroid();
      if (world.blast(c.x, c.y, c.z, 90, 9)) audio.explosion();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req]);

  useFrame((_, dt) => {
    world.step(dt);
    const f = world.bodies.size;
    if (f !== lastFree.current) {
      lastFree.current = f;
      useBuilderStore.setState({ physicsFree: f });
    }
  });
  return null;
}

/** Capture d'écran haute résolution (sans UI ni aides visuelles), PNG avec décor ou transparent. */
function CaptureJob({ req }: { req: CaptureOptions }) {
  const { gl, scene, camera, setDpr, get } = useThree();
  const frames = useRef(0);
  const done = useRef(false);

  useEffect(() => {
    const prev = get().viewport.dpr;
    const sz = get().size;
    const maxTex = gl.capabilities.maxTextureSize;
    const target = Math.max(1, Math.min(req.scale, maxTex / Math.max(sz.width, sz.height, 1), 8));
    setDpr(target);
    return () => setDpr(prev);
  }, [gl, get, setDpr, req.scale]);

  useFrame(() => {
    if (done.current) return;
    frames.current++;
    const s = useBuilderStore.getState();
    const composer = s.ao || s.environment === 'night';
    if (req.transparent || !composer) {
      gl.setRenderTarget(null);
      gl.clear();
      gl.render(scene, camera);
    }
    if (frames.current < 6) return;
    done.current = true;
    try {
      const url = gl.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `briqueterie-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      audio.success();
      s.toast(`Capture enregistrée (${gl.domElement.width}×${gl.domElement.height})`);
    } catch {
      s.toast('Échec de la capture');
    }
    s.endCapture();
  }, 5);
  return null;
}

export function CaptureManager() {
  const req = useBuilderStore((s) => s.captureReq);
  const capturing = useBuilderStore((s) => s.capturing);
  return capturing && req ? <CaptureJob key={req.nonce} req={req} /> : null;
}

/** Post-processing : occlusion ambiante N8AO (jointures nettes entre briques) + bloom nocturne. */
export function Effects() {
  const ao = useBuilderStore((s) => s.ao);
  const night = useBuilderStore((s) => s.environment === 'night');
  if (!ao && !night) return null;
  return (
    <EffectComposer key={`${ao}-${night}`} multisampling={0} enableNormalPass={false}>
      {ao ? <N8AO aoRadius={0.8} distanceFalloff={1.1} intensity={2.6} quality="medium" /> : <></>}
      {night ? <Bloom mipmapBlur intensity={0.95} luminanceThreshold={0.85} luminanceSmoothing={0.25} /> : <></>}
      <SMAA />
    </EffectComposer>
  );
}
