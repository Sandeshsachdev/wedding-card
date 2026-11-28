/**
 * 60fps Canvas Particle System:
 * 1) Dual-Side 7-Second Red Flower & Rose Petal Shower (left & right flanks throwing flowers over the couple)
 * 2) Continuous Ambient Falling Rose Petals & Gold Leaf
 * 3) Interactive Burst Explosions
 */
export class PetalsCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.particles = [];
    this.burstParticles = [];
    this.running = false;
    this.ambientEnabled = false;
    this.sideShowerEnd = 0;
    this.sideShowerDuration = 7000;
    this.lastFrameTime = 0;
    this.spawnAccumulator = 0;
    this.rafId = null;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.ambientPalette = [
      { type: "petal", fill: "#B30E2A", edge: "#E62243", dark: "#4F0411", alpha: 0.9 },
      { type: "petal", fill: "#8A0A20", edge: "#C91837", dark: "#3D030D", alpha: 0.9 },
      { type: "petal", fill: "#D41637", edge: "#FF4262", dark: "#680617", alpha: 0.86 },
      { type: "gold", fill: "#E7C45E", edge: "#FFF0B3", alpha: 0.85 },
      { type: "gold", fill: "#C99B2B", edge: "#F6DA81", alpha: 0.8 },
    ];

    this.redFlowerPalette = [
      { fill: "#D91134", edge: "#FF4766", dark: "#6B0416" },
      { fill: "#BE0B29", edge: "#EB2445", dark: "#540310" },
      { fill: "#E61C3E", edge: "#FF5C78", dark: "#780619" },
      { fill: "#A10721", edge: "#D61A3A", dark: "#45020D" },
    ];

    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize() {
    const rect = this.canvas.parentElement
      ? this.canvas.parentElement.getBoundingClientRect()
      : { width: window.innerWidth, height: window.innerHeight };
    this.width = Math.max(320, rect.width || window.innerWidth);
    this.height = Math.max(480, rect.height || window.innerHeight);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  _createAmbientParticle(spawnAtTop = false) {
    const pick = this.ambientPalette[Math.floor(Math.random() * this.ambientPalette.length)];
    const isGold = pick.type === "gold";
    return {
      ...pick,
      x: Math.random() * this.width,
      y: spawnAtTop ? -24 - Math.random() * 80 : Math.random() * this.height,
      size: isGold ? 2.5 + Math.random() * 3.8 : 7.5 + Math.random() * 8,
      vy: isGold ? 0.5 + Math.random() * 0.8 : 0.85 + Math.random() * 1.25,
      vx: (Math.random() - 0.5) * 0.5,
      swayAmp: 0.35 + Math.random() * 0.95,
      swayFreq: 0.009 + Math.random() * 0.015,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.038,
      flip: Math.random() * Math.PI * 2,
      vFlip: 0.02 + Math.random() * 0.038,
    };
  }

  startAmbient(count = 40) {
    this.ambientEnabled = true;
    if (this.particles.length === 0) {
      for (let i = 0; i < count; i++) {
        this.particles.push(this._createAmbientParticle(false));
      }
    }
    this._ensureRunning();
  }

  /**
   * 7-second dramatic dual-side red flower shower:
   * Launches continuous arcs of whole red rose blooms & crimson petals from both
   * left & right edges raining inward over the couple.
   */
  startSideRedFlowerShower(durationMs = 7000) {
    const now = performance.now();
    this.sideShowerDuration = durationMs;
    this.sideShowerEnd = now + durationMs;

    // Immediate opening celebratory double-side volley
    for (let i = 0; i < 34; i++) {
      this._spawnSideThrow("left", 1.15);
      this._spawnSideThrow("right", 1.15);
    }

    this._ensureRunning();
  }

  _spawnSideThrow(side, powerScale = 1.0) {
    const fromLeft = side === "left";
    const startX = fromLeft ? -10 - Math.random() * 14 : this.width + 10 + Math.random() * 14;
    const startY = this.height * (0.08 + Math.random() * 0.54);

    // Scale horizontal velocity to stage width so flowers arc nicely across the center couple
    const baseSpeed = this.width * (0.0075 + Math.random() * 0.0145) * powerScale;
    const vx = fromLeft ? baseSpeed : -baseSpeed;
    const vy = -2.2 - Math.random() * 3.8;

    const roll = Math.random();
    const isSpark = roll < 0.08;
    const isWholeFlower = !isSpark && roll < 0.44;
    const tone = this.redFlowerPalette[Math.floor(Math.random() * this.redFlowerPalette.length)];

    this.burstParticles.push({
      type: isSpark ? "spark" : isWholeFlower ? "red-flower" : "petal",
      fill: isSpark ? "#FFF0B8" : tone.fill,
      edge: isSpark ? "#FFFBE6" : tone.edge,
      dark: tone.dark || "#4A020E",
      x: startX,
      y: startY,
      vx,
      vy,
      gravity: isSpark ? 0.055 : isWholeFlower ? 0.078 : 0.062,
      drag: isWholeFlower ? 0.989 : 0.986,
      swayAmp: isWholeFlower ? 0.28 : 0.55,
      phase: Math.random() * Math.PI * 2,
      size: isSpark
        ? 2.4 + Math.random() * 3.4
        : isWholeFlower
          ? 9.5 + Math.random() * 6.5
          : 7.5 + Math.random() * 7.5,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.11,
      flip: Math.random() * Math.PI * 2,
      vFlip: isWholeFlower ? 0.035 + Math.random() * 0.04 : 0.07 + Math.random() * 0.07,
      life: 1.0,
      decay: 0.0038 + Math.random() * 0.003,
    });
  }

  /** Launch a radial burst of red flowers & golden sparks from (x, y) */
  burst(x, y, count = 48) {
    for (let i = 0; i < count; i++) {
      const roll = Math.random();
      const isSpark = roll < 0.34;
      const isFlower = !isSpark && roll < 0.62;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.8 + Math.random() * 6.2;
      const tone = this.redFlowerPalette[Math.floor(Math.random() * this.redFlowerPalette.length)];
      this.burstParticles.push({
        type: isSpark ? "spark" : isFlower ? "red-flower" : "petal",
        fill: isSpark ? "#F5DA82" : tone.fill,
        edge: isSpark ? "#FFF7D6" : tone.edge,
        dark: tone.dark,
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.8,
        gravity: isSpark ? 0.065 : 0.055,
        drag: 0.978,
        swayAmp: 0.35,
        phase: Math.random() * Math.PI * 2,
        size: isSpark ? 2.4 + Math.random() * 3.6 : isFlower ? 9 + Math.random() * 5 : 7 + Math.random() * 7.5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.14,
        flip: Math.random() * Math.PI * 2,
        vFlip: 0.06 + Math.random() * 0.07,
        life: 1.0,
        decay: isSpark ? 0.013 + Math.random() * 0.01 : 0.0075 + Math.random() * 0.006,
      });
    }
    this._ensureRunning();
  }

  _ensureRunning() {
    if (!this.running) {
      this.running = true;
      this.lastFrameTime = performance.now();
      this._loop(this.lastFrameTime);
    }
  }

  _drawParticle(p, alphaOverride) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    const scaleY = p.type === "red-flower" ? 0.68 + 0.32 * Math.abs(Math.cos(p.flip)) : 0.35 + 0.65 * Math.abs(Math.cos(p.flip));
    ctx.scale(1, scaleY);
    ctx.globalAlpha = alphaOverride !== undefined ? alphaOverride : p.alpha;

    if (p.type === "spark" || p.type === "gold") {
      const s = p.size;
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 1.4);
      grad.addColorStop(0, p.edge);
      grad.addColorStop(0.5, p.fill);
      grad.addColorStop(1, "rgba(212, 175, 55, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.4);
      ctx.lineTo(s * 0.55, 0);
      ctx.lineTo(0, s * 1.4);
      ctx.lineTo(-s * 0.55, 0);
      ctx.closePath();
      ctx.fill();
    } else if (p.type === "red-flower") {
      // Multi-petal lush crimson/red rose blossom
      const r = p.size;
      const petals = 5;
      for (let i = 0; i < petals; i++) {
        const ang = (i * Math.PI * 2) / petals;
        ctx.save();
        ctx.rotate(ang);
        const grad = ctx.createRadialGradient(0, -r * 0.45, r * 0.1, 0, -r * 0.45, r * 0.65);
        grad.addColorStop(0, p.edge);
        grad.addColorStop(0.6, p.fill);
        grad.addColorStop(1, p.dark);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.48, r * 0.42, r * 0.54, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Inner layered rose swirl + warm gold center
      ctx.fillStyle = p.dark;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#F5D06B";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Curved organic red rose petal
      const s = p.size;
      const grad = ctx.createLinearGradient(-s, -s, s, s);
      grad.addColorStop(0, p.edge);
      grad.addColorStop(0.55, p.fill);
      grad.addColorStop(1, p.dark || "#3D030D");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 0.95, -s * 0.85, s * 1.05, s * 0.45, 0, s);
      ctx.bezierCurveTo(-s * 0.95, s * 0.55, -s * 0.85, -s * 0.65, 0, -s);
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 220, 175, 0.18)";
      ctx.lineWidth = 0.55;
      ctx.stroke();
    }

    ctx.restore();
  }

  _loop(now) {
    const dt = Math.min(48, Math.max(8, now - (this.lastFrameTime || now)));
    this.lastFrameTime = now;

    this.ctx.clearRect(0, 0, this.width, this.height);

    // 1. Dual-side 7-second red flower shower emitter
    if (now < this.sideShowerEnd) {
      const remaining = this.sideShowerEnd - now;
      // Smoothly taper intensity in the final 1.2s of the 7-second shower
      const intensity = remaining < 1200 ? remaining / 1200 : 1.0;
      this.spawnAccumulator += (dt / 16.67) * 2.1 * intensity;

      while (this.spawnAccumulator >= 1) {
        this.spawnAccumulator -= 1;
        this._spawnSideThrow("left", 0.85 + Math.random() * 0.35);
        this._spawnSideThrow("right", 0.85 + Math.random() * 0.35);
      }
    }

    // 2. Ambient falling petals & gold leaf
    if (this.ambientEnabled) {
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        p.phase += p.swayFreq;
        p.x += p.vx + Math.sin(p.phase) * p.swayAmp;
        p.y += p.vy;
        p.rot += p.vRot;
        p.flip += p.vFlip;

        if (p.y > this.height + 26 || p.x < -34 || p.x > this.width + 34) {
          this.particles[i] = this._createAmbientParticle(true);
        } else {
          this._drawParticle(p);
        }
      }
    }

    // 3. Thrown red flowers & burst particles
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const b = this.burstParticles[i];
      b.phase = (b.phase || 0) + 0.045;
      b.vx *= b.drag;
      b.vy = b.vy * b.drag + b.gravity;
      b.x += b.vx + Math.sin(b.phase) * (b.swayAmp || 0);
      b.y += b.vy;
      b.rot += b.vRot;
      b.flip += b.vFlip;
      b.life -= b.decay;

      if (b.life <= 0 || b.y > this.height + 46) {
        this.burstParticles.splice(i, 1);
      } else {
        this._drawParticle(b, Math.min(0.96, Math.max(0, b.life * 1.15)));
      }
    }

    if (this.ambientEnabled || this.burstParticles.length > 0 || now < this.sideShowerEnd) {
      this.rafId = requestAnimationFrame((t) => this._loop(t));
    } else {
      this.running = false;
      this.rafId = null;
    }
  }
}
