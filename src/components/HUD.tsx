import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowDownToLine,
  Bomb,
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Download,
  Eraser,
  FlipHorizontal2,
  Gem,
  GlassWater,
  Grid3x3,
  Hammer,
  LayoutGrid,
  Maximize,
  Minus,
  Moon,
  Orbit,
  Paintbrush,
  Palette,
  Pause,
  PencilRuler,
  Pipette,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Settings2,
  Sun,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { CATEGORIES, PIECES, PIECE_MAP } from '../constants/bricks';
import { BOARD_COLORS, BOARD_SIZES, COLORS, ENVIRONMENTS, FINISHES, colorName } from '../constants/palette';
import { getVisible, useBuilderStore } from '../store/useBuilderStore';
import type { EnvironmentId, MaterialType, PieceCategory, ToolId } from '../types/brick';
import { audio } from '../utils/audioEngine';
import { cn } from '../utils/cn';
import { modelDimensions } from '../utils/grid';
import { exportProject, importProject } from '../utils/project';
import { pieceThumb } from '../utils/thumbnails';
import { HelpModal, PresetModal } from './hud/Modals';
import { IconBtn, Kbd, Logo, Slider, Tip } from './hud/ui';

const s = () => useBuilderStore.getState();

// ------------------------------------------------------------------------------------------------
// Barre supérieure
// ------------------------------------------------------------------------------------------------
const TOOLS: { id: ToolId; label: string; kbd: string; icon: LucideIcon }[] = [
  { id: 'build', label: 'Construire', kbd: 'B', icon: Hammer },
  { id: 'paint', label: 'Pinceau', kbd: 'P', icon: Paintbrush },
  { id: 'pick', label: 'Pipette', kbd: 'I', icon: Pipette },
  { id: 'erase', label: 'Gomme (ou clic droit / Alt+clic)', kbd: 'E', icon: Eraser },
  { id: 'orbit', label: 'Orbite caméra', kbd: 'V', icon: Orbit },
];

function Popover({
  open,
  onClose,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 z-40" onMouseDown={onClose} />
      <div className={cn('glass-strong pop-in absolute top-full z-50 mt-2 rounded-2xl p-3.5', className)}>{children}</div>
    </>
  );
}

function CapturePopover() {
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState<1 | 2 | 4>(2);
  const [transparent, setTransparent] = useState(false);
  const count = useBuilderStore((st) => st.bricks.length);
  return (
    <div className="relative">
      <IconBtn icon={Camera} label="Capture d'écran HD" onClick={() => setOpen(!open)} active={open} />
      <Popover open={open} onClose={() => setOpen(false)} className="left-0 w-64">
        <div className="section-title mb-2">Capture haute résolution</div>
        <div className="mb-3 flex gap-1.5">
          {([1, 2, 4] as const).map((v) => (
            <button key={v} className="btn flex-1" data-active={scale === v} onClick={() => setScale(v)}>
              {v}×
            </button>
          ))}
        </div>
        <div className="mb-3 flex gap-1.5">
          <button className="btn flex-1" data-active={!transparent} onClick={() => setTransparent(false)}>
            Avec décor
          </button>
          <button className="btn flex-1" data-active={transparent} onClick={() => setTransparent(true)}>
            PNG transparent
          </button>
        </div>
        <button
          className="btn btn-primary w-full"
          disabled={!count}
          onClick={() => {
            audio.init();
            setOpen(false);
            s().requestCapture({ scale, transparent });
          }}
        >
          <Camera size={16} /> Capturer
        </button>
        <p className="fg-muted mt-2 text-[11.5px] leading-snug">
          Sans interface ni aides visuelles. {transparent ? 'Fond et plateau retirés, ombres conservées.' : 'Rendu avec ambiance et plateau.'}
        </p>
      </Popover>
    </div>
  );
}

