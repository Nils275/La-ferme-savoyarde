/* =========================================================================
   Thèmes saisonniers - La Ferme Savoyarde
   Couche décorative centralisée : le thème actif est calculé côté serveur
   (Europe/Paris, Pâques comprise) et appliqué via des classes et des calques
   SVG légers. Aucun thème = aucune modification du design normal.
   ========================================================================= */
(function () {
  "use strict";

  var SHAPES = {
    snowflake: '<svg viewBox="0 0 24 24" focusable="false"><path d="M12 2v20M4 6l16 12M20 6L4 18M8 4l4 3 4-3M8 20l4-3 4 3" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>',
    star: '<svg viewBox="0 0 24 24" focusable="false"><path d="M12 2.5l2.4 6.2 6.6.5-5 4.3 1.5 6.5-5.5-3.4-5.5 3.4 1.5-6.5-5-4.3 6.6-.5Z" fill="currentColor"/></svg>',
    heart: '<svg viewBox="0 0 24 24" focusable="false"><path d="M12 21s-8-5.1-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.9-8 11-8 11Z" fill="currentColor"/></svg>',
    egg: '<svg viewBox="0 0 24 24" focusable="false"><path d="M12 2.5c4 5.2 7 9.3 7 13a7 7 0 0 1-14 0c0-3.7 3-7.8 7-13Z" fill="currentColor"/><path d="M8.5 15c1.5 1.4 3 2 5 2" fill="none" stroke="#fff3e3" stroke-width="1.2" stroke-linecap="round"/></svg>',
    flower: '<svg viewBox="0 0 24 24" focusable="false"><g fill="currentColor"><circle cx="12" cy="6" r="3.2"/><circle cx="18" cy="11" r="3.2"/><circle cx="15.5" cy="18" r="3.2"/><circle cx="8.5" cy="18" r="3.2"/><circle cx="6" cy="11" r="3.2"/></g><circle cx="12" cy="12.5" r="2.4" fill="#f2d34f"/></svg>',
    leaf: '<svg viewBox="0 0 24 24" focusable="false"><path d="M20 4C10 4 4 9 4 17c0 1 .3 2 .8 3C8 13 13 9 20 8c-5 2-9 6-11 12 8 1 11-6 11-16Z" fill="currentColor"/></svg>',
    berry: '<svg viewBox="0 0 24 24" focusable="false"><circle cx="9" cy="14" r="5" fill="currentColor"/><circle cx="15" cy="16" r="4.2" fill="currentColor"/><circle cx="14" cy="9.5" r="4" fill="currentColor"/><path d="M12 6c1-3 4-4 6-3-1 3-3 4-6 4Z" fill="#879078"/></svg>',
    pumpkin: '<svg viewBox="0 0 24 24" focusable="false"><ellipse cx="12" cy="14" rx="8.5" ry="7" fill="currentColor"/><ellipse cx="12" cy="14" rx="3.4" ry="7" fill="rgba(0,0,0,.13)"/><path d="M12 7c0-2 1-4 3-4-1 2-1 4 0 5" fill="none" stroke="#879078" stroke-width="1.6" stroke-linecap="round"/></svg>',
    pancake: '<svg viewBox="0 0 24 24" focusable="false"><ellipse cx="12" cy="17" rx="9" ry="3.4" fill="#d8bfa5"/><ellipse cx="12" cy="14.5" rx="9" ry="3.4" fill="currentColor"/><ellipse cx="12" cy="12" rx="9" ry="3.4" fill="#d8bfa5"/><ellipse cx="12" cy="9.5" rx="9" ry="3.4" fill="currentColor"/><path d="M9 5c1-2 3-2 4 0" fill="none" stroke="#f2d34f" stroke-width="1.4" stroke-linecap="round"/></svg>',
    confetti: '<svg viewBox="0 0 24 24" focusable="false"><rect x="4" y="5" width="5" height="2.4" rx="1.2" fill="currentColor" transform="rotate(-24 6.5 6.2)"/><rect x="14" y="4" width="6" height="2.4" rx="1.2" fill="#f2d34f" transform="rotate(18 17 5)"/><rect x="5" y="14" width="6" height="2.4" rx="1.2" fill="#b96578" transform="rotate(32 8 15)"/><rect x="15" y="15" width="5" height="2.4" rx="1.2" fill="currentColor" transform="rotate(-18 17.5 16)"/><circle cx="12" cy="10" r="1.5" fill="#879078"/></svg>'
  };

  var params = new URLSearchParams(location.search);
  var previewId = params.get("theme-preview");
  var forcedIntroId = params.get("theme-intro");
  var introOpen = false;

  var GARLAND = (function () {
    var bulbs = "";
    for (var i = 0; i < 12; i++) {
      bulbs += '<circle class="ti-bulb" cx="' + (40 + i * 65) + '" cy="' + (35 + Math.sin((i / 11) * Math.PI) * 45).toFixed(1) + '" r="7" style="--i:' + i + '"/>';
    }
    return '<svg class="ti-garland" viewBox="0 0 800 120" preserveAspectRatio="none" aria-hidden="true"><path class="ti-garland__wire" d="M0 10 C 180 110, 620 110, 800 10"/><g>' + bulbs + '</g></svg>';
  })();

  var EXTRA_MARKUP = {
    garland: GARLAND,
    tree: '<svg class="ti-tree" viewBox="0 0 120 160" aria-hidden="true"><path d="M60 8 18 70h24L12 118h96L78 70h24Z" fill="#5e6c50"/><rect x="54" y="118" width="12" height="28" fill="#6b4326"/></svg>',
    fireworks: '<canvas class="ti-fireworks" aria-hidden="true"></canvas>',
    pan: '<svg class="ti-pan" viewBox="0 0 240 130" aria-hidden="true"><ellipse cx="100" cy="78" rx="78" ry="26" fill="#522a27"/><ellipse cx="100" cy="72" rx="72" ry="22" fill="#3f2a1e"/><rect x="172" y="64" width="50" height="10" rx="5" fill="#522a27" transform="rotate(-12 172 64)"/><ellipse class="ti-pancake" cx="100" cy="64" rx="30" ry="10" fill="#e7bd76"/></svg><span class="ti-honey ti-honey--1"></span><span class="ti-honey ti-honey--2"></span><span class="ti-honey ti-honey--3"></span>',
    hearts: '<span class="ti-heart ti-heart--1">' + SHAPES.heart + '</span><span class="ti-heart ti-heart--2">' + SHAPES.heart + '</span><span class="ti-heart ti-heart--3">' + SHAPES.heart + '</span>',
    floral: '<svg class="ti-floral" viewBox="0 0 240 140" aria-hidden="true"><path class="ti-stem" d="M120 138C120 100 92 78 62 64M120 138C120 96 150 72 182 58"/><circle class="ti-flower ti-flower--1" cx="62" cy="64" r="12"/><circle class="ti-flower ti-flower--2" cx="182" cy="58" r="14"/><circle class="ti-flower ti-flower--3" cx="120" cy="46" r="10"/></svg>',
    eggs: [1, 2, 3, 4, 5].map(function (n) { return '<span class="ti-egg ti-egg--' + n + '">' + SHAPES.egg + '</span>'; }).join(""),
    flowers: [1, 2, 3, 4, 5, 6].map(function (n) { return '<span class="ti-bloom ti-bloom--' + n + '">' + SHAPES.flower + '</span>'; }).join(""),
    bunny: '<svg class="ti-bunny" viewBox="0 0 80 60" aria-hidden="true"><ellipse cx="38" cy="42" rx="22" ry="14" fill="#d8bfa5"/><circle cx="20" cy="28" r="10" fill="#d8bfa5"/><ellipse cx="16" cy="14" rx="4" ry="12" fill="#d8bfa5" transform="rotate(-14 16 14)"/><ellipse cx="24" cy="13" rx="4" ry="12" fill="#d8bfa5" transform="rotate(10 24 13)"/><circle cx="17" cy="27" r="1.5" fill="#522a27"/></svg>',
    pumpkins: [1, 2, 3].map(function (n) { return '<span class="ti-pumpkin ti-pumpkin--' + n + '">' + SHAPES.pumpkin + '</span>'; }).join(""),
    bats: [1, 2, 3].map(function (n) { return '<span class="ti-bat ti-bat--' + n + '"><svg viewBox="0 0 40 20" aria-hidden="true"><path d="M20 6c-4-6-12-6-18-2 4 2 5 6 7 9 3-2 6-2 11-3 5 1 8 1 11 3 2-3 3-7 7-9-6-4-14-4-18 2Z" fill="#3f2a1e"/></svg></span>'; }).join(""),
    smoke: [1, 2, 3].map(function (n) { return '<span class="ti-smoke ti-smoke--' + n + '"></span>'; }).join(""),
    petals: [1, 2, 3, 4, 5, 6].map(function (n) { return '<span class="ti-petal ti-petal--' + n + '">' + SHAPES.flower + '</span>'; }).join(""),
    sun: '<svg class="ti-sun" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="24" fill="#f2d34f"/><g stroke="#f2d34f" stroke-width="3" stroke-linecap="round"><path d="M60 10v18M60 92v18M10 60h18M92 60h18M25 25l13 13M82 82l13 13M95 25 82 38M38 82 25 95"/></g></svg>',
    berries: [1, 2, 3, 4].map(function (n) { return '<span class="ti-berry ti-berry--' + n + '">' + SHAPES.berry + '</span>'; }).join(""),
    leaves: [1, 2, 3, 4, 5, 6, 7, 8].map(function (n) { return '<span class="ti-leaf ti-leaf--' + n + '">' + SHAPES.leaf + '</span>'; }).join("")
  };
  var SCENES = {
    noel: ["garland", "tree"],
    "nouvel-an": ["fireworks"],
    chandeleur: ["pan"],
    "saint-valentin": ["hearts", "floral"],
    paques: ["eggs", "flowers", "bunny"],
    halloween: ["pumpkins", "bats", "smoke"],
    printemps: ["flowers", "petals"],
    ete: ["sun", "berries"],
    automne: ["leaves"]
  };

  function sceneMarkup(theme) {
    var motif = SHAPES[theme.motif] || SHAPES.star;
    var extras = (SCENES[theme.id] || []).map(function (name) { return EXTRA_MARKUP[name] || ""; }).join("");
    var shapes = "";
    for (var i = 0; i < 10; i++) {
      shapes += '<span class="theme-intro__shape" style="left:' + (5 + ((i * 41) % 90)) + '%;top:' + (6 + ((i * 31) % 78)) + '%;--d:' + (i * .18) + 's;--r:' + ((i * 27) % 50 - 25) + 'deg;--s:' + (.7 + (i % 3) * .25) + '">' + motif + '</span>';
    }
    return '<span class="theme-intro__big">' + motif + '</span>' + extras + shapes;
  }

  function playIntroChime() {
    var AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    try {
      var context = new AudioCtor();
      var now = context.currentTime;
      [523.25, 659.25, 783.99].forEach(function (freq, index) {
        var osc = context.createOscillator();
        var gain = context.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(.0001, now + index * .12);
        gain.gain.exponentialRampToValueAtTime(.06, now + index * .12 + .02);
        gain.gain.exponentialRampToValueAtTime(.0001, now + index * .12 + .5);
        osc.connect(gain);
        gain.connect(context.destination);
        osc.start(now + index * .12);
        osc.stop(now + index * .12 + .55);
      });
      window.setTimeout(function () { context.close(); }, 1400);
    } catch (error) { /* le son reste facultatif */ }
  }

  function startFireworks(canvas) {
    var context = canvas.getContext && canvas.getContext("2d");
    if (!context) return function () {};
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var width = 0;
    var height = 0;
    var particles = [];
    var raf = 0;
    var started = 0;
    var bursts = [[300, .25, .35], [850, .7, .28], [1400, .45, .42], [2000, .82, .38], [2600, .3, .3]];
    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function burst(x, y) {
      var colors = ["#f2d34f", "#fff3e3", "#b96578", "#d8bfa5"];
      for (var i = 0; i < 34; i++) {
        var angle = Math.random() * Math.PI * 2;
        var speed = .6 + Math.random() * 2.6;
        particles.push({ x: x, y: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color: colors[i % colors.length] });
      }
    }
    function frame(now) {
      if (!started) started = now;
      var elapsed = now - started;
      context.clearRect(0, 0, width, height);
      bursts.forEach(function (entry) { if (elapsed >= entry[0] && !entry[3]) { entry[3] = true; burst(width * entry[1], height * entry[2]); } });
      particles.forEach(function (particle) {
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.vy += .025;
        particle.vx *= .99;
        particle.life -= .012;
      });
      particles = particles.filter(function (particle) { return particle.life > 0; });
      particles.forEach(function (particle) {
        context.globalAlpha = Math.max(0, particle.life);
        context.fillStyle = particle.color;
        context.beginPath();
        context.arc(particle.x, particle.y, 1.6, 0, Math.PI * 2);
        context.fill();
      });
      context.globalAlpha = 1;
      if (elapsed < 4200) raf = window.requestAnimationFrame(frame);
    }
    resize();
    window.addEventListener("resize", resize, { passive: true });
    raf = window.requestAnimationFrame(frame);
    return function () { window.cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }

  function showIntro(theme, force) {
    if (introOpen || !theme) return;
    /* Le rejeu est volontaire : aucune clé de période ne bloque les
       chargements suivants. Le bouton Passer ferme la présentation en cours. */
    var reduced = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    introOpen = true;
    var overlay = document.createElement("div");
    overlay.className = "theme-intro theme-intro--" + theme.id + (reduced ? " theme-intro--static" : "");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Introduction festive");
    overlay.innerHTML =
      '<span class="theme-intro__sky" aria-hidden="true"></span>' +
      '<span class="theme-intro__scene" aria-hidden="true">' + sceneMarkup(theme) + '</span>' +
      (theme.introBanner !== false
        ? '<div class="theme-intro__banner theme-intro__banner--' + (theme.introBannerPosition || "center") + '">' +
            '<span class="theme-intro__flags" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>' +
            '<p class="theme-intro__eyebrow">La Ferme Savoyarde</p>' +
            '<h2 class="theme-intro__title">' + (theme.introTitle || theme.name) + '</h2>' +
            '<p class="theme-intro__text">' + (theme.introText || theme.description || "") + '</p>' +
          '</div>'
        : "") +
      '<button class="theme-intro__sound" type="button" data-intro-sound aria-pressed="false" aria-label="Activer le son de l\'introduction">♪ Son</button>' +
      (theme.introSkip !== false ? '<button class="theme-intro__skip" type="button" data-intro-skip>Passer</button>' : "") +
    document.body.appendChild(overlay);
    document.body.classList.add("is-intro-open");
    var timers = [];
    var cleanups = [];
    var closed = false;
    function close(immediate) {
      if (closed) return;
      closed = true;
      timers.forEach(function (timer) { window.clearTimeout(timer); });
      cleanups.forEach(function (fn) { try { fn(); } catch (error) {} });
      document.removeEventListener("keydown", onKey);
      overlay.classList.add("is-leaving");
      window.setTimeout(function () {
        overlay.remove();
        document.body.classList.remove("is-intro-open");
        introOpen = false;
      }, immediate ? 0 : 450);
    }
    function onKey(event) { if (event.key === "Escape") close(false); }
    document.addEventListener("keydown", onKey);
    var skip = overlay.querySelector("[data-intro-skip]");
    if (skip) {
      skip.addEventListener("click", function () { close(false); });
      skip.focus();
    }
    var sound = overlay.querySelector("[data-intro-sound]");
    if (sound) sound.addEventListener("click", function () { playIntroChime(); sound.setAttribute("aria-pressed", "true"); });
    var fireworks = overlay.querySelector(".ti-fireworks");
    if (fireworks && !reduced) cleanups.push(startFireworks(fireworks));
    var duration = Math.max(3000, Math.min(6000, Number(theme.introDuration || 4.5) * 1000));
    if (reduced) duration = Math.min(duration, 3200);
    timers.push(window.setTimeout(function () { overlay.classList.add("is-leaving"); }, duration - 500));
    timers.push(window.setTimeout(function () { close(true); }, duration));
    window.requestAnimationFrame(function () { overlay.classList.add("is-visible"); });
  }

  function maybeIntro(theme, preview, force) {
    if (!theme) return;
    if (preview && !force) return;
    if (!force && !theme.introEnabled) return;
    if (!force && document.body.getAttribute("data-page") !== "home") return;
    showIntro(theme, force);
  }

  function apply(theme, preview) {
    var body = document.body;
    body.classList.add("theme-active", "theme-" + theme.id, "theme-anim-" + theme.animation, "theme-intensity-" + theme.intensity);
    body.style.setProperty("--theme-accent", theme.colors.accent || "#681B2B");
    body.style.setProperty("--theme-accent-2", theme.colors.accent2 || "#F2D34F");
    body.style.setProperty("--theme-soft", theme.colors.soft || "#FDF2E1");
    if (preview) body.classList.add("theme-preview");
    var zones = theme.zones || [];
    if (zones.indexOf("header") !== -1) addLayer(document.querySelector(".site-header"), "header", theme);
    if (zones.indexOf("nav") !== -1) addLayer(document.querySelector(".site-nav"), "nav", theme, 9);
    if (zones.indexOf("hero") !== -1) addLayer(document.querySelector(".hero, .page-hero, .contact-hero"), "hero", theme);
    if (zones.indexOf("footer") !== -1) addLayer(document.querySelector(".site-footer"), "footer", theme);
    if (zones.indexOf("separators") !== -1) {
      Array.prototype.slice.call(document.querySelectorAll(".section-head")).slice(0, 14).forEach(function (head) { head.classList.add("theme-separator"); });
    }
  }

  function addLayer(host, zone, theme, countOverride) {
    if (!host) return;
    if (window.getComputedStyle(host).position === "static") host.style.position = "relative";
    host.classList.add("theme-host");
    var layer = document.createElement("span");
    layer.className = "theme-layer theme-layer--" + zone;
    layer.setAttribute("aria-hidden", "true");
    layer.style.setProperty("--fall", zone === "hero" ? "340px" : zone === "footer" ? "140px" : zone === "nav" ? "60px" : "110px");
    var count = countOverride || (Number(theme.intensity) || 3) * 4 + 6;
    var motif = SHAPES[theme.motif] || SHAPES.star;
    if (zone === "hero") {
      var mark = document.createElement("span");
      mark.className = "theme-layer__hero-mark";
      mark.innerHTML = motif;
      layer.appendChild(mark);
    }
    for (var i = 0; i < count; i++) {
      var shape = document.createElement("span");
      shape.className = "theme-shape";
      shape.innerHTML = i % 4 === 3 ? SHAPES.star : motif;
      shape.style.left = (4 + ((i * 37) % 92)) + "%";
      shape.style.top = (6 + ((i * 29) % 82)) + "%";
      shape.style.setProperty("--d", ((i % 6) * .55) + "s");
      shape.style.setProperty("--dur", (5 + (i % 5) * 1.8) + "s");
      shape.style.setProperty("--rot", ((i * 23) % 60 - 30) + "deg");
      shape.style.setProperty("--scale", (0.6 + (i % 4) * 0.2).toFixed(2));
      layer.appendChild(shape);
    }
    if (zone === "hero" && theme.illustration) {
      var image = document.createElement("img");
      image.className = "theme-illustration";
      image.src = theme.illustration;
      image.alt = "";
      image.loading = "lazy";
      layer.appendChild(image);
    }
    host.appendChild(layer);
  }

  var fetchId = previewId || forcedIntroId;
  fetch("/api/theme" + (fetchId ? "?preview=" + encodeURIComponent(fetchId) : ""), { headers: { Accept: "application/json" } })
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    })
    .then(function (payload) {
      var theme = payload && payload.data && payload.data.theme;
      if (!theme) return;
      var page = document.body.getAttribute("data-page");
      if (!fetchId && Array.isArray(theme.pages) && theme.pages.indexOf("all") === -1 && theme.pages.indexOf(page) === -1) return;
      apply(theme, Boolean(fetchId));
      maybeIntro(theme, Boolean(previewId), Boolean(forcedIntroId));
    })
    .catch(function (error) {
      console.warn("[LFS] Thème saisonnier indisponible.", error);
    });
})();
