import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { BOARD_COLORS } from '../constants/palette';
import { PIECE_MAP } from '../constants/bricks';
import type {
  Brick,
  CameraView,
  CaptureOptions,
  EnvironmentId,
  MaterialType,
  NewBrick,
  Rotation,
  Symmetry,
  ToolId,
} from '../types/brick';
import { markPlaced } from '../utils/runtime';

const STORAGE_KEY = 'briqueterie-v1';
const HISTORY_LIMIT = 120;

/** true si aucun projet n'a jamais été sauvegardé (affiche la galerie au premier lancement) */
export const FIRST_VISIT = (() => {
  try {
    return !localStorage.getItem(STORAGE_KEY);
  } catch {
    return true;
  }
})();

// Stockage localStorage avec écriture différée (évite de sérialiser à chaque mouvement de souris)
let pending: { name: string; value: string } | null = null;
let timer: number | undefined;
const flush = () => {
  if (!pending) return;
  try {
    localStorage.setItem(pending.name, pending.value);
  } catch {
    /* quota dépassé : on ignore */
  }
  pending = null;
};
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flush);
  window.addEventListener('beforeunload', flush);
}
const debouncedStorage = {
  getItem: (name: string) => {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string) => {
    pending = { name, value };
    window.clearTimeout(timer);
    timer = window.setTimeout(flush, 350);
  },
  removeItem: (name: string) => {
    try {
      localStorage.removeItem(name);
    } catch {
      /* noop */
    }
  },
};

export interface Toast {
  id: number;
  text: string;
}

export type PhysicsCmd = 'demolish' | 'gravity' | 'restore';

export interface BuilderState {
  bricks: Brick[];
  past: Brick[][];
  future: Brick[][];
  strokeBase: Brick[] | null;
  nextId: number;
  nextStep: number;

  tool: ToolId;
  pieceId: string;
  color: string;
  finish: MaterialType;
  rotation: Rotation;
  layers: number;
  symmetry: Symmetry;

  environment: EnvironmentId;
  boardSize: number;
  boardColor: string;
  showGrid: boolean;
  ao: boolean;
  sound: boolean;

  manualStep: number | null;
  explode: number;

  cameraReq: { view: CameraView; nonce: number };
  captureReq: (CaptureOptions & { nonce: number }) | null;
  capturing: boolean;
  physicsReq: { cmd: PhysicsCmd; nonce: number } | null;
  physicsFree: number;
  modal: 'presets' | 'help' | null;
  toasts: Toast[];

  setTool: (t: ToolId) => void;
  setPiece: (id: string) => void;
  setColor: (c: string) => void;
  setFinish: (f: MaterialType) => void;
  rotate: (dir?: 1 | -1) => void;
  setRotation: (r: Rotation) => void;
  setLayers: (n: number) => void;
  toggleSym: (axis: 'x' | 'z') => void;
  cycleSym: () => void;
  setEnvironment: (e: EnvironmentId) => void;
  setBoardSize: (n: number) => void;
  setBoardColor: (hex: string) => void;
  setShowGrid: (v: boolean) => void;
  setAO: (v: boolean) => void;
  setSound: (v: boolean) => void;
  setManualStep: (n: number | null) => void;
  setExplode: (v: number) => void;

  addBricks: (items: NewBrick[]) => string[];
  removeBricks: (ids: string[]) => void;
  paintBricks: (ids: string[], color: string, finish: MaterialType) => boolean;
  beginStroke: () => void;
  endStroke: () => void;
  undo: () => boolean;
  redo: () => boolean;
  clear: () => void;
  loadBricks: (bricks: Brick[], board?: { size: number; color: string }, env?: EnvironmentId) => void;

  requestCamera: (v: CameraView) => void;
  requestCapture: (o: CaptureOptions) => void;
  endCapture: () => void;
  requestPhysics: (cmd: PhysicsCmd) => void;
  setModal: (m: 'presets' | 'help' | null) => void;
  toast: (text: string) => void;
}

