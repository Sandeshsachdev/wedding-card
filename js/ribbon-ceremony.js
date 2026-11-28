/**
 * Interactive "Cut the Ribbon" Opening Ceremony.
 * Tracks pointer/touch swipe across the silk ribbon with golden scissors,
 * renders a live gold cut-spark trail, snips the ribbon cleanly in half,
 * swings open the 3D palace doors, and triggers music + 7s side red flower shower.
 */
export class RibbonCeremony {
  constructor({ overlay, ribbonZone, scissorsEl, ribbonLeft, ribbonRight, bowEl, cutLineCanvas, onFirstTouch, onCutRelease, onComplete }) {
    this.overlay = overlay;
    this.ribbonZone = ribbonZone;
    this.scissorsEl = scissorsEl;
    this.ribbonLeft = ribbonLeft;
    this.ribbonRight = ribbonRight;
    this.bowEl = bowEl;
    this.cutLineCanvas = cutLineCanvas;
    this.onFirstTouch = onFirstTouch;
    this.onCutRelease = onCutRelease;
    this.onComplete = onComplete;

    this.ctx = cutLineCanvas ? cutLineCanvas.getContext("2d") : null;
    this.isSwiping = false;
    this.isCut = false;
    this.startX = null;
    this.minX = Infinity;
    this.maxX = -Infinity;
    this.trailPoints = [];
    this.sparks = [];
    this.rafId = null;

    this._bindEvents();
    this._resizeCanvas();
    window.addEventListener("resize", () => this._resizeCanvas());
  }

  _resizeCanvas() {
    if (!this.cutLineCanvas || !this.ribbonZone) return;
    const rect = this.ribbonZone.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvasW = rect.width || 400;
    this.canvasH = rect.height || 180;
    this.cutLineCanvas.width = Math.floor(this.canvasW * dpr);
    this.cutLineCanvas.height = Math.floor(this.canvasH * dpr);
    if (this.ctx) this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _bindEvents() {
    const zone = this.ribbonZone;
    if (!zone) return;

    zone.addEventListener("pointerdown", (e) => {
      if (this.onFirstTouch) this.onFirstTouch();
      if (this.isCut) return;
      this.isSwiping = true;
      zone.setPointerCapture(e.pointerId);
      const rect = zone.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      this.startX = x;
      this.minX = x;
      this.maxX = x;
      this.trailPoints = [{ x, y, life: 1 }];
      this._moveScissors(x, y, true);
      this._spawnSparks(x, y, 6);
      this._startTrailLoop();
    });

    zone.addEventListener("pointermove", (e) => {
      if (!this.isSwiping || this.isCut) return;
      const rect = zone.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));

      this.minX = Math.min(this.minX, x);
      this.maxX = Math.max(this.maxX, x);
      this.trailPoints.push({ x, y, life: 1 });
      this._moveScissors(x, y, true);

      const span = this.maxX - this.minX;
      const ratio = Math.min(1, span / Math.max(120, rect.width * 0.42));
      this.ribbonZone.style.setProperty("--cut-progress", ratio.toFixed(3));

      if (Math.random() < 0.65) {
        this._spawnSparks(x, y, 2);
      }

      if (span >= Math.max(95, rect.width * 0.38)) {
        this._executeCut(x, y);
      }
    });

    const endSwipe = () => {
      if (this.isCut && this.onCutRelease) {
        this.onCutRelease();
      }
      if (!this.isSwiping || this.isCut) return;
      this.isSwiping = false;
      this.scissorsEl.classList.remove("is-cutting");
    };

    zone.addEventListener("pointerup", endSwipe);
    zone.addEventListener("pointercancel", endSwipe);
    zone.addEventListener("touchend", () => {
      if (this.isCut && this.onCutRelease) {
        this.onCutRelease();
      }
    }, { passive: true });

