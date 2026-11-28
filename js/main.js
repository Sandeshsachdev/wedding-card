import { WEDDING_CONFIG } from "./wedding-data.js";
import { WeddingAudioEngine } from "./audio-engine.js";
import { PetalsCanvas } from "./petals-canvas.js";
import { RibbonCeremony } from "./ribbon-ceremony.js";
import { TypewriterReveal } from "./typewriter-reveal.js";

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Generate and download a real .ics calendar invite for any event */
function downloadCalendarEvent(ev) {
  const uid = `${ev.id}-${Date.now()}@aureliaroyal.invites`;
  const nowStamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Aurelia Royal Invites//Saira Weds Hassan//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART;TZID=Asia/Karachi:${ev.calendarStart}`,
    `DTEND;TZID=Asia/Karachi:${ev.calendarEnd}`,
    `SUMMARY:${WEDDING_CONFIG.couple.brideFirst} & ${WEDDING_CONFIG.couple.groomFirst} — ${ev.title}`,
    `LOCATION:${ev.venueName}, ${ev.venueAddress}`,
    `DESCRIPTION:${ev.scriptSubtitle} | Dress Code: ${ev.dressCode} | Google Maps: ${ev.mapUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Saira-Hassan-${ev.id}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

class RoyalWeddingApp {
  constructor() {
    this.deck = document.getElementById("card-deck");
    this.stage = document.getElementById("card-stage");
    this.dock = document.getElementById("floating-dock");
    this.progressRail = document.getElementById("progress-rail");
    this.desktopQuickLinks = document.getElementById("desktop-quick-links");
    this.cardCounter = document.getElementById("card-counter");
    this.nextCardBtn = document.getElementById("next-card-btn");

    this.musicToggleBtn = document.getElementById("music-toggle");
    this.musicStatusLabel = document.getElementById("music-status-label");
    this.musicTrackName = document.getElementById("music-track-name");

    this.typewriter = new TypewriterReveal();
    this.petals = new PetalsCanvas(document.getElementById("petals-canvas"));
    this.audio = new WeddingAudioEngine({
      audioEl: document.getElementById("bg-music"),
      src: WEDDING_CONFIG.audio.src,
      defaultVolume: WEDDING_CONFIG.audio.defaultVolume,
      onStateChange: (playing) => this._syncMusicUI(playing),
    });

    this.cards = [];
    this.activeCardIndex = 0;
    this.isUnlocked = false;

    this._populateStaticContent();
    this._mountEventCards();
    this._collectCardsAndNav();
    this.typewriter.prepareContainer(this.deck);

    this._initEntryVeil();
    this._initRibbonCeremony();
    this._initObservers();
    this._initCountdown();
    this._initRsvp();
    this._initControls();
  }

  _initEntryVeil() {
    const veil = document.getElementById("entry-veil");
    if (!veil) return;

    veil.addEventListener(
      "click",
      () => {
        // Full user-tap gesture on iOS Safari: silently unlock Web Audio + <audio> before ribbon screen
        this.audio.unlockOnEntryTap();
        veil.classList.add("is-dismissed");
        setTimeout(() => {
          veil.classList.add("is-gone");
        }, 560);
      },
      { once: true }
    );
  }

  _populateStaticContent() {
    const { ribbon, hero, invitation, couple, audio, families, finale } = WEDDING_CONFIG;

    document.getElementById("ribbon-eyebrow").textContent = ribbon.eyebrow;
    document.getElementById("ribbon-title").textContent = ribbon.title;
    document.getElementById("ribbon-instruction").textContent = ribbon.instruction;

    document.getElementById("hero-bismillah").textContent = hero.bismillahArabic;
    document.getElementById("hero-bismillah-tr").textContent = hero.bismillahTranslation;
    document.getElementById("hero-eyebrow").textContent = hero.eyebrow;
    document.getElementById("hero-bride").textContent = couple.brideFirst;
    document.getElementById("hero-groom").textContent = couple.groomFirst;
    document.getElementById("hero-tagline").textContent = hero.tagline;
    document.getElementById("hero-date").textContent = `${couple.weddingDateDisplay} · ${couple.city}`;
    document.getElementById("hero-swipe-prompt").textContent = hero.swipePrompt;

    document.getElementById("invite-heading").textContent = invitation.heading;
    document.getElementById("invite-verse").textContent = invitation.poeticVerse;
    document.getElementById("invite-verse-ref").textContent = invitation.verseRef;

    const proseEl = document.getElementById("invite-prose");
    proseEl.innerHTML = invitation.bodyLines
      .map((line, i) => {
        const cls = i === 1 ? "invite-couple-highlight" : "invite-line";
        return `<p class="${cls}" data-write="chars" data-seq="${5 + i}" data-speed="${i === 1 ? 30 : 16}">${escapeHtml(line)}</p>`;
      })
      .join("");

    // Quick jump pills
    const pillsEl = document.getElementById("quick-event-pills");
    pillsEl.innerHTML = WEDDING_CONFIG.events
      .map(
        (ev, idx) => `
          <button type="button" class="quick-event-pill" data-jump-card="${2 + idx}">
            <span>${escapeHtml(ev.title)}</span>
          </button>
        `
      )
      .join("");

    // Families & Concierge
    const famGrid = document.getElementById("families-grid");
    famGrid.innerHTML = [families.brideSide, families.groomSide]
      .map(
        (side, idx) => `
          <article class="family-box">
            <span class="family-side-label">${escapeHtml(side.label)}</span>
            <h3 data-write="chars" data-seq="${3 + idx * 2}" data-speed="22">${escapeHtml(side.hosts)}</h3>
            <ul>
              ${side.members.map((m) => `<li>${escapeHtml(m)}</li>`).join("")}
            </ul>
          </article>
        `
      )
      .join("");

    const conciergeEl = document.getElementById("concierge-list");
    conciergeEl.innerHTML = families.concierge
      .map(
        (item) => `
          <div class="concierge-item">
            <strong>${escapeHtml(item.q)}</strong>
            <p>${escapeHtml(item.a)}</p>
          </div>
        `
      )
      .join("");

    // Finale
    document.getElementById("finale-eyebrow").textContent = finale.eyebrow;
    document.getElementById("finale-heading").textContent = finale.heading;
    document.getElementById("finale-urdu").textContent = finale.urduBlessing;
    document.getElementById("finale-note").textContent = finale.closingNote;
    document.getElementById("finale-signature").textContent = finale.signature;

    this.musicTrackName.textContent = audio.trackTitle;
  }

  _mountEventCards() {
    const mount = document.getElementById("events-mount");
    mount.innerHTML = WEDDING_CONFIG.events
      .map((ev, idx) => {
        const cardIndex = 2 + idx;
        return `
          <section
            class="invite-card card-event"
            id="card-event-${escapeHtml(ev.id)}"
            data-card-index="${cardIndex}"
            data-label="${escapeHtml(ev.title)}"
          >
            <div class="mughal-arch-frame event-frame">
              <div class="arch-inner-border"></div>
              <div class="card-scroll-body event-body">
                <div class="event-art-arch">
                  <img
                    src="${escapeHtml(ev.image)}"
                    alt="${escapeHtml(ev.title)} royal celebration setting"
                    class="event-art-img"
                    loading="lazy"
                  />
                  <div class="event-art-vignette"></div>
                  <span class="event-order-pill" data-write="chars" data-seq="1" data-speed="20">${escapeHtml(ev.orderLabel)}</span>
                </div>

                <div class="event-details-panel">
                  <h2 class="event-script-title" data-write="chars" data-seq="2" data-speed="42">${escapeHtml(ev.title)}</h2>
                  <p class="event-subtitle" data-write="chars" data-seq="3" data-speed="22">${escapeHtml(ev.scriptSubtitle)}</p>

                  <div class="event-meta-list">
                    <div class="meta-row">
                      <span class="meta-icon" aria-hidden="true">✦</span>
                      <div class="meta-copy">
                        <small>Date &amp; Time</small>
                        <strong data-write="chars" data-seq="4" data-speed="20">${escapeHtml(ev.date)}</strong>
                        <span data-write="chars" data-seq="5" data-speed="18">${escapeHtml(ev.time)}</span>
                      </div>
                    </div>

                    <a
                      href="${escapeHtml(ev.mapUrl)}"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="meta-row meta-row-clickable"
                      title="Open ${escapeHtml(ev.venueName)} directly in Google Maps"
                    >
                      <span class="meta-icon map-pin-pulse" aria-hidden="true">📍</span>
                      <div class="meta-copy">
                        <small>Venue · Tap for Google Maps ↗</small>
                        <strong data-write="chars" data-seq="6" data-speed="18">${escapeHtml(ev.venueName)}</strong>
                        <span data-write="chars" data-seq="7" data-speed="14">${escapeHtml(ev.venueAddress)}</span>
                      </div>
                    </a>

                    <div class="meta-row">
                      <span class="meta-icon" aria-hidden="true">❖</span>
                      <div class="meta-copy">
                        <small>Dress Code &amp; Highlights</small>
                        <strong data-write="chars" data-seq="8" data-speed="18">${escapeHtml(ev.dressCode)}</strong>
                        <span data-write="chars" data-seq="9" data-speed="14">${escapeHtml(ev.highlights)}</span>
                      </div>
                    </div>
                  </div>

                  <div class="event-actions">
                    <a
                      href="${escapeHtml(ev.mapUrl)}"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="btn-gold-primary"
                    >
                      <svg viewBox="0 0 24 24" class="btn-svg" aria-hidden="true">
                        <path fill="currentColor" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 0 1 0-5a2.5 2.5 0 0 1 0 5z"/>
                      </svg>
                      <span>Open in Google Maps</span>
                    </a>
                    <button type="button" class="btn-obsidian-outline save-cal-btn" data-event-id="${escapeHtml(ev.id)}">
                      <span>+ Save Date</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        `;
      })
      .join("");

    // Unwrap wrapper into direct scroll-snap sections inside #card-deck
    const sections = Array.from(mount.children);
    sections.forEach((sec) => mount.parentNode.insertBefore(sec, mount));
    mount.remove();
  }

  _collectCardsAndNav() {
    this.cards = Array.from(this.deck.querySelectorAll(".invite-card"));

    // Right rail dots
    this.progressRail.innerHTML = this.cards
      .map(
        (c, i) => `
          <button
            type="button"
            class="rail-dot ${i === 0 ? "active" : ""}"
            data-jump-card="${i}"
            aria-label="Go to ${escapeHtml(c.dataset.label || `Card ${i + 1}`)}"
            title="${escapeHtml(c.dataset.label || `Card ${i + 1}`)}"
          ></button>
        `
      )
      .join("");

    // Desktop quick links outside phone stage
    if (this.desktopQuickLinks) {
      this.desktopQuickLinks.innerHTML = this.cards
        .map(
          (c, i) => `
            <button
              type="button"
              class="desktop-nav-pill ${i === 0 ? "active" : ""}"
              data-jump-card="${i}"
            >
              <span>0${i + 1}</span> ${escapeHtml(c.dataset.label || `Section ${i + 1}`)}
            </button>
          `
        )
        .join("");
    }
  }

  _initRibbonCeremony() {
    const overlay = document.getElementById("ribbon-overlay");
    this.ribbonCeremony = new RibbonCeremony({
      overlay,
      ribbonZone: document.getElementById("ribbon-zone"),
      scissorsEl: document.getElementById("scissors-handle"),
      ribbonLeft: document.getElementById("ribbon-left"),
      ribbonRight: document.getElementById("ribbon-right"),
      bowEl: document.getElementById("ribbon-bow"),
      cutLineCanvas: document.getElementById("cut-line-canvas"),
      hintEl: document.getElementById("swipe-gesture-hint"),
      onSwipeStart: () => {
        // Silently wake AudioContext & decode buffer on touchstart (zero sound until ribbon cuts!)
        this.audio.unlockMixerSilently();
      },
      onCutRelease: () => {
        // Safeguard inside touchend/pointerup right after ribbon cut completes on mobile
        this.audio.ensurePlayingAfterCut();
      },
      onComplete: ({ burstX, burstY }) => {
        this.audio.playSnipSFX();
        this.audio.startOnRibbonCut();
        this.petals.startAmbient(24);
        this.petals.burst(burstX, burstY, 30);
        // 7-second smooth dual-side red flower shower onto the couple as doors open
        this.petals.startSideRedFlowerShower(7000);

        // Sequence: ribbon separates (320ms) -> 3D palace doors swing open -> overlay fades -> settles out of GPU
        setTimeout(() => {
          overlay.classList.add("is-doors-open");
        }, 320);

        setTimeout(() => {
          overlay.classList.add("is-hidden");
          overlay.setAttribute("aria-hidden", "true");
          this.isUnlocked = true;
          this.dock.classList.remove("is-hidden");
          this.stage.classList.add("is-unlocked");
          this.typewriter.revealCard(this.cards[0], true);
        }, 1250);

        setTimeout(() => {
          if (this.ribbonCeremony.isCut) {
            overlay.classList.add("is-doors-settled");
          }
        }, 2050);
      },
    });
  }

  _initObservers() {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const idx = Number(entry.target.dataset.cardIndex || 0);
          this._setActiveCard(idx);

          if (this.isUnlocked) {
            this.typewriter.revealCard(entry.target);
          }
        });
      },
      {
        root: this.deck,
        threshold: 0.55,
      }
    );

    this.cards.forEach((card) => io.observe(card));
  }

  _setActiveCard(idx) {
    this.activeCardIndex = idx;
    const total = this.cards.length;
    const numStr = String(idx + 1).padStart(2, "0");
    const totStr = String(total).padStart(2, "0");
    this.cardCounter.textContent = `${numStr} / ${totStr}`;

    const nextArrow = this.nextCardBtn.querySelector(".next-arrow");
    if (nextArrow) {
      nextArrow.textContent = idx === total - 1 ? "↑" : "↓";
      this.nextCardBtn.setAttribute(
        "aria-label",
        idx === total - 1 ? "Return to top card" : "Next card"
      );
    }

    this.progressRail.querySelectorAll(".rail-dot").forEach((dot, i) => {
      dot.classList.toggle("active", i === idx);
    });

    if (this.desktopQuickLinks) {
      this.desktopQuickLinks.querySelectorAll(".desktop-nav-pill").forEach((pill, i) => {
        pill.classList.toggle("active", i === idx);
      });
    }
  }

  jumpToCard(idx) {
    const target = this.cards[idx];
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  _initControls() {
    // Delegated jump buttons
    document.addEventListener("click", (e) => {
      const jumpBtn = e.target.closest("[data-jump-card]");
      if (jumpBtn) {
        const idx = Number(jumpBtn.dataset.jumpCard);
        this.jumpToCard(idx);
      }

      const calBtn = e.target.closest(".save-cal-btn");
      if (calBtn) {
        const ev = WEDDING_CONFIG.events.find((x) => x.id === calBtn.dataset.eventId);
        if (ev) {
          downloadCalendarEvent(ev);
          const orig = calBtn.innerHTML;
          calBtn.innerHTML = "<span>✓ Saved</span>";
          setTimeout(() => {
            calBtn.innerHTML = orig;
          }, 1800);
        }
      }
    });

    this.musicToggleBtn.addEventListener("click", () => {
      this.audio.toggleMusic();
    });

    this.nextCardBtn.addEventListener("click", () => {
      const nextIdx =
        this.activeCardIndex >= this.cards.length - 1 ? 0 : this.activeCardIndex + 1;
      this.jumpToCard(nextIdx);
    });

    // Keyboard navigation
    window.addEventListener("keydown", (e) => {
      if (!this.isUnlocked) return;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      if (e.key === "ArrowDown" || e.key === "PageDown") {
        e.preventDefault();
        this.jumpToCard(Math.min(this.cards.length - 1, this.activeCardIndex + 1));
      } else if (e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        this.jumpToCard(Math.max(0, this.activeCardIndex - 1));
      }
    });

    // Subtle parallax tilt on hero couple rig with mouse/touch move
    const heroRig = document.querySelector(".hero-couple-rig");
    if (heroRig) {
      this.stage.addEventListener("pointermove", (e) => {
        if (this.activeCardIndex !== 0) return;
        const rect = this.stage.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        heroRig.style.setProperty("--px", `${(nx * -10).toFixed(2)}px`);
        heroRig.style.setProperty("--py", `${(ny * -8).toFixed(2)}px`);
      });
    }

    // Finale interactive buttons
    document.getElementById("shower-petals-btn").addEventListener("click", (e) => {
      const rect = this.stage.getBoundingClientRect();
      this.petals.burst(rect.width * 0.5, rect.height * 0.45, 58);
      this.petals.startSideRedFlowerShower(7000);
      this.audio.playPetalBurstSFX();
      this._showToast("May your blessings bloom forever! 🌸");
    });

    document.getElementById("share-invite-btn").addEventListener("click", async () => {
      const shareData = {
        title: `${WEDDING_CONFIG.couple.brideFirst} Weds ${WEDDING_CONFIG.couple.groomFirst}`,
        text: "You are cordially invited to celebrate the royal union of Saira & Hassan!",
        url: window.location.href,
      };
      try {
        if (navigator.share) {
          await navigator.share(shareData);
        } else if (navigator.clipboard) {
          await navigator.clipboard.writeText(window.location.href);
          this._showToast("Invitation link copied to clipboard!");
        }
      } catch {
        this._showToast("Share this royal invite link with your loved ones!");
      }
    });

    document.getElementById("replay-ribbon-btn").addEventListener("click", () => {
      this.isUnlocked = false;
      this.audio.resetForRibbon();
      this.dock.classList.add("is-hidden");
      this.stage.classList.remove("is-unlocked");
      document.getElementById("ribbon-overlay").classList.remove("is-doors-settled");
      this.jumpToCard(0);
      setTimeout(() => {
        this.ribbonCeremony.reset();
      }, 300);
    });
  }

  _showToast(msg) {
    const toast = document.getElementById("finale-toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("visible");
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => toast.classList.remove("visible"), 3200);
  }

  _syncMusicUI(playing) {
    this.musicToggleBtn.classList.toggle("is-playing", playing);
    this.musicToggleBtn.setAttribute("aria-pressed", String(playing));
    this.musicStatusLabel.textContent = playing ? "Music On" : "Music Off";
  }

  _initCountdown() {
    const targetMs = new Date(WEDDING_CONFIG.couple.countdownTargetISO).getTime();
    const elDays = document.getElementById("cd-days");
    const elHours = document.getElementById("cd-hours");
    const elMins = document.getElementById("cd-mins");
    const elSecs = document.getElementById("cd-secs");

    const update = () => {
      const diff = Math.max(0, targetMs - Date.now());
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff / 3600000) % 24);
      const m = Math.floor((diff / 60000) % 60);
      const s = Math.floor((diff / 1000) % 60);

      elDays.textContent = String(d).padStart(2, "0");
      elHours.textContent = String(h).padStart(2, "0");
      elMins.textContent = String(m).padStart(2, "0");
      elSecs.textContent = String(s).padStart(2, "0");
    };
    update();
    setInterval(update, 1000);
  }

  _initRsvp() {
    const form = document.getElementById("rsvp-form");
    const attBtns = form.querySelectorAll(".att-btn");
    const eventChips = form.querySelectorAll(".chip");
    const confirmBox = document.getElementById("rsvp-confirmation");
    const confirmTitle = document.getElementById("rsvp-confirm-title");
    const confirmMsg = document.getElementById("rsvp-confirm-msg");
    const waBtn = document.getElementById("whatsapp-rsvp-btn");

    let attendance = "Joyfully Accept";

    attBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        attBtns.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        attendance = btn.dataset.att;
      });
    });

    eventChips.forEach((chip) => {
      chip.addEventListener("click", () => {
        chip.classList.toggle("active");
      });
    });

    const collectPayload = () => {
      const name = document.getElementById("rsvp-name").value.trim() || "Respected Guest";
      const guests = document.getElementById("rsvp-guests").value;
      const note = document.getElementById("rsvp-note").value.trim();
      const selectedEvents = Array.from(eventChips)
        .filter((c) => c.classList.contains("active"))
        .map((c) => c.dataset.ev);
      return { name, guests, note, attendance, selectedEvents };
    };

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const data = collectPayload();
      confirmBox.hidden = false;
      confirmTitle.textContent =
        data.attendance === "Joyfully Accept"
          ? `Delighted to Welcome You, ${data.name}!`
          : `Warmest Thanks, ${data.name}`;
      confirmMsg.textContent = `${data.attendance} · ${data.guests} Guest(s) · ${
        data.selectedEvents.join(", ") || "No events selected"
      }`;

      const rect = this.stage.getBoundingClientRect();
      this.petals.burst(rect.width * 0.5, rect.height * 0.65, 50);
      this.audio.playPetalBurstSFX();
    });

    waBtn.addEventListener("click", () => {
      const data = collectPayload();
      const msg = [
        `*Wedding RSVP — ${WEDDING_CONFIG.couple.brideFirst} & ${WEDDING_CONFIG.couple.groomFirst}*`,
        `Name: ${data.name}`,
        `Response: ${data.attendance}`,
        `Guests: ${data.guests}`,
        `Events: ${data.selectedEvents.join(", ") || "N/A"}`,
        data.note ? `Duas/Note: ${data.note}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      const waUrl = `https://wa.me/${WEDDING_CONFIG.couple.rsvpWhatsappNumber}?text=${encodeURIComponent(
        msg
      )}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
    });
  }
}

window.addEventListener("DOMContentLoaded", () => {
  new RoyalWeddingApp();
});
