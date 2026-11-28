/**
 * Single-Instance Wedding Audio Engine (Web Audio Primary + HTMLAudio Fallback).
 * Guarantees:
 * 1) Strictly SILENT before the ribbon is cut (`ribbonCut` gate + zero pre-cut <audio>.play()).
 * 2) Step-1 Seal Tap unlocks Web Audio silently on iOS Safari via a 1-sample zero-amplitude buffer.
 * 3) Hard single-backend lock (`_activeBackend`) guarantees the song NEVER plays twice at once.
 */
export class WeddingAudioEngine {
  constructor({ audioEl, src, defaultVolume = 0.85, onStateChange = () => {} }) {
    this.src = src;
    this.targetVolume = defaultVolume;
    this.onStateChange = onStateChange;

    this.ribbonCut = false;
    this.userPaused = false;
    this.isPlaying = false;
    this._activeBackend = null; // "webaudio" | "htmlaudio" | null
    this._htmlStarting = false;

    // Web Audio state
    this.ctx = null;
    this.masterGain = null;
    this.audioBuffer = null;
    this.bufferSource = null;
    this._rawArrayBuffer = null;
    this._decoding = false;
    this._ctxUnlocked = false;
    this._startTime = 0;
    this._pauseOffset = 0;

    // HTMLAudio fallback element (never played until ribbon is cut!)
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
      if (!this.ribbonCut || this._activeBackend === "webaudio") {
        this.audio.pause();
        return;
      }
      this._activeBackend = "htmlaudio";
      this.isPlaying = true;
      this._disarmPostCutUnlock();
      this.onStateChange(true);
    });

    this.audio.addEventListener("pause", () => {
      if (this._activeBackend === "htmlaudio") {
        this.isPlaying = false;
        this.onStateChange(false);
      }
    });

    this._postCutUnlockHandler = (e) => {
      if (!this.ribbonCut || this.userPaused || this.isPlaying) return;
      if (e.target && typeof e.target.closest === "function" && e.target.closest("#music-toggle")) {
        return;
      }
      this.ensurePlayingAfterCut();
    };

    // Quietly download MP3 bytes in background without touching playback
    this._preloadMp3Bytes();
  }

  async _preloadMp3Bytes() {
    if (!this.src || typeof fetch !== "function") return;
    try {
      const res = await fetch(this.src);
      if (!res.ok) return;
      this._rawArrayBuffer = await res.arrayBuffer();
      if (this.ctx) {
        this._tryDecodeBuffer();
      }
    } catch {
      // Will fall back to <audio> when ribbon is cut
    }
  }

  async _tryDecodeBuffer() {
    if (!this.ctx || !this._rawArrayBuffer || this.audioBuffer || this._decoding) return;
    this._decoding = true;
    try {
      const copy = this._rawArrayBuffer.slice(0);
      this.audioBuffer = await new Promise((resolve, reject) => {
        const ret = this.ctx.decodeAudioData(copy, resolve, reject);
        if (ret && typeof ret.then === "function") {
          ret.then(resolve, reject);
        }
      });
      this._rawArrayBuffer = null;

      // Only auto-start if ribbon is already cut AND no backend has started playing yet
      if (
        this.ribbonCut &&
        !this.userPaused &&
        !this.isPlaying &&
        !this._activeBackend &&
        !this._htmlStarting &&
        this.ctx.state === "running"
      ) {
        this._startWebAudio();
      }
    } catch {
      this.audioBuffer = null;
    } finally {
      this._decoding = false;
    }
  }

  /**
   * Called on Step-1 Seal Tap (or initial ribbon touch).
   * ONLY wakes Web Audio with an all-zero 1-sample silent buffer and decodes MP3 bytes.
   * NEVER calls <audio>.play() so zero music can ever start before the ribbon is cut!
   */
  unlockOnEntryTap() {
    this.unlockMixerSilently();
  }

  unlockMixerSilently() {
    const ctx = this._ensureCtx();
    if (ctx) {
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      if (!this._ctxUnlocked) {
        this._ctxUnlocked = true;
        try {
          const emptyBuf = ctx.createBuffer(1, 1, 22050);
          const s = ctx.createBufferSource();
          s.buffer = emptyBuf;
          s.connect(ctx.destination);
          s.start(0);
        } catch {
          this._ctxUnlocked = false;
        }
      }
    }
    this._tryDecodeBuffer();
  }

  /** Called ONLY at the exact moment the ribbon finishes cutting */
  startOnRibbonCut() {
    if (this.ribbonCut && (this.isPlaying || this._activeBackend)) return;
    this.ribbonCut = true;
    this.userPaused = false;
    this._pauseOffset = 0;

    this._armPostCutUnlock();

    const ctx = this._ensureCtx();
    if (ctx && ctx.state === "suspended") {
      ctx.resume()
        .then(() => {
          if (
            this.ribbonCut &&
            !this.userPaused &&
            !this.isPlaying &&
            !this._activeBackend &&
            this.audioBuffer
          ) {
            this._startWebAudio();
          }
        })
        .catch(() => {});
    }

    if (this.audioBuffer && ctx) {
      this._startWebAudio();
    } else if (this._decoding || this._rawArrayBuffer) {
      // Decoding already in progress from Step 1 — wait up to 450ms for Web Audio before falling back
      this._tryDecodeBuffer();
      setTimeout(() => {
        if (this.ribbonCut && !this.userPaused && !this.isPlaying && !this._activeBackend) {
          this._startHtmlAudio();
        }
      }, 450);
    } else {
      this._startHtmlAudio();
    }
  }

  /** Called inside touchend/pointerup right after ribbon cut if audio hasn't started yet */
  ensurePlayingAfterCut() {
    if (!this.ribbonCut || this.userPaused || this.isPlaying || this._htmlStarting) return;
    if (this._activeBackend === "webaudio" && this.bufferSource) return;

    const ctx = this._ensureCtx();
    if (ctx && ctx.state === "suspended") {
      ctx.resume()
        .then(() => {
          if (
            this.ribbonCut &&
            !this.userPaused &&
            !this.isPlaying &&
            !this._activeBackend &&
            this.audioBuffer
          ) {
            this._startWebAudio();
          }
        })
        .catch(() => {});
    }

    if (this.audioBuffer && ctx && ctx.state === "running") {
      this._startWebAudio();
    } else if (!this._decoding && !this._rawArrayBuffer) {
      this._startHtmlAudio();
    }
  }

  _startWebAudio() {
    if (!this.ribbonCut || this.userPaused || !this.audioBuffer) return;
    if (this._activeBackend === "htmlaudio" && !this.audio.paused) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;

    // Stop any previous source and ensure <audio> is completely paused
    this._stopBufferSource();
    this._htmlStarting = false;
    if (!this.audio.paused) {
      this.audio.pause();
    }

    const gain = this.masterGain || ctx.createGain();
    this.masterGain = gain;
    gain.gain.setValueAtTime(this.targetVolume, ctx.currentTime);
    gain.connect(ctx.destination);

    const src = ctx.createBufferSource();
    src.buffer = this.audioBuffer;
    src.loop = true;
    src.connect(gain);

    const offset = this._pauseOffset % this.audioBuffer.duration;
    this._startTime = ctx.currentTime - offset;
    src.start(0, offset);

    this.bufferSource = src;
    this._activeBackend = "webaudio";
    this.isPlaying = true;
    this._disarmPostCutUnlock();
    this.onStateChange(true);
  }

  _stopBufferSource() {
    if (this.bufferSource) {
      try {
        this.bufferSource.stop();
        this.bufferSource.disconnect();
      } catch {
        // ignore if already stopped
      }
      this.bufferSource = null;
    }
  }

  _startHtmlAudio() {
    if (!this.ribbonCut || this.userPaused || this.isPlaying || this._htmlStarting) return;
    if (this._activeBackend === "webaudio") return;

    this._stopBufferSource();
    this._activeBackend = "htmlaudio";
    this._htmlStarting = true;
    this.audio.muted = false;
    try {
      this.audio.volume = this.targetVolume;
    } catch {
      // ignore on iOS
    }

    const p = this.audio.play();
    if (p && typeof p.then === "function") {
      p.then(() => {
        this._htmlStarting = false;
        if (!this.ribbonCut || this.userPaused || this._activeBackend !== "htmlaudio") {
          this.audio.pause();
          return;
        }
        this.isPlaying = true;
        this._disarmPostCutUnlock();
        this.onStateChange(true);
      }).catch(() => {
        this._htmlStarting = false;
        this._activeBackend = null;
        if (!this.isPlaying) {
          this.onStateChange(false);
        }
      });
    } else {
      this._htmlStarting = false;
    }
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

  pauseMusic() {
    this.userPaused = true;
    this._disarmPostCutUnlock();

    if (this._activeBackend === "webaudio" && this.ctx && this.bufferSource) {
      this._pauseOffset = Math.max(0, this.ctx.currentTime - this._startTime);
      this._stopBufferSource();
    }
    this._htmlStarting = false;
    if (!this.audio.paused) {
      this.audio.pause();
    }

    this.isPlaying = false;
    this.onStateChange(false);
  }

  startMusicManual() {
    this.ribbonCut = true;
    this.userPaused = false;
    const ctx = this._ensureCtx();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    if (this._activeBackend === "htmlaudio") {
      this._activeBackend = null;
      this._startHtmlAudio();
    } else if (this.audioBuffer && ctx) {
      this._startWebAudio();
    } else {
      this._activeBackend = null;
      this._startHtmlAudio();
    }
  }

  toggleMusic() {
    if (this.isPlaying) {
      this.pauseMusic();
    } else {
      this.startMusicManual();
    }
    return this.isPlaying;
  }

  resetForRibbon() {
    this.ribbonCut = false;
    this.userPaused = false;
    this._pauseOffset = 0;
    this._activeBackend = null;
    this._htmlStarting = false;
    this._disarmPostCutUnlock();
    this._stopBufferSource();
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
    return this.ctx;
  }

  /** Crisp metallic scissor snip */
  playSnipSFX() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});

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
    if (ctx.state === "suspended") ctx.resume().catch(() => {});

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
