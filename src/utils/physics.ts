import * as THREE from 'three';
import { PIECE_MAP, PLATE_H, footprint } from '../constants/bricks';
import type { Brick } from '../types/brick';
import { brickCenter, cellBounds } from './grid';

/**
 * Physique simplifiée pour le "Crash Test" :
 *  - Les briques connectées au sol (par contact tenons haut/bas) restent statiques.
 *  - Les briques libérées (explosion ou perte de support) deviennent des corps rigides :
 *    gravité, rebonds, frottements, rotation, et empilement sur les débris déjà posés.
 *  - Le monde est transitoire : `reset()` remet la construction intacte (bouton "Restaurer").
 */

const G = 32;
const HP = Math.PI / 2;

export interface Body {
  id: string;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  vel: THREE.Vector3;
  ang: THREE.Vector3;
  half: THREE.Vector3;
  sleeping: boolean;
  calm: number;
}

const _hw = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _dq = new THREE.Quaternion();
const _qt = new THREE.Quaternion();
const _e = new THREE.Euler();

class PhysicsWorld {
  bodies = new Map<string, Body>();
  version = 0;
  bricks: Brick[] = [];
  onImpact: ((v: number) => void) | null = null;
  onBreak: ((n: number) => void) | null = null;
  private byId = new Map<string, Brick>();
  private staticIds = new Set<string>();
  private cols = new Map<string, number[]>();
  private awake = 0;
  private impactBudget = 0;

  get active(): boolean {
    return this.bodies.size > 0;
  }

  setBricks(bricks: Brick[]) {
    this.bricks = bricks;
    this.byId = new Map(bricks.map((b) => [b.id, b]));
    this.reset();
  }

  clear() {
    this.bricks = [];
    this.byId.clear();
    this.reset();
  }

  /** Remet tout intact */
  reset() {
    this.bodies.clear();
    this.awake = 0;
    this.staticIds = new Set(this.bricks.map((b) => b.id));
    this.rebuildCols();
    this.version++;
  }

  // ------------------------------------------------------------------ support / colonnes
  private addCol(x0: number, x1: number, z0: number, z1: number, yA: number, yB: number) {
    for (let x = Math.floor(x0 + 1e-4); x < Math.ceil(x1 - 1e-4); x++) {
      for (let z = Math.floor(z0 + 1e-4); z < Math.ceil(z1 - 1e-4); z++) {
        const k = `${x},${z}`;
        let a = this.cols.get(k);
        if (!a) {
          a = [];
          this.cols.set(k, a);
        }
        a.push(yA, yB);
      }
    }
  }

  private rebuildCols() {
    this.cols.clear();
    for (const id of this.staticIds) {
      const c = cellBounds(this.byId.get(id)!);
      this.addCol(c.x0, c.x1, c.z0, c.z1, c.y0 * PLATE_H, c.y1 * PLATE_H);
    }
    for (const b of this.bodies.values()) {
      if (!b.sleeping) continue;
      this.worldHalf(b, _hw);
      this.addCol(b.pos.x - _hw.x, b.pos.x + _hw.x, b.pos.z - _hw.z, b.pos.z + _hw.z, b.pos.y - _hw.y, b.pos.y + _hw.y);
    }
  }

  private heightAt(x0: number, x1: number, z0: number, z1: number, minY: number): number {
    let best = 0;
    for (let x = Math.floor(x0); x <= Math.floor(x1 - 1e-4); x++) {
      for (let z = Math.floor(z0); z <= Math.floor(z1 - 1e-4); z++) {
        const a = this.cols.get(`${x},${z}`);
        if (!a) continue;
        for (let i = 0; i < a.length; i += 2) {
          const top = a[i + 1];
          if (top <= minY + 0.45 && top > best) best = top;
        }
      }
    }
    return best;
  }

  private supported(): Set<string> {
    const bottom = new Map<string, string>();
    const top = new Map<string, string>();
    const queue: string[] = [];
    const ok = new Set<string>();
    for (const id of this.staticIds) {
      const c = cellBounds(this.byId.get(id)!);
      for (let x = c.x0; x < c.x1; x++) {
        for (let z = c.z0; z < c.z1; z++) {
          bottom.set(`${x},${z},${c.y0}`, id);
          top.set(`${x},${z},${c.y1}`, id);
        }
      }
      if (c.y0 === 0) {
        ok.add(id);
        queue.push(id);
      }
    }
    while (queue.length) {
      const id = queue.pop()!;
      const c = cellBounds(this.byId.get(id)!);
      for (let x = c.x0; x < c.x1; x++) {
        for (let z = c.z0; z < c.z1; z++) {
          const up = bottom.get(`${x},${z},${c.y1}`);
          if (up && !ok.has(up)) {
            ok.add(up);
            queue.push(up);
          }
          const down = top.get(`${x},${z},${c.y0}`);
          if (down && !ok.has(down)) {
            ok.add(down);
            queue.push(down);
          }
        }
      }
    }
    return ok;
  }

  private worldHalf(b: Body, out: THREE.Vector3) {
    const { x, y, z, w } = b.quat;
    const hx = b.half.x,
      hy = b.half.y,
      hz = b.half.z;
    const m00 = 1 - 2 * (y * y + z * z),
      m01 = 2 * (x * y - z * w),
      m02 = 2 * (x * z + y * w);
    const m10 = 2 * (x * y + z * w),
      m11 = 1 - 2 * (x * x + z * z),
      m12 = 2 * (y * z - x * w);
    const m20 = 2 * (x * z - y * w),
      m21 = 2 * (y * z + x * w),
      m22 = 1 - 2 * (x * x + y * y);
    out.set(
      Math.abs(m00) * hx + Math.abs(m01) * hy + Math.abs(m02) * hz,
      Math.abs(m10) * hx + Math.abs(m11) * hy + Math.abs(m12) * hz,
      Math.abs(m20) * hx + Math.abs(m21) * hy + Math.abs(m22) * hz,
    );
  }

