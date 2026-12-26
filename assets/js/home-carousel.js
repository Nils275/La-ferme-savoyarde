/* =========================================================================
   Carrousel éditorial de l'accueil - La Ferme Savoyarde
   Alimenté par GET /api/events (événements à venir, passés, activités).
   Aucune donnée fictive : état vide élégant si la rubrique est vide.
   Navigation boutons, puces, clavier et balayage tactile. Autoplay désactivé.
   ========================================================================= */
(function () {
  "use strict";

  var root = document.querySelector("[data-home-carousel]");
  if (!root) return;
  var DATE_FMT = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  var EURO = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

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
  function timeLabel(value) {
    if (!value) return "";
    var parts = String(value).split(":");
    return Number(parts[0]) + " h" + (Number(parts[1] || 0) ? " " + parts[1] : "");
  }
  function hoursLabel(event) {
    var start = timeLabel(event.startTime);
    var end = timeLabel(event.endTime);
    return start && end ? start + " – " + end : start || end;
  }
  function placeLine(event) {
    return [event.place, [event.postalCode, event.city].filter(Boolean).join(" "), event.address].filter(Boolean).join(" · ");
  }
  function activityMeta(activity) {
    return [
      activity.ageRange,
      activity.duration,
      activity.capacity,
      activity.quoted ? "Sur devis" : typeof activity.price === "number" ? EURO.format(activity.price) : ""
    ].filter(Boolean).join(" · ");
  }

  function slideFromEvent(event, kind, anchor) {
    return {
      kind: kind,
      title: event.title,
      meta: [dateLabel(event.date), hoursLabel(event), placeLine(event)].filter(Boolean).join(" · "),
      text: event.description || event.longDescription || "",
      image: event.image || "",
      href: "evenements-activites.html#" + anchor
    };
  }
  function slideFromActivity(activity) {
    return {
      kind: "Nos services",
      title: activity.name,
      meta: activityMeta(activity),
      text: activity.description || activity.longDescription || "",
      image: activity.image || "",
      href: "evenements-activites.html#nos-activites"
    };
  }

  function slideMarkup(slide, index, total) {
    return '<article class="home-slide" data-slide role="group" aria-roledescription="diapositive" aria-label="' + (index + 1) + ' sur ' + total + '">' +
      (slide.image
        ? '<figure class="home-slide__media"><img src="' + esc(slide.image) + '" alt="" loading="lazy"></figure>'
        : '<figure class="home-slide__media home-slide__media--empty" aria-hidden="true"><span>✦</span></figure>') +
      '<div class="home-slide__body">' +
        '<span class="tag">' + esc(slide.kind) + '</span>' +
        '<h3 class="home-slide__title">' + esc(slide.title) + '</h3>' +
        (slide.meta ? '<p class="home-slide__meta">' + esc(slide.meta) + '</p>' : "") +
        (slide.text ? '<p class="home-slide__desc">' + esc(slide.text) + '</p>' : "") +
        '<a class="button button--outline" href="' + esc(slide.href) + '">Voir la rubrique<span class="button__icon" aria-hidden="true">→</span></a>' +
      '</div>' +
    '</article>';
  }

  function empty(message, error) {
    root.innerHTML = '<div class="home-carousel__empty">' +
      '<span class="home-carousel__empty-mark" aria-hidden="true">' + (error ? "◉" : "✦") + '</span>' +
      '<h3>' + esc(error ? "Les rendez-vous sont momentanément indisponibles" : "Les rendez-vous arrivent bientôt") + '</h3>' +
      '<p>' + esc(message) + '</p>' +
      '<a class="button button--outline" href="evenements-activites.html">Découvrir Événements &amp; activités<span class="button__icon" aria-hidden="true">→</span></a>' +
    '</div>';
  }

  function mount(slides) {
    if (!slides.length) {
      empty("Les prochains événements, les souvenirs de La Ferme Savoyarde et les activités proposées apparaîtront ici.");
      return;
    }
    var index = 0;
    root.innerHTML =
      '<div class="home-carousel__viewport" data-carousel-viewport tabindex="0" aria-label="Faire défiler les rendez-vous avec les flèches du clavier">' +
        '<div class="home-carousel__track" data-carousel-track>' + slides.map(function (slide, i) { return slideMarkup(slide, i, slides.length); }).join("") + '</div>' +
      '</div>' +
      (slides.length > 1
        ? '<div class="home-carousel__controls">' +
            '<button class="home-carousel__arrow" type="button" data-carousel-prev aria-label="Diapositive précédente">←</button>' +
            '<div class="home-carousel__dots" data-carousel-dots>' + slides.map(function (_, i) {
              return '<button type="button" data-carousel-dot="' + i + '" aria-label="Aller à la diapositive ' + (i + 1) + '"' + (i === 0 ? ' aria-current="true"' : "") + '></button>';
            }).join("") + '</div>' +
            '<button class="home-carousel__arrow" type="button" data-carousel-next aria-label="Diapositive suivante">→</button>' +
          '</div>'
        : "") +
      '<p class="visually-hidden" data-carousel-status aria-live="polite"></p>';

    var track = root.querySelector("[data-carousel-track]");
    var status = root.querySelector("[data-carousel-status]");
    var nodes = Array.prototype.slice.call(root.querySelectorAll("[data-slide]"));
    var dots = Array.prototype.slice.call(root.querySelectorAll("[data-carousel-dot]"));

    function go(next) {
      index = (next + slides.length) % slides.length;
      track.style.transform = "translateX(-" + index * 100 + "%)";
      nodes.forEach(function (node, i) {
        var active = i === index;
        node.classList.toggle("is-active", active);
        node.setAttribute("aria-hidden", active ? "false" : "true");
        if (active) node.removeAttribute("inert");
        else node.setAttribute("inert", "");
      });
      dots.forEach(function (dot, i) {
        if (i === index) dot.setAttribute("aria-current", "true");
        else dot.removeAttribute("aria-current");
      });
      if (status) status.textContent = "Diapositive " + (index + 1) + " sur " + slides.length + " : " + slides[index].title;
    }

    go(0);

    var prev = root.querySelector("[data-carousel-prev]");
    var next = root.querySelector("[data-carousel-next]");
    if (prev) prev.addEventListener("click", function () { go(index - 1); });
    if (next) next.addEventListener("click", function () { go(index + 1); });
    dots.forEach(function (dot, i) { dot.addEventListener("click", function () { go(i); }); });

    var viewport = root.querySelector("[data-carousel-viewport]");
    root.addEventListener("keydown", function (event) {
      if (event.key === "ArrowLeft") { event.preventDefault(); go(index - 1); }
      else if (event.key === "ArrowRight") { event.preventDefault(); go(index + 1); }
    });

    /* Balayage tactile / pointeur. */
    var startX = null;
    var startY = null;
    if (viewport) {
      viewport.addEventListener("pointerdown", function (event) {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        startX = event.clientX;
        startY = event.clientY;
      });
      viewport.addEventListener("pointerup", function (event) {
        if (startX === null) return;
        var dx = event.clientX - startX;
        var dy = event.clientY - startY;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) go(index + (dx < 0 ? 1 : -1));
        startX = null;
        startY = null;
      });
      viewport.addEventListener("pointercancel", function () { startX = null; startY = null; });
    }
  }

  fetch("/api/events", { headers: { Accept: "application/json" } })
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    })
    .then(function (payload) {
      var data = (payload && payload.data) || {};
      var groups = [
        (data.upcoming || []).slice(0, 5).map(function (event) { return slideFromEvent(event, "À venir", "prochains-evenements"); }),
        (data.past || []).slice(0, 3).map(function (event) { return slideFromEvent(event, "Passé · Souvenir", "nos-souvenirs"); }),
        (data.activities || []).slice(0, 4).map(slideFromActivity)
      ];
      var slides = [];
      for (var i = 0; i < 5; i++) {
        groups.forEach(function (group) { if (group[i]) slides.push(group[i]); });
      }
      mount(slides);
    })
    .catch(function (error) {
      empty("La rubrique n'a pas pu être chargée. Réessayez dans un instant ou consultez directement la page dédiée.", true);
      console.warn("[LFS] Carrousel de l'accueil indisponible.", error);
    });
})();
