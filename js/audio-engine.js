/**
 * Luxury Wedding Audio & Web Audio SFX Engine.
 * Strictly NEVER plays or primes the wedding song before the ribbon is cut.
 * Starts playback only inside `startOnRibbonCut()` (and `ensurePlayingAfterCut()`
 * on swipe release / post-cut tap as a mobile Safari/Chrome safeguard).
 */
export class WeddingAudioEngine {
  constructor({ audioEl, src, defaultVolume = 0.85, onStateChange = () => {} }) {
    this.src = src;
    this.targetVolume = defaultVolume;
    this.onStateChange = onStateChange;
    this.userPaused = false;
    this.ribbonCut = false;
    this.isPlaying = false;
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
        this.audio.pause();
        return;
      }
      this.isPlaying = true;
      this.onStateChange(true);
    });

    this.audio.addEventListener("pause", () => {
      this.isPlaying = false;
      this.onStateChange(false);
    });

    // If the strict mobile browser blocked play() during pointermove, unlock on the very next post-cut gesture
    this._postCutUnlockHandler = (e) => {
      if (!this.ribbonCut || this.userPaused) return;
      if (e.target && typeof e.target.closest === "function" && e.target.closest("#music-toggle")) {
        return;
      }
      if (this.audio.paused) {
        this._playAudible();
      } else {
        this._disarmPostCutUnlock();
      }
    };
  }

  _armPostCutUnlock() {
    if (this._postCutArmed) return;
    this._postCutArmed = true;
    ["touchend", "pointerup", "click"].forEach((evt) => {
      window.addEventListener(evt, this._postCutUnlockHandler, { capture: true, passive: true });
    });
  }

  _disarmPostCutUnlock() {
    if (!this._postCutArmed) return;
    this._postCutArmed = false;
    ["touchend", "pointerup", "click"].forEach((evt) => {
      window.removeEventListener(evt, this._postCutUnlockHandler, { capture: true });
    });
  }

  /** Called ONLY when the ribbon finishes cutting */
  startOnRibbonCut() {
    this.ribbonCut = true;
    this.userPaused = false;
    this._playAudible();
  }

  /** Called on touchend/pointerup right after ribbon cut completes */
  ensurePlayingAfterCut() {
    if (!this.ribbonCut || this.userPaused) return;
    if (this.audio.paused) {
      this._playAudible();
    }
  }

  _playAudible() {
    if (!this.ribbonCut || this.userPaused) return;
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
        this._disarmPostCutUnlock();
        this.onStateChange(true);
      }).catch(() => {
        // Mobile browser disallowed pointermove play(); arm touchend/pointerup right after cut
        this.isPlaying = false;
        this._armPostCutUnlock();
        this.onStateChange(false);
      });
    } else {
      this.isPlaying = !this.audio.paused;
      if (this.isPlaying) this._disarmPostCutUnlock();
      this.onStateChange(this.isPlaying);
    }
  }

  pauseMusic() {
    this.userPaused = true;
    this._disarmPostCutUnlock();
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
    this._disarmPostCutUnlock();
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
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  /** Delicate golden sparkle chime for floral showers & confirmations */
  playPetalBurstSFX() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 987.77];
    const now = ctx.currentTime;
    notes.forEach((f, i) => {
      const t = now + i * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.05, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.7);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.75);
    });
  }
}
