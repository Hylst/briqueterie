import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PIECE_MAP, PLATE_H, footprint } from '../constants/bricks';
import type { Brick, MaterialType } from '../types/brick';
import { getParts } from './geometry';
import { fixedMaterial } from './materials';

/**
 * Miniatures 3D réelles (rendues hors écran avec un renderer dédié) pour la barre de pièces
 * et la galerie de modèles. Résultats mis en cache.
 */

let renderer: THREE.WebGLRenderer | null = null;
let failed = false;
const scene = new THREE.Scene();
const cache = new Map<string, string>();
const matCache = new Map<string, THREE.Material>();

function ensure(): boolean {
  if (renderer) return true;
  if (failed) return false;
  try {
    const canvas = document.createElement('canvas');
    // Contexte volontairement modeste : les miniatures font 120 px. Un second
    // contexte antialiasé avec preserveDrawingBuffer peut être refusé par
    // Chrome/ANGLE sur les GPU justes, alors que la scène principale fonctionne.
    const attributes: WebGLContextAttributes = {
      alpha: true,
      antialias: false,
      depth: true,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    };
    const context = canvas.getContext('webgl2', attributes);
    if (!context) {
      failed = true;
      return false;
    }
    renderer = new THREE.WebGLRenderer({
      canvas,
      context,
      antialias: false,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa8bc, 0.7));
    const sun = new THREE.DirectionalLight(0xffffff, 2.0);
    sun.position.set(4, 8, 5);
    scene.add(sun);
    return true;
  } catch {
    failed = true;
    return false;
  }
}

function thumbMat(color: string, finish: MaterialType): THREE.Material {
  const key = `${color}|${finish}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: finish === 'metal' ? 0.22 : 0.3,
      metalness: finish === 'metal' ? 0.8 : 0,
      transparent: finish === 'glass',
      opacity: finish === 'glass' ? 0.68 : 1,
      emissive: finish === 'neon' ? color : '#000000',
      emissiveIntensity: finish === 'neon' ? 0.6 : 0,
    });
    matCache.set(key, m);
  }
  return m;
}

function frame(group: THREE.Object3D, w: number, h: number, dir: THREE.Vector3): string {
  const r = renderer!;
  r.setSize(w, h, false);
  scene.add(group);
  const box = new THREE.Box3().setFromObject(group);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const cam = new THREE.PerspectiveCamera(28, w / h, 0.1, 800);
  const aspect = w / h;
  const dist = (sphere.radius / Math.sin((28 * Math.PI) / 360)) * 1.04 * Math.max(1, 1 / aspect);
  cam.position.copy(sphere.center).addScaledVector(dir.clone().normalize(), dist);
  cam.lookAt(sphere.center);
  r.render(scene, cam);
  const url = r.domElement.toDataURL('image/png');
  scene.remove(group);
  return url;
}

export function pieceThumb(pieceId: string, color: string, finish: MaterialType): string {
  const key = `p|${pieceId}|${color}|${finish}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (!ensure()) return '';
  const group = new THREE.Group();
  for (const p of getParts(pieceId)) {
    group.add(new THREE.Mesh(p.geometry, p.fixed ? fixedMaterial(p.fixed) : thumbMat(color, finish)));
  }
  const url = frame(group, 120, 120, new THREE.Vector3(1, 0.85, 1.15));
  cache.set(key, url);
  return url;
}

export function bricksThumb(id: string, bricks: Brick[], w = 480, h = 300): string {
  const key = `m|${id}|${bricks.length}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (!ensure()) return '';
  const group = new THREE.Group();
  for (const b of bricks) {
    const def = PIECE_MAP[b.type];
    const [fw, fd] = footprint(def, b.rotation);
    const g = new THREE.Group();
    g.position.set(b.position[0] + fw / 2, b.position[1] * PLATE_H, b.position[2] + fd / 2);
    g.rotation.y = (b.rotation * Math.PI) / 2;
    for (const p of getParts(b.type)) {
      g.add(new THREE.Mesh(p.geometry, p.fixed ? fixedMaterial(p.fixed) : thumbMat(b.color, b.materialType)));
    }
    group.add(g);
  }
  const url = frame(group, w, h, new THREE.Vector3(1, 0.8, 1.15));
  cache.set(key, url);
  return url;
}
