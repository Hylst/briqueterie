import { Component, useEffect, useState, type ReactNode } from 'react';
import HUD from './components/HUD';
import Workspace from './components/Workspace';
import { ENVIRONMENTS } from './constants/palette';
import { FIRST_VISIT, useBuilderStore } from './store/useBuilderStore';
import { audio } from './utils/audioEngine';
import { useShortcuts } from './utils/useShortcuts';

class Boundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: Error) {
    return { error: e.message };
  }
  render() {
    if (this.state.error) {
      const webgl = /webgl/i.test(this.state.error);
      const retryCompat = () => {
        const url = new URL(window.location.href);
        url.searchParams.set('compat', '1');
        window.location.href = url.toString();
      };
      return (
        <div className="flex h-full w-full items-center justify-center overflow-y-auto p-6 text-center text-slate-200">
          <div className="max-w-lg space-y-3">
            <h1 className="text-2xl font-extrabold">
              {webgl ? 'Le rendu 3D n’a pas pu démarrer' : 'La Briqueterie ne peut pas démarrer'}
            </h1>
            {webgl ? (
              <>
                <p className="text-sm opacity-80">
                  Le navigateur a refusé de créer un contexte WebGL 2, la technologie qui affiche la scène 3D.
                  Le jeu n’est pas cassé : c’est le GPU ou le pilote qui bloque le rendu.
                </p>
                <ul className="mx-auto max-w-md list-disc space-y-1 pl-5 text-left text-xs opacity-75">
                  <li>Activez « Utiliser l’accélération graphique » dans les réglages de Chrome, puis relancez le navigateur.</li>
                  <li>Mettez le pilote de la carte graphique à jour, ou essayez un autre navigateur.</li>
                  <li>Le mode compatibilité baisse les exigences et suffit souvent à débloquer Chrome.</li>
                </ul>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <button className="rounded-lg bg-amber-500 px-4 py-2 font-bold text-slate-900" onClick={retryCompat}>
                    Essayer le mode compatibilité
                  </button>
                  <button className="rounded-lg bg-slate-700 px-4 py-2 font-bold text-white" onClick={() => location.reload()}>
                    Recharger
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm opacity-80">Une erreur inattendue a interrompu le rendu.</p>
                <code className="block rounded-lg bg-black/40 p-2 text-left text-xs">{this.state.error}</code>
                <button className="rounded-lg bg-red-600 px-4 py-2 font-bold text-white" onClick={() => location.reload()}>
                  Recharger
                </button>
              </>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const env = useBuilderStore((s) => s.environment);
  const sound = useBuilderStore((s) => s.sound);
  const [webglLost, setWebglLost] = useState(false);
  useShortcuts();

  useEffect(() => {
    const onLost = () => setWebglLost(true);
    window.addEventListener('briqueterie:webgl-lost', onLost);
    return () => window.removeEventListener('briqueterie:webgl-lost', onLost);
  }, []);

  useEffect(() => {
    audio.setEnabled(sound);
  }, [sound]);

  useEffect(() => {
    // Les navigateurs exigent un geste utilisateur avant de démarrer l'audio.
    const unlock = () => audio.init();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    if (FIRST_VISIT && useBuilderStore.getState().bricks.length === 0) useBuilderStore.getState().setModal('presets');
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  return (
    <div
      data-theme={env}
      className="relative h-full w-full overflow-hidden"
      style={{ background: ENVIRONMENTS[env].bgBottom }}
    >
      <Boundary>
        <Workspace />
      </Boundary>
      <HUD />
      {webglLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-6 text-center text-slate-100">
          <div className="max-w-md space-y-3">
            <h2 className="text-xl font-extrabold">Le rendu 3D s’est interrompu</h2>
            <p className="text-sm opacity-80">
              Le navigateur a perdu le contexte graphique. Vos briques sont sauvegardées localement.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                className="rounded-lg bg-amber-500 px-4 py-2 font-bold text-slate-900"
                onClick={() => {
                  const url = new URL(window.location.href);
                  url.searchParams.set('compat', '1');
                  window.location.href = url.toString();
                }}
              >
                Recharger en mode compatibilité
              </button>
              <button
                className="rounded-lg bg-slate-700 px-4 py-2 font-bold text-white"
                onClick={() => window.location.reload()}
              >
                Recharger
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
