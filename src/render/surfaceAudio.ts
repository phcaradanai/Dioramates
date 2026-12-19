type Cue = 'water' | 'snow' | 'leaves' | 'soil';
const CUES: Record<Cue, readonly [frequency: number, tail: number, q: number]> = {
  water: [1050, 0.14, 3.6], snow: [2450, 0.11, 1.1], leaves: [1580, 0.19, 0.8], soil: [420, 0.085, 0.9],
};

/** Short synthesized contact cues. Nothing is allocated or played until sound is enabled and the app is interacted with. */
export class SurfaceAudio {
  private context?: AudioContext;
  private noise?: AudioBuffer;
  private master?: GainNode;
  private voices = 0;
  private volume = 0;
  private mute = true;

  private readonly doc: Document;

  constructor(doc: Document) {
    this.doc = doc;
    doc.addEventListener('pointerdown', this.unlock, true);
    doc.addEventListener('keydown', this.unlock, true);
  }

  configure(volume: number, mute: boolean): void {
    this.mute = mute;
    this.volume = volume;
    if (this.master) this.master.gain.value = mute ? 0 : volume;
    if (this.doc.defaultView?.navigator.userActivation?.isActive) this.unlock();
  }

  private readonly unlock = () => {
    if (this.mute || this.volume === 0) return;
    if (!this.context) {
      const ctx = this.context = new AudioContext();
      const bus = this.master = ctx.createGain();
      bus.gain.value = this.volume;
      bus.connect(ctx.destination);
      this.noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.24), ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      let seed = 27;
      for (let i = 0; i < data.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        data[i] = seed / 0x80000000 - 1;
      }
    }
    if (this.context.state === 'suspended') void this.context.resume();
  };

  play(cue: Cue, power: number): void {
    const ctx = this.context;
    if (this.mute || this.volume === 0 || ctx?.state !== 'running' || this.voices >= 4 || power <= 0.09) return;
    const [frequency, tail, q] = CUES[cue];
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noise!;
    source.playbackRate.value = 1.12;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(frequency * 1.2, now);
    filter.frequency.exponentialRampToValueAtTime(frequency * 0.62, now + tail);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.48 * power, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + tail);
    source.connect(filter).connect(gain).connect(this.master!);
    this.voices++;
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); this.voices--; };
    source.start(now);
    source.stop(now + tail);
  }

  /** A low thunder roll: looped noise through a falling low-pass, a slow swell and a long tail. Silent unless sound is on. */
  thunder(power: number): void {
    const ctx = this.context;
    if (this.mute || this.volume === 0 || ctx?.state !== 'running' || power <= 0.05) return;
    const now = ctx.currentTime;
    const tail = 2.6;
    const source = ctx.createBufferSource();
    source.buffer = this.noise!;
    source.loop = true;
    source.playbackRate.value = 0.35;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + tail);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.9 * power, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.35 * power, now + 0.9);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + tail);
    source.connect(filter).connect(gain).connect(this.master!);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start(now);
    source.stop(now + tail);
  }

  private breezeGain: GainNode | null = null;
  /** A soft, continuous wind swell: `level` 0..1 (the gust), eased. Silent unless sound is on; started on first use. */
  breeze(level: number): void {
    const ctx = this.context;
    if (!ctx || ctx.state !== 'running') return;
    const want = this.mute || this.volume === 0 ? 0 : Math.max(0, Math.min(1, level));
    if (!this.breezeGain) {
      if (want <= 0.01) return;
      const source = ctx.createBufferSource();
      source.buffer = this.noise!;
      source.loop = true;
      source.playbackRate.value = 0.6;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 520;
      filter.Q.value = 0.7;
      this.breezeGain = ctx.createGain();
      this.breezeGain.gain.value = 0;
      source.connect(filter).connect(this.breezeGain).connect(this.master!);
      source.start();
    }
    this.breezeGain.gain.setTargetAtTime(want * 0.3, ctx.currentTime, 0.35);
  }

  dispose(): void {
    this.doc.removeEventListener('pointerdown', this.unlock, true);
    this.doc.removeEventListener('keydown', this.unlock, true);
    if (this.context) void this.context.close();
  }
}
