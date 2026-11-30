import { Component, useEffect, type ReactNode } from 'react';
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
      return (
        <div className="flex h-full w-full items-center justify-center p-6 text-center text-slate-200">
          <div className="max-w-md space-y-3">
            <h1 className="text-2xl font-extrabold">La Briqueterie ne peut pas démarrer</h1>
            <p className="text-sm opacity-80">
              Le rendu 3D (WebGL) a rencontré une erreur. Vérifiez que l'accélération matérielle est activée dans votre navigateur.
            </p>
            <code className="block rounded-lg bg-black/40 p-2 text-xs">{this.state.error}</code>
            <button className="rounded-lg bg-red-600 px-4 py-2 font-bold text-white" onClick={() => location.reload()}>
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
  useShortcuts();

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
    </div>
  );
}
