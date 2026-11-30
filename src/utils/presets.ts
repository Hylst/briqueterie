import { PIECE_MAP, footprint } from '../constants/bricks';
import { BOARD_COLORS, COLORS } from '../constants/palette';
import type { Brick, MaterialType, Rotation } from '../types/brick';

/** Galerie de modèles de départ, construits procéduralement avec contrôle des collisions. */

const C = Object.fromEntries(COLORS.map((c) => [c.id, c.hex])) as Record<string, string>;
const BOARD = Object.fromEntries(BOARD_COLORS.map((c) => [c.id, c.hex])) as Record<string, string>;

type Kind = 'brick' | 'plate' | 'tile';
const SIZES: Record<Kind, [number, number][]> = {
  plate: [[4, 4], [4, 2], [2, 4], [2, 2], [4, 1], [1, 4], [2, 1], [1, 2], [1, 1]],
  brick: [[6, 2], [2, 6], [4, 2], [2, 4], [3, 2], [2, 3], [2, 2], [6, 1], [1, 6], [4, 1], [1, 4], [3, 1], [1, 3], [2, 1], [1, 2], [1, 1]],
  tile: [[2, 2], [4, 1], [1, 4], [2, 1], [1, 2], [1, 1]],
};
const LINE: Record<Kind, number[]> = { brick: [6, 4, 3, 2, 1], plate: [4, 2, 1], tile: [4, 2, 1] };
const LEVELS: Record<Kind, number> = { brick: 3, plate: 1, tile: 1 };

export class Builder {
  list: Brick[] = [];
  warnings: string[] = [];
  private occ = new Set<string>();
  private step = 1;

  free(x: number, y: number, z: number, fw: number, fd: number, h: number): boolean {
    for (let i = 0; i < fw; i++)
      for (let j = 0; j < fd; j++)
        for (let k = 0; k < h; k++) if (this.occ.has(`${x + i},${y + k},${z + j}`)) return false;
    return true;
  }

  add(type: string, x: number, y: number, z: number, rot: number, color: string, mat: MaterialType = 'opaque'): boolean {
    const def = PIECE_MAP[type];
    if (!def) throw new Error(`Pièce inconnue ${type}`);
    const [fw, fd] = footprint(def, rot);
    if (!this.free(x, y, z, fw, fd, def.h)) {
      this.warnings.push(`collision ${type} @ ${x},${y},${z}`);
      return false;
    }
    for (let i = 0; i < fw; i++)
      for (let j = 0; j < fd; j++) for (let k = 0; k < def.h; k++) this.occ.add(`${x + i},${y + k},${z + j}`);
    this.list.push({
      id: `b${this.step}`,
      type,
      position: [x, y, z],
      rotation: (rot % 4) as Rotation,
      color,
      materialType: mat,
      stepIndex: this.step++,
    });
    return true;
  }

  /** Remplit un rectangle [x0,x1)×[z0,z1) avec les plus grandes pièces possibles. */
  fill(
    kind: Kind,
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y: number,
    color: string,
    mat: MaterialType = 'opaque',
    skip?: (x: number, z: number) => boolean,
  ) {
    const h = LEVELS[kind];
    const ok = (x: number, z: number) => this.free(x, y, z, 1, 1, h) && !(skip && skip(x, z));
    for (let z = z0; z < z1; z++) {
      for (let x = x0; x < x1; x++) {
        if (!ok(x, z)) continue;
        for (const [fw, fd] of SIZES[kind]) {
          if (x + fw > x1 || z + fd > z1) continue;
          let fits = true;
          for (let i = 0; i < fw && fits; i++) for (let j = 0; j < fd && fits; j++) if (!ok(x + i, z + j)) fits = false;
          if (!fits) continue;
          const id = `${kind}-${Math.min(fw, fd)}x${Math.max(fw, fd)}`;
          this.add(id, x, y, z, fw >= fd ? 0 : 1, color, mat);
          break;
        }
      }
    }
  }

  /** Rangée de pièces 1xN le long d'un axe (contourne les cellules déjà occupées). */
  line(kind: Kind, x: number, z: number, axis: 'x' | 'z', len: number, y: number, color: string, mat: MaterialType = 'opaque') {
    const h = LEVELS[kind];
    let i = 0;
    while (i < len) {
      const cx = axis === 'x' ? x + i : x;
      const cz = axis === 'z' ? z + i : z;
      if (!this.free(cx, y, cz, 1, 1, h)) {
        i++;
        continue;
      }
      let run = 0;
      while (
        i + run < len &&
        this.free(axis === 'x' ? x + i + run : x, y, axis === 'z' ? z + i + run : z, 1, 1, h)
      )
        run++;
      let left = run;
      let off = i;
      while (left > 0) {
        const n = LINE[kind].find((s) => s <= left)!;
        this.add(
          `${kind}-1x${n}`,
          axis === 'x' ? x + off : x,
          y,
          axis === 'z' ? z + off : z,
          axis === 'x' ? 0 : 1,
          color,
          mat,
        );
        off += n;
        left -= n;
      }
      i += run;
    }
  }

