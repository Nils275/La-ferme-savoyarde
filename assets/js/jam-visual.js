/* =========================================================================
   Visuels de pots partagés (catalogue, demande, formulaire).
   Illustrations vectorielles : aucune fausse photographie produit.
   ========================================================================= */
(function () {
  "use strict";

  var TONES = {
    red: { color: "#9e2b3e", deep: "#5f1725" },
    amber: { color: "#c9802f", deep: "#7d4a17" },
    gold: { color: "#c6a13c", deep: "#7a5f1a" },
    rose: { color: "#c2687a", deep: "#7d3544" },
    green: { color: "#7f8f5a", deep: "#4c5834" },
    prune: { color: "#5e2a44", deep: "#361628" },
    brown: { color: "#7a4a2b", deep: "#472815" }
  };

  function toneFor(name) {
    var n = (name || "").toLowerCase();
    if (/(châtaigne|chataigne|choco)/.test(n)) return TONES.brown;
    if (/(myrtille|cassis|mûre|mure|quetsche|prune)/.test(n)) return TONES.prune;
    if (/(fraise|framboise|cerise|griotte|groseille|rouge|gratte)/.test(n)) return TONES.red;
    if (/(edelweiss|sapin|pissenlit|génépi|genepi|menthe|kiwi)/.test(n)) return TONES.green;
    if (/(abricot|pêche|peche|melon|mangue|ananas|mirabelle|coing|figue|orange|mandarine|citron|cédrat|cedrat)/.test(n)) return TONES.amber;
    if (/(pomme|poire|rhubarbe|reine)/.test(n)) return TONES.gold;
    return TONES.rose;
  }

  var seq = 0;

  function potMarkup(product, options) {
    options = options || {};
    var tone = toneFor(product.name);
    if (options.compact) {
      return '<span class="pot-mini" style="--jam:' + tone.color + ';--jam-deep:' + tone.deep + '" aria-hidden="true">' +
        '<svg viewBox="0 0 64 76" focusable="false">' +
          '<rect x="18" y="5" width="28" height="9" rx="3.5" fill="#3f2a1e"/>' +
          '<rect x="22" y="13" width="20" height="5" fill="#f7ecdc" stroke="#3f2a1e" stroke-width="1.4"/>' +
          '<rect x="12" y="18" width="40" height="52" rx="12" fill="#fffaf1" stroke="#3f2a1e" stroke-width="2"/>' +
          '<path d="M14 35c8-4 14 3 22 0s12 2 14-1v34H14Z" fill="var(--jam)"/>' +
          '<rect x="20" y="43" width="24" height="16" rx="3" fill="#fffaf1" stroke="#3f2a1e" stroke-width="1"/>' +
          '<text x="32" y="54" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-size="7" font-style="italic" fill="#3f2a1e">LFS</text>' +
        '</svg>' +
      '</span>';
    }
    var uid = "pot-fill-" + (++seq);
    return '<div class="pot" style="--jam:' + tone.color + ';--jam-deep:' + tone.deep + '">' +
      '<svg class="pot__jar" viewBox="0 0 220 260" aria-hidden="true" focusable="false">' +
        '<defs><clipPath id="' + uid + '"><rect x="43" y="63" width="134" height="170" rx="27"/></clipPath></defs>' +
        '<ellipse cx="110" cy="240" rx="66" ry="9" fill="rgba(63,42,30,.12)"/>' +
        '<rect x="58" y="20" width="104" height="26" rx="10" fill="#3f2a1e"/>' +
        '<rect x="58" y="33" width="104" height="3" fill="rgba(255,243,227,.28)"/>' +
        '<rect x="72" y="46" width="76" height="16" rx="4" fill="#f7ecdc" stroke="#3f2a1e" stroke-width="2"/>' +
        '<rect x="40" y="60" width="140" height="176" rx="30" fill="#fffaf1" stroke="#3f2a1e" stroke-width="2.5"/>' +
        '<g clip-path="url(#' + uid + ')">' +
          '<path d="M40 108c22-9 42 7 64 0s44 7 76-2V240H40Z" fill="' + tone.color + '"/>' +
          '<path d="M40 108c22-9 42 7 64 0s44 7 76-2" fill="none" stroke="' + tone.deep + '" stroke-width="3" opacity=".45"/>' +
          '<ellipse cx="74" cy="156" rx="11" ry="32" fill="#fff" opacity=".16" transform="rotate(16 74 156)"/>' +
        '</g>' +
        '<rect x="62" y="150" width="96" height="58" rx="8" fill="#fffaf1" stroke="#3f2a1e" stroke-width="1.4"/>' +
        '<text x="110" y="173" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-size="21" font-style="italic" fill="#3f2a1e">LFS</text>' +
        '<text x="110" y="185" text-anchor="middle" font-family="Geist, Arial, sans-serif" font-size="5" letter-spacing="1" fill="#6e5646">LA FERME SAVOYARDE</text>' +
        (product.weight ? '<text x="110" y="199" text-anchor="middle" font-family="Geist, Arial, sans-serif" font-size="7" letter-spacing=".6" fill="#661b2a">' + String(product.weight).replace(/[<>&]/g, "") + '</text>' : '') +
      '</svg>' +
      '<span class="pot__line">' + String(product.line || "Confitures").replace(/[<>&]/g, "") + '</span>' +
    '</div>';
  }

  window.LFSJam = { TONES: TONES, toneFor: toneFor, potMarkup: potMarkup };
})();
