/**
 * Dual-Backend Luxury Wedding Audio Engine (Web Audio Buffer + HTMLAudio Fallback).
 * - Never plays before the ribbon is cut (`ribbonCut` gate).
 * - Silently wakes AudioContext & preloads MP3 buffer during the initial touch/drag
 *   so Web Audio starts instantaneously the exact millisecond the ribbon cuts on mobile & PC.
 * - Falls back cleanly to <audio> on touchend/pointerup if buffer is still loading.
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

    // Web Audio state
    this.ctx = null;
    this.masterGain = null;
    this.audioBuffer = null;
    this.bufferSource = null;
    this._rawArrayBuffer = null;
    this._decoding = false;
    this._startTime = 0;
    this._pauseOffset = 0;

    // HTMLAudio fallback element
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
        if (!this.audio.muted) this.audio.pause();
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

    // Quietly preload MP3 bytes in background without touching playback
    this._preloadMp3Bytes();
  }

  async _preloadMp3Bytes() {
    if (!this.src || typeof fetch !== "function") return;
    try {
      const res = await fetch(this.src);
      if (!res.ok) return;
      this._rawArrayBuffer = await res.arrayBuffer();
      this._tryDecodeBuffer();
    } catch {
      // Fallback to <audio> element cleanly if fetch fails
    }
  }

  async _tryDecodeBuffer() {
    if (!this.ctx || !this._rawArrayBuffer || this.audioBuffer || this._decoding) return;
    this._decoding = true;
    try {
      // Pass a copy because decodeAudioData detaches the ArrayBuffer
      const copy = this._rawArrayBuffer.slice(0);
      this.audioBuffer = await new Promise((resolve, reject) => {
        const ret = this.ctx.decodeAudioData(copy, resolve, reject);
        if (ret && typeof ret.then === "function") {
          ret.then(resolve, reject);
        }
      });
      this._rawArrayBuffer = null;

      // If ribbon was already cut while decoding finished & music isn't playing yet, start immediately
      if (this.ribbonCut && !this.userPaused && !this.isPlaying && this.ctx.state === "running") {
        this._startWebAudio();
      }
    } catch {
      this.audioBuffer = null;
    } finally {
      this._decoding = false;
    }
  }

  /**
   * Called on pointerdown/touchstart when user begins interacting with the ribbon.
   * Silently wakes the Web Audio mixer & triggers background decode — produces ZERO sound.
   */
  /**
   * Called inside the Step-1 Wax Seal click handler (a full iOS Safari user gesture).
   * Silently unlocks BOTH Web Audio & <audio> so when the user subsequently swipes
   * across the ribbon, playback starts cleanly with zero sound before the cut.
   */
  unlockOnEntryTap() {
    this.unlockMixerSilently();
    if (this._htmlPrimed || this.ribbonCut) return;
    this._htmlPrimed = true;
    this.audio.muted = true;
    const p = this.audio.play();
    if (p && typeof p.then === "function") {
      p.then(() => {
        if (!this.ribbonCut) {
          this.audio.pause();
          try {
            this.audio.currentTime = 0;
          } catch {
            // ignore
          }
          this.audio.muted = false;
        }
      }).catch(() => {
        this.audio.muted = false;
        this._htmlPrimed = false;
      });
    } else {
      if (!this.ribbonCut) {
        this.audio.pause();
      }
      this.audio.muted = false;
    }
  }

  unlockMixerSilently() {
    const ctx = this._ensureCtx();
    if (ctx) {
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      // Play a 1-sample zero-amplitude buffer once so iOS Safari/WebKit permanently unlocks Web Audio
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

    // Gently nudge HTMLAudio buffering only if nothing has loaded yet (never calls play())
    if (this.audio.readyState === 0 && !this._loadNudged) {
      this._loadNudged = true;
      try {
        this.audio.load();
      } catch {
        // ignore
      }
    }
  }

  /** Called ONLY when the ribbon finishes cutting */
  startOnRibbonCut() {
    this.ribbonCut = true;
    this.userPaused = false;
    this._pauseOffset = 0;

    // Arm post-cut touchend/pointerup fallback immediately (zero async gap)
    this._armPostCutUnlock();

    const ctx = this._ensureCtx();
    if (ctx && ctx.state === "suspended") {
      ctx.resume()
        .then(() => {
          if (this.ribbonCut && !this.userPaused && !this.isPlaying && this.audioBuffer) {
            this._startWebAudio();
          }
        })
        .catch(() => {});
    }

    if (this.audioBuffer && ctx) {
      this._startWebAudio();
    } else {
      this._startHtmlAudio();
    }
  }

  /** Called synchronously inside touchend/pointerup right after ribbon cut */
  ensurePlayingAfterCut() {
    if (!this.ribbonCut || this.userPaused || this.isPlaying) return;
    const ctx = this._ensureCtx();
    if (ctx && ctx.state === "suspended") {
      ctx.resume()
        .then(() => {
          if (this.ribbonCut && !this.userPaused && !this.isPlaying && this.audioBuffer) {
            this._startWebAudio();
          }
        })
        .catch(() => {});
    }

    if (this.audioBuffer && ctx && ctx.state === "running") {
      this._startWebAudio();
    } else {
      this._startHtmlAudio();
    }
  }

  _startWebAudio() {
    if (!this.ribbonCut || this.userPaused || !this.audioBuffer) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;

    this._stopBufferSource();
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
        if (!this.ribbonCut || this.userPaused || this._activeBackend === "webaudio") {
          this.audio.pause();
          return;
        }
        this._activeBackend = "htmlaudio";
        this.isPlaying = true;
        this._disarmPostCutUnlock();
        this.onStateChange(true);
      }).catch(() => {
        if (!this.isPlaying) {
          this.onStateChange(false);
        }
      });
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

    if (this.audioBuffer && ctx) {
      this._startWebAudio();
    } else {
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