let toastId = 1;

export const useBuilderStore = create<BuilderState>()(
  persist(
    (set, get) => {
      /** Applique un nouvel état de briques en gérant l'historique (sauf pendant un stroke). */
      const commit = (next: Brick[], extra: Partial<BuilderState> = {}) => {
        const s = get();
        if (s.strokeBase) set({ bricks: next, ...extra });
        else
          set({
            bricks: next,
            past: [...s.past.slice(-(HISTORY_LIMIT - 1)), s.bricks],
            future: [],
            ...extra,
          });
      };

      return {
        bricks: [],
        past: [],
        future: [],
        strokeBase: null,
        nextId: 1,
        nextStep: 1,

        tool: 'build',
        pieceId: 'brick-2x4',
        color: '#c91a09',
        finish: 'opaque',
        rotation: 0,
        layers: 1,
        symmetry: { x: false, z: false },

        environment: 'day',
        boardSize: 32,
        boardColor: BOARD_COLORS[0].hex,
        showGrid: false,
        ao: true,
        sound: true,

        manualStep: null,
        explode: 0,

        cameraReq: { view: 'iso', nonce: 0 },
        captureReq: null,
        capturing: false,
        physicsReq: null,
        physicsFree: 0,
        modal: null,
        toasts: [],

        setTool: (tool) => set(tool === 'crash' ? { tool, manualStep: null, explode: 0 } : { tool }),
        setPiece: (pieceId) => set({ pieceId, tool: 'build' }),
        setColor: (color) => set({ color }),
        setFinish: (finish) => set({ finish }),
        rotate: (dir = 1) => set({ rotation: ((get().rotation + dir + 4) % 4) as Rotation }),
        setRotation: (rotation) => set({ rotation }),
        setLayers: (n) => set({ layers: Math.max(1, Math.min(10, n)) }),
        toggleSym: (axis) => set({ symmetry: { ...get().symmetry, [axis]: !get().symmetry[axis] } }),
        cycleSym: () => {
          const { x, z } = get().symmetry;
          const next: Symmetry = !x && !z ? { x: true, z: false } : x && !z ? { x: false, z: true } : !x && z ? { x: true, z: true } : { x: false, z: false };
          set({ symmetry: next });
        },
        setEnvironment: (environment) => set({ environment }),
        setBoardSize: (boardSize) => set({ boardSize }),
        setBoardColor: (boardColor) => set({ boardColor }),
        setShowGrid: (showGrid) => set({ showGrid }),
        setAO: (ao) => set({ ao }),
        setSound: (sound) => set({ sound }),
        setManualStep: (manualStep) => set({ manualStep }),
        setExplode: (explode) => set({ explode }),

        addBricks: (items) => {
          const s = get();
          let id = s.nextId;
          let step = s.nextStep;
          const created: Brick[] = items.map((it) => ({ ...it, id: `b${id++}`, stepIndex: step++ }));
          commit(s.bricks.concat(created), { nextId: id, nextStep: step, manualStep: null });
          const ids = created.map((c) => c.id);
          markPlaced(ids);
          return ids;
        },

        removeBricks: (ids) => {
          if (!ids.length) return;
          const set_ = new Set(ids);
          const s = get();
          const next = s.bricks.filter((b) => !set_.has(b.id));
          if (next.length !== s.bricks.length) commit(next, { manualStep: null });
        },

        paintBricks: (ids, color, finish) => {
          const set_ = new Set(ids);
          const s = get();
          let changed = false;
          const next = s.bricks.map((b) => {
            if (!set_.has(b.id) || (b.color === color && b.materialType === finish)) return b;
            changed = true;
            return { ...b, color, materialType: finish };
          });
          if (changed) commit(next);
          return changed;
        },

        beginStroke: () => {
          if (!get().strokeBase) set({ strokeBase: get().bricks });
        },
        endStroke: () => {
          const s = get();
          if (!s.strokeBase) return;
          if (s.strokeBase !== s.bricks) {
            set({ strokeBase: null, past: [...s.past.slice(-(HISTORY_LIMIT - 1)), s.strokeBase], future: [] });
          } else set({ strokeBase: null });
        },

        undo: () => {
          const s = get();
          if (!s.past.length) return false;
          const prev = s.past[s.past.length - 1];
          set({ bricks: prev, past: s.past.slice(0, -1), future: [...s.future, s.bricks], manualStep: null });
          return true;
        },
        redo: () => {
          const s = get();
          if (!s.future.length) return false;
          const nxt = s.future[s.future.length - 1];
          set({ bricks: nxt, future: s.future.slice(0, -1), past: [...s.past, s.bricks], manualStep: null });
          return true;
        },

        clear: () => commit([], { nextId: 1, nextStep: 1, manualStep: null, explode: 0 }),

        loadBricks: (bricks, board, env) => {
          let maxId = 0;
          let maxStep = 0;
          for (const b of bricks) {
            const n = parseInt(b.id.replace(/\D/g, ''), 10);
            if (!Number.isNaN(n)) maxId = Math.max(maxId, n);
            maxStep = Math.max(maxStep, b.stepIndex);
          }
          commit(bricks, {
            nextId: maxId + 1,
            nextStep: maxStep + 1,
            manualStep: null,
            explode: 0,
            ...(board ? { boardSize: board.size, boardColor: board.color } : {}),
            ...(env ? { environment: env } : {}),
          });
          markPlaced(bricks.map((b) => b.id));
        },

        requestCamera: (view) => set({ cameraReq: { view, nonce: get().cameraReq.nonce + 1 } }),
        requestCapture: (o) => set({ captureReq: { ...o, nonce: Date.now() }, capturing: true }),
        endCapture: () => set({ captureReq: null, capturing: false }),
        requestPhysics: (cmd) => set({ physicsReq: { cmd, nonce: Date.now() } }),
        setModal: (modal) => set({ modal }),
        toast: (text) => {
          const id = toastId++;
          set({ toasts: [...get().toasts.slice(-3), { id, text }] });
          window.setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 2600);
        },
      };
    },
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => debouncedStorage),
      version: 1,
      partialize: (s) => ({
        bricks: s.bricks,
        nextId: s.nextId,
        nextStep: s.nextStep,
        pieceId: s.pieceId,
        color: s.color,
        finish: s.finish,
        symmetry: s.symmetry,
        environment: s.environment,
        boardSize: s.boardSize,
        boardColor: s.boardColor,
        showGrid: s.showGrid,
        ao: s.ao,
        sound: s.sound,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<BuilderState>;
        const bricks = Array.isArray(p.bricks) ? p.bricks.filter((b) => b && PIECE_MAP[b.type]) : current.bricks;
        return {
          ...current,
          ...p,
          bricks,
          pieceId: p.pieceId && PIECE_MAP[p.pieceId] ? p.pieceId : current.pieceId,
        };
      },
    },
  ),
);

// ---- Sélecteurs utilitaires ----
let visCache: { bricks: Brick[]; step: number | null; out: Brick[]; threshold: number } | null = null;

/** Briques visibles selon la "notice de montage" (curseur d'étape). */
export function getVisible(bricks: Brick[], manualStep: number | null): { list: Brick[]; threshold: number } {
  if (manualStep === null || manualStep >= bricks.length) return { list: bricks, threshold: Infinity };
  if (visCache && visCache.bricks === bricks && visCache.step === manualStep) {
    return { list: visCache.out, threshold: visCache.threshold };
  }
  const sorted = bricks.map((b) => b.stepIndex).sort((a, b) => a - b);
  const threshold = manualStep <= 0 ? -1 : sorted[manualStep - 1];
  const out = bricks.filter((b) => b.stepIndex <= threshold);
  visCache = { bricks, step: manualStep, out, threshold };
  return { list: out, threshold };
}
