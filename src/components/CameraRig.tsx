import { useEffect, useRef, type ElementRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { PIECE_MAP, PLATE_H, footprint } from '../constants/bricks';
import { useBuilderStore } from '../store/useBuilderStore';

/** Orbit + vues rapides (Face / Dessus / Côté / Isométrique) + recentrage sur la création (F). */
export function CameraRig() {
  const controls = useRef<ElementRef<typeof OrbitControls>>(null);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const nonce = useBuilderStore((s) => s.cameraReq.nonce);
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  useEffect(() => {
    const s = useBuilderStore.getState();
    const { bricks, boardSize } = s;
    const box = new THREE.Box3();
    box.makeEmpty();
    for (const b of bricks) {
      const def = PIECE_MAP[b.type];
      const [fw, fd] = footprint(def, b.rotation);
      box.expandByPoint(new THREE.Vector3(b.position[0], b.position[1] * PLATE_H, b.position[2]));
      box.expandByPoint(new THREE.Vector3(b.position[0] + fw, (b.position[1] + def.h) * PLATE_H, b.position[2] + fd));
    }
    let target = new THREE.Vector3(0, 1.5, 0);
    let radius = Math.min(boardSize * 0.5, 11);
    if (!box.isEmpty()) {
      target = box.getCenter(new THREE.Vector3());
      radius = Math.max(3, box.getBoundingSphere(new THREE.Sphere()).radius);
    }
    const fov = (camera.fov * Math.PI) / 180;
    const aspect = size.width / Math.max(1, size.height);
    const dist = Math.max(9, (radius / Math.sin(fov / 2)) * 1.3 * Math.max(1, 1 / aspect));

    const view = s.cameraReq.view;
    const dir = new THREE.Vector3();
    switch (view) {
      case 'front':
        dir.set(0, 0.12, 1);
        break;
      case 'top':
        dir.set(0, 1, 0.0001);
        break;
      case 'side':
        dir.set(1, 0.12, 0);
        break;
      case 'frame': {
        const c = controls.current;
        dir.copy(camera.position).sub(c ? c.target : new THREE.Vector3());
        if (dir.lengthSq() < 1e-6) dir.set(1, 0.9, 1.15);
        break;
      }
      default:
        dir.set(1, 0.9, 1.15);
    }
    dir.normalize();
    goal.current = { pos: target.clone().addScaledVector(dir, dist), target };
  }, [nonce, camera, size.width, size.height]);

  useFrame((_, dt) => {
    const g = goal.current;
    const c = controls.current;
    if (!g || !c) return;
    const k = 1 - Math.exp(-dt * 7);
    camera.position.lerp(g.pos, k);
    c.target.lerp(g.target, k);
    c.update();
    if (camera.position.distanceTo(g.pos) < 0.03 && c.target.distanceTo(g.target) < 0.03) goal.current = null;
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.1}
      maxPolarAngle={Math.PI / 2 - 0.005}
      minDistance={2.5}
      maxDistance={240}
      zoomSpeed={0.9}
      mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN }}
      touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
      onStart={() => {
        goal.current = null;
      }}
    />
  );
}