  /** Anneau (périmètre) d'épaisseur 1 */
  ring(kind: Kind, x0: number, z0: number, x1: number, z1: number, y: number, color: string, mat: MaterialType = 'opaque') {
    this.line(kind, x0, z0, 'x', x1 - x0, y, color, mat);
    this.line(kind, x0, z1 - 1, 'x', x1 - x0, y, color, mat);
    this.line(kind, x0, z0 + 1, 'z', z1 - z0 - 2, y, color, mat);
    this.line(kind, x1 - 1, z0 + 1, 'z', z1 - z0 - 2, y, color, mat);
  }

  /** Anneau 4x4 en "moulin à vent" de 4 briques 1x3 */
  pin4(x0: number, z0: number, y: number, flip: boolean, color: string, mat: MaterialType = 'opaque') {
    if (!flip) {
      this.add('brick-1x3', x0, y, z0, 0, color, mat);
      this.add('brick-1x3', x0 + 3, y, z0, 1, color, mat);
      this.add('brick-1x3', x0 + 1, y, z0 + 3, 2, color, mat);
      this.add('brick-1x3', x0, y, z0 + 1, 3, color, mat);
    } else {
      this.add('brick-1x3', x0 + 1, y, z0, 0, color, mat);
      this.add('brick-1x3', x0 + 3, y, z0 + 1, 1, color, mat);
      this.add('brick-1x3', x0, y, z0 + 3, 2, color, mat);
      this.add('brick-1x3', x0, y, z0, 3, color, mat);
    }
  }

  /** Anneau 3x3 en "moulin à vent" de 4 briques 1x2 */
  pin3(x0: number, z0: number, y: number, flip: boolean, color: string, mat: MaterialType = 'opaque') {
    if (!flip) {
      this.add('brick-1x2', x0, y, z0, 0, color, mat);
      this.add('brick-1x2', x0 + 2, y, z0, 1, color, mat);
      this.add('brick-1x2', x0 + 1, y, z0 + 2, 2, color, mat);
      this.add('brick-1x2', x0, y, z0 + 1, 3, color, mat);
    } else {
      this.add('brick-1x2', x0 + 1, y, z0, 0, color, mat);
      this.add('brick-1x2', x0 + 2, y, z0 + 1, 1, color, mat);
      this.add('brick-1x2', x0, y, z0 + 2, 2, color, mat);
      this.add('brick-1x2', x0, y, z0, 3, color, mat);
    }
  }
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  icon: 'rocket' | 'castle' | 'car' | 'tree';
  board: { size: number; color: string };
  build: () => Builder;
}

// ------------------------------------------------------------------------------------------------
function rocket(): Builder {
  const b = new Builder();
  b.fill('plate', -4, -4, 4, 4, 0, C.ltgray);
  // Ailerons (pentes orientées vers l'extérieur)
  b.add('slope-2x2', 2, 1, -1, 1, C.red);
  b.add('slope-2x2', -4, 1, -1, 3, C.red);
  b.add('slope-2x2', -1, 1, 2, 0, C.red);
  b.add('slope-2x2', -1, 1, -4, 2, C.red);
  // Moteur
  b.pin4(-2, -2, 1, false, C.dkgray);
  b.add('brick-2x2', -1, 1, -1, 0, C.orange, 'neon');
  // Fuselage
  const courses: [number, boolean, string, MaterialType][] = [
    [4, true, C.white, 'opaque'],
    [7, false, '#2a9df4', 'glass'],
    [10, true, C.white, 'opaque'],
    [13, false, C.red, 'opaque'],
    [16, true, C.white, 'opaque'],
    [19, false, C.white, 'opaque'],
  ];
  for (const [y, flip, col, mat] of courses) {
    b.pin4(-2, -2, y, flip, col, mat);
    b.add('brick-2x2', -1, y, -1, 0, y === 7 ? C.white : col === C.red ? C.red : C.white);
  }
  // Ogive : 4 coins de toit convergents
  b.add('slope-corner-2x2', -2, 22, -2, 2, C.red);
  b.add('slope-corner-2x2', 0, 22, -2, 1, C.red);
  b.add('slope-corner-2x2', -2, 22, 0, 3, C.red);
  b.add('slope-corner-2x2', 0, 22, 0, 0, C.red);
  b.add('brick-2x2', -1, 25, -1, 0, C.red);
  for (const [x, z] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) b.add('cone-1x1', x, 28, z, 0, C.gold, 'metal');
  // Lanternes néon du pas de tir
  for (const [x, z] of [[-4, -4], [3, -4], [-4, 3], [3, 3]]) b.add('cyl-1x1', x, 1, z, 0, C.yellow, 'neon');
  return b;
}