function SettingsPopover() {
  const [open, setOpen] = useState(false);
  const size = useBuilderStore((st) => st.boardSize);
  const bcolor = useBuilderStore((st) => st.boardColor);
  const grid = useBuilderStore((st) => st.showGrid);
  const ao = useBuilderStore((st) => st.ao);
  const sound = useBuilderStore((st) => st.sound);
  const Row = ({ icon: Icon, label, on, onClick }: { icon: LucideIcon; label: string; on: boolean; onClick: () => void }) => (
    <button className="btn w-full justify-between" onClick={onClick} data-active={on}>
      <span className="flex items-center gap-2">
        <Icon size={15} /> {label}
      </span>
      <span className="text-[11px] font-extrabold opacity-80">{on ? 'ON' : 'OFF'}</span>
    </button>
  );
  return (
    <div className="relative">
      <IconBtn icon={Settings2} label="Plateau & réglages" onClick={() => setOpen(!open)} active={open} />
      <Popover open={open} onClose={() => setOpen(false)} className="right-0 w-72">
        <div className="section-title mb-2">Taille du plateau</div>
        <div className="mb-3 flex gap-1.5">
          {BOARD_SIZES.map((n) => (
            <button key={n} className="btn flex-1" data-active={size === n} onClick={() => s().setBoardSize(n)}>
              {n}×{n}
            </button>
          ))}
        </div>
        <div className="section-title mb-2">Couleur du plateau</div>
        <div className="mb-3 grid grid-cols-2 gap-1.5">
          {BOARD_COLORS.map((c) => (
            <button key={c.id} className="btn justify-start" data-active={bcolor === c.hex} onClick={() => s().setBoardColor(c.hex)}>
              <span className="h-4 w-4 rounded-md border border-white/60" style={{ background: c.hex }} />
              <span className="text-[11.5px]">{c.name}</span>
            </button>
          ))}
        </div>
        <div className="section-title mb-2">Affichage</div>
        <div className="flex flex-col gap-1.5">
          <Row icon={Grid3x3} label="Grille (G)" on={grid} onClick={() => s().setShowGrid(!grid)} />
          <Row icon={Box} label="Occlusion ambiante" on={ao} onClick={() => s().setAO(!ao)} />
          <Row
            icon={sound ? Volume2 : VolumeX}
            label="Sons"
            on={sound}
            onClick={() => {
              s().setSound(!sound);
              audio.init();
              audio.setEnabled(!sound);
              if (!sound) audio.ui();
            }}
          />
        </div>
      </Popover>
    </div>
  );
}

const ENV_ICONS: Record<EnvironmentId, LucideIcon> = { day: Sun, night: Moon, blueprint: PencilRuler };

