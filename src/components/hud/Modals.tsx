import { useEffect, useMemo, type ReactNode } from 'react';
import { Castle, Car, FilePlus2, Rocket, TreePine, Upload, X, type LucideIcon } from 'lucide-react';
import { useBuilderStore } from '../../store/useBuilderStore';
import { audio } from '../../utils/audioEngine';
import { importProject } from '../../utils/project';
import { PRESETS, type Preset } from '../../utils/presets';
import { bricksThumb } from '../../utils/thumbnails';
import { Kbd, Logo } from './ui';

const ICONS: Record<Preset['icon'], LucideIcon> = { rocket: Rocket, castle: Castle, car: Car, tree: TreePine };

function Overlay({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      {children}
    </div>
  );
}

export function PresetModal() {
  const close = () => useBuilderStore.getState().setModal(null);
  const bricksCount = useBuilderStore((s) => s.bricks.length);
  const built = useMemo(
    () =>
      PRESETS.map((p) => {
        const b = p.build();
        return { preset: p, bricks: b.list, thumb: bricksThumb(p.id, b.list) };
      }),
    [],
  );

  const load = (p: Preset, bricks: ReturnType<Preset['build']>['list']) => {
    const s = useBuilderStore.getState();
    s.loadBricks(bricks.map((b) => ({ ...b })), p.board);
    s.setTool('build');
    s.requestCamera('frame');
    s.setModal(null);
    audio.init();
    audio.success();
    s.toast(`${p.name} chargée · ${bricks.length} pièces`);
  };

  return (
    <Overlay onClose={close}>
      <div className="glass-strong pop-in scroll-thin max-h-full w-full max-w-4xl overflow-y-auto rounded-3xl p-5 sm:p-7">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <Logo size={40} />
            <div>
              <h2 className="text-xl font-extrabold tracking-tight">Galerie de modèles</h2>
              <p className="fg-muted text-sm">Démarrez avec un modèle, puis modifiez-le brique par brique.</p>
            </div>
          </div>
          <button className="btn" aria-label="Fermer" onClick={close}>
            <X size={18} />
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {built.map(({ preset, bricks, thumb }) => {
            const Icon = ICONS[preset.icon];
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => load(preset, bricks)}
                className="group chip flex flex-col overflow-hidden text-left transition hover:-translate-y-1 hover:shadow-xl"
                style={{ borderRadius: 18 }}
              >
                <div
                  className="relative flex h-44 w-full items-center justify-center overflow-hidden"
                  style={{ background: 'linear-gradient(160deg, color-mix(in srgb, var(--accent) 14%, transparent), var(--chip))' }}
                >
                  {thumb ? (
                    <img src={thumb} alt={preset.name} className="h-full w-full object-contain transition duration-300 group-hover:scale-105" />
                  ) : (
                    <Icon size={64} className="fg-muted" />
                  )}
                  <span className="glass absolute left-2 top-2 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold">
                    <Icon size={13} /> {bricks.length} pièces
                  </span>
                </div>
                <div className="p-3.5">
                  <div className="text-base font-extrabold">{preset.name}</div>
                  <div className="fg-muted mt-0.5 text-[13px] leading-snug">{preset.description}</div>
                  <div className="mt-2.5 text-xs font-bold" style={{ color: 'var(--accent)' }}>
                    Charger ce modèle →
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            className="btn"
            onClick={() => {
              const s = useBuilderStore.getState();
              if (bricksCount) {
                s.clear();
                s.toast('Plateau vidé · Ctrl+Z pour annuler');
              }
              s.setModal(null);
            }}
          >
            <FilePlus2 size={16} /> Plateau vide
          </button>
          <label className="btn cursor-pointer">
            <Upload size={16} /> Importer un fichier .json
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                const s = useBuilderStore.getState();
                try {
                  const n = await importProject(f);
                  s.requestCamera('frame');
                  s.setModal(null);
                  s.toast(`Projet importé · ${n} pièces`);
                  audio.success();
                } catch {
                  s.toast('Fichier invalide');
                  audio.error();
                }
              }}
            />
          </label>
          <span className="fg-muted ml-auto text-xs">Votre travail est sauvegardé automatiquement dans le navigateur.</span>
        </div>
      </div>
    </Overlay>
  );
}

const HELP: { title: string; rows: [string[], string][] }[] = [
  {
    title: 'Outils',
    rows: [
      [['B'], 'Construire (aperçu fantôme, rouge si collision)'],
      [['P'], 'Pinceau — clic ou glisser pour recolorer'],
      [['I'], 'Pipette — copie forme, couleur, finition'],
      [['E', 'Clic droit', 'Alt+clic'], 'Gomme (maintenir pour effacer en série)'],
      [['V'], 'Orbite (utile au trackpad / tactile)'],
      [['C'], 'Crash test — gravité, démolition, explosion'],
    ],
  },
  {
    title: 'Construction',
    rows: [
      [['Clic'], 'Poser une pièce'],
      [['Glisser'], 'Tracer une rangée / un mur (pièces 1xN auto-orientées)'],
      [['R', 'Shift+molette'], 'Pivoter (Shift+R : sens inverse)'],
      [['M'], 'Symétrie : Axe X → Axe Z → X+Z → off'],
      [['[', ']'], 'Hauteur du mur (nombre de couches)'],
    ],
  },
  {
    title: 'Caméra',
    rows: [
      [['Molette'], 'Zoom'],
      [['Glisser hors construction', 'Clic milieu', 'Espace+glisser'], 'Orbite'],
      [['Clic droit hors construction'], 'Déplacer la vue'],
      [['1', '2', '3', '4'], 'Face · Dessus · Côté · Isométrique'],
      [['F'], 'Recentrer sur la création'],
      [['G'], 'Afficher / masquer la grille'],
    ],
  },
  {
    title: 'Projet',
    rows: [
      [['Ctrl+Z'], 'Annuler'],
      [['Ctrl+Shift+Z', 'Ctrl+Y'], 'Rétablir'],
      [['?'], 'Cette aide'],
      [['Tactile'], 'Toucher = poser · glisser = orbite · pincer = zoom'],
    ],
  },
];

export function HelpModal() {
  const close = () => useBuilderStore.getState().setModal(null);
  return (
    <Overlay onClose={close}>
      <div className="glass-strong pop-in scroll-thin max-h-full w-full max-w-3xl overflow-y-auto rounded-3xl p-5 sm:p-7">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-extrabold tracking-tight">Raccourcis & astuces</h2>
          <button className="btn" aria-label="Fermer" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {HELP.map((g) => (
            <div key={g.title}>
              <div className="section-title mb-2">{g.title}</div>
              <ul className="space-y-2">
                {g.rows.map(([k, d], i) => (
                  <li key={i} className="flex items-start gap-3 text-[13px]">
                    <span className="flex min-w-[96px] flex-wrap gap-1">
                      {k.map((x) => (
                        <Kbd key={x} inline>
                          {x}
                        </Kbd>
                      ))}
                    </span>
                    <span className="fg-muted leading-snug">{d}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-6 border-t border-white/10 pt-4 text-[11.5px] leading-relaxed fg-muted">
          <p>
            <strong className="text-amber-300">Création :</strong> Geoffroy Streit (Hylst), avec l'aide d'une IA.
            Graphismes générés par IA.
          </p>
          <p className="mt-1">
            Prototype 100 % vibe codé, issu de l'archive <span className="font-mono">brickstudio-3d-construction-tool-max.zip</span>.
          </p>
        </div>
      </div>
    </Overlay>
  );
}
