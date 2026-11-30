import { MAX_LEVEL, PIECE_MAP, PLATE_H, footprint, isSym180 } from '../constants/bricks';
import type { Brick, PieceDef, Rotation, Symmetry } from '../types/brick';

/**
 * Logique de grille : bornes, collisions, raycasting multi-faces, placement, symétrie, tracé en ligne.
 * Tout est calculé en coordonnées ENTIÈRES (cellules x/z, niveaux y) => alignement exact.
 */

export interface CellBounds {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

const boundsCache = new WeakMap<Brick, CellBounds>();

export function cellBounds(b: Brick): CellBounds {
  let c = boundsCache.get(b);
  if (!c) {
    const def = PIECE_MAP[b.type];
    const [fw, fd] = footprint(def, b.rotation);
    c = {
      x0: b.position[0],
      x1: b.position[0] + fw,
      y0: b.position[1],
      y1: b.position[1] + def.h,
      z0: b.position[2],
      z1: b.position[2] + fd,
    };
    boundsCache.set(b, c);
  }
  return c;
}

export interface Candidate {
  type: string;
  x: number;
  y: number;
  z: number;
  rot: Rotation;
}

export interface GhostItem extends Candidate {
  valid: boolean;
  primary: boolean;
}

export function candBounds(c: Candidate): CellBounds {
  const def = PIECE_MAP[c.type];
  const [fw, fd] = footprint(def, c.rot);
  return { x0: c.x, x1: c.x + fw, y0: c.y, y1: c.y + def.h, z0: c.z, z1: c.z + fd };
}

export function overlaps(a: CellBounds, b: CellBounds): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0 && a.z0 < b.z1 && a.z1 > b.z0;
}

export function collides(bricks: Brick[], cb: CellBounds): boolean {
  for (let i = 0; i < bricks.length; i++) {
    if (overlaps(cellBounds(bricks[i]), cb)) return true;
  }
  return false;
}

export function inBoard(cb: CellBounds, half: number): boolean {
  return cb.x0 >= -half && cb.x1 <= half && cb.z0 >= -half && cb.z1 <= half && cb.y0 >= 0 && cb.y1 <= MAX_LEVEL;
}

// -------------------------------------------------------------------------------------------
// Raycasting analytique multi-faces (AABB exactes des briques + plan du plateau)
// -------------------------------------------------------------------------------------------

export interface PickResult {
  kind: 'ground' | 'brick';
  point: { x: number; y: number; z: number };
  brick?: Brick;
  normal: [number, number, number];
  t: number;
}

export function pickScene(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  bricks: Brick[],
  half: number,
): PickResult | null {
  let bestT = Infinity;
  let best: PickResult | null = null;

  for (let i = 0; i < bricks.length; i++) {
    const b = bricks[i];
    const c = cellBounds(b);
    const min0 = c.x0,
      max0 = c.x1,
      min1 = c.y0 * PLATE_H,
      max1 = c.y1 * PLATE_H,
      min2 = c.z0,
      max2 = c.z1;
    let tmin = -Infinity;
    let tmax = Infinity;
    let ax = -1;
    let sg = 0;
    // X
    if (Math.abs(dx) < 1e-9) {
      if (ox < min0 || ox > max0) continue;
    } else {
      let t1 = (min0 - ox) / dx;
      let t2 = (max0 - ox) / dx;
      if (t1 > t2) [t1, t2] = [t2, t1];
      if (t1 > tmin) {
        tmin = t1;
        ax = 0;
        sg = dx > 0 ? -1 : 1;
      }
      if (t2 < tmax) tmax = t2;
    }
    // Y
    if (Math.abs(dy) < 1e-9) {
      if (oy < min1 || oy > max1) continue;
    } else {
      let t1 = (min1 - oy) / dy;
      let t2 = (max1 - oy) / dy;
      if (t1 > t2) [t1, t2] = [t2, t1];
      if (t1 > tmin) {
        tmin = t1;
        ax = 1;
        sg = dy > 0 ? -1 : 1;
      }
      if (t2 < tmax) tmax = t2;
    }
    // Z
    if (Math.abs(dz) < 1e-9) {
      if (oz < min2 || oz > max2) continue;
    } else {
      let t1 = (min2 - oz) / dz;
      let t2 = (max2 - oz) / dz;
      if (t1 > t2) [t1, t2] = [t2, t1];
      if (t1 > tmin) {
        tmin = t1;
        ax = 2;
        sg = dz > 0 ? -1 : 1;
      }
      if (t2 < tmax) tmax = t2;
    }
    if (tmax < tmin || tmin <= 0 || tmin >= bestT || ax < 0) continue;
    bestT = tmin;
    best = {
      kind: 'brick',
      brick: b,
      t: tmin,
      point: { x: ox + dx * tmin, y: oy + dy * tmin, z: oz + dz * tmin },
      normal: [ax === 0 ? sg : 0, ax === 1 ? sg : 0, ax === 2 ? sg : 0],
    };
  }

  if (dy < -1e-9 && oy > 0) {
    const t = -oy / dy;
    if (t < bestT) {
      const px = ox + dx * t;
      const pz = oz + dz * t;
      if (Math.abs(px) <= half && Math.abs(pz) <= half) {
        bestT = t;
        best = { kind: 'ground', t, point: { x: px, y: 0, z: pz }, normal: [0, 1, 0] };
      }
    }
  }
  return best;
}

