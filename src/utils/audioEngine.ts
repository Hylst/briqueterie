/**
 * Synthétiseur procédural Web Audio API — aucun fichier audio.
 * Chaque action a sa signature sonore : clic plastique, double clic (symétrie), peinture, gomme, casse...
 */

type Wave = OscillatorType;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private last = new Map<string, number>();
  enabled = true;

  /** À appeler depuis un geste utilisateur (le navigateur bloque l'audio avant). */
  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 1.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setEnabled(v: boolean) {
    this.enabled = v;
  }

  private ready(): boolean {
    return this.enabled && !!this.ctx && !!this.master && this.ctx.state !== 'closed';
  }

  private throttle(key: string, ms: number): boolean {
    const now = performance.now();
    if (now - (this.last.get(key) ?? -1e9) < ms) return false;
    this.last.set(key, now);
    return true;
  }

  private tone(type: Wave, f0: number, f1: number, dur: number, vol: number, delay = 0, lp = 0) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = o;
    if (lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      o.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noise(dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, q = 1, delay = 0) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(30, f0), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master!);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  /** Clic plastique d'une brique qui s'emboîte. `size` = nombre de tenons (plus gros => plus grave). */
  place(size = 1) {
    if (!this.ready() || !this.throttle('place', 25)) return;
    const k = 1 / (1 + Math.log2(Math.max(1, size)) * 0.18);
    const r = 0.92 + Math.random() * 0.16;
    this.noise(0.035, 0.55, 'bandpass', 3400 * r, 1900, 2.5);
    this.tone('triangle', 640 * k * r, 190 * k, 0.085, 0.42);
    this.tone('sine', 1650 * r, 900, 0.025, 0.16);
  }

  /** Double clic (mode symétrie) */
  placeSym(size = 1) {
    if (!this.ready()) return;
    this.place(size);
    this.noise(0.03, 0.45, 'bandpass', 4200, 2300, 3, 0.075);
    this.tone('triangle', 820, 250, 0.075, 0.34, 0.075);
    this.tone('sine', 2000, 1100, 0.02, 0.13, 0.075);
  }

  remove() {
    if (!this.ready() || !this.throttle('remove', 35)) return;
    this.tone('square', 420, 110, 0.1, 0.16, 0, 1400);
    this.noise(0.06, 0.3, 'lowpass', 1800, 300, 1);
  }

  paint() {
    if (!this.ready() || !this.throttle('paint', 90)) return;
    this.noise(0.2, 0.28, 'bandpass', 1300, 4200, 1.2);
    this.tone('sine', 620 + Math.random() * 200, 1250, 0.07, 0.12, 0.02);
    this.tone('sine', 900, 1500, 0.05, 0.08, 0.1);
  }

  pick() {
    if (!this.ready()) return;
    this.tone('sine', 880, 880, 0.07, 0.2);
    this.tone('sine', 1320, 1320, 0.1, 0.2, 0.065);
  }

  ui() {
    if (!this.ready() || !this.throttle('ui', 30)) return;
    this.tone('sine', 1300, 1000, 0.03, 0.1);
  }

  tick(pos = 0.5) {
    if (!this.ready() || !this.throttle('tick', 35)) return;
    this.tone('triangle', 500 + pos * 700, 400 + pos * 500, 0.04, 0.12);
  }

  undo() {
    if (!this.ready()) return;
    this.tone('sine', 560, 330, 0.09, 0.2);
  }

  redo() {
    if (!this.ready()) return;
    this.tone('sine', 330, 560, 0.09, 0.2);
  }

  error() {
    if (!this.ready() || !this.throttle('error', 150)) return;
    this.tone('sawtooth', 170, 120, 0.14, 0.14, 0, 700);
  }

  success() {
    if (!this.ready()) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone('triangle', f, f, 0.18, 0.2, i * 0.07));
  }

  /** Bruit de casse : rafale de claquements plastiques + choc grave */
  crash(count = 20) {
    if (!this.ready() || !this.throttle('crash', 60)) return;
    const n = Math.min(14, 4 + Math.floor(count / 12));
    for (let i = 0; i < n; i++) {
      const d = Math.random() * 0.55;
      const f = 900 + Math.random() * 3400;
      this.noise(0.04 + Math.random() * 0.08, 0.5, 'bandpass', f, f * 0.55, 3 + Math.random() * 3, d);
      this.tone('triangle', 500 + Math.random() * 700, 120 + Math.random() * 100, 0.07, 0.28, d);
    }
    this.tone('sine', 150, 45, 0.3, 0.55);
  }

  explosion() {
    if (!this.ready() || !this.throttle('boom', 120)) return;
    this.tone('sine', 150, 28, 0.7, 0.9);
    this.noise(0.8, 0.8, 'lowpass', 1200, 70, 0.7);
    this.noise(0.25, 0.5, 'highpass', 3000, 800, 0.8);
  }

  /** Choc d'une brique sur le sol */
  thud(strength = 3) {
    if (!this.ready() || !this.throttle('thud', 28)) return;
    const v = Math.min(0.35, 0.05 + strength * 0.03);
    const f = 1400 + Math.random() * 2200;
    this.noise(0.035, v * 1.6, 'bandpass', f, f * 0.6, 4);
    this.tone('triangle', 420 + Math.random() * 300, 130, 0.06, v);
  }
}

export const audio = new AudioEngine();