    if (this.scissorsEl) {
      this.scissorsEl.addEventListener("click", (e) => {
        if (this.onFirstTouch) this.onFirstTouch();
        if (this.isCut) return;
        const span = this.maxX - this.minX;
        if (!Number.isFinite(span) || span < 18) {
          e.stopPropagation();
          this._autoSwipeAndCut();
        }
      });
    }
  }

  _moveScissors(x, y, isCutting) {
    if (!this.scissorsEl) return;
    const rect = this.ribbonZone.getBoundingClientRect();
    const pctX = (x / Math.max(1, rect.width)) * 100;
    const offsetY = y - rect.height / 2;
    this.scissorsEl.style.left = `${Math.max(8, Math.min(92, pctX))}%`;
    this.scissorsEl.style.transform = `translate(-50%, calc(-50% + ${offsetY * 0.45}px))`;
    if (isCutting) {
      this.scissorsEl.classList.add("is-cutting");
    }
  }

  _autoSwipeAndCut() {
    if (this.onFirstTouch) this.onFirstTouch();
    if (this.isCut) return;
    const rect = this.ribbonZone.getBoundingClientRect();
    const midY = rect.height * 0.5;
    let step = 0;
    const steps = 16;
    this._startTrailLoop();

    const tick = () => {
      if (this.isCut) return;
      step++;
      const p = step / steps;
      const x = rect.width * (0.22 + 0.56 * p);
      this.trailPoints.push({ x, y: midY, life: 1 });
      this._moveScissors(x, midY, true);
      this._spawnSparks(x, midY, 3);
      if (step < steps) {
        requestAnimationFrame(tick);
      } else {
        this._executeCut(x, midY);
      }
    };
    requestAnimationFrame(tick);
  }

  _spawnSparks(x, y, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 1 + Math.random() * 3.8;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 0.8,
        size: 1.5 + Math.random() * 2.5,
        life: 1,
        decay: 0.03 + Math.random() * 0.025,
      });
    }
  }

  _startTrailLoop() {
    if (this.rafId) return;
    const render = () => {
      if (!this.ctx) {
        this.rafId = null;
        return;
      }
      this.ctx.clearRect(0, 0, this.canvasW, this.canvasH);

      for (let i = this.trailPoints.length - 1; i >= 0; i--) {
        this.trailPoints[i].life -= 0.045;
        if (this.trailPoints[i].life <= 0) this.trailPoints.splice(i, 1);
      }

      if (this.trailPoints.length > 1) {
        this.ctx.save();
        this.ctx.lineCap = "round";
        this.ctx.lineJoin = "round";
        for (let i = 1; i < this.trailPoints.length; i++) {
          const p0 = this.trailPoints[i - 1];
          const p1 = this.trailPoints[i];
          this.ctx.strokeStyle = `rgba(243, 216, 120, ${Math.max(0, p1.life * 0.9)})`;
          this.ctx.shadowColor = "#F3D878";
          this.ctx.shadowBlur = 12;
          this.ctx.lineWidth = 3 * p1.life;
          this.ctx.beginPath();
          this.ctx.moveTo(p0.x, p0.y);
          this.ctx.lineTo(p1.x, p1.y);
          this.ctx.stroke();
        }
        this.ctx.restore();
      }

      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vy += 0.08;
        s.life -= s.decay;
        if (s.life <= 0) {
          this.sparks.splice(i, 1);
        } else {
          this.ctx.save();
          this.ctx.globalAlpha = s.life;
          this.ctx.fillStyle = "#FFF0B8";
          this.ctx.shadowColor = "#D4AF37";
          this.ctx.shadowBlur = 8;
          this.ctx.beginPath();
          this.ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          this.ctx.fill();
          this.ctx.restore();
        }
      }

      if (this.isSwiping || this.trailPoints.length > 0 || this.sparks.length > 0) {
        this.rafId = requestAnimationFrame(render);
      } else {
        this.rafId = null;
      }
    };
    this.rafId = requestAnimationFrame(render);
  }

  _executeCut(cutX, cutY) {
    if (this.isCut) return;
    this.isCut = true;
    this.isSwiping = false;
    this._spawnSparks(cutX, cutY, 34);

    const zoneRect = this.ribbonZone.getBoundingClientRect();
    const overlayRect = this.overlay.getBoundingClientRect();
    const globalX = zoneRect.left - overlayRect.left + cutX;
    const globalY = zoneRect.top - overlayRect.top + cutY;

    this.overlay.classList.add("is-ribbon-cut");
    if (this.onComplete) {
      this.onComplete({ burstX: globalX, burstY: globalY });
    }
  }

  reset() {
    this.isCut = false;
    this.isSwiping = false;
    this.minX = Infinity;
    this.maxX = -Infinity;
    this.trailPoints = [];
    this.sparks = [];
    this.ribbonZone.style.setProperty("--cut-progress", "0");
    if (this.scissorsEl) {
      this.scissorsEl.style.left = "20%";
      this.scissorsEl.style.transform = "translate(-50%, -50%)";
      this.scissorsEl.classList.remove("is-cutting");
    }
    this.overlay.classList.remove("is-ribbon-cut", "is-doors-open", "is-hidden");
    this.overlay.setAttribute("aria-hidden", "false");
  }
}
