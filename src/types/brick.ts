/**
 * Types partagés de La Briqueterie.
 *
 * Conventions de coordonnées :
 *  - x / z : coordonnées de grille entières (1 unité = 1 tenon). L'origine (0,0) est au centre du plateau.
 *  - y     : niveau vertical ENTIER en "hauteurs de plaque" (1 plaque = 1 niveau, 1 brique = 3 niveaux).
 *            Cela garantit un empilement plaques / briques parfaitement aligné (aucune erreur d'arrondi).
 *  - position = coin minimal (x,z) de l'empreinte APRÈS rotation, y = niveau de la face inférieure.
 *  - rotation = quarts de tour autour de Y (0..3).
 */

export type MaterialType = 'opaque' | 'glass' | 'metal' | 'neon';
export type Rotation = 0 | 1 | 2 | 3;
export type ToolId = 'build' | 'paint' | 'pick' | 'erase' | 'orbit' | 'crash';
export type PieceCategory = 'classic' | 'plate' | 'tile' | 'slope' | 'special';

export type PieceShape =
  | 'box'
  | 'slope'
  | 'slopeInv'
  | 'corner'
  | 'cylinder'
  | 'cone'
  | 'arch'
  | 'window'
  | 'wheel'
  | 'plant';

/** Disposition des tenons : tous / aucun / rangée arrière (pentes) / un seul au coin haut. */
export type StudPattern = 'all' | 'none' | 'back' | 'corner';

/** Comment la rotation se transforme lors d'un miroir. */
export type MirrorKind = 'bilateral' | 'corner' | 'sideways';

export interface PieceDef {
  id: string;
  name: string;
  label: string;
  category: PieceCategory;
  shape: PieceShape;
  /** Dimension en X à la rotation 0 (en tenons) */
  w: number;
  /** Dimension en Z à la rotation 0 (en tenons) */
  d: number;
  /** Hauteur en niveaux de plaque (brique = 3, plaque = 1) */
  h: number;
  studs: StudPattern;
  mirror: MirrorKind;
  /** La pièce s'oriente automatiquement dans le sens du tracé en mode glisser-déposer */
  autoAlign: boolean;
}

export interface Brick {
  id: string;
  type: string;
  position: [number, number, number];
  rotation: Rotation;
  color: string;
  materialType: MaterialType;
  stepIndex: number;
}

export type NewBrick = Omit<Brick, 'id' | 'stepIndex'>;

export type EnvironmentId = 'day' | 'night' | 'blueprint';
export type CameraView = 'front' | 'top' | 'side' | 'iso' | 'frame';

export interface Symmetry {
  x: boolean;
  z: boolean;
}

export interface ProjectFile {
  format: 'briqueterie';
  version: 1;
  board: { size: number; color: string };
  environment: EnvironmentId;
  bricks: Brick[];
}

export interface CaptureOptions {
  scale: 1 | 2 | 4;
  transparent: boolean;
}
