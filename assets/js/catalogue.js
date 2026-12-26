/* =========================================================================
   Rendu des contenus administrables : journal, FAQ, catalogue, fiches
   produit, blog et articles. Les données viennent de window.LFS_DATA
   (ou de l'API de contenus configurée dans config.js).
   ========================================================================= */
(function () {
  "use strict";

  var D = window.LFS_DATA || {};
  var C = window.LFS_CONFIG || {};
  var doc = document;

  function $(s, c) { return (c || doc).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); }

  var money = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
  var dateFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function formatDate(value) {
    if (!value) return "";
    var d = new Date(value);
    return isNaN(d.getTime()) ? "" : dateFmt.format(d);
  }
  function postDate(post) { return (post && (post.date || post.publishedAt)) || ""; }
  function safeHref(href) { return /^(https?:\/\/|\/|#|mailto:)/i.test(href || "") ? href : ""; }
  function inlineMarkup(text) {
    var safe = esc(text);
    safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    safe = safe.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, href) {
      if (!safeHref(href)) return label;
      return '<a href="' + href + '"' + (/^https?:/i.test(href) ? ' target="_blank" rel="noopener"' : "") + '>' + label + '</a>';
    });
    return safe;
  }
  function categoryName(id) {
    var cat = (D.categories || []).find(function (c) { return c.id === id; });
    return cat ? cat.name : "";
  }
  function categoryImage(id) {
    var cat = (D.categories || []).find(function (c) { return c.id === id; });
    return cat ? cat.image : "assets/images/jars-table.jpg";
  }
  function availabilityLabel(product) {
    if (product.soldOut) return "Épuisé";
    switch (product.availability) {
      case "available": return "Disponible";
      case "made_to_order": return "Sur commande";
      case "out_of_stock": return "Épuisé";
      default: return "Disponibilité à confirmer";
    }
  }
  function priceLabel(product) {
    return typeof product.price === "number" ? money.format(product.price) : "";
  }
  function productHref(product) {
    return "produit.html?slug=" + encodeURIComponent(product.slug || product.id || "");
  }
  function postHref(post) {
    return "article.html?slug=" + encodeURIComponent(post.slug || post.id || "");
  }
  function arrowButton() {
    return '<span class="button__icon" aria-hidden="true">→</span>';
  }

  function productVisual(product) {
    if (product.image) return '<img src="' + esc(product.image) + '" alt="" loading="lazy">';
    return window.LFSJam ? window.LFSJam.potMarkup(product) : "";
  }

  /* -------------------------------------------------- Contenus distants */
  function loadRemote() {
    if (!C.CONTENT_API_URL) return Promise.resolve();
    var controller = new AbortController();
    var timer = window.setTimeout(function () { controller.abort(); }, C.CONTENT_TIMEOUT_MS || 8000);
    return fetch(C.CONTENT_API_URL, { signal: controller.signal, headers: { Accept: "application/json" } })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        ["products", "posts", "testimonials", "faqs", "categories", "sections"].forEach(function (key) {
          if (Array.isArray(data[key])) D[key] = data[key];
        });
      })
      .catch(function (err) {
        console.warn("[LFS] Contenus distants indisponibles, contenus locaux conservés.", err);
      })
      .finally(function () { window.clearTimeout(timer); });
  }

  /* ------------------------------------------------------------- Accueil */
  function initHome() {
    var postsWrap = $("[data-home-posts]");
    if (postsWrap) {
      var posts = (D.posts || []).slice(0, 3);
      if (!posts.length) {
        postsWrap.innerHTML = '<p class="empty-note">Les articles du journal seront publiés prochainement.</p>';
      } else {
        postsWrap.innerHTML = posts.map(function (post, i) {
          var date = formatDate(postDate(post));
          return '<a class="journal-row" href="' + esc(postHref(post)) + '">' +
            '<span class="journal-row__index">' + String(i + 1).padStart(2, "0") + '</span>' +
            '<span class="journal-row__thumb"><img src="' + esc(post.image || "assets/images/blog-atelier.jpg") + '" alt="" loading="lazy"></span>' +
            '<span class="journal-row__body">' +
              '<span class="journal-row__meta"><span>' + esc(post.category || "Journal") + '</span>' + (date ? " · " + esc(date) : "") + '</span>' +
              '<span class="journal-row__title">' + esc(post.title) + '</span>' +
              '<span class="journal-row__excerpt">' + esc(post.excerpt || "") + '</span>' +
            '</span>' +
            '<span class="journal-row__arrow" aria-hidden="true">→</span>' +
          '</a>';
        }).join("");
      }
    }

    var faqWrap = $("[data-faq]");
    if (faqWrap && (D.faqs || []).length) {
      faqWrap.innerHTML = '<div data-accordion class="faq-acc">' + D.faqs.map(function (item, i) {
        var open = i === 0;
        return '<div class="acc-item' + (open ? " is-open" : "") + '">' +
          '<h3 class="acc-item__heading">' +
            '<button class="acc-trigger" type="button" id="faq-trigger-' + i + '" aria-controls="faq-panel-' + i + '" aria-expanded="' + open + '">' +
              '<span class="acc-index">' + String(i + 1).padStart(2, "0") + '</span>' +
              '<span class="acc-label">' + esc(item.question) + '</span>' +
              '<span class="acc-icon" aria-hidden="true"></span>' +
            '</button>' +
          '</h3>' +
          '<div class="acc-panel" id="faq-panel-' + i + '" role="region" aria-labelledby="faq-trigger-' + i + '">' +
            '<div class="acc-panel__inner"><p>' + esc(item.answer) + '</p></div>' +
          '</div>' +
        '</div>';
      }).join("") + '</div>';
    }

    initTestimonials();
  }

  function initTestimonials() {
    var wrap = $("[data-testimonials]");
    if (!wrap || !(D.testimonials || []).length) return;
    var items = D.testimonials;
    var index = 0;
    var dots = $(".voices__dots");
    var quote = $(".voices__quote");
    var author = $(".voices__author");
    var ratingWrap = $("[data-voice-rating]");
    if (!quote || !author) return;

    function pots(rating) {
      var value = Math.max(0, Math.min(5, Number(rating) || 0));
      if (!value) return "";
      return [1, 2, 3, 4, 5].map(function (n) {
        return '<span class="rating-mini' + (n <= value ? " is-on" : "") + '"><svg viewBox="0 0 20 24" aria-hidden="true"><rect x="5" y="1" width="10" height="3" rx="1"/><path d="M4 6h12v13a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"/></svg></span>';
      }).join("");
    }

    function render() {
      var item = items[index];
      quote.textContent = "« " + item.quote + " »";
      author.innerHTML = esc(item.author || "") + (item.city ? ' <span>' + esc(item.city) + '</span>' : "");
      if (ratingWrap) {
        ratingWrap.innerHTML = pots(item.rating);
        if (item.rating) {
          ratingWrap.setAttribute("role", "img");
          ratingWrap.setAttribute("aria-label", "Note : " + item.rating + " pot(s) sur 5");
        } else {
          ratingWrap.removeAttribute("role");
          ratingWrap.removeAttribute("aria-label");
        }
      }
      if (dots) {
        dots.innerHTML = items.map(function (_, i) {
          return '<button type="button" class="' + (i === index ? "is-active" : "") + '" data-voice="' + i + '" aria-label="Avis ' + (i + 1) + '"></button>';
        }).join("");
      }
    }
    render();
    if (dots) {
      dots.addEventListener("click", function (event) {
        var btn = event.target.closest("[data-voice]");
        if (!btn) return;
        index = Number(btn.getAttribute("data-voice")) || 0;
        render();
      });
    }
  }

  /* ----------------------------------------------------------- Catalogue */
  function emptyCatalogue() {
    return '<div class="empty-state">' +
      '<figure class="empty-state__media"><img src="assets/images/jars-table.jpg" alt="Pots de confiture aux étiquettes manuscrites sur un linge clair" loading="lazy"></figure>' +
      '<div class="empty-state__content">' +
        '<span class="tag">Catalogue</span>' +
        '<h2 class="empty-state__title">Le catalogue se prépare</h2>' +
        '<p>Les pots de La Ferme Savoyarde seront publiés ici au fur et à mesure de leur mise en ligne depuis l\'ERP de La Ferme Savoyarde. Chaque fiche présentera le nom du pot, sa photographie, sa description, ses ingrédients, sa contenance, son prix s\'il est renseigné et sa disponibilité.</p>' +
        '<p class="empty-state__note">Aucun produit publié pour le moment</p>' +
        '<a class="button button--outline" href="contact.html">M\'écrire' + arrowButton() + '</a>' +
      '</div>' +
    '</div>';
  }

  function productCard(product) {
    var price = priceLabel(product);
    var href = productHref(product);
    var types = productTypes(product);
    var seasonal = types.indexOf("saisons") !== -1;
    var gift = types.indexOf("fete") !== -1;
    return '<article class="product-card' + (seasonal ? " is-seasonal" : "") + (gift ? " is-gift" : "") + '">' +
      '<a class="product-card__media" href="' + esc(href) + '" tabindex="-1" aria-hidden="true">' +
        productVisual(product) +
        (product.badge ? '<span class="tag product-card__badge">' + esc(product.badge) + '</span>' : '') +
      '</a>' +
      '<div class="product-card__body">' +
        '<div class="product-card__meta"><span>' + esc(product.line || categoryName(product.category) || "Confiture") + (product.weight ? " · " + esc(product.weight) : "") + '</span>' + (price ? '<span class="product-card__price">' + esc(price) + '</span>' : '') + '</div>' +
        '<h3 class="product-card__title"><a href="' + esc(href) + '">' + esc(product.name) + '</a></h3>' +
        (product.description ? '<p class="product-card__desc">' + esc(product.description) + '</p>' : '') +
        '<div class="product-card__foot">' +
          '<button class="product-card__btn" type="button" data-add-product="' + esc(product.id) + '">Ajouter <i aria-hidden="true">+</i></button>' +
          '<a class="product-card__avail" href="' + esc(href) + '">Voir la fiche</a>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  /* ------------------------------------------------- Types du catalogue
     Les rubriques vivantes viennent du serveur ; ce tableau reste le secours
     si l'API est indisponible ou ouverte en fichier local. */
  var FALLBACK_TYPES = [
    { id: "all", label: "Tout voir" },
    { id: "fruits-jaunes", label: "Fruits jaunes" },
    { id: "fruits-rouges", label: "Fruits rouges" },
    { id: "gelees", label: "Gelées" },
    { id: "agrumes", label: "Agrumes" },
    { id: "speciaux", label: "Spéciaux" },
    { id: "fete", label: "Fête" },
    { id: "coffrets", label: "Coffrets" }
  ];
  function catalogueTypes() {
    var sections = (D.sections || []).filter(function (section) { return section.active !== false; }).slice()
      .sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); });
    if (!sections.length) return FALLBACK_TYPES;
    return [{ id: "all", label: "Tout voir" }].concat(sections.map(function (section) {
      return { id: section.id, label: section.name, automatic: Boolean(section.automatic) };
    }));
  }
  /* Anciens liens de catégories conservés. */
  var TYPE_ALIASES = { saison: "saisons" };

  function normalize(value) {
    return (value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }
  function productTypes(product) {
    if (Array.isArray(product.sectionIds) && product.sectionIds.length) return product.sectionIds;
    if (Array.isArray(product.types) && product.types.length) return product.types;
    var types = [];
    var line = product.line || "";
    var n = normalize(product.name);
    if (line === "Fruits jaunes") types.push("fruits-jaunes");
    else if (line === "Fruits rouges") types.push("fruits-rouges");
    else if (line === "Gelées") types.push("gelees");
    else if (line === "Agrumes") types.push("agrumes");
    else if (line === "Nouveautés & séries limitées" || line === "Plateau de fromage") types.push("speciaux");
    else if (line === "Pots 230 g" || line === "Pots 850 g") {
      if (/(sapin|edelweiss|genepi|pissenlit)/.test(n)) types.push("gelees");
      else types.push("fruits-rouges");
    }
    if (line === "Trio") types.push("coffrets");
    if (/(mojito|spritz|pina|trio)/.test(n) || product.weight === "850 g") types.push("fete");
    if (!types.length) types.push("speciaux");
    return types;
  }
  function typeLabel(id) {
    var type = catalogueTypes().find(function (t) { return t.id === id; });
    return type ? type.label : id;
  }

  function initCataloguePage() {
    var grid = $("[data-catalogue]");
    if (!grid) return;
    var filters = $("[data-filters]");
    var count = $("[data-count]");
    var searchInput = $("[data-catalogue-search]");
    var query = "";
    var products = (D.products || []).filter(function (p) { return p.published !== false; });
    var types = catalogueTypes();
    var active = (location.hash || "").replace("#", "") || "all";
    active = TYPE_ALIASES[active] || active;
    if (!types.some(function (t) { return t.id === active; })) active = "all";

    function countFor(id) {
      var type = types.find(function (t) { return t.id === id; });
      if (id === "all" || (type && type.automatic)) return products.length;
      return products.filter(function (p) { return productTypes(p).indexOf(id) !== -1; }).length;
    }
    function chip(type) {
      return '<button type="button" class="filter-chip' + (active === type.id ? " is-active" : "") + '" data-filter="' + esc(type.id) + '" aria-pressed="' + (active === type.id) + '">' + esc(type.label) + ' <span class="filter-chip__count">' + countFor(type.id) + '</span></button>';
    }
    function renderFilters() {
      if (!filters) return;
      filters.innerHTML = types.map(chip).join("");
    }
    function renderGrid() {
      var q = query.trim().toLowerCase();
      var activeType = types.find(function (t) { return t.id === active; });
      var list = active === "all" || (activeType && activeType.automatic)
        ? products
        : products.filter(function (p) { return productTypes(p).indexOf(active) !== -1; });
      if (q) list = list.filter(function (p) { return [p.name, p.line, p.category, p.weight].join(" ").toLowerCase().indexOf(q) !== -1; });
      if (count) count.textContent = list.length + (list.length === 1 ? " pot publié" : " pots publiés");
      if (!products.length) { grid.innerHTML = emptyCatalogue(); return; }
      if (!list.length) {
        grid.innerHTML = '<div class="empty-state empty-state--filter">' +
          '<figure class="empty-state__media"><img src="assets/images/apricots.jpg" alt="Abricots frais" loading="lazy"></figure>' +
          '<div class="empty-state__content">' +
            '<span class="tag">Recherche</span>' +
            '<h2 class="empty-state__title">' + (q ? 'Aucun pot ne correspond à « ' + esc(q) + ' »' : 'Aucun pot dans cette sélection') + '</h2>' +
            '<p>' + (q ? 'Essayez un autre fruit ou un autre mot-clé.' : 'Cette catégorie sera complétée au fil des pots publiés.') + '</p>' +
            '<button class="button button--outline" type="button" data-reset-filter="">Voir toutes les confitures<span class="button__icon" aria-hidden="true">→</span></button>' +
          '</div>' +
        '</div>';
        return;
      }
      grid.innerHTML = '<div class="product-grid">' + list.map(productCard).join("") + '</div>';
    }
    function setActive(next, push) {
      active = next;
      var hash = active === "all" ? location.pathname : "#" + active;
      if (push && history.replaceState) history.replaceState(null, "", hash);
      renderFilters();
      renderGrid();
    }
    renderFilters();
    renderGrid();
    if (filters) {
      filters.addEventListener("click", function (event) {
        var btn = event.target.closest("[data-filter]");
        if (!btn) return;
        setActive(btn.getAttribute("data-filter") || "all", true);
      });
    }
    if (searchInput) {
      searchInput.addEventListener("input", function () { query = searchInput.value; renderGrid(); });
    }
    grid.addEventListener("click", function (event) {
      if (event.target.closest("[data-reset-filter]")) {
        if (searchInput) { searchInput.value = ""; query = ""; }
        setActive("all", true);
      }
    });
    window.addEventListener("hashchange", function () {
      var next = (location.hash || "").replace("#", "") || "all";
      next = TYPE_ALIASES[next] || next;
      if (types.some(function (t) { return t.id === next; })) setActive(next, false);
    });
  }

  /* ------------------------------------------------------- Fiche produit */
  function paragraphs(text) {
    return String(text || "").split(/\r?\n+/).map(function (line) { return line.trim(); }).filter(Boolean)
      .map(function (line) { return "<p>" + esc(line) + "</p>"; }).join("");
  }

  var NUTRITION_LABELS = [
    ["energyKcal", "Énergie", "kcal"],
    ["fat", "Matières grasses", "g"],
    ["saturatedFat", "dont acides gras saturés", "g"],
    ["carbohydrates", "Glucides", "g"],
    ["sugars", "dont sucres", "g"],
    ["protein", "Protéines", "g"],
    ["salt", "Sel", "g"]
  ];

  function initProductPage() {
    var root = $("[data-product-detail]");
    if (!root) return;
    var slug = new URLSearchParams(location.search).get("slug") || "";
    var product = (D.products || []).find(function (p) { return p.published !== false && (p.slug === slug || p.id === slug); });

    if (!product) {
      root.innerHTML = '<div class="empty-state">' +
        '<figure class="empty-state__media"><img src="assets/images/categorie-confitures.jpg" alt="Pots de confiture empilés" loading="lazy"></figure>' +
        '<div class="empty-state__content">' +
          '<span class="tag">Fiche produit</span>' +
          '<h2 class="empty-state__title">Ce pot n\'est pas disponible</h2>' +
          '<p>La fiche demandée n\'existe pas ou n\'est pas encore publiée. Le catalogue en ligne est mis à jour depuis l\'espace privé de La Ferme Savoyarde.</p>' +
          '<a class="button button--outline" href="confitures.html">Voir nos confitures' + arrowButton() + '</a>' +
        '</div>' +
      '</div>';
      return;
    }

    doc.title = product.name + " - La Ferme Savoyarde";
    var meta = doc.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", (product.description || product.longDescription || product.name).slice(0, 160));

    var gallery = [];
    [product.image].concat(product.gallery || []).filter(Boolean).forEach(function (src) {
      if (gallery.indexOf(src) === -1) gallery.push(src);
    });
    var mainImage = gallery[0] || null;
    var price = priceLabel(product);
    var ingredients = Array.isArray(product.ingredients) ? product.ingredients : [];
    var allergens = Array.isArray(product.allergens) ? product.allergens : [];
    var nutrition = product.nutrition && typeof product.nutrition === "object" ? product.nutrition : {};
    var nutritionRows = NUTRITION_LABELS.filter(function (item) { return typeof nutrition[item[0]] === "number"; });
    var typeLabels = productTypes(product).map(typeLabel).join(", ");
    var hasSections = Array.isArray(D.sections) && D.sections.length > 0;
    var advice = [
      ["Dégustation", product.tastingAdvice],
      ["Accompagnement", product.pairingAdvice],
      ["Conservation", product.storageAdvice],
      ["Après ouverture", product.afterOpeningAdvice]
    ].filter(function (item) { return item[1]; });
    var hasComposition = ingredients.length || allergens.length || nutritionRows.length;
    var format = [product.weight, product.unit].filter(Boolean).join(" · ");

    root.innerHTML = '<div class="product-detail__grid">' +
      '<div class="product-detail__gallery">' +
        '<figure class="product-detail__main">' +
          (mainImage ? '<img src="' + esc(mainImage) + '" alt="' + esc(product.name) + '" id="product-main-image">' : productVisual(product)) +
        '</figure>' +
        (gallery.length > 1 ? '<div class="product-detail__thumbs">' + gallery.slice(0, 6).map(function (src, i) {
          return '<button type="button" class="product-detail__thumb' + (i === 0 ? " is-active" : "") + '" data-thumb="' + esc(src) + '" aria-label="Voir la photo ' + (i + 1) + '"><img src="' + esc(src) + '" alt="" loading="lazy"></button>';
        }).join("") + '</div>' : '') +
      '</div>' +
      '<div class="product-detail__info">' +
        '<div class="product-detail__eyebrow"><span class="tag">' + esc(categoryName(product.category) || "Confiture") + '</span><span class="product-detail__avail">' + esc(availabilityLabel(product)) + '</span></div>' +
        '<h1 class="product-detail__title">' + esc(product.name) + '</h1>' +
        (price ? '<p class="product-detail__price">' + esc(price) + ' <span>Prix TTC indicatif' + (product.unit ? " · " + esc(product.unit) : "") + '</span></p>' : '') +
        (product.description ? '<p class="product-detail__desc">' + esc(product.description) + '</p>' : '') +
        '<div class="product-detail__actions">' +
          '<button class="button button--solid" type="button" data-add-product="' + esc(product.id) + '">Ajouter à ma demande' + arrowButton() + '</button>' +
          '<a class="button button--outline" href="confitures.html" data-sound-back>Retour au catalogue</a>' +
        '</div>' +
        '<dl class="product-detail__specs">' +
          (format ? '<div class="product-detail__spec"><dt>Poids net</dt><dd>' + esc(format) + '</dd></div>' : '') +
          '<div class="product-detail__spec"><dt>Référence</dt><dd>' + esc(product.reference || product.id) + '</dd></div>' +
          (typeLabels ? '<div class="product-detail__spec"><dt>' + (hasSections ? "Rubriques" : "Type") + '</dt><dd>' + esc(typeLabels) + '</dd></div>' : '') +
          (product.line ? '<div class="product-detail__spec"><dt>Gamme</dt><dd>' + esc(product.line) + '</dd></div>' : '') +
          '<div class="product-detail__spec"><dt>Disponibilité</dt><dd>' + esc(availabilityLabel(product)) + '</dd></div>' +
        '</dl>' +
        '<p class="product-detail__note"><span aria-hidden="true">✦</span>Une question sur ce pot ? Écrivez-moi, je vous réponds avec plaisir.</p>' +
      '</div>' +
    '</div>' +

    ((product.longDescription || hasComposition || advice.length) ?
      '<div class="product-detail__editorial">' +
        (product.longDescription ? '<section class="product-editorial__lead"><span class="tag">La fiche</span><h2 class="product-editorial__title">' + esc(product.name) + ', côté cuisine</h2><div class="product-editorial__text">' + paragraphs(product.longDescription) + '</div></section>' : '') +
        '<div class="product-editorial__grid">' +
          (hasComposition ? '<section class="product-panel" aria-labelledby="product-composition"><h2 class="product-panel__title" id="product-composition">Composition</h2>' +
            (ingredients.length ? '<div class="product-panel__block"><h3>Ingrédients</h3><ul class="product-chips">' + ingredients.map(function (item) { return '<li>' + esc(item) + '</li>'; }).join("") + '</ul></div>' : '') +
            (allergens.length ? '<div class="product-panel__block product-panel__block--allergens"><h3>Allergènes éventuels</h3><p>' + esc(allergens.join(", ")) + '</p></div>' : '') +
            (nutritionRows.length ? '<div class="product-panel__block"><h3>Valeurs nutritionnelles</h3><table class="nutrition-table"><caption>Valeurs moyennes pour 100 g</caption><tbody>' +
              nutritionRows.map(function (item) { return '<tr><th scope="row">' + esc(item[1]) + '</th><td>' + esc(nutrition[item[0]]) + ' ' + item[2] + '</td></tr>'; }).join("") +
            '</tbody></table></div>' : '') +
          '</section>' : '') +
          (advice.length ? '<section class="product-panel" aria-labelledby="product-advice"><h2 class="product-panel__title" id="product-advice">Conseils</h2>' +
            advice.map(function (item) { return '<div class="product-panel__block"><h3>' + esc(item[0]) + '</h3><p>' + esc(item[1]) + '</p></div>'; }).join("") +
          '</section>' : '') +
        '</div>' +
      '</div>' : "");

    var thumbs = $$("[data-thumb]", root);
    thumbs.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var figure = $(".product-detail__main", root);
        if (!figure) return;
        figure.innerHTML = '<img src="' + esc(btn.getAttribute("data-thumb")) + '" alt="' + esc(product.name) + '" id="product-main-image">';
        thumbs.forEach(function (other) { other.classList.toggle("is-active", other === btn); });
      });
    });
  }

  /* ---------------------------------------------------------------- Blog */
  function initBlogPage() {
    var grid = $("[data-blog-grid]");
    if (!grid) return;
    var featuredWrap = $("[data-blog-featured]");
    var filters = $("[data-blog-filters]");
    var posts = D.posts || [];
    var active = "all";
    var categories = (D.postCategories || []).slice();
    posts.forEach(function (p) { if (p.category && categories.indexOf(p.category) === -1) categories.push(p.category); });

    function chip(id, label) {
      return '<button type="button" class="filter-chip' + (active === id ? " is-active" : "") + '" data-blog-filter="' + esc(id) + '">' + esc(label) + '</button>';
    }
    function renderFilters() {
      if (!filters) return;
      filters.innerHTML = chip("all", "Tous les articles") + categories.map(function (c) { return chip(c, c); }).join("");
    }
    function renderFeatured() {
      if (!featuredWrap) return;
      var post = posts.find(function (p) { return p.featured; }) || posts[0];
      if (!post || active !== "all") { featuredWrap.innerHTML = ""; return; }
      var date = formatDate(postDate(post));
      featuredWrap.innerHTML = '<article class="blog-featured">' +
        '<a class="blog-featured__media" href="' + esc(postHref(post)) + '" tabindex="-1" aria-hidden="true"><img src="' + esc(post.image || "assets/images/blog-atelier.jpg") + '" alt=""></a>' +
        '<div class="blog-featured__body">' +
          '<span class="tag tag--dark">' + esc(post.category || "Journal") + (date ? " · " + esc(date) : "") + '</span>' +
          '<h2 class="blog-featured__title"><a href="' + esc(postHref(post)) + '">' + esc(post.title) + '</a></h2>' +
          '<p class="blog-featured__excerpt">' + esc(post.excerpt || "") + '</p>' +
          '<a class="button button--solid" href="' + esc(postHref(post)) + '">Lire l\'article' + arrowButton() + '</a>' +
        '</div>' +
      '</article>';
    }
    function renderGrid() {
      var list = active === "all" ? posts : posts.filter(function (p) { return p.category === active; });
      if (!list.length) {
        grid.innerHTML = '<p class="empty-note">Aucun article dans cette rubrique pour le moment.</p>';
        return;
      }
      grid.innerHTML = list.map(function (post) {
        var date = formatDate(postDate(post));
        return '<article class="post-card">' +
          '<a class="post-card__media" href="' + esc(postHref(post)) + '" tabindex="-1" aria-hidden="true"><img src="' + esc(post.image || "assets/images/blog-atelier.jpg") + '" alt="" loading="lazy"></a>' +
          '<p class="post-card__meta"><span>' + esc(post.category || "Journal") + '</span>' + (date ? " " + esc(date) : "") + '</p>' +
          '<h3 class="post-card__title"><a href="' + esc(postHref(post)) + '">' + esc(post.title) + '</a></h3>' +
          '<p class="post-card__excerpt">' + esc(post.excerpt || "") + '</p>' +
          '<a class="post-card__link" href="' + esc(postHref(post)) + '">Découvrir<span aria-hidden="true">→</span></a>' +
        '</article>';
      }).join("");
    }
    renderFilters();
    renderFeatured();
    renderGrid();
    if (filters) {
      filters.addEventListener("click", function (event) {
        var btn = event.target.closest("[data-blog-filter]");
        if (!btn) return;
        active = btn.getAttribute("data-blog-filter") || "all";
        renderFilters();
        renderFeatured();
        renderGrid();
      });
    }
  }

  /* ------------------------------------------------------------- Article */
  function initArticlePage() {
    var root = $("[data-article]");
    if (!root) return;
    var slug = new URLSearchParams(location.search).get("slug") || "";
    var post = (D.posts || []).find(function (p) { return p.slug === slug || p.id === slug; });

    if (!post) {
      root.innerHTML = '<div class="empty-state">' +
        '<figure class="empty-state__media"><img src="assets/images/blog-atelier.jpg" alt="Pots de confiture sur une étagère" loading="lazy"></figure>' +
        '<div class="empty-state__content">' +
          '<span class="tag">Journal</span>' +
          '<h1 class="empty-state__title">Cet article n\'est pas disponible</h1>' +
          '<p>Le texte demandé n\'existe pas ou n\'est pas encore publié.</p>' +
          '<a class="button button--outline" href="actualites.html">Retour aux actualités' + arrowButton() + '</a>' +
        '</div>' +
      '</div>';
      return;
    }

    doc.title = post.title + " - La Ferme Savoyarde";
    var date = formatDate(postDate(post));
    root.innerHTML =
      '<header class="article__head">' +
        '<span class="tag">' + esc(post.category || "Journal") + '</span>' +
        '<h1 class="article__title">' + esc(post.title) + '</h1>' +
        '<p class="article__meta">' + (date ? esc(date) + " · " : "") + '<span>Le journal de La Ferme Savoyarde</span></p>' +
      '</header>' +
      (post.image ? '<figure class="article__hero"><img src="' + esc(post.image) + '" alt="' + esc(post.imageAlt || "") + '"></figure>' : '') +
      '<div class="article__body">' + (post.body || []).map(function (block) {
        if (block.type === "h2") return "<h2>" + inlineMarkup(block.text) + "</h2>";
        if (block.type === "h3") return "<h3>" + inlineMarkup(block.text) + "</h3>";
        if (block.type === "quote") return "<blockquote>" + inlineMarkup(block.text) + "</blockquote>";
        if (block.type === "ul") return "<ul>" + (block.items || []).map(function (item) { return "<li>" + inlineMarkup(item) + "</li>"; }).join("") + "</ul>";
        if (block.type === "image") return block.src ? '<figure class="article__inline-image"><img src="' + esc(block.src) + '" alt="' + esc(block.alt || "") + '" loading="lazy"></figure>' : "";
        if (block.type === "link") {
          var href = safeHref(block.href);
          return href ? '<p class="article__link"><a href="' + esc(href) + '"' + (/^https?:/i.test(href) ? ' target="_blank" rel="noopener"' : "") + '>' + esc(block.text || href) + '</a></p>' : "";
        }
        return "<p>" + inlineMarkup(block.text) + "</p>";
      }).join("") + '</div>' +
      '<div class="article__back"><a class="button button--outline" href="actualites.html" data-sound-back>Toutes les actualités' + arrowButton() + '</a></div>';
  }

  /* --------------------------------------------------------------- Init */
  loadRemote().then(function () {
    initHome();
    initCataloguePage();
    initProductPage();
    initBlogPage();
    initArticlePage();
  });
})();
