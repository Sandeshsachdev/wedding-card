/**
 * Interactive "Cut the Ribbon" Opening Ceremony.
 * Strictly requires a genuine swipe cut across the ribbon (clicking/tapping scissors
 * alone NEVER cuts the ribbon and NEVER starts the song).
 */
export class RibbonCeremony {
  constructor({ overlay, ribbonZone, scissorsEl, ribbonLeft, ribbonRight, bowEl, cutLineCanvas, hintEl, onSwipeStart, onCutRelease, onComplete }) {
    this.overlay = overlay;
    this.ribbonZone = ribbonZone;
    this.scissorsEl = scissorsEl;
    this.ribbonLeft = ribbonLeft;
    this.ribbonRight = ribbonRight;
    this.bowEl = bowEl;
    this.cutLineCanvas = cutLineCanvas;
    this.hintEl = hintEl;
    this.onSwipeStart = onSwipeStart;
    this.onCutRelease = onCutRelease;
    this.onComplete = onComplete;

    this.ctx = cutLineCanvas ? cutLineCanvas.getContext("2d") : null;
    this.isSwiping = false;
    this.isCut = false;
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
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvasW = rect.width || 400;
    this.canvasH = rect.height || 180;
    this.cutLineCanvas.width = Math.floor(this.canvasW * dpr);
    this.cutLineCanvas.height = Math.floor(this.canvasH * dpr);
    if (this.ctx) this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _bindEvents() {
    const zone = this.ribbonZone;
    if (!zone) return;

    zone.addEventListener(
      "touchstart",
      () => {
        if (this.onSwipeStart) this.onSwipeStart();
      },
      { passive: true }
    );

    zone.addEventListener("pointerdown", (e) => {
      if (this.onSwipeStart) this.onSwipeStart();
      if (this.isCut) return;
      this.isSwiping = true;
      try {
        zone.setPointerCapture(e.pointerId);
      } catch {
        // ignore capture issues on older browsers
      }
      const rect = zone.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      this.minX = x;
      this.maxX = x;
      this.trailPoints = [{ x, y, life: 1 }];
      this._moveScissors(x, y, true);
      this._spawnSparks(x, y, 4);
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
      const centerX = rect.width * 0.5;
      const crossedCenter = this.minX <= centerX + 18 && this.maxX >= centerX - 18;
      const ratio = Math.min(1, span / Math.max(115, rect.width * 0.42));
      this.ribbonZone.style.setProperty("--cut-progress", ratio.toFixed(3));

      if (Math.random() < 0.45) {
        this._spawnSparks(x, y, 1);
      }

      // Cut ONLY when user has genuinely swiped across the ribbon & past the center knot
      if (crossedCenter && span >= Math.max(85, rect.width * 0.34)) {
        this._executeCut(x, y);
      }
    });

    const endSwipe = () => {
      if (this.isCut) {
        if (this.onCutRelease) this.onCutRelease();
        return;
      }
      if (!this.isSwiping) return;
      const span = this.maxX - this.minX;
      this.isSwiping = false;
      this.scissorsEl.classList.remove("is-cutting");

      // If user tapped or barely dragged without cutting, gently pulse the swipe hint (NO cut, NO music)
      if (!Number.isFinite(span) || span < 60) {
        this._nudgeHint();
      }
    };

    zone.addEventListener("pointerup", endSwipe);
    zone.addEventListener("pointercancel", endSwipe);
    zone.addEventListener(
      "touchend",
      () => {
        if (this.isCut && this.onCutRelease) {
          this.onCutRelease();
        }
      },
      { passive: true }
    );

    // Clicking scissors directly only shows a quick snip animation + nudge to swipe across (never cuts or plays song!)
    if (this.scissorsEl) {
      this.scissorsEl.addEventListener("click", (e) => {
        if (this.isCut) return;
        e.stopPropagation();
        this._nudgeHint();
      });
    }
  }

  _nudgeHint() {
    if (this.scissorsEl) {
      this.scissorsEl.classList.add("is-cutting");
      setTimeout(() => {
        if (!this.isSwiping) this.scissorsEl.classList.remove("is-cutting");
      }, 320);
    }
    if (this.hintEl) {
      this.hintEl.classList.remove("nudge-flash");
      void this.hintEl.offsetWidth;
      this.hintEl.classList.add("nudge-flash");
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

  _spawnSparks(x, y, count) {
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= 28) this.sparks.shift();
      const angle = Math.random() * Math.PI * 2;
      const spd = 1 + Math.random() * 3.2;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 0.7,
        size: 1.5 + Math.random() * 2.2,
        life: 1,
        decay: 0.04 + Math.random() * 0.025,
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
        this.trailPoints[i].life -= 0.055;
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
          this.ctx.globalAlpha = s.life;
          this.ctx.fillStyle = "#FFF0B8";
          this.ctx.beginPath();
          this.ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          this.ctx.fill();
        }
      }
      this.ctx.globalAlpha = 1;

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
    this._spawnSparks(cutX, cutY, 20);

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
      this.scissorsEl.style.left = "";
      this.scissorsEl.style.transform = "";
      this.scissorsEl.classList.remove("is-cutting");
    }
    this.overlay.classList.remove("is-ribbon-cut", "is-doors-open", "is-hidden");
    this.overlay.setAttribute("aria-hidden", "false");
  }
}