function castle(): Builder {
  const b = new Builder();
  const stone = C.ltgray;
  const dark = C.dkgray;
  b.fill('plate', -8, -8, 7, 7, 0, dark);
  const towers: [number, number][] = [[-8, -8], [4, -8], [-8, 4], [4, 4]];

  // Porte (arche) au sud + torches
  b.add('arch-1x3', -2, 1, 6, 0, stone);
  b.add('cyl-1x1', -3, 10, 6, 0, C.orange, 'neon');
  b.add('cyl-1x1', 2, 10, 6, 0, C.orange, 'neon');

  // Tours d'angle : 5 assises, âme centrale, créneaux et flèche
  for (const [x0, z0] of towers) {
    for (let c = 0; c < 5; c++) {
      b.pin3(x0, z0, 1 + c * 3, c % 2 === 1, c === 4 ? dark : stone);
      b.add('brick-1x1', x0 + 1, 1 + c * 3, z0 + 1, 0, stone);
    }
    for (const [dx, dz] of [[0, 0], [2, 0], [0, 2], [2, 2]]) b.add('brick-1x1', x0 + dx, 16, z0 + dz, 0, dark);
    b.add('cone-1x1', x0 + 1, 16, z0 + 1, 0, C.red);
  }

  // Remparts
  for (let c = 0; c < 3; c++) {
    const y = 1 + c * 3;
    const col = c === 2 ? stone : c === 1 ? '#b4b9bd' : stone;
    b.line('brick', -5, -8, 'x', 9, y, col);
    b.line('brick', -5, 6, 'x', 9, y, col);
    b.line('brick', -8, -5, 'z', 9, y, col);
    b.line('brick', 6, -5, 'z', 9, y, col);
  }
  // Créneaux
  for (let i = 0; i < 9; i += 2) {
    b.add('brick-1x1', -5 + i, 10, -8, 0, dark);
    b.add('brick-1x1', -5 + i, 10, 6, 0, dark);
    b.add('brick-1x1', -8, 10, -5 + i, 0, dark);
    b.add('brick-1x1', 6, 10, -5 + i, 0, dark);
  }

  // Donjon central
  for (let c = 0; c < 6; c++) {
    const glass = c === 3;
    b.pin3(-1, -1, 1 + c * 3, c % 2 === 1, glass ? '#2a9df4' : C.tan, glass ? 'glass' : 'opaque');
    b.add('brick-1x1', 0, 1 + c * 3, 0, 0, C.tan);
  }
  b.fill('plate', -1, -1, 2, 2, 19, C.red);
  b.add('cone-1x1', 0, 20, 0, 0, C.red);

  // Chemin pavé, jardin
  b.fill('tile', -1, 2, 1, 6, 1, C.tan);
  for (const [x, z] of [[-6, 0], [5, 0], [-3, -6], [2, -6], [-6, 3], [5, 3]]) {
    b.add('plant-1x1', x, 1, z, 0, (x + z) % 2 === 0 ? C.green : C.lime);
  }
  // Étendard sur le donjon
  b.add('plate-1x1', 0, 23, 0, 0, C.yellow);
  return b;
}

