/**
 * Luxury Wedding Audio & Web Audio SFX Engine.
 * Strictly keeps the wedding song silent until the ribbon is cut,
 * while silently priming HTMLAudioElement on the user's first touch/swipe
 * so mobile browsers (iOS Safari / Android Chrome) play immediately upon cut.
 */
export class WeddingAudioEngine {
  constructor({ audioEl, src, defaultVolume = 0.85, onStateChange = () => {} }) {
    this.src = src;
    this.targetVolume = defaultVolume;
    this.onStateChange = onStateChange;
    this.userPaused = false;
    this.ribbonCut = false;
    this.isPlaying = false;
    this._primed = false;
    this.ctx = null;

    this.audio = audioEl || new Audio(src);
    if (src && this.audio.getAttribute("src") !== src) {
      this.audio.src = src;
    }
    this.audio.loop = true;
    this.audio.preload = "auto";
    this.audio.playsInline = true;
    this.audio.muted = false;
    try {
      this.audio.volume = this.targetVolume;
    } catch {
      // volume can be read-only on iOS Safari
    }

    this.audio.addEventListener("play", () => {
      if (!this.ribbonCut) {
        // Guard against any pre-cut playback outside silent priming
        if (!this.audio.muted) this.audio.pause();
        return;
      }
      this.isPlaying = true;
      this.onStateChange(true);
    });

    this.audio.addEventListener("pause", () => {
      this.isPlaying = false;
      this.onStateChange(false);
    });
  }

  /**
   * Silently unlock <audio> during the user's initial touch/drag on the ribbon
   * without producing any sound before the ribbon is actually cut.
   */
  primeForMobile() {
    if (this._primed || this.ribbonCut || !this.audio.paused) return;
    this._primed = true;
    this.audio.muted = true;
    const p = this.audio.play();
    if (p && typeof p.then === "function") {
      p.then(() => {
        if (!this.ribbonCut) {
          this.audio.pause();
          try {
            this.audio.currentTime = 0;
          } catch {
            // ignore seek error if metadata not ready yet
          }
          this.audio.muted = false;
        }
      }).catch(() => {
        this.audio.muted = false;
        this._primed = false;
      });
    } else {
      if (!this.ribbonCut) {
        this.audio.pause();
        try {
          this.audio.currentTime = 0;
        } catch {
          // ignore
        }
      }
      this.audio.muted = false;
    }
  }

  /** Called at the exact moment the ribbon finishes cutting */
  startOnRibbonCut() {
    this.ribbonCut = true;
    this.userPaused = false;
    this._playAudible();
  }

  /** Called on pointerup/touchend AFTER ribbon cut as a mobile gesture fallback */
  ensurePlayingAfterCut() {
    if (!this.ribbonCut || this.userPaused) return;
    if (this.audio.paused) {
      this._playAudible();
    }
  }

  _playAudible() {
    this.audio.muted = false;
    try {
      this.audio.volume = this.targetVolume;
    } catch {
      // ignore on iOS
    }
    const p = this.audio.play();
    if (p && typeof p.then === "function") {
      p.then(() => {
        this.isPlaying = true;
        this.onStateChange(true);
      }).catch(() => {
        this.isPlaying = false;
        this.onStateChange(false);
      });
    } else {
      this.isPlaying = !this.audio.paused;
      this.onStateChange(this.isPlaying);
    }
  }

  pauseMusic() {
    this.userPaused = true;
    this.audio.pause();
    this.isPlaying = false;
    this.onStateChange(false);
  }

  startMusicManual() {
    this.ribbonCut = true;
    this.userPaused = false;
    this._playAudible();
  }

  toggleMusic() {
    if (this.isPlaying || !this.audio.paused) {
      this.pauseMusic();
    } else {
      this.startMusicManual();
    }
    return this.isPlaying;
  }

  resetForRibbon() {
    this.ribbonCut = false;
    this.userPaused = false;
    this.audio.pause();
    try {
      this.audio.currentTime = 0;
    } catch {
      // ignore
    }
    this.isPlaying = false;
    this.onStateChange(false);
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

  /** Crisp metallic scissor snip + silk fiber tear */
  playSnipSFX() {
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(2400, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.09);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);

    const bufSize = Math.floor(ctx.sampleRate * 0.16);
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
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(now);
  }

  /** Subtle royal chime shimmer when the doors swing open */
  playRevealChime() {
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const freqs = [523.25, 659.25, 783.99, 1046.5];
    const now = ctx.currentTime;

    freqs.forEach((f, idx) => {
      const start = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.055, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + 1.1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.15);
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
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.75);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.8);
    });
  }
}
