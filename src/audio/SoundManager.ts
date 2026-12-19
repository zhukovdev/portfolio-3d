import { SurfaceType } from '../world/SurfaceMap';

type AudioContextCtor = typeof AudioContext;

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private engineOscMain: OscillatorNode | null = null;
  private engineOscSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private skidFilter: BiquadFilterNode | null = null;
  private skidGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private initialized = false;
  private lastImpactTime = 0;
  private lastHornTime = 0;

  constructor() {
    window.addEventListener('pointerdown', this.handleFirstGesture, {
      passive: true,
    });
    window.addEventListener('keydown', this.handleFirstGesture, {
      passive: true,
    });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.unlock();
    this.applyMasterGain();
    return this.muted;
  }

  public unlock(): void {
    if (!this.initialized) {
      this.initAudioGraph();
    }
    if (this.ctx && this.ctx.state === 'suspended' && !document.hidden) {
      void this.ctx.resume().catch(() => {
        // Ignore resume failure if browser still awaits gesture
      });
    }
  }

  public update(
    speed: number,
    throttleLoad: number,
    skidIntensity: number,
    surface: SurfaceType
  ): void {
    if (
      !this.ctx ||
      !this.engineOscMain ||
      !this.engineOscSub ||
      !this.engineFilter ||
      !this.engineGain ||
      !this.skidFilter ||
      !this.skidGain
    ) {
      return;
    }

    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const speedRatio = Math.min(Math.max(speed / 19, 0), 1);
    const load = Math.min(Math.max(throttleLoad, 0), 1);

    const baseFreq = 46 + speedRatio * 92 + load * 17;
    this.engineOscMain.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineOscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);

    const cutoff = 210 + speedRatio * 560 + load * 190;
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.08);

    const engineVol = 0.045 + speedRatio * 0.06 + load * 0.04;
    this.engineGain.gain.setTargetAtTime(engineVol, now, 0.07);

    // Tire skid / surface friction noise
    const clampedSkid = Math.min(Math.max(skidIntensity, 0), 1);
    let skidFreq = 1250;
    let skidQ = 3.2;
    let maxSkidVol = 0.13;

    if (surface === 'sand') {
      skidFreq = 720 + clampedSkid * 160;
      skidQ = 1.1;
      maxSkidVol = 0.11;
    } else if (surface === 'mud') {
      skidFreq = 380 + clampedSkid * 120;
      skidQ = 1.6;
      maxSkidVol = 0.1;
    } else {
      skidFreq = 1250 + clampedSkid * 300;
    }

    this.skidFilter.frequency.setTargetAtTime(skidFreq, now, 0.05);
    this.skidFilter.Q.setTargetAtTime(skidQ, now, 0.05);

    const targetSkidGain = clampedSkid > 0.12 ? clampedSkid * maxSkidVol : 0;
    this.skidGain.gain.setTargetAtTime(targetSkidGain, now, 0.04);
  }

  public playImpact(intensity: number): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (this.ctx.state !== 'running') return;

    const nowMs = performance.now();
    if (nowMs - this.lastImpactTime < 75) return;
    this.lastImpactTime = nowMs;

    const strength = Math.min(Math.max(intensity, 0.2), 1);
    const now = this.ctx.currentTime;

    // Low dull thud oscillator
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 + strength * 35, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.15);

    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.28 * strength, now + 0.008);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
    osc.onended = () => {
      osc.disconnect();
      oscGain.disconnect();
    };

    // Short filtered noise burst for block clatter
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(650, now);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.16 * strength, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.masterGain);
      noise.start(now, Math.random() * 1.2, 0.1);
      noise.onended = () => {
        noise.disconnect();
        filter.disconnect();
        nGain.disconnect();
      };
    }
  }

  public playHorn(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (this.ctx.state !== 'running') return;

    const nowMs = performance.now();
    if (nowMs - this.lastHornTime < 280) return;
    this.lastHornTime = nowMs;

    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1450, now);
    filter.Q.setValueAtTime(1.2, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    gain.gain.setValueAtTime(0.14, now + 0.215);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    const oscA = this.ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.setValueAtTime(415, now);

    const oscB = this.ctx.createOscillator();
    oscB.type = 'sawtooth';
    oscB.frequency.setValueAtTime(523, now);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + 0.29);
    oscB.stop(now + 0.29);
    oscA.onended = () => {
      oscA.disconnect();
      oscB.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }

  public dispose(): void {
    window.removeEventListener('pointerdown', this.handleFirstGesture);
    window.removeEventListener('keydown', this.handleFirstGesture);
    document.removeEventListener(
      'visibilitychange',
      this.handleVisibilityChange
    );
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private readonly handleFirstGesture = (): void => {
    this.unlock();
    if (this.initialized) {
      window.removeEventListener('pointerdown', this.handleFirstGesture);
      window.removeEventListener('keydown', this.handleFirstGesture);
    }
  };

  private readonly handleVisibilityChange = (): void => {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (document.hidden) {
      this.masterGain.gain.setTargetAtTime(0, now, 0.04);
    } else {
      this.applyMasterGain();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    }
  };

  private initAudioGraph(): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: AudioContextCtor })
        .webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.initialized = true;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime);
    this.masterGain.connect(this.ctx.destination);

    // Engine synth
    this.engineOscMain = this.ctx.createOscillator();
    this.engineOscMain.type = 'sawtooth';
    this.engineOscMain.frequency.setValueAtTime(48, this.ctx.currentTime);

    this.engineOscSub = this.ctx.createOscillator();
    this.engineOscSub.type = 'triangle';
    this.engineOscSub.frequency.setValueAtTime(24, this.ctx.currentTime);

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.setValueAtTime(220, this.ctx.currentTime);
    this.engineFilter.Q.setValueAtTime(2.2, this.ctx.currentTime);

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.setValueAtTime(0.045, this.ctx.currentTime);

    this.engineOscMain.connect(this.engineFilter);
    this.engineOscSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOscMain.start();
    this.engineOscSub.start();

    // Pre-generate 2s white noise buffer for tire skid & impact clatter
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const skidSource = this.ctx.createBufferSource();
    skidSource.buffer = this.noiseBuffer;
    skidSource.loop = true;

    this.skidFilter = this.ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.frequency.setValueAtTime(1250, this.ctx.currentTime);
    this.skidFilter.Q.setValueAtTime(3.0, this.ctx.currentTime);

    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.setValueAtTime(0, this.ctx.currentTime);

    skidSource.connect(this.skidFilter);
    this.skidFilter.connect(this.skidGain);
    this.skidGain.connect(this.masterGain);
    skidSource.start();
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted || document.hidden ? 0 : 0.85;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
  }
}
