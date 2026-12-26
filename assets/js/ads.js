/* =========================================================================
   Emplacements publicitaires fixes - La Ferme Savoyarde
   Chargés depuis GET /api/ads?slots=… ; aucun rapport avec le bandeau
   défilant. Un emplacement sans panneau reste totalement invisible.
   En mode aperçu admin (?ads-preview=1), les emplacements libres sont
   affichés en pointillés pour être repérés.
   ========================================================================= */
(function () {
  "use strict";

  var slots = Array.prototype.slice.call(document.querySelectorAll("[data-ad-slot]"));
  if (!slots.length) return;
  var preview = new URLSearchParams(location.search).get("ads-preview") === "1";
  var ids = slots.map(function (slot) { return slot.getAttribute("data-ad-slot"); }).filter(Boolean);

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function panelMarkup(entry) {
    var panel = entry.panel;
    var body = '<span class="ad-panel__body">' +
      (panel.subtitle ? '<span class="ad-panel__eyebrow">' + esc(panel.subtitle) + '</span>' : "") +
      (panel.title ? '<span class="ad-panel__title">' + esc(panel.title) + '</span>' : "") +
      (panel.text ? '<span class="ad-panel__text">' + esc(panel.text) + '</span>' : "") +
      (panel.cta ? '<span class="ad-panel__cta">' + esc(panel.cta) + ' <span aria-hidden="true">→</span></span>' : "") +
    '</span>';
    var media = panel.image ? '<span class="ad-panel__media"><img src="' + esc(panel.image) + '" alt="" loading="lazy" decoding="async"></span>' : "";
    var inner = media + body;
    var classes = "ad-panel ad-panel--" + esc(panel.format || "large") + " ad-panel--" + esc(panel.theme || "bordeaux");
    if (panel.link) {
      return '<aside class="' + classes + '" aria-label="Publicité : ' + esc(panel.name) + '"><a class="ad-panel__link" href="' + esc(panel.link) + '"' + (panel.target === "_blank" ? ' target="_blank" rel="noopener"' : "") + '>' + inner + '</a></aside>';
    }
    return '<aside class="' + classes + '" aria-label="Publicité : ' + esc(panel.name) + '"><div class="ad-panel__link">' + inner + '</div></aside>';
  }

  fetch("/api/ads?slots=" + encodeURIComponent(ids.join(",")), { headers: { Accept: "application/json" } })
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    })
    .then(function (payload) {
      var data = (payload && payload.data && payload.data.slots) || {};
      slots.forEach(function (slot) {
        var id = slot.getAttribute("data-ad-slot");
        var entry = data[id];
        if (entry) {
          slot.innerHTML = panelMarkup(entry);
          slot.hidden = false;
          slot.classList.add("is-filled");
        } else if (preview) {
          slot.innerHTML = '<div class="ad-slot-preview"><strong>' + esc(slot.getAttribute("data-ad-name") || id) + '</strong><span>Emplacement libre · ' + esc(slot.getAttribute("data-ad-format") || "format à définir") + '</span></div>';
          slot.hidden = false;
        } else {
          slot.innerHTML = "";
          slot.hidden = true;
        }
      });
    })
    .catch(function (error) {
      slots.forEach(function (slot) { slot.hidden = true; slot.innerHTML = ""; });
      console.warn("[LFS] Emplacements publicitaires indisponibles.", error);
    });
})();
