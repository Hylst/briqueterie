import type { EnvironmentId, MaterialType } from '../types/brick';

export interface ColorDef {
  id: string;
  name: string;
  hex: string;
}

/** 16 couleurs LEGO iconiques */
export const COLORS: ColorDef[] = [
  { id: 'red', name: 'Rouge', hex: '#c91a09' },
  { id: 'blue', name: 'Bleu', hex: '#0055bf' },
  { id: 'yellow', name: 'Jaune', hex: '#f2cd37' },
  { id: 'green', name: 'Vert', hex: '#237841' },
  { id: 'lime', name: 'Vert lime', hex: '#a6d40f' },
  { id: 'orange', name: 'Orange', hex: '#fe8a18' },
  { id: 'white', name: 'Blanc', hex: '#f2f3f2' },
  { id: 'black', name: 'Noir', hex: '#1f2327' },
  { id: 'ltgray', name: 'Gris clair', hex: '#a0a5a9' },
  { id: 'dkgray', name: 'Gris foncé', hex: '#6c6e68' },
  { id: 'tan', name: 'Beige', hex: '#e4cd9e' },
  { id: 'brown', name: 'Marron', hex: '#6b4423' },
  { id: 'pink', name: 'Rose', hex: '#ff8fbf' },
  { id: 'purple', name: 'Violet', hex: '#7a3fb5' },
  { id: 'turquoise', name: 'Turquoise', hex: '#00a3a8' },
  { id: 'gold', name: 'Doré', hex: '#d4a62a' },
];

export const colorName = (hex: string): string =>
  COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase())?.name ?? hex;

export const FINISHES: { id: MaterialType; label: string; desc: string }[] = [
  { id: 'opaque', label: 'Opaque', desc: 'Plastique ABS brillant' },
  { id: 'glass', label: 'Verre', desc: 'Translucide (vitres, eau, phares)' },
  { id: 'metal', label: 'Métal', desc: 'Or, argent, chrome' },
  { id: 'neon', label: 'Néon', desc: 'Lumineux — brille en mode Nuit' },
];

export const BOARD_SIZES = [16, 32, 48] as const;

export const BOARD_COLORS: { id: string; name: string; hex: string }[] = [
  { id: 'grass', name: 'Vert prairie', hex: '#4a9a2e' },
  { id: 'road', name: 'Gris route', hex: '#6a6e75' },
  { id: 'ocean', name: 'Bleu océan', hex: '#1f74c0' },
  { id: 'sand', name: 'Sable', hex: '#d8c18a' },
];

export interface EnvConfig {
  id: EnvironmentId;
  label: string;
  desc: string;
  bgTop: string;
  bgBottom: string;
  envIntensity: number;
  neonIntensity: number;
  glassGlow: number;
  tint: string;
  shadowOpacity: number;
}

export const ENVIRONMENTS: Record<EnvironmentId, EnvConfig> = {
  day: {
    id: 'day',
    label: 'Studio Jour',
    desc: 'Fond clair, lumière naturelle, ombres douces',
    bgTop: '#f4f8fd',
    bgBottom: '#c3d3e6',
    envIntensity: 0.55,
    neonIntensity: 0.6,
    glassGlow: 0,
    tint: '#ffffff',
    shadowOpacity: 0.22,
  },
  night: {
    id: 'night',
    label: 'Atelier Nuit',
    desc: 'Ambiance sombre, néons et verres lumineux',
    bgTop: '#070a18',
    bgBottom: '#1a2147',
    envIntensity: 0.22,
    neonIntensity: 1.7,
    glassGlow: 0.35,
    tint: '#ffffff',
    shadowOpacity: 0.5,
  },
  blueprint: {
    id: 'blueprint',
    label: 'Blueprint',
    desc: "Plan d'architecte bleu, grille blanche",
    bgTop: '#1b56b0',
    bgBottom: '#0d2f6b',
    envIntensity: 0.45,
    neonIntensity: 0.9,
    glassGlow: 0.1,
    tint: '#cfe3ff',
    shadowOpacity: 0.25,
  },
};
