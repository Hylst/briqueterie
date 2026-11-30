import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PIECE_MAP, PLATE_H, footprint } from '../constants/bricks';
import { useBuilderStore } from '../store/useBuilderStore';
import type { Brick, MaterialType, Rotation } from '../types/brick';
import { getParts, type PartDef } from '../utils/geometry';
import { FIXED_COLORS, brickMaterial, fixedMaterial, ghostMaterial, overlayMaterial, type OverlayKind } from '../utils/materials';
import { world } from '../utils/physics';
import { popAnim } from '../utils/runtime';

/**
 * Rendu optimisé : toutes les briques d'un même (type de pièce × finition) partagent UN InstancedMesh
 * (tenons inclus dans la géométrie fusionnée) => quelques dizaines de draw calls même avec 2000+ briques.
 */

export interface RenderCtx {
  version: number;
  explode: number;
  center: THREE.Vector3;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _mA = new THREE.Matrix4();
const _m = new THREE.Matrix4();
const _c = new THREE.Color();

export function writeBrickMatrix(b: Brick, ctx: RenderCtx, out: THREE.Matrix4, now: number) {
  const def = PIECE_MAP[b.type];
  const H = def.h * PLATE_H;
  if (world.bodies.size) {
    const body = world.bodies.get(b.id);
    if (body) {
      out.compose(body.pos, body.quat, ONE);
      _mA.makeTranslation(0, -H / 2, 0);
      out.multiply(_mA);
      _mA.makeRotationY((b.rotation * Math.PI) / 2);
      out.multiply(_mA);
      return;
    }
  }
  const [fw, fd] = footprint(def, b.rotation);
  let x = b.position[0] + fw / 2;
  let y = b.position[1] * PLATE_H;
  let z = b.position[2] + fd / 2;
  const k = ctx.explode;
  if (k > 0.001) {
    x += (x - ctx.center.x) * k * 1.5;
    y += (y + H / 2 - ctx.center.y) * k * 2.6;
    z += (z - ctx.center.z) * k * 1.5;
  }
  const t0 = popAnim.get(b.id);
  if (t0 !== undefined) {
    const p = Math.min(1, (now - t0) / 240);
    y += Math.pow(1 - p, 3) * 0.7;
  }
  _q.setFromAxisAngle(Y_AXIS, (b.rotation * Math.PI) / 2);
  _p.set(x, y, z);
  out.compose(_p, _q, ONE);
}

function pow2(n: number) {
  let c = 16;
  while (c < n) c *= 2;
  return c;
}

interface PartProps {
  part: PartDef;
  finish: MaterialType;
  items: Brick[];
  ctx: RenderCtx;
}

function InstancedPart({ part, finish, items, ctx }: PartProps) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const capacity = pow2(items.length);
  const material = part.fixed ? fixedMaterial(part.fixed) : brickMaterial(finish);
  const seen = useRef(-1);
  const cast = !(finish === 'glass' && !part.fixed) && part.fixed !== 'glassPane';

