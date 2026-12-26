/* Carte « Venez nous retrouver » : coordonnées réelles fournies par l'admin. */
(function () {
  "use strict";

  var section = document.querySelector("[data-find-us]");
  if (!section) return;
  var canvas = section.querySelector("[data-home-map]");
  var nameEl = section.querySelector("[data-location-name]");
  var addressEl = section.querySelector("[data-location-address]");
  var routeEl = section.querySelector("[data-location-route]");
  var osmEl = section.querySelector("[data-location-osm]");

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  fetch("/api/location", { headers: { Accept: "application/json" } })
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    })
    .then(function (payload) {
      var location = (payload && payload.data) || {};
      var fullAddress = [
        location.address,
        [location.postalCode, location.city].filter(Boolean).join(" "),
        [location.region, location.country].filter(Boolean).join(", ")
      ].filter(Boolean).join(", ");
      if (nameEl) nameEl.textContent = location.name || "La Ferme Savoyarde";
      if (addressEl) {
        addressEl.innerHTML = [
          location.address,
          [location.postalCode, location.city].filter(Boolean).join(" "),
          [location.region, location.country].filter(Boolean).join(", ")
        ].filter(Boolean).map(esc).join("<br>");
      }
      if (routeEl) routeEl.href = "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(fullAddress);
      if (osmEl) osmEl.href = "https://www.openstreetmap.org/?mlat=" + location.latitude + "&mlon=" + location.longitude + "#map=17/" + location.latitude + "/" + location.longitude;
      if (window.LFSOSM) {
        window.LFSOSM.showLocatedMap({
          canvas: canvas,
          latitude: location.latitude,
          longitude: location.longitude,
          title: location.name,
          subtitle: fullAddress,
          zoom: 16
        });
      }
    })
    .catch(function (error) {
      if (canvas) canvas.innerHTML = '<p class="osm-map__fallback">La carte est momentanément indisponible. L\'adresse reste affichée à côté.</p>';
      console.warn("[LFS] Carte de localisation indisponible.", error);
    });
})();
