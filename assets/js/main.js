/* =========================================================================
   Interactions globales : navigation, menu mobile, révélations au scroll,
   accordéons, parallaxe discrète, année du copyright.
   ========================================================================= */
(function () {
  "use strict";

  var doc = document;
  var root = doc.documentElement;
  root.classList.add("js");

  function $(selector, ctx) { return (ctx || doc).querySelector(selector); }
  function $$(selector, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(selector)); }
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------------------------------------------------- Année */
  $$("[data-year]").forEach(function (el) { el.textContent = String(new Date().getFullYear()); });

  /* ---------------------------------------------------------- Header */
  var header = $("[data-site-header]");
  function onScroll() {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 12);
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* ------------------------------------------------- Navigation active */
  var current = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  var aliases = { "produit.html": "confitures.html", "article.html": "actualites.html" };
  var currentMatch = aliases[current] || current;
  $$(".site-nav__link, .mobile-menu__nav a, .site-footer__nav a").forEach(function (link) {
    var href = (link.getAttribute("href") || "").split("#")[0].split("?")[0].toLowerCase();
    if (href && href === currentMatch) link.setAttribute("aria-current", "page");
  });

  /* ----------------------------------------------------- Menu mobile */
  var toggle = $("[data-menu-toggle]");
  var menu = $("[data-mobile-menu]");
  var lastFocus = null;

  function setMenu(open) {
    if (!toggle || !menu) return;
    toggle.setAttribute("aria-expanded", String(open));
    menu.classList.toggle("is-open", open);
    menu.setAttribute("aria-hidden", String(!open));
    doc.body.classList.toggle("is-locked", open);
    if (open) {
      lastFocus = doc.activeElement;
      var firstLink = $("a", menu);
      if (firstLink) firstLink.focus();
    } else if (lastFocus && typeof lastFocus.focus === "function") {
      lastFocus.focus();
    }
  }

  if (toggle && menu) {
    toggle.addEventListener("click", function () {
      setMenu(toggle.getAttribute("aria-expanded") !== "true");
    });
    $$("a", menu).forEach(function (link) {
      link.addEventListener("click", function () { setMenu(false); });
    });
    doc.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && menu.classList.contains("is-open")) setMenu(false);
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 900 && menu.classList.contains("is-open")) setMenu(false);
    });
  }

  /* --------------------------------------------------- Accordéons */
  doc.addEventListener("click", function (event) {
    var trigger = event.target.closest(".acc-trigger");
    if (!trigger) return;
    var group = trigger.closest("[data-accordion]");
    var item = trigger.closest(".acc-item");
    if (!item) return;
    var isOpen = item.classList.contains("is-open");
    if (group) {
      $$(".acc-item", group).forEach(function (other) {
        if (other !== item) setAccordion(other, false);
      });
    }
    setAccordion(item, !isOpen);
  });

  function setAccordion(item, open) {
    item.classList.toggle("is-open", open);
    var btn = $(".acc-trigger", item);
    if (btn) btn.setAttribute("aria-expanded", String(open));
  }

  /* --------------------------------------------------- Révélations */
  var revealEls = $$("[data-reveal]");
  if (reduceMotion || !("IntersectionObserver" in window)) {
    revealEls.forEach(function (el) { el.classList.add("is-visible"); });
  } else {
    var groups = new Map();
    revealEls.forEach(function (el) {
      var parent = el.parentElement;
      var index = groups.get(parent) || 0;
      groups.set(parent, index + 1);
      el.style.transitionDelay = Math.min(index * 70, 350) + "ms";
    });
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
        window.setTimeout(function () { entry.target.style.transitionDelay = ""; }, 1600);
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.08 });
    revealEls.forEach(function (el) { observer.observe(el); });
  }

  /* ---------------------------------------------------- Parallaxe */
  var parallaxEls = $$("[data-parallax]");
  if (parallaxEls.length && !reduceMotion) {
    var ticking = false;
    var update = function () {
      var vh = window.innerHeight;
      parallaxEls.forEach(function (el) {
        var rect = el.getBoundingClientRect();
        if (rect.bottom < -100 || rect.top > vh + 100) return;
        var speed = parseFloat(el.getAttribute("data-parallax")) || 0.08;
        var offset = (rect.top + rect.height / 2 - vh / 2) * speed;
        el.style.transform = "translate3d(0," + offset.toFixed(2) + "px,0)";
      });
      ticking = false;
    };
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }
})();
