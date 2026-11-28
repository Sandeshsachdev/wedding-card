/**
 * Luxury Wedding Audio & Web Audio SFX Engine.
 * Plays the looping royal wedding theme and synthesizes crisp tactile SFX
 * (scissor snip, harp reveal arpeggio, golden chime bursts) with zero external dependencies.
 */
export class WeddingAudioEngine {
  constructor({ src, defaultVolume = 0.58, onStateChange = () => {} }) {
    this.src = src;
    this.targetVolume = defaultVolume;
    this.onStateChange = onStateChange;
    this.isPlaying = false;
    this.hasStarted = false;
    this.ctx = null;

    this.audio = new Audio(src);
    this.audio.loop = true;
    this.audio.preload = "auto";
    this.audio.volume = 0;

    this.fadeRaf = null;
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  async startMusic() {
    this._ensureCtx();
    try {
      await this.audio.play();
      this.hasStarted = true;
      this.isPlaying = true;
      this._fadeVolume(this.targetVolume, 1400);
      this.onStateChange(true);
    } catch (err) {
      this.isPlaying = false;
      this.onStateChange(false);
    }
  }

  pauseMusic() {
    this.isPlaying = false;
    this._fadeVolume(0, 450, () => {
      if (!this.isPlaying) {
        this.audio.pause();
      }
    });
    this.onStateChange(false);
  }

  toggleMusic() {
    if (this.isPlaying) {
      this.pauseMusic();
    } else {
      this.startMusic();
    }
    return this.isPlaying;
  }

  _fadeVolume(target, durationMs, onDone) {
    if (this.fadeRaf) cancelAnimationFrame(this.fadeRaf);
    const startVol = this.audio.volume;
    const startTime = performance.now();

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      this.audio.volume = Math.max(0, Math.min(1, startVol + (target - startVol) * eased));
      if (t < 1) {
        this.fadeRaf = requestAnimationFrame(step);
      } else {
        this.fadeRaf = null;
        if (onDone) onDone();
      }
    };
    this.fadeRaf = requestAnimationFrame(step);
  }

  /** Crisp metallic scissor snip + silk fiber tear */
  playSnipSFX() {
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Metallic blade click
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(2400, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.09);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);

    // Silk ribbon shear burst
    const bufSize = Math.floor(ctx.sampleRate * 0.18);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.28));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(3200, now);
    filter.Q.setValueAtTime(2.5, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(now);
  }

  /** Royal ascending harp arpeggio in Raag Yaman when the doors open */
  playRevealChime() {
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const freqs = [261.63, 329.63, 392.0, 493.88, 587.33, 659.25, 783.99, 1046.5];
    const now = ctx.currentTime;

    freqs.forEach((f, idx) => {
      const start = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(f, start);

      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(f * 2, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 1.45);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.03, start);
      g2.gain.exponentialRampToValueAtTime(0.0005, start + 0.7);

      osc.connect(gain).connect(ctx.destination);
      osc2.connect(g2).connect(ctx.destination);

      osc.start(start);
      osc2.start(start);
      osc.stop(start + 1.5);
      osc2.stop(start + 0.75);
    });
  }

  /** Delicate golden sparkle chime for floral showers & confirmations */
  playPetalBurstSFX() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
    const now = ctx.currentTime;
    notes.forEach((f, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.8);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.85);
    });
  }
}
