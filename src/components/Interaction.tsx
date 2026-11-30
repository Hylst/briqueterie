import { useEffect, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { PIECE_MAP, PLATE_H } from '../constants/bricks';
import { colorName } from '../constants/palette';
import { useBuilderStore } from '../store/useBuilderStore';
import type { Brick } from '../types/brick';
import { audio } from '../utils/audioEngine';
import {
  basePlacement,
  lineBases,
  pickScene,
  resolveCandidates,
  symmetricBricks,
  withLayers,
  type Candidate,
  type GhostItem,
  type PickResult,
} from '../utils/grid';
import type { OverlayKind } from '../utils/materials';
import { world } from '../utils/physics';
import { keys } from '../utils/runtime';
import { BrickOverlay, GhostBrick } from './Brick3D';

interface OverlayState {
  bricks: Brick[];
  kind: OverlayKind;
}

type Stroke =
  | { kind: 'build'; ax: number; az: number; base: Candidate; items: GhostItem[] }
  | { kind: 'erase' | 'paint'; lastId: string | null }
  | { kind: 'none' };

const BLAST_RADIUS = 5.5;
const BLAST_POWER = 15;

/**
 * Gère toute l'interaction souris / tactile avec la scène :
 * survol, fantôme, pose, tracé en ligne, gomme, pinceau, pipette, crash.
 * Les clics sur le plateau ou une brique sont interceptés ; ailleurs, OrbitControls prend la main.
 */
export function Interaction() {
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  const color = useBuilderStore((s) => s.color);
  const [ghost, setGhost] = useState<GhostItem[] | null>(null);
  const [overlay, setOverlay] = useState<OverlayState | null>(null);
  const [blast, setBlast] = useState<THREE.Vector3 | null>(null);
  const tool = useBuilderStore((s) => s.tool);
  const ghostKey = useRef('');
  const overlayKey = useRef('');

  useEffect(() => {
    const dom = gl.domElement;
    const host = dom.parentElement ?? dom;
    const st = () => useBuilderStore.getState();
    const ndc = new THREE.Vector2();
    const rc = new THREE.Raycaster();
    let stroke: Stroke | null = null;
    let lastPos: { clientX: number; clientY: number } | null = null;
    let lastHint = 0;
    const touches = new Set<number>();
    let tap: { x: number; y: number; t: number } | null = null;

    const setControls = (enabled: boolean) => {
      const c = get().controls as unknown as { enabled: boolean } | null;
      if (c) c.enabled = enabled;
    };

    const interactive = () => {
      const s = st();
      if (s.capturing) return false;
      if (s.explode > 0.02) return false;
      if (s.manualStep !== null && s.manualStep < s.bricks.length) return false;
      return true;
    };

    const rayAt = (e: { clientX: number; clientY: number }) => {
      const r = dom.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      rc.setFromCamera(ndc, get().camera);
      return rc.ray;
    };

    const pickAt = (e: { clientX: number; clientY: number }): PickResult | null => {
      const ray = rayAt(e);
      const s = st();
      return pickScene(
        ray.origin.x,
        ray.origin.y,
        ray.origin.z,
        ray.direction.x,
        ray.direction.y,
        ray.direction.z,
        s.bricks,
        s.boardSize / 2,
      );
    };

    const planePoint = (e: { clientX: number; clientY: number }, planeY: number) => {
      const ray = rayAt(e);
      if (Math.abs(ray.direction.y) < 1e-6) return null;
      const t = (planeY - ray.origin.y) / ray.direction.y;
      if (t < 0) return null;
      return { x: ray.origin.x + ray.direction.x * t, z: ray.origin.z + ray.direction.z * t };
    };

    const showGhost = (items: GhostItem[] | null) => {
      const key = items ? items.map((i) => `${i.type}${i.x},${i.y},${i.z},${i.rot},${i.valid ? 1 : 0}`).join(';') : '';
      if (key === ghostKey.current) return;
      ghostKey.current = key;
      setGhost(items);
    };

    const showOverlay = (bricks: Brick[] | null, kind: OverlayKind) => {
      const key = bricks ? kind + bricks.map((b) => b.id).join(',') : '';
      if (key === overlayKey.current) return;
      overlayKey.current = key;
      setOverlay(bricks ? { bricks, kind } : null);
    };

    const clearHover = () => {
      showGhost(null);
      showOverlay(null, 'erase');
      setBlast(null);
    };

    const targets = (b: Brick): Brick[] => {
      const s = st();
      return symmetricBricks(s.bricks, b, s.symmetry);
    };

    const updateHover = (e: { clientX: number; clientY: number; buttons: number }) => {
      const s = st();
      if (!interactive() || keys.space || s.tool === 'orbit' || e.buttons !== 0) {
        clearHover();
        return;
      }
      const pk = pickAt(e);
      if (!pk) {
        clearHover();
        return;
      }
      const half = s.boardSize / 2;
      if (s.tool === 'build') {
        const piece = PIECE_MAP[s.pieceId];
        const base = basePlacement(pk, piece, s.rotation, s.bricks, half);
        showGhost(resolveCandidates(withLayers([base], piece, s.layers), s.symmetry, s.bricks, half));
        showOverlay(null, 'erase');
        setBlast(null);
      } else if (s.tool === 'crash') {
        showGhost(null);
        showOverlay(null, 'erase');
        setBlast(new THREE.Vector3(pk.point.x, pk.point.y, pk.point.z));
      } else {
        showGhost(null);
        setBlast(null);
        if (pk.kind === 'brick') {
          const kind: OverlayKind = s.tool === 'erase' ? 'erase' : s.tool === 'paint' ? 'paint' : 'pick';
          showOverlay(s.tool === 'pick' ? [pk.brick!] : targets(pk.brick!), kind);
        } else showOverlay(null, 'erase');
      }
    };

    const refresh = () => {
      if (stroke) return;
      if (!lastPos) return clearHover();
      updateHover({ ...lastPos, buttons: 0 });
    };

    const eraseHit = (pk: PickResult, sk: { lastId: string | null }) => {
      if (pk.kind !== 'brick' || !pk.brick || pk.brick.id === sk.lastId) return;
      sk.lastId = pk.brick.id;
      const ids = targets(pk.brick).map((b) => b.id);
      st().removeBricks(ids);
      audio.remove();
      showOverlay(null, 'erase');
    };

    const paintHit = (pk: PickResult, sk: { lastId: string | null }) => {
      if (pk.kind !== 'brick' || !pk.brick || pk.brick.id === sk.lastId) return;
      sk.lastId = pk.brick.id;
      const s = st();
      const ids = targets(pk.brick).map((b) => b.id);
      if (s.paintBricks(ids, s.color, s.finish)) audio.paint();
    };

    const pickHit = (pk: PickResult) => {
      if (pk.kind !== 'brick' || !pk.brick) return;
      const b = pk.brick;
      useBuilderStore.setState({
        pieceId: b.type,
        color: b.color,
        finish: b.materialType,
        rotation: b.rotation,
        tool: 'build',
      });
      audio.pick();
      st().toast(`Pipette · ${PIECE_MAP[b.type].name} · ${colorName(b.color)}`);
    };

    const updateBuildGhost = (sk: Extract<Stroke, { kind: 'build' }>, ex: number, ez: number) => {
      const s = st();
      const piece = PIECE_MAP[s.pieceId];
      const { bases, moved } = lineBases(piece, s.rotation, sk.ax, sk.az, sk.base.y, ex, ez);
      const items = resolveCandidates(
        withLayers(moved ? bases : [sk.base], piece, s.layers),
        s.symmetry,
        s.bricks,
        s.boardSize / 2,
      );
      sk.items = items;
      showGhost(items);
    };

    const commitBuild = (items: GhostItem[]) => {
      const s = st();
      const valid = items.filter((i) => i.valid);
      if (!valid.length) {
        audio.error();
        s.toast('Emplacement occupé ou hors du plateau');
        return;
      }
      s.addBricks(
        valid.map((i) => ({
          type: i.type,
          position: [i.x, i.y, i.z] as [number, number, number],
          rotation: i.rot,
          color: s.color,
          materialType: s.finish,
        })),
      );
      const def = PIECE_MAP[s.pieceId];
      const size = def.w * def.d;
      if (s.symmetry.x || s.symmetry.z) audio.placeSym(size);
      else audio.place(size);
    };

    const doBlast = (pk: PickResult) => {
      const n = world.blast(pk.point.x, pk.point.y, pk.point.z, BLAST_RADIUS, BLAST_POWER);
      if (n) audio.explosion();
    };

    const hint = () => {
      const now = performance.now();
      if (now - lastHint < 2500) return;
      lastHint = now;
      const s = st();
      if (s.explode > 0.02) s.toast('Remettez la vue éclatée à 0 pour modifier la construction');
      else if (s.manualStep !== null) s.toast('Revenez à la dernière étape de la notice pour construire');
    };

    // ---------------------------------------------------------------- pointer events
    const onDownCapture = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        touches.add(e.pointerId);
        tap = touches.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
        return;
      }
      const s = st();
      let mode: 'tool' | 'erase' | null = null;
      if (e.button === 2) mode = 'erase';
      else if (e.button === 0 && !keys.space && s.tool !== 'orbit') mode = e.altKey ? 'erase' : 'tool';
      if (!mode) return;
      if (!interactive()) {
        if (e.button === 0) hint();
        return;
      }
      const pk = pickAt(e);
      if (!pk) return; // clic hors construction => OrbitControls (rotation / déplacement)
      setControls(false);
      e.preventDefault();
      lastPos = e;

      if (mode === 'erase' || s.tool === 'erase') {
        const sk = { kind: 'erase' as const, lastId: null as string | null };
        stroke = sk;
        s.beginStroke();
        eraseHit(pk, sk);
      } else if (s.tool === 'paint') {
        const sk = { kind: 'paint' as const, lastId: null as string | null };
        stroke = sk;
        s.beginStroke();
        paintHit(pk, sk);
      } else if (s.tool === 'pick') {
        stroke = { kind: 'none' };
        pickHit(pk);
      } else if (s.tool === 'crash') {
        stroke = { kind: 'none' };
        doBlast(pk);
      } else {
        const piece = PIECE_MAP[s.pieceId];
        const base = basePlacement(pk, piece, s.rotation, s.bricks, s.boardSize / 2);
        const sk: Extract<Stroke, { kind: 'build' }> = {
          kind: 'build',
          ax: pk.point.x,
          az: pk.point.z,
          base,
          items: [],
        };
        stroke = sk;
        updateBuildGhost(sk, pk.point.x, pk.point.z);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      lastPos = e;
      if (stroke) {
        if (stroke.kind === 'build') {
          const pt = planePoint(e, stroke.base.y * PLATE_H);
          if (pt) updateBuildGhost(stroke, pt.x, pt.z);
        } else if (stroke.kind === 'erase' || stroke.kind === 'paint') {
          const pk = pickAt(e);
          if (pk) (stroke.kind === 'erase' ? eraseHit : paintHit)(pk, stroke);
        }
        return;
      }
      if (e.target !== dom) {
        clearHover();
        return;
      }
      updateHover(e);
    };

    const finish = () => {
      if (!stroke) return;
      const sk = stroke;
      stroke = null;
      setControls(true);
      if (sk.kind === 'build') commitBuild(sk.items);
      else if (sk.kind === 'erase' || sk.kind === 'paint') st().endStroke();
      ghostKey.current = '';
      overlayKey.current = '';
      refresh();
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        const wasSingle = touches.size === 1;
        touches.delete(e.pointerId);
        if (wasSingle && tap && interactive()) {
          const moved = Math.hypot(e.clientX - tap.x, e.clientY - tap.y);
          if (moved < 10 && performance.now() - tap.t < 400) onTap(e);
        }
        tap = null;
        return;
      }
      finish();
    };

    const onTap = (e: PointerEvent) => {
      const s = st();
      if (s.tool === 'orbit') return;
      const pk = pickAt(e);
      if (!pk) return;
      if (s.tool === 'erase') {
        const sk = { lastId: null as string | null };
        s.beginStroke();
        eraseHit(pk, sk);
        s.endStroke();
      } else if (s.tool === 'paint') {
        const sk = { lastId: null as string | null };
        s.beginStroke();
        paintHit(pk, sk);
        s.endStroke();
      } else if (s.tool === 'pick') pickHit(pk);
      else if (s.tool === 'crash') doBlast(pk);
      else {
        const piece = PIECE_MAP[s.pieceId];
        const half = s.boardSize / 2;
        const base = basePlacement(pk, piece, s.rotation, s.bricks, half);
        commitBuild(resolveCandidates(withLayers([base], piece, s.layers), s.symmetry, s.bricks, half));
      }
    };

    const onLeave = () => {
      lastPos = null;
      if (!stroke) clearHover();
    };

    const onWheelCapture = (e: WheelEvent) => {
      if (!e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      const d = e.deltaY || e.deltaX;
      if (d !== 0) {
        st().rotate(d > 0 ? 1 : -1);
        audio.ui();
      }
    };

    const onContext = (e: Event) => e.preventDefault();

    host.addEventListener('pointerdown', onDownCapture, true);
    host.addEventListener('wheel', onWheelCapture, { capture: true, passive: false });
    host.addEventListener('contextmenu', onContext);
    host.addEventListener('pointerleave', onLeave);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', finish);

    const unsub = useBuilderStore.subscribe((s, p) => {
      if (
        s.rotation !== p.rotation ||
        s.pieceId !== p.pieceId ||
        s.layers !== p.layers ||
        s.symmetry !== p.symmetry ||
        s.tool !== p.tool ||
        s.bricks !== p.bricks ||
        s.boardSize !== p.boardSize ||
        s.explode !== p.explode ||
        s.manualStep !== p.manualStep
      )
        refresh();
    });

    return () => {
      host.removeEventListener('pointerdown', onDownCapture, true);
      host.removeEventListener('wheel', onWheelCapture, true);
      host.removeEventListener('contextmenu', onContext);
      host.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', finish);
      unsub();
      setControls(true);
    };
  }, [gl, get]);

  useEffect(() => {
    gl.domElement.style.cursor = tool === 'orbit' ? 'grab' : 'crosshair';
  }, [gl, tool]);

  return (
    <>
      {ghost &&
        ghost.slice(0, 300).map((it, i) => (
          <GhostBrick key={i} type={it.type} x={it.x} y={it.y} z={it.z} rot={it.rot} color={color} valid={it.valid} />
        ))}
      {overlay && overlay.bricks.map((b) => <BrickOverlay key={b.id} brick={b} kind={overlay.kind} />)}
      {blast && (
        <group position={blast}>
          <mesh>
            <sphereGeometry args={[BLAST_RADIUS, 28, 18]} />
            <meshBasicMaterial color="#ff7a1a" wireframe transparent opacity={0.22} depthWrite={false} />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.35, 16, 12]} />
            <meshBasicMaterial color="#ffb347" />
          </mesh>
        </group>
      )}
    </>
  );
}
