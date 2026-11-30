import { PIECE_MAP } from '../constants/bricks';
import { useBuilderStore } from '../store/useBuilderStore';
import type { Brick, EnvironmentId, MaterialType, ProjectFile, Rotation } from '../types/brick';

const FINISHES: MaterialType[] = ['opaque', 'glass', 'metal', 'neon'];
const ENVS: EnvironmentId[] = ['day', 'night', 'blueprint'];

/** Export du projet en fichier .json */
export function exportProject() {
  const s = useBuilderStore.getState();
  const data: ProjectFile = {
    format: 'briqueterie',
    version: 1,
    board: { size: s.boardSize, color: s.boardColor },
    environment: s.environment,
    bricks: s.bricks,
  };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `briqueterie-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  s.toast(`Projet exporté · ${s.bricks.length} pièces`);
}

/** Import et validation d'un fichier .json */
export async function importProject(file: File): Promise<number> {
  const text = await file.text();
  const raw = JSON.parse(text) as Partial<ProjectFile>;
  if (!raw || !Array.isArray(raw.bricks)) throw new Error('Fichier invalide');
  const out: Brick[] = [];
  let step = 1;
  raw.bricks.forEach((b, i) => {
    if (!b || !PIECE_MAP[b.type]) return;
    const p = b.position;
    if (!Array.isArray(p) || p.length !== 3 || p.some((v) => !Number.isInteger(v))) return;
    out.push({
      id: typeof b.id === 'string' ? b.id : `b${i + 1}`,
      type: b.type,
      position: [p[0], p[1], p[2]],
      rotation: ((((b.rotation ?? 0) % 4) + 4) % 4) as Rotation,
      color: typeof b.color === 'string' ? b.color : '#c91a09',
      materialType: FINISHES.includes(b.materialType) ? b.materialType : 'opaque',
      stepIndex: Number.isFinite(b.stepIndex) ? b.stepIndex : step,
    });
    step++;
  });
  if (!out.length && raw.bricks.length) throw new Error('Aucune pièce valide');
  const board =
    raw.board && [16, 32, 48].includes(raw.board.size)
      ? { size: raw.board.size, color: typeof raw.board.color === 'string' ? raw.board.color : '#4a9a2e' }
      : undefined;
  const env = raw.environment && ENVS.includes(raw.environment) ? raw.environment : undefined;
  // IDs uniques
  const seen = new Set<string>();
  out.forEach((b, i) => {
    if (seen.has(b.id)) b.id = `b${100000 + i}`;
    seen.add(b.id);
  });
  useBuilderStore.getState().loadBricks(out, board, env);
  return out.length;
}
