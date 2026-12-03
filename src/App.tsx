import { Component, useEffect, useState, type ReactNode } from 'react';
import HUD from './components/HUD';
import Workspace from './components/Workspace';
import { WebGLFallback, detectWebGL2 } from './components/WebGLFallback';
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
      if (/webgl/i.test(this.state.error)) return <WebGLFallback />;
      return (
        <div className="absolute inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/95 p-6 text-center text-slate-200">
          <div className="max-w-lg space-y-3">
            <h1 className="text-2xl font-extrabold">La Briqueterie ne peut pas démarrer</h1>
            <p className="text-sm opacity-80">Une erreur inattendue a interrompu le rendu.</p>
            <code className="block rounded-lg bg-black/40 p-2 text-left text-xs">{this.state.error}</code>
            <button className="rounded-lg bg-red-600 px-4 py-2 font-bold text-white" onClick={() => window.location.reload()}>
              Recharger
            </button>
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
  const [webglSupported] = useState(detectWebGL2);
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
    // Sans WebGL, la galerie de modèles masquerait le message d'explication.
    if (webglSupported && FIRST_VISIT && useBuilderStore.getState().bricks.length === 0) {
      useBuilderStore.getState().setModal('presets');
    }
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [webglSupported]);

  return (
    <div
      data-theme={env}
      className="relative h-full w-full overflow-hidden"
      style={{ background: ENVIRONMENTS[env].bgBottom }}
    >
      {webglSupported ? (
        <>
          <Boundary>
            <Workspace />
          </Boundary>
          <HUD />
          {webglLost && <WebGLFallback variant="lost" />}
        </>
      ) : (
        <WebGLFallback />
      )}
    </div>
  );
}