  // ------------------------------------------------------------------ actions
  private toDynamic(b: Brick, vel: THREE.Vector3, ang: THREE.Vector3) {
    const def = PIECE_MAP[b.type];
    const [fw, fd] = footprint(def, b.rotation);
    const [cx, cy, cz] = brickCenter(b);
    this.bodies.set(b.id, {
      id: b.id,
      pos: new THREE.Vector3(cx, cy, cz),
      quat: new THREE.Quaternion(),
      vel,
      ang,
      half: new THREE.Vector3(fw / 2, (def.h * PLATE_H) / 2, fd / 2),
      sleeping: false,
      calm: 0,
    });
    this.staticIds.delete(b.id);
    this.awake++;
  }

  private collapse(): number {
    const ok = this.supported();
    let n = 0;
    for (const id of Array.from(this.staticIds)) {
      if (ok.has(id)) continue;
      this.toDynamic(
        this.byId.get(id)!,
        new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6),
        new THREE.Vector3((Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 2.2),
      );
      n++;
    }
    return n;
  }

  /** Fait tomber les briques sans support. Retourne le nombre de briques libérées. */
  drop(): number {
    const n = this.collapse();
    if (n) {
      this.rebuildCols();
      this.onBreak?.(n);
      this.version++;
    }
    return n;
  }

  blast(px: number, py: number, pz: number, radius: number, power: number): number {
    let n = 0;
    for (const id of Array.from(this.staticIds)) {
      const b = this.byId.get(id)!;
      const [cx, cy, cz] = brickCenter(b);
      const dx = cx - px,
        dy = cy - py,
        dz = cz - pz;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > radius) continue;
      const f = 1 - d / radius;
      const inv = d > 0.01 ? 1 / d : 0;
      const dir = new THREE.Vector3(dx * inv, d > 0.01 ? dy * inv : 1, dz * inv);
      const vel = dir.multiplyScalar(power * f + 2);
      vel.y += power * 0.55 * f + 2.5;
      const ang = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(
        6 + power * f,
      );
      this.toDynamic(b, vel, ang);
      n++;
    }
    n += this.collapse();
    if (n) {
      this.rebuildCols();
      this.onBreak?.(n);
      this.version++;
    }
    return n;
  }

  centroid(): THREE.Vector3 {
    const c = new THREE.Vector3();
    if (!this.bricks.length) return c;
    for (const b of this.bricks) {
      const [x, y, z] = brickCenter(b);
      c.x += x;
      c.y += y;
      c.z += z;
    }
    return c.divideScalar(this.bricks.length);
  }

  // ------------------------------------------------------------------ simulation
  step(dtRaw: number) {
    if (this.awake <= 0) return;
    const dt = Math.min(dtRaw, 0.05);
    const n = Math.max(1, Math.ceil(dt / (1 / 100)));
    const h = dt / n;
    this.impactBudget = 6;
    for (let s = 0; s < n; s++) {
      for (const b of this.bodies.values()) {
        if (b.sleeping) continue;
        b.vel.y -= G * h;
        b.pos.addScaledVector(b.vel, h);
        const angle = b.ang.length() * h;
        if (angle > 1e-6) {
          _axis.copy(b.ang).normalize();
          _dq.setFromAxisAngle(_axis, angle);
          b.quat.premultiply(_dq).normalize();
        }
        this.worldHalf(b, _hw);
        const minY = b.pos.y - _hw.y;
        const ground = this.heightAt(b.pos.x - _hw.x, b.pos.x + _hw.x, b.pos.z - _hw.z, b.pos.z + _hw.z, minY);
        if (minY < ground) {
          b.pos.y = ground + _hw.y;
          const vy = b.vel.y;
          if (vy < -2.2 && this.impactBudget > 0) {
            this.impactBudget--;
            this.onImpact?.(-vy);
          }
          b.vel.y = vy < -1.5 ? -vy * 0.3 : 0;
          const fr = Math.pow(0.05, h);
          b.vel.x *= fr;
          b.vel.z *= fr;
          b.ang.multiplyScalar(Math.pow(0.02, h));
          this.settleTarget(b, _qt);
          b.quat.slerp(_qt, 0.2);
          const speed = b.vel.length() + b.ang.length() * 0.3;
          b.calm = speed < 0.9 ? b.calm + h : 0;
          if (b.calm > 0.3) {
            b.sleeping = true;
            b.vel.set(0, 0, 0);
            b.ang.set(0, 0, 0);
            b.quat.copy(_qt);
            this.worldHalf(b, _hw);
            b.pos.y = this.heightAt(b.pos.x - _hw.x, b.pos.x + _hw.x, b.pos.z - _hw.z, b.pos.z + _hw.z, b.pos.y - _hw.y) + _hw.y;
            this.addCol(b.pos.x - _hw.x, b.pos.x + _hw.x, b.pos.z - _hw.z, b.pos.z + _hw.z, b.pos.y - _hw.y, b.pos.y + _hw.y);
            this.awake--;
          }
        } else {
          b.calm = 0;
        }
      }
    }
    this.version++;
  }

  private settleTarget(b: Body, out: THREE.Quaternion) {
    _e.setFromQuaternion(b.quat, 'YXZ');
    _e.x = Math.round(_e.x / HP) * HP;
    _e.z = Math.round(_e.z / HP) * HP;
    out.setFromEuler(_e);
  }
}

export const world = new PhysicsWorld();
