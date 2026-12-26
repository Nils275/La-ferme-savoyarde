/* =========================================================================
   Surprise de Noël - La Ferme Savoyarde
   - déclenchement uniquement dans le navigateur armé (jeton localStorage) ;
   - jeton vérifié côté serveur à chaque chargement de l'accueil ;
   - animation active tant que Vanessa ne la désactive pas ;
   - animation canvas autonome, nettoyée à la fin ;
   - prévisualisation admin sans effet sur le réglage.
   ========================================================================= */
(function () {
  "use strict";

  var TRIGGER_KEY = "lfs.noel.trigger.v1";
  var SESSION_KEY = "lfs.noel.session.v1";
  var MUSIC_SRC = "/assets/audio/noel-christmas-acoustic.mp3";
  var MUSIC_VOLUME = .22;        /* volume doux, réglable ici */
  var MUSIC_FADE_IN = 1200;
  var MUSIC_FADE_OUT = 500;
  var active = false;

  function getToken() {
    try { return localStorage.getItem(TRIGGER_KEY) || ""; } catch (e) { return ""; }
  }
  function setToken(token) {
    try { localStorage.setItem(TRIGGER_KEY, String(token)); return true; } catch (e) { return false; }
  }
  function clearToken() {
    try { localStorage.removeItem(TRIGGER_KEY); return true; } catch (e) { return false; }
  }
  function canStore() {
    try {
      var key = TRIGGER_KEY + ".test";
      localStorage.setItem(key, "1");
      localStorage.removeItem(key);
      return true;
    } catch (e) { return false; }
  }
  function presentedThisSession() {
    try { return sessionStorage.getItem(SESSION_KEY) === "1"; } catch (e) { return false; }
  }
  function markSessionPresented() {
    try { sessionStorage.setItem(SESSION_KEY, "1"); return true; } catch (e) { return false; }
  }
  function clearSession() {
    try { sessionStorage.removeItem(SESSION_KEY); return true; } catch (e) { return false; }
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  /* --------------------------------------------------------------- Neige */
  function createSnow(canvas) {
    var ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) return { slow: function () {}, stop: function () {} };
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var flakes = [];
    var width = 0;
    var height = 0;
    var raf = 0;
    var started = 0;
    var running = true;
    var slowed = false;
    var COLORS = ["rgba(255,250,241,", "rgba(255,243,227,", "rgba(216,160,168,", "rgba(230,201,138,"];

    function makeFlake(initial) {
      var pick = Math.random();
      var color = pick < .78 ? COLORS[0] : pick < .9 ? COLORS[1] : pick < .97 ? COLORS[2] : COLORS[3];
      return {
        x: Math.random() * width,
        y: initial ? Math.random() * height : -20 - Math.random() * height * .3,
        r: .7 + Math.random() * 2.7,
        speed: .3 + Math.random() * 1.1,
        drift: .2 + Math.random() * .8,
        phase: Math.random() * Math.PI * 2,
        alpha: .25 + Math.random() * .55,
        color: color,
        star: Math.random() < .16
      };
    }

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var count = Math.min(230, Math.max(34, Math.round(width * height / 6500)));
      while (flakes.length < count) flakes.push(makeFlake(true));
      if (flakes.length > count) flakes.length = count;
    }

    function frame(now) {
      if (!running) return;
      if (!started) started = now;
      var t = (now - started) / 1000;
      var density = Math.min(1, t / 2.2);
      var factor = slowed ? .35 : 1;
      ctx.clearRect(0, 0, width, height);
      for (var i = 0; i < flakes.length; i++) {
        var flake = flakes[i];
        flake.y += flake.speed * factor * 1.6;
        flake.x += Math.sin(t * .8 + flake.phase) * flake.drift * .25 * factor;
        if (flake.y > height + 12) { flakes[i] = makeFlake(false); continue; }
        if (flake.x < -12) flake.x = width + 12;
        else if (flake.x > width + 12) flake.x = -12;
        var alpha = flake.alpha * density;
        if (flake.star && flake.r > 2) {
          ctx.strokeStyle = flake.color + alpha + ")";
          ctx.lineWidth = .7;
          for (var branch = 0; branch < 6; branch++) {
            var angle = branch * Math.PI / 3;
            ctx.beginPath();
            ctx.moveTo(flake.x, flake.y);
            ctx.lineTo(flake.x + Math.cos(angle) * flake.r * 2.1, flake.y + Math.sin(angle) * flake.r * 2.1);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = flake.color + alpha + ")";
          ctx.beginPath();
          ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      raf = window.requestAnimationFrame(frame);
    }

    resize();
    window.addEventListener("resize", resize, { passive: true });
    raf = window.requestAnimationFrame(frame);

    return {
      slow: function () { slowed = true; },
      stop: function () {
        running = false;
        window.cancelAnimationFrame(raf);
        window.removeEventListener("resize", resize);
        ctx.clearRect(0, 0, width, height);
      }
    };
  }

  /* ------------------------------------------------------------ Animation */
  function lettersMarkup() {
    var index = 0;
    function word(text, className) {
      var letters = text.split("").map(function (ch) {
        if (ch === " " || ch === "\u00A0") return '<span class="noel-letter noel-letter--space" aria-hidden="true"> </span>';
        var delay = (0.2 + index * .045).toFixed(2);
        index++;
        return '<span class="noel-letter" style="animation-delay:' + delay + 's" aria-hidden="true">' + esc(ch) + '</span>';
      }).join("");
      return '<span class="noel-word ' + className + '">' + letters + '</span>';
    }
    return word("Joyeux", "") + " " + word("Noël", "noel-word--accent") + word("\u00A0!", "noel-word--gold");
  }

  function play(options) {
    options = options || {};
    if (active) return false;
    active = true;
    var reduced = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    var previousFocus = document.activeElement;
    var timers = [];
    var snow = null;
    var audio = null;
    var fadeRaf = 0;
    var soundEnabled = false;
    var finished = false;

    function later(fn, ms) { timers.push(window.setTimeout(fn, ms)); }

    var overlay = document.createElement("div");
    overlay.className = "noel-overlay" + (reduced ? " noel-overlay--static" : "");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Joyeux Noël");
    overlay.setAttribute("data-noel-overlay", options.preview ? "preview" : "public");
    overlay.setAttribute("data-noel-started", String(Date.now()));
    overlay.innerHTML =
      '<canvas class="noel-canvas" data-noel-canvas aria-hidden="true"></canvas>' +
      '<span class="noel-sparkle" style="top:18%;left:14%;animation-delay:.8s" aria-hidden="true">✦</span>' +
      '<span class="noel-sparkle" style="top:26%;right:16%;animation-delay:1.6s" aria-hidden="true">✦</span>' +
      '<span class="noel-sparkle" style="bottom:24%;left:22%;animation-delay:2.2s" aria-hidden="true">✦</span>' +
      '<span class="noel-sparkle" style="bottom:18%;right:24%;animation-delay:1.1s" aria-hidden="true">✦</span>' +
      '<div class="noel-message">' +
        '<p class="noel-eyebrow">La Ferme Savoyarde · Chamousset</p>' +
        '<h2 class="noel-title" aria-label="Joyeux Noël">' + lettersMarkup() + '</h2>' +
        '<p class="noel-phrase">Toute la magie de Noël s\'invite à La Ferme Savoyarde.</p>' +
        '<p class="noel-signature" aria-hidden="true">un peu de douceur, beaucoup de gourmandise</p>' +
      '</div>' +
      (reduced ? "" : '<button class="noel-sound" type="button" data-noel-sound aria-label="Activer la musique" title="Activer la musique">🔇</button>') +
      '<button class="noel-skip" type="button" data-noel-skip>Passer</button>';

    document.body.appendChild(overlay);
    document.body.classList.add("is-noel-open");
    window.requestAnimationFrame(function () { overlay.classList.add("is-visible"); });

    function onKey(event) {
      if (event.key === "Escape") finish();
    }
    document.addEventListener("keydown", onKey);

    /* ----------------------------------------------------------- Musique */
    function updateSoundButton() {
      var button = overlay.querySelector("[data-noel-sound]");
      if (!button) return;
      button.textContent = soundEnabled ? "🔊" : "🔇";
      button.setAttribute("aria-label", soundEnabled ? "Couper la musique" : "Activer la musique");
      button.setAttribute("title", soundEnabled ? "Couper la musique" : "Activer la musique");
    }

    function fadeVolume(target, duration, done) {
      if (!audio) { if (done) done(); return; }
      window.cancelAnimationFrame(fadeRaf);
      var from = audio.volume;
      var started = performance.now();
      function step(now) {
        if (!audio) return;
        var progress = Math.min(1, (now - started) / duration);
        audio.volume = Math.max(0, Math.min(1, from + (target - from) * progress));
        if (progress < 1) fadeRaf = window.requestAnimationFrame(step);
        else if (done) done();
      }
      fadeRaf = window.requestAnimationFrame(step);
    }

    function startMusic() {
      if (!audio) {
        audio = document.createElement("audio");
        audio.setAttribute("data-noel-audio", "");
        audio.loop = true;
        audio.preload = "auto";
        audio.src = MUSIC_SRC;
        overlay.appendChild(audio);
      }
      /* Tentative avec son (jamais muted) : petit volume audible au départ,
         puis fondu vers le volume doux pendant la lecture. */
      audio.muted = false;
      if (!audio.volume) audio.volume = .05;
      var promise = audio.play();
      if (promise && promise.then) {
        promise.then(function () {
          if (finished) return;
          soundEnabled = true;
          updateSoundButton();
          fadeVolume(MUSIC_VOLUME, MUSIC_FADE_IN);
        }).catch(function () {
          if (finished) return;
          /* Autoplay bloqué : l'animation continue, le bouton son permet de lancer. */
          soundEnabled = false;
          updateSoundButton();
        });
      } else {
        soundEnabled = true;
        updateSoundButton();
        fadeVolume(MUSIC_VOLUME, MUSIC_FADE_IN);
      }
    }

    function stopMusic() {
      window.cancelAnimationFrame(fadeRaf);
      if (!audio) return;
      var node = audio;
      fadeVolume(0, MUSIC_FADE_OUT, function () {
        node.pause();
        node.removeAttribute("src");
        node.load();
        if (node.parentNode) node.parentNode.removeChild(node);
        if (audio === node) audio = null;
      });
    }

    var soundButton = overlay.querySelector("[data-noel-sound]");
    if (soundButton) {
      soundButton.addEventListener("click", function () {
        if (!audio || audio.paused) {
          startMusic();
        } else {
          window.cancelAnimationFrame(fadeRaf);
          fadeVolume(0, 300, function () { if (audio) audio.pause(); });
          soundEnabled = false;
          updateSoundButton();
        }
      });
    }

    function finish() {
      if (finished) return;
      finished = true;
      timers.forEach(function (timer) { window.clearTimeout(timer); });
      timers = [];
      if (snow) snow.stop();
      stopMusic();
      document.removeEventListener("keydown", onKey);
      overlay.classList.add("is-leaving");
      window.setTimeout(function () {
        overlay.remove();
        document.body.classList.remove("is-noel-open");
        active = false;
        if (previousFocus && previousFocus.focus && document.contains(previousFocus)) {
          try { previousFocus.focus({ preventScroll: true }); } catch (e) { previousFocus.focus(); }
        }
      }, reduced ? 0 : 550);
    }

    overlay.querySelector("[data-noel-skip]").addEventListener("click", finish, { once: true });

    if (reduced) {
      later(finish, 4200);
    } else {
      var canvas = overlay.querySelector("[data-noel-canvas]");
      if (canvas) snow = createSnow(canvas);
      startMusic();
      later(function () { if (snow) snow.slow(); }, 5200);
      later(function () { overlay.classList.add("is-leaving"); }, 6200);
      later(finish, 6800);
    }
    return true;
  }

  /* -------------------------------------------------------- Déclenchement */
  function autoTrigger() {
    if (!document.body || document.body.getAttribute("data-page") !== "home") return;
    if (presentedThisSession()) return;
    var token = getToken();
    if (!token) return;
    /* Une seule présentation par session de navigation. Le marqueur de
       navigateur reste en place : c'est la présentation qui est limitée. */
    markSessionPresented();
    fetch("/api/noel/trigger", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ token: token })
    })
      .then(function (response) {
        return response.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
          return { ok: response.ok, status: response.status, data: data };
        });
      })
      .then(function (result) {
        if (result.ok && result.data && result.data.play) play({ preview: false });
        else console.info("[noel] Surprise non déclenchée :", result.data && result.data.message);
      })
      .catch(function (error) { console.warn("[noel] Surprise indisponible pour le moment.", error); });
  }

  window.LFSNoel = { play: play, getToken: getToken, setToken: setToken, clearToken: clearToken, canStore: canStore, triggerKey: TRIGGER_KEY, clearSession: clearSession };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", autoTrigger, { once: true });
  else autoTrigger();
})();
