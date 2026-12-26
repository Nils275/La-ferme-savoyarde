/* =========================================================================
   Bouton flottant « Retour en haut » - tache de confiture.
   Injecté sur les pages publiques ; aucun autre élément de navigation modifié.
   ========================================================================= */
(function () {
  "use strict";

  var button = document.createElement("button");
  button.type = "button";
  button.className = "back-to-top";
  button.setAttribute("aria-label", "Retour en haut");
  button.setAttribute("aria-hidden", "true");
  button.tabIndex = -1;
  button.innerHTML =
    '<svg class="back-to-top__blob" viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
      '<defs>' +
        '<radialGradient id="jam-gloss" cx="34%" cy="26%" r="72%">' +
          '<stop offset="0" stop-color="#a94b5c"/>' +
          '<stop offset=".52" stop-color="#7d2537"/>' +
          '<stop offset="1" stop-color="#571220"/>' +
        '</radialGradient>' +
        '<linearGradient id="jam-edge" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="rgba(255,243,227,.32)"/>' +
          '<stop offset=".55" stop-color="rgba(255,243,227,0)"/>' +
          '<stop offset="1" stop-color="rgba(63,42,30,.35)"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<path d="M53 5c8-2 13 6 19 8 8 3 17 0 21 8 4 7-2 14-1 21 1 8 9 13 5 21-4 8-13 6-19 11-6 5-8 15-17 16-9 1-13-8-20-12-7-4-17-3-21-11-4-7 3-13 5-20 2-7-4-14 0-21 4-8 13-6 20-9 6-2 10-10 18-12Z" fill="url(#jam-gloss)"/>' +
      '<path d="M53 5c8-2 13 6 19 8 8 3 17 0 21 8 4 7-2 14-1 21 1 8 9 13 5 21-4 8-13 6-19 11-6 5-8 15-17 16-9 1-13-8-20-12-7-4-17-3-21-11-4-7 3-13 5-20 2-7-4-14 0-21 4-8 13-6 20-9 6-2 10-10 18-12Z" fill="url(#jam-edge)"/>' +
      '<path d="M31 29c6-8 14-11 23-11-9 5-15 11-18 19-2 6-2 11-1 16-6-7-8-16-4-24Z" fill="rgba(255,243,227,.2)"/>' +
      '<circle cx="68" cy="31" r="3.1" fill="rgba(255,243,227,.22)"/>' +
      '<circle cx="75" cy="41" r="1.7" fill="rgba(255,243,227,.18)"/>' +
      '<circle cx="29" cy="66" r="2.2" fill="rgba(255,243,227,.16)"/>' +
    '</svg>' +
    '<svg class="back-to-top__arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 19V6M6 12l6-6 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  document.body.appendChild(button);

  var visible = false;
  var ticking = false;

  function update() {
    var next = window.scrollY > 520;
    if (next !== visible) {
      visible = next;
      button.classList.toggle("is-visible", visible);
      button.setAttribute("aria-hidden", visible ? "false" : "true");
      button.tabIndex = visible ? 0 : -1;
    }
    ticking = false;
  }

  window.addEventListener("scroll", function () {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(update);
  }, { passive: true });
  update();

  button.addEventListener("click", function () {
    /* Le clic est sonorisé par le gestionnaire central (sound.js), sans
       second gestionnaire audio ici. */
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  });
})();
