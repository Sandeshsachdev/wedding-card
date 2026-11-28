/**
 * High-Performance 60fps Offscreen Sprite-Cached Particle System:
 * Pre-renders red rose flowers, red petals, and gold sparks onto offscreen canvases once,
 * then composites via hardware-accelerated drawImage() with capped budgets for zero mobile lag.
 */
export class PetalsCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: true });
    this.particles = [];
    this.burstParticles = [];
    this.running = false;
    this.ambientEnabled = false;
    this.sideShowerEnd = 0;
    this.lastFrameTime = 0;
    this.spawnAccumulator = 0;
    this.rafId = null;

    // Cap DPR at 1.5 for crisp visuals without over-filling mobile GPU memory
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.maxBurstParticles = 88;
    this.maxAmbientParticles = 24;

    this.sprites = this._buildSpriteCache();
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  /** Pre-render flower/petal/spark sprites ONCE to avoid per-frame gradient & path overhead */
  _buildSpriteCache() {
    const flowerTones = [
      { fill: "#D91134", edge: "#FF4766", dark: "#6B0416" },
      { fill: "#BE0B29", edge: "#EB2445", dark: "#540310" },
      { fill: "#E61C3E", edge: "#FF5C78", dark: "#780619" },
    ];

    const makeCanvas = (size) => {
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      return [c, c.getContext("2d")];
    };

    const redFlowers = flowerTones.map((tone) => {
      const [c, g] = makeCanvas(56);
      const r = 20;
      g.translate(28, 28);
      for (let i = 0; i < 5; i++) {
        g.save();
        g.rotate((i * Math.PI * 2) / 5);
        const grad = g.createRadialGradient(0, -r * 0.45, r * 0.1, 0, -r * 0.45, r * 0.65);
        grad.addColorStop(0, tone.edge);
        grad.addColorStop(0.6, tone.fill);
        grad.addColorStop(1, tone.dark);
        g.fillStyle = grad;
        g.beginPath();
        g.ellipse(0, -r * 0.48, r * 0.42, r * 0.54, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      g.fillStyle = tone.dark;
      g.beginPath();
      g.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#F5D06B";
      g.beginPath();
      g.arc(0, 0, r * 0.12, 0, Math.PI * 2);
      g.fill();
      return c;
    });

    const redPetals = flowerTones.map((tone) => {
      const [c, g] = makeCanvas(38);
      const s = 14;
      g.translate(19, 19);
      const grad = g.createLinearGradient(-s, -s, s, s);
      grad.addColorStop(0, tone.edge);
      grad.addColorStop(0.55, tone.fill);
      grad.addColorStop(1, tone.dark);
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(0, -s);
      g.bezierCurveTo(s * 0.95, -s * 0.85, s * 1.05, s * 0.45, 0, s);
      g.bezierCurveTo(-s * 0.95, s * 0.55, -s * 0.85, -s * 0.65, 0, -s);
      g.fill();
      return c;
    });

    const [goldSpark, sg] = makeCanvas(24);
    sg.translate(12, 12);
    const sGrad = sg.createRadialGradient(0, 0, 0, 0, 0, 10);
    sGrad.addColorStop(0, "#FFFBE6");
    sGrad.addColorStop(0.5, "#E7C45E");
    sGrad.addColorStop(1, "rgba(212, 175, 55, 0)");
    sg.fillStyle = sGrad;
    sg.beginPath();
    sg.moveTo(0, -10);
    sg.lineTo(4, 0);
    sg.lineTo(0, 10);
    sg.lineTo(-4, 0);
    sg.closePath();
    sg.fill();

    return { redFlowers, redPetals, goldSpark };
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
    const isGold = Math.random() < 0.25;
    const sprite = isGold
      ? this.sprites.goldSpark
      : this.sprites.redPetals[Math.floor(Math.random() * this.sprites.redPetals.length)];

    return {
      sprite,
      drawSize: isGold ? 10 + Math.random() * 6 : 16 + Math.random() * 12,
      isFlower: false,
      x: Math.random() * this.width,
      y: spawnAtTop ? -24 - Math.random() * 60 : Math.random() * this.height,
      vy: isGold ? 0.55 + Math.random() * 0.7 : 0.9 + Math.random() * 1.1,
      vx: (Math.random() - 0.5) * 0.4,
      swayAmp: 0.35 + Math.random() * 0.65,
      swayFreq: 0.01 + Math.random() * 0.015,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.035,
      flip: Math.random() * Math.PI * 2,
      vFlip: 0.02 + Math.random() * 0.035,
      alpha: isGold ? 0.82 : 0.88,
    };
  }

  startAmbient(count = 24) {
    this.ambientEnabled = true;
    const target = Math.min(count, this.maxAmbientParticles);
    if (this.particles.length === 0) {
      for (let i = 0; i < target; i++) {
        this.particles.push(this._createAmbientParticle(false));
      }
    }
    this._ensureRunning();
  }

  /**
   * Smooth 7-second dual-side red flower shower from both left & right edges
   */
  startSideRedFlowerShower(durationMs = 7000) {
    const now = performance.now();
    this.sideShowerEnd = now + durationMs;

    // Crisp initial volley from both sides without overloading frame 1
    for (let i = 0; i < 16; i++) {
      this._spawnSideThrow("left", 1.1);
      this._spawnSideThrow("right", 1.1);
    }

    this._ensureRunning();
  }

  _spawnSideThrow(side, powerScale = 1.0) {
    if (this.burstParticles.length >= this.maxBurstParticles) {
      // Recycle oldest particle so active budget stays constant and smooth
      this.burstParticles.shift();
    }

    const fromLeft = side === "left";
    const startX = fromLeft ? -12 : this.width + 12;
    const startY = this.height * (0.08 + Math.random() * 0.52);

    const baseSpeed = this.width * (0.0075 + Math.random() * 0.0135) * powerScale;
    const vx = fromLeft ? baseSpeed : -baseSpeed;
    const vy = -2.2 - Math.random() * 3.4;

    const roll = Math.random();
    const isSpark = roll < 0.08;
    const isWholeFlower = !isSpark && roll < 0.45;
    const sprite = isSpark
      ? this.sprites.goldSpark
      : isWholeFlower
        ? this.sprites.redFlowers[Math.floor(Math.random() * this.sprites.redFlowers.length)]
        : this.sprites.redPetals[Math.floor(Math.random() * this.sprites.redPetals.length)];

    this.burstParticles.push({
      sprite,
      drawSize: isSpark ? 11 + Math.random() * 5 : isWholeFlower ? 24 + Math.random() * 12 : 18 + Math.random() * 11,
      isFlower: isWholeFlower,
      x: startX,
      y: startY,
      vx,
      vy,
      gravity: isSpark ? 0.055 : isWholeFlower ? 0.078 : 0.062,
      drag: 0.987,
      swayAmp: isWholeFlower ? 0.22 : 0.45,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.1,
      flip: Math.random() * Math.PI * 2,
      vFlip: isWholeFlower ? 0.035 : 0.065,
      life: 1.0,
      decay: 0.0046 + Math.random() * 0.003,
    });
  }

  /** Radial celebratory burst */
  burst(x, y, count = 32) {
    const capped = Math.min(count, 42);
    for (let i = 0; i < capped; i++) {
      if (this.burstParticles.length >= this.maxBurstParticles) {
        this.burstParticles.shift();
      }
      const roll = Math.random();
      const isSpark = roll < 0.32;
      const isFlower = !isSpark && roll < 0.62;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.8 + Math.random() * 5.6;
      const sprite = isSpark
        ? this.sprites.goldSpark
        : isFlower
          ? this.sprites.redFlowers[Math.floor(Math.random() * this.sprites.redFlowers.length)]
          : this.sprites.redPetals[Math.floor(Math.random() * this.sprites.redPetals.length)];

      this.burstParticles.push({
        sprite,
        drawSize: isSpark ? 11 + Math.random() * 5 : isFlower ? 23 + Math.random() * 10 : 18 + Math.random() * 10,
        isFlower,
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.7,
        gravity: 0.058,
        drag: 0.978,
        swayAmp: 0.28,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.12,
        flip: Math.random() * Math.PI * 2,
        vFlip: 0.055,
        life: 1.0,
        decay: 0.0085 + Math.random() * 0.006,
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

  _drawSprite(p, alpha) {
    const ctx = this.ctx;
    const scaleY = p.isFlower ? 0.72 + 0.28 * Math.abs(Math.cos(p.flip)) : 0.42 + 0.58 * Math.abs(Math.cos(p.flip));
    const half = p.drawSize * 0.5;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.scale(1, scaleY);
    ctx.drawImage(p.sprite, -half, -half, p.drawSize, p.drawSize);
    ctx.restore();
  }

  _loop(now) {
    const dt = Math.min(48, Math.max(8, now - (this.lastFrameTime || now)));
    const dtScale = dt / 16.67;
    this.lastFrameTime = now;

    this.ctx.clearRect(0, 0, this.width, this.height);

    // 1. Dual-side 7-second red flower emitter
    if (now < this.sideShowerEnd) {
      const remaining = this.sideShowerEnd - now;
      const intensity = remaining < 1200 ? remaining / 1200 : 1.0;
      this.spawnAccumulator += dtScale * 0.85 * intensity;

      while (this.spawnAccumulator >= 1) {
        this.spawnAccumulator -= 1;
        this._spawnSideThrow("left", 0.85 + Math.random() * 0.3);
        this._spawnSideThrow("right", 0.85 + Math.random() * 0.3);
      }
    }

    // 2. Ambient falling petals
    if (this.ambientEnabled) {
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        p.phase += p.swayFreq * dtScale;
        p.x += (p.vx + Math.sin(p.phase) * p.swayAmp) * dtScale;
        p.y += p.vy * dtScale;
        p.rot += p.vRot * dtScale;
        p.flip += p.vFlip * dtScale;

        if (p.y > this.height + 26 || p.x < -34 || p.x > this.width + 34) {
          this.particles[i] = this._createAmbientParticle(true);
        } else {
          this._drawSprite(p, p.alpha);
        }
      }
    }

    // 3. Thrown red flowers & burst particles
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const b = this.burstParticles[i];
      b.phase += 0.045 * dtScale;
      const dragPow = Math.pow(b.drag, dtScale);
      b.vx *= dragPow;
      b.vy = b.vy * dragPow + b.gravity * dtScale;
      b.x += (b.vx + Math.sin(b.phase) * b.swayAmp) * dtScale;
      b.y += b.vy * dtScale;
      b.rot += b.vRot * dtScale;
      b.flip += b.vFlip * dtScale;
      b.life -= b.decay * dtScale;

      if (b.life <= 0 || b.y > this.height + 46) {
        this.burstParticles.splice(i, 1);
      } else {
        this._drawSprite(b, Math.min(0.95, Math.max(0, b.life * 1.15)));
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
