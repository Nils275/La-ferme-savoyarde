/* =========================================================================
   Univers sonore discret - La Ferme Savoyarde
   Sons synthétisés à la volée en Web Audio (aucun fichier externe, aucune
   bibliothèque). Désactivés par défaut, préférences partagées via localStorage,
   aucun son avant interaction utilisateur.
   ========================================================================= */
(function () {
  "use strict";

  var STORE_KEY = "lfs.sons.v1";
  /* Nouveau visiteur : bruitages activés, volume doux. Un choix enregistré
     (coupure ou volume) reste toujours prioritaire. */
  var prefs = { enabled: true, volume: 80 };
  var ctx = null;
  var master = null;
  var analyser = null;
  var noiseBuffer = null;
  var activeVoices = 0;
  var lastPlayed = {};
  var lastSoundName = null;
  var MAX_VOICES = 6;

  var MIN_INTERVAL = { hover: 280, click: 70, add: 90, remove: 90, paper: 160, success: 500, error: 500, menuOpen: 180, menuClose: 180, page: 120, back: 150, top: 150, link: 60, anchor: 250, filter: 140 };
  var DURATIONS = { click: .12, hover: .08, add: .14, remove: .16, paper: .16, success: .5, error: .22, menuOpen: .1, menuClose: .12, page: .12, back: .15, top: .12, link: .06, anchor: .3, filter: .09 };

  function loadPrefs() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      prefs.enabled = saved && saved.enabled === true;
      var volume = saved && Number(saved.volume);
      if (isFinite(volume)) prefs.volume = Math.max(0, Math.min(100, volume));
    } catch (e) {}
  }
  function savePrefs() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ enabled: prefs.enabled, volume: prefs.volume })); } catch (e) {}
  }
  function reducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  function canResume() {
    return !navigator.userActivation || navigator.userActivation.isActive;
  }
  function masterValue() { return (prefs.volume / 100) * .5; }

  function ensureContext() {
    var AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!ctx) {
      if (!canResume()) return null;
      try {
        ctx = new AudioCtor();
        master = ctx.createGain();
        master.gain.value = masterValue();
        analyser = ctx.createAnalyser();
        analyser.fftSize = 2048;
        master.connect(ctx.destination);
        master.connect(analyser);
      } catch (e) {
        ctx = null; master = null; analyser = null;
        return null;
      }
    }
    if (ctx.state === "suspended" && canResume()) {
      try { ctx.resume(); } catch (e) {}
    }
    return ctx;
  }

  function level() {
    if (!analyser) return 0;
    var data = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(data);
    var sum = 0;
    for (var i = 0; i < data.length; i++) {
      var value = (data[i] - 128) / 128;
      sum += value * value;
    }
    return Math.sqrt(sum / data.length);
  }

  function peak() {
    if (!analyser) return 0;
    var data = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(data);
    var max = 0;
    for (var i = 0; i < data.length; i++) max = Math.max(max, Math.abs((data[i] - 128) / 128));
    return max;
  }

  function getNoise(context) {
    if (noiseBuffer && noiseBuffer.sampleRate === context.sampleRate) return noiseBuffer;
    var length = Math.floor(context.sampleRate * .3);
    noiseBuffer = context.createBuffer(1, length, context.sampleRate);
    var data = noiseBuffer.getChannelData(0);
    for (var i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return noiseBuffer;
  }

  function tone(context, destination, options) {
    var start = context.currentTime + (options.delay || 0);
    var osc = context.createOscillator();
    var gain = context.createGain();
    osc.type = options.type || "sine";
    osc.frequency.setValueAtTime(options.freq, start);
    if (options.endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFreq), start + options.duration);
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002, options.gain || .04), start + (options.attack || .008));
    gain.gain.exponentialRampToValueAtTime(.0001, start + options.duration);
    osc.connect(gain);
    gain.connect(destination);
    osc.start(start);
    osc.stop(start + options.duration + .03);
  }

  function noise(context, destination, options) {
    var start = context.currentTime + (options.delay || 0);
    var source = context.createBufferSource();
    source.buffer = getNoise(context);
    var filter = context.createBiquadFilter();
    filter.type = options.type || "bandpass";
    filter.frequency.value = options.freq || 1800;
    filter.Q.value = options.q || .8;
    var gain = context.createGain();
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002, options.gain || .03), start + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, start + options.duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    source.start(start);
    source.stop(start + options.duration + .02);
  }

  /* Sons originaux, courts et doux. */
  var SOUNDS = {
    click: function (context, out) {
      tone(context, out, { freq: 320, endFreq: 240, type: "triangle", duration: .07, gain: .4 });
      noise(context, out, { duration: .03, gain: .12, type: "lowpass", freq: 1400 });
    },
    hover: function (context, out) {
      tone(context, out, { freq: 1568, type: "sine", duration: .055, gain: .06 });
    },
    add: function (context, out) {
      tone(context, out, { freq: 420, endFreq: 760, type: "sine", duration: .1, gain: .4 });
    },
    remove: function (context, out) {
      tone(context, out, { freq: 560, endFreq: 300, type: "triangle", duration: .11, gain: .3 });
    },
    paper: function (context, out) {
      noise(context, out, { duration: .12, gain: .24, type: "bandpass", freq: 2200, q: .7 });
    },
    success: function (context, out) {
      [523.25, 659.25, 783.99].forEach(function (freq, index) {
        tone(context, out, { freq: freq, type: "sine", duration: .32, gain: .27, delay: index * .08 });
      });
    },
    error: function (context, out) {
      tone(context, out, { freq: 220, endFreq: 170, type: "triangle", duration: .18, gain: .3 });
    },
    menuOpen: function (context, out) {
      noise(context, out, { duration: .08, gain: .18, type: "lowpass", freq: 1300 });
    },
    menuClose: function (context, out) {
      noise(context, out, { duration: .1, gain: .12, type: "bandpass", freq: 520, q: .7 });
      tone(context, out, { freq: 180, endFreq: 140, type: "sine", duration: .08, gain: .12 });
    },
    page: function (context, out) {
      tone(context, out, { freq: 620, endFreq: 820, type: "sine", duration: .1, gain: .06 });
      noise(context, out, { duration: .05, gain: .05, type: "bandpass", freq: 1800, q: .6 });
    },
    back: function (context, out) {
      tone(context, out, { freq: 520, endFreq: 320, type: "triangle", duration: .13, gain: .2 });
    },
    top: function (context, out) {
      tone(context, out, { freq: 300, endFreq: 680, type: "sine", duration: .1, gain: .35 });
    },
    link: function (context, out) {
      tone(context, out, { freq: 440, endFreq: 360, type: "triangle", duration: .045, gain: .16 });
    },
    anchor: function (context, out) {
      [880, 1174.66].forEach(function (freq, index) {
        tone(context, out, { freq: freq, type: "sine", duration: .22, gain: .12, delay: index * .06 });
      });
    },
    filter: function (context, out) {
      tone(context, out, { freq: 1046, type: "sine", duration: .05, gain: .14 });
    }
  };

  function throttled(name) {
    var now = Date.now();
    if (lastPlayed[name] && now - lastPlayed[name] < (MIN_INTERVAL[name] || 80)) return true;
    lastPlayed[name] = now;
    return false;
  }

  function trackVoice(name) {
    activeVoices++;
    window.setTimeout(function () { activeVoices = Math.max(0, activeVoices - 1); }, (DURATIONS[name] || .3) * 1000 + 80);
  }

  function emit(name, context) {
    try {
      SOUNDS[name](context, master);
      trackVoice(name);
      lastSoundName = name;
      return true;
    } catch (e) {
      return false;
    }
  }

  function play(name, force) {
    if (!SOUNDS[name]) return false;
    if (!force && !prefs.enabled) return false;
    if (name === "hover" && !ctx) return false;
    if (reducedMotion() && (name === "hover" || name === "page" || name === "anchor")) return false;
    if (throttled(name)) return false;
    if (activeVoices >= MAX_VOICES) return false;
    var context = ensureContext();
    if (!context) return false;
    if (context.state === "running") return emit(name, context);
    if (context.state === "suspended" && canResume()) {
      context.resume().then(function () {
        if (context.state === "running") emit(name, context);
        renderControl();
      }).catch(function () {});
      return true;
    }
    return false;
  }

  /* Démo demandée explicitement depuis le contrôle : ne modifie pas la
     préférence du visiteur, tente la lecture et rapporte l'état réel. */
  function test() {
    return new Promise(function (resolve) {
      var context = ensureContext();
      if (!context) {
        resolve({ ok: false, message: "Le navigateur ne permet pas l'audio pour le moment. Vérifiez le mode silencieux et réessayez.", context: "unavailable" });
        return;
      }
      var resume = context.state === "running" ? Promise.resolve() : context.resume();
      resume.then(function () {
        if (context.state !== "running") {
          resolve({ ok: false, message: "Le navigateur bloque encore l'audio. Cliquez à nouveau ou vérifiez les autorisations de lecture.", context: context.state });
          return;
        }
        ["click", "add", "filter", "success"].forEach(function (name, index) {
          window.setTimeout(function () { play(name, true); }, index * 240);
        });
        resolve({ ok: true, message: "Démo lancée : quatre bruitages doux devraient être audibles (volume " + prefs.volume + " %).", context: context.state, volume: prefs.volume });
      }).catch(function () {
        resolve({ ok: false, message: "La lecture audio a été refusée par le navigateur.", context: context.state });
      });
    });
  }

  /* --------------------------------------------------------- Contrôle UI */
  var control = null;

  function renderControl() {
    if (!control) return;
    var toggle = control.querySelector("[data-sound-toggle]");
    var label = control.querySelector("[data-sound-label]");
    var volume = control.querySelector("[data-sound-volume]");
    var range = control.querySelector("[data-sound-range]");
    var testButton = control.querySelector("[data-sound-test]");
    var status = control.querySelector("[data-sound-status]");
    var running = Boolean(ctx && ctx.state === "running");
    toggle.setAttribute("aria-pressed", prefs.enabled ? "true" : "false");
    toggle.setAttribute("aria-label", prefs.enabled ? "Désactiver les sons du site" : "Activer les sons du site");
    label.textContent = !prefs.enabled ? "Sons coupés" : running ? "Sons activés" : "Sons en attente";
    volume.hidden = !prefs.enabled;
    if (testButton) testButton.hidden = !prefs.enabled;
    range.value = String(prefs.volume);
    if (status) {
      status.textContent = !prefs.enabled
        ? "Sons du site coupés."
        : running
          ? "Sons du site activés, volume " + prefs.volume + " pour cent."
          : "Sons activés, en attente d'une interaction pour démarrer l'audio.";
    }
  }

  function buildControl() {
    var footer = document.querySelector(".site-footer__info") || document.querySelector(".site-footer__bottom");
    if (!footer) return;
    control = document.createElement("div");
    control.className = "sound-control";
    control.setAttribute("data-sound-control", "");
    control.innerHTML =
      '<button class="sound-control__toggle" type="button" data-sound-toggle aria-pressed="false">' +
        '<span class="sound-control__icon" aria-hidden="true">♪</span><span data-sound-label>Sons coupés</span>' +
      '</button>' +
      '<label class="sound-control__volume" data-sound-volume hidden>Volume' +
        '<input type="range" min="0" max="100" step="5" value="50" data-sound-range>' +
      '</label>' +
      '<button class="sound-control__test" type="button" data-sound-test hidden>Tester les bruitages</button>' +
      '<span class="sound-control__message" data-sound-message aria-live="polite"></span>' +
      '<span class="visually-hidden" data-sound-status aria-live="polite"></span>';
    footer.appendChild(control);

    control.querySelector("[data-sound-toggle]").addEventListener("click", function () {
      prefs.enabled = !prefs.enabled;
      if (prefs.enabled) play("click");
      savePrefs();
      renderControl();
    });
    var range = control.querySelector("[data-sound-range]");
    range.addEventListener("input", function () {
      prefs.volume = Math.max(0, Math.min(100, Number(range.value) || 0));
      if (master) master.gain.value = masterValue();
      savePrefs();
      renderControl();
    });
    range.addEventListener("change", function () { play("filter"); });
    var testButton = control.querySelector("[data-sound-test]");
    var message = control.querySelector("[data-sound-message]");
    if (testButton) testButton.addEventListener("click", function () {
      if (message) message.textContent = "Test en cours…";
      test().then(function (result) {
        if (message) message.textContent = result.message;
        renderControl();
      });
    });
    renderControl();
  }

  /* -------------------------------------------------- Écoute des pages */
  function onReady() {
    loadPrefs();
    buildControl();

    document.addEventListener("pointerdown", function () {
      if (!prefs.enabled) return;
      ensureContext();
      renderControl();
    }, { once: true, capture: true, passive: true });

    function menuOpened(element) {
      if (element.matches("[data-selection-open]")) return true;
      if (element.matches("[data-selection-close]")) return false;
      return element.getAttribute("aria-expanded") === "true";
    }

    document.addEventListener("click", function (event) {
      if (!prefs.enabled) return;
      if (event.target.closest("[data-sound-control]")) return;
      var menuElement = event.target.closest("[data-menu-toggle],[data-selection-open],[data-selection-close]");
      var element = event.target.closest("button, a");
      if (!menuElement && !element) return;
      var name = "";
      if (menuElement) name = menuOpened(menuElement) ? "menuOpen" : "menuClose";
      else if (element.matches(".back-to-top")) name = "top";
      else if (element.closest("[data-sound-back]")) name = "back";
      else if (element.matches("[data-add-product]")) name = "add";
      else if (element.matches("[data-remove]")) name = "remove";
      else if (element.matches("[data-qty]")) name = Number(element.getAttribute("data-qty")) > 0 ? "add" : "remove";
      else if (element.matches("[data-filter],[data-blog-filter],[data-post-filter],[data-event-tab]")) name = "filter";
      else if (element.matches('a[href*="produit.html"]')) name = "paper";
      else if (element.matches('a[href^="#"]')) name = "anchor";
      else if (element.matches("a[href]")) {
        var href = element.getAttribute("href") || "";
        if (/^javascript:/i.test(href)) name = "";
        else name = /^(https?:|mailto:|tel:)/i.test(href) || element.getAttribute("target") === "_blank" ? "link" : "page";
      } else if (element.matches("button, .button, .product-card__btn, .link-arrow, .filter-chip, .site-nav__link")) {
        name = "click";
      }
      if (name) play(name);
    });

    var lastHover = 0;
    document.addEventListener("pointerover", function (event) {
      if (!prefs.enabled || event.pointerType === "touch") return;
      if (event.target.closest("[data-sound-control]")) return;
      var element = event.target.closest("button, a.button, .filter-chip, .product-card__btn, .link-arrow, .site-nav__link");
      if (!element) return;
      var now = Date.now();
      if (now - lastHover < 260) return;
      lastHover = now;
      play("hover");
    }, { passive: true });

    var lastSelectionCount = null;
    document.addEventListener("lfs:selection-change", function (event) {
      var count = event.detail && typeof event.detail.count === "number" ? event.detail.count : 0;
      if (prefs.enabled && lastSelectionCount !== null) {
        if (count > lastSelectionCount) play("add");
        else if (count < lastSelectionCount && count > 0) play("remove");
      }
      lastSelectionCount = count;
    });
  }

  window.LFSSound = {
    play: play,
    test: test,
    isEnabled: function () { return prefs.enabled; },
    getVolume: function () { return prefs.volume; },
    state: function () {
      return {
        enabled: prefs.enabled,
        volume: prefs.volume,
        context: ctx ? ctx.state : "uninitialized",
        activeVoices: activeVoices,
        lastSound: lastSoundName,
        level: level(),
        peak: peak(),
        masterGain: master ? master.gain.value : null,
        reducedMotion: reducedMotion()
      };
    }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", onReady, { once: true });
  else onReady();
})();