function TopBar() {
  const tool = useBuilderStore((st) => st.tool);
  const sym = useBuilderStore((st) => st.symmetry);
  const env = useBuilderStore((st) => st.environment);
  const canUndo = useBuilderStore((st) => st.past.length > 0);
  const canRedo = useBuilderStore((st) => st.future.length > 0);
  const hasBricks = useBuilderStore((st) => st.bricks.length > 0);
  const symLabel = sym.x && sym.z ? 'X+Z' : sym.x ? 'X' : sym.z ? 'Z' : '';

  return (
    <div className="pointer-events-none flex w-full flex-wrap items-start justify-between gap-2">
      {/* Fichier */}
      <div className="glass pointer-events-auto flex items-center gap-1 p-1.5">
        <div className="flex items-center gap-2 pl-1.5 pr-2">
          <Logo size={28} />
          <span className="hidden text-[15px] font-extrabold tracking-tight md:inline">
            La <span style={{ color: 'var(--accent)' }}>Briqueterie</span>
          </span>
        </div>
        <span className="sep" />
        <IconBtn icon={LayoutGrid} label="Galerie de modèles" onClick={() => s().setModal('presets')} />
        <label className="relative">
          <Tip label="Importer un projet (.json)">
            <span className="btn cursor-pointer" role="button" aria-label="Importer un projet">
              <Upload size={17} strokeWidth={2.1} />
            </span>
          </Tip>
          <input
            type="file"
            accept="application/json,.json"
            aria-label="Importer un projet"
            className="absolute inset-0 cursor-pointer opacity-0"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                const n = await importProject(f);
                s().requestCamera('frame');
                s().toast(`Projet importé · ${n} pièces`);
                audio.init();
                audio.success();
              } catch {
                s().toast('Fichier invalide');
                audio.error();
              }
            }}
          />
        </label>
        <IconBtn icon={Download} label="Exporter le projet (.json)" onClick={exportProject} disabled={!hasBricks} />
        <CapturePopover />
        <span className="sep" />
        <IconBtn
          icon={Undo2}
          label="Annuler"
          kbd="Ctrl+Z"
          disabled={!canUndo}
          onClick={() => {
            s().undo();
            audio.undo();
          }}
        />
        <IconBtn
          icon={Redo2}
          label="Rétablir"
          kbd="Ctrl+Y"
          disabled={!canRedo}
          onClick={() => {
            s().redo();
            audio.redo();
          }}
        />
        <IconBtn
          icon={Trash2}
          label="Vider le plateau"
          disabled={!hasBricks}
          onClick={() => {
            s().clear();
            s().toast('Plateau vidé · Ctrl+Z pour annuler');
          }}
        />
      </div>

      {/* Outils */}
      <div className="glass pointer-events-auto flex items-center gap-1 p-1.5">
        {TOOLS.map((t) => (
          <IconBtn
            key={t.id}
            icon={t.icon}
            label={t.label}
            kbd={t.kbd}
            active={tool === t.id}
            onClick={() => s().setTool(t.id)}
            text={t.id === 'build' ? 'Construire' : undefined}
          />
        ))}
        <span className="sep" />
        <Tip label="Symétrie (miroir)" kbd="M">
          <button
            type="button"
            className="btn"
            data-active={!!symLabel}
            aria-label="Symétrie"
            onClick={() => {
              audio.init();
              s().cycleSym();
              audio.ui();
            }}
          >
            <FlipHorizontal2 size={17} strokeWidth={2.1} />
            {symLabel && <span className="text-[11px] font-extrabold">{symLabel}</span>}
          </button>
        </Tip>
        <IconBtn
          icon={Bomb}
          label="Crash test : gravité & démolition"
          kbd="C"
          active={tool === 'crash'}
          danger
          onClick={() => s().setTool(tool === 'crash' ? 'build' : 'crash')}
        />
      </div>

      {/* Caméra & ambiance */}
      <div className="glass pointer-events-auto flex items-center gap-1 p-1.5">
        {(
          [
            ['front', 'Face', '1'],
            ['top', 'Dessus', '2'],
            ['side', 'Côté', '3'],
            ['iso', 'Iso', '4'],
          ] as const
        ).map(([v, label, k]) => (
          <Tip key={v} label={`Vue ${label.toLowerCase()}`} kbd={k}>
            <button
              type="button"
              className="btn px-2.5"
              onClick={() => {
                audio.init();
                audio.ui();
                s().requestCamera(v);
              }}
            >
              {label}
            </button>
          </Tip>
        ))}
        <IconBtn icon={Maximize} label="Recentrer sur la création" kbd="F" onClick={() => s().requestCamera('frame')} />
        <span className="sep" />
        {(Object.keys(ENVIRONMENTS) as EnvironmentId[]).map((id) => (
          <IconBtn
            key={id}
            icon={ENV_ICONS[id]}
            label={`${ENVIRONMENTS[id].label} — ${ENVIRONMENTS[id].desc}`}
            active={env === id}
            onClick={() => s().setEnvironment(id)}
          />
        ))}
        <span className="sep" />
        <SettingsPopover />
        <IconBtn icon={CircleHelp} label="Aide & raccourcis" kbd="?" onClick={() => s().setModal('help')} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------
