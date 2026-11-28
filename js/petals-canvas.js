/**
 * 60fps Canvas Particle System for Falling Burgundy Rose Petals,
 * Marigold Flakes, and Shimmering Gold Dust.
 */
export class PetalsCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.particles = [];
    this.burstParticles = [];
    this.running = false;
    this.ambientEnabled = false;
    this.rafId = null;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.palette = [
      { type: "petal", fill: "#8A1230", edge: "#B8294B", alpha: 0.88 },
      { type: "petal", fill: "#62091E", edge: "#991A3B", alpha: 0.9 },
      { type: "petal", fill: "#A4193D", edge: "#D6456A", alpha: 0.82 },
      { type: "petal", fill: "#4B0616", edge: "#7D112C", alpha: 0.9 },
      { type: "gold", fill: "#E7C45E", edge: "#FFF0B3", alpha: 0.85 },
      { type: "gold", fill: "#C99B2B", edge: "#F6DA81", alpha: 0.8 },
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
    const pick = this.palette[Math.floor(Math.random() * this.palette.length)];
    const isGold = pick.type === "gold";
    return {
      ...pick,
      x: Math.random() * this.width,
      y: spawnAtTop ? -20 - Math.random() * 80 : Math.random() * this.height,
      size: isGold ? 2.5 + Math.random() * 3.8 : 7 + Math.random() * 8,
      vy: isGold ? 0.45 + Math.random() * 0.75 : 0.75 + Math.random() * 1.15,
      vx: (Math.random() - 0.5) * 0.45,
      swayAmp: 0.35 + Math.random() * 0.95,
      swayFreq: 0.008 + Math.random() * 0.015,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.035,
      flip: Math.random() * Math.PI * 2,
      vFlip: 0.02 + Math.random() * 0.035,
    };
  }

  startAmbient(count = 36) {
    this.ambientEnabled = true;
    if (this.particles.length === 0) {
      for (let i = 0; i < count; i++) {
        this.particles.push(this._createAmbientParticle(false));
      }
    }
    if (!this.running) {
      this.running = true;
      this._loop();
    }
  }

  /** Launch a celebratory burst of rose petals & golden sparks from (x, y) */
  burst(x, y, count = 48) {
    for (let i = 0; i < count; i++) {
      const isGold = Math.random() < 0.52;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.6 + Math.random() * 5.8;
      const pick = isGold
        ? { type: "spark", fill: "#F5DA82", edge: "#FFF7D6" }
        : this.palette[Math.floor(Math.random() * 4)];
      this.burstParticles.push({
        ...pick,
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.6,
        gravity: isGold ? 0.065 : 0.05,
        drag: 0.975,
        size: isGold ? 2.2 + Math.random() * 3.6 : 6.5 + Math.random() * 7.5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.14,
        flip: Math.random() * Math.PI * 2,
        vFlip: 0.08 + Math.random() * 0.08,
        life: 1.0,
        decay: isGold ? 0.014 + Math.random() * 0.01 : 0.0085 + Math.random() * 0.007,
      });
    }
    if (!this.running) {
      this.running = true;
      this._loop();
    }
  }

  _drawPetal(p, alphaOverride) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    const scaleY = 0.35 + 0.65 * Math.abs(Math.cos(p.flip));
    ctx.scale(1, scaleY);
    ctx.globalAlpha = alphaOverride !== undefined ? alphaOverride : p.alpha;

    if (p.type === "spark" || p.type === "gold") {
      // Shimmering 4-point diamond gold leaf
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
    } else {
      // Curved organic rose petal
      const s = p.size;
      const grad = ctx.createLinearGradient(-s, -s, s, s);
      grad.addColorStop(0, p.edge);
      grad.addColorStop(0.55, p.fill);
      grad.addColorStop(1, "#2A030C");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 0.95, -s * 0.85, s * 1.05, s * 0.45, 0, s);
      ctx.bezierCurveTo(-s * 0.95, s * 0.55, -s * 0.85, -s * 0.65, 0, -s);
      ctx.fill();

      ctx.strokeStyle = "rgba(243, 216, 120, 0.22)";
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }

    ctx.restore();
  }

  _loop() {
    this.ctx.clearRect(0, 0, this.width, this.height);

    // Ambient falling petals
    if (this.ambientEnabled) {
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        p.phase += p.swayFreq;
        p.x += p.vx + Math.sin(p.phase) * p.swayAmp;
        p.y += p.vy;
        p.rot += p.vRot;
        p.flip += p.vFlip;

        if (p.y > this.height + 24 || p.x < -30 || p.x > this.width + 30) {
          this.particles[i] = this._createAmbientParticle(true);
        } else {
          this._drawPetal(p);
        }
      }
    }

    // Burst particles
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const b = this.burstParticles[i];
      b.vx *= b.drag;
      b.vy = b.vy * b.drag + b.gravity;
      b.x += b.vx;
      b.y += b.vy;
      b.rot += b.vRot;
      b.flip += b.vFlip;
      b.life -= b.decay;

      if (b.life <= 0 || b.y > this.height + 40) {
        this.burstParticles.splice(i, 1);
      } else {
        this._drawPetal(b, Math.max(0, b.life));
      }
    }

    if (this.ambientEnabled || this.burstParticles.length > 0) {
      this.rafId = requestAnimationFrame(() => this._loop());
    } else {
      this.running = false;
      this.rafId = null;
    }
  }
}
