import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Grid } from '@react-three/drei';
import { BOARD_THICKNESS, STUD_H, STUD_R } from '../constants/bricks';
import { ENVIRONMENTS } from '../constants/palette';
import { useBuilderStore } from '../store/useBuilderStore';

/** Plateau de base avec tenons instanciés, grille, sol d'ombres et axes de symétrie. */
export function Board() {
  const size = useBuilderStore((s) => s.boardSize);
  const color = useBuilderStore((s) => s.boardColor);
  const env = useBuilderStore((s) => s.environment);
  const showGrid = useBuilderStore((s) => s.showGrid);
  const capturing = useBuilderStore((s) => s.capturing);
  const transparentCapture = useBuilderStore((s) => s.capturing && !!s.captureReq?.transparent);
  const studs = useRef<THREE.InstancedMesh>(null);
  const blueprint = env === 'blueprint';
  const half = size / 2;

  const boardGeo = useMemo(() => new RoundedBoxGeometry(size, BOARD_THICKNESS, size, 3, 0.08), [size]);
  const studGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, 16);
    g.translate(0, STUD_H / 2 - 0.01, 0);
    return g;
  }, []);

  useLayoutEffect(() => {
    const mesh = studs.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    let i = 0;
    for (let x = 0; x < size; x++) {
      for (let z = 0; z < size; z++) {
        m.makeTranslation(x + 0.5 - half, 0, z + 0.5 - half);
        mesh.setMatrixAt(i++, m);
      }
    }
    mesh.count = i;
    mesh.instanceMatrix.needsUpdate = true;
  }, [size, half]);

  const gridGeo = useMemo(() => {
    const minor: number[] = [];
    const major: number[] = [];
    for (let i = 0; i <= size; i++) {
      const p = i - half;
      const arr = i % 8 === 0 ? major : minor;
      arr.push(p, 0.012, -half, p, 0.012, half);
      arr.push(-half, 0.012, p, half, 0.012, p);
    }
    const a = new THREE.BufferGeometry();
    a.setAttribute('position', new THREE.Float32BufferAttribute(minor, 3));
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(major, 3));
    return { minor: a, major: b };
  }, [size, half]);

  const cfg = ENVIRONMENTS[env];
  const boardColor = blueprint ? '#2563c4' : color;

  return (
    <group>
      {!transparentCapture && (
        <>
          <mesh geometry={boardGeo} position={[0, -BOARD_THICKNESS / 2, 0]} receiveShadow>
            <meshPhysicalMaterial
              color={boardColor}
              roughness={0.45}
              clearcoat={0.2}
              transparent={blueprint}
              opacity={blueprint ? 0.78 : 1}
            />
          </mesh>
          <instancedMesh key={size} ref={studs} args={[studGeo, undefined, size * size]} frustumCulled={false} receiveShadow>
            <meshPhysicalMaterial
              color={boardColor}
              roughness={0.4}
              clearcoat={0.25}
              transparent={blueprint}
              opacity={blueprint ? 0.85 : 1}
            />
          </instancedMesh>
        </>
      )}

      {/* Sol récepteur d'ombres (et grille infinie en mode Blueprint) */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -BOARD_THICKNESS - 0.002, 0]} receiveShadow>
        <planeGeometry args={[600, 600]} />
        <shadowMaterial opacity={cfg.shadowOpacity} />
      </mesh>
      {blueprint && !transparentCapture && (
        <Grid
          position={[0, -BOARD_THICKNESS - 0.01, 0]}
          infiniteGrid
          cellSize={1}
          cellThickness={0.7}
          cellColor="#ffffff"
          sectionSize={8}
          sectionThickness={1.3}
          sectionColor="#ffffff"
          fadeDistance={160}
          fadeStrength={1.4}
        />
      )}

      {(showGrid || blueprint) && !capturing && (
        <>
          <lineSegments geometry={gridGeo.minor}>
            <lineBasicMaterial color="#ffffff" transparent opacity={blueprint ? 0.55 : 0.28} depthWrite={false} />
          </lineSegments>
          <lineSegments geometry={gridGeo.major}>
            <lineBasicMaterial color="#ffffff" transparent opacity={blueprint ? 0.95 : 0.55} depthWrite={false} />
          </lineSegments>
        </>
      )}
    </group>
  );
}

/** Plans de symétrie visibles (Axe X, Axe Z ou les deux). */
export function SymmetryAxes() {
  const sym = useBuilderStore((s) => s.symmetry);
  const size = useBuilderStore((s) => s.boardSize);
  const capturing = useBuilderStore((s) => s.capturing);
  const tool = useBuilderStore((s) => s.tool);
  const lines = useMemo(() => {
    const h = size / 2;
    const mk = (arr: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      return g;
    };
    return { x: mk([0, 0.03, -h, 0, 0.03, h]), z: mk([-h, 0.03, 0, h, 0.03, 0]) };
  }, [size]);
  if (capturing || tool === 'crash') return null;
  const hgt = 10;
  return (
    <group>
      {sym.x && (
        <group>
          <mesh position={[0, hgt / 2, 0]} rotation={[0, Math.PI / 2, 0]} renderOrder={5}>
            <planeGeometry args={[size, hgt]} />
            <meshBasicMaterial color="#19d3ff" transparent opacity={0.05} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <lineSegments geometry={lines.x}>
            <lineBasicMaterial color="#19d3ff" />
          </lineSegments>
        </group>
      )}
      {sym.z && (
        <group>
          <mesh position={[0, hgt / 2, 0]} renderOrder={5}>
            <planeGeometry args={[size, hgt]} />
            <meshBasicMaterial color="#ff4fd8" transparent opacity={0.05} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <lineSegments geometry={lines.z}>
            <lineBasicMaterial color="#ff4fd8" />
          </lineSegments>
        </group>
      )}
    </group>
  );
}
