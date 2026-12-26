/* =========================================================================
   Sélection de produits « Ma demande ».
   Persistance locale (localStorage), tiroir accessible depuis le header,
   compteur, quantités, suppression. Aucun compte, aucun paiement.
   ========================================================================= */
(function () {
  "use strict";

  var KEY = "lfs.demande.v1";
  var MAX_QTY = 99;
  var items = read();

  function read() {
    try {
      var raw = localStorage.getItem(KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (i) { return i && i.id && i.name; }).map(function (i) {
        var price = i.price === null || typeof i.price === "undefined" || i.price === "" ? null : Number(i.price);
        return {
          id: String(i.id),
          name: String(i.name),
          weight: i.weight ? String(i.weight) : "",
          unit: i.unit ? String(i.unit) : "",
          line: i.line ? String(i.line) : "",
          price: price !== null && isFinite(price) && price >= 0 ? price : null,
          qty: Math.min(MAX_QTY, Math.max(1, parseInt(i.qty, 10) || 1))
        };
      });
    } catch (e) { return []; }
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  var EURO = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
  function priceLabel(item) { return typeof item.price === "number" ? EURO.format(item.price) : ""; }
  function getItems() { return items.map(function (i) { return Object.assign({}, i); }); }
  function count() { return items.reduce(function (n, i) { return n + i.qty; }, 0); }
  function find(id) { return items.find(function (i) { return i.id === id; }); }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(items)); }
    catch (e) { console.warn("[LFS] Sélection non enregistrée (stockage indisponible).", e); }
    document.dispatchEvent(new CustomEvent("lfs:selection-change", { detail: { items: getItems(), count: count() } }));
    updateCounts();
    renderDrawer();
  }

  function add(product) {
    var existing = find(product.id);
    var snapshot = {
      name: product.name,
      weight: product.weight || "",
      unit: product.unit || "",
      line: product.line || "",
      price: typeof product.price === "number" && isFinite(product.price) ? product.price : null
    };
    if (existing) {
      existing.qty = Math.min(MAX_QTY, existing.qty + 1);
      /* Le prix applicable est rafraîchi à chaque ajout, puis figé dans la demande. */
      existing.price = snapshot.price;
      existing.unit = snapshot.unit;
    } else {
      items.push(Object.assign({ id: product.id, qty: 1 }, snapshot));
    }
    save();
    return find(product.id);
  }
  function setQty(id, qty) {
    var item = find(id);
    if (!item) return;
    item.qty = Math.max(1, Math.min(MAX_QTY, qty));
    save();
  }
  function remove(id) { items = items.filter(function (i) { return i.id !== id; }); save(); }
  function clear() { items = []; save(); }

  function updateCounts() {
    var n = count();
    Array.prototype.forEach.call(document.querySelectorAll("[data-selection-count]"), function (el) {
      el.textContent = n;
      el.classList.toggle("is-empty", n === 0);
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-selection-open]"), function (el) {
      el.classList.toggle("has-items", n > 0);
    });
  }

  /* ------------------------------------------------------------- Tiroir */
  var drawer = null;
  var panel = null;
  var lastFocus = null;

  function ensureDrawer() {
    if (drawer) return;
    drawer = document.createElement("div");
    drawer.className = "selection-drawer";
    drawer.id = "selection-drawer";
    drawer.hidden = true;
    drawer.innerHTML =
      '<div class="selection-drawer__overlay" data-selection-close></div>' +
      '<aside class="selection-drawer__panel" role="dialog" aria-modal="true" aria-labelledby="selection-title">' +
        '<header class="selection-drawer__head">' +
          '<div><span class="tag">Votre sélection</span><h2 class="selection-drawer__title" id="selection-title">Ma demande</h2></div>' +
          '<button class="selection-drawer__close" type="button" data-selection-close aria-label="Fermer ma demande"><span aria-hidden="true">×</span></button>' +
        '</header>' +
        '<div class="selection-drawer__body" data-selection-items></div>' +
        '<footer class="selection-drawer__foot">' +
          '<p class="selection-drawer__note">Aucun paiement en ligne : je reprends contact avec vous au sujet de votre sélection.</p>' +
          '<a class="button button--solid selection-drawer__continue" href="ma-demande.html" data-selection-continue>Continuer ma demande<span class="button__icon" aria-hidden="true">→</span></a>' +
          '<a class="selection-drawer__back link-arrow" href="confitures.html">Retour au catalogue<span aria-hidden="true">→</span></a>' +
        '</footer>' +
      '</aside>';
    document.body.appendChild(drawer);
    panel = drawer.querySelector(".selection-drawer__panel");

    drawer.addEventListener("click", function (event) {
      var qtyBtn = event.target.closest("[data-qty]");
      if (qtyBtn) {
        var id = qtyBtn.closest("[data-id]").getAttribute("data-id");
        var item = find(id);
        if (item) setQty(id, item.qty + Number(qtyBtn.getAttribute("data-qty")));
        return;
      }
      var removeBtn = event.target.closest("[data-remove]");
      if (removeBtn) remove(removeBtn.closest("[data-id]").getAttribute("data-id"));
    });
  }

  function itemMarkup(item) {
    var mini = window.LFSJam ? window.LFSJam.potMarkup(item, { compact: true }) : "";
    return '<article class="selection-item" data-id="' + esc(item.id) + '">' +
      '<div class="selection-item__thumb">' + mini + '</div>' +
      '<div class="selection-item__body">' +
        (item.line ? '<p class="selection-item__line">' + esc(item.line) + '</p>' : '') +
        '<h3 class="selection-item__name">' + esc(item.name) + '</h3>' +
        ((item.weight || priceLabel(item)) ? '<p class="selection-item__weight">' + esc([item.weight, priceLabel(item)].filter(Boolean).join(" · ")) + '</p>' : '') +
        '<div class="selection-item__controls">' +
          '<div class="qty" role="group" aria-label="Quantité pour ' + esc(item.name) + '">' +
            '<button type="button" data-qty="-1" aria-label="Diminuer la quantité"' + (item.qty <= 1 ? " disabled" : "") + '>−</button>' +
            '<span aria-live="polite">' + item.qty + '</span>' +
            '<button type="button" data-qty="1" aria-label="Augmenter la quantité">+</button>' +
          '</div>' +
          '<button type="button" class="selection-item__remove" data-remove>Supprimer</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderDrawer() {
    if (!drawer) return;
    var body = drawer.querySelector("[data-selection-items]");
    if (!body) return;
    body.innerHTML = items.length
      ? items.map(itemMarkup).join("")
      : '<div class="selection-empty">' +
          '<span class="selection-empty__mark" aria-hidden="true">✦</span>' +
          '<h3>Votre demande est encore vide</h3>' +
          '<p>Parcourez le catalogue et ajoutez les pots qui vous intéressent.</p>' +
          '<a class="button button--outline" href="confitures.html" data-selection-close>Voir les confitures<span class="button__icon" aria-hidden="true">→</span></a>' +
        '</div>';
    var cont = drawer.querySelector("[data-selection-continue]");
    if (cont) {
      var disabled = !items.length;
      cont.classList.toggle("is-disabled", disabled);
      cont.setAttribute("aria-disabled", String(disabled));
      if (disabled) cont.setAttribute("tabindex", "-1"); else cont.removeAttribute("tabindex");
    }
    var countEl = drawer.querySelector("[data-drawer-count]");
    if (countEl) countEl.textContent = count();
  }

  function open() {
    ensureDrawer();
    renderDrawer();
    lastFocus = document.activeElement;
    drawer.hidden = false;
    document.body.classList.add("is-locked");
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () { drawer.classList.add("is-open"); });
    });
    var toast = document.querySelector("[data-toast]");
    if (toast) toast.classList.remove("is-visible");
    window.setTimeout(function () {
      var close = drawer.querySelector("[data-selection-close]");
      if (close) close.focus();
    }, 60);
  }

  function close() {
    if (!drawer) return;
    drawer.classList.remove("is-open");
    document.body.classList.remove("is-locked");
    window.setTimeout(function () { drawer.hidden = true; }, 450);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function trapFocus(event) {
    if (!panel) return;
    var focusables = panel.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (!focusables.length) return;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  document.addEventListener("keydown", function (event) {
    if (!drawer || !drawer.classList.contains("is-open")) return;
    if (event.key === "Escape") close();
    if (event.key === "Tab") trapFocus(event);
  });

  document.addEventListener("click", function (event) {
    if (event.target.closest("[data-selection-open]")) { event.preventDefault(); open(); return; }
    if (event.target.closest("[data-selection-close]")) { close(); return; }
    var disabled = event.target.closest("[data-selection-continue].is-disabled");
    if (disabled) event.preventDefault();
  });

  /* --------------------------------------------------- Ajout au catalogue */
  var originals = new WeakMap();
  var timers = new WeakMap();

  function feedback(btn) {
    if (!originals.has(btn)) originals.set(btn, btn.innerHTML);
    btn.classList.add("is-added");
    btn.innerHTML = 'Ajouté <i aria-hidden="true">✓</i>';
    window.clearTimeout(timers.get(btn));
    timers.set(btn, window.setTimeout(function () {
      btn.classList.remove("is-added");
      btn.innerHTML = originals.get(btn);
    }, 1900));
  }

  var toastTimer = null;
  function toast(product) {
    var el = document.querySelector("[data-toast]");
    if (!el) {
      el = document.createElement("div");
      el.className = "toast";
      el.setAttribute("data-toast", "");
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    var mini = window.LFSJam ? window.LFSJam.potMarkup(product, { compact: true }) : "";
    el.innerHTML = '<span class="toast__thumb">' + mini + '</span>' +
      '<span class="toast__text"><strong>' + esc(product.name) + '</strong> ajouté à votre demande</span>' +
      '<button type="button" class="toast__action" data-selection-open>Voir</button>';
    el.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { el.classList.remove("is-visible"); }, 4200);
  }

  document.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-add-product]");
    if (!btn) return;
    event.preventDefault();
    var id = btn.getAttribute("data-add-product");
    var product = ((window.LFS_DATA || {}).products || []).find(function (p) { return p.id === id; });
    if (!product) return;
    add(product);
    feedback(btn);
    toast(product);
  });

  window.addEventListener("storage", function (event) {
    if (event.key !== KEY) return;
    items = read();
    updateCounts();
    renderDrawer();
  });

  window.LFSSelection = {
    getItems: getItems,
    count: count,
    add: add,
    setQty: setQty,
    remove: remove,
    clear: clear,
    open: open,
    close: close
  };

  updateCounts();
})();
