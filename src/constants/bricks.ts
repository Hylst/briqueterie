import type { PieceCategory, PieceDef } from '../types/brick';

/** Hauteur d'une plaque (1 niveau). Une brique = 3 niveaux = 1.2 (ratio LEGO réel 9.6mm / 8mm). */
export const PLATE_H = 0.4;
export const BRICK_LEVELS = 3;
export const BRICK_H = PLATE_H * BRICK_LEVELS;
/** Réduction visuelle de chaque brique pour laisser un micro-espace de jointure. */
export const GAP = 0.985;
export const STUD_R = 0.3;
export const STUD_H = 0.2;
export const BOARD_THICKNESS = 0.4;
export const MAX_LEVEL = 160;

const rect = (
  category: PieceCategory,
  prefix: string,
  name: string,
  long: number,
  short: number,
  h: number,
  studs: PieceDef['studs'],
): PieceDef => ({
  id: `${prefix}-${short}x${long}`,
  name: `${name} ${short}x${long}`,
  label: `${short}x${long}`,
  category,
  shape: 'box',
  w: long,
  d: short,
  h,
  studs,
  mirror: 'bilateral',
  autoAlign: true,
});

const classic: PieceDef[] = (
  [
    [1, 1],
    [2, 1],
    [3, 1],
    [4, 1],
    [6, 1],
    [2, 2],
    [3, 2],
    [4, 2],
    [6, 2],
  ] as const
).map(([l, s]) => rect('classic', 'brick', 'Brique', l, s, 3, 'all'));

const plates: PieceDef[] = (
  [
    [1, 1],
    [2, 1],
    [4, 1],
    [2, 2],
    [4, 2],
    [4, 4],
  ] as const
).map(([l, s]) => rect('plate', 'plate', 'Plaque', l, s, 1, 'all'));

const tiles: PieceDef[] = (
  [
    [1, 1],
    [2, 1],
    [4, 1],
    [2, 2],
  ] as const
).map(([l, s]) => rect('tile', 'tile', 'Tuile lisse', l, s, 1, 'none'));

const slopes: PieceDef[] = [
  {
    id: 'slope-1x2',
    name: 'Pente 1x2',
    label: '1x2',
    category: 'slope',
    shape: 'slope',
    w: 1,
    d: 2,
    h: 3,
    studs: 'back',
    mirror: 'bilateral',
    autoAlign: false,
  },
  {
    id: 'slope-2x2',
    name: 'Pente 2x2',
    label: '2x2',
    category: 'slope',
    shape: 'slope',
    w: 2,
    d: 2,
    h: 3,
    studs: 'back',
    mirror: 'bilateral',
    autoAlign: false,
  },
  {
    id: 'slope-corner-2x2',
    name: 'Coin de toit 2x2',
    label: 'Coin 2x2',
    category: 'slope',
    shape: 'corner',
    w: 2,
    d: 2,
    h: 3,
    studs: 'corner',
    mirror: 'corner',
    autoAlign: false,
  },
  {
    id: 'slope-inv-2x2',
    name: 'Pente inversée 2x2',
    label: 'Inv. 2x2',
    category: 'slope',
    shape: 'slopeInv',
    w: 2,
    d: 2,
    h: 3,
    studs: 'all',
    mirror: 'bilateral',
    autoAlign: false,
  },
];

const special: PieceDef[] = [
  {
    id: 'cyl-1x1',
    name: 'Cylindre 1x1',
    label: 'Cylindre',
    category: 'special',
    shape: 'cylinder',
    w: 1,
    d: 1,
    h: 3,
    studs: 'all',
    mirror: 'bilateral',
    autoAlign: false,
  },
  {
    id: 'cone-1x1',
    name: 'Cône 1x1',
    label: 'Cône',
    category: 'special',
    shape: 'cone',
    w: 1,
    d: 1,
    h: 3,
    studs: 'all',
    mirror: 'bilateral',
    autoAlign: false,
  },
  {
    id: 'arch-1x3',
    name: 'Arche 1x3',
    label: 'Arche 1x3',
    category: 'special',
    shape: 'arch',
    w: 3,
    d: 1,
    h: 6,
    studs: 'all',
    mirror: 'bilateral',
    autoAlign: true,
  },
  {
    id: 'window-1x2x2',
    name: 'Fenêtre 1x2x2',
    label: 'Fenêtre',
    category: 'special',
    shape: 'window',
    w: 2,
    d: 1,
    h: 6,
    studs: 'all',
    mirror: 'bilateral',
    autoAlign: true,
  },
  {
    id: 'wheel-2x2',
    name: 'Roue + essieu 2x2',
    label: 'Roue 2x2',
    category: 'special',
    shape: 'wheel',
    w: 2,
    d: 2,
    h: 3,
    studs: 'none',
    mirror: 'sideways',
    autoAlign: false,
  },
  {
    id: 'plant-1x1',
    name: 'Feuillage 1x1',
    label: 'Plante',
    category: 'special',
    shape: 'plant',
    w: 1,
    d: 1,
    h: 5,
    studs: 'none',
    mirror: 'bilateral',
    autoAlign: false,
  },
];

export const PIECES: PieceDef[] = [...classic, ...plates, ...tiles, ...slopes, ...special];

export const PIECE_MAP: Record<string, PieceDef> = Object.fromEntries(PIECES.map((p) => [p.id, p]));

export const CATEGORIES: { id: PieceCategory; label: string }[] = [
  { id: 'classic', label: 'Classiques' },
  { id: 'plate', label: 'Plaques' },
  { id: 'tile', label: 'Tuiles lisses' },
  { id: 'slope', label: 'Toits & Pentes' },
  { id: 'special', label: 'Spéciales & Décor' },
];

/** Empreinte (X, Z) en cellules pour une rotation donnée. */
export function footprint(def: PieceDef, rot: number): [number, number] {
  return rot % 2 === 0 ? [def.w, def.d] : [def.d, def.w];
}

/** Pièces dont la forme est identique après une rotation de 180°. */
export function isSym180(def: PieceDef): boolean {
  return def.shape !== 'slope' && def.shape !== 'slopeInv' && def.shape !== 'corner' && def.shape !== 'wheel';
}
