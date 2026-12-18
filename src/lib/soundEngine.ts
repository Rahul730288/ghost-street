// Procedural Web Audio API Engine for Ghost Street (Zero external MP3/audio files).
// Strictly muted until explicit user gesture or Sound Toggle activation.

export type WorldMood = "LIVE" | "MONSOON" | "TWO_AM" | "DUSK";

class GhostSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private humGain: GainNode | null = null;
  private staticGain: GainNode | null = null;
  private carrierGain: GainNode | null = null;
  private carrierOsc: OscillatorNode | null = null;
  private tapeHissGain: GainNode | null = null;
  private enabled = false;
  private currentMood: WorldMood = "LIVE";
  private visibilityBound = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);

      this.setupAmbienceNodes(this.ctx, this.masterGain);
      this.bindVisibilityHandler();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, pink: boolean, seconds = 3): AudioBuffer {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const output = buffer.getChannelData(0);

    if (!pink) {
      for (let i = 0; i < length; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    // Paul Kellet pink-noise approximation
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private setupAmbienceNodes(ctx: AudioContext, master: GainNode) {
    // 1. Filtered pink-noise rain loop
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = this.createNoiseBuffer(ctx, true, 3);
    rainSource.loop = true;

    this.rainFilter = ctx.createBiquadFilter();
    this.rainFilter.type = "lowpass";
    this.rainFilter.frequency.value = 1350;

    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.22;

    rainSource.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(master);
    rainSource.start();

    // 2. Faint 50Hz / 100Hz electrical sodium-lamp hum
    const humOsc = ctx.createOscillator();
    humOsc.type = "sawtooth";
    humOsc.frequency.value = 50;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = "lowpass";
    humFilter.frequency.value = 140;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0.012;
    humOsc.connect(humFilter);
    humFilter.connect(this.humGain);
    this.humGain.connect(master);
    humOsc.start();

    // 3. White-noise radio static + carrier tone for MHz dial scrubbing
    const staticSource = ctx.createBufferSource();
    staticSource.buffer = this.createNoiseBuffer(ctx, false, 2);
    staticSource.loop = true;
    const staticBand = ctx.createBiquadFilter();
    staticBand.type = "bandpass";
    staticBand.frequency.value = 1900;
    staticBand.Q.value = 0.9;
    this.staticGain = ctx.createGain();
    this.staticGain.gain.value = 0;
    staticSource.connect(staticBand);
    staticBand.connect(this.staticGain);
    this.staticGain.connect(master);
    staticSource.start();

    this.carrierOsc = ctx.createOscillator();
    this.carrierOsc.type = "sine";
    this.carrierOsc.frequency.value = 432;
    this.carrierGain = ctx.createGain();
    this.carrierGain.gain.value = 0;
    this.carrierOsc.connect(this.carrierGain);
    this.carrierGain.connect(master);
    this.carrierOsc.start();

    // 4. Subtle analog tape hiss for Field Tape playback
    const tapeSource = ctx.createBufferSource();
    tapeSource.buffer = this.createNoiseBuffer(ctx, false, 2);
    tapeSource.loop = true;
    const tapeFilter = ctx.createBiquadFilter();
    tapeFilter.type = "highpass";
    tapeFilter.frequency.value = 3200;
    this.tapeHissGain = ctx.createGain();
    this.tapeHissGain.gain.value = 0;
    tapeSource.connect(tapeFilter);
    tapeFilter.connect(this.tapeHissGain);
    this.tapeHissGain.connect(master);
    tapeSource.start();
  }

  private bindVisibilityHandler() {
    if (this.visibilityBound || typeof document === "undefined") return;
    this.visibilityBound = true;
    const onVis = () => {
      if (!this.ctx) return;
      if (document.hidden) {
        void this.ctx.suspend().catch(() => {});
      } else if (this.enabled) {
        void this.ctx.resume().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", () => {
      if (this.ctx && document.hidden) void this.ctx.suspend().catch(() => {});
    });
  }

  public async setEnabled(next: boolean): Promise<boolean> {
    this.enabled = next;
    if (!next) {
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      return false;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;
    if (ctx.state === "suspended") {
      await ctx.resume().catch(() => {});
    }
    this.masterGain.gain.setTargetAtTime(0.45, ctx.currentTime, 0.14);
    this.applyMood(this.currentMood);
    return true;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public applyMood(mood: WorldMood) {
    this.currentMood = mood;
    if (!this.ctx || !this.rainGain || !this.rainFilter) return;
    const t = this.ctx.currentTime;
    if (mood === "MONSOON") {
      this.rainGain.gain.setTargetAtTime(0.42, t, 0.45);
      this.rainFilter.frequency.setTargetAtTime(2500, t, 0.45);
    } else if (mood === "TWO_AM") {
      this.rainGain.gain.setTargetAtTime(0.09, t, 0.45);
      this.rainFilter.frequency.setTargetAtTime(750, t, 0.45);
    } else if (mood === "DUSK") {
      this.rainGain.gain.setTargetAtTime(0.16, t, 0.45);
      this.rainFilter.frequency.setTargetAtTime(1100, t, 0.45);
    } else {
      this.rainGain.gain.setTargetAtTime(0.24, t, 0.45);
      this.rainFilter.frequency.setTargetAtTime(1500, t, 0.45);
    }
  }

  public playTick() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1100, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.025);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playSonarPing() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const g = ctx.createGain();
    const delay = ctx.createDelay();
    const feedback = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(860, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.55);

    sub.type = "sine";
    sub.frequency.setValueAtTime(215, now);
    sub.frequency.exponentialRampToValueAtTime(110, now + 0.7);

    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 1.3);

    delay.delayTime.value = 0.24;
    feedback.gain.value = 0.28;

    osc.connect(g);
    sub.connect(g);
    g.connect(this.masterGain);
    g.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(this.masterGain);

    osc.start(now);
    sub.start(now);
    osc.stop(now + 1.35);
    sub.stop(now + 1.35);
  }

  public playGlitchCue() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const freqs = [190, 640, 1280, 310];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? "sawtooth" : "square";
      const t0 = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.linearRampToValueAtTime(f * 0.65, t0 + 0.08);
      g.gain.setValueAtTime(0.07, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.13);
    });
  }

  public setRadioDialScrub(active: boolean, proximity01: number) {
    if (!this.ctx || !this.staticGain || !this.carrierGain || !this.carrierOsc) return;
    const t = this.ctx.currentTime;
    if (!active || !this.enabled) {
      this.staticGain.gain.setTargetAtTime(0, t, 0.05);
      this.carrierGain.gain.setTargetAtTime(0, t, 0.05);
      return;
    }
    const clean = Math.max(0, Math.min(1, proximity01));
    this.staticGain.gain.setTargetAtTime((1 - clean * 0.85) * 0.08, t, 0.04);
    this.carrierOsc.frequency.setTargetAtTime(340 + clean * 220, t, 0.04);
    this.carrierGain.gain.setTargetAtTime(clean * 0.07, t, 0.04);
  }

  public setTapeHiss(active: boolean) {
    if (!this.ctx || !this.tapeHissGain) return;
    const t = this.ctx.currentTime;
    this.tapeHissGain.gain.setTargetAtTime(active && this.enabled ? 0.025 : 0, t, 0.1);
  }
}

export const soundEngine = new GhostSoundEngine();
