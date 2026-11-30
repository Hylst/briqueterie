import * as THREE from 'three';
import { ENVIRONMENTS } from '../constants/palette';
import type { EnvironmentId, MaterialType } from '../types/brick';
import type { FixedKind } from './geometry';

/**
 * Matériaux partagés. Les briques sont rendues en InstancedMesh : la couleur vient de
 * `instanceColor` (multipliée par material.color = teinte d'environnement).
 * L'émissif (néon / verre nocturne) est lui aussi modulé par la couleur d'instance via un patch de shader.
 */

function patchEmissive(m: THREE.MeshPhysicalMaterial) {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'vec3 totalEmissiveRadiance = emissive;',
      `#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
        vec3 totalEmissiveRadiance = emissive * vColor.rgb;
      #else
        vec3 totalEmissiveRadiance = emissive;
      #endif`,
    );
  };
  m.customProgramCacheKey = () => 'brick-emissive-v1';
}

const brickMats = new Map<MaterialType, THREE.MeshPhysicalMaterial>();

export function brickMaterial(finish: MaterialType): THREE.MeshPhysicalMaterial {
  let m = brickMats.get(finish);
  if (m) return m;
  switch (finish) {
    case 'glass':
      m = new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        roughness: 0.08,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        emissive: '#ffffff',
        emissiveIntensity: 0,
      });
      break;
    case 'metal':
      m = new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        roughness: 0.2,
        metalness: 0.8,
        clearcoat: 0.3,
        clearcoatRoughness: 0.2,
      });
      break;
    case 'neon':
      m = new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        roughness: 0.35,
        metalness: 0,
        clearcoat: 0.3,
        emissive: '#ffffff',
        emissiveIntensity: 0.6,
      });
      break;
    default:
      m = new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        roughness: 0.2,
        metalness: 0,
        clearcoat: 0.3,
        clearcoatRoughness: 0.25,
      });
  }
  patchEmissive(m);
  brickMats.set(finish, m);
  return m;
}

/** Adapte les matériaux à l'ambiance (intensité des néons, lueur du verre, teinte blueprint). */
export function applyEnvironmentToMaterials(env: EnvironmentId) {
  const cfg = ENVIRONMENTS[env];
  for (const [finish, m] of brickMats) {
    m.color.set(cfg.tint);
    if (finish === 'neon') m.emissiveIntensity = cfg.neonIntensity;
    if (finish === 'glass') m.emissiveIntensity = cfg.glassGlow;
    m.needsUpdate = false;
  }
}

// ---- Matériaux fixes (pneus, vitres, tronc...) ----
const fixedMats = new Map<FixedKind, THREE.Material>();

export function fixedMaterial(kind: FixedKind): THREE.Material {
  let m = fixedMats.get(kind);
  if (m) return m;
  switch (kind) {
    case 'tire':
      m = new THREE.MeshStandardMaterial({ color: '#17191c', roughness: 0.85, metalness: 0 });
      break;
    case 'hub':
      m = new THREE.MeshStandardMaterial({ color: '#d5d9de', roughness: 0.25, metalness: 0.7 });
      break;
    case 'axle':
      m = new THREE.MeshStandardMaterial({ color: '#8d9399', roughness: 0.35, metalness: 0.8 });
      break;
    case 'glassPane':
      m = new THREE.MeshPhysicalMaterial({
        color: '#a6d8ff',
        roughness: 0.05,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        clearcoat: 1,
      });
      break;
    case 'trunk':
      m = new THREE.MeshStandardMaterial({ color: '#5a3a1e', roughness: 0.9, metalness: 0 });
      break;
  }
  fixedMats.set(kind, m);
  return m;
}

export const FIXED_COLORS: Record<FixedKind, string> = {
  tire: '#17191c',
  hub: '#d5d9de',
  axle: '#8d9399',
  glassPane: '#a6d8ff',
  trunk: '#5a3a1e',
};

// ---- Fantômes et surbrillances ----
const ghostMats = new Map<string, THREE.Material>();

export function ghostMaterial(color: string, valid: boolean): THREE.Material {
  const key = `${valid ? color : 'bad'}`;
  let m = ghostMats.get(key);
  if (!m) {
    const c = valid ? color : '#ff2a2a';
    m = new THREE.MeshStandardMaterial({
      color: c,
      emissive: c,
      emissiveIntensity: valid ? 0.18 : 0.55,
      roughness: 0.4,
      transparent: true,
      opacity: valid ? 0.62 : 0.7,
      depthWrite: false,
    });
    ghostMats.set(key, m);
  }
  return m;
}

export type OverlayKind = 'erase' | 'paint' | 'pick' | 'step';
const overlayMats = new Map<OverlayKind, THREE.Material>();

export function overlayMaterial(kind: OverlayKind): THREE.Material {
  let m = overlayMats.get(kind);
  if (!m) {
    const cfg: Record<OverlayKind, [string, number, number]> = {
      erase: ['#ff1f1f', 0.55, 0.9],
      paint: ['#ffffff', 0.4, 0.6],
      pick: ['#27d3ff', 0.45, 0.8],
      step: ['#ffb020', 0.5, 0.8],
    };
    const [c, o, e] = cfg[kind];
    m = new THREE.MeshStandardMaterial({
      color: c,
      emissive: c,
      emissiveIntensity: e,
      transparent: true,
      opacity: o,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    overlayMats.set(kind, m);
  }
  return m;
}