// -------------------------------------------------------------------------------------------
// Placement
// -------------------------------------------------------------------------------------------

export function basePlacement(
  pick: PickResult,
  piece: PieceDef,
  rot: Rotation,
  bricks: Brick[],
  half: number,
): Candidate {
  const [fw, fd] = footprint(piece, rot);
  const h = piece.h;
  const n = pick.normal;
  const p = pick.point;
  const clampX = (x: number) => Math.max(-half, Math.min(half - fw, x));
  const clampZ = (z: number) => Math.max(-half, Math.min(half - fd, z));
  let x = Math.round(p.x - fw / 2);
  let z = Math.round(p.z - fd / 2);
  let y = 0;

  if (pick.kind === 'ground') {
    x = clampX(x);
    z = clampZ(z);
    y = 0;
  } else {
    const cb = cellBounds(pick.brick!);
    if (n[1] > 0.5) {
      x = clampX(x);
      z = clampZ(z);
      y = cb.y1;
      // Résolution "snap up" : si l'empreinte déborde sur une brique plus haute, on monte.
      for (let k = 0; k < 90; k++) {
        const test = { x0: x, x1: x + fw, y0: y, y1: y + h, z0: z, z1: z + fd };
        if (!collides(bricks, test)) break;
        y++;
      }
    } else if (n[1] < -0.5) {
      x = clampX(x);
      z = clampZ(z);
      y = cb.y0 - h;
    } else {
      if (n[0] > 0.5) x = cb.x1;
      else if (n[0] < -0.5) x = cb.x0 - fw;
      if (n[2] > 0.5) z = cb.z1;
      else if (n[2] < -0.5) z = cb.z0 - fd;
      const rel = Math.floor(p.y / PLATE_H - cb.y0 + 1e-6);
      const maxSteps = Math.max(0, Math.floor((cb.y1 - cb.y0 - 1) / h));
      y = cb.y0 + Math.max(0, Math.min(maxSteps, Math.floor(rel / h))) * h;
    }
  }
  return { type: piece.id, x, y, z, rot };
}

/** Tracé en ligne (drag-to-build) le long de l'axe dominant du glissement. */
export function lineBases(
  piece: PieceDef,
  rot0: Rotation,
  anchorX: number,
  anchorZ: number,
  y: number,
  endX: number,
  endZ: number,
): { bases: Candidate[]; moved: boolean } {
  const dx = endX - anchorX;
  const dz = endZ - anchorZ;
  const moved = Math.hypot(dx, dz) > 0.6;
  const axis: 'x' | 'z' = Math.abs(dx) >= Math.abs(dz) ? 'x' : 'z';
  let rot = rot0;
  if (moved && piece.autoAlign && piece.w !== piece.d) {
    const wantEven = axis === 'x';
    if (rot % 2 === 0 !== wantEven) rot = ((rot + 1) % 4) as Rotation;
  }
  const [fw, fd] = footprint(piece, rot);
  const x0 = Math.round(anchorX - fw / 2);
  const z0 = Math.round(anchorZ - fd / 2);
  const e = axis === 'x' ? fw : fd;
  const a0 = axis === 'x' ? x0 : z0;
  const end = axis === 'x' ? endX : endZ;
  const sign = end >= a0 + e / 2 ? 1 : -1;
  let n = sign > 0 ? Math.floor((end - a0) / e) + 1 : Math.ceil((a0 - end) / e) + 1;
  if (!moved) n = 1;
  n = Math.max(1, Math.min(64, n));
  const bases: Candidate[] = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + sign * i * e;
    bases.push({ type: piece.id, x: axis === 'x' ? a : x0, y, z: axis === 'z' ? a : z0, rot });
  }
  return { bases, moved };
}

export function withLayers(bases: Candidate[], piece: PieceDef, layers: number): Candidate[] {
  if (layers <= 1) return bases;
  const out: Candidate[] = [];
  for (let l = 0; l < layers; l++) {
    for (const b of bases) out.push({ ...b, y: b.y + l * piece.h });
  }
  return out;
}

