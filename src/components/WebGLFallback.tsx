/**
 * Deux garde-fous pour les machines où le GPU refuse WebGL 2 :
 * - detectWebGL2() teste le contexte avant de monter la scène Three.js ;
 * - WebGLFallback affiche une explication lisible et le mode compatibilité.
 */

export function detectWebGL2(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    // Test volontairement modeste : un GPU peut refuser l'antialias ou le mode
    // haute performance tout en sachant afficher la scène en mode compatible.
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: true,
      stencil: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    });
    if (!gl) return false;
    // On relâche tout de suite le contexte de test pour ne pas consommer une slot.
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

interface WebGLFallbackProps {
  variant?: 'unsupported' | 'lost';
}

export function WebGLFallback({ variant = 'unsupported' }: WebGLFallbackProps) {
  const lost = variant === 'lost';
  const retryCompat = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('compat', '1');
    window.location.href = url.toString();
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/95 p-6 text-center text-slate-100">
      <div className="max-w-lg space-y-3">
        <h1 className="text-2xl font-extrabold">
          {lost ? 'Le rendu 3D s’est interrompu' : 'Le rendu 3D n’a pas pu démarrer'}
        </h1>
        <p className="text-sm opacity-80">
          {lost
            ? 'Le navigateur a perdu le contexte graphique. Vos briques sont sauvegardées localement.'
            : 'Le navigateur a refusé de créer un contexte WebGL 2, la technologie qui affiche la scène 3D. Le jeu n’est pas cassé : c’est le GPU ou le pilote qui bloque le rendu.'}
        </p>
        {!lost && (
          <ul className="mx-auto max-w-md list-disc space-y-1 pl-5 text-left text-xs opacity-75">
            <li>Activez « Utiliser l’accélération graphique » dans les réglages de Chrome, puis relancez le navigateur.</li>
            <li>Mettez le pilote de la carte graphique à jour, ou essayez un autre navigateur.</li>
            <li>Le mode compatibilité baisse les exigences et suffit souvent à débloquer Chrome.</li>
          </ul>
        )}
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <button className="rounded-lg bg-amber-500 px-4 py-2 font-bold text-slate-900" onClick={retryCompat}>
            Essayer le mode compatibilité
          </button>
          <button className="rounded-lg bg-slate-700 px-4 py-2 font-bold text-white" onClick={() => window.location.reload()}>
            Recharger
          </button>
        </div>
        <p className="text-[0.65rem] opacity-50">
          Adresse de secours : <code>?compat=1</code>
        </p>
      </div>
    </div>
  );
}
