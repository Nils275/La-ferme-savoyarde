/* =========================================================================
   Partenaires - La Ferme Savoyarde
   Section d'accueil « Ils nous font confiance » et page dédiée.
   Données : GET /api/partners (data/catalogue.json côté serveur).
   Aucun partenaire fictif : section masquée et page en état vide si besoin.
   ========================================================================= */
(function () {
  "use strict";

  var homeSection = document.querySelector("[data-partners-section]");
  var home = document.querySelector("[data-partners-content]");
  var page = document.querySelector("[data-partners-page]");
  var detail = document.querySelector("[data-partner-detail]");
  if (!home && !page && !detail) return;

  var HOME_LIMIT = 6;
  var CATEGORIES = {
    epicerie: "Épicerie",
    "station-montagne": "Station de montagne",
    "commerce-proximite": "Commerce de proximité",
    "boutique-regionale": "Boutique de produits régionaux",
    autre: "Autre"
  };
  var INTRO = "Nos confitures artisanales se retrouvent aussi chez nos partenaires ! Épiceries de montagne, commerces de proximité et boutiques de produits régionaux : découvrez les points de vente qui ont choisi de faire découvrir nos confitures. Merci pour leur confiance !";

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function safeWebsite(value) {
    return /^https?:\/\//i.test(String(value || "")) ? String(value) : "";
  }

  function partnerHref(partner) {
    return "/partenaires/" + encodeURIComponent(partner.slug || partner.id);
  }

  function card(partner, detailed) {
    var website = safeWebsite(partner.website);
    var href = partnerHref(partner);
    return '<article class="partner-card">' +
      '<div class="partner-card__media">' +
        (partner.image
          ? '<img src="' + esc(partner.image) + '" alt="Logo de ' + esc(partner.name) + '" loading="lazy">'
          : '<span aria-hidden="true">' + esc((partner.name || "?").charAt(0).toUpperCase()) + '</span>') +
      '</div>' +
      '<div class="partner-card__body">' +
        '<span class="partner-card__type">' + esc(CATEGORIES[partner.category] || "Partenaire") + '</span>' +
        '<h3 class="partner-card__name">' + esc(partner.name) + '</h3>' +
        (partner.city ? '<p class="partner-card__city">' + esc(partner.city) + '</p>' : '') +
        (detailed && partner.description ? '<p class="partner-card__desc">' + esc(partner.description) + '</p>' : '') +
        '<a class="partner-card__page" href="' + esc(href) + '">Voir la fiche<span class="visually-hidden"> de ' + esc(partner.name) + '</span></a>' +
        (website ? '<a class="partner-card__link" href="' + esc(website) + '" target="_blank" rel="noopener">Visiter le site<span aria-hidden="true">↗</span></a>' : '') +
      '</div>' +
    '</article>';
  }

  function renderHome(partners) {
    if (!home || !homeSection) return;
    if (!partners.length) { homeSection.hidden = true; return; }
    home.innerHTML =
      '<div class="partners-block">' +
        '<header class="partners-block__head">' +
          '<span class="tag">Partenaires</span>' +
          '<h2 class="section-title" id="partners-title">Ils nous font confiance</h2>' +
          '<p class="partners-intro">' + esc(INTRO) + '</p>' +
        '</header>' +
        '<div class="partners-grid partners-grid--home">' + partners.slice(0, HOME_LIMIT).map(function (partner) { return card(partner, false); }).join("") + '</div>' +
        '<div class="section-actions"><a class="button button--outline" href="nos-partenaires.html">Découvrir tous nos partenaires<span class="button__icon" aria-hidden="true">→</span></a></div>' +
      '</div>';
    homeSection.hidden = false;
  }

  function renderPage(partners) {
    if (!page) return;
    if (!partners.length) {
      page.innerHTML = '<div class="partners-empty">' +
        '<span class="partners-empty__mark" aria-hidden="true">◇</span>' +
        '<h2>Nos partenaires arrivent bientôt</h2>' +
        '<p>Les points de vente qui proposent les confitures de La Ferme Savoyarde seront présentés ici dès qu\'ils seront publiés.</p>' +
        '<a class="button button--outline" href="contact.html">M\'écrire<span class="button__icon" aria-hidden="true">→</span></a>' +
      '</div>';
      return;
    }
    page.innerHTML = '<p class="partners-page__count">' + partners.length + (partners.length > 1 ? " partenaires" : " partenaire") + '</p>' +
      '<div class="partners-grid">' + partners.map(function (partner) { return card(partner, true); }).join("") + '</div>';
  }

  function normalizeText(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }
  function fullAddress(partner) {
    var address = String(partner.address || "").trim();
    var city = [partner.postalCode, partner.city].filter(Boolean).join(" ");
    if (!address) return city;
    if (!city) return address;
    return normalizeText(address).includes(normalizeText(partner.city || "")) ? address : address + ", " + city;
  }
  function placeLine(partner) {
    return [partner.postalCode, partner.city].filter(Boolean).join(" ");
  }
  function textParagraphs(text) {
    return String(text || "").split(/\r?\n+/).map(function (line) { return line.trim(); }).filter(Boolean)
      .map(function (line) { return "<p>" + esc(line) + "</p>"; }).join("");
  }
  function setMeta(selector, attribute, value) {
    var element = document.querySelector(selector);
    if (element && value) element.setAttribute(attribute, value);
  }

  function renderDetail(partners) {
    if (!detail) return;
    var match = /^\/partenaires\/([^/]+)\/?$/.exec(location.pathname);
    var slug = match ? decodeURIComponent(match[1]) : (new URLSearchParams(location.search).get("slug") || "");
    var partner = partners.find(function (item) { return (item.slug || item.id) === slug || item.id === slug; });
    if (!partner) {
      document.title = "Partenaire introuvable - La Ferme Savoyarde";
      detail.innerHTML = '<div class="partners-empty"><span class="partners-empty__mark" aria-hidden="true">◇</span><h1>Ce partenaire n\'est pas disponible</h1><p>La fiche demandée n\'existe pas ou n\'est plus publiée.</p><a class="button button--outline" href="nos-partenaires.html">Tous nos partenaires<span class="button__icon" aria-hidden="true">→</span></a></div>';
      return;
    }

    var description = partner.longDescription || partner.description || ("Fiche partenaire de La Ferme Savoyarde : " + partner.name + (partner.city ? " à " + partner.city : "") + ".");
    document.title = partner.name + " - Partenaire - La Ferme Savoyarde";
    setMeta('meta[name="description"]', "content", description.slice(0, 160));
    setMeta('meta[property="og:title"]', "content", partner.name + " - La Ferme Savoyarde");
    setMeta('meta[property="og:description"]', "content", description.slice(0, 200));
    if (partner.image) setMeta('meta[property="og:image"]', "content", partner.image);
    var canonical = document.querySelector("#partner-canonical");
    if (canonical) canonical.setAttribute("href", location.origin + "/partenaires/" + encodeURIComponent(partner.slug || partner.id));

    var website = safeWebsite(partner.website);
    var facebook = safeWebsite(partner.facebookUrl);
    var instagram = safeWebsite(partner.instagramUrl);
    var address = fullAddress(partner);
    var itinerary = partner.address
      ? "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(address || partner.city || "")
      : "";
    var gallery = [];
    [partner.image].concat(partner.gallery || []).filter(Boolean).forEach(function (src) { if (gallery.indexOf(src) === -1) gallery.push(src); });
    var contact = [
      partner.phone ? ["Téléphone", '<a href="tel:' + esc(partner.phone.replace(/[^+0-9]/g, "")) + '">' + esc(partner.phone) + '</a>'] : null,
      website ? ["Site internet", '<a href="' + esc(website) + '" target="_blank" rel="noopener">' + esc(website.replace(/^https?:\/\//, "")) + '<span aria-hidden="true">↗</span></a>'] : null,
      facebook ? ["Facebook", '<a href="' + esc(facebook) + '" target="_blank" rel="noopener">Voir la page<span aria-hidden="true">↗</span></a>'] : null,
      instagram ? ["Instagram", '<a href="' + esc(instagram) + '" target="_blank" rel="noopener">Voir le compte<span aria-hidden="true">↗</span></a>'] : null
    ].filter(Boolean);

    detail.innerHTML =
      '<nav class="breadcrumb" aria-label="Fil d\'Ariane"><a href="index.html">Accueil</a><span aria-hidden="true">/</span><a href="nos-partenaires.html">Nos partenaires</a><span aria-hidden="true">/</span><span aria-current="page">' + esc(partner.name) + '</span></nav>' +
      '<div class="partner-detail__grid">' +
        '<div class="partner-detail__gallery">' +
          '<figure class="partner-detail__main" data-partner-main>' +
            (gallery.length
              ? '<img src="' + esc(gallery[0]) + '" alt="' + esc(partner.name) + '">'
              : '<span aria-hidden="true">' + esc((partner.name || "?").charAt(0).toUpperCase()) + '</span>') +
          '</figure>' +
          (gallery.length > 1
            ? '<div class="partner-detail__thumbs">' + gallery.map(function (src, index) {
                return '<button type="button" class="partner-detail__thumb' + (index === 0 ? " is-active" : "") + '" data-partner-thumb="' + esc(src) + '" aria-label="Voir la photo ' + (index + 1) + '"><img src="' + esc(src) + '" alt="" loading="lazy"></button>';
              }).join("") + '</div>'
            : "") +
        '</div>' +
        '<div class="partner-detail__info">' +
          '<span class="tag">' + esc(CATEGORIES[partner.category] || "Partenaire") + '</span>' +
          '<h1 class="partner-detail__title">' + esc(partner.name) + '</h1>' +
          (placeLine(partner) ? '<p class="partner-detail__place"><span aria-hidden="true">◉</span>' + esc(placeLine(partner)) + '</p>' : "") +
          (partner.description ? '<p class="partner-detail__lead">' + esc(partner.description) + '</p>' : "") +
          (partner.longDescription ? '<div class="partner-detail__text">' + textParagraphs(partner.longDescription) + '</div>' : "") +
          (partner.address ? '<p class="partner-detail__address"><span aria-hidden="true">⌖</span>' + esc(partner.address) + '</p>' : "") +
          (contact.length
            ? '<dl class="partner-detail__contact">' + contact.map(function (item) {
                return '<div><dt>' + esc(item[0]) + '</dt><dd>' + item[1] + '</dd></div>';
              }).join("") + '</dl>'
            : "") +
          '<div class="partner-detail__actions">' +
            (website ? '<a class="button button--solid" href="' + esc(website) + '" target="_blank" rel="noopener">Visiter leur site<span class="button__icon" aria-hidden="true">↗</span></a>' : "") +
            (itinerary ? '<a class="button button--outline" href="' + esc(itinerary) + '" target="_blank" rel="noopener">Voir l\'itinéraire<span class="button__icon" aria-hidden="true">→</span></a>' : "") +
          '</div>' +
          '<div class="partner-detail__note"><span aria-hidden="true">✦</span><p>Retrouvez nos confitures chez ce partenaire.</p></div>' +
          '<a class="link-arrow" href="nos-partenaires.html" data-sound-back>Tous nos partenaires<span aria-hidden="true">→</span></a>' +
        '</div>' +
      '</div>' +
      (partner.address
        ? '<section class="partner-detail__map" data-partner-map hidden aria-labelledby="partner-map-title">' +
            '<header class="partner-detail__map-head"><h2 id="partner-map-title">Situer ce partenaire</h2><span>OpenStreetMap</span></header>' +
            '<div class="partner-detail__map-canvas" data-partner-map-canvas></div>' +
            '<p class="partner-detail__map-note" data-partner-map-note>Carte chargée à la demande. L\'adresse est transmise au service de géocodage d\'OpenStreetMap uniquement pour situer ce partenaire.</p>' +
          '</section>'
        : "");

    if (partner.address && window.LFSOSM) {
      window.LFSOSM.showMap({
        section: detail.querySelector("[data-partner-map]"),
        canvas: detail.querySelector("[data-partner-map-canvas]"),
        note: detail.querySelector("[data-partner-map-note]"),
        items: [{ address: fullAddress(partner), title: partner.name, subtitle: [CATEGORIES[partner.category] || "", placeLine(partner)].filter(Boolean).join(" · ") }],
        successNote: "Carte OpenStreetMap chargée à la demande. L'adresse est transmise au service de géocodage d'OpenStreetMap uniquement pour situer ce partenaire.",
        unavailableText: "Carte indisponible : l'adresse n'a pas pu être localisée. L'adresse reste affichée ci-dessus.",
        errorText: "Carte indisponible pour le moment. L'adresse reste affichée ci-dessus."
      });
    }

    var mainImage = detail.querySelector("[data-partner-main] img");
    Array.prototype.forEach.call(detail.querySelectorAll("[data-partner-thumb]"), function (button) {
      button.addEventListener("click", function () {
        if (mainImage) mainImage.src = button.getAttribute("data-partner-thumb");
        Array.prototype.forEach.call(detail.querySelectorAll("[data-partner-thumb]"), function (other) { other.classList.toggle("is-active", other === button); });
      });
    });
  }

  fetch("/api/partners", { headers: { Accept: "application/json" } })
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    })
    .then(function (payload) {
      var partners = (payload && payload.data && payload.data.partners) || [];
      renderHome(partners);
      renderPage(partners);
      renderDetail(partners);
    })
    .catch(function (error) {
      if (homeSection) homeSection.hidden = true;
      if (page) page.innerHTML = '<div class="partners-empty"><span class="partners-empty__mark" aria-hidden="true">◉</span><h2>Les partenaires sont momentanément indisponibles</h2><p>La liste n\'a pas pu être chargée. Réessayez dans un instant.</p><a class="button button--outline" href="index.html">Retour à l\'accueil<span class="button__icon" aria-hidden="true">→</span></a></div>';
      if (detail) detail.innerHTML = '<div class="partners-empty"><span class="partners-empty__mark" aria-hidden="true">◉</span><h1>Les partenaires sont momentanément indisponibles</h1><p>La fiche n\'a pas pu être chargée. Réessayez dans un instant.</p><a class="button button--outline" href="nos-partenaires.html">Tous nos partenaires<span class="button__icon" aria-hidden="true">→</span></a></div>';
      console.warn("[LFS] Partenaires indisponibles.", error);
    });
})();