  const apply = (withColor: boolean) => {
    const mesh = ref.current;
    if (!mesh) return;
    const now = performance.now();
    mesh.count = items.length;
    for (let i = 0; i < items.length; i++) {
      writeBrickMatrix(items[i], ctx, _m, now);
      mesh.setMatrixAt(i, _m);
      if (withColor && !part.fixed) {
        _c.set(items[i].color);
        mesh.setColorAt(i, _c);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };

  useLayoutEffect(() => {
    apply(true);
    seen.current = ctx.version;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, capacity]);

  useFrame(() => {
    if (seen.current !== ctx.version) {
      seen.current = ctx.version;
      apply(false);
    }
  });

  return (
    <instancedMesh
      ref={ref}
      args={[part.geometry, material, capacity]}
      frustumCulled={false}
      castShadow={cast}
      receiveShadow
    />
  );
}

interface Group {
  key: string;
  type: string;
  finish: MaterialType;
  items: Brick[];
}

export const BrickInstances = memo(function BrickInstances({ bricks }: { bricks: Brick[] }) {
  const ctx = useMemo<RenderCtx>(() => ({ version: 0, explode: 0, center: new THREE.Vector3() }), []);
  const lastWorld = useRef(-1);

  const groups = useMemo<Group[]>(() => {
    const map = new Map<string, Group>();
    for (const b of bricks) {
      const key = `${b.type}|${b.materialType}`;
      let g = map.get(key);
      if (!g) {
        g = { key, type: b.type, finish: b.materialType, items: [] };
        map.set(key, g);
      }
      g.items.push(b);
    }
    return Array.from(map.values());
  }, [bricks]);

  // Centre de la construction (pour la vue éclatée)
  useMemo(() => {
    if (!bricks.length) return;
    const box = new THREE.Box3();
    box.makeEmpty();
    for (const b of bricks) {
      const def = PIECE_MAP[b.type];
      const [fw, fd] = footprint(def, b.rotation);
      box.expandByPoint(_p.set(b.position[0], b.position[1] * PLATE_H, b.position[2]));
      box.expandByPoint(_p.set(b.position[0] + fw, (b.position[1] + def.h) * PLATE_H, b.position[2] + fd));
    }
    box.getCenter(ctx.center);
    ctx.version++;
  }, [bricks, ctx]);

  useFrame((_, dt) => {
    const target = useBuilderStore.getState().explode;
    let changed = false;
    if (Math.abs(target - ctx.explode) > 0.0008) {
      ctx.explode += (target - ctx.explode) * Math.min(1, dt * 9);
      changed = true;
    } else if (ctx.explode !== target) {
      ctx.explode = target;
      changed = true;
    }
    if (popAnim.size) {
      const now = performance.now();
      for (const [id, t] of popAnim) if (now - t > 260) popAnim.delete(id);
      changed = true;
    }
    if (world.version !== lastWorld.current) {
      lastWorld.current = world.version;
      changed = true;
    }
    if (changed) ctx.version++;
  }, -1);

  return (
    <>
      {groups.map((g) =>
        getParts(g.type).map((p) => (
          <InstancedPart key={`${g.key}|${p.key}`} part={p} finish={g.finish} items={g.items} ctx={ctx} />
        )),
      )}
    </>
  );
});

// ---------------------------------------------------------------------------------------------
// Fantôme de prévisualisation et surbrillances (non instanciés : peu d'éléments)
// ---------------------------------------------------------------------------------------------

interface GhostProps {
  type: string;
  x: number;
  y: number;
  z: number;
  rot: Rotation;
  color: string;
  valid: boolean;
}

export function GhostBrick({ type, x, y, z, rot, color, valid }: GhostProps) {
  const def = PIECE_MAP[type];
  const parts = getParts(type);
  const [fw, fd] = footprint(def, rot);
  return (
    <group position={[x + fw / 2, y * PLATE_H, z + fd / 2]} rotation={[0, (rot * Math.PI) / 2, 0]}>
      {parts.map((p) => (
        <mesh
          key={p.key}
          geometry={p.geometry}
          material={ghostMaterial(valid ? (p.fixed ? FIXED_COLORS[p.fixed] : color) : '#ff2a2a', valid)}
          renderOrder={20}
        />
      ))}
    </group>
  );
}

export function BrickOverlay({ brick, kind }: { brick: Brick; kind: OverlayKind }) {
  const def = PIECE_MAP[brick.type];
  const parts = getParts(brick.type);
  const [fw, fd] = footprint(def, brick.rotation);
  const H = def.h * PLATE_H;
  const s = 1.03;
  return (
    <group
      position={[brick.position[0] + fw / 2, brick.position[1] * PLATE_H, brick.position[2] + fd / 2]}
      rotation={[0, (brick.rotation * Math.PI) / 2, 0]}
    >
      <group position={[0, (-H * (s - 1)) / 2, 0]} scale={[s, s, s]}>
        {parts.map((p) => (
          <mesh key={p.key} geometry={p.geometry} material={overlayMaterial(kind)} renderOrder={21} />
        ))}
      </group>
    </group>
  );
}
