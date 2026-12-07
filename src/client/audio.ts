import type { Surface } from "../shared/types.ts";

export interface AudioSettings {
  master: number;
  ambience: number;
  effects: number;
  shake: boolean;
  captions: boolean;
  grain: boolean;
  shader: boolean;
}

const DEFAULT_SETTINGS: AudioSettings = {
  master: 80, ambience: 75, effects: 90, shake: true, captions: true, grain: true, shader: false,
};

export type AmbientMode = "menu" | "prep" | "hunt" | "hide" | "dead";

type SoundOpts = { gain?: number; pan?: number; muffle?: number; seed?: number };

export class AudioEngine {
  ctx: AudioContext | null = null;
  settings: AudioSettings;
  onFlash: (() => void) | null = null;
  private master: GainNode | null = null;
  private fx: GainNode | null = null;
  private amb: GainNode | null = null;
  private wet: AudioNode | null = null;
  private dry: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private mode: AmbientMode = "menu";
  private drone: { osc: OscillatorNode[]; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private rain: { gain: GainNode; source: AudioBufferSourceNode } | null = null;
  private wind: {
    gain: GainNode;
    filter: BiquadFilterNode;
    source: AudioBufferSourceNode;
    lfo: OscillatorNode;
  } | null = null;
  private ambTimer: number | null = null;
  private lastHeart = 0;
  private weatherRain = 0.6;
  private weatherWind = 0.5;
  private ready = false;

  constructor() {
    this.settings = { ...DEFAULT_SETTINGS, ...this.loadSettings() };
  }

  private loadSettings(): Partial<AudioSettings> {
    try {
      return JSON.parse(localStorage.getItem("hush.settings") ?? "{}");
    } catch {
      return {};
    }
  }

  saveSettings() {
    localStorage.setItem("hush.settings", JSON.stringify(this.settings));
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this.settings.master / 100;
    master.connect(ctx.destination);
    this.master = master;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.35;
    compressor.connect(master);

    const fx = ctx.createGain();
    fx.gain.value = this.settings.effects / 100;
    fx.connect(compressor);
    this.fx = fx;
    const amb = ctx.createGain();
    amb.gain.value = this.settings.ambience / 100;
    amb.connect(compressor);
    this.amb = amb;

    // A small procedural stone-room impulse gives everything a sense of place.
    const convolver = ctx.createConvolver();
    convolver.buffer = this.makeImpulse(ctx, 1.9, 2.8);
    const wetReturn = ctx.createGain();
    wetReturn.gain.value = 0.22;
    convolver.connect(wetReturn);
    wetReturn.connect(compressor);
    this.wet = convolver;
    const dry = ctx.createGain();
    dry.gain.value = 1;
    dry.connect(fx);
    this.dry = dry;
    this.noise = this.makeNoise(ctx, 2);
    this.ready = true;
    this.startAmbient();
  }

  private makeImpulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  private makeNoise(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + white * 0.12) * 0.82;
      data[i] = last;
    }
    return buf;
  }

  private applyVolume() {
    if (this.master) this.master.gain.value = this.settings.master / 100;
    if (this.fx) this.fx.gain.value = this.settings.effects / 100;
    if (this.amb) this.amb.gain.value = this.settings.ambience / 100;
  }

  setSettings(patch: Partial<AudioSettings>) {
    this.settings = { ...this.settings, ...patch };
    this.saveSettings();
    this.applyVolume();
  }

  private out(pan: number, muffle: number, gain: number): { input: AudioNode; stop: () => void } | null {
    if (!this.ctx || !this.ready || !this.dry || !this.wet) return null;
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = Math.max(0.0001, gain);
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 18000 - muffle * 17200;
    lp.Q.value = 0.4;
    g.connect(lp);
    lp.connect(panner);
    panner.connect(this.dry);
    panner.connect(this.wet);
    return {
      input: g,
      stop: () => {
        window.setTimeout(() => {
          try { g.disconnect(); lp.disconnect(); panner.disconnect(); } catch { /* noop */ }
        }, 4000);
      },
    };
  }

  private tone(
    freq: number, dur: number, opts: {
      type?: OscillatorType; gain?: number; pan?: number; muffle?: number; attack?: number;
      slideTo?: number; filter?: number; q?: number;
    } = {},
  ) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const out = this.out(opts.pan ?? 0, opts.muffle ?? 0.2, opts.gain ?? 0.16);
    if (!out) return;
    const osc = ctx.createOscillator();
    osc.type = opts.type ?? "sine";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), ctx.currentTime + dur);
    const g = ctx.createGain();
    const attack = opts.attack ?? 0.008;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain ?? 0.16), ctx.currentTime + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    let node: AudioNode = g;
    if (opts.filter) {
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = opts.filter;
      f.Q.value = opts.q ?? 1;
      g.connect(f);
      node = f;
    }
    osc.connect(g);
    node.connect(out.input);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.05);
    osc.onended = () => { out.stop(); try { osc.disconnect(); g.disconnect(); } catch { /* noop */ } };
  }

  private noiseBurst(dur: number, opts: {
    gain?: number; pan?: number; muffle?: number; type?: BiquadFilterType; freq?: number;
    q?: number; attack?: number; slideTo?: number;
  } = {}) {
    if (!this.ctx || !this.noise) return;
    const ctx = this.ctx;
    const out = this.out(opts.pan ?? 0, opts.muffle ?? 0.2, opts.gain ?? 0.2);
    if (!out) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = (opts.type ?? "bandpass") as BiquadFilterType;
    f.frequency.value = opts.freq ?? 1200;
    f.Q.value = opts.q ?? 1.2;
    if (opts.slideTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, opts.slideTo), ctx.currentTime + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain ?? 0.2), ctx.currentTime + (opts.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(f);
    f.connect(g);
    g.connect(out.input);
    src.start();
    src.stop(ctx.currentTime + dur + 0.05);
    src.onended = () => { out.stop(); try { src.disconnect(); f.disconnect(); g.disconnect(); } catch { /* noop */ } };
  }

  sound(kind: string, opts: SoundOpts = {}) {
    if (!this.ready) return;
    const pan = opts.pan ?? 0;
    const muffle = opts.muffle ?? 0.15;
    const gain = (opts.gain ?? 0.7) * 0.85;
    const r = opts.seed ?? Math.random();
    switch (kind) {
      case "footstep_wood":
        this.noiseBurst(0.075, { gain: gain * 0.27, pan, muffle, freq: 700 + r * 400, q: 0.8 });
        this.tone(76, 0.1, { gain: gain * 0.16, pan, muffle, slideTo: 48 });
        break;
      case "footstep_tile":
        this.noiseBurst(0.06, { gain: gain * 0.3, pan, muffle, type: "highpass", freq: 1700, q: 0.5 });
        this.tone(104, 0.06, { gain: gain * 0.1, pan, muffle });
        break;
      case "footstep_carpet":
        this.noiseBurst(0.105, { gain: gain * 0.17, pan, muffle, type: "lowpass", freq: 470, q: 0.7 });
        this.tone(64, 0.09, { gain: gain * 0.07, pan, muffle });
        break;
      case "footstep_stone":
      case "footstep_concrete":
        this.noiseBurst(0.07, { gain: gain * 0.22, pan, muffle, type: "bandpass", freq: 1250, q: 0.6 });
        this.tone(64, 0.09, { gain: gain * 0.13, pan, muffle, slideTo: 42 });
        break;
      case "door_open":
        this.tone(150, 0.65, { type: "sawtooth", gain: gain * 0.055, pan, muffle, filter: 420, q: 6, slideTo: 115, attack: 0.03 });
        this.noiseBurst(0.55, { gain: gain * 0.04, pan, muffle, freq: 480, q: 3 });
        break;
      case "door_close":
        this.tone(100, 0.17, { gain: gain * 0.14, pan, muffle, slideTo: 48 });
        this.noiseBurst(0.12, { gain: gain * 0.1, pan, muffle, freq: 900, q: 1 });
        break;
      case "door_slam":
        this.tone(90, 0.4, { gain: gain * 0.28, pan, muffle, slideTo: 32 });
        this.noiseBurst(0.2, { gain: gain * 0.3, pan, muffle, type: "lowpass", freq: 320 });
        break;
      case "slider":
        this.noiseBurst(0.5, { gain: gain * 0.08, pan, muffle, type: "bandpass", freq: 1600, q: 1.4, slideTo: 600 });
        break;
      case "search":
        for (let i = 0; i < 5; i++) {
          window.setTimeout(() => {
            this.noiseBurst(0.12, { gain: gain * 0.07, pan, muffle, freq: 900 + Math.random() * 900, q: 2 });
            this.tone(120 + Math.random() * 50, 0.08, { gain: gain * 0.04, pan, muffle });
          }, i * 120 + Math.random() * 40);
        }
        break;
      case "check":
        // A hand on the frame, then one listening pause. Much smaller than a
        // full search, but close enough for a hidden survivor to hear.
        this.noiseBurst(0.18, { gain: gain * 0.06, pan, muffle, type: "bandpass", freq: 820, q: 1.6, slideTo: 540 });
        this.tone(128, 0.12, { gain: gain * 0.045, pan, muffle, slideTo: 76 });
        break;
      case "search_thorough":
        // A committed search: more impacts, lower resonance, longer scrape.
        for (let i = 0; i < 9; i++) {
          window.setTimeout(() => {
            this.noiseBurst(0.16, { gain: gain * 0.09, pan, muffle, freq: 620 + Math.random() * 1100, q: 2.4 });
            this.tone(92 + Math.random() * 40, 0.12, { gain: gain * 0.07, pan, muffle, slideTo: 55 });
          }, i * 180 + Math.random() * 50);
        }
        this.tone(58, 1.8, { type: "sawtooth", gain: gain * 0.025, pan, muffle, filter: 240, q: 4, attack: 0.12 });
        break;
      case "glass":
        // A low frame/impact hit, then a burst of glass and falling shards.
        this.tone(118, 0.2, { gain: gain * 0.14, pan, muffle, slideTo: 48 });
        this.noiseBurst(0.08, { gain: gain * 0.18, pan, muffle, type: "lowpass", freq: 520 });
        this.noiseBurst(0.62, { gain: gain * 0.4, pan, muffle, type: "highpass", freq: 2300, q: 0.35 });
        for (let i = 0; i < 9; i++) {
          window.setTimeout(() => this.tone(1500 + Math.random() * 2800, 0.2, {
            gain: gain * 0.075, pan, muffle, slideTo: 800 + Math.random() * 700,
          }), i * 28 + Math.random() * 70);
        }
        break;
      case "window_rattle":
        this.noiseBurst(0.1, { gain: gain * 0.18, pan, muffle, type: "bandpass", freq: 260, q: 1.5 });
        for (let i = 0; i < 3; i++) {
          window.setTimeout(() => {
            this.noiseBurst(0.07, { gain: gain * 0.12, pan, muffle, type: "highpass", freq: 2100, q: 0.6 });
            this.tone(230 + i * 28, 0.09, { gain: gain * 0.045, pan, muffle, slideTo: 180 });
          }, i * 130 + Math.random() * 30);
        }
        break;
      case "drawer":
        this.noiseBurst(0.32, { gain: gain * 0.16, pan, muffle, type: "bandpass", freq: 720, q: 1.1, slideTo: 1250 });
        this.tone(148, 0.3, { type: "sawtooth", gain: gain * 0.035, pan, muffle, filter: 380, q: 4, slideTo: 110, attack: 0.03 });
        window.setTimeout(() => this.tone(92, 0.12, { gain: gain * 0.1, pan, muffle, slideTo: 58 }), 300);
        break;
      case "electric":
        this.noiseBurst(0.28, { gain: gain * 0.1, pan, muffle, type: "highpass", freq: 3200, q: 0.5 });
        this.tone(118, 0.24, { type: "sawtooth", gain: gain * 0.045, pan, muffle, filter: 620, q: 7 });
        break;
      case "drip":
        this.tone(760, 0.18, { gain: gain * 0.08, pan, muffle, slideTo: 260 });
        window.setTimeout(() => this.tone(540, 0.12, { gain: gain * 0.035, pan, muffle, slideTo: 220 }), 110);
        break;
      case "knock":
        for (let i = 0; i < 3; i++) {
          window.setTimeout(() => {
            this.tone(92, 0.12, { gain: gain * 0.16, pan, muffle, slideTo: 54 });
            this.noiseBurst(0.06, { gain: gain * 0.08, pan, muffle, type: "lowpass", freq: 460 });
          }, i * 180);
        }
        break;
      case "phone":
        for (let i = 0; i < 2; i++) {
          window.setTimeout(() => {
            this.tone(520, 0.55, { type: "triangle", gain: gain * 0.06, pan, muffle, filter: 1200, q: 3, attack: 0.02 });
            this.tone(410, 0.55, { type: "triangle", gain: gain * 0.04, pan, muffle, filter: 900, q: 3, attack: 0.02 });
          }, i * 320);
        }
        break;
      case "chair":
        this.noiseBurst(0.55, { gain: gain * 0.12, pan, muffle, freq: 600, q: 1.8, slideTo: 1800 });
        break;
      case "tv":
        this.noiseBurst(1.1, { gain: gain * 0.12, pan, muffle, type: "bandpass", freq: 1900, q: 0.5 });
        this.tone(60, 1.1, { gain: gain * 0.03, pan, muffle, type: "sawtooth", filter: 200 });
        break;
      case "washer":
        this.tone(58, 1.2, { type: "sawtooth", gain: gain * 0.045, pan, muffle, filter: 240, q: 2 });
        this.noiseBurst(1.2, { gain: gain * 0.04, pan, muffle, type: "lowpass", freq: 500 });
        break;
      case "faucet":
        this.noiseBurst(1.3, { gain: gain * 0.08, pan, muffle, type: "bandpass", freq: 2200, q: 0.6 });
        break;
      case "thud":
        this.tone(68, 0.35, { gain: gain * 0.28, pan, muffle, slideTo: 35 });
        this.noiseBurst(0.2, { gain: gain * 0.15, pan, muffle, type: "lowpass", freq: 280 });
        break;
      case "creak":
        this.tone(95 + r * 40, 0.6, { type: "sawtooth", gain: gain * 0.05, pan, muffle, filter: 700, q: 8, slideTo: 70, attack: 0.05 });
        break;
      case "board_creak":
        this.tone(118 + r * 48, 0.7, { type: "sawtooth", gain: gain * 0.075, pan, muffle, filter: 620, q: 7, slideTo: 72, attack: 0.06 });
        this.noiseBurst(0.34, { gain: gain * 0.045, pan, muffle, type: "lowpass", freq: 380, q: 0.8 });
        window.setTimeout(() => this.tone(86 + r * 24, 0.22, {
          type: "sawtooth", gain: gain * 0.04, pan, muffle, filter: 420, q: 6, slideTo: 58,
        }), 420);
        break;
      case "distant_door":
        this.tone(72, 0.55, { type: "sawtooth", gain: gain * 0.075, pan, muffle, filter: 260, q: 5, slideTo: 52, attack: 0.08 });
        this.noiseBurst(0.48, { gain: gain * 0.055, pan, muffle, type: "lowpass", freq: 330, q: 0.7 });
        window.setTimeout(() => {
          this.tone(176, 0.09, { gain: gain * 0.045, pan, muffle, slideTo: 110 });
          this.noiseBurst(0.06, { gain: gain * 0.03, pan, muffle, type: "bandpass", freq: 1400, q: 2 });
        }, 360);
        break;
      case "gasp":
        this.noiseBurst(0.35, { gain: gain * 0.16, pan, muffle: muffle * 0.6, type: "bandpass", freq: 900, q: 1.1, attack: 0.04 });
        this.tone(240, 0.25, { gain: gain * 0.045, pan, muffle, slideTo: 160 });
        break;
      case "breath":
        this.noiseBurst(0.5, { gain: gain * 0.08, pan, muffle, type: "bandpass", freq: 700, q: 0.8, attack: 0.09 });
        break;
      case "recovery":
        // The private, relieved inhale that opens the recovery window. Keep it
        // soft: it is a body cue, not a world sound the killer can hear.
        this.noiseBurst(0.72, { gain: gain * 0.095, pan, muffle: muffle * 0.7, type: "bandpass", freq: 520, q: 0.7, attack: 0.16 });
        this.tone(190, 0.55, { type: "sine", gain: gain * 0.035, pan, muffle, slideTo: 118, attack: 0.09 });
        window.setTimeout(() => this.tone(264, 0.42, {
          type: "triangle", gain: gain * 0.021, pan, muffle, slideTo: 170, attack: 0.08,
        }), 180);
        break;
      case "thunder":
        this.noiseBurst(3.4, { gain: gain * 0.38, pan, muffle: 0.55, type: "lowpass", freq: 220, q: 0.4, attack: 0.08 });
        this.tone(40, 2.8, { gain: gain * 0.16, pan, muffle: 0.5, slideTo: 26, attack: 0.1 });
        this.onFlash?.();
        break;
      case "radio":
        this.noiseBurst(1.2, { gain: gain * 0.07, pan, muffle, type: "bandpass", freq: 1000, q: 3 });
        this.tone(310, 1, { type: "triangle", gain: gain * 0.025, pan, muffle, filter: 800, q: 5 });
        break;
      case "pipe":
        this.tone(620, 0.22, { type: "sine", gain: gain * 0.06, pan, muffle, slideTo: 580 });
        this.tone(840, 0.18, { type: "sine", gain: gain * 0.03, pan, muffle });
        break;
      case "clock":
        this.tone(660, 1.3, { gain: gain * 0.055, pan, muffle, slideTo: 650 });
        this.tone(990, 1.0, { gain: gain * 0.02, pan, muffle });
        break;
      case "music":
        {
          const notes = [523.25, 659.25, 587.33, 493.88, 523.25];
          notes.forEach((f, i) => window.setTimeout(() => this.tone(f, 0.7, {
            type: "triangle", gain: gain * 0.035, pan, muffle, attack: 0.005,
          }), i * 230));
        }
        break;
      case "curtain":
        this.noiseBurst(0.5, { gain: gain * 0.05, pan, muffle, type: "bandpass", freq: 1600, q: 0.7, slideTo: 900 });
        break;
      case "steps_empty":
        for (let i = 0; i < 3; i++) {
          window.setTimeout(() => {
            this.noiseBurst(0.07, { gain: gain * 0.1, pan, muffle, freq: 800, q: 0.8 });
            this.tone(80, 0.07, { gain: gain * 0.05, pan, muffle });
          }, i * 380);
        }
        break;
      case "secret":
        this.noiseBurst(1.0, { gain: gain * 0.12, pan, muffle, type: "lowpass", freq: 420, q: 0.8 });
        this.tone(70, 1.1, { type: "sawtooth", gain: gain * 0.04, pan, muffle, filter: 300, q: 4, slideTo: 48 });
        break;
      case "stinger":
        this.tone(61, 1.4, { type: "sawtooth", gain: gain * 0.18, pan, muffle, filter: 300, q: 2, slideTo: 42 });
        this.tone(113, 1.2, { type: "triangle", gain: gain * 0.08, pan, muffle, filter: 500 });
        this.noiseBurst(0.8, { gain: gain * 0.18, pan, muffle: muffle * 0.5, type: "lowpass", freq: 600 });
        break;
      default:
        this.noiseBurst(0.1, { gain: gain * 0.04, pan, muffle, freq: 1000 });
        break;
    }
  }

  ownFootstep(surface: Surface, sprint: boolean) {
    const kind = `footstep_${surface}`;
    this.sound(kind, { gain: sprint ? 1.08 : 0.72, pan: (Math.random() - 0.5) * 0.16, muffle: 0.06, seed: Math.random() });
  }

  /** Short, deliberate preview used by the Settings sound-check panel. */
  preview(kind: string) {
    this.ensure();
    if (kind === "wind") {
      this.windSwell();
      return;
    }
    if (kind === "footstep") {
      ["footstep_wood", "footstep_tile", "footstep_wood"].forEach((step, i) => {
        window.setTimeout(() => this.sound(step, {
          gain: 1, pan: (i - 1) * 0.08, muffle: 0.03, seed: Math.random(),
        }), i * 320);
      });
      return;
    }
    this.sound(kind, { gain: 1, pan: 0, muffle: 0.03 });
  }

  private windSwell() {
    if (!this.ctx || !this.wind) return;
    const t = this.ctx.currentTime;
    const gain = this.wind.gain.gain;
    const filter = this.wind.filter.frequency;
    const base = this.windTarget();
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(Math.max(0.008, gain.value), t);
    gain.linearRampToValueAtTime(0.13, t + 0.7);
    gain.linearRampToValueAtTime(base, t + 3.2);
    filter.cancelScheduledValues(t);
    filter.setValueAtTime(430, t);
    filter.linearRampToValueAtTime(920, t + 0.8);
    filter.linearRampToValueAtTime(430, t + 3.2);
  }

  heartbeat(intensity: number) {
    if (!this.ready) return;
    const now = performance.now();
    const interval = 950 - intensity * 520;
    if (now - this.lastHeart < interval) return;
    this.lastHeart = now;
    const gain = 0.03 + intensity * 0.13;
    this.tone(56, 0.16, { gain, muffle: 0.4, slideTo: 38 });
    window.setTimeout(() => this.tone(48, 0.2, { gain: gain * 0.7, muffle: 0.4, slideTo: 33 }), 150);
  }

  sting(win: boolean) {
    if (!this.ready) return;
    if (win) {
      this.tone(196, 4, { type: "sine", gain: 0.035, muffle: 0.25, attack: 0.1 });
      this.tone(293.66, 3.5, { type: "sine", gain: 0.025, muffle: 0.3, attack: 0.2 });
      this.tone(392, 3.2, { type: "triangle", gain: 0.018, muffle: 0.3, attack: 0.4 });
    } else {
      this.sound("stinger", { gain: 1, muffle: 0.1 });
    }
  }

  setMode(mode: AmbientMode) {
    this.mode = mode;
    if (!this.ready) return;
    this.updateAmbient();
  }

  /** Shared server weather values (0..1), applied to the rain and wind beds. */
  setWeather(rain: number, wind: number) {
    const r = Math.max(0, Math.min(1, rain));
    const w = Math.max(0, Math.min(1, wind));
    if (Math.abs(r - this.weatherRain) < 0.012 && Math.abs(w - this.weatherWind) < 0.012) return;
    this.weatherRain = r;
    this.weatherWind = w;
    if (!this.ctx || !this.ready || !this.rain) return;
    const t = this.ctx.currentTime;
    this.rain.gain.gain.setTargetAtTime(this.rainTarget(), t, 0.7);
    if (this.wind) this.wind.gain.gain.setTargetAtTime(this.windTarget(), t, 0.9);
  }

  private rainTarget(): number {
    const hunt = this.mode === "hunt" || this.mode === "hide" || this.mode === "dead";
    const base = this.mode === "menu" ? 0.02 : hunt ? 0.055 : 0.04;
    return base * (0.55 + this.weatherRain * 0.9);
  }

  private windTarget(): number {
    const base = this.mode === "menu"
      ? 0.008
      : this.mode === "hide"
        ? 0.012
        : this.mode === "hunt" || this.mode === "dead"
          ? 0.032
          : 0.024;
    return base * (0.55 + this.weatherWind * 0.9);
  }

  private startAmbient() {
    if (!this.ctx || !this.amb || !this.noise) return;
    const ctx = this.ctx;
    if (!this.wind) {
      // Wind is a slow, low-passed noise bed. A very slow LFO moves the filter
      // so the house breathes instead of sounding like a static rain loop.
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 430;
      filter.Q.value = 0.65;
      const gain = ctx.createGain();
      gain.gain.value = 0.016;
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.065;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 150;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.amb);
      source.start();
      lfo.start();
      this.wind = { gain, filter, source, lfo };
    }
    if (!this.rain) {
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 1200;
      f.Q.value = 0.35;
      const g = ctx.createGain();
      g.gain.value = 0.035;
      source.connect(f);
      f.connect(g);
      g.connect(this.amb);
      source.start();
      this.rain = { gain: g, source };
    }
    if (!this.drone) {
      const gain = ctx.createGain();
      gain.gain.value = 0.045;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 260;
      filter.Q.value = 2;
      const osc1 = ctx.createOscillator();
      osc1.type = "sine";
      osc1.frequency.value = 55;
      const osc2 = ctx.createOscillator();
      osc2.type = "triangle";
      osc2.frequency.value = 82.5;
      const osc3 = ctx.createOscillator();
      osc3.type = "sine";
      osc3.frequency.value = 110.3;
      osc1.connect(filter);
      osc2.connect(filter);
      osc3.connect(filter);
      filter.connect(gain);
      gain.connect(this.amb);
      osc1.start();
      osc2.start();
      osc3.start();
      this.drone = { osc: [osc1, osc2, osc3], gain, filter };
    }
    this.scheduleAmbient();
    this.updateAmbient();
  }

  private scheduleAmbient() {
    if (this.ambTimer) window.clearTimeout(this.ambTimer);
    const wait = 5500 + Math.random() * 7500;
    this.ambTimer = window.setTimeout(() => {
      if (this.mode !== "menu" && this.mode !== "dead") this.playAmbientOneShot();
      this.scheduleAmbient();
    }, wait);
  }

  private playAmbientOneShot() {
    const pan = Math.random() * 1.4 - 0.7;
    const roll = Math.random();
    if (roll < 0.38) {
      // A board settles somewhere in the house.
      this.sound("board_creak", { gain: 0.42, pan, muffle: 0.52 });
    } else if (roll < 0.66) {
      // A door moves in another wing. It is muffled and never a playable cue.
      this.sound("distant_door", { gain: 0.34, pan, muffle: 0.76 });
    } else if (roll < 0.8) {
      this.sound("pipe", { gain: 0.24, pan, muffle: 0.7 });
    } else if (roll < 0.91) {
      this.sound("clock", { gain: 0.17, pan, muffle: 0.74 });
    } else {
      this.sound("drip", { gain: 0.22, pan, muffle: 0.6 });
    }
  }

  private updateAmbient() {
    if (!this.ctx || !this.drone || !this.rain) return;
    const t = this.ctx.currentTime;
    const mode = this.mode;
    const hide = mode === "hide";
    const hunt = mode === "hunt" || hide || mode === "dead";
    const targetRain = this.rainTarget();
    const targetWind = this.windTarget();
    this.rain.gain.gain.linearRampToValueAtTime(targetRain, t + 1.2);
    if (this.wind) {
      this.wind.gain.gain.linearRampToValueAtTime(targetWind, t + 1.6);
      this.wind.filter.frequency.linearRampToValueAtTime(hide ? 250 : hunt ? 360 : 460, t + 1.6);
    }
    this.drone.gain.gain.linearRampToValueAtTime(hunt ? 0.075 : 0.04, t + 1.5);
    this.drone.filter.frequency.linearRampToValueAtTime(hunt ? 190 : 300, t + 1.5);
    if (hide) {
      // Muffle the world while keeping the blood audible.
      this.drone.osc.forEach((o, i) => {
        o.frequency.linearRampToValueAtTime([48, 74, 96][i], t + 1.2);
      });
    } else {
      this.drone.osc.forEach((o, i) => {
        o.frequency.linearRampToValueAtTime([55, 82.5, 110.3][i], t + 1.2);
      });
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === "running") void this.ctx.suspend();
  }

  resume() {
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume();
  }
}
