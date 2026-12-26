/* =========================================================================
   Marchés - La Ferme Savoyarde
   - pancarte du prochain marché sur l'accueil ;
   - page « Où trouver nos confitures ? » (prochain, à venir, passés, carte).
   Les données viennent de GET /api/markets (data/markets.json côté serveur).
   Aucune donnée n'est inventée : les sections vides restent vides.
   ========================================================================= */
(function () {
  "use strict";

  var doc = document;
  var DATE_FMT = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
  });

  function $(selector, context) { return (context || doc).querySelector(selector); }
  function $$(selector, context) { return Array.prototype.slice.call((context || doc).querySelectorAll(selector)); }
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function dateLabel(iso) {
    if (!iso) return "";
    var date = new Date(iso + "T12:00:00Z");
    if (isNaN(date.getTime())) return iso;
    var label = DATE_FMT.format(date);
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  function dateParts(iso) {
    var date = new Date(iso + "T12:00:00Z");
    if (isNaN(date.getTime())) return null;
    var parts = {};
    DATE_FMT.formatToParts(date).forEach(function (part) { parts[part.type] = part.value; });
    var month = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" }).format(date);
    return {
      weekday: parts.weekday.charAt(0).toUpperCase() + parts.weekday.slice(1),
      day: parts.day,
      month: month,
      year: parts.year,
      full: dateLabel(iso)
    };
  }

  function timeLabel(value) {
    if (!value) return "";
    var parts = String(value).split(":");
    var hours = Number(parts[0]);
    var minutes = Number(parts[1] || 0);
    if (!isFinite(hours)) return "";
    return hours + " h" + (minutes ? " " + String(minutes).padStart(2, "0") : "");
  }

  function hoursLabel(market) {
    var start = timeLabel(market.startTime);
    var end = timeLabel(market.endTime);
    if (start && end) return start + " – " + end;
    return start || end || "";
  }

  function cityLine(market) {
    return [market.city, market.address].filter(Boolean).join(" · ");
  }

  function fullAddress(market) {
    return [market.address, [market.postalCode, market.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  }

  function mapLink(market) {
    var address = fullAddress(market);
    return address ? "https://www.openstreetmap.org/search?query=" + encodeURIComponent(address) : "";
  }

  function itineraryLink(market) {
    var address = fullAddress(market);
    return address ? "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(address) : "";
  }

  var marketsPromise = null;
  function fetchMarkets() {
    if (marketsPromise) return marketsPromise;
    var controller = new AbortController();
    var timer = window.setTimeout(function () { controller.abort(); }, 8000);
    marketsPromise = fetch("/api/markets", { headers: { Accept: "application/json" }, signal: controller.signal })
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (payload) {
        if (!payload || !payload.data) throw new Error("Réponse invalide");
        return payload.data;
      })
      .finally(function () { window.clearTimeout(timer); });
    return marketsPromise;
  }

  /* --------------------------------------------------- Bandeau d'annonces */
  function fetchJson(url) {
    var controller = new AbortController();
    var timer = window.setTimeout(function () { controller.abort(); }, 8000);
    return fetch(url, { headers: { Accept: "application/json" }, signal: controller.signal })
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .finally(function () { window.clearTimeout(timer); });
  }

  var tickerPromise = null;
  function loadTicker() {
    if (tickerPromise) return tickerPromise;
    tickerPromise = fetchJson("/api/ticker").then(function (payload) { return payload.data || {}; });
    return tickerPromise;
  }

  var TICKER_SEPARATOR = '<span class="market-ticker__sep" aria-hidden="true"><svg viewBox="0 0 20 24" focusable="false"><rect x="5" y="1" width="10" height="3" rx="1"/><path d="M4 6h12v13a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"/></svg></span>';

  function tickerItemMarkup(item, hidden) {
    var tag = item.href ? "a" : "article";
    var attributes = item.href
      ? ' href="' + esc(item.href) + '"' + (item.target === "_blank" ? ' target="_blank" rel="noopener"' : "") + (hidden ? ' tabindex="-1"' : "")
      : "";
    var tone = item.tone || "manual";
    var sticker = item.image && item.sticker && item.sticker.enabled !== false && item.sticker.src
      ? '<span class="market-ticker__sticker market-ticker__sticker--' + esc(item.sticker.position || "top-left") + '" style="--sticker-scale:' + ((Number(item.sticker.size) || 100) / 100) + '">' +
          '<img src="' + esc(item.sticker.src) + '" alt="" loading="lazy" decoding="async">' +
        '</span>'
      : "";
    var media = item.image
      ? '<span class="market-ticker__media"><img src="' + esc(item.image) + '" alt="" width="320" height="220" loading="lazy" decoding="async"></span>'
      : '<span class="market-ticker__media market-ticker__media--empty" aria-hidden="true">' + esc(item.icon || "✦") + '</span>';
    var lines =
      (item.subtitle ? '<span class="market-ticker__meta">' + esc(item.subtitle) + '</span>' : "") +
      (item.detail ? '<span class="market-ticker__detail">' + esc(item.detail) + '</span>' : "") +
      (item.description ? '<span class="market-ticker__desc">' + esc(item.description) + '</span>' : "");
    return '<' + tag + ' class="market-ticker__item market-ticker__item--' + esc(tone) + '"' + attributes + '>' +
      media +
      '<span class="market-ticker__content">' +
        '<span class="market-ticker__badge">' + esc(item.badge || item.label || "Annonce") + '</span>' +
        '<span class="market-ticker__title">' + esc(item.title || item.text || "") + '</span>' +
        lines +
        (item.cta ? '<span class="market-ticker__cta">' + esc(item.cta) + ' <span aria-hidden="true">→</span></span>' : "") +
      '</span>' + sticker +
    '</' + tag + '>' + TICKER_SEPARATOR;
  }

  function tickerMarkup(data) {
    var items = data.announcements || [];
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var kicker = data.title ? '<a class="market-ticker__kicker" href="ou-trouver-nos-confitures.html">' + esc(data.title) + '</a>' : "";
    function group(hidden) {
      return '<div class="market-ticker__group"' + (hidden ? ' aria-hidden="true"' : '') + '>' +
        items.map(function (item) { return tickerItemMarkup(item, hidden); }).join("") +
      '</div>';
    }
    return '<div class="market-sign__inner vichy market-ticker" data-ticker>' +
      kicker +
      '<div class="market-ticker__viewport" data-ticker-viewport tabindex="0" aria-label="Annonces défilantes de La Ferme Savoyarde. Utilisez les flèches gauche et droite pour faire défiler.">' +
        '<div class="market-ticker__track" data-ticker-track>' +
          group(false) + (reduced || items.length < 2 ? "" : group(true)) +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function setupTicker(wrap, speed) {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var viewport = wrap.querySelector("[data-ticker-viewport]");
    var track = wrap.querySelector("[data-ticker-track]");
    var first = wrap.querySelector(".market-ticker__group");
    if (!viewport || !track || !first) return;
    if (track.children.length < 2) return;
    var groupWidth = first.getBoundingClientRect().width;
    if (!groupWidth) return;
    var repeats = Math.max(2, Math.ceil((viewport.clientWidth + groupWidth) / groupWidth));
    var html = first.innerHTML;
    for (var i = 1; i < repeats; i++) {
      var extra = document.createElement("div");
      extra.className = "market-ticker__group";
      extra.setAttribute("aria-hidden", "true");
      extra.innerHTML = html;
      Array.prototype.forEach.call(extra.querySelectorAll("a"), function (link) { link.tabIndex = -1; });
      track.appendChild(extra);
    }

    var duration = Math.max(24000, Math.min(90000, Math.round(groupWidth / (speed || 55) * 1000)));
    var animation = track.animate(
      [{ transform: "translateX(0)" }, { transform: "translateX(-" + groupWidth + "px)" }],
      { duration: duration, iterations: Infinity, easing: "linear" }
    );
    wrap._tickerAnimation = animation;

    function pause() { if (animation.playState === "running") animation.pause(); }
    function resume() {
      if (animation.playState === "paused" && !wrap.matches(":hover") && !wrap.contains(document.activeElement)) animation.play();
    }
    wrap.addEventListener("mouseenter", pause);
    wrap.addEventListener("mouseleave", resume);
    wrap.addEventListener("focusin", pause);
    wrap.addEventListener("focusout", function () { window.setTimeout(resume, 0); });
    viewport.addEventListener("focus", pause);
    Array.prototype.forEach.call(track.querySelectorAll("a, [tabindex]"), function (element) {
      element.addEventListener("focus", pause);
      element.addEventListener("blur", function () { window.setTimeout(resume, 0); });
    });

    var cards = Math.max(1, first.querySelectorAll(".market-ticker__item").length);
    var step = duration / cards;
    viewport.addEventListener("keydown", function (event) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      pause();
      var delta = event.key === "ArrowRight" ? step : -step;
      animation.currentTime = ((Number(animation.currentTime) + delta) % duration + duration) % duration;
    });

    var drag = null;
    var suppressClick = false;
    viewport.addEventListener("pointerdown", function (event) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      drag = { x: event.clientX, time: Number(animation.currentTime), moved: false };
      animation.pause();
    });
    viewport.addEventListener("pointermove", function (event) {
      if (!drag) return;
      var dx = event.clientX - drag.x;
      if (Math.abs(dx) > 8) drag.moved = true;
      animation.currentTime = ((drag.time - dx / groupWidth * duration) % duration + duration) % duration;
    });
    function endDrag(event) {
      if (!drag) return;
      var moved = drag.moved;
      drag = null;
      if (event.pointerType !== "mouse" || !wrap.matches(":hover")) animation.play();
      if (moved) {
        suppressClick = true;
        window.setTimeout(function () { suppressClick = false; }, 60);
      }
    }
    viewport.addEventListener("pointerup", endDrag);
    viewport.addEventListener("pointercancel", endDrag);
    viewport.addEventListener("click", function (event) {
      if (!suppressClick) return;
      event.preventDefault();
      event.stopPropagation();
    }, true);
  }

  function initSign() {
    var wraps = $$("[data-market-sign]");
    if (!wraps.length) return;
    loadTicker()
      .then(function (data) {
        if (!data.announcements || !data.announcements.length) return;
        wraps.forEach(function (wrap) {
          wrap.innerHTML = tickerMarkup(data);
          wrap.hidden = false;
          setupTicker(wrap, data.speed);
        });
      })
      .catch(function (error) {
        /* Bandeau silencieux si les annonces sont indisponibles : rien d'inventé. */
        console.warn("[LFS] Annonces du bandeau indisponibles.", error);
      });
  }

/* --------------------------------------------------------- Page marchés */
  function actionLinks(market, full) {
    var map = mapLink(market);
    var route = itineraryLink(market);
    if (!map) return "";
    return '<div class="market-card__actions">' +
      '<a class="button button--outline" href="' + esc(map) + '" target="_blank" rel="noopener">' + (full ? "Voir sur la carte" : "Carte") + '<span class="button__icon" aria-hidden="true">↗</span></a>' +
      (route ? '<a class="button button--ghost" href="' + esc(route) + '" target="_blank" rel="noopener">Itinéraire<span class="button__icon" aria-hidden="true">→</span></a>' : "") +
    '</div>';
  }

  function marketCard(market, featured) {
    var place = [market.city, market.address, market.postalCode].filter(Boolean);
    var hours = hoursLabel(market);
    return '<article class="market-card' + (featured ? " market-card--next" : "") + '">' +
      (market.image ? '<figure class="market-card__media"><img src="' + esc(market.image) + '" alt="" loading="lazy"></figure>' : "") +
      '<div class="market-card__body">' +
        (featured ? '<span class="tag">Prochain marché</span>' : '<span class="tag tag--outline">Marché</span>') +
        '<h2 class="market-card__title">' + esc(market.name) + '</h2>' +
        '<p class="market-card__date">' + esc(dateLabel(market.date)) + '</p>' +
        (hours ? '<p class="market-card__hours">' + esc(hours) + '</p>' : "") +
        (place.length ? '<p class="market-card__place"><span aria-hidden="true">◉</span>' + esc(place.join(" · ")) + '</p>' : "") +
        (market.description ? '<p class="market-card__desc">' + esc(market.description) + '</p>' : "") +
        actionLinks(market, featured) +
      '</div>' +
    '</article>';
  }

  function emptyMarkets(data) {
    var fallback = (data.settings && data.settings.fallbackMessage) || "";
    return '<div class="markets-empty">' +
      '<span class="markets-empty__mark" aria-hidden="true">✦</span>' +
      '<h2>Prochains marchés à venir</h2>' +
      '<p>' + esc(fallback || "Les prochains marchés seront annoncés ici dès qu'ils seront programmés.") + '</p>' +
      '<a class="button button--outline" href="contact.html">M\'écrire<span class="button__icon" aria-hidden="true">→</span></a>' +
    '</div>';
  }

  function pageMarkup(data) {
    var upcoming = data.upcoming || [];
    var past = data.past || [];
    var next = data.next || upcoming[0] || null;
    var others = next ? upcoming.filter(function (market) { return market.id !== next.id; }) : upcoming;
    if (!next && !past.length) return emptyMarkets(data);
    return (next ? '<div class="markets-next" id="prochain-marche">' + marketCard(next, true) + '</div>' : "") +
      (others.length ? '<section class="markets-list" aria-labelledby="markets-upcoming-title">' +
        '<header class="markets-list__head"><h2 id="markets-upcoming-title">Les prochains marchés</h2><span>' + others.length + ' rendez-vous</span></header>' +
        others.map(function (market) { return marketCard(market, false); }).join("") +
      '</section>' : "") +
      '<section class="markets-map" data-markets-map hidden aria-labelledby="markets-map-title">' +
        '<header class="markets-list__head"><h2 id="markets-map-title">Sur la carte</h2><span>OpenStreetMap</span></header>' +
        '<div class="markets-map__canvas" data-map-canvas></div>' +
        '<p class="markets-map__note" data-map-note>Carte chargée à la demande. Les adresses sont transmises au service de géocodage d\'OpenStreetMap uniquement pour situer les marchés.</p>' +
      '</section>' +
      (past.length ? '<details class="markets-past"><summary><span>Marchés passés</span><span>' + past.length + '</span></summary><div class="markets-past__list">' +
        past.map(function (market) { return marketCard(market, false); }).join("") + '</div></details>' : "");
  }

  function initPage() {
    var content = $("[data-markets-content]");
    if (!content) return;
    fetchMarkets()
      .then(function (data) {
        content.innerHTML = pageMarkup(data);
        initMap(data.upcoming || []);
      })
      .catch(function (error) {
        content.innerHTML = '<div class="markets-empty"><span class="markets-empty__mark" aria-hidden="true">◉</span><h2>Les marchés sont momentanément indisponibles</h2><p>La liste n\'a pas pu être chargée. Réessayez dans un instant ou écrivez-moi via le formulaire de contact.</p><a class="button button--outline" href="contact.html">M\'écrire<span class="button__icon" aria-hidden="true">→</span></a></div>';
        console.warn("[LFS] Marchés indisponibles.", error);
      });
  }

  /* --------------------------------------------------------------- Carte */
  function initMap(markets) {
    var section = $("[data-markets-map]");
    var canvas = $("[data-map-canvas]");
    var note = $("[data-map-note]");
    if (!section || !canvas || !window.LFSOSM) return;
    var located = markets.filter(function (market) { return fullAddress(market); });
    if (!located.length) return;
    window.LFSOSM.showMap({
      section: section,
      canvas: canvas,
      note: note,
      items: located.map(function (market) {
        return {
          address: fullAddress(market),
          title: market.name,
          subtitle: [dateLabel(market.date), hoursLabel(market)].filter(Boolean).join(" · ")
        };
      }),
      successNote: "Carte OpenStreetMap chargée à la demande. Les adresses ont été transmises au service de géocodage d'OpenStreetMap uniquement pour situer les marchés.",
      unavailableText: "Les adresses n'ont pas pu être situées automatiquement. Utilisez le lien « Voir sur la carte » de chaque marché.",
      errorText: "La carte n'a pas pu être chargée (connexion indisponible). Les adresses restent disponibles sur chaque marché."
    });
  }

  initSign();
  initPage();
})();