function raceCar(): Builder {
  const b = new Builder();
  const dark = '#3a3f45';
  // Essieux (roue côté -X en rotation 0, côté +X en rotation 2)
  for (const z of [-4, 2]) {
    b.add('wheel-2x2', -2, 0, z, 0, dark);
    b.add('wheel-2x2', 0, 0, z, 2, dark);
  }
  // Châssis
  b.fill('plate', -2, -2, 2, 2, 1, dark);
  b.fill('plate', -2, -2, 2, 2, 2, dark);
  // Feux néon
  b.add('brick-1x1', -2, 3, 3, 0, C.yellow, 'neon');
  b.add('brick-1x1', 1, 3, 3, 0, C.yellow, 'neon');
  b.add('brick-1x1', -2, 3, -4, 0, C.red, 'neon');
  b.add('brick-1x1', 1, 3, -4, 0, C.red, 'neon');
  // Siège puis carrosserie
  b.add('plate-2x2', -1, 3, -1, 0, C.black);
  b.fill('brick', -2, -4, 2, 4, 3, C.red);
  // Pilote
  b.add('cyl-1x1', 0, 4, -1, 0, C.blue);
  b.add('plate-1x1', 0, 7, -1, 0, C.yellow);
  // Habitacle
  b.add('brick-1x4', -2, 6, 1, 0, '#2a9df4', 'glass');
  b.add('brick-1x2', -2, 6, -1, 1, C.red);
  b.add('brick-1x2', 1, 6, -1, 1, C.red);
  b.add('brick-1x4', -2, 6, -2, 0, C.red);
  b.add('plate-1x4', -2, 9, 1, 0, C.white);
  // Capot
  b.add('slope-2x2', -2, 6, 2, 0, C.red);
  b.add('slope-2x2', 0, 6, 2, 0, C.red);
  // Moteur arrière + aileron
  b.add('slope-2x2', -1, 6, -4, 2, C.red);
  b.add('brick-1x1', -2, 6, -4, 0, C.red);
  b.add('brick-1x1', 1, 6, -4, 0, C.red);
  b.add('brick-1x1', -2, 6, -3, 0, C.red);
  b.add('brick-1x1', 1, 6, -3, 0, C.red);
  b.add('plate-1x4', -2, 9, -4, 0, C.yellow);
  // Bande de course
  b.add('tile-1x2', -1, 9, 2, 1, C.white);
  b.add('tile-1x2', 0, 9, 2, 1, C.white);
  return b;
}

function tree(): Builder {
  const b = new Builder();
  // Chemin de sable
  b.fill('tile', 4, -8, 6, 8, 0, C.tan);
  // Mare : margelle en pierre + eau translucide
  b.ring('plate', -8, 2, -3, 7, 0, C.ltgray);
  b.fill('tile', -7, 3, -4, 6, 0, '#2a9df4', 'glass');
  // Racines + tronc
  b.add('slope-2x2', 1, 0, -1, 1, C.brown);
  b.add('slope-2x2', -3, 0, -1, 3, C.brown);
  b.add('slope-2x2', -1, 0, 1, 0, C.brown);
  b.add('slope-2x2', -1, 0, -3, 2, C.brown);
  for (const y of [0, 3, 6, 9]) b.add('brick-2x2', -1, y, -1, 0, C.brown);
  // Feuillage
  b.fill('brick', -3, -3, 3, 3, 12, C.green, 'opaque', (x, z) => (x === -3 || x === 2) && (z === -3 || z === 2));
  b.fill('brick', -2, -2, 2, 2, 15, C.lime);
  b.fill('brick', -1, -1, 1, 1, 18, C.green);
  for (const [x, z] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) b.add('cone-1x1', x, 21, z, 0, C.lime);
  // Pommes
  for (const [x, z] of [[-3, -1], [2, 0], [0, 2], [-1, -3]]) b.add('brick-1x1', x, 15, z, 0, C.red);
  // Rocher
  b.add('brick-2x2', -8, 0, -1, 0, C.ltgray);
  b.add('slope-2x2', -8, 3, -1, 0, C.dkgray);
  // Buissons et fleurs
  for (const [x, z, c] of [[-6, -5, C.green], [-5, -6, C.lime], [3, 4, C.green], [7, -4, C.green], [7, 3, C.lime], [2, 6, C.green]] as [number, number, string][])
    b.add('plant-1x1', x, 0, z, 0, c);
  for (const [x, z, c] of [[1, -6, C.pink], [2, -6, C.yellow], [3, -5, C.pink], [-5, 0, C.yellow], [-6, 1, C.pink]] as [number, number, string][]) {
    b.add('plate-1x1', x, 0, z, 0, C.green);
    b.add('plate-1x1', x, 1, z, 0, c);
  }
  return b;
}

export const PRESETS: Preset[] = [
  {
    id: 'rocket',
    name: 'Fusée spatiale',
    description: 'Fusée sur son pas de tir : ogive, hublots en verre et moteur néon.',
    icon: 'rocket',
    board: { size: 16, color: BOARD.sand },
    build: rocket,
  },
  {
    id: 'castle',
    name: 'Château fort',
    description: 'Tours, remparts crénelés, porte voûtée et donjon central.',
    icon: 'castle',
    board: { size: 16, color: BOARD.grass },
    build: castle,
  },
  {
    id: 'car',
    name: 'Voiture de course',
    description: 'Bolide à quatre roues avec phares néon, pilote et aileron.',
    icon: 'car',
    board: { size: 16, color: BOARD.road },
    build: raceCar,
  },
  {
    id: 'tree',
    name: 'Arbre & paysage',
    description: 'Grand pommier, mare, rocher, chemin et fleurs.',
    icon: 'tree',
    board: { size: 16, color: BOARD.grass },
    build: tree,
  },
];
