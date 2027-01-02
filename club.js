/* Spectrum Connections Club - Client-side UX
   P0 iOS scroll-locked drawer + hide-on-scroll header, Comfort Settings,
   Apply Wizard (ClubApplications insert-only), Walkthrough, Card Deck, Meetup Quiz & PWA SW */
(function () {
  "use strict";

  document.documentElement.classList.remove("no-js");

  var POLICY_VERSION = "v2-2026-12-30-draft";

  /* ------------------------------------------------------------------------
     1. PWA Service Worker registration
     ------------------------------------------------------------------------ */
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/club-sw.js").catch(function () {});
    });
  }

  /* Recover photos if an image request fails. */
  (function () {
    function recover(img) {
      if (!img || img.tagName !== 'IMG' || img.dataset.imageRetried) return;
      img.dataset.imageRetried = 'true';
      var src = img.getAttribute('src');
      if (!src || src.indexOf('/img/') !== 0) return;
      img.removeAttribute('srcset');
      img.loading = 'eager';
      img.src = src + (src.indexOf('?') < 0 ? '?' : '&') + 'retry=1';
    }
    document.addEventListener('error', function (event) { recover(event.target); }, true);
    function scan() {
      document.querySelectorAll('img[src^="/img/"]').forEach(function (img) {
        img.loading = 'eager';
        if (img.complete && img.naturalWidth === 0) recover(img);
      });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan);
    else scan();
    window.addEventListener('pageshow', scan);
  })();

  /* ------------------------------------------------------------------------
     2. First-touch UTM capture (club-only key, never overwrites)
     ------------------------------------------------------------------------ */
  (function captureUtm() {
    var KEY = "scc-utm-first";
    try {
      if (localStorage.getItem(KEY)) return;
      var p = new URLSearchParams(window.location.search);
      var keys = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];
      var found = {};
      var hasAny = false;
      keys.forEach(function (k) {
        var v = p.get(k);
        if (v) { found[k] = v; hasAny = true; }
      });
      if (hasAny) {
        found.landing_page = window.location.pathname;
        found.first_touch_at = new Date().toISOString();
        localStorage.setItem(KEY, JSON.stringify(found));
      }
    } catch (_) {}
  })();

  /* ------------------------------------------------------------------------
     3. Comfort Settings (Calm mode, Large text, Higher contrast)
     ------------------------------------------------------------------------ */
  var COMFORT_KEY = "scc-comfort";
  function readComfort() {
    try {
      var raw = localStorage.getItem(COMFORT_KEY);
      return raw ? JSON.parse(raw) : { calm: false, largeText: false, highContrast: false };
    } catch (_) {
      return { calm: false, largeText: false, highContrast: false };
    }
  }
  function applyComfort(state) {
    var root = document.documentElement;
    root.dataset.calm = state.calm ? "true" : "false";
    root.dataset.text = state.largeText ? "large" : "default";
    root.dataset.contrast = state.highContrast ? "high" : "default";

    var trigger = document.getElementById("comfort-trigger");
    if (trigger) {
      trigger.dataset.active = (state.calm || state.largeText || state.highContrast) ? "true" : "false";
    }
    var map = {
      "toggle-calm": state.calm,
      "toggle-text": state.largeText,
      "toggle-contrast": state.highContrast
    };
    Object.keys(map).forEach(function (id) {
      var btn = document.getElementById(id);
      if (btn) {
        btn.setAttribute("aria-pressed", map[id] ? "true" : "false");
        btn.textContent = map[id] ? "On" : "Off";
      }
    });
  }
  function saveComfort(state) {
    applyComfort(state);
    try { localStorage.setItem(COMFORT_KEY, JSON.stringify(state)); } catch (_) {}
  }

  var comfortState = readComfort();
  applyComfort(comfortState);

  var comfortTrigger = document.getElementById("comfort-trigger");
  var comfortPanel = document.getElementById("comfort-panel");
  var comfortCloseBtn = document.getElementById("comfort-close");

  function closeComfort(returnFocus) {
    if (!comfortPanel || comfortPanel.hidden) return;
    comfortPanel.hidden = true;
    if (comfortTrigger) {
      comfortTrigger.setAttribute("aria-expanded", "false");
      if (returnFocus) comfortTrigger.focus();
    }
  }

  if (comfortTrigger && comfortPanel) {
    comfortTrigger.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = comfortPanel.hidden;
      comfortPanel.hidden = !open;
      comfortTrigger.setAttribute("aria-expanded", open ? "true" : "false");
      if (open && comfortCloseBtn) comfortCloseBtn.focus();
    });
    if (comfortCloseBtn) {
      comfortCloseBtn.addEventListener("click", function () {
        closeComfort(true);
      });
    }
    document.addEventListener("click", function (e) {
      if (!comfortPanel.hidden && !comfortPanel.contains(e.target) && !comfortTrigger.contains(e.target)) {
        closeComfort(false);
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !comfortPanel.hidden) closeComfort(true);
    });
    var bindToggle = function (id, key) {
      var btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener("click", function () {
        comfortState[key] = !comfortState[key];
        saveComfort(comfortState);
      });
    };
    bindToggle("toggle-calm", "calm");
    bindToggle("toggle-text", "largeText");
    bindToggle("toggle-contrast", "highContrast");

    var resetBtn = document.getElementById("comfort-reset");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        comfortState = { calm: false, largeText: false, highContrast: false };
        saveComfort(comfortState);
      });
    }
  }

  /* ------------------------------------------------------------------------
     4. P0 Mobile Menu Drawer (Full-screen 100dvh outside header, iOS body scroll lock,
        exact scrollY restore, focus trap, Esc/Close/link close)
     ------------------------------------------------------------------------ */
  var menuBtn = document.getElementById("menu-toggle");
  var mobileDrawer = document.getElementById("mobile-drawer");
  var drawerCloseBtn = document.getElementById("drawer-close");
  var savedScrollY = 0;

  function getFocusable(root) {
    return Array.prototype.slice.call(
      root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')
    ).filter(function (el) {
      return !el.hidden && el.offsetParent !== null;
    });
  }

  function lockBodyScroll() {
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    document.documentElement.classList.add("drawer-open");
    document.body.style.position = "fixed";
    document.body.style.top = "-" + savedScrollY + "px";
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    document.body.style.overflow = "hidden";
  }

  function unlockBodyScroll() {
    document.documentElement.classList.remove("drawer-open");
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    document.body.style.width = "";
    document.body.style.overflow = "";
    window.scrollTo(0, savedScrollY);
  }

  function openDrawer() {
    if (!mobileDrawer || !menuBtn) return;
    closeComfort(false);
    lockBodyScroll();
    mobileDrawer.hidden = false;
    menuBtn.setAttribute("aria-expanded", "true");
    if (drawerCloseBtn) {
      drawerCloseBtn.focus();
    } else {
      var f = getFocusable(mobileDrawer);
      if (f.length) f[0].focus();
    }
  }

  function closeDrawer(focusBtn) {
    if (!mobileDrawer || mobileDrawer.hidden) return;
    mobileDrawer.hidden = true;
    unlockBodyScroll();
    if (menuBtn) {
      menuBtn.setAttribute("aria-expanded", "false");
      if (focusBtn) menuBtn.focus({ preventScroll: true });
    }
  }

  if (menuBtn && mobileDrawer) {
    menuBtn.addEventListener("click", function () {
      if (mobileDrawer.hidden) openDrawer();
      else closeDrawer(true);
    });
    if (drawerCloseBtn) {
      drawerCloseBtn.addEventListener("click", function () {
        closeDrawer(true);
      });
    }
    mobileDrawer.addEventListener("click", function (e) {
      var link = e.target.closest("a[href]");
      if (link) closeDrawer(false);
    });
    document.addEventListener("keydown", function (e) {
      if (mobileDrawer.hidden) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeDrawer(true);
        return;
      }
      if (e.key === "Tab") {
        var focusable = getFocusable(mobileDrawer);
        if (!focusable.length) return;
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
  }

  /* ------------------------------------------------------------------------
     4b. Slim Header Hide-on-Scroll-Down / Reveal-on-Scroll-Up
     ------------------------------------------------------------------------ */
  var siteHeader = document.querySelector(".site-header");
  if (siteHeader) {
    var lastY = window.scrollY || 0;
    window.addEventListener("scroll", function () {
      if (document.documentElement.classList.contains("drawer-open")) return;
      if (comfortPanel && !comfortPanel.hidden) return;
      var y = window.scrollY || 0;
      if (y <= 64) {
        siteHeader.classList.remove("is-hidden");
      } else if (y > lastY + 8 && y > 96) {
        siteHeader.classList.add("is-hidden");
      } else if (y < lastY - 8) {
        siteHeader.classList.remove("is-hidden");
      }
      lastY = y;
    }, { passive: true });
  }

  /* ------------------------------------------------------------------------
     5. FAQ Accordion (faq.html - button[aria-expanded])
     ------------------------------------------------------------------------ */
  var faqButtons = Array.prototype.slice.call(document.querySelectorAll(".faq-trigger"));
  function resetFaq() {
    faqButtons.forEach(function (btn, i) {
      var panel = document.getElementById(btn.getAttribute("aria-controls"));
      btn.setAttribute("aria-expanded", i === 0 ? "true" : "false");
      if (panel) panel.hidden = i !== 0;
    });
  }
  resetFaq();
  window.addEventListener("pageshow", function (e) { if (e.persisted) resetFaq(); });
  faqButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var expanded = btn.getAttribute("aria-expanded") === "true";
      var panelId = btn.getAttribute("aria-controls");
      var panel = panelId ? document.getElementById(panelId) : null;
      btn.setAttribute("aria-expanded", expanded ? "false" : "true");
      if (panel) panel.hidden = expanded;
    });
  });

  /* ------------------------------------------------------------------------
     6. Interactive First-Introduction Walkthrough (how-it-works.html)
     ------------------------------------------------------------------------ */
  var walkRoot = document.getElementById("first-meet-walkthrough");
  if (walkRoot) {
    var tabs = Array.prototype.slice.call(walkRoot.querySelectorAll(".walk-tab"));
    var panels = Array.prototype.slice.call(walkRoot.querySelectorAll(".walk-panel"));
    var prevWalk = document.getElementById("walk-prev");
    var nextWalk = document.getElementById("walk-next");
    var walkIdx = 0;

    function showWalk(i, focusTab) {
      walkIdx = Math.max(0, Math.min(tabs.length - 1, i));
      tabs.forEach(function (t, idx) {
        var active = idx === walkIdx;
        t.setAttribute("aria-selected", active ? "true" : "false");
        t.tabIndex = active ? 0 : -1;
        if (active && focusTab) t.focus();
      });
      panels.forEach(function (p, idx) {
        p.hidden = idx !== walkIdx;
      });
      if (prevWalk) prevWalk.disabled = walkIdx === 0;
      if (nextWalk) nextWalk.disabled = walkIdx === tabs.length - 1;
    }

    tabs.forEach(function (t, idx) {
      t.addEventListener("click", function () { showWalk(idx, false); });
      t.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight") { e.preventDefault(); showWalk((idx + 1) % tabs.length, true); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); showWalk((idx - 1 + tabs.length) % tabs.length, true); }
        else if (e.key === "Home") { e.preventDefault(); showWalk(0, true); }
        else if (e.key === "End") { e.preventDefault(); showWalk(tabs.length - 1, true); }
      });
    });
    if (prevWalk) prevWalk.addEventListener("click", function () { showWalk(walkIdx - 1, false); });
    if (nextWalk) nextWalk.addEventListener("click", function () { showWalk(walkIdx + 1, false); });
    showWalk(0, false);
  }

  /* ------------------------------------------------------------------------
     7. Conversation Card Deck (how-it-works.html)
     ------------------------------------------------------------------------ */
  var deckRoot = document.getElementById("card-deck");
  if (deckRoot) {
    var CARDS = [
      { cat: "interests", label: "Shared Interests", text: "What is a topic, show, game, or hobby you could happily talk about for twenty minutes without running out of things to say?" },
      { cat: "interests", label: "Shared Interests", text: "If we had a free Saturday afternoon in San Diego or Orange County, would you rather visit a quiet bookstore, walk by the coast, or try a board game cafe?" },
      { cat: "interests", label: "Shared Interests", text: "What is something you have been learning or building lately that feels genuinely fun?" },
      { cat: "logistics", label: "First-Meet Logistics", text: "Do you prefer texting a few days before meeting in person, or keeping messages short until we sit down for coffee?" },
      { cat: "logistics", label: "First-Meet Logistics", text: "Are quieter outdoor tables or calmer indoor spots easier for you when you meet someone new?" },
      { cat: "logistics", label: "First-Meet Logistics", text: "If either of us wants to wrap up a first coffee after forty-five minutes, can we agree that leaving on time is totally fine and not a bad sign?" },
      { cat: "values", label: "Friendship & Values", text: "What makes a friendship feel easy and reliable to you?" },
      { cat: "values", label: "Friendship & Values", text: "What is a small courtesy that helps you feel respected when getting to know someone?" },
      { cat: "values", label: "Friendship & Values", text: "Do you like regular low-key routines with friends, like a monthly coffee or game night, or more spontaneous plans?" }
    ];
    var deckCat = "all";
    var deckIdx = 0;
    var deckCatEl = document.getElementById("deck-cat");
    var deckCountEl = document.getElementById("deck-count");
    var deckPromptEl = document.getElementById("deck-prompt");
    var deckNext = document.getElementById("deck-next");
    var deckPrev = document.getElementById("deck-prev");
    var filterBtns = Array.prototype.slice.call(deckRoot.querySelectorAll(".deck-filter"));

    function filteredCards() {
      return deckCat === "all" ? CARDS : CARDS.filter(function (c) { return c.cat === deckCat; });
    }
    function renderCard() {
      var list = filteredCards();
      if (!list.length) return;
      deckIdx = ((deckIdx % list.length) + list.length) % list.length;
      var card = list[deckIdx];
      if (deckCatEl) deckCatEl.textContent = card.label;
      if (deckCountEl) deckCountEl.textContent = "Card " + (deckIdx + 1) + " of " + list.length;
      if (deckPromptEl) deckPromptEl.textContent = card.text;
      var dots = document.getElementById("deck-dots");
      if (dots) {
        while (dots.firstChild) dots.removeChild(dots.firstChild);
        list.forEach(function (_, i) {
          var dot = document.createElement("span");
          if (i === deckIdx) dot.className = "is-current";
          dots.appendChild(dot);
        });
      }
    }
    filterBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        deckCat = btn.dataset.cat || "all";
        deckIdx = 0;
        filterBtns.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
        renderCard();
      });
    });
    if (deckNext) deckNext.addEventListener("click", function () { deckIdx++; renderCard(); });
    if (deckPrev) deckPrev.addEventListener("click", function () { deckIdx--; renderCard(); });
    renderCard();
  }

  /* ------------------------------------------------------------------------
     8. First-Meetup Style Quiz (how-it-works.html)
     ------------------------------------------------------------------------ */
  var quizRoot = document.getElementById("meetup-quiz");
  if (quizRoot) {
    var quizTitle = document.getElementById("meetup-result-title");
    var quizBody = document.getElementById("meetup-result-body");
    var copyBtn = document.getElementById("meetup-copy");
    var copyStatus = document.getElementById("meetup-copy-status");

    function updateMeetupResult() {
      var act = quizRoot.querySelector('input[name="mq_activity"]:checked');
      var pace = quizRoot.querySelector('input[name="mq_pace"]:checked');
      Array.prototype.slice.call(quizRoot.querySelectorAll(".quiz-radio")).forEach(function (lbl) {
        var inp = lbl.querySelector("input");
        if (inp) lbl.classList.toggle("is-selected", !!inp.checked);
      });
      var aVal = act ? act.value : "coffee";
      var pVal = pace ? pace.value : "short";
      var title = "Quiet outdoor coffee table";
      var body = "An outdoor patio table at a calm morning or afternoon hour keeps noise low and makes it easy to stay for one drink and leave right on time.";
      if (aVal === "walk") {
        title = "Side-by-side coastal walk";
        body = "Walking side-by-side removes pressure for constant eye contact. Pick a familiar public coastal or park path in San Diego or Orange County and set a clear 45-minute window.";
      } else if (aVal === "activity") {
        title = "Bookstore or board-game cafe";
        body = "A bookstore browse or quiet board-game cafe gives both of you something concrete to talk about so conversation never feels forced.";
      }
      if (pVal === "text") {
        body += " Exchange a few simple messages after both of you say yes so the first meetup feels familiar.";
      } else if (pVal === "short") {
        body += " Agreeing ahead of time on a 30-to-45-minute first hello keeps energy comfortable for both people.";
      }
      Array.prototype.slice.call(quizRoot.querySelectorAll("[data-planner-photo]")).forEach(function (fig) {
        fig.classList.toggle("is-selected", fig.getAttribute("data-planner-photo") === aVal);
      });
      if (quizTitle) quizTitle.textContent = title;
      if (quizBody) quizBody.textContent = body;
    }

    quizRoot.addEventListener("change", updateMeetupResult);
    var copyTimer = null;
    var copyLabel = document.getElementById("meetup-copy-label");
    function resetCopy() {
      clearTimeout(copyTimer);
      copyBtn.classList.remove("is-copied");
      if (copyLabel) copyLabel.textContent = "Copy this meetup plan";
      if (copyStatus) copyStatus.textContent = "";
    }
    function fallbackCopy(txt) {
      var ta = document.createElement("textarea");
      ta.value = txt;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (_) {}
      document.body.removeChild(ta);
      copyBtn.focus({ preventScroll: true });
      return ok;
    }
    function finishCopy(ok) {
      resetCopy();
      if (ok) {
        copyBtn.classList.add("is-copied");
        if (copyLabel) copyLabel.textContent = "Copied!";
        if (copyStatus) copyStatus.textContent = "Copied plan to clipboard.";
        copyTimer = setTimeout(resetCopy, 2000);
      } else if (copyStatus) {
        copyStatus.textContent = "Could not copy. Select and copy the plan above.";
      }
    }
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        var txt = (quizTitle ? quizTitle.textContent : "") + " - " + (quizBody ? quizBody.textContent : "");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(function () { finishCopy(true); }, function () { finishCopy(fallbackCopy(txt)); });
        } else {
          finishCopy(fallbackCopy(txt));
        }
      });
      quizRoot.addEventListener("change", resetCopy);
    }
    updateMeetupResult();
  }

  /* ------------------------------------------------------------------------
     9. Private 18+ Application Wizard (apply.html)
     ------------------------------------------------------------------------ */
  var form = document.getElementById("apply-form");
  if (form) {
    var DRAFT_KEY = "scc-apply-draft-v2";
    var steps = Array.prototype.slice.call(form.querySelectorAll(".apply-step"));
    var progressLabel = document.getElementById("progress-label");
    var progressFill = document.getElementById("progress-fill");
    var backBtn = document.getElementById("apply-back");
    var nextBtn = document.getElementById("apply-next");
    var submitBtn = document.getElementById("apply-submit");
    var errBox = document.getElementById("apply-error");
    var errText = document.getElementById("apply-error-text");
    var under18Box = document.getElementById("under18-stop");
    var outsideBox = document.getElementById("apply-outside-area");
    var outsideBackBtn = document.getElementById("outside-area-back");
    var successBox = document.getElementById("apply-success");
    var submitErrBox = document.getElementById("apply-submit-error");
    var draftBanner = document.getElementById("draft-banner");
    var clearDraftBtn = document.getElementById("clear-draft-btn");
    var stepActions = document.getElementById("apply-step-nav");
    var progressWrap = document.getElementById("progress-wrap");
    var draftNotice = document.getElementById("draft-notice");

    var STEP_TITLES = [
      "Eligibility",
      "Your details",
      "Area",
      "Introductions",
      "Interests",
      "Communication",
      "Review & consent"
    ];

    var current = 0;
    var sending = false;

    function syncSelectedClasses() {
      Array.prototype.slice.call(form.querySelectorAll(".radio-row, .chip-option")).forEach(function (label) {
        var inp = label.querySelector("input");
        if (inp) label.classList.toggle("is-selected", !!inp.checked);
      });
    }

    var errorEl = null;
    var restoredStep = 0;
    var editingFromReview = false;
    var timeline = document.querySelector(".apply-timeline");
    var clearCurrentDraft = document.getElementById("clear-current-draft");
    var draftNoticeText = document.getElementById("draft-notice-text");

    steps.forEach(function (s) {
      var kicker = s.querySelector(".kicker-step");
      if (kicker) kicker.setAttribute("aria-hidden", "true");
    });

    function clearError() {
      if (errBox) errBox.hidden = true;
      if (errText) errText.textContent = "";
      if (errorEl) {
        errorEl.removeAttribute("aria-invalid");
        var desc = (errorEl.getAttribute("aria-describedby") || "").split(" ").filter(function (id) { return id && id !== "apply-error"; });
        if (desc.length) errorEl.setAttribute("aria-describedby", desc.join(" "));
        else errorEl.removeAttribute("aria-describedby");
        errorEl = null;
      }
    }

    function showError(msg, focusEl) {
      if (errText) errText.textContent = msg;
      if (errBox) errBox.hidden = false;
      if (focusEl && typeof focusEl.focus === "function") {
        errorEl = (focusEl.type === "radio" || focusEl.name === "interests") ? focusEl.closest("fieldset") : focusEl;
        errorEl.setAttribute("aria-invalid", "true");
        var desc = errorEl.getAttribute("aria-describedby");
        errorEl.setAttribute("aria-describedby", (desc ? desc + " " : "") + "apply-error");
        focusEl.focus();
        if (errBox) errBox.scrollIntoView({ block: "nearest" });
      }
    }

    function clearDraftStorage() {
      try { localStorage.removeItem(DRAFT_KEY); } catch (_) {}
      if (draftBanner) draftBanner.hidden = true;
      if (clearCurrentDraft) clearCurrentDraft.hidden = true;
    }

    function saveDraft() {
      if (sending || steps.every(function (s) { return s.hidden; })) return;
      try {
        var data = { step: current, fields: {}, interests: [] };
        Array.prototype.slice.call(form.elements).forEach(function (el) {
          if (!el.name) return;
          if (el.type === "radio") {
            if (el.checked) data.fields[el.name] = el.value;
          } else if (el.type === "checkbox") {
            if (el.name === "interests") {
              if (el.checked) data.interests.push(el.value);
            } else if (el.name !== "consent") {
              data.fields[el.name] = el.checked;
            }
          } else {
            data.fields[el.name] = el.value;
          }
        });
        localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
        draftNoticeText.textContent = "Your answers save as a draft in this browser until you submit, clear your draft, or stop.";
        if (clearCurrentDraft) clearCurrentDraft.hidden = !!(draftBanner && !draftBanner.hidden);
      } catch (_) {
        draftNoticeText.textContent = "This browser could not save your draft. Keep this page open so you do not lose your answers.";
      }
    }

    function loadDraft() {
      try {
        var raw = localStorage.getItem(DRAFT_KEY);
        if (!raw) return;
        var data = JSON.parse(raw);
        if (!data || !data.fields) return;
        var restored = false;
        Object.keys(data.fields).forEach(function (name) {
          if (name === "consent") return;
          var val = data.fields[name];
          var els = form.querySelectorAll('[name="' + name + '"]');
          Array.prototype.slice.call(els).forEach(function (el) {
            if (el.type === "radio") {
              if (el.value === val) { el.checked = true; restored = true; }
            } else if (el.type !== "checkbox" && val) {
              el.value = val;
              restored = true;
            }
          });
        });
        if (Array.isArray(data.interests)) {
          data.interests.forEach(function (v) {
            var cb = form.querySelector('input[name="interests"][value="' + v.replace(/"/g, '\"') + '"]');
            if (cb) { cb.checked = true; restored = true; }
          });
        }
        if (restored && draftBanner) draftBanner.hidden = false;
      if (restored && Number.isInteger(data.step)) restoredStep = Math.max(0, Math.min(steps.length - 1, data.step));
        syncSelectedClasses();
      } catch (_) {}
    }

    function populateReview() {
      var getVal = function (name) {
        var checked = form.querySelector('input[name="' + name + '"]:checked');
        if (checked) return checked.value;
        var el = form.querySelector('[name="' + name + '"]');
        return el ? (el.value || "").trim() : "";
      };
      var interests = Array.prototype.slice.call(form.querySelectorAll('input[name="interests"]:checked')).map(function (c) { return c.value; });
      if (getVal("interests_other")) interests.push(getVal("interests_other"));
      var map = {
        "rev-name": (getVal("first_name") + (getVal("last_initial") ? " " + getVal("last_initial").toUpperCase() + (getVal("last_initial").endsWith(".") ? "" : ".") : "")).trim(),
        "rev-age": getVal("age"),
        "rev-email": getVal("email"),
        "rev-area": getVal("area"),
        "rev-track": getVal("track"),
        "rev-interests": interests.length ? interests.join(", ") : "Not specified",
        "rev-comm": getVal("comm_style"),
        "rev-call-window": getVal("call_window"),
        "rev-support-note": getVal("support_note")
      };
      Object.keys(map).forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.textContent = map[id] || "Not provided";
      });
    }

    function focusStepHeading(step) {
      var h = step.querySelector(".step-heading");
      if (h) {
        h.setAttribute("tabindex", "-1");
        h.focus({ preventScroll: false });
      }
    }

    function renderStep(idx, moveFocus) {
      current = Math.max(0, Math.min(steps.length - 1, idx));
      clearError();
      [under18Box, outsideBox, successBox, submitErrBox].forEach(function (b) { if (b) b.hidden = true; });
      if (progressWrap) progressWrap.hidden = false;
      if (stepActions) stepActions.hidden = false;
      if (draftNotice) draftNotice.hidden = false;
      if (timeline) timeline.hidden = false;

      steps.forEach(function (s, i) { s.hidden = i !== current; });
      if (progressLabel) {
        progressLabel.textContent = "Step " + (current + 1) + " of " + steps.length + " · " + STEP_TITLES[current];
      }
      if (progressFill) {
        progressFill.style.width = (((current + 1) / steps.length) * 100).toFixed(2) + "%";
      }
      if (backBtn) backBtn.hidden = current === 0;
      if (nextBtn) nextBtn.hidden = current === steps.length - 1;
      if (submitBtn) submitBtn.hidden = current !== steps.length - 1;
      if (current === steps.length - 1) {
        editingFromReview = false;
        populateReview();
      }
      if (nextBtn) nextBtn.innerHTML = editingFromReview ? "Return to review" : 'Continue <span aria-hidden="true">&#8594;</span>';
      syncSelectedClasses();
      if (moveFocus) focusStepHeading(steps[current]);
    }

    function showResult(box) {
      clearError();
      steps.forEach(function (s) { s.hidden = true; });
      if (progressWrap) progressWrap.hidden = true;
      if (stepActions) stepActions.hidden = true;
      if (draftNotice) draftNotice.hidden = true;
      if (draftBanner) draftBanner.hidden = true;
      if (timeline) timeline.hidden = box === under18Box || box === outsideBox;
      editingFromReview = false;
      [under18Box, outsideBox, successBox, submitErrBox].forEach(function (b) {
        if (b) b.hidden = b !== box;
      });
      if (box) {
        var h = box.querySelector("h2");
        if (h) { h.setAttribute("tabindex", "-1"); h.focus(); }
      }
    }

    function triggerUnder18Stop() {
      form.reset();
      clearDraftStorage();
      syncSelectedClasses();
      showResult(under18Box);
    }

    function triggerOutsideAreaStop() {
      clearDraftStorage();
      showResult(outsideBox);
    }

    function isValidEmail(value) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
    }

    function validateStep(idx) {
      clearError();
      if (idx === 0) {
        var gate = form.querySelector('input[name="is_adult"]:checked');
        if (!gate) {
          showError("Please confirm whether you are 18 or older and applying for yourself.", form.querySelector('input[name="is_adult"]'));
          return false;
        }
        if (gate.value === "no") {
          triggerUnder18Stop();
          return false;
        }
        return true;
      }
      if (idx === 1) {
        var first = form.querySelector('#f-first-name');
        var last = form.querySelector('#f-last-initial');
        var ageEl = form.querySelector('#f-age');
        var emailEl = form.querySelector('#f-email');
        if (!first || !first.value.trim()) {
          showError("Please enter your first name.", first);
          return false;
        }
        if (!last || !last.value.trim()) {
          showError("Please enter your last initial.", last);
          return false;
          }
          var ageRaw = ageEl ? ageEl.value.trim() : "";
          if (!ageRaw && !(ageEl && ageEl.validity && ageEl.validity.badInput)) {
        showError("Please enter your age.", ageEl);
        return false;
      }
        if (!/^\d+$/.test(ageRaw)) {
          showError("Please enter your age as a whole number.", ageEl);
          return false;
        }
        var ageNum = parseInt(ageRaw, 10);
        if (ageNum < 18) {
          triggerUnder18Stop();
          return false;
        }
        if (ageNum > 120) {
          showError("Please enter an age of 120 or younger.", ageEl);
          return false;
        }
        var emailVal = emailEl ? emailEl.value.trim() : "";
        if (!isValidEmail(emailVal)) {
          showError("Please enter a valid email address (for example, name@example.com).", emailEl);
          return false;
        }
        return true;
      }
      if (idx === 2) {
        var area = form.querySelector('input[name="area"]:checked');
        if (!area) {
          showError("Please select the area where you live.", form.querySelector('input[name="area"]'));
          return false;
        }
        if (area.value.indexOf("Outside") === 0) {
          triggerOutsideAreaStop();
          return false;
        }
        return true;
      }
      if (idx === 3) {
        var track = form.querySelector('input[name="track"]:checked');
        if (!track) {
          showError("Please choose the kind of introductions you are looking for.", form.querySelector('input[name="track"]'));
          return false;
        }
        return true;
      }
      if (idx === 4) {
        var checked = form.querySelectorAll('input[name="interests"]:checked');
        var other = form.querySelector('[name="interests_other"]');
        if (!checked.length && (!other || !other.value.trim())) {
          showError("Please pick at least one interest or type your own.", form.querySelector('input[name="interests"]'));
          return false;
        }
        return true;
      }
      if (idx === 5) {
        var comm = form.querySelector('input[name="comm_style"]:checked');
        if (!comm) {
          showError("Please choose how you prefer to communicate and meet.", form.querySelector('input[name="comm_style"]'));
          return false;
        }
        return true;
      }
      if (idx === 6) {
        var consent = form.querySelector('input[name="consent"]');
        if (!consent || !consent.checked) {
          showError("Please read and check the consent box before sending your application.", consent);
          return false;
        }
        return true;
      }
      return true;
    }

    function firstInvalidStep() {
      for (var i = 0; i < steps.length; i++) {
        if (!validateStep(i)) return i;
      }
      return -1;
    }

    function readUtm() {
      try {
        var raw = localStorage.getItem("scc-utm-first");
        return raw ? JSON.parse(raw) : {};
      } catch (_) {
        return {};
      }
    }

    function clip(v, n) {
      return String(v || "").trim().slice(0, n);
    }

    function buildApplication() {
      var getVal = function (name) {
        var checked = form.querySelector('input[name="' + name + '"]:checked');
        if (checked) return checked.value;
        var el = form.querySelector('[name="' + name + '"]');
        return el ? el.value : "";
      };
      var interests = Array.prototype.slice.call(form.querySelectorAll('input[name="interests"]:checked')).map(function (c) { return c.value; });
      var otherInt = clip(getVal("interests_other"), 200);
      if (otherInt) interests.push(otherInt);

      var consentLabel = form.querySelector(".consent-row span");
      var fullConsentText = consentLabel ? consentLabel.textContent.replace(/\s+/g, " ").trim() : "";
      var utm = readUtm();
      var params = new URLSearchParams(window.location.search);

      return {
        firstName: clip(getVal("first_name"), 80),
        lastInitial: clip(getVal("last_initial"), 4).toUpperCase(),
        age: parseInt(getVal("age"), 10),
        email: clip(getVal("email"), 160),
        area: clip(getVal("area"), 120),
        track: clip(getVal("track"), 80),
        interests: clip(interests.join(", "), 600),
        commStyle: clip(getVal("comm_style"), 160),
        callWindow: clip(getVal("call_window"), 200),
        supportNote: clip(getVal("support_note"), 500),
        consent: true,
        consentText: fullConsentText,
        policyVersion: POLICY_VERSION,
        utmSource: clip(utm.utm_source, 100),
        utmMedium: clip(utm.utm_medium, 100),
        utmCampaign: clip(utm.utm_campaign, 120),
        utmTerm: clip(utm.utm_term, 100),
        utmContent: clip(utm.utm_content, 100),
        utmLandingPage: clip(utm.landing_page, 160),
        utmFirstTouchAt: clip(utm.first_touch_at, 40),
        submittedFrom: window.location.pathname,
        isTest: params.get("test") === "1"
      };
    }

    var WIX_CLIENT_ID = "70be5349-9387-4661-9688-2962b07cfdd1";
    var tokenPromise = null;
    function visitorToken() {
      if (tokenPromise) return tokenPromise;
      tokenPromise = fetch("https://www.wixapis.com/oauth2/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: WIX_CLIENT_ID, grantType: "anonymous" })
      }).then(function (r) {
        if (!r.ok) throw new Error("token " + r.status);
        return r.json();
      }).then(function (j) {
        if (!j.access_token) throw new Error("no token");
        return j.access_token;
      }).catch(function (err) {
        tokenPromise = null;
        throw err;
      });
      return tokenPromise;
    }

    // Insert-only: ClubApplications permits ANYONE to insert, ADMIN-only to read/update/remove.
    function sendApplication(data) {
      return visitorToken().then(function (token) {
        return fetch("https://www.wixapis.com/wix-data/v2/items", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": token },
          body: JSON.stringify({ dataCollectionId: "ClubApplications", dataItem: { data: data } })
        });
      }).then(function (r) {
        if (!r.ok) throw new Error("insert " + r.status);
        return r.json();
      }).then(function (j) {
        if (!j || !j.dataItem || !j.dataItem.id) throw new Error("insert not confirmed");
        return j.dataItem.id;
      });
    }

    function showSubmitError() {
      showResult(submitErrBox);
    }

    if (outsideBackBtn) {
      outsideBackBtn.addEventListener("click", function () {
        renderStep(2, true);
      });
    }

    document.getElementById("under18-restart").addEventListener("click", function () {
      form.reset();
      clearDraftStorage();
      renderStep(0, true);
    });
    document.getElementById("apply-retry").addEventListener("click", function () {
      renderStep(steps.length - 1, true);
    });

    form.addEventListener("change", function () {
      clearError();
      syncSelectedClasses();
      saveDraft();
    });
    form.addEventListener("input", function () {
      clearError();
      saveDraft();
    });

    function resetApplication() {
      if (sending) return;
      form.reset();
      clearDraftStorage();
      editingFromReview = false;
      syncSelectedClasses();
      renderStep(0, true);
    }
    if (clearDraftBtn) clearDraftBtn.addEventListener("click", resetApplication);
    if (clearCurrentDraft) clearCurrentDraft.addEventListener("click", resetApplication);

    function showPreviousError(index, msg, field) {
      renderStep(index, true);
      if (msg) showError(msg, field);
    }

    function captureErrorField() {
      if (errorEl && errorEl.tagName === "FIELDSET") return document.activeElement;
      return errorEl;
    }

    function advance() {
      if (sending || !validateStep(current)) return;
      var target = Math.min(steps.length - 1, current + 1);
      if (editingFromReview) {
        for (var i = 0; i < steps.length - 1; i++) {
          if (!validateStep(i)) {
            if (under18Box.hidden && outsideBox.hidden) {
              showPreviousError(i, errText.textContent, captureErrorField());
            }
            return;
          }
        }
        target = steps.length - 1;
      }
      renderStep(target, true);
      saveDraft();
    }

    if (nextBtn) nextBtn.addEventListener("click", advance);
    if (backBtn) {
      backBtn.addEventListener("click", function () {
        if (sending) return;
        editingFromReview = false;
        renderStep(Math.max(0, current - 1), true);
        try {
          if (localStorage.getItem(DRAFT_KEY)) saveDraft();
        } catch (_) {}
      });
    }

    Array.prototype.slice.call(form.querySelectorAll(".review-edit")).forEach(function (button) {
      button.addEventListener("click", function () {
        if (sending) return;
        editingFromReview = true;
        renderStep(Number(button.dataset.edit), true);
        saveDraft();
      });
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (sending) return;

      if (current < steps.length - 1) {
        advance();
        return;
      }

      var bad = firstInvalidStep();
      if (bad !== -1) {
        var stopped = (under18Box && !under18Box.hidden) || (outsideBox && !outsideBox.hidden);
        if (!stopped && bad !== current) {
            showPreviousError(bad, errText ? errText.textContent : "", captureErrorField());
        }
        return;
      }

      var params = new URLSearchParams(window.location.search);
      if (params.get("test_error") === "1") {
        showSubmitError();
        return;
      }

      var firstName = (form.querySelector('[name="first_name"]').value || "").trim() || "there";
      var nameSpan = document.getElementById("success-name");
      if (nameSpan) nameSpan.textContent = firstName;

      var data = buildApplication();
      sending = true;
      form.setAttribute("aria-busy", "true");
      if (backBtn) backBtn.disabled = true;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Sending...";
      }
      sendApplication(data).then(function () {
        clearDraftStorage();
        form.reset();
        syncSelectedClasses();
        showResult(successBox);
      }).catch(function () {
        showSubmitError();
      }).then(function () {
        sending = false;
        form.removeAttribute("aria-busy");
        if (backBtn) backBtn.disabled = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Send application";
        }
      });
    });

    function completedStep(idx) {
      var checked = function (name) { return form.querySelector('input[name="' + name + '"]:checked'); };
      var value = function (id) { return document.getElementById(id).value.trim(); };
      if (idx === 0) return !!checked("is_adult") && checked("is_adult").value === "yes";
      if (idx === 1) {
        var age = value("f-age");
        return !!value("f-first-name") && !!value("f-last-initial") && isValidEmail(value("f-email")) && /^\d+$/.test(age) && Number(age) >= 18 && Number(age) <= 120;
      }
      if (idx === 2) return !!checked("area") && checked("area").value.indexOf("Outside") !== 0;
      if (idx === 3) return !!checked("track");
      if (idx === 4) return !!checked("interests") || !!value("f-interests-other");
      if (idx === 5) return !!checked("comm_style");
      return false;
    }

    loadDraft();
    var initialStep = 0;
    while (initialStep < restoredStep && completedStep(initialStep)) initialStep++;
    renderStep(initialStep, false);
  }
})();