// -------------------------------------------------------------------------------------------
// Symétrie
// -------------------------------------------------------------------------------------------

export function mirrorRot(def: PieceDef, rot: number, axis: 'x' | 'z'): Rotation {
  const m = (v: number) => (((v % 4) + 4) % 4) as Rotation;
  if (def.mirror === 'corner') return axis === 'x' ? m(3 - rot) : m(1 - rot);
  const flipEven = def.mirror === 'sideways';
  if (axis === 'x') {
    const flip = flipEven ? rot % 2 === 0 : rot % 2 === 1;
    return flip ? (flipEven ? m(rot + 2) : m(4 - rot)) : m(rot);
  }
  const flip = flipEven ? rot % 2 === 1 : rot % 2 === 0;
  return flip ? m(rot + 2) : m(rot);
}

export function mirrorCand(c: Candidate, axis: 'x' | 'z'): Candidate {
  const def = PIECE_MAP[c.type];
  const [fw, fd] = footprint(def, c.rot);
  return axis === 'x'
    ? { ...c, x: -(c.x + fw), rot: mirrorRot(def, c.rot, 'x') }
    : { ...c, z: -(c.z + fd), rot: mirrorRot(def, c.rot, 'z') };
}

function candKey(c: Candidate): string {
  const def = PIECE_MAP[c.type];
  const [fw, fd] = footprint(def, c.rot);
  const rk = isSym180(def) ? c.rot % 2 : c.rot;
  return `${c.type}|${c.x}|${c.y}|${c.z}|${fw}|${fd}|${rk}`;
}

export function symmetryVariants(c: Candidate, sym: Symmetry): Candidate[] {
  const out: Candidate[] = [c];
  if (sym.x) out.push(mirrorCand(c, 'x'));
  if (sym.z) out.push(mirrorCand(c, 'z'));
  if (sym.x && sym.z) out.push(mirrorCand(mirrorCand(c, 'x'), 'z'));
  return out;
}

/** Valide chaque candidat (+ ses miroirs) : bornes du plateau, collisions existantes et entre candidats. */
export function resolveCandidates(bases: Candidate[], sym: Symmetry, bricks: Brick[], half: number): GhostItem[] {
  const out: GhostItem[] = [];
  const accepted: CellBounds[] = [];
  const seen = new Set<string>();
  for (const base of bases) {
    const variants = symmetryVariants(base, sym);
    for (let vi = 0; vi < variants.length; vi++) {
      const c = variants[vi];
      const key = candKey(c);
      if (seen.has(key)) continue;
      seen.add(key);
      const cb = candBounds(c);
      let valid = inBoard(cb, half) && !collides(bricks, cb);
      if (valid) {
        for (const a of accepted) {
          if (overlaps(a, cb)) {
            valid = false;
            break;
          }
        }
      }
      if (valid) accepted.push(cb);
      out.push({ ...c, valid, primary: vi === 0 });
    }
  }
  return out;
}

/** Briques existantes équivalentes (miroirs) à une brique cible, pour gomme / pinceau en symétrie. */
export function symmetricBricks(bricks: Brick[], target: Brick, sym: Symmetry): Brick[] {
  if (!sym.x && !sym.z) return [target];
  const base: Candidate = {
    type: target.type,
    x: target.position[0],
    y: target.position[1],
    z: target.position[2],
    rot: target.rotation,
  };
  const keyOf = (type: string, x: number, y: number, z: number, rot: Rotation) => candKey({ type, x, y, z, rot });
  const keys = new Set(symmetryVariants(base, sym).map(candKey));
  const out: Brick[] = [];
  for (const b of bricks) {
    if (b.type === target.type && keys.has(keyOf(b.type, b.position[0], b.position[1], b.position[2], b.rotation))) out.push(b);
  }
  if (!out.includes(target)) out.push(target);
  return out;
}

export function brickCenter(b: Brick): [number, number, number] {
  const c = cellBounds(b);
  return [(c.x0 + c.x1) / 2, ((c.y0 + c.y1) / 2) * PLATE_H, (c.z0 + c.z1) / 2];
}

/** Dimensions de la construction : [largeur (tenons), hauteur (briques), profondeur (tenons)] */
export function modelDimensions(bricks: Brick[]): { w: number; h: number; d: number } {
  if (!bricks.length) return { w: 0, h: 0, d: 0 };
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity,
    y1 = 0;
  for (const b of bricks) {
    const c = cellBounds(b);
    x0 = Math.min(x0, c.x0);
    x1 = Math.max(x1, c.x1);
    z0 = Math.min(z0, c.z0);
    z1 = Math.max(z1, c.z1);
    y1 = Math.max(y1, c.y1);
  }
  return { w: x1 - x0, h: y1 / 3, d: z1 - z0 };
}
