import { useEffect } from 'react';
import { useBuilderStore } from '../store/useBuilderStore';
import { audio } from './audioEngine';
import { keys } from './runtime';

/** Raccourcis clavier globaux. */
export function useShortcuts() {
  useEffect(() => {
    const isTyping = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      if (!el) return false;
      if (el.tagName === 'TEXTAREA' || el.isContentEditable) return true;
      return el.tagName === 'INPUT' && (el as HTMLInputElement).type !== 'range' && (el as HTMLInputElement).type !== 'checkbox';
    };

    const down = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      audio.init();
      const s = useBuilderStore.getState();
      const k = e.key.toLowerCase();

      if (e.code === 'Space') {
        keys.space = true;
        if ((e.target as HTMLElement)?.tagName !== 'BUTTON') e.preventDefault();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        if (e.shiftKey ? s.redo() : s.undo()) (e.shiftKey ? audio.redo : audio.undo).call(audio);
        else s.toast(e.shiftKey ? 'Rien à rétablir' : 'Rien à annuler');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault();
        if (s.redo()) audio.redo();
        else s.toast('Rien à rétablir');
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      switch (k) {
        case 'b':
          s.setTool('build');
          break;
        case 'p':
          s.setTool('paint');
          break;
        case 'i':
          s.setTool('pick');
          break;
        case 'e':
          s.setTool('erase');
          break;
        case 'v':
          s.setTool('orbit');
          break;
        case 'c':
          s.setTool('crash');
          break;
        case 'm':
          s.cycleSym();
          audio.ui();
          break;
        case 'r':
          s.rotate(e.shiftKey ? -1 : 1);
          audio.ui();
          break;
        case 'f':
          s.requestCamera('frame');
          break;
        case 'g':
          s.setShowGrid(!s.showGrid);
          break;
        case '1':
          s.requestCamera('front');
          break;
        case '2':
          s.requestCamera('top');
          break;
        case '3':
          s.requestCamera('side');
          break;
        case '4':
          s.requestCamera('iso');
          break;
        case '[':
          s.setLayers(s.layers - 1);
          break;
        case ']':
          s.setLayers(s.layers + 1);
          break;
        case '?':
        case 'h':
          s.setModal(s.modal === 'help' ? null : 'help');
          break;
        case 'escape':
          if (s.modal) s.setModal(null);
          else s.setTool('build');
          break;
        default:
          return;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') keys.space = false;
    };
    const blur = () => {
      keys.space = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);
}
