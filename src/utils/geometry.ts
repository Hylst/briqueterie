import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PIECE_MAP, GAP, PLATE_H, STUD_H, STUD_R } from '../constants/bricks';
import type { PieceDef } from '../types/brick';

/**
 * Génération procédurale de la géométrie de chaque pièce.
 * Repère local : empreinte centrée en (0, *, 0), face inférieure à y = 0.
 * Les tenons sont fusionnés dans la géométrie du corps (1 seul draw call par type de pièce,
 * instancié ensuite pour toutes les briques identiques).
 */

export type FixedKind = 'tire' | 'hub' | 'axle' | 'glassPane' | 'trunk';

export interface PartDef {
  key: string;
  geometry: THREE.BufferGeometry;
  /** Partie à matériau fixe (pneu, vitre...). Sinon : colorée par la couleur de la brique. */
  fixed?: FixedKind;
}

type V3 = [number, number, number];

function prep(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(n.attributes)) {
    if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
  }
  if (!n.attributes.normal) n.computeVertexNormals();
  return n;
}

function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(list.map(prep), false);
  if (!merged) throw new Error('mergeGeometries failed');
  return merged;
}

function rbox(w: number, h: number, d: number, x: number, y: number, z: number, r = 0.035) {
  const rad = Math.max(0.001, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
  const g = new RoundedBoxGeometry(w, h, d, 2, rad);
  g.translate(x, y, z);
  return g;
}

/** Cylindre posé sur y (base) */
function cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, seg = 28) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y + h / 2, z);
  return g;
}

