/* =========================================================================
   Événements & activités - La Ferme Savoyarde
   Données : GET /api/events (data/catalogue.json côté serveur).
   Trois espaces : prochains événements, souvenirs, activités & prestations.
   Aucune donnée n'est inventée : les champs absents ne sont pas affichés.
   ========================================================================= */
(function () {
  "use strict";

  var root = document.querySelector("[data-events-content]");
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
  function priceLabel(activity) {
    if (activity.quoted) return "Sur devis";
    return typeof activity.price === "number" ? EURO.format(activity.price) : "";
  }
  function quoteHref(activity) {
    var subject = "Demande de devis – " + activity.name;
    return "contact.html?type=autre&sujet=" + encodeURIComponent(subject) + "&activite=" + encodeURIComponent(activity.name);
  }

  function media(item, modifier) {
    if (item.image) return '<figure class="event-card__media ' + (modifier || "") + '"><img src="' + esc(item.image) + '" alt="" loading="lazy"></figure>';
    return '<figure class="event-card__media event-card__media--empty ' + (modifier || "") + '" aria-hidden="true"><span>✦</span></figure>';
  }

  function eventCard(event, past) {
    var when = [dateLabel(event.date), hoursLabel(event)].filter(Boolean).join(" · ");
    var place = placeLine(event);
    var action = event.actionLabel && event.actionUrl
      ? '<a class="button button--outline" href="' + esc(event.actionUrl) + '">' + esc(event.actionLabel) + '<span class="button__icon" aria-hidden="true">→</span></a>'
      : "";
    var gallery = past && Array.isArray(event.gallery) && event.gallery.length
      ? '<details class="event-card__gallery"><summary>Voir les photos <span>' + event.gallery.length + '</span></summary><div class="event-card__thumbs">' +
        event.gallery.map(function (src) { return '<a href="' + esc(src) + '" target="_blank" rel="noopener"><img src="' + esc(src) + '" alt="" loading="lazy"></a>'; }).join("") +
        '</div></details>'
      : "";
    return '<article class="event-card' + (past ? " event-card--past" : "") + '">' +
      media(event) +
      '<div class="event-card__body">' +
        '<span class="tag">' + (past ? (event.state === "archived" ? "Souvenir · archivé" : "Souvenir") : "Événement") + '</span>' +
        '<h3 class="event-card__title">' + esc(event.title) + '</h3>' +
        (when ? '<p class="event-card__when">' + esc(when) + '</p>' : "") +
        (place ? '<p class="event-card__place"><span aria-hidden="true">◉</span>' + esc(place) + '</p>' : "") +
        (event.description ? '<p class="event-card__desc">' + esc(event.description) + '</p>' : "") +
        (event.longDescription ? '<p class="event-card__desc">' + esc(event.longDescription) + '</p>' : "") +
        (event.practicalInfo ? '<p class="event-card__info"><strong>Infos pratiques :</strong> ' + esc(event.practicalInfo) + '</p>' : "") +
        action +
        gallery +
      '</div>' +
    '</article>';
  }

  function activityCard(activity) {
    var price = priceLabel(activity);
    var meta = [
      ["Âge conseillé", activity.ageRange],
      ["Durée", activity.duration],
      ["Participants", activity.capacity]
    ].filter(function (item) { return item[1]; });
    return '<article class="activity-card">' +
      media(activity, "activity-card__media") +
      '<div class="activity-card__body">' +
        (activity.category ? '<span class="tag">' + esc(activity.category) + '</span>' : '<span class="tag">Activité</span>') +
        '<h3 class="activity-card__title">' + esc(activity.name) + '</h3>' +
        (activity.description ? '<p class="activity-card__desc">' + esc(activity.description) + '</p>' : "") +
        (activity.longDescription ? '<p class="activity-card__desc">' + esc(activity.longDescription) + '</p>' : "") +
        (meta.length ? '<ul class="activity-card__meta">' + meta.map(function (item) { return '<li><span>' + esc(item[0]) + '</span>' + esc(item[1]) + '</li>'; }).join("") + '</ul>' : "") +
        (activity.conditions ? '<p class="activity-card__conditions">' + esc(activity.conditions) + '</p>' : "") +
        (price ? '<p class="activity-card__price">' + esc(price) + '</p>' : "") +
        '<p class="activity-card__availability ' + (activity.availability ? "is-on" : "is-off") + '">' + (activity.availability ? "Disponible sur demande" : "Actuellement indisponible") + '</p>' +
        (activity.availability
          ? '<a class="button button--solid" href="' + esc(quoteHref(activity)) + '">Demander un devis<span class="button__icon" aria-hidden="true">→</span></a>'
          : '<span class="button button--outline is-disabled" aria-disabled="true">Demander un devis</span>') +
      '</div>' +
    '</article>';
  }

  function section(id, title, note, content) {
    return '<section class="events-section" id="' + id + '" aria-labelledby="' + id + '-title">' +
      '<header class="events-section__head"><div><span class="tag">' + esc(note) + '</span><h2 class="events-section__title" id="' + id + '-title">' + esc(title) + '</h2></div></header>' +
      content +
    '</section>';
  }

  function empty(message) {
    return '<div class="events-empty"><span aria-hidden="true">✦</span><p>' + esc(message) + '</p></div>';
  }

  function render(data) {
    var upcoming = data.upcoming || [];
    var past = data.past || [];
    var activities = data.activities || [];
    root.innerHTML =
      section("prochains-evenements", "Prochains événements", "À venir", upcoming.length
        ? '<div class="events-grid">' + upcoming.map(function (event) { return eventCard(event, false); }).join("") + '</div>'
        : empty("Les prochains rendez-vous seront annoncés ici dès qu'ils seront programmés.")) +
      section("nos-souvenirs", "Nos souvenirs", "Événements passés", past.length
        ? '<div class="events-grid events-grid--past">' + past.map(function (event) { return eventCard(event, true); }).join("") + '</div>'
        : empty("Les souvenirs des événements passés seront conservés ici.")) +
      section("nos-activites", "Nos activités et prestations", "Ateliers & animations", activities.length
        ? '<div class="activities-grid">' + activities.map(activityCard).join("") + '</div>'
        : empty("Les activités et prestations proposées seront présentées ici."));
  }

  fetch("/api/events", { headers: { Accept: "application/json" } })
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    })
    .then(function (payload) { render((payload && payload.data) || {}); })
    .catch(function (error) {
      root.innerHTML = '<div class="events-empty"><span aria-hidden="true">◉</span><h2>Les événements sont momentanément indisponibles</h2><p>La liste n\'a pas pu être chargée. Réessayez dans un instant ou écrivez-moi.</p><a class="button button--outline" href="contact.html">M\'écrire<span class="button__icon" aria-hidden="true">→</span></a></div>';
      console.warn("[LFS] Événements indisponibles.", error);
    });
})();