// Notice de montage + vue éclatée
// ------------------------------------------------------------------------------------------------
function StepPanel() {
  const total = useBuilderStore((st) => st.bricks.length);
  const bricks = useBuilderStore((st) => st.bricks);
  const manual = useBuilderStore((st) => st.manualStep);
  const explode = useBuilderStore((st) => st.explode);
  const tool = useBuilderStore((st) => st.tool);
  const [open, setOpen] = useState(true);
  const [playing, setPlaying] = useState(false);
  const value = manual ?? total;

  const current = useMemo(() => {
    if (manual === null || manual <= 0 || manual >= total) return null;
    const v = getVisible(bricks, manual);
    return v.list.find((b) => b.stepIndex === v.threshold) ?? null;
  }, [bricks, manual, total]);

  useEffect(() => {
    if (!playing) return;
    const ms = Math.max(45, Math.min(450, 6500 / Math.max(total, 1)));
    const id = window.setInterval(() => {
      const st = s();
      const next = (st.manualStep ?? 0) + 1;
      if (next >= st.bricks.length) {
        st.setManualStep(null);
        setPlaying(false);
        audio.success();
      } else {
        st.setManualStep(next);
        audio.tick(next / st.bricks.length);
      }
    }, ms);
    return () => window.clearInterval(id);
  }, [playing, total]);

  useEffect(() => {
    if (total === 0) setPlaying(false);
  }, [total]);

  if (total === 0 || tool === 'crash') return null;

  return (
    <div className="glass pointer-events-auto w-full max-w-[760px] px-3 py-2">
      <div className="flex items-center gap-2">
        <IconBtn
          icon={playing ? Pause : Play}
          label={playing ? 'Pause' : 'Lire la notice de montage (timelapse)'}
          onClick={() => {
            audio.init();
            if (playing) setPlaying(false);
            else {
              if (manual === null || manual >= total) s().setManualStep(0);
              setPlaying(true);
            }
          }}
          active={playing}
        />
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <span className="section-title">Notice de montage</span>
            <span className="truncate text-[12px] font-bold">
              {manual === null || manual >= total ? (
                <>
                  Étape {total} / {total} <span className="fg-muted font-semibold">· terminé</span>
                </>
              ) : (
                <>
                  Étape {manual} / {total}
                  {current && (
                    <span className="fg-muted font-semibold">
                      {' '}
                      · {PIECE_MAP[current.type].name} {colorName(current.color)}
                    </span>
                  )}
                </>
              )}
            </span>
          </div>
          <Slider
            ariaLabel="Étape de la notice de montage"
            min={0}
            max={total}
            value={value}
            onChange={(v) => {
              setPlaying(false);
              s().setManualStep(v >= total ? null : v);
              audio.init();
              audio.tick(v / total);
            }}
          />
        </div>
        <Tip label="Dernière étape">
          <button
            className="btn"
            disabled={manual === null}
            onClick={() => {
              setPlaying(false);
              s().setManualStep(null);
            }}
          >
            Fin
          </button>
        </Tip>
        <span className="sep hidden sm:block" />
        <button className="btn sm:hidden" aria-label="Vue éclatée" onClick={() => setOpen(!open)}>
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        <div className="hidden w-40 sm:block">
          <div className="mb-1 flex items-baseline justify-between">
            <span className="section-title">Vue éclatée</span>
            <span className="text-[12px] font-bold">{Math.round(explode * 100)}%</span>
          </div>
          <Slider ariaLabel="Vue éclatée" min={0} max={100} value={Math.round(explode * 100)} onChange={(v) => s().setExplode(v / 100)} />
        </div>
      </div>
      {open && (
        <div className="mt-2 sm:hidden">
          <div className="mb-1 flex items-baseline justify-between">
            <span className="section-title">Vue éclatée</span>
            <span className="text-[12px] font-bold">{Math.round(explode * 100)}%</span>
          </div>
          <Slider ariaLabel="Vue éclatée" min={0} max={100} value={Math.round(explode * 100)} onChange={(v) => s().setExplode(v / 100)} />
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------
// Panneau latéral : couleurs, finitions, symétrie, murs
// ------------------------------------------------------------------------------------------------
const FINISH_ICONS: Record<MaterialType, LucideIcon> = { opaque: Box, glass: GlassWater, metal: Gem, neon: Zap };

function LeftPanel() {
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 900);
  const color = useBuilderStore((st) => st.color);
  const finish = useBuilderStore((st) => st.finish);
  const sym = useBuilderStore((st) => st.symmetry);
  const layers = useBuilderStore((st) => st.layers);
  const rotation = useBuilderStore((st) => st.rotation);
  const tool = useBuilderStore((st) => st.tool);

  if (tool === 'crash') return null;
  if (!open) {
    return (
      <div className="pointer-events-auto absolute left-0 top-0">
        <IconBtn icon={Palette} label="Couleurs & finitions" side="right" onClick={() => setOpen(true)} className="glass !h-10 !w-10" />
      </div>
    );
  }

  return (
    <div className="glass scroll-thin pointer-events-auto absolute left-0 top-0 max-h-full w-[156px] overflow-y-auto p-2.5">
      <div className="mb-2 flex items-center justify-between">
        <span className="section-title">Couleur</span>
        <button className="fg-muted -mr-1 rounded-md p-0.5 hover:opacity-70" aria-label="Replier" onClick={() => setOpen(false)}>
          <ChevronUp size={15} className="-rotate-90" />
        </button>
      </div>
      <div className="grid grid-cols-4 gap-x-1.5 gap-y-2 px-0.5">
        {COLORS.map((c) => (
          <Tip key={c.id} label={c.name} side="right">
            <button
              type="button"
              className="swatch"
              aria-label={c.name}
              data-active={color === c.hex}
              style={{ background: c.hex }}
              onClick={() => {
                audio.init();
                audio.ui();
                s().setColor(c.hex);
              }}
            />
          </Tip>
        ))}
      </div>
      <div className="fg-muted mt-2 text-center text-[11.5px] font-bold">{colorName(color)}</div>

      <div className="section-title mb-1.5 mt-3.5">Finition</div>
      <div className="grid grid-cols-2 gap-1.5">
        {FINISHES.map((f) => {
          const Icon = FINISH_ICONS[f.id];
          return (
            <Tip key={f.id} label={f.desc} side="right">
              <button
                type="button"
                className="btn !h-10 w-full flex-col !gap-0.5 !px-1 text-[10.5px]"
                data-active={finish === f.id}
                onClick={() => {
                  audio.init();
                  audio.ui();
                  s().setFinish(f.id);
                }}
              >
                <Icon size={16} />
                {f.label}
              </button>
            </Tip>
          );
        })}
      </div>

      <div className="section-title mb-1.5 mt-3.5">Symétrie</div>
      <div className="grid grid-cols-2 gap-1.5">
        <Tip label="Miroir sur l'axe X (cyan)" kbd="M" side="right">
          <button className="btn w-full" data-active={sym.x} onClick={() => s().toggleSym('x')}>
            Axe X
          </button>
        </Tip>
        <Tip label="Miroir sur l'axe Z (rose)" kbd="M" side="right">
          <button className="btn w-full" data-active={sym.z} onClick={() => s().toggleSym('z')}>
            Axe Z
          </button>
        </Tip>
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-1.5">
        <div>
          <div className="section-title mb-1.5">Couches</div>
          <div className="chip flex items-center justify-between p-0.5">
            <button className="btn !h-7 !min-w-6 !px-0" aria-label="Moins de couches" onClick={() => s().setLayers(layers - 1)}>
              <Minus size={13} />
            </button>
            <span className="text-[13px] font-extrabold">{layers}</span>
            <button className="btn !h-7 !min-w-6 !px-0" aria-label="Plus de couches" onClick={() => s().setLayers(layers + 1)}>
              <Plus size={13} />
            </button>
          </div>
        </div>
        <div>
          <div className="section-title mb-1.5">Rotation</div>
          <Tip label="Pivoter la pièce (Shift+molette)" kbd="R" side="right" className="w-full">
            <button
              className="btn !h-8 w-full !px-1"
              onClick={() => {
                audio.init();
                audio.ui();
                s().rotate(1);
              }}
            >
              <RotateCw size={14} /> {rotation * 90}°
            </button>
          </Tip>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------
// Infos : compteur de pièces, dimensions, crash test, toasts
// ------------------------------------------------------------------------------------------------
function StatsPill() {
  const bricks = useBuilderStore((st) => st.bricks);
  const dims = useMemo(() => modelDimensions(bricks), [bricks]);
  return (
    <div className="glass pointer-events-none absolute bottom-0 right-0 px-3 py-2 text-right">
      <div className="text-[15px] font-extrabold leading-none">
        {bricks.length.toLocaleString('fr-FR')} <span className="fg-muted text-[12px] font-bold">pièce{bricks.length > 1 ? 's' : ''}</span>
      </div>
      <div className="mt-1 text-[12px] font-bold tabular-nums">
        {dims.w} × {dims.h.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} × {dims.d}
      </div>
      <div className="fg-muted text-[10px] font-semibold">L × H × P · tenons × briques × tenons</div>
    </div>
  );
}

function CrashPanel() {
  const free = useBuilderStore((st) => st.physicsFree);
  const total = useBuilderStore((st) => st.bricks.length);
  return (
    <div className="glass pointer-events-auto pop-in flex flex-col items-center gap-2 p-3">
      <div className="flex items-center gap-1.5">
        <button
          className="btn btn-primary !bg-[#e3000b] !text-white"
          onClick={() => {
            audio.init();
            s().requestPhysics('demolish');
          }}
        >
          <Bomb size={16} /> Démolir
        </button>
        <button
          className="btn"
          onClick={() => {
            audio.init();
            s().requestPhysics('gravity');
          }}
        >
          <ArrowDownToLine size={16} /> Gravité
        </button>
        <button
          className="btn"
          onClick={() => {
            audio.init();
            s().requestPhysics('restore');
          }}
        >
          <RotateCcw size={16} /> Restaurer
        </button>
        <button className="btn" aria-label="Quitter le crash test" onClick={() => s().setTool('build')}>
          Quitter
        </button>
      </div>
      <div className="text-[12px] font-semibold">
        <span style={{ color: '#e3000b' }} className="font-extrabold">
          {free}
        </span>{' '}
        / {total} briques libérées <span className="fg-muted">· cliquez sur la structure pour la faire exploser</span>
      </div>
    </div>
  );
}

function BottomCenter() {
  const tool = useBuilderStore((st) => st.tool);
  const pieceId = useBuilderStore((st) => st.pieceId);
  const color = useBuilderStore((st) => st.color);
  const finish = useBuilderStore((st) => st.finish);
  const rotation = useBuilderStore((st) => st.rotation);
  const empty = useBuilderStore((st) => st.bricks.length === 0);
  const explode = useBuilderStore((st) => st.explode > 0.02);
  const manual = useBuilderStore((st) => st.manualStep !== null);
  const piece = PIECE_MAP[pieceId];
  const toolLabel = TOOLS.find((t) => t.id === tool)?.label.split(' (')[0];

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 px-[170px] max-lg:px-0 max-lg:pb-[72px]">
      {tool === 'crash' ? (
        <CrashPanel />
      ) : (
        <>
          {empty && (
            <div className="glass pop-in pulse-soft px-4 py-2 text-[13px] font-bold">
              Cliquez sur le plateau pour poser votre première brique · glissez pour tracer un mur
            </div>
          )}
          {(explode || manual) && (
            <div className="glass px-3 py-1.5 text-[12px] font-bold" style={{ color: 'var(--accent)' }}>
              {explode ? 'Vue éclatée active — édition verrouillée' : 'Notice de montage — revenez à la fin pour construire'}
            </div>
          )}
          <div className="glass flex items-center gap-2.5 px-3 py-1.5 text-[12px] font-bold">
            <span className="h-3.5 w-3.5 rounded-[5px] border border-white/60" style={{ background: color }} />
            <span>
              {tool === 'build' ? piece.name : toolLabel}
              {tool === 'build' && (
                <span className="fg-muted font-semibold">
                  {' '}
                  · {colorName(color)} · {FINISHES.find((f) => f.id === finish)?.label} · {rotation * 90}°
                </span>
              )}
            </span>
            {tool === 'build' && (
              <span className="hidden items-center gap-1 sm:flex">
                <Kbd inline>R</Kbd>
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Toasts() {
  const toasts = useBuilderStore((st) => st.toasts);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-1 flex flex-col items-center gap-1.5">
      {toasts.map((t) => (
        <div key={t.id} className="glass-strong pop-in rounded-full px-4 py-2 text-[13px] font-bold">
          {t.text}
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------
// Barre inférieure : catégories + pièces avec miniatures 3D
// ------------------------------------------------------------------------------------------------
function Tray() {
  const [cat, setCat] = useState<PieceCategory>('classic');
  const pieceId = useBuilderStore((st) => st.pieceId);
  const color = useBuilderStore((st) => st.color);
  const finish = useBuilderStore((st) => st.finish);
  const tool = useBuilderStore((st) => st.tool);
  const pieces = useMemo(() => PIECES.filter((p) => p.category === cat), [cat]);
  const thumbs = useMemo(() => pieces.map((p) => pieceThumb(p.id, color, finish)), [pieces, color, finish]);

  useEffect(() => {
    const p = PIECE_MAP[pieceId];
    if (p) setCat(p.category);
  }, [pieceId]);

  if (tool === 'crash') return null;
  return (
    <div className="glass pointer-events-auto relative z-20 w-full p-2">
      <div className="scroll-thin mb-1.5 flex gap-1 overflow-x-auto pb-0.5">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            className="btn !h-8 shrink-0"
            data-active={cat === c.id}
            onClick={() => {
              audio.init();
              audio.ui();
              setCat(c.id);
            }}
          >
            {c.label}
            <span className="rounded-md bg-black/10 px-1.5 py-0.5 text-[10px]">{PIECES.filter((p) => p.category === c.id).length}</span>
          </button>
        ))}
      </div>
      <div className="scroll-thin flex gap-1.5 overflow-x-auto pb-1 pt-1">
        {pieces.map((p, i) => (
          <Tip key={p.id} label={p.name} side="top" className="shrink-0">
            <button
              type="button"
              className="piece-card"
              data-active={pieceId === p.id}
              onClick={() => {
                audio.init();
                audio.ui();
                s().setPiece(p.id);
              }}
            >
              {thumbs[i] ? (
                <img src={thumbs[i]} alt={p.name} width={56} height={56} className="h-14 w-14 object-contain" draggable={false} />
              ) : (
                <span className="flex h-14 w-14 items-center justify-center">
                  <Box />
                </span>
              )}
              <span className="max-w-full truncate">{p.label}</span>
            </button>
          </Tip>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------
export default function HUD() {
  const modal = useBuilderStore((st) => st.modal);
  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-10 flex select-none flex-col gap-2 p-2.5 sm:p-3">
        <header className="relative z-30 flex flex-col items-center gap-2">
          <TopBar />
          <StepPanel />
        </header>
        <div className="relative min-h-0 flex-1">
          <LeftPanel />
          <Toasts />
          <BottomCenter />
          <StatsPill />
        </div>
        <Tray />
      </div>
      {modal === 'presets' && <PresetModal />}
      {modal === 'help' && <HelpModal />}
    </>
  );
}