/** Polyèdre convexe à partir de faces planes ; l'orientation est corrigée automatiquement. */
function polyGeo(faces: V3[][]): THREE.BufferGeometry {
  const c = new THREE.Vector3();
  let n = 0;
  for (const f of faces)
    for (const p of f) {
      c.x += p[0];
      c.y += p[1];
      c.z += p[2];
      n++;
    }
  c.divideScalar(n);
  const pos: number[] = [];
  for (const f of faces) {
    let fx = 0,
      fy = 0,
      fz = 0;
    for (const p of f) {
      fx += p[0];
      fy += p[1];
      fz += p[2];
    }
    fx /= f.length;
    fy /= f.length;
    fz /= f.length;
    let nx = 0,
      ny = 0,
      nz = 0;
    for (let i = 0; i < f.length; i++) {
      const p = f[i];
      const q = f[(i + 1) % f.length];
      nx += (p[1] - q[1]) * (p[2] + q[2]);
      ny += (p[2] - q[2]) * (p[0] + q[0]);
      nz += (p[0] - q[0]) * (p[1] + q[1]);
    }
    const flip = nx * (fx - c.x) + ny * (fy - c.y) + nz * (fz - c.z) < 0;
    const poly = flip ? f.slice().reverse() : f;
    for (let i = 1; i < poly.length - 1; i++) {
      pos.push(...poly[0], ...poly[i], ...poly[i + 1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Prisme extrudé selon X à partir d'un profil (z, y) convexe. */
function prism(profile: [number, number][], halfW: number): THREE.BufferGeometry {
  const faces: V3[][] = [];
  faces.push(profile.map(([z, y]) => [-halfW, y, z] as V3));
  faces.push(profile.map(([z, y]) => [halfW, y, z] as V3));
  for (let i = 0; i < profile.length; i++) {
    const [z0, y0] = profile[i];
    const [z1, y1] = profile[(i + 1) % profile.length];
    faces.push([
      [-halfW, y0, z0],
      [halfW, y0, z0],
      [halfW, y1, z1],
      [-halfW, y1, z1],
    ]);
  }
  return polyGeo(faces);
}

function studCells(def: PieceDef): [number, number][] {
  const out: [number, number][] = [];
  for (let ix = 0; ix < def.w; ix++) {
    for (let iz = 0; iz < def.d; iz++) {
      if (def.studs === 'all' || (def.studs === 'back' && iz === 0) || (def.studs === 'corner' && ix === 0 && iz === 0)) {
        out.push([-def.w / 2 + 0.5 + ix, -def.d / 2 + 0.5 + iz]);
      }
    }
  }
  return out;
}

function studGeos(def: PieceDef, topY: number): THREE.BufferGeometry[] {
  return studCells(def).map(([x, z]) => {
    const g = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H + 0.01, 18);
    g.translate(x, topY + STUD_H / 2 - 0.005, z);
    return g;
  });
}

function build(def: PieceDef): PartDef[] {
  const H = def.h * PLATE_H;
  const W = def.w * GAP;
  const D = def.d * GAP;
  const hw = W / 2;
  const hd = D / 2;
  const parts: PartDef[] = [];

  switch (def.shape) {
    case 'box': {
      parts.push({ key: 'main', geometry: merge([rbox(W, H, D, 0, H / 2, 0), ...studGeos(def, H)]) });
      break;
    }
    case 'cylinder': {
      parts.push({
        key: 'main',
        geometry: merge([cyl(0.4925, 0.4925, H, 0, 0, 0, 40), ...studGeos(def, H)]),
      });
      break;
    }
    case 'cone': {
      parts.push({
        key: 'main',
        geometry: merge([cyl(0.36, 0.4925, H, 0, 0, 0, 40), ...studGeos(def, H)]),
      });
      break;
    }
    case 'slope': {
      const h0 = PLATE_H;
      const profile: [number, number][] = [
        [-hd, 0],
        [hd, 0],
        [hd, h0],
        [-hd + 1, H],
        [-hd, H],
      ];
      parts.push({ key: 'main', geometry: merge([prism(profile, hw), ...studGeos(def, H)]) });
      break;
    }
    case 'slopeInv': {
      const hb = H - PLATE_H;
      const profile: [number, number][] = [
        [-hd, 0],
        [0, 0],
        [hd, hb],
        [hd, H],
        [-hd, H],
      ];
      parts.push({ key: 'main', geometry: merge([prism(profile, hw), ...studGeos(def, H)]) });
      break;
    }
    case 'corner': {
      const a = hw;
      const b = hd;
      const h0 = PLATE_H;
      const faces: V3[][] = [
        [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b]],
        [[-a, H, -b], [0, H, -b], [0, H, 0], [-a, H, 0]],
        [[0, H, -b], [a, h0, -b], [a, h0, 0], [0, H, 0]],
        [[-a, H, 0], [0, H, 0], [0, h0, b], [-a, h0, b]],
        [[0, H, 0], [a, h0, 0], [a, h0, b]],
        [[0, H, 0], [a, h0, b], [0, h0, b]],
        [[-a, 0, -b], [a, 0, -b], [a, h0, -b], [0, H, -b], [-a, H, -b]],
        [[-a, 0, -b], [-a, 0, b], [-a, h0, b], [-a, H, 0], [-a, H, -b]],
        [[a, 0, -b], [a, 0, b], [a, h0, b], [a, h0, -b]],
        [[-a, 0, b], [a, 0, b], [a, h0, b], [-a, h0, b]],
      ];
      parts.push({ key: 'main', geometry: merge([polyGeo(faces), ...studGeos(def, H)]) });
      break;
    }
    case 'arch': {
      const shape = new THREE.Shape();
      const r = 0.5;
      const yc = 1.35;
      shape.moveTo(-hw, 0);
      shape.lineTo(-r, 0);
      shape.lineTo(-r, yc);
      shape.absarc(0, yc, r, Math.PI, 0, true);
      shape.lineTo(r, 0);
      shape.lineTo(hw, 0);
      shape.lineTo(hw, H);
      shape.lineTo(-hw, H);
      shape.closePath();
      const ex = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: false, curveSegments: 18 });
      ex.translate(0, 0, -D / 2);
      parts.push({ key: 'main', geometry: merge([ex, ...studGeos(def, H)]) });
      break;
    }
    case 'window': {
      const t = 0.3;
      const post = 0.2;
      const frame = [
        rbox(W, t, D, 0, t / 2, 0),
        rbox(W, t, D, 0, H - t / 2, 0),
        rbox(post, H - 2 * t + 0.02, D, -hw + post / 2, H / 2, 0, 0.02),
        rbox(post, H - 2 * t + 0.02, D, hw - post / 2, H / 2, 0, 0.02),
        rbox(0.1, H - 2 * t + 0.02, 0.3, 0, H / 2, 0, 0.02),
        rbox(W - 2 * post + 0.02, 0.08, 0.3, 0, H / 2, 0, 0.02),
        ...studGeos(def, H),
      ];
      parts.push({ key: 'main', geometry: merge(frame) });
      parts.push({
        key: 'pane',
        fixed: 'glassPane',
        geometry: merge([new THREE.BoxGeometry(W - 2 * post + 0.02, H - 2 * t + 0.02, 0.06).translate(0, H / 2, 0)]),
      });
      break;
    }
    case 'wheel': {
      // Roue sur le côté -X (rotation 0), bloc porte-essieu avec 2 tenons côté +X.
      const block = rbox(GAP, 0.8, D, 0.5, 0.8, 0);
      const studs: THREE.BufferGeometry[] = [-0.5, 0.5].map((z) => {
        const g = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H + 0.01, 18);
        g.translate(0.5, H + STUD_H / 2 - 0.005, z);
        return g;
      });
      parts.push({ key: 'main', geometry: merge([block, ...studs]) });
      const tire = new THREE.CylinderGeometry(0.6, 0.6, 0.5, 40);
      tire.rotateZ(Math.PI / 2);
      tire.translate(-0.7, 0.6, 0);
      parts.push({ key: 'tire', fixed: 'tire', geometry: merge([tire]) });
      const hub = new THREE.CylinderGeometry(0.33, 0.33, 0.54, 28);
      hub.rotateZ(Math.PI / 2);
      hub.translate(-0.7, 0.6, 0);
      parts.push({ key: 'hub', fixed: 'hub', geometry: merge([hub]) });
      const axle = new THREE.CylinderGeometry(0.09, 0.09, 1.3, 14);
      axle.rotateZ(Math.PI / 2);
      axle.translate(-0.32, 0.6, 0);
      parts.push({ key: 'axle', fixed: 'axle', geometry: merge([axle]) });
      break;
    }
    case 'plant': {
      const blob = (r: number, x: number, y: number, z: number, sy = 1) => {
        const g = new THREE.IcosahedronGeometry(r, 1);
        g.scale(1, sy, 1);
        g.translate(x, y, z);
        g.computeVertexNormals();
        return g;
      };
      const base = cyl(0.42, 0.46, 0.2, 0, 0, 0, 28);
      const crown = [
        blob(0.46, 0, 1.28, 0, 1.12),
        blob(0.3, 0.15, 0.95, 0.12),
        blob(0.28, -0.17, 1.62, -0.1),
        blob(0.24, 0.12, 1.7, 0.14),
      ];
      parts.push({ key: 'main', geometry: merge([base, ...crown]) });
      parts.push({ key: 'trunk', fixed: 'trunk', geometry: merge([cyl(0.07, 0.1, 0.85, 0, 0.18, 0, 10)]) });
      break;
    }
  }
  return parts;
}

const cache = new Map<string, PartDef[]>();

export function getParts(pieceId: string): PartDef[] {
  let p = cache.get(pieceId);
  if (!p) {
    const def = PIECE_MAP[pieceId];
    p = build(def);
    cache.set(pieceId, p);
  }
  return p;
}
