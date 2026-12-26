/* =========================================================================
   Carte OpenStreetMap partagée - La Ferme Savoyarde
   Leaflet + tuiles OSM + géocodage Nominatim, sans clé API.
   Utilisée par les marchés et par les fiches partenaires.
   Aucune coordonnée n'est inventée : un point n'apparaît que si l'adresse est
   réellement géocodée ; sinon l'adresse texte reste affichée par la page.
   ========================================================================= */
(function () {
  "use strict";

  var leafletPromise = null;

  function loadLeaflet() {
    if (window.L) return Promise.resolve();
    if (leafletPromise) return leafletPromise;
    leafletPromise = new Promise(function (resolve, reject) {
      var link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
      var script = document.createElement("script");
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      script.async = true;
      script.onload = resolve;
      script.onerror = function () { reject(new Error("Leaflet indisponible")); };
      document.body.appendChild(script);
    });
    return leafletPromise;
  }

  var CACHE_PREFIX = "lfs.osm.geo.v1:";
  var CACHE_TTL = 7 * 24 * 60 * 60 * 1000;

  function readCache(query) {
    try {
      var entry = JSON.parse(localStorage.getItem(CACHE_PREFIX + query) || "null");
      if (entry && isFinite(entry.lat) && isFinite(entry.lon) && Date.now() - entry.at < CACHE_TTL) return { lat: entry.lat, lon: entry.lon };
    } catch (e) {}
    return null;
  }
  function writeCache(query, point) {
    try { localStorage.setItem(CACHE_PREFIX + query, JSON.stringify({ lat: point.lat, lon: point.lon, at: Date.now() })); } catch (e) {}
  }

  function geocode(query) {
    var cached = readCache(query);
    if (cached) return Promise.resolve(cached);
    return fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(query), { headers: { Accept: "application/json" } })
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (list) {
        if (!Array.isArray(list) || !list.length) return null;
        var point = { lat: Number(list[0].lat), lon: Number(list[0].lon) };
        writeCache(query, point);
        return point;
      });
  }

  function wait(ms) { return new Promise(function (resolve) { window.setTimeout(resolve, ms); }); }
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  /* options: { section, canvas, note, items:[{address,title,subtitle}],
                loadingText, unavailableText, errorText, successNote, zoom } */
  function showMap(options) {
    options = options || {};
    var canvas = options.canvas;
    if (!canvas) return;
    var items = (options.items || []).filter(function (item) { return item && item.address; }).slice(0, options.limit || 5);
    if (!items.length) {
      if (options.section) options.section.hidden = true;
      return;
    }
    if (options.section) options.section.hidden = false;
    canvas.innerHTML = '<p class="osm-map__loading">' + esc(options.loadingText || "Chargement de la carte…") + '</p>';

    loadLeaflet().then(function () {
      var points = [];
      var index = 0;
      function next() {
        if (index >= items.length) return render();
        var item = items[index++];
        geocode(item.address)
          .then(function (point) { if (point) points.push({ item: item, point: point }); })
          .catch(function () { /* adresse non localisée : le texte reste affiché */ })
          .then(function () { if (index < items.length) return wait(1100); })
          .then(next);
      }
      next();

      function render() {
        if (!points.length) {
          canvas.innerHTML = '<p class="osm-map__fallback">' + esc(options.unavailableText || "Carte indisponible : l'adresse n'a pas pu être localisée.") + '</p>';
          return;
        }
        canvas.innerHTML = "";
        var map = window.L.map(canvas, { scrollWheelZoom: false });
        window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(map);
        var bounds = [];
        points.forEach(function (entry) {
          bounds.push([entry.point.lat, entry.point.lon]);
          window.L.marker([entry.point.lat, entry.point.lon]).addTo(map)
            .bindPopup("<strong>" + esc(entry.item.title || "") + "</strong>" +
              (entry.item.subtitle ? "<br>" + esc(entry.item.subtitle) : "") +
              "<br>" + esc(entry.item.address));
        });
        if (bounds.length === 1) map.setView(bounds[0], options.zoom || 13);
        else map.fitBounds(bounds, { padding: [30, 30] });
        if (options.note && options.successNote) options.note.textContent = options.successNote;
      }
    }).catch(function () {
      canvas.innerHTML = '<p class="osm-map__fallback">' + esc(options.errorText || "La carte n'a pas pu être chargée (connexion indisponible).") + '</p>';
    });
  }

  function locatedMarker() {
    return '<span class="lfs-map-pin" aria-hidden="true"><svg viewBox="0 0 44 56" focusable="false">' +
      '<path d="M22 2C11 2 2 11 2 22c0 14 20 32 20 32s20-18 20-32C42 11 33 2 22 2Z" fill="#661b2a"/>' +
      '<circle cx="22" cy="22" r="11" fill="#fff3e3"/>' +
      '<rect x="17.5" y="16" width="9" height="3" rx="1.5" fill="#661b2a"/>' +
      '<path d="M16.5 20h11v7.5a3.5 3.5 0 0 1-3.5 3.5h-4a3.5 3.5 0 0 1-3.5-3.5Z" fill="#b03e52"/>' +
      '<path d="M16.5 22.5h11" stroke="#fff3e3" stroke-width="1.2"/>' +
    '</svg></span>';
  }

  /* Carte à coordonnées fournies (jamais de géocodage approximatif). */
  function showLocatedMap(options) {
    options = options || {};
    var canvas = options.canvas;
    var latitude = Number(options.latitude);
    var longitude = Number(options.longitude);
    if (!canvas || !isFinite(latitude) || !isFinite(longitude)) return;
    canvas.dataset.latitude = String(latitude);
    canvas.dataset.longitude = String(longitude);
    canvas.innerHTML = '<p class="osm-map__loading">Chargement de la carte…</p>';
    loadLeaflet().then(function () {
      canvas.innerHTML = "";
      var map = window.L.map(canvas, { scrollWheelZoom: false, zoomControl: true }).setView([latitude, longitude], options.zoom || 16);
      window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map);
      var icon = window.L.divIcon({
        className: "lfs-map-marker",
        html: options.markerHtml || locatedMarker(),
        iconSize: [44, 56],
        iconAnchor: [22, 54],
        popupAnchor: [0, -48]
      });
      window.L.marker([latitude, longitude], { icon: icon }).addTo(map)
        .bindPopup("<strong>" + esc(options.title || "") + "</strong>" + (options.subtitle ? "<br>" + esc(options.subtitle) : ""));
    }).catch(function () {
      canvas.innerHTML = '<p class="osm-map__fallback">La carte n\'a pas pu être chargée. L\'adresse reste affichée à côté.</p>';
    });
  }

  window.LFSOSM = { showMap: showMap, showLocatedMap: showLocatedMap, geocode: geocode };
})();
