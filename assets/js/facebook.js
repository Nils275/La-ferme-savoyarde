/* =========================================================================
   Rubrique Facebook - La Ferme Savoyarde
   Plugin officiel Meta Page Plugin, sans Graph API ni jeton.
   - réglages servis par GET /api/social ;
   - consentement explicite avant tout contenu tiers ;
   - iframe créée seulement après consentement ET à l'approche de la section
     (IntersectionObserver) ;
   - aucune publication recopiée ou modifiée.
   ========================================================================= */
(function () {
  "use strict";

  var section = document.querySelector("[data-facebook-section]");
  if (!section) return;
  var content = section.querySelector("[data-facebook-content]");
  var settings = null;
  var consented = false;
  var visible = false;
  var iframeCreated = false;
  var observer = null;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function pluginUrl(url, width) {
    return "https://www.facebook.com/plugins/page.php?href=" + encodeURIComponent(url) +
      "&tabs=timeline&width=" + width + "&height=700&small_header=false&adapt_container_width=true&hide_cover=false&show_facepile=true";
  }

  function loadPlugin() {
    if (iframeCreated || !settings) return;
    iframeCreated = true;
    var wrap = content.querySelector("[data-facebook-plugin]");
    if (!wrap) return;
    /* Largeur réellement disponible : le plugin Page accepte 180 à 500 px. */
    var width = Math.max(180, Math.min(500, Math.floor(wrap.clientWidth || 500)));
    var iframe = document.createElement("iframe");
    iframe.src = pluginUrl(settings.facebookUrl, width);
    iframe.style.width = width + "px";
    iframe.title = "Publications Facebook de La Ferme Savoyarde";
    iframe.loading = "lazy";
    iframe.setAttribute("allow", "encrypted-media; clipboard-write; web-share");
    iframe.setAttribute("data-facebook-iframe", "");
    wrap.appendChild(iframe);
    var fallback = content.querySelector("[data-facebook-fallback]");
    if (fallback) fallback.hidden = false;
  }

  function render(data) {
    if (!data || !data.facebookEnabled || !data.facebookOnHome) {
      section.hidden = true;
      return;
    }
    settings = data;
    var url = data.facebookUrl;
    content.innerHTML =
      '<div class="facebook-block">' +
        '<header class="facebook-block__head">' +
          '<span class="facebook-block__icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M13.5 22v-8h2.7l.4-3.1h-3.1V8.9c0-.9.25-1.5 1.55-1.5h1.65V4.6c-.3 0-1.3-.1-2.45-.1-2.4 0-4.05 1.45-4.05 4.15v2.25H7.5V14h2.7v8Z"/></svg></span>' +
          '<div>' +
            '<span class="tag">Facebook</span>' +
            '<h2 class="facebook-block__title" id="facebook-title">' + esc(data.facebookTitle) + '</h2>' +
            '<p class="facebook-block__intro">' + esc(data.facebookIntro) + '</p>' +
          '</div>' +
        '</header>' +
        '<div class="facebook-block__frame" data-facebook-frame>' +
          '<div class="facebook-gate" data-facebook-gate>' +
            '<span class="facebook-gate__mark" aria-hidden="true">f</span>' +
            '<h3>Les publications de La Ferme Savoyarde</h3>' +
            '<p>Pour afficher la timeline Facebook, le plugin officiel doit être chargé. Facebook peut alors déposer des cookies sur votre appareil.</p>' +
            '<button class="button button--solid" type="button" data-facebook-consent>Charger les publications Facebook<span class="button__icon" aria-hidden="true">→</span></button>' +
            '<a class="facebook-gate__link" href="' + esc(url) + '" target="_blank" rel="noopener">Ouvrir directement la page Facebook<span aria-hidden="true">↗</span></a>' +
          '</div>' +
          '<div class="facebook-plugin" data-facebook-plugin></div>' +
          '<p class="facebook-fallback" data-facebook-fallback hidden>Les publications ne s\'affichent pas ? <a href="' + esc(url) + '" target="_blank" rel="noopener">Retrouvez la page directement sur Facebook</a>.</p>' +
        '</div>' +
        '<div class="facebook-block__actions">' +
          '<a class="button button--solid" href="' + esc(url) + '" target="_blank" rel="noopener">Voir toutes nos publications<span class="button__icon" aria-hidden="true">→</span></a>' +
          '<a class="button button--outline" href="' + esc(url) + '" target="_blank" rel="noopener">Suivre notre page Facebook<span class="button__icon" aria-hidden="true">→</span></a>' +
        '</div>' +
        '<p class="facebook-block__note">Les publications sont affichées par le plugin officiel Facebook, sans modification de notre part. Le chargement n\'a lieu qu\'après votre accord ; Facebook peut déposer des cookies lors de l\'affichage.</p>' +
      '</div>';
    section.hidden = false;

    var frame = content.querySelector("[data-facebook-frame]");
    var consent = content.querySelector("[data-facebook-consent]");
    if (consent) consent.addEventListener("click", function () {
      consented = true;
      var gate = content.querySelector("[data-facebook-gate]");
      if (gate) gate.hidden = true;
      if (visible) loadPlugin();
    });

    if ("IntersectionObserver" in window && frame) {
      observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          visible = true;
          observer.disconnect();
          observer = null;
          if (consented) loadPlugin();
        });
      }, { rootMargin: "400px 0px" });
      observer.observe(frame);
    } else {
      visible = true;
    }
  }

  fetch("/api/social", { headers: { Accept: "application/json" } })
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    })
    .then(function (payload) { render(payload && payload.data); })
    .catch(function (error) {
      section.hidden = true;
      console.warn("[LFS] Réglages Facebook indisponibles.", error);
    });
})();
