/**
 * Real-Time Calligraphic & Editorial Writing Reveal Engine.
 * Supports:
 * 1) Character-by-character live ink writing with a glowing gold quill nib (`data-write="chars"`)
 * 2) Brush-sweep clip reveal for ligature-sensitive Arabic & script typography (`data-write="rtl"` or `"ltr"`)
 * 3) Sequenced reveal per card triggered on scroll/swipe entry.
 */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class TypewriterReveal {
  constructor() {
    this.revealedCards = new WeakSet();
    this.activeRuns = new WeakMap();
  }

  /** Prepare elements inside container before reveal */
  prepareContainer(container) {
    const items = container.querySelectorAll("[data-write]");
    items.forEach((el) => {
      if (!el.dataset.fullText) {
        el.dataset.fullText = el.textContent.trim();
      }
      const mode = el.dataset.write;
      if (mode === "chars") {
        el.textContent = "";
        el.classList.add("write-ready");
        el.classList.remove("write-done", "is-writing");
      } else {
        el.classList.add("sweep-ready");
        el.classList.remove("sweep-active", "sweep-done");
      }
    });
  }

  /** Run choreographed real-time writing sequence inside a card */
  async revealCard(cardEl, force = false) {
    if (!force && this.revealedCards.has(cardEl)) return;
    this.revealedCards.add(cardEl);

    const runId = Symbol("writeRun");
    this.activeRuns.set(cardEl, runId);

    const items = Array.from(cardEl.querySelectorAll("[data-write]"));
    items.sort((a, b) => Number(a.dataset.seq || 0) - Number(b.dataset.seq || 0));

    // Also trigger non-text staggered fade-up accents in the card
    cardEl.classList.add("card-in-view");

    for (const el of items) {
      if (this.activeRuns.get(cardEl) !== runId) return;

      const delayBefore = Number(el.dataset.delay || 0);
      if (delayBefore > 0) await sleep(delayBefore);
      if (this.activeRuns.get(cardEl) !== runId) return;

      const mode = el.dataset.write;
      if (mode === "chars") {
        await this._typeChars(el, cardEl, runId);
      } else {
        await this._sweepReveal(el);
      }
    }
  }

  async _typeChars(el, cardEl, runId) {
    const fullText = el.dataset.fullText || "";
    const speed = Number(el.dataset.speed || 26); // ms per char

    el.textContent = "";
    el.classList.remove("write-ready", "write-done");
    el.classList.add("is-writing");

    const textNode = document.createTextNode("");
    const nib = document.createElement("span");
    nib.className = "gold-quill-nib";
    nib.setAttribute("aria-hidden", "true");
    el.appendChild(textNode);
    el.appendChild(nib);

    // Reveal batching so long paragraphs feel snappy yet clearly written live
    const stepSize = fullText.length > 90 ? 2 : 1;

    for (let i = stepSize; i <= fullText.length; i += stepSize) {
      if (this.activeRuns.get(cardEl) !== runId) return;
      textNode.nodeValue = fullText.slice(0, i);
      const ch = fullText[i - 1];
      const pause = ch === "," || ch === "·" ? speed * 2.1 : ch === "." ? speed * 3.2 : speed;
      await sleep(pause);
    }

    if (this.activeRuns.get(cardEl) !== runId) return;
    textNode.nodeValue = fullText;
    await sleep(160);
    if (nib.parentNode === el) el.removeChild(nib);
    el.classList.remove("is-writing");
    el.classList.add("write-done");
  }

  async _sweepReveal(el) {
    el.classList.remove("sweep-ready");
    el.classList.add("sweep-active");
    const dur = Number(el.dataset.sweepMs || 950);
    await sleep(dur);
    el.classList.add("sweep-done");
  }
}
