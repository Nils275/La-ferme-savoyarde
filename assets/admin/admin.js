/* =========================================================================
   Interface de l'espace privé - La Ferme Savoyarde
   Aucune donnée sensible n'est stockée côté navigateur : la session est
   un cookie HttpOnly géré par le serveur.
   ========================================================================= */
(function () {
  "use strict";

  var root = document.querySelector("[data-admin-root]");
  if (!root) return;

  var state = { session: null, view: "dashboard", editing: null, imageData: null, galleryData: null, markets: null, marketSettings: null, editingMarket: null, marketImageData: null, reviews: null, posts: null, postCategories: null, editingPost: null, postImageData: null, postBlocks: null, events: null, activities: null, eventTab: "events", editingEvent: null, editingActivity: null, partners: null, editingPartner: null, sections: null, catalogueTab: "products", editingSection: null, ticker: null, stickers: null, tickerPriority: [], editingAnnouncement: null, chatbot: null, editingFaq: null, ads: null, editingAdPanel: null, editingAssignment: null, adSlotTarget: null, themes: null, editingTheme: null, overview: null, erpProducts: null };
  var ERP_PATHS = { products: "/api/public/admin/products", requests: "/api/public/admin/requests" };
  var VIEWS = { dashboard: "Tableau de bord", catalogue: "Mon catalogue", product: "Ajouter un produit", productEdit: "Modifier un produit", posts: "Actualités & Recettes", post: "Créer une actualité", postEdit: "Modifier une actualité", events: "Événements & activités", event: "Ajouter un événement", eventEdit: "Modifier un événement", activity: "Ajouter une activité", activityEdit: "Modifier une activité", partners: "Nos partenaires", partner: "Ajouter un partenaire", partnerEdit: "Modifier un partenaire", ticker: "Bandeau publicitaire", tickerAnnouncement: "Nouvelle annonce", tickerAnnouncementEdit: "Modifier l'annonce", ads: "Emplacements publicitaires", adPanel: "Créer un panneau", adPanelEdit: "Modifier le panneau", adAssignment: "Affecter un panneau", adAssignmentEdit: "Modifier l'affectation", themes: "Thèmes saisonniers", themeEdit: "Modifier le thème", markets: "Mes marchés", market: "Ajouter un marché", marketEdit: "Modifier un marché", reviews: "Avis clients", chatbot: "Assistant virtuel", requests: "Mes demandes clients", settings: "Paramètres" };
  var TICKER_CATEGORY_LABELS = { marches: "Marchés", produits: "Produits", actualites: "Actualités", evenements: "Événements", activites: "Activités", partenaires: "Partenaires", autre: "Autre" };
  var EVENT_STATE = { upcoming: "À venir", past: "Terminé", archived: "Archivé", draft: "Brouillon" };
  var PARTNER_CATEGORIES = { epicerie: "Épicerie", "station-montagne": "Station de montagne", "commerce-proximite": "Commerce de proximité", "boutique-regionale": "Boutique de produits régionaux", autre: "Autre" };
  var POST_STATUS = { published: "Publiée", draft: "Brouillon", scheduled: "Programmée", archived: "Archivée" };
  var POST_CATEGORIES = ["Actualité de la ferme", "Marché", "Nouveauté", "Coulisses de fabrication", "Événement", "Presse et médias", "Autre"];
  var MARKET_STATUS = { scheduled: "Programmé", cancelled: "Annulé", done: "Terminé", archived: "Archivé" };
  var AVAILABILITY = { available: "Disponible", made_to_order: "Sur commande", out_of_stock: "Épuisé", unknown: "À confirmer" };

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function money(value) {
    return typeof value === "number" ? new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(value) : "";
  }
  function slugFromText(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  }
  function isoToLocalInput(value) {
    if (!value) return "";
    var date = new Date(value);
    if (isNaN(date.getTime())) return "";
    var parts = {};
    new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(date).forEach(function (part) { parts[part.type] = part.value; });
    return parts.year + "-" + parts.month + "-" + parts.day + "T" + parts.hour + ":" + parts.minute;
  }
  function marketDate(date) {
    if (!date) return "";
    var d = new Date(date + "T12:00:00Z");
    if (isNaN(d.getTime())) return date;
    var label = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
    return label.charAt(0).toUpperCase() + label.slice(1);
  }
  function marketTime(time) {
    if (!time) return "";
    var parts = String(time).split(":");
    return String(Number(parts[0])) + " h" + (parts[1] && parts[1] !== "00" ? " " + parts[1] : "");
  }
  function marketHours(market) {
    var start = marketTime(market.startTime);
    var end = marketTime(market.endTime);
    if (start && end) return start + " – " + end;
    return start || end || "";
  }
  function products() { return (window.LFS_DATA && window.LFS_DATA.products) || []; }

  async function api(path, options) {
    options = options || {};
    var headers = Object.assign({}, options.headers || {});
    if (options.body) headers["Content-Type"] = "application/json";
    if (state.session && state.session.csrfToken && options.method && options.method !== "GET") headers["X-CSRF-Token"] = state.session.csrfToken;
    var response = await fetch("/api/admin" + path, Object.assign({ credentials: "same-origin", headers: headers }, options));
    var data = null;
    try { data = await response.json(); } catch (e) {}
    if (!response.ok) {
      if (response.status === 401 && path !== "/login") { state.session = null; renderLogin("Votre session a expiré. Reconnectez-vous."); }
      var error = new Error((data && data.message) || "Erreur " + response.status);
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data || {};
  }

  function toast(message) {
    var el = document.querySelector(".admin-toast");
    if (!el) { el = document.createElement("div"); el.className = "admin-toast"; document.body.appendChild(el); }
    el.textContent = message;
    el.classList.add("is-visible");
    clearTimeout(el._timer);
    el._timer = setTimeout(function () { el.classList.remove("is-visible"); }, 3200);
  }

  /* ------------------------------------------------------------- Démarrage */
  async function init() {
    var params = new URLSearchParams(location.search);
    if (params.get("reset")) return renderReset(params.get("reset"));
    try {
      var session = await api("/session");
      if (session.authenticated) { state.session = session; renderApp(); }
      else renderLogin();
    } catch (error) { renderLogin(error.message); }
  }

  /* -------------------------------------------------------------- Connexion */
  function authLayout(inner, asideScript) {
    return '<div class="login-shell">' +
      '<aside class="login-aside">' +
        '<div class="login-aside__brand"><span class="login-aside__top">La Ferme</span><span class="login-aside__name">Savoyarde</span></div>' +
        '<p class="login-aside__script">' + asideScript + '</p>' +
        '<p class="login-aside__note">Espace privé réservé à l\'administration du site et du catalogue. Chaque accès est contrôlé côté serveur.</p>' +
      '</aside>' +
      '<div class="login-panel"><div class="login-card">' + inner + '</div></div>' +
    '</div>';
  }

  function renderLogin(message) {
    document.title = "Connexion - Espace privé La Ferme Savoyarde";
    root.innerHTML = authLayout(
      '<p class="login-card__eyebrow">Espace privé</p>' +
      '<h1 class="login-title">Connexion</h1>' +
      '<p class="login-sub">Accédez à votre tableau de bord, à votre catalogue et à vos demandes clients.</p>' +
      (message ? '<p class="admin-notice admin-notice--error" role="alert">' + esc(message) + '</p>' : '') +
      '<form class="login-form" data-login-form novalidate>' +
        '<div class="admin-field"><label for="login-email">Adresse e-mail</label><input id="login-email" name="email" type="email" autocomplete="username" required></div>' +
        '<div class="admin-field"><label for="login-password">Mot de passe</label><input id="login-password" name="password" type="password" autocomplete="current-password" required></div>' +
        '<p class="admin-error" data-login-error></p>' +
        '<button class="admin-btn admin-btn--solid" type="submit" data-login-submit><span>Se connecter</span></button>' +
      '</form>' +
      '<div class="login-links"><a href="#" data-forgot>Mot de passe oublié ?</a><span>Accès réservé</span></div>' +
      '<p class="login-legal">Aucun lien vers cet espace n\'est publié sur le site. Les tentatives de connexion sont limitées et journalisées.</p>',
      "l'espace de Vanessa"
    );
    var form = root.querySelector("[data-login-form]");
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      var btn = form.querySelector("[data-login-submit]");
      btn.disabled = true;
      btn.innerHTML = '<span class="admin-btn__spinner"></span> Connexion…';
      try {
        var data = await api("/login", { method: "POST", body: JSON.stringify({ email: form.email.value.trim(), password: form.password.value }) });
        state.session = { csrfToken: data.csrfToken, user: data.user };
        renderApp();
      } catch (error) {
        form.querySelector("[data-login-error]").textContent = error.message;
        btn.disabled = false;
        btn.innerHTML = "<span>Se connecter</span>";
      }
    });
    root.querySelector("[data-forgot]").addEventListener("click", function (event) { event.preventDefault(); renderForgot(); });
  }

  function renderForgot() {
    root.innerHTML = authLayout(
      '<p class="login-card__eyebrow">Espace privé</p>' +
      '<h1 class="login-title">Mot de passe oublié</h1>' +
      '<p class="login-sub">Indiquez l\'adresse e-mail du compte : un lien de réinitialisation valable 30 minutes sera envoyé si le compte existe.</p>' +
      '<form class="login-form" data-forgot-form novalidate>' +
        '<div class="admin-field"><label for="forgot-email">Adresse e-mail</label><input id="forgot-email" name="email" type="email" autocomplete="username" required></div>' +
        '<p class="admin-error" data-forgot-error></p>' +
        '<p class="admin-notice admin-notice--success" data-forgot-ok hidden></p>' +
        '<button class="admin-btn admin-btn--solid" type="submit"><span>Recevoir le lien</span></button>' +
      '</form>' +
      '<div class="login-links"><a href="#" data-back>Retour à la connexion</a></div>',
      "un petit coup de pouce ?"
    );
    root.querySelector("[data-back]").addEventListener("click", function (event) { event.preventDefault(); renderLogin(); });
    var form = root.querySelector("[data-forgot-form]");
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      var error = form.querySelector("[data-forgot-error]");
      var ok = form.querySelector("[data-forgot-ok]");
      error.textContent = ""; ok.hidden = true;
      try {
        var data = await api("/password/forgot", { method: "POST", body: JSON.stringify({ email: form.email.value.trim() }) });
        ok.textContent = data.message || "Si un compte existe pour cette adresse, un e-mail a été envoyé.";
        ok.hidden = false;
      } catch (err) { error.textContent = err.message; }
    });
  }

  function renderReset(token) {
    root.innerHTML = authLayout(
      '<p class="login-card__eyebrow">Espace privé</p>' +
      '<h1 class="login-title">Nouveau mot de passe</h1>' +
      '<p class="login-sub">Choisissez un mot de passe robuste (12 caractères minimum, plusieurs types de caractères).</p>' +
      '<form class="login-form" data-reset-form novalidate>' +
        '<div class="admin-field"><label for="reset-password">Nouveau mot de passe</label><input id="reset-password" name="password" type="password" autocomplete="new-password" required></div>' +
        '<div class="admin-field"><label for="reset-confirm">Confirmation</label><input id="reset-confirm" name="confirm" type="password" autocomplete="new-password" required></div>' +
        '<p class="admin-error" data-reset-error></p>' +
        '<button class="admin-btn admin-btn--solid" type="submit"><span>Valider</span></button>' +
      '</form>' +
      '<div class="login-links"><a href="#" data-back>Retour à la connexion</a></div>',
      "un nouveau départ"
    );
    root.querySelector("[data-back]").addEventListener("click", function (event) { event.preventDefault(); history.replaceState(null, "", "/admin"); renderLogin(); });
    var form = root.querySelector("[data-reset-form]");
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      var error = form.querySelector("[data-reset-error]");
      if (form.password.value !== form.confirm.value) { error.textContent = "Les mots de passe ne correspondent pas."; return; }
      try {
        await api("/password/reset", { method: "POST", body: JSON.stringify({ token: token, password: form.password.value }) });
        history.replaceState(null, "", "/admin");
        renderLogin("Mot de passe mis à jour. Vous pouvez vous connecter.");
      } catch (err) { error.textContent = err.message; }
    });
  }

  /* ------------------------------------------------------------ Application */
  function navItem(view, icon, label) {
    var active = state.view === view || (view === "catalogue" && state.view === "productEdit") || (view === "markets" && state.view === "marketEdit") || (view === "posts" && state.view === "postEdit") || (view === "events" && (state.view === "eventEdit" || state.view === "activityEdit")) || (view === "partners" && state.view === "partnerEdit") || (view === "ticker" && state.view === "tickerAnnouncementEdit") || (view === "ads" && (state.view === "adPanelEdit" || state.view === "adAssignmentEdit")) || (view === "themes" && state.view === "themeEdit");
    return '<button class="app-nav__link' + (active ? " is-active" : "") + '" type="button" data-nav="' + view + '"><span aria-hidden="true">' + icon + '</span>' + esc(label) + '</button>';
  }

  function renderApp() {
    var user = state.session.user || {};
    root.innerHTML = '<div class="app-shell">' +
      '<aside class="app-sidebar">' +
        '<div class="app-brand"><span class="app-brand__top">La Ferme</span><span class="app-brand__name">Savoyarde</span><span class="app-brand__sub">Espace privé</span></div>' +
        '<nav class="app-nav" aria-label="Navigation privée">' +
          navItem("dashboard", "◈", "Tableau de bord") +
          navItem("catalogue", "▤", "Mon catalogue") +
          navItem("product", "＋", "Ajouter un produit") +
          navItem("posts", "✎", "Actualités & Recettes") +
          navItem("events", "❖", "Événements & activités") +
          navItem("partners", "◇", "Nos partenaires") +
          navItem("ticker", "≋", "Bandeau publicitaire") +
          navItem("ads", "▦", "Emplacements publicitaires") +
          navItem("themes", "❉", "Thèmes saisonniers") +
          navItem("markets", "◉", "Mes marchés") +
          navItem("reviews", "✧", "Avis clients") +
          navItem("chatbot", "◌", "Assistant virtuel") +
          navItem("requests", "✉", "Mes demandes clients") +
          navItem("settings", "⚙", "Paramètres") +
        '</nav>' +
        '<div class="app-sidebar__foot"><span>' + esc(user.email || "") + '</span><button type="button" data-logout>Déconnexion</button><span>Espace privé · LFS</span></div>' +
      '</aside>' +
      '<div class="app-main">' +
        '<header class="app-topbar"><div><p class="app-topbar__crumb">Espace privé</p><h1 class="app-topbar__title" data-page-title></h1></div>' +
          '<div class="app-user"><strong>' + esc(user.name || user.email || "Administration") + '</strong><span>Administration</span><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-logout>Déconnexion</button></div>' +
        '</header>' +
        '<div class="app-content" id="admin-main" data-view></div>' +
      '</div>' +
    '</div>';

    root.onclick = function (event) {
      var nav = event.target.closest("[data-nav]");
      if (nav) { state.view = nav.getAttribute("data-nav"); state.editing = null; state.imageData = null; state.galleryData = null; state.editingMarket = null; state.marketImageData = null; state.editingEvent = null; state.editingActivity = null; state.editingPartner = null; state.editingAnnouncement = null; state.editingAdPanel = null; state.editingAssignment = null; state.editingTheme = null; renderApp(); return; }
      if (event.target.closest("[data-logout]")) logout();
    };
    renderView();
  }

  function renderView() {
    var el = root.querySelector("[data-view]");
    if (!el) return;
    var title = root.querySelector("[data-page-title]");
    if (title) title.textContent = VIEWS[state.view] || "Espace privé";
    if (state.view === "dashboard") viewDashboard(el);
    else if (state.view === "catalogue") viewCatalogue(el);
    else if (state.view === "product" || state.view === "productEdit") viewProductForm(el);
    else if (state.view === "posts") viewPosts(el);
    else if (state.view === "post" || state.view === "postEdit") viewPostForm(el);
    else if (state.view === "events") viewEventsAdmin(el);
    else if (state.view === "event" || state.view === "eventEdit") viewEventForm(el);
    else if (state.view === "activity" || state.view === "activityEdit") viewActivityForm(el);
    else if (state.view === "partners") viewPartners(el);
    else if (state.view === "partner" || state.view === "partnerEdit") viewPartnerForm(el);
    else if (state.view === "ticker") viewTicker(el);
    else if (state.view === "tickerAnnouncement" || state.view === "tickerAnnouncementEdit") viewTickerAnnouncementForm(el);
    else if (state.view === "ads") viewAds(el);
    else if (state.view === "adPanel" || state.view === "adPanelEdit") viewAdPanelForm(el);
    else if (state.view === "adAssignment" || state.view === "adAssignmentEdit") viewAdAssignmentForm(el);
    else if (state.view === "themes") viewThemes(el);
    else if (state.view === "themeEdit") viewThemeForm(el);
    else if (state.view === "markets") viewMarkets(el);
    else if (state.view === "market" || state.view === "marketEdit") viewMarketForm(el);
    else if (state.view === "reviews") viewReviews(el);
    else if (state.view === "chatbot") viewChatbot(el);
    else if (state.view === "requests") viewRequests(el);
    else if (state.view === "settings") viewSettings(el);
  }

  async function logout() {
    try { await api("/logout", { method: "POST" }); } catch (e) {}
    state.session = null;
    renderLogin();
  }

  /* ----------------------------------------------------------- Tableau de bord */
  async function viewDashboard(el) {
    el.innerHTML = '<div class="panel"><p class="admin-hint">Chargement…</p></div>';
    try { state.overview = await api("/overview"); } catch (e) { state.overview = null; }
    var catalogueCount = products().length;
    try { var cat = await api("/products"); catalogueCount = (cat.data || []).length; } catch (e) {}
    var marketCount = 0;
    var nextMarket = null;
    try {
      var mk = await api("/markets");
      var marketList = (mk.data && mk.data.markets) || [];
      marketCount = marketList.length;
      nextMarket = marketList.filter(function (m) { return m.status === "scheduled" && !m.isPast; }).sort(function (a, b) {
        return String(a.date + "T" + (a.startTime || "00:00")).localeCompare(String(b.date + "T" + (b.startTime || "00:00")));
      })[0] || null;
    } catch (e) {}
    var o = state.overview || {};
    el.innerHTML =
      '<div class="banner banner--info"><span class="banner__icon" aria-hidden="true">✦</span><span>Bienvenue dans votre espace privé. Il n\'apparaît nulle part sur le site public et chaque action est vérifiée côté serveur.</span></div>' +
      '<div class="stat-grid stat-grid--4">' +
        '<div class="stat-card"><span class="stat-card__label">Catalogue du site</span><span class="stat-card__value">' + catalogueCount + '</span><span class="stat-card__note">pots enregistrés (tous statuts)</span></div>' +
        '<div class="stat-card"><span class="stat-card__label">Marchés</span><span class="stat-card__value">' + marketCount + '</span><span class="stat-card__note">' + (nextMarket ? "prochain : " + esc(nextMarket.name) + " · " + esc(marketDate(nextMarket.date)) : "aucun marché à venir") + '</span></div>' +
        '<div class="stat-card"><span class="stat-card__label">Demandes clients</span><span class="stat-card__value" style="font-size:20px">' + (o.erpConfigured ? 'ERP connecté' : 'À connecter') + '</span><span class="stat-card__note">module « Demandes entrantes »</span></div>' +
        '<div class="stat-card"><span class="stat-card__label">Notifications e-mail</span><span class="stat-card__value" style="font-size:20px">' + (o.emailConfigured ? 'Actives' : 'À configurer') + '</span><span class="stat-card__note">réinitialisation et demandes</span></div>' +
      '</div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Que souhaitez-vous faire ?</h2><p class="panel__sub">Les modifications de produits et de marchés sont enregistrées sur le serveur du site, immédiatement visibles après publication.</p></div></div>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="button" data-quick="product">Ajouter un produit</button><button class="admin-btn" type="button" data-quick="catalogue">Voir mon catalogue</button><button class="admin-btn" type="button" data-quick="posts">Actualités & Recettes</button><button class="admin-btn" type="button" data-quick="markets">Mes marchés</button><button class="admin-btn" type="button" data-quick="reviews">Avis clients</button><button class="admin-btn" type="button" data-quick="requests">Mes demandes clients</button></div>' +
      '</div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Accès et sécurité</h2><p class="panel__sub">Session de 12 heures, cookie HttpOnly, protection CSRF et limitation des tentatives de connexion.</p></div><span class="erp-badge ' + (o.erpConfigured ? "is-on" : "is-off") + '">ERP demandes ' + (o.erpConfigured ? "configuré" : "non configuré") + '</span></div>' +
        '<p class="admin-hint">Compte : ' + esc((o.user && o.user.email) || (state.session.user && state.session.user.email) || "") + ' · ' + (o.accounts || 1) + ' compte(s) administrateur.</p>' +
      '</div>';
    el.querySelectorAll("[data-quick]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var target = btn.getAttribute("data-quick");
        state.view = target === "product" ? "product" : target;
        renderApp();
      });
    });
  }

  /* --------------------------------------------------------------- Catalogue */
  async function viewCatalogue(el) {
    if (state.catalogueTab === "sections") return viewSections(el);
    el.innerHTML = '<div class="panel"><p class="admin-hint">Chargement du catalogue…</p></div>';
    var all = [];
    var loadError = "";
    try { var data = await api("/products"); all = Array.isArray(data.data) ? data.data : []; }
    catch (error) { loadError = error.message; }
    el.innerHTML =
      (loadError ? '<div class="banner banner--warn"><span class="banner__icon" aria-hidden="true">◉</span><span><strong>Le catalogue n\'a pas pu être chargé.</strong> ' + esc(loadError) + '</span></div>' : '') +
      '<div class="admin-filters"><button type="button" class="admin-filter is-active" data-catalogue-tab="products">Produits</button><button type="button" class="admin-filter" data-catalogue-tab="sections">Rubriques</button></div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">' + all.length + ' pots au catalogue</h2><p class="panel__sub">Les modifications sont enregistrées dans le catalogue du site.</p></div><div class="admin-actions"><button class="admin-btn admin-btn--ghost" type="button" data-bulk-toggle>Changer tous les prix</button><button class="admin-btn admin-btn--solid" type="button" data-new-product>Ajouter un produit</button></div></div>' +
        '<form class="admin-form" data-bulk-form hidden novalidate>' +
          '<div><h3 class="panel__title">Changer les prix de tous les produits</h3><p class="panel__sub">Choisissez une modification, vérifiez l’aperçu, puis appliquez. Les produits archivés — et ceux sans prix — ne sont pas modifiés.</p></div>' +
          '<div class="admin-grid admin-grid--2">' +
            '<div class="admin-field"><label for="bulk-mode">Modification</label><select id="bulk-mode" name="mode"><option value="add">Augmenter / baisser de (€)</option><option value="percent">Augmenter / baisser de (%)</option><option value="set">Fixer le même prix pour tous (€)</option></select></div>' +
            '<div class="admin-field"><label for="bulk-amount">Montant</label><input id="bulk-amount" name="amount" type="number" step="0.01" placeholder="Ex. 0,50 ou 10"><p class="admin-hint">Pour baisser les prix : entrez un montant négatif, ex. -0,50.</p></div>' +
            '<div class="admin-field"><label for="bulk-scope">Produits concernés</label><select id="bulk-scope" name="scope"><option value="all-active">Tous les produits non archivés</option><option value="published">Produits publiés uniquement</option></select></div>' +
            '<div class="admin-field"><label class="admin-checkbox" for="bulk-round"><input id="bulk-round" name="roundHalf" type="checkbox"> Arrondir au demi-euro (0,50 €)</label></div>' +
          '</div>' +
          '<div class="admin-notice" data-bulk-preview>Renseignez un montant pour voir l’aperçu.</div>' +
          '<p class="admin-error" data-bulk-error></p>' +
          '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="submit" data-bulk-submit>Appliquer à tous les produits</button><button class="admin-btn admin-btn--ghost" type="button" data-bulk-cancel>Annuler</button></div>' +
        '</form>' +
        '<div class="admin-field"><label for="catalogue-search" class="admin-hint">Rechercher</label><input class="admin-input" id="catalogue-search" type="search" placeholder="Nom, gamme, catégorie…"></div>' +
        '<div class="admin-table" data-catalogue-table></div>' +
      '</div>';

    var STATUS = { published: "Publié", draft: "Brouillon", archived: "Archivé" };
    function rows(query) {
      var q = String(query || "").toLowerCase();
      var list = all.filter(function (p) { return !q || [p.name, p.line, p.category, p.weight].join(" ").toLowerCase().indexOf(q) !== -1; });
      if (!list.length) return '<div class="empty-panel"><strong>Aucun pot trouvé</strong><p>Essayez un autre mot-clé.</p></div>';
      return list.map(function (p) {
        return '<div class="admin-table__row">' +
          '<div class="admin-table__name">' + esc(p.name) + (p.weight ? '<span class="admin-table__tag">' + esc(p.weight) + '</span>' : '') + '<span class="admin-table__tag">' + esc(STATUS[p.status] || "Publié") + '</span></div>' +
          '<div class="admin-table__meta">' + esc(p.line || "") + '</div>' +
          '<div class="admin-table__price">' + (money(p.price) || "Prix à définir") + '</div>' +
          '<div class="admin-table__actions"><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-edit="' + esc(p.id) + '">Modifier</button><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-gemini-product="' + esc(p.id) + '">Miniature Gemini</button></div>' +
        '</div>';
      }).join("");
    }
    var table = el.querySelector("[data-catalogue-table]");
    table.innerHTML = rows("");
    el.querySelector("#catalogue-search").addEventListener("input", function (event) { table.innerHTML = rows(event.target.value); });
    table.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-edit]");
      if (!btn) {
        var geminiBtn = event.target.closest("[data-gemini-product]");
        if (geminiBtn) {
          var geminiProduct = all.find(function (p) { return p.id === geminiBtn.getAttribute("data-gemini-product"); });
          if (geminiProduct) openGeminiStudio(geminiStudioData(geminiProduct), "Fiche produit enregistrée", geminiProduct);
        }
        return;
      }
      state.editing = all.find(function (p) { return p.id === btn.getAttribute("data-edit"); }) || null;
      state.view = "productEdit";
      state.imageData = null;
      state.galleryData = null;
      renderApp();
    });
    el.querySelector("[data-new-product]").addEventListener("click", function () { state.editing = null; state.view = "product"; state.galleryData = null; renderApp(); });

    /* ---- Prix en masse ---- */
    var bulkForm = el.querySelector("[data-bulk-form]");
    var bulkPreview = el.querySelector("[data-bulk-preview]");
    var bulkError = el.querySelector("[data-bulk-error]");
    function bulkCalc() {
      var mode = bulkForm.mode.value;
      var amount = Number(String(bulkForm.amount.value || "").replace(",", "."));
      var scope = bulkForm.scope.value;
      var roundHalf = bulkForm.roundHalf.checked;
      var eligible = all.filter(function (p) {
        return scope === "published" ? (p.status === "published" && p.published !== false) : p.status !== "archived";
      });
      var priced = eligible.filter(function (p) { return typeof p.price === "number" && isFinite(p.price); });
      var skipped = eligible.length - priced.length;
      function nextPrice(old) {
        var next = mode === "add" ? old + amount : mode === "percent" ? old * (1 + amount / 100) : amount;
        next = roundHalf ? Math.round(next * 2) / 2 : Math.round(next * 100) / 100;
        return Number(next.toFixed(2));
      }
      var valid = isFinite(amount) && (mode === "percent" ? (amount > -100 && amount <= 1000) : mode === "set" ? (amount >= 0 && amount <= 10000) : (amount >= -1000 && amount <= 1000));
      return { mode: mode, amount: amount, scope: scope, roundHalf: roundHalf, eligible: eligible, priced: priced, skipped: skipped, nextPrice: nextPrice, valid: valid };
    }
    function bulkRenderPreview() {
      var calc = bulkCalc();
      if (!bulkForm.amount.value) { bulkPreview.textContent = "Renseignez un montant pour voir l’aperçu."; return calc; }
      if (!calc.valid) { bulkPreview.textContent = "Montant invalide pour ce mode de modification."; return calc; }
      var examples = calc.priced.slice(0, 4).map(function (p) {
        return esc(p.name) + " : " + esc(money(p.price)) + " → " + esc(money(calc.nextPrice(p.price)));
      }).join("<br>");
      bulkPreview.innerHTML = "<strong>" + calc.priced.length + " produit(s)</strong> concerné(s)" + (calc.skipped ? " · " + calc.skipped + " sans prix ignoré(s)" : "") + (examples ? "<br>" + examples + (calc.priced.length > 4 ? "<br>…" : "") : "");
      return calc;
    }
    el.querySelector("[data-bulk-toggle]").addEventListener("click", function () {
      bulkForm.hidden = !bulkForm.hidden;
      if (!bulkForm.hidden) { bulkRenderPreview(); bulkForm.amount.focus(); }
    });
    bulkForm.querySelector("[data-bulk-cancel]").addEventListener("click", function () { bulkForm.hidden = true; });
    bulkForm.addEventListener("input", function () { bulkError.textContent = ""; bulkRenderPreview(); });
    bulkForm.addEventListener("change", function () { bulkError.textContent = ""; bulkRenderPreview(); });
    bulkForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      bulkError.textContent = "";
      var calc = bulkRenderPreview();
      if (!calc.valid || !calc.priced.length) { bulkError.textContent = !calc.valid ? "Montant invalide pour ce mode de modification." : "Aucun produit avec prix dans la sélection."; return; }
      var summary = calc.priced.slice(0, 4).map(function (p) { return p.name + " : " + money(p.price) + " → " + money(calc.nextPrice(p.price)); }).join("\n");
      if (!window.confirm("Appliquer ce changement de prix à " + calc.priced.length + " produit(s) ?\n\n" + summary + "\n\nLes prix actuels seront remplacés pour tous ces produits.")) return;
      var btn = bulkForm.querySelector("[data-bulk-submit]");
      var label = btn.textContent;
      btn.disabled = true;
      btn.innerHTML = '<span class="admin-btn__spinner"></span> Application en cours…';
      try {
        var result = await api("/products/bulk-price", { method: "POST", body: JSON.stringify({ mode: calc.mode, amount: calc.amount, roundHalf: calc.roundHalf, scope: calc.scope }) });
        toast("Prix mis à jour pour " + result.data.updated + " produit(s).");
        state.view = "catalogue";
        renderApp();
      } catch (error) {
        bulkError.textContent = error.message + " Aucun prix n’a été modifié.";
        btn.disabled = false;
        btn.textContent = label;
      }
    });
    el.querySelectorAll("[data-catalogue-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.catalogueTab = btn.getAttribute("data-catalogue-tab");
        state.editingSection = null;
        renderApp();
      });
    });
  }

  async function viewSections(el) {
    el.innerHTML = '<div class="panel"><p class="admin-hint">Chargement des rubriques…</p></div>';
    var sections = [];
    var loadError = "";
    try { var data = await api("/sections"); sections = (data.data && data.data.sections) || []; state.sections = sections; }
    catch (error) { loadError = error.message; }
    var editing = state.editingSection || null;

    function row(section) {
      var automatic = Boolean(section.automatic);
      return '<article class="post-row">' +
        '<div class="post-row__thumb"><span aria-hidden="true">' + (automatic ? "✦" : "☰") + '</span></div>' +
        '<div class="post-row__body">' +
          '<div class="post-row__title">' + esc(section.name) + '<span class="admin-table__tag">' + (automatic ? "Automatique" : section.active === false ? "Désactivée" : "Active") + '</span></div>' +
          '<div class="post-row__meta">Ordre ' + (section.order || 0) + ' · ' + (automatic ? "affiche automatiquement tous les produits publiés" : (section.productCount || 0) + ' produit(s) associé(s) · ' + (section.publishedCount || 0) + ' publié(s)') + '</div>' +
          (section.description ? '<div class="post-row__updated">' + esc(section.description) + '</div>' : "") +
        '</div>' +
        '<div class="post-row__actions">' +
          (automatic ? '' :
            '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-section-edit="' + esc(section.id) + '">Modifier</button>' +
            '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-section-toggle="' + esc(section.id) + '" data-next-active="' + (section.active === false ? "1" : "0") + '">' + (section.active === false ? "Activer" : "Désactiver") + '</button>' +
            '<button class="admin-btn admin-btn--danger admin-btn--small" type="button" data-section-delete="' + esc(section.id) + '">Supprimer</button>') +
        '</div>' +
      '</article>';
    }

    el.innerHTML =
      (loadError ? '<div class="banner banner--warn"><span class="banner__icon" aria-hidden="true">◉</span><span><strong>Les rubriques n\'ont pas pu être chargées.</strong> ' + esc(loadError) + '</span></div>' : '') +
      '<div class="admin-filters"><button type="button" class="admin-filter" data-catalogue-tab="products">Produits</button><button type="button" class="admin-filter is-active" data-catalogue-tab="sections">Rubriques</button></div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">' + (editing ? "Modifier la rubrique" : "Ajouter une rubrique") + '</h2><p class="panel__sub">Les rubriques actives deviennent les filtres du catalogue public, dans l\'ordre choisi.</p></div>' + (editing ? '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-section-cancel>Annuler</button>' : '') + '</div>' +
        '<div class="admin-grid admin-grid--3">' +
          '<div class="admin-field"><label for="sec-name">Nom *</label><input id="sec-name" value="' + esc(editing ? editing.name : "") + '"></div>' +
          '<div class="admin-field"><label for="sec-order">Ordre d\'affichage</label><input id="sec-order" type="number" min="0" max="9999" value="' + (editing ? editing.order || 0 : (sections.length ? Math.max.apply(null, sections.map(function (s) { return s.order || 0; })) + 10 : 10)) + '"></div>' +
          '<div class="admin-field"><label for="sec-active">État</label><label class="switch" for="sec-active"><input id="sec-active" type="checkbox"' + (!editing || editing.active !== false ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Active</span></label></div>' +
        '</div>' +
        '<div class="admin-field"><label for="sec-description">Description (facultative)</label><textarea id="sec-description" rows="2">' + esc(editing ? editing.description || "" : "") + '</textarea></div>' +
        '<p class="admin-error" data-section-error></p>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="button" data-section-save>' + (editing ? "Enregistrer la rubrique" : "Créer la rubrique") + '</button></div>' +
      '</div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Rubriques du catalogue</h2><p class="panel__sub">Supprimer une rubrique n\'est possible qu\'après avoir réaffecté ses produits.</p></div></div>' +
        '<div class="post-list">' + (sections.length ? sections.map(row).join("") : '<div class="empty-panel"><strong>Aucune rubrique</strong><p>Créez la première rubrique du catalogue.</p></div>') + '</div>' +
      '</div>';

    el.querySelectorAll("[data-catalogue-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () { state.catalogueTab = btn.getAttribute("data-catalogue-tab"); state.editingSection = null; renderApp(); });
    });
    var errorEl = el.querySelector("[data-section-error]");
    el.querySelector("[data-section-save]").addEventListener("click", async function () {
      errorEl.textContent = "";
      var payload = {
        name: el.querySelector("#sec-name").value,
        description: el.querySelector("#sec-description").value,
        order: Number(el.querySelector("#sec-order").value || 0),
        active: el.querySelector("#sec-active").checked
      };
      if (!payload.name.trim()) { errorEl.textContent = "Le nom de la rubrique est requis."; return; }
      try {
        if (editing) await api("/sections/" + encodeURIComponent(editing.id), { method: "PUT", body: JSON.stringify(payload) });
        else await api("/sections", { method: "POST", body: JSON.stringify(payload) });
        toast(editing ? "Rubrique mise à jour." : "Rubrique créée.");
        state.editingSection = null;
        renderApp();
      } catch (error) { errorEl.textContent = error.message; }
    });
    var cancel = el.querySelector("[data-section-cancel]");
    if (cancel) cancel.addEventListener("click", function () { state.editingSection = null; renderApp(); });
    el.querySelector(".post-list").addEventListener("click", async function (event) {
      var edit = event.target.closest("[data-section-edit]");
      if (edit) { state.editingSection = sections.find((section) => section.id === edit.getAttribute("data-section-edit")) || null; renderApp(); return; }
      var toggle = event.target.closest("[data-section-toggle]");
      if (toggle) {
        try { await api("/sections/" + encodeURIComponent(toggle.getAttribute("data-section-toggle")) + "/status", { method: "PATCH", body: JSON.stringify({ active: toggle.getAttribute("data-next-active") === "1" }) }); toast("Rubrique mise à jour."); renderApp(); }
        catch (error) { toast(error.message); }
        return;
      }
      var remove = event.target.closest("[data-section-delete]");
      if (remove) {
        if (!window.confirm("Supprimer cette rubrique ? Elle ne doit plus être associée à aucun produit.")) return;
        try { await api("/sections/" + encodeURIComponent(remove.getAttribute("data-section-delete")), { method: "DELETE" }); toast("Rubrique supprimée."); renderApp(); }
        catch (error) { toast(error.message); }
      }
    });
  }

  /* ----------------------------------------------------------- Fiche produit */
  var NUTRITION = [
    ["energyKcal", "Énergie", "kcal"],
    ["fat", "Matières grasses", "g"],
    ["saturatedFat", "dont acides gras saturés", "g"],
    ["carbohydrates", "Glucides", "g"],
    ["sugars", "dont sucres", "g"],
    ["protein", "Protéines", "g"],
    ["salt", "Sel", "g"]
  ];

  function listValue(value) {
    return Array.isArray(value) ? value.join(", ") : String(value || "");
  }

  function splitList(value) {
    return String(value || "").split(",").map(function (item) { return item.trim(); }).filter(Boolean);
  }

  function nutritionInputs(p) {
    var nutrition = p.nutrition || {};
    return NUTRITION.map(function (item) {
      var value = typeof nutrition[item[0]] === "number" ? nutrition[item[0]] : "";
      return '<div class="admin-field"><label for="p-nutrition-' + item[0] + '">' + esc(item[1]) + ' (' + item[2] + ' / 100 g)</label>' +
        '<input id="p-nutrition-' + item[0] + '" name="nutrition-' + item[0] + '" type="number" min="0" step="0.01" value="' + esc(value) + '"></div>';
    }).join("");
  }

  function previewMarkup(data) {
    var category = ((window.LFS_DATA && window.LFS_DATA.categories) || []).find(function (c) { return c.id === data.category; });
    var price = money(data.price);
    var nutritionRows = NUTRITION.filter(function (item) { return typeof data.nutrition[item[0]] === "number"; }).map(function (item) {
      return '<li><span>' + esc(item[1]) + '</span><span>' + esc(data.nutrition[item[0]]) + ' ' + item[2] + '</span></li>';
    }).join("");
    function block(title, value) {
      return value ? '<div class="preview-card__block"><h4>' + esc(title) + '</h4><p>' + esc(value) + '</p></div>' : "";
    }
    return '<article class="preview-card">' +
      '<div class="preview-card__media">' + (data.image ? '<img src="' + esc(data.image) + '" alt="Aperçu du pot">' : '<span>Photo du pot<br>à importer</span>') + '</div>' +
      '<div class="preview-card__body">' +
        '<span class="preview-card__tag">' + esc((category && category.name) || "Confiture") + '</span>' +
        '<h3 class="preview-card__title">' + esc(data.name || "Nom du produit") + '</h3>' +
        '<p class="preview-card__price">' + (price || "Prix non renseigné") + (data.weight ? ' <span>· ' + esc(data.weight) + (data.unit ? " · " + esc(data.unit) : "") + '</span>' : (data.unit ? ' <span>· ' + esc(data.unit) + '</span>' : '')) + '</p>' +
        '<p class="preview-card__availability">' + esc(AVAILABILITY[data.availability] || AVAILABILITY.unknown) + '</p>' +
        (data.description ? '<p class="preview-card__desc">' + esc(data.description) + '</p>' : "") +
        block("La fiche produit", data.longDescription) +
        block("Ingrédients", listValue(data.ingredients)) +
        block("Allergènes", listValue(data.allergens)) +
        (nutritionRows ? '<div class="preview-card__block"><h4>Nutrition (pour 100 g)</h4><ul class="preview-card__nutrition">' + nutritionRows + '</ul></div>' : "") +
        block("Dégustation", data.tastingAdvice) +
        block("Accompagnement", data.pairingAdvice) +
        block("Conservation", data.storageAdvice) +
        block("Après ouverture", data.afterOpeningAdvice) +
        '<p class="preview-card__note">Aperçu de la fiche publique. Seuls les champs renseignés apparaissent sur le site.</p>' +
      '</div>' +
    '</article>';
  }

  async function viewProductForm(el) {
    var p = state.editing || {};
    var isEdit = Boolean(p.id);
    var sections = state.sections;
    if (!Array.isArray(sections)) {
      try { var sectionData = await api("/sections"); sections = (sectionData.data && sectionData.data.sections) || []; state.sections = sections; }
      catch (error) { sections = []; }
    }
    var gallery = Array.isArray(state.galleryData) ? state.galleryData.slice() : (Array.isArray(p.gallery) ? p.gallery.slice() : []);
    state.galleryData = gallery.slice();

    function galleryMarkup() {
      if (!gallery.length) return '<p class="admin-hint">Aucune photo de galerie. La photo principale suffit pour une fiche simple.</p>';
      return '<div class="admin-gallery">' + gallery.map(function (src, index) {
        return '<figure class="admin-gallery__item"><img src="' + esc(src) + '" alt=""><button type="button" class="admin-gallery__remove" data-gallery-remove="' + index + '" aria-label="Retirer cette photo">×</button></figure>';
      }).join("") + '</div>';
    }

    el.innerHTML =
      '<form class="panel admin-form" data-product-form novalidate>' +
        '<div class="panel__head"><div><h2 class="panel__title">' + (isEdit ? "Modifier « " + esc(p.name) + " »" : "Ajouter un produit") + '</h2><p class="panel__sub">Chaque champ est enregistré dans le catalogue du site. Laissez vide ce qui n\'est pas encore validé : rien ne sera inventé sur la fiche publique.</p></div><span class="erp-badge ' + (isEdit ? "is-on" : "is-off") + '">' + (isEdit ? esc(p.reference || p.id) : "Nouveau pot") + '</span></div>' +

        '<fieldset class="admin-form__section"><legend>Identité</legend><div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="p-name">Nom du produit *</label><input id="p-name" name="name" value="' + esc(p.name || "") + '" required></div>' +
          '<div class="admin-field"><label for="p-reference">Référence unique</label><input id="p-reference" name="reference" value="' + esc(p.reference || "") + '" placeholder="Générée automatiquement si vide"></div>' +
          '<div class="admin-field"><label for="p-category">Catégorie</label><select id="p-category" name="category">' + ((window.LFS_DATA && window.LFS_DATA.categories) || []).map(function (c) {
            return '<option value="' + esc(c.id) + '"' + (p.category === c.id ? " selected" : "") + '>' + esc(c.name) + '</option>';
          }).join("") + '</select></div>' +
          '<div class="admin-field"><label for="p-line">Gamme / type</label><input id="p-line" name="line" value="' + esc(p.line || "") + '" placeholder="Fruits rouges"></div>' +
          '<div class="admin-field"><label for="p-types">Filtres du catalogue (séparés par des virgules)</label><input id="p-types" name="types" value="' + esc(listValue(p.types)) + '" placeholder="fruits-rouges, fete"></div>' +
          '<div class="admin-field"><label for="p-status">Statut de publication</label><select id="p-status" name="status"><option value="draft"' + (p.status === "draft" || !isEdit ? " selected" : "") + '>Brouillon (non publié)</option><option value="published"' + (p.status === "published" ? " selected" : "") + '>Publié</option><option value="archived"' + (p.status === "archived" ? " selected" : "") + '>Archivé</option></select></div>' +
        '</div></fieldset>' +

        '<fieldset class="admin-form__section" data-field="sections"><legend>Rubriques du catalogue *</legend>' +
          (sections.length
            ? '<div class="admin-checks">' + sections.filter(function (section) { return !section.automatic; }).map(function (section) {
                var checked = Array.isArray(p.sectionIds) && p.sectionIds.indexOf(section.id) !== -1;
                return '<label class="admin-check"><input type="checkbox" name="sectionIds" value="' + esc(section.id) + '"' + (checked ? " checked" : "") + '><span><strong>' + esc(section.name) + '</strong>' + (section.active === false ? ' <em>désactivée</em>' : "") + (section.description ? '<small>' + esc(section.description) + '</small>' : "") + '</span></label>';
              }).join("") + '</div>'
            : '<p class="admin-hint">Aucune rubrique disponible. Créez-en une depuis Mon catalogue → Rubriques.</p>') +
          '<p class="admin-hint">Au moins une rubrique est obligatoire. La rubrique automatique « Toutes les confitures » affiche toujours tous les pots publiés.</p>' +
        '</fieldset>' +

        '<fieldset class="admin-form__section"><legend>Prix et format</legend><div class="admin-grid admin-grid--3">' +
          '<div class="admin-field"><label for="p-price">Prix (€)</label><input id="p-price" name="price" type="number" min="0" step="0.01" value="' + (typeof p.price === "number" ? p.price : "") + '"></div>' +
          '<div class="admin-field"><label for="p-weight">Poids net</label><input id="p-weight" name="weight" value="' + esc(p.weight || "") + '" placeholder="360 g"></div>' +
          '<div class="admin-field"><label for="p-unit">Unité</label><input id="p-unit" name="unit" value="' + esc(p.unit || "") + '" placeholder="pot, coffret…"></div>' +
          '<div class="admin-field"><label for="p-availability">Disponibilité</label><select id="p-availability" name="availability">' + Object.keys(AVAILABILITY).map(function (key) {
            return '<option value="' + key + '"' + ((p.availability || "unknown") === key ? " selected" : "") + '>' + esc(AVAILABILITY[key]) + '</option>';
          }).join("") + '</select></div>' +
          '<div class="admin-field"><label class="switch" for="p-is-new"><input id="p-is-new" name="isNew" type="checkbox"' + (p.isNew ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Nouveau (sticker NEW!)</span></label><p class="admin-hint">Utilisé par le bandeau publicitaire si le sticker automatique est activé.</p></div>' +
        '</div></fieldset>' +

        '<fieldset class="admin-form__section"><legend>Descriptions</legend>' +
          '<div class="admin-field"><label for="p-description">Description courte</label><textarea id="p-description" name="description" rows="3">' + esc(p.description || "") + '</textarea></div>' +
          '<div class="admin-field"><label for="p-long-description">Description complète</label><textarea id="p-long-description" name="longDescription" rows="5">' + esc(p.longDescription || "") + '</textarea></div>' +
        '</fieldset>' +

        '<fieldset class="admin-form__section"><legend>Composition</legend>' +
          '<div class="admin-grid admin-grid--2">' +
            '<div class="admin-field"><label for="p-ingredients">Ingrédients (séparés par des virgules)</label><input id="p-ingredients" name="ingredients" value="' + esc(listValue(p.ingredients)) + '"></div>' +
            '<div class="admin-field"><label for="p-allergens">Allergènes éventuels (séparés par des virgules)</label><input id="p-allergens" name="allergens" value="' + esc(listValue(p.allergens)) + '" placeholder="À renseigner uniquement si confirmé"></div>' +
          '</div>' +
          '<p class="admin-hint">Valeurs nutritionnelles pour 100 g, uniquement si elles sont connues et validées.</p>' +
          '<div class="admin-grid admin-grid--3">' + nutritionInputs(p) + '</div>' +
        '</fieldset>' +

        '<fieldset class="admin-form__section"><legend>Conseils</legend><div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="p-tasting">Dégustation</label><textarea id="p-tasting" name="tastingAdvice" rows="3">' + esc(p.tastingAdvice || "") + '</textarea></div>' +
          '<div class="admin-field"><label for="p-pairing">Accompagnement</label><textarea id="p-pairing" name="pairingAdvice" rows="3">' + esc(p.pairingAdvice || "") + '</textarea></div>' +
          '<div class="admin-field"><label for="p-storage">Conservation</label><textarea id="p-storage" name="storageAdvice" rows="3">' + esc(p.storageAdvice || "") + '</textarea></div>' +
          '<div class="admin-field"><label for="p-after-opening">Après ouverture</label><textarea id="p-after-opening" name="afterOpeningAdvice" rows="3">' + esc(p.afterOpeningAdvice || "") + '</textarea></div>' +
        '</div></fieldset>' +

        '<fieldset class="admin-form__section"><legend>Photographies</legend>' +
          '<div class="image-drop"><div class="image-drop__preview" data-image-preview>' + (p.image ? '<img src="' + esc(p.image) + '" alt="">' : "Aucune image") + '</div>' +
            '<div><label class="admin-btn admin-btn--ghost admin-btn--small" for="p-image">Choisir la photo principale</label><input id="p-image" data-image-input type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-image-remove>Retirer</button><p class="image-drop__hint">JPEG, PNG ou WebP · 2 Mo maximum. Enregistrée sur le serveur du site.</p></div>' +
          '</div>' +
          '<div class="image-drop"><div><label class="admin-btn admin-btn--ghost admin-btn--small" for="p-gallery">Ajouter des photos à la galerie</label><input id="p-gallery" data-gallery-input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden><p class="image-drop__hint">8 photos maximum, 2 Mo chacune.</p></div></div>' +
          '<div data-gallery-preview>' + galleryMarkup() + '</div>' +
          '<div class="admin-actions"><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-gemini-open>Créer une miniature avec Gemini</button></div>' +
        '</fieldset>' +

        '<fieldset class="admin-form__section"><legend>Aperçu de la fiche publique</legend><div data-product-preview></div></fieldset>' +

        '<p class="admin-error" data-form-error></p>' +
        '<div class="admin-actions">' +
          '<button class="admin-btn admin-btn--solid" type="submit" data-save>Enregistrer dans le catalogue</button>' +
          (isEdit ? '<button class="admin-btn" type="button" data-publish>Publier</button><button class="admin-btn" type="button" data-unpublish>Dépublier</button><button class="admin-btn admin-btn--danger" type="button" data-archive>Archiver</button>' : '') +
          '<span class="admin-actions__spacer"></span><button class="admin-btn admin-btn--ghost" type="button" data-cancel>Annuler</button>' +
        '</div>' +
      '</form>';

    var form = el.querySelector("[data-product-form]");
    var errorEl = form.querySelector("[data-form-error]");
    var previewEl = form.querySelector("[data-product-preview]");
    var galleryWrap = form.querySelector("[data-gallery-preview]");

    function currentData() {
      var fd = new FormData(form);
      var nutrition = {};
      NUTRITION.forEach(function (item) {
        var raw = fd.get("nutrition-" + item[0]);
        if (raw !== "" && raw !== null && isFinite(Number(raw))) nutrition[item[0]] = Number(raw);
      });
      var image = state.imageData === null ? (p.image || null) : (state.imageData || null);
      return {
        name: String(fd.get("name") || "").trim(),
        category: String(fd.get("category") || ""),
        price: fd.get("price") === "" ? null : Number(fd.get("price")),
        weight: String(fd.get("weight") || "").trim(),
        unit: String(fd.get("unit") || "").trim(),
        availability: String(fd.get("availability") || "unknown"),
        description: String(fd.get("description") || "").trim(),
        longDescription: String(fd.get("longDescription") || "").trim(),
        ingredients: splitList(fd.get("ingredients")),
        allergens: splitList(fd.get("allergens")),
        nutrition: nutrition,
        tastingAdvice: String(fd.get("tastingAdvice") || "").trim(),
        pairingAdvice: String(fd.get("pairingAdvice") || "").trim(),
        storageAdvice: String(fd.get("storageAdvice") || "").trim(),
        afterOpeningAdvice: String(fd.get("afterOpeningAdvice") || "").trim(),
        image: image
      };
    }
    function refreshPreview() { previewEl.innerHTML = previewMarkup(currentData()); }
    refreshPreview();
    form.addEventListener("input", refreshPreview);
    form.addEventListener("change", refreshPreview);

    form.querySelector("[data-image-input]").addEventListener("change", function (event) {
      var file = event.target.files && event.target.files[0];
      if (!file) return;
      errorEl.textContent = "";
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { errorEl.textContent = "Format d'image non accepté (JPEG, PNG ou WebP)."; event.target.value = ""; return; }
      if (file.size > 2 * 1024 * 1024) { errorEl.textContent = "L'image dépasse 2 Mo."; event.target.value = ""; return; }
      var reader = new FileReader();
      reader.onload = function () {
        state.imageData = String(reader.result);
        form.querySelector("[data-image-preview]").innerHTML = '<img src="' + esc(state.imageData) + '" alt="Aperçu de la photo">';
        refreshPreview();
      };
      reader.readAsDataURL(file);
    });

    form.querySelector("[data-image-remove]").addEventListener("click", function () {
      state.imageData = "";
      form.querySelector("[data-image-preview]").textContent = "Aucune image";
      refreshPreview();
    });

    form.querySelector("[data-gallery-input]").addEventListener("change", function (event) {
      var files = Array.prototype.slice.call(event.target.files || []);
      event.target.value = "";
      files.forEach(function (file) {
        if (gallery.length >= 8) { errorEl.textContent = "La galerie est limitée à 8 photos."; return; }
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { errorEl.textContent = "Format d'image non accepté (JPEG, PNG ou WebP)."; return; }
        if (file.size > 2 * 1024 * 1024) { errorEl.textContent = "Une image de la galerie dépasse 2 Mo."; return; }
        var reader = new FileReader();
        reader.onload = function () {
          if (gallery.length >= 8) return;
          gallery.push(String(reader.result));
          state.galleryData = gallery.slice();
          galleryWrap.innerHTML = galleryMarkup();
        };
        reader.readAsDataURL(file);
      });
    });

    galleryWrap.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-gallery-remove]");
      if (!btn) return;
      gallery.splice(Number(btn.getAttribute("data-gallery-remove")), 1);
      state.galleryData = gallery.slice();
      galleryWrap.innerHTML = galleryMarkup();
    });

    var geminiOpenBtn = form.querySelector("[data-gemini-open]");
    if (geminiOpenBtn) geminiOpenBtn.addEventListener("click", function () {
      var draftData = geminiReadDraftData();
      if (!draftData) return;
      openGeminiStudio(draftData, "Formulaire en cours de création", state.editing || null);
    });

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      errorEl.textContent = "";
      var fd = new FormData(form);
      if (!String(fd.get("name") || "").trim()) { errorEl.textContent = "Le nom du produit est requis."; return; }
      var sectionIds = fd.getAll("sectionIds");
      if (!sectionIds.length) { errorEl.textContent = "Choisissez au moins une rubrique du catalogue."; return; }
      var nutrition = {};
      NUTRITION.forEach(function (item) {
        var raw = fd.get("nutrition-" + item[0]);
        if (raw !== "" && raw !== null && isFinite(Number(raw))) nutrition[item[0]] = Number(raw);
      });
      var payload = {
        name: String(fd.get("name")).trim(),
        reference: String(fd.get("reference") || "").trim() || null,
        price: fd.get("price") === "" ? null : Number(fd.get("price")),
        weight: String(fd.get("weight") || "").trim() || null,
        unit: String(fd.get("unit") || "").trim() || null,
        category: String(fd.get("category") || ""),
        line: String(fd.get("line") || "").trim() || null,
        types: splitList(fd.get("types")),
        sectionIds: sectionIds,
        description: String(fd.get("description") || "").trim() || null,
        longDescription: String(fd.get("longDescription") || "").trim() || null,
        ingredients: splitList(fd.get("ingredients")),
        allergens: splitList(fd.get("allergens")),
        nutrition: nutrition,
        availability: String(fd.get("availability") || "unknown"),
        isNew: Boolean(form.querySelector("#p-is-new") && form.querySelector("#p-is-new").checked),
        tastingAdvice: String(fd.get("tastingAdvice") || "").trim() || null,
        pairingAdvice: String(fd.get("pairingAdvice") || "").trim() || null,
        storageAdvice: String(fd.get("storageAdvice") || "").trim() || null,
        afterOpeningAdvice: String(fd.get("afterOpeningAdvice") || "").trim() || null,
        status: String(fd.get("status") || "draft"),
        image: state.imageData === null ? (p.image || null) : (state.imageData || null),
        gallery: gallery.slice()
      };
      var btn = form.querySelector("[data-save]");
      btn.disabled = true;
      var label = btn.textContent;
      btn.innerHTML = '<span class="admin-btn__spinner"></span> Enregistrement…';
      try {
        if (isEdit) await api("/products/" + encodeURIComponent(p.id), { method: "PUT", body: JSON.stringify(payload) });
        else await api("/products", { method: "POST", body: JSON.stringify(payload) });
        toast(isEdit ? "Produit mis à jour dans le catalogue." : "Produit créé dans le catalogue.");
        state.view = "catalogue"; state.editing = null; state.imageData = null; state.galleryData = null;
        renderApp();
      } catch (error) {
        errorEl.textContent = error.message + " Aucune modification n'a été enregistrée.";
        btn.disabled = false;
        btn.textContent = label;
      }
    });

    async function setStatus(status, question) {
      if (!window.confirm(question)) return;
      errorEl.textContent = "";
      try {
        await api("/products/" + encodeURIComponent(p.id) + "/status", { method: "PATCH", body: JSON.stringify({ status: status }) });
        toast(status === "published" ? "Produit publié dans le catalogue." : status === "draft" ? "Produit dépublié (brouillon)." : "Produit archivé dans le catalogue.");
        state.view = "catalogue"; state.editing = null; renderApp();
      } catch (error) { errorEl.textContent = error.message + " Aucune modification n'a été enregistrée."; }
    }
    var publish = form.querySelector("[data-publish]");
    if (publish) publish.addEventListener("click", function () { setStatus("published", "Publier ce produit dans le catalogue du site ?"); });
    var unpublish = form.querySelector("[data-unpublish]");
    if (unpublish) unpublish.addEventListener("click", function () { setStatus("draft", "Dépublier ce produit ? Il repassera en brouillon et disparaîtra du site public."); });
    var archive = form.querySelector("[data-archive]");
    if (archive) archive.addEventListener("click", function () { setStatus("archived", "Archiver ce produit ? Il ne sera plus visible sur le catalogue public."); });
    form.querySelector("[data-cancel]").addEventListener("click", function () { state.view = "catalogue"; state.editing = null; state.imageData = null; state.galleryData = null; renderApp(); });
  }

  /* ----------------------------------------------------------- Actualités */
  function postDateLabel(value) {
    if (!value) return "";
    var date = new Date(value);
    if (isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(date);
  }

  function inlinePreview(text) {
    var safe = esc(text);
    safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    safe = safe.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, href) {
      return /^(https?:\/\/|\/|#|mailto:)/i.test(href) ? '<a href="' + href + '" target="_blank" rel="noopener">' + label + '</a>' : label;
    });
    return safe;
  }

  function blockPreview(block) {
    if (!block) return "";
    if (block.type === "h2") return "<h3>" + inlinePreview(block.text) + "</h3>";
    if (block.type === "h3") return "<h4>" + inlinePreview(block.text) + "</h4>";
    if (block.type === "ul") return "<ul>" + (block.items || []).map(function (item) { return "<li>" + inlinePreview(item) + "</li>"; }).join("") + "</ul>";
    if (block.type === "quote") return "<blockquote>" + inlinePreview(block.text) + "</blockquote>";
    if (block.type === "link") return '<p><a href="' + esc(block.href) + '" target="_blank" rel="noopener">' + esc(block.text || block.href) + '</a></p>';
    if (block.type === "image") return block.src ? '<figure class="post-preview__figure"><img src="' + esc(block.src) + '" alt="' + esc(block.alt || "") + '"></figure>' : "";
    return "<p>" + inlinePreview(block.text) + "</p>";
  }

  function postPreviewMarkup(data) {
    var date = data.publishedAt ? postDateLabel(data.publishedAt) : "";
    return '<article class="post-preview">' +
      (data.image ? '<figure class="post-preview__media"><img src="' + esc(data.image) + '" alt=""></figure>' : "") +
      '<div class="post-preview__body">' +
        '<span class="post-preview__tag">' + esc(data.category || "Actualité") + '</span>' +
        '<h2 class="post-preview__title">' + esc(data.title || "Titre de l'actualité") + '</h2>' +
        '<p class="post-preview__meta">' + esc(date || "Date de publication à définir") + '</p>' +
        (data.excerpt ? '<p class="post-preview__excerpt">' + esc(data.excerpt) + '</p>' : "") +
        '<div class="post-preview__content">' + (data.body || []).map(blockPreview).join("") + '</div>' +
        '<p class="post-preview__note">Aperçu indicatif : la page publique complète est sur article.html.</p>' +
      '</div>' +
    '</article>';
  }

  async function viewPosts(el) {
    el.innerHTML = '<div class="panel"><p class="admin-hint">Chargement des actualités…</p></div>';
    var data = null;
    var loadError = "";
    try { data = await api("/posts"); } catch (error) { loadError = error.message; }
    var posts = (data && data.data && data.data.posts) || [];
    var counts = (data && data.data && data.data.counts) || {};
    state.posts = posts;
    state.postCategories = Array.from(new Set(POST_CATEGORIES.concat((data && data.data && data.data.categories) || [])));
    var filter = "all";
    var query = "";

    function row(post) {
      var badge = POST_STATUS[post.status] || post.status;
      if (post.status === "scheduled" && post.live) badge = "Programmée · en ligne";
      var canUndo = post.status === "published" || post.status === "scheduled";
      var nextStatus = canUndo || post.status === "archived" ? "draft" : "published";
      return '<article class="post-row">' +
        '<div class="post-row__thumb">' + (post.image ? '<img src="' + esc(post.image) + '" alt="">' : '<span aria-hidden="true">✎</span>') + '</div>' +
        '<div class="post-row__body">' +
          '<div class="post-row__title">' + esc(post.title) + '<span class="admin-table__tag">' + esc(badge) + '</span></div>' +
          '<div class="post-row__meta">' + esc(post.category || "Sans catégorie") + ' · ' + esc(postDateLabel(post.publishedAt) || "Date non renseignée") + '</div>' +
          '<div class="post-row__updated">Dernière modification : ' + esc(postDateLabel(post.updatedAt) || "non renseignée") + '</div>' +
        '</div>' +
        '<div class="post-row__actions">' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-post-edit="' + esc(post.id) + '">Modifier</button>' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-post-toggle="' + esc(post.id) + '" data-post-next="' + nextStatus + '">' + (canUndo ? "Dépublier" : post.status === "archived" ? "Restaurer" : "Publier") + '</button>' +
          (post.status !== "archived" ? '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-post-archive="' + esc(post.id) + '">Archiver</button>' : "") +
          '<button class="admin-btn admin-btn--danger admin-btn--small" type="button" data-post-delete="' + esc(post.id) + '">Supprimer</button>' +
        '</div>' +
      '</article>';
    }

    function filtered() {
      return posts.filter(function (post) {
        if (filter !== "all" && post.status !== filter) return false;
        return !query || String(post.title || "").toLowerCase().indexOf(query) !== -1;
      });
    }

    function renderList() {
      var list = filtered();
      var container = el.querySelector("[data-posts-list]");
      if (!container) return;
      container.innerHTML = list.length ? list.map(row).join("") : '<div class="empty-panel"><strong>Aucune actualité</strong><p>' + (posts.length ? "Aucune actualité ne correspond à ce filtre." : "Créez votre première actualité pour raconter les nouvelles de La Ferme Savoyarde.") + '</p></div>';
    }

    function renderFilters() {
      var wrap = el.querySelector("[data-post-filters]");
      if (!wrap) return;
      var plural = { published: "Publiées", draft: "Brouillons", scheduled: "Programmées", archived: "Archivées" };
      var filters = [["all", "Toutes", posts.length]].concat(Object.keys(POST_STATUS).map(function (key) { return [key, plural[key] || POST_STATUS[key], counts[key] || 0]; }));
      wrap.innerHTML = filters.map(function (item) {
        return '<button type="button" class="admin-filter' + (filter === item[0] ? " is-active" : "") + '" data-post-filter="' + item[0] + '">' + esc(item[1]) + ' <span>' + item[2] + '</span></button>';
      }).join("");
    }

    el.innerHTML =
      (loadError ? '<div class="banner banner--warn"><span class="banner__icon" aria-hidden="true">◉</span><span><strong>Les actualités n\'ont pas pu être chargées.</strong> ' + esc(loadError) + '</span></div>' : '') +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Actualités &amp; Recettes</h2><p class="panel__sub">Racontez les petites nouvelles et les recettes de La Ferme Savoyarde.</p></div><button class="admin-btn admin-btn--solid" type="button" data-post-new>+ Créer une actualité</button></div>' +
        '<div class="admin-filters" data-post-filters></div>' +
        '<div class="admin-field"><label for="posts-search" class="admin-hint">Rechercher</label><input class="admin-input" id="posts-search" type="search" placeholder="Titre de l\'actualité…"></div>' +
        '<div class="post-list" data-posts-list></div>' +
      '</div>';

    renderFilters();
    renderList();

    el.querySelector("[data-post-new]").addEventListener("click", function () {
      state.editingPost = null; state.postImageData = null; state.postBlocks = null;
      state.view = "post"; renderApp();
    });
    el.querySelector("[data-post-filters]").addEventListener("click", function (event) {
      var btn = event.target.closest("[data-post-filter]");
      if (!btn) return;
      filter = btn.getAttribute("data-post-filter");
      renderFilters(); renderList();
    });
    el.querySelector("#posts-search").addEventListener("input", function (event) { query = event.target.value.trim().toLowerCase(); renderList(); });

    el.querySelector("[data-posts-list]").addEventListener("click", async function (event) {
      var target = event.target;
      var edit = target.closest("[data-post-edit]");
      if (edit) {
        state.editingPost = posts.find(function (post) { return post.id === edit.getAttribute("data-post-edit"); }) || null;
        state.postImageData = null; state.postBlocks = null;
        state.view = "postEdit"; renderApp();
        return;
      }
      var toggle = target.closest("[data-post-toggle]");
      if (toggle) {
        var post = posts.find(function (item) { return item.id === toggle.getAttribute("data-post-toggle"); });
        if (!post) return;
        var next = toggle.getAttribute("data-post-next");
        try {
          if (next === "draft") await api("/posts/" + encodeURIComponent(post.id) + "/status", { method: "PATCH", body: JSON.stringify({ status: "draft" }) });
          else await api("/posts/" + encodeURIComponent(post.id) + "/status", { method: "PATCH", body: JSON.stringify({ status: "published", publishedAt: new Date().toISOString() }) });
          toast(next === "draft" ? "Actualité repassée en brouillon." : "Actualité publiée.");
          renderApp();
        } catch (error) { toast(error.message); }
        return;
      }
      var archive = target.closest("[data-post-archive]");
      if (archive) {
        if (!window.confirm("Archiver cette actualité ? Elle ne sera plus visible sur le site public.")) return;
        try { await api("/posts/" + encodeURIComponent(archive.getAttribute("data-post-archive")) + "/status", { method: "PATCH", body: JSON.stringify({ status: "archived" }) }); toast("Actualité archivée."); renderApp(); }
        catch (error) { toast(error.message); }
        return;
      }
      var remove = target.closest("[data-post-delete]");
      if (remove) {
        if (!window.confirm("Supprimer définitivement cette actualité ? Préférez l'archivage si vous souhaitez la conserver.")) return;
        try { await api("/posts/" + encodeURIComponent(remove.getAttribute("data-post-delete")), { method: "DELETE" }); toast("Actualité supprimée."); renderApp(); }
        catch (error) { toast(error.message); }
      }
    });
  }

  function viewPostForm(el) {
    var p = state.editingPost || {};
    var isEdit = Boolean(p.id);
    var blocks = Array.isArray(state.postBlocks)
      ? state.postBlocks.map(function (block) { return Object.assign({}, block); })
      : (Array.isArray(p.body) && p.body.length ? p.body.map(function (block) { return Object.assign({}, block); }) : [{ type: "p", text: "" }]);
    state.postBlocks = blocks;
    var categories = state.postCategories || POST_CATEGORIES;
    var BLOCK_TYPES = [["p", "Paragraphe"], ["h2", "Titre"], ["h3", "Sous-titre"], ["ul", "Liste à puces"], ["quote", "Citation"], ["link", "Lien"], ["image", "Photo"]];

    function typeOptions(selected) {
      return BLOCK_TYPES.map(function (item) { return '<option value="' + item[0] + '"' + (selected === item[0] ? " selected" : "") + '>' + esc(item[1]) + '</option>'; }).join("");
    }

    function blockMarkup(block, index) {
      var type = block.type || "p";
      var control = "";
      if (type === "ul") {
        control = '<textarea data-block-text rows="4" placeholder="Un élément par ligne">' + esc((block.items || []).join("\n")) + '</textarea>';
      } else if (type === "link") {
        control = '<div class="admin-grid admin-grid--2"><input data-block-text value="' + esc(block.text || "") + '" placeholder="Texte du lien"><input data-block-href value="' + esc(block.href || "") + '" placeholder="https://… ou /page.html"></div>';
      } else if (type === "image") {
        control = '<div class="image-drop image-drop--compact"><div class="image-drop__preview">' + (block.src ? '<img src="' + esc(block.src) + '" alt="">' : "Aucune photo") + '</div>' +
          '<div><label class="admin-btn admin-btn--ghost admin-btn--small" for="block-image-' + index + '">Choisir une photo</label><input id="block-image-' + index + '" data-block-image type="file" accept="image/jpeg,image/png,image/webp" hidden>' +
          '<input class="admin-input" data-block-alt value="' + esc(block.alt || "") + '" placeholder="Description de la photo (accessibilité)"></div></div>';
      } else {
        control = '<textarea data-block-text rows="3" placeholder="Texte…">' + esc(block.text || "") + '</textarea>' +
          (type === "p" || type === "h2" || type === "h3" || type === "quote"
            ? '<div class="block-tools"><button type="button" class="admin-btn admin-btn--ghost admin-btn--small" data-format="bold">Gras</button><button type="button" class="admin-btn admin-btn--ghost admin-btn--small" data-format="link">Lien</button><span class="admin-hint">ou **gras** · [texte](https://…)</span></div>'
            : "");
      }
      return '<div class="post-block" data-block="' + index + '">' +
        '<div class="post-block__head"><select class="admin-input" data-block-type aria-label="Type de bloc">' + typeOptions(type) + '</select>' +
          '<div class="post-block__tools"><button type="button" class="admin-btn admin-btn--ghost admin-btn--small" data-block-up aria-label="Monter">↑</button><button type="button" class="admin-btn admin-btn--ghost admin-btn--small" data-block-down aria-label="Descendre">↓</button><button type="button" class="admin-btn admin-btn--danger admin-btn--small" data-block-remove>Retirer</button></div>' +
        '</div>' + control + '</div>';
    }

    el.innerHTML =
      '<form class="panel admin-form" data-post-form novalidate>' +
        '<div class="panel__head"><div><h2 class="panel__title">' + (isEdit ? "Modifier « " + esc(p.title) + " »" : "Créer une actualité") + '</h2><p class="panel__sub">Les contenus enregistrés ici remplacent les anciens contenus statiques du journal sur le site public.</p></div><span class="erp-badge ' + (isEdit ? "is-on" : "is-off") + '">' + (isEdit ? esc(POST_STATUS[p.status] || p.status) : "Nouvelle") + '</span></div>' +

        '<fieldset class="admin-form__section"><legend>Informations</legend><div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="post-title">Titre *</label><input id="post-title" name="title" value="' + esc(p.title || "") + '" required></div>' +
          '<div class="admin-field"><label for="post-category">Catégorie</label><input id="post-category" name="category" list="post-category-list" value="' + esc(p.category || "Actualité de la ferme") + '"><datalist id="post-category-list">' + categories.map(function (category) { return '<option value="' + esc(category) + '"></option>'; }).join("") + '</datalist></div>' +
          '<div class="admin-field"><label for="post-date">Date de publication (heure de Paris)</label><input id="post-date" name="publishedAt" type="datetime-local" value="' + esc(p.publishedAtLocal || "") + '"><p class="admin-hint">Vide = publication immédiate. Une date future programme l\'actualité.</p></div>' +
        '</div>' +
        '<div class="admin-field"><label for="post-excerpt">Résumé court</label><textarea id="post-excerpt" name="excerpt" rows="2" maxlength="600">' + esc(p.excerpt || "") + '</textarea></div>' +
        '</fieldset>' +

        '<fieldset class="admin-form__section"><legend>Photo principale</legend>' +
          '<div class="image-drop"><div class="image-drop__preview" data-post-image-preview>' + (p.image ? '<img src="' + esc(p.image) + '" alt="">' : "Aucune image") + '</div>' +
            '<div><label class="admin-btn admin-btn--ghost admin-btn--small" for="post-image">Choisir une photo</label><input id="post-image" data-post-image type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-post-image-remove>Retirer</button><p class="image-drop__hint">JPEG, PNG ou WebP · 2 Mo maximum · formats carte et page détail.</p></div>' +
          '</div>' +
        '</fieldset>' +

        '<fieldset class="admin-form__section"><legend>Contenu complet</legend><div data-post-blocks>' + blocks.map(blockMarkup).join("") + '</div>' +
          '<div class="admin-actions"><select class="admin-input admin-input--inline" data-new-block-type>' + typeOptions("p") + '</select><button type="button" class="admin-btn admin-btn--ghost admin-btn--small" data-add-block>Ajouter un bloc</button></div>' +
        '</fieldset>' +

        '<fieldset class="admin-form__section"><legend>Prévisualisation avant publication</legend><div data-post-preview></div></fieldset>' +

        '<p class="admin-error" data-post-error></p>' +
        '<div class="admin-actions">' +
          '<button class="admin-btn admin-btn--solid" type="button" data-post-publish>Publier l\'actualité</button>' +
          '<button class="admin-btn" type="button" data-post-draft>Enregistrer en brouillon</button>' +
          (isEdit ? '<button class="admin-btn admin-btn--danger" type="button" data-post-archive>Archiver</button><button class="admin-btn admin-btn--danger" type="button" data-post-delete>Supprimer</button>' : "") +
          '<span class="admin-actions__spacer"></span><button class="admin-btn admin-btn--ghost" type="button" data-post-cancel>Annuler</button>' +
        '</div>' +
      '</form>';

    var form = el.querySelector("[data-post-form]");
    var blocksWrap = form.querySelector("[data-post-blocks]");
    var errorEl = form.querySelector("[data-post-error]");
    var previewEl = form.querySelector("[data-post-preview]");

    function readBlocksFromDom() {
      var rows = blocksWrap.querySelectorAll("[data-block]");
      blocks = Array.prototype.map.call(rows, function (row) {
        var index = Number(row.getAttribute("data-block"));
        var type = row.querySelector("[data-block-type]").value;
        var previous = blocks[index] || {};
        var block = { type: type };
        if (type === "ul") {
          block.items = String(row.querySelector("[data-block-text]").value || "").split("\n").map(function (item) { return item.trim(); }).filter(Boolean);
        } else if (type === "link") {
          block.text = row.querySelector("[data-block-text]").value;
          block.href = row.querySelector("[data-block-href]").value;
        } else if (type === "image") {
          block.src = previous.src || "";
          block.alt = row.querySelector("[data-block-alt]").value;
        } else {
          block.text = row.querySelector("[data-block-text]").value;
        }
        return block;
      });
      state.postBlocks = blocks.slice();
    }

    function renderBlocks() {
      blocksWrap.innerHTML = blocks.map(blockMarkup).join("");
      refreshPreview();
    }

    function currentData() {
      readBlocksFromDom();
      var fd = new FormData(form);
      return {
        title: String(fd.get("title") || "").trim(),
        excerpt: String(fd.get("excerpt") || "").trim(),
        category: String(fd.get("category") || ""),
        publishedAt: String(fd.get("publishedAt") || ""),
        image: state.postImageData === null || typeof state.postImageData === "undefined" ? (p.image || "") : (state.postImageData || ""),
        body: blocks.slice()
      };
    }
    function refreshPreview() { previewEl.innerHTML = postPreviewMarkup(currentData()); }
    refreshPreview();

    form.addEventListener("input", function (event) {
      if (event.target.closest("[data-post-blocks]")) readBlocksFromDom();
      refreshPreview();
    });

    blocksWrap.addEventListener("change", function (event) {
      var row = event.target.closest("[data-block]");
      if (!row) return;
      var index = Number(row.getAttribute("data-block"));
      if (event.target.matches("[data-block-type]")) {
        readBlocksFromDom();
        blocks[index].type = event.target.value;
        renderBlocks();
      } else if (event.target.matches("[data-block-image]")) {
        var file = event.target.files && event.target.files[0];
        if (!file) return;
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { errorEl.textContent = "Format d'image non accepté (JPEG, PNG ou WebP)."; event.target.value = ""; return; }
        if (file.size > 2 * 1024 * 1024) { errorEl.textContent = "L'image dépasse 2 Mo."; event.target.value = ""; return; }
        var reader = new FileReader();
        reader.onload = function () {
          readBlocksFromDom();
          blocks[index].src = String(reader.result);
          renderBlocks();
        };
        reader.readAsDataURL(file);
      } else {
        readBlocksFromDom();
        refreshPreview();
      }
    });

    blocksWrap.addEventListener("click", function (event) {
      var row = event.target.closest("[data-block]");
      if (!row) return;
      var index = Number(row.getAttribute("data-block"));
      if (event.target.closest("[data-block-remove]")) {
        readBlocksFromDom(); blocks.splice(index, 1); if (!blocks.length) blocks.push({ type: "p", text: "" }); renderBlocks(); return;
      }
      if (event.target.closest("[data-block-up]")) {
        if (index === 0) return;
        readBlocksFromDom(); var up = blocks.splice(index, 1)[0]; blocks.splice(index - 1, 0, up); renderBlocks(); return;
      }
      if (event.target.closest("[data-block-down]")) {
        if (index === blocks.length - 1) return;
        readBlocksFromDom(); var down = blocks.splice(index, 1)[0]; blocks.splice(index + 1, 0, down); renderBlocks(); return;
      }
      var format = event.target.closest("[data-format]");
      if (format) {
        var textarea = row.querySelector("[data-block-text]");
        if (!textarea) return;
        var start = textarea.selectionStart;
        var end = textarea.selectionEnd;
        var value = textarea.value;
        var selected = value.slice(start, end);
        var before = format.getAttribute("data-format") === "bold" ? "**" : "[";
        var after = format.getAttribute("data-format") === "bold" ? "**" : "](https://)";
        var replacement = before + (selected || "texte") + after;
        textarea.value = value.slice(0, start) + replacement + value.slice(end);
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
        textarea.focus();
        textarea.setSelectionRange(start + before.length, start + before.length + (selected || "texte").length);
      }
    });

    form.querySelector("[data-add-block]").addEventListener("click", function () {
      readBlocksFromDom();
      var type = form.querySelector("[data-new-block-type]").value;
      blocks.push({ type: type });
      renderBlocks();
    });

    form.querySelector("[data-post-image]").addEventListener("change", function (event) {
      var file = event.target.files && event.target.files[0];
      if (!file) return;
      errorEl.textContent = "";
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { errorEl.textContent = "Format d'image non accepté (JPEG, PNG ou WebP)."; event.target.value = ""; return; }
      if (file.size > 2 * 1024 * 1024) { errorEl.textContent = "L'image dépasse 2 Mo."; event.target.value = ""; return; }
      var reader = new FileReader();
      reader.onload = function () {
        state.postImageData = String(reader.result);
        form.querySelector("[data-post-image-preview]").innerHTML = '<img src="' + esc(state.postImageData) + '" alt="Aperçu de la photo">';
        refreshPreview();
      };
      reader.readAsDataURL(file);
    });
    form.querySelector("[data-post-image-remove]").addEventListener("click", function () {
      state.postImageData = "";
      form.querySelector("[data-post-image-preview]").textContent = "Aucune image";
      refreshPreview();
    });

    async function save(status) {
      errorEl.textContent = "";
      var data = currentData();
      if (data.title.length < 2) { errorEl.textContent = "Le titre de l'actualité est requis."; return; }
      var payload = {
        title: data.title, excerpt: data.excerpt || null, category: data.category || null,
        publishedAt: data.publishedAt || null, image: data.image || null,
        body: blocks, status: status
      };
      var button = form.querySelector(status === "draft" ? "[data-post-draft]" : "[data-post-publish]");
      button.disabled = true;
      var label = button.textContent;
      button.innerHTML = '<span class="admin-btn__spinner"></span> Enregistrement…';
      try {
        var result = isEdit
          ? await api("/posts/" + encodeURIComponent(p.id), { method: "PUT", body: JSON.stringify(payload) })
          : await api("/posts", { method: "POST", body: JSON.stringify(payload) });
        var saved = result.data || {};
        toast(saved.status === "scheduled" ? "Actualité programmée pour le " + postDateLabel(saved.publishedAt) + "." : status === "draft" ? "Actualité enregistrée en brouillon." : "Actualité publiée.");
        state.view = "posts"; state.editingPost = null; state.postImageData = null; state.postBlocks = null;
        renderApp();
      } catch (error) {
        errorEl.textContent = error.message + " Aucune modification n'a été enregistrée.";
        button.disabled = false;
        button.textContent = label;
      }
    }

    form.querySelector("[data-post-draft]").addEventListener("click", function () { save("draft"); });
    form.querySelector("[data-post-publish]").addEventListener("click", function () { save("published"); });
    form.querySelector("[data-post-cancel]").addEventListener("click", function () { state.view = "posts"; state.editingPost = null; state.postImageData = null; state.postBlocks = null; renderApp(); });
    var archive = form.querySelector("[data-post-archive]");
    if (archive) archive.addEventListener("click", async function () {
      if (!window.confirm("Archiver cette actualité ? Elle ne sera plus visible sur le site public.")) return;
      try { await api("/posts/" + encodeURIComponent(p.id) + "/status", { method: "PATCH", body: JSON.stringify({ status: "archived" }) }); toast("Actualité archivée."); state.view = "posts"; state.editingPost = null; renderApp(); }
      catch (error) { errorEl.textContent = error.message; }
    });
    var remove = form.querySelector("[data-post-delete]");
    if (remove) remove.addEventListener("click", async function () {
      if (!window.confirm("Supprimer définitivement cette actualité ? Préférez l'archivage si vous souhaitez la conserver.")) return;
      try { await api("/posts/" + encodeURIComponent(p.id), { method: "DELETE" }); toast("Actualité supprimée."); state.view = "posts"; state.editingPost = null; renderApp(); }
      catch (error) { errorEl.textContent = error.message; }
    });
  }

  /* ------------------------------------------- Événements & activités */
  function imageEditor(form, initialImage, initialGallery, onChange) {
    var imageData = null;
    var gallery = (initialGallery || []).slice();
    var preview = form.querySelector("[data-image-preview]");
    var galleryWrap = form.querySelector("[data-gallery-preview]");
    var errorEl = form.querySelector("[data-form-error]");

    function currentImage() { return imageData === null ? (initialImage || null) : (imageData || null); }
    function galleryMarkup() {
      if (!gallery.length) return '<p class="admin-hint">Aucune photo de galerie.</p>';
      return '<div class="admin-gallery">' + gallery.map(function (src, index) {
        return '<figure class="admin-gallery__item"><img src="' + esc(src) + '" alt=""><button type="button" class="admin-gallery__remove" data-gallery-remove="' + index + '" aria-label="Retirer cette photo">×</button></figure>';
      }).join("") + '</div>';
    }
    function paintImage() {
      if (!preview) return;
      preview.innerHTML = currentImage() ? '<img src="' + esc(currentImage()) + '" alt="">' : "Aucune image";
    }
    function paintGallery() { if (galleryWrap) galleryWrap.innerHTML = galleryMarkup(); }
    paintImage();
    paintGallery();

    var imageInput = form.querySelector("[data-image-input]");
    if (imageInput) imageInput.addEventListener("change", function (event) {
      var file = event.target.files && event.target.files[0];
      if (!file) return;
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { errorEl.textContent = "Format d'image non accepté (JPEG, PNG ou WebP)."; event.target.value = ""; return; }
      if (file.size > 2 * 1024 * 1024) { errorEl.textContent = "L'image dépasse 2 Mo."; event.target.value = ""; return; }
      var reader = new FileReader();
      reader.onload = function () { imageData = String(reader.result); paintImage(); if (onChange) onChange(); };
      reader.readAsDataURL(file);
    });
    var imageRemove = form.querySelector("[data-image-remove]");
    if (imageRemove) imageRemove.addEventListener("click", function () { imageData = ""; paintImage(); if (onChange) onChange(); });

    var galleryInput = form.querySelector("[data-gallery-input]");
    if (galleryInput) galleryInput.addEventListener("change", function (event) {
      var files = Array.prototype.slice.call(event.target.files || []);
      event.target.value = "";
      files.forEach(function (file) {
        if (gallery.length >= 8) { errorEl.textContent = "La galerie est limitée à 8 photos."; return; }
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { errorEl.textContent = "Format d'image non accepté (JPEG, PNG ou WebP)."; return; }
        if (file.size > 2 * 1024 * 1024) { errorEl.textContent = "Une image de la galerie dépasse 2 Mo."; return; }
        var reader = new FileReader();
        reader.onload = function () {
          if (gallery.length >= 8) return;
          gallery.push(String(reader.result));
          paintGallery();
          if (onChange) onChange();
        };
        reader.readAsDataURL(file);
      });
    });
    if (galleryWrap) galleryWrap.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-gallery-remove]");
      if (!btn) return;
      gallery.splice(Number(btn.getAttribute("data-gallery-remove")), 1);
      paintGallery();
      if (onChange) onChange();
    });

    return { image: currentImage, gallery: function () { return gallery.slice(); } };
  }

  function eventPreviewMarkup(data) {
    var date = data.date ? marketDate(data.date) : "";
    var hours = [marketTime(data.startTime), marketTime(data.endTime)].filter(Boolean).join(" – ");
    var place = [data.place, data.city].filter(Boolean).join(" · ");
    return '<article class="post-preview">' +
      (data.image ? '<figure class="post-preview__media"><img src="' + esc(data.image) + '" alt=""></figure>' : "") +
      '<div class="post-preview__body">' +
        '<span class="post-preview__tag">Événement</span>' +
        '<h2 class="post-preview__title">' + esc(data.title || "Titre de l'événement") + '</h2>' +
        '<p class="post-preview__meta">' + esc([date, hours].filter(Boolean).join(" · ") || "Date à définir") + '</p>' +
        (place ? '<p class="post-preview__excerpt">' + esc(place) + '</p>' : "") +
        (data.description ? '<p>' + esc(data.description) + '</p>' : "") +
        (data.longDescription ? '<p>' + esc(data.longDescription) + '</p>' : "") +
        (data.practicalInfo ? '<p><strong>Infos pratiques :</strong> ' + esc(data.practicalInfo) + '</p>' : "") +
        (data.actionLabel && data.actionUrl ? '<p><span class="admin-btn admin-btn--small">' + esc(data.actionLabel) + '</span></p>' : "") +
        '<p class="post-preview__note">Aperçu indicatif : seuls les champs renseignés apparaîtront.</p>' +
      '</div>' +
    '</article>';
  }

  function activityPreviewMarkup(data) {
    var price = data.quoted ? "Sur devis" : typeof data.price === "number" ? money(data.price) : "";
    return '<article class="post-preview">' +
      (data.image ? '<figure class="post-preview__media"><img src="' + esc(data.image) + '" alt=""></figure>' : "") +
      '<div class="post-preview__body">' +
        '<span class="post-preview__tag">' + esc(data.category || "Activité") + '</span>' +
        '<h2 class="post-preview__title">' + esc(data.name || "Nom de l'activité") + '</h2>' +
        '<p class="post-preview__meta">' + esc([data.ageRange, data.duration, data.capacity].filter(Boolean).join(" · ") || "Informations à compléter") + '</p>' +
        (price ? '<p class="post-preview__excerpt">' + esc(price) + '</p>' : "") +
        (data.description ? '<p>' + esc(data.description) + '</p>' : "") +
        (data.conditions ? '<p><strong>Conditions :</strong> ' + esc(data.conditions) + '</p>' : "") +
        '<p class="post-preview__note">' + (data.availability ? "Activité disponible." : "Activité indisponible.") + ' Aperçu indicatif.</p>' +
      '</div>' +
    '</article>';
  }

  async function viewEventsAdmin(el) {
    var tab = state.eventTab || "events";
    el.innerHTML = '<div class="panel"><p class="admin-hint">Chargement…</p></div>';
    var events = [];
    var activities = [];
    var loadError = "";
    try {
      if (tab === "events") { var eventData = await api("/events"); events = (eventData.data && eventData.data.events) || []; state.events = events; }
      else { var activityData = await api("/activities"); activities = (activityData.data && activityData.data.activities) || []; state.activities = activities; }
    } catch (error) { loadError = error.message; }

    function eventRow(event) {
      var stateLabel = EVENT_STATE[event.state] || EVENT_STATE.draft;
      return '<article class="post-row">' +
        '<div class="post-row__thumb">' + (event.image ? '<img src="' + esc(event.image) + '" alt="">' : '<span aria-hidden="true">❖</span>') + '</div>' +
        '<div class="post-row__body">' +
          '<div class="post-row__title">' + esc(event.title) + '<span class="admin-table__tag">' + esc(stateLabel) + '</span></div>' +
          '<div class="post-row__meta">' + esc([marketDate(event.date), marketHours(event)].filter(Boolean).join(" · ")) + (event.city || event.place ? " · " + esc([event.place, event.city].filter(Boolean).join(" · ")) : "") + '</div>' +
        '</div>' +
        '<div class="post-row__actions">' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-event-edit="' + esc(event.id) + '">Modifier</button>' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-event-toggle="' + esc(event.id) + '" data-next-status="' + (event.status === "published" ? "draft" : "published") + '">' + (event.status === "published" ? "Dépublier" : "Publier") + '</button>' +
          (event.status !== "archived" ? '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-event-archive="' + esc(event.id) + '">Archiver</button>' : "") +
          '<button class="admin-btn admin-btn--danger admin-btn--small" type="button" data-event-delete="' + esc(event.id) + '">Supprimer</button>' +
        '</div>' +
      '</article>';
    }

    function activityRow(activity) {
      var price = activity.quoted ? "Sur devis" : typeof activity.price === "number" ? money(activity.price) : "";
      return '<article class="post-row">' +
        '<div class="post-row__thumb">' + (activity.image ? '<img src="' + esc(activity.image) + '" alt="">' : '<span aria-hidden="true">✿</span>') + '</div>' +
        '<div class="post-row__body">' +
          '<div class="post-row__title">' + esc(activity.name) + '<span class="admin-table__tag">' + esc(POST_STATUS[activity.status] || activity.status) + '</span>' + (activity.availability ? "" : '<span class="admin-table__tag">Indisponible</span>') + '</div>' +
          '<div class="post-row__meta">' + esc([activity.ageRange, activity.duration, activity.capacity].filter(Boolean).join(" · ") || "Informations à compléter") + (price ? " · " + esc(price) : "") + '</div>' +
        '</div>' +
        '<div class="post-row__actions">' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-activity-edit="' + esc(activity.id) + '">Modifier</button>' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-activity-toggle="' + esc(activity.id) + '" data-next-status="' + (activity.status === "published" ? "draft" : "published") + '">' + (activity.status === "published" ? "Dépublier" : "Publier") + '</button>' +
          (activity.status !== "archived" ? '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-activity-archive="' + esc(activity.id) + '">Archiver</button>' : "") +
          '<button class="admin-btn admin-btn--danger admin-btn--small" type="button" data-activity-delete="' + esc(activity.id) + '">Supprimer</button>' +
        '</div>' +
      '</article>';
    }

    el.innerHTML =
      (loadError ? '<div class="banner banner--warn"><span class="banner__icon" aria-hidden="true">◉</span><span><strong>Chargement impossible.</strong> ' + esc(loadError) + '</span></div>' : '') +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Événements & activités</h2><p class="panel__sub">Marchés, ateliers, portes ouvertes et prestations : gérez les rendez-vous et les activités proposées.</p></div><button class="admin-btn admin-btn--solid" type="button" data-event-new>' + (tab === "events" ? "Ajouter un événement" : "Ajouter une activité") + '</button></div>' +
        '<div class="admin-filters"><button type="button" class="admin-filter' + (tab === "events" ? " is-active" : "") + '" data-event-tab="events">Événements</button><button type="button" class="admin-filter' + (tab === "activities" ? " is-active" : "") + '" data-event-tab="activities">Activités proposées</button></div>' +
        '<div class="post-list" data-events-list>' +
          (tab === "events"
            ? (events.length ? events.map(eventRow).join("") : '<div class="empty-panel"><strong>Aucun événement</strong><p>Créez un événement à venir ou un souvenir d\'un événement passé.</p></div>')
            : (activities.length ? activities.map(activityRow).join("") : '<div class="empty-panel"><strong>Aucune activité</strong><p>Présentez vos ateliers et animations pour permettre une demande de devis.</p></div>')) +
        '</div>' +
      '</div>';

    el.querySelectorAll("[data-event-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () { state.eventTab = btn.getAttribute("data-event-tab"); renderApp(); });
    });
    el.querySelector("[data-event-new]").addEventListener("click", function () {
      if (tab === "events") { state.editingEvent = null; state.view = "event"; }
      else { state.editingActivity = null; state.view = "activity"; }
      renderApp();
    });
    el.querySelector("[data-events-list]").addEventListener("click", async function (event) {
      var target = event.target;
      var edit = target.closest("[data-event-edit]");
      if (edit) { state.editingEvent = events.find((item) => item.id === edit.getAttribute("data-event-edit")) || null; state.view = "eventEdit"; renderApp(); return; }
      var activityEdit = target.closest("[data-activity-edit]");
      if (activityEdit) { state.editingActivity = activities.find((item) => item.id === activityEdit.getAttribute("data-activity-edit")) || null; state.view = "activityEdit"; renderApp(); return; }
      var toggle = target.closest("[data-event-toggle],[data-activity-toggle]");
      if (toggle) {
        var isEvent = toggle.hasAttribute("data-event-toggle");
        var id = toggle.getAttribute(isEvent ? "data-event-toggle" : "data-activity-toggle");
        var nextStatus = toggle.getAttribute("data-next-status");
        try {
          await api((isEvent ? "/events/" : "/activities/") + encodeURIComponent(id) + "/status", { method: "PATCH", body: JSON.stringify({ status: nextStatus }) });
          toast("Statut mis à jour.");
          renderApp();
        } catch (error) { toast(error.message); }
        return;
      }
      var archive = target.closest("[data-event-archive],[data-activity-archive]");
      if (archive) {
        if (!window.confirm("Archiver cet élément ? Il restera consultable dans les souvenirs.")) return;
        var archiveId = archive.getAttribute("data-event-archive") || archive.getAttribute("data-activity-archive");
        try {
          await api((archive.hasAttribute("data-event-archive") ? "/events/" : "/activities/") + encodeURIComponent(archiveId) + "/status", { method: "PATCH", body: JSON.stringify({ status: "archived" }) });
          toast("Archivé.");
          renderApp();
        } catch (error) { toast(error.message); }
        return;
      }
      var remove = target.closest("[data-event-delete],[data-activity-delete]");
      if (remove) {
        if (!window.confirm("Supprimer définitivement ? L'archivage est préférable pour garder un souvenir.")) return;
        var removeId = remove.getAttribute("data-event-delete") || remove.getAttribute("data-activity-delete");
        try {
          await api((remove.hasAttribute("data-event-delete") ? "/events/" : "/activities/") + encodeURIComponent(removeId), { method: "DELETE" });
          toast("Supprimé.");
          renderApp();
        } catch (error) { toast(error.message); }
      }
    });
  }

  function viewEventForm(el) {
    var event = state.editingEvent || {};
    var isEdit = Boolean(event.id);
    el.innerHTML =
      '<form class="panel admin-form" data-event-form novalidate>' +
        '<div class="panel__head"><div><h2 class="panel__title">' + (isEdit ? "Modifier « " + esc(event.title) + " »" : "Ajouter un événement") + '</h2><p class="panel__sub">À venir, terminé ou archivé : l\'état est déduit de la date sans supprimer l\'événement.</p></div></div>' +
        '<fieldset class="admin-form__section"><legend>Événement</legend><div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="e-title">Titre *</label><input id="e-title" name="title" value="' + esc(event.title || "") + '" required></div>' +
          '<div class="admin-field"><label for="e-date">Date *</label><input id="e-date" name="date" type="date" value="' + esc(event.date || "") + '" required></div>' +
          '<div class="admin-field"><label for="e-start">Heure de début</label><input id="e-start" name="startTime" type="time" value="' + esc(event.startTime || "") + '"></div>' +
          '<div class="admin-field"><label for="e-end">Heure de fin</label><input id="e-end" name="endTime" type="time" value="' + esc(event.endTime || "") + '"></div>' +
          '<div class="admin-field"><label for="e-place">Lieu</label><input id="e-place" name="place" value="' + esc(event.place || "") + '" placeholder="Salle des fêtes, place du village…"></div>' +
          '<div class="admin-field"><label for="e-city">Ville</label><input id="e-city" name="city" value="' + esc(event.city || "") + '"></div>' +
          '<div class="admin-field"><label for="e-postal">Code postal</label><input id="e-postal" name="postalCode" value="' + esc(event.postalCode || "") + '"></div>' +
          '<div class="admin-field"><label for="e-address">Adresse</label><input id="e-address" name="address" value="' + esc(event.address || "") + '"></div>' +
        '</div></fieldset>' +
        '<fieldset class="admin-form__section"><legend>Présentation</legend>' +
          '<div class="admin-field"><label for="e-description">Description courte</label><textarea id="e-description" name="description" rows="2">' + esc(event.description || "") + '</textarea></div>' +
          '<div class="admin-field"><label for="e-long">Description complète</label><textarea id="e-long" name="longDescription" rows="4">' + esc(event.longDescription || "") + '</textarea></div>' +
          '<div class="admin-field"><label for="e-practical">Infos pratiques</label><textarea id="e-practical" name="practicalInfo" rows="2" placeholder="Entrée libre, réservation conseillée…">' + esc(event.practicalInfo || "") + '</textarea></div>' +
          '<div class="admin-grid admin-grid--2"><div class="admin-field"><label for="e-action-label">Bouton d\'action (libellé)</label><input id="e-action-label" name="actionLabel" value="' + esc(event.actionLabel || "") + '"></div>' +
          '<div class="admin-field"><label for="e-action-url">Bouton d\'action (lien)</label><input id="e-action-url" name="actionUrl" value="' + esc(event.actionUrl || "") + '" placeholder="https://… ou /page.html"></div></div>' +
        '</fieldset>' +
        '<fieldset class="admin-form__section"><legend>Photos</legend>' +
          '<div class="image-drop"><div class="image-drop__preview" data-image-preview></div><div><label class="admin-btn admin-btn--ghost admin-btn--small" for="e-image">Choisir la photo principale</label><input id="e-image" data-image-input type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-image-remove>Retirer</button><p class="image-drop__hint">JPEG, PNG ou WebP · 2 Mo maximum.</p></div></div>' +
          '<div class="image-drop"><div><label class="admin-btn admin-btn--ghost admin-btn--small" for="e-gallery">Ajouter des photos à la galerie</label><input id="e-gallery" data-gallery-input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden><p class="image-drop__hint">8 photos maximum.</p></div></div>' +
          '<div data-gallery-preview></div>' +
        '</fieldset>' +
        '<fieldset class="admin-form__section"><legend>Prévisualisation avant publication</legend><div data-event-preview></div></fieldset>' +
        '<p class="admin-error" data-form-error></p>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="button" data-event-publish>Publier l\'événement</button><button class="admin-btn" type="button" data-event-draft>Enregistrer en brouillon</button>' +
          (isEdit ? '<button class="admin-btn admin-btn--danger" type="button" data-event-archive>Archiver</button><button class="admin-btn admin-btn--danger" type="button" data-event-delete>Supprimer</button>' : "") +
          '<span class="admin-actions__spacer"></span><button class="admin-btn admin-btn--ghost" type="button" data-event-back>Annuler</button></div>' +
      '</form>';

    var form = el.querySelector("[data-event-form]");
    var errorEl = form.querySelector("[data-form-error]");
    var previewEl = form.querySelector("[data-event-preview]");
    var images = imageEditor(form, event.image, event.gallery, refreshPreview);

    function currentData() {
      var fd = new FormData(form);
      return {
        title: String(fd.get("title") || "").trim(),
        date: String(fd.get("date") || ""),
        startTime: String(fd.get("startTime") || ""),
        endTime: String(fd.get("endTime") || ""),
        place: String(fd.get("place") || "").trim(),
        city: String(fd.get("city") || "").trim(),
        postalCode: String(fd.get("postalCode") || "").trim(),
        address: String(fd.get("address") || "").trim(),
        description: String(fd.get("description") || "").trim(),
        longDescription: String(fd.get("longDescription") || "").trim(),
        practicalInfo: String(fd.get("practicalInfo") || "").trim(),
        actionLabel: String(fd.get("actionLabel") || "").trim(),
        actionUrl: String(fd.get("actionUrl") || "").trim(),
        image: images.image()
      };
    }
    function refreshPreview() { previewEl.innerHTML = eventPreviewMarkup(currentData()); }
    refreshPreview();
    form.addEventListener("input", refreshPreview);
    form.addEventListener("change", refreshPreview);

    async function save(status) {
      errorEl.textContent = "";
      var data = currentData();
      if (data.title.length < 2 || !data.date) { errorEl.textContent = "Le titre et la date sont requis."; return; }
      var payload = Object.assign(data, { status: status, gallery: images.gallery() });
      var button = form.querySelector(status === "draft" ? "[data-event-draft]" : "[data-event-publish]");
      button.disabled = true;
      var label = button.textContent;
      button.innerHTML = '<span class="admin-btn__spinner"></span> Enregistrement…';
      try {
        if (isEdit) await api("/events/" + encodeURIComponent(event.id), { method: "PUT", body: JSON.stringify(payload) });
        else await api("/events", { method: "POST", body: JSON.stringify(payload) });
        toast(status === "draft" ? "Événement enregistré en brouillon." : "Événement publié.");
        state.view = "events"; state.editingEvent = null; state.eventTab = "events";
        renderApp();
      } catch (error) {
        errorEl.textContent = error.message + " Aucune modification n'a été enregistrée.";
        button.disabled = false;
        button.textContent = label;
      }
    }
    form.querySelector("[data-event-publish]").addEventListener("click", function () { save("published"); });
    form.querySelector("[data-event-draft]").addEventListener("click", function () { save("draft"); });
    form.querySelector("[data-event-back]").addEventListener("click", function () { state.view = "events"; state.editingEvent = null; renderApp(); });
    var archive = form.querySelector("[data-event-archive]");
    if (archive) archive.addEventListener("click", async function () {
      if (!window.confirm("Archiver cet événement ? Il restera consultable dans « Nos souvenirs ».")) return;
      try { await api("/events/" + encodeURIComponent(event.id) + "/status", { method: "PATCH", body: JSON.stringify({ status: "archived" }) }); toast("Événement archivé."); state.view = "events"; state.editingEvent = null; renderApp(); }
      catch (error) { errorEl.textContent = error.message; }
    });
    var remove = form.querySelector("[data-event-delete]");
    if (remove) remove.addEventListener("click", async function () {
      if (!window.confirm("Supprimer définitivement cet événement ? L'archivage est préférable pour garder un souvenir.")) return;
      try { await api("/events/" + encodeURIComponent(event.id), { method: "DELETE" }); toast("Événement supprimé."); state.view = "events"; state.editingEvent = null; renderApp(); }
      catch (error) { errorEl.textContent = error.message; }
    });
  }

  function viewActivityForm(el) {
    var activity = state.editingActivity || {};
    var isEdit = Boolean(activity.id);
    el.innerHTML =
      '<form class="panel admin-form" data-activity-form novalidate>' +
        '<div class="panel__head"><div><h2 class="panel__title">' + (isEdit ? "Modifier « " + esc(activity.name) + " »" : "Ajouter une activité") + '</h2><p class="panel__sub">Ateliers, animations privées ou prestations sur demande : la fiche publique propose un devis via le formulaire de contact.</p></div></div>' +
        '<fieldset class="admin-form__section"><legend>Activité</legend><div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="a-name">Nom *</label><input id="a-name" name="name" value="' + esc(activity.name || "") + '" required></div>' +
          '<div class="admin-field"><label for="a-category">Catégorie</label><input id="a-category" name="category" value="' + esc(activity.category || "") + '" placeholder="Atelier enfants, atelier confitures…"></div>' +
          '<div class="admin-field"><label for="a-age">Âge conseillé</label><input id="a-age" name="ageRange" value="' + esc(activity.ageRange || "") + '" placeholder="6 à 12 ans"></div>' +
          '<div class="admin-field"><label for="a-duration">Durée</label><input id="a-duration" name="duration" value="' + esc(activity.duration || "") + '" placeholder="2 h"></div>' +
          '<div class="admin-field"><label for="a-capacity">Nombre de participants</label><input id="a-capacity" name="capacity" value="' + esc(activity.capacity || "") + '" placeholder="8 enfants"></div>' +
          '<div class="admin-field"><label for="a-price">Tarif (€)</label><input id="a-price" name="price" type="number" min="0" step="0.01" value="' + (typeof activity.price === "number" ? activity.price : "") + '"><p class="admin-hint">Laissez vide si le tarif n\'est pas communiqué.</p></div>' +
        '</div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<label class="switch" for="a-quoted"><input id="a-quoted" name="quoted" type="checkbox"' + (activity.quoted ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Afficher « Sur devis »</span></label>' +
          '<label class="switch" for="a-availability"><input id="a-availability" name="availability" type="checkbox"' + (activity.availability !== false ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Disponibilité activée</span></label>' +
        '</div></fieldset>' +
        '<fieldset class="admin-form__section"><legend>Présentation</legend>' +
          '<div class="admin-field"><label for="a-description">Description courte</label><textarea id="a-description" name="description" rows="2">' + esc(activity.description || "") + '</textarea></div>' +
          '<div class="admin-field"><label for="a-long">Description complète</label><textarea id="a-long" name="longDescription" rows="4">' + esc(activity.longDescription || "") + '</textarea></div>' +
          '<div class="admin-field"><label for="a-conditions">Conditions d\'accueil / réservation</label><textarea id="a-conditions" name="conditions" rows="2">' + esc(activity.conditions || "") + '</textarea></div>' +
        '</fieldset>' +
        '<fieldset class="admin-form__section"><legend>Photos</legend>' +
          '<div class="image-drop"><div class="image-drop__preview" data-image-preview></div><div><label class="admin-btn admin-btn--ghost admin-btn--small" for="a-image">Choisir la photo principale</label><input id="a-image" data-image-input type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-image-remove>Retirer</button><p class="image-drop__hint">JPEG, PNG ou WebP · 2 Mo maximum.</p></div></div>' +
          '<div class="image-drop"><div><label class="admin-btn admin-btn--ghost admin-btn--small" for="a-gallery">Ajouter des photos à la galerie</label><input id="a-gallery" data-gallery-input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden><p class="image-drop__hint">8 photos maximum.</p></div></div>' +
          '<div data-gallery-preview></div>' +
        '</fieldset>' +
        '<fieldset class="admin-form__section"><legend>Prévisualisation avant publication</legend><div data-activity-preview></div></fieldset>' +
        '<p class="admin-error" data-form-error></p>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="button" data-activity-publish>Publier l\'activité</button><button class="admin-btn" type="button" data-activity-draft>Enregistrer en brouillon</button>' +
          (isEdit ? '<button class="admin-btn admin-btn--danger" type="button" data-activity-archive>Archiver</button><button class="admin-btn admin-btn--danger" type="button" data-activity-delete>Supprimer</button>' : "") +
          '<span class="admin-actions__spacer"></span><button class="admin-btn admin-btn--ghost" type="button" data-activity-back>Annuler</button></div>' +
      '</form>';

    var form = el.querySelector("[data-activity-form]");
    var errorEl = form.querySelector("[data-form-error]");
    var previewEl = form.querySelector("[data-activity-preview]");
    var images = imageEditor(form, activity.image, activity.gallery, refreshPreview);

    function currentData() {
      var fd = new FormData(form);
      return {
        name: String(fd.get("name") || "").trim(),
        category: String(fd.get("category") || "").trim(),
        ageRange: String(fd.get("ageRange") || "").trim(),
        duration: String(fd.get("duration") || "").trim(),
        capacity: String(fd.get("capacity") || "").trim(),
        price: fd.get("price") === "" ? null : Number(fd.get("price")),
        quoted: form.querySelector("[name=quoted]").checked,
        availability: form.querySelector("[name=availability]").checked,
        description: String(fd.get("description") || "").trim(),
        conditions: String(fd.get("conditions") || "").trim(),
        image: images.image()
      };
    }
    function refreshPreview() { previewEl.innerHTML = activityPreviewMarkup(currentData()); }
    refreshPreview();
    form.addEventListener("input", refreshPreview);
    form.addEventListener("change", refreshPreview);

    async function save(status) {
      errorEl.textContent = "";
      var data = currentData();
      if (data.name.length < 2) { errorEl.textContent = "Le nom de l'activité est requis."; return; }
      var payload = Object.assign(data, { longDescription: String(form.querySelector("[name=longDescription]").value || "").trim(), status: status, gallery: images.gallery() });
      var button = form.querySelector(status === "draft" ? "[data-activity-draft]" : "[data-activity-publish]");
      button.disabled = true;
      var label = button.textContent;
      button.innerHTML = '<span class="admin-btn__spinner"></span> Enregistrement…';
      try {
        if (isEdit) await api("/activities/" + encodeURIComponent(activity.id), { method: "PUT", body: JSON.stringify(payload) });
        else await api("/activities", { method: "POST", body: JSON.stringify(payload) });
        toast(status === "draft" ? "Activité enregistrée en brouillon." : "Activité publiée.");
        state.view = "events"; state.editingActivity = null; state.eventTab = "activities";
        renderApp();
      } catch (error) {
        errorEl.textContent = error.message + " Aucune modification n'a été enregistrée.";
        button.disabled = false;
        button.textContent = label;
      }
    }
    form.querySelector("[data-activity-publish]").addEventListener("click", function () { save("published"); });
    form.querySelector("[data-activity-draft]").addEventListener("click", function () { save("draft"); });
    form.querySelector("[data-activity-back]").addEventListener("click", function () { state.view = "events"; state.editingActivity = null; renderApp(); });
    var archive = form.querySelector("[data-activity-archive]");
    if (archive) archive.addEventListener("click", async function () {
      if (!window.confirm("Archiver cette activité ?")) return;
      try { await api("/activities/" + encodeURIComponent(activity.id) + "/status", { method: "PATCH", body: JSON.stringify({ status: "archived" }) }); toast("Activité archivée."); state.view = "events"; state.editingActivity = null; state.eventTab = "activities"; renderApp(); }
      catch (error) { errorEl.textContent = error.message; }
    });
    var remove = form.querySelector("[data-activity-delete]");
    if (remove) remove.addEventListener("click", async function () {
      if (!window.confirm("Supprimer définitivement cette activité ?")) return;
      try { await api("/activities/" + encodeURIComponent(activity.id), { method: "DELETE" }); toast("Activité supprimée."); state.view = "events"; state.editingActivity = null; state.eventTab = "activities"; renderApp(); }
      catch (error) { errorEl.textContent = error.message; }
    });
  }

  /* --------------------------------------------------------- Partenaires */
  async function viewPartners(el) {
    el.innerHTML = '<div class="panel"><p class="admin-hint">Chargement des partenaires…</p></div>';
    var partners = [];
    var loadError = "";
    try { var data = await api("/partners"); partners = (data.data && data.data.partners) || []; state.partners = partners; }
    catch (error) { loadError = error.message; }

    function row(partner) {
      return '<article class="post-row">' +
        '<div class="post-row__thumb">' + (partner.image ? '<img src="' + esc(partner.image) + '" alt="">' : '<span aria-hidden="true">' + esc((partner.name || "?").charAt(0).toUpperCase()) + '</span>') + '</div>' +
        '<div class="post-row__body">' +
          '<div class="post-row__title">' + esc(partner.name) + '<span class="admin-table__tag">' + esc(POST_STATUS[partner.status] || partner.status) + '</span></div>' +
          '<div class="post-row__meta">' + esc([PARTNER_CATEGORIES[partner.category] || "Autre", partner.city, "Ordre " + (partner.order || 0)].filter(Boolean).join(" · ")) + '</div>' +
          (partner.website ? '<div class="post-row__updated">' + esc(partner.website) + '</div>' : "") +
        '</div>' +
        '<div class="post-row__actions">' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-partner-edit="' + esc(partner.id) + '">Modifier</button>' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-partner-toggle="' + esc(partner.id) + '" data-next-status="' + (partner.status === "published" ? "draft" : "published") + '">' + (partner.status === "published" ? "Dépublier" : "Publier") + '</button>' +
          (partner.status !== "archived" ? '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-partner-archive="' + esc(partner.id) + '">Archiver</button>' : "") +
          '<button class="admin-btn admin-btn--danger admin-btn--small" type="button" data-partner-delete="' + esc(partner.id) + '">Supprimer</button>' +
        '</div>' +
      '</article>';
    }

    el.innerHTML =
      (loadError ? '<div class="banner banner--warn"><span class="banner__icon" aria-hidden="true">◉</span><span><strong>Chargement impossible.</strong> ' + esc(loadError) + '</span></div>' : '') +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Nos partenaires</h2><p class="panel__sub">Points de vente et partenaires qui font découvrir les confitures. Ordre d\'affichage du plus petit au plus grand.</p></div><button class="admin-btn admin-btn--solid" type="button" data-partner-new>Ajouter un partenaire</button></div>' +
        '<div class="post-list">' + (partners.length ? partners.map(row).join("") : '<div class="empty-panel"><strong>Aucun partenaire</strong><p>Ajoutez une épicerie, une station de montagne ou une boutique de produits régionaux.</p></div>') + '</div>' +
      '</div>';

    el.querySelector("[data-partner-new]").addEventListener("click", function () { state.editingPartner = null; state.view = "partner"; renderApp(); });
    el.querySelector(".post-list").addEventListener("click", async function (event) {
      var edit = event.target.closest("[data-partner-edit]");
      if (edit) { state.editingPartner = partners.find((item) => item.id === edit.getAttribute("data-partner-edit")) || null; state.view = "partnerEdit"; renderApp(); return; }
      var toggle = event.target.closest("[data-partner-toggle]");
      if (toggle) {
        try { await api("/partners/" + encodeURIComponent(toggle.getAttribute("data-partner-toggle")) + "/status", { method: "PATCH", body: JSON.stringify({ status: toggle.getAttribute("data-next-status") }) }); toast("Statut mis à jour."); renderApp(); }
        catch (error) { toast(error.message); }
        return;
      }
      var archive = event.target.closest("[data-partner-archive]");
      if (archive) {
        if (!window.confirm("Archiver ce partenaire ? Il ne sera plus visible sur le site public.")) return;
        try { await api("/partners/" + encodeURIComponent(archive.getAttribute("data-partner-archive")) + "/status", { method: "PATCH", body: JSON.stringify({ status: "archived" }) }); toast("Partenaire archivé."); renderApp(); }
        catch (error) { toast(error.message); }
        return;
      }
      var remove = event.target.closest("[data-partner-delete]");
      if (remove) {
        if (!window.confirm("Supprimer définitivement ce partenaire ? L'archivage est préférable pour conserver l'historique.")) return;
        try { await api("/partners/" + encodeURIComponent(remove.getAttribute("data-partner-delete")), { method: "DELETE" }); toast("Partenaire supprimé."); renderApp(); }
        catch (error) { toast(error.message); }
      }
    });
  }

  function viewPartnerForm(el) {
    var partner = state.editingPartner || {};
    var isEdit = Boolean(partner.id);

    el.innerHTML =
      '<form class="panel admin-form" data-partner-form novalidate>' +
        '<div class="panel__head"><div><h2 class="panel__title">' + (isEdit ? "Modifier « " + esc(partner.name) + " »" : "Ajouter un partenaire") + '</h2><p class="panel__sub">Le logo ou la photo, la ville et le lien sont affichés sur la section d\'accueil et la page des partenaires.</p></div></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="pt-name">Nom du commerce *</label><input id="pt-name" name="name" value="' + esc(partner.name || "") + '" required></div>' +
          '<div class="admin-field"><label for="pt-slug">Slug (URL de la fiche)</label><input id="pt-slug" name="slug" value="' + esc(partner.slug || "") + '" placeholder="garde-manger"><p class="admin-hint">Lettre minuscules, chiffres et tirets. Généré depuis le nom si vide.</p></div>' +
          '<div class="admin-field"><label for="pt-category">Catégorie</label><select id="pt-category" name="category">' + Object.keys(PARTNER_CATEGORIES).map(function (key) {
            return '<option value="' + key + '"' + ((partner.category || "autre") === key ? " selected" : "") + '>' + esc(PARTNER_CATEGORIES[key]) + '</option>';
          }).join("") + '</select></div>' +
          '<div class="admin-field"><label for="pt-city">Ville</label><input id="pt-city" name="city" value="' + esc(partner.city || "") + '"></div>' +
          '<div class="admin-field"><label for="pt-postal">Code postal</label><input id="pt-postal" name="postalCode" value="' + esc(partner.postalCode || "") + '"></div>' +
          '<div class="admin-field"><label for="pt-order">Ordre d\'affichage</label><input id="pt-order" name="order" type="number" min="0" max="9999" value="' + esc(typeof partner.order === "number" ? partner.order : 0) + '"><p class="admin-hint">Le plus petit apparaît en premier.</p></div>' +
        '</div>' +
        '<div class="admin-field"><label for="pt-address">Adresse complète</label><input id="pt-address" name="address" value="' + esc(partner.address || "") + '"></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="pt-phone">Téléphone (facultatif)</label><input id="pt-phone" name="phone" type="tel" value="' + esc(partner.phone || "") + '"></div>' +
          '<div class="admin-field"><label for="pt-website">Site internet</label><input id="pt-website" name="website" type="url" value="' + esc(partner.website || "") + '" placeholder="https://…"><p class="admin-hint">Adresse http(s) valide.</p></div>' +
          '<div class="admin-field"><label for="pt-facebook">Facebook (facultatif)</label><input id="pt-facebook" name="facebookUrl" type="url" value="' + esc(partner.facebookUrl || "") + '" placeholder="https://www.facebook.com/…"></div>' +
          '<div class="admin-field"><label for="pt-instagram">Instagram (facultatif)</label><input id="pt-instagram" name="instagramUrl" type="url" value="' + esc(partner.instagramUrl || "") + '" placeholder="https://www.instagram.com/…"></div>' +
        '</div>' +
        '<div class="admin-field"><label for="pt-description">Description courte (carte)</label><textarea id="pt-description" name="description" rows="2">' + esc(partner.description || "") + '</textarea></div>' +
        '<div class="admin-field"><label for="pt-long-description">Description complète (fiche)</label><textarea id="pt-long-description" name="longDescription" rows="5">' + esc(partner.longDescription || "") + '</textarea></div>' +
        '<div class="image-drop"><div class="image-drop__preview" data-image-preview></div>' +
          '<div><label class="admin-btn admin-btn--ghost admin-btn--small" for="pt-image">Choisir un logo ou une photo</label><input id="pt-image" data-image-input type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-image-remove>Retirer</button><p class="image-drop__hint">JPEG, PNG ou WebP · 2 Mo maximum.</p></div>' +
        '</div>' +
        '<div class="image-drop"><div><label class="admin-btn admin-btn--ghost admin-btn--small" for="pt-gallery">Ajouter des photos à la galerie</label><input id="pt-gallery" data-gallery-input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden><p class="image-drop__hint">8 photos maximum.</p></div></div>' +
        '<div data-gallery-preview></div>' +
        '<fieldset class="admin-form__section"><legend>Prévisualisation</legend><div data-partner-preview></div></fieldset>' +
        '<p class="admin-error" data-form-error></p>' +
        '<div class="admin-actions">' +
          '<button class="admin-btn admin-btn--solid" type="button" data-partner-publish>Publier le partenaire</button>' +
          '<button class="admin-btn" type="button" data-partner-draft>Enregistrer en brouillon</button>' +
          (isEdit ? '<button class="admin-btn admin-btn--danger" type="button" data-partner-archive>Archiver</button><button class="admin-btn admin-btn--danger" type="button" data-partner-delete>Supprimer</button>' : "") +
          '<span class="admin-actions__spacer"></span><button class="admin-btn admin-btn--ghost" type="button" data-partner-back>Annuler</button>' +
        '</div>' +
      '</form>';

    var form = el.querySelector("[data-partner-form]");
    var errorEl = form.querySelector("[data-form-error]");
    var previewEl = form.querySelector("[data-partner-preview]");
    var images = imageEditor(form, partner.image, partner.gallery, refreshPreview);

    function currentData() {
      var fd = new FormData(form);
      return {
        name: String(fd.get("name") || "").trim(),
        slug: String(fd.get("slug") || "").trim(),
        category: String(fd.get("category") || "autre"),
        city: String(fd.get("city") || "").trim(),
        postalCode: String(fd.get("postalCode") || "").trim(),
        address: String(fd.get("address") || "").trim(),
        phone: String(fd.get("phone") || "").trim(),
        website: String(fd.get("website") || "").trim(),
        facebookUrl: String(fd.get("facebookUrl") || "").trim(),
        instagramUrl: String(fd.get("instagramUrl") || "").trim(),
        description: String(fd.get("description") || "").trim(),
        longDescription: String(fd.get("longDescription") || "").trim(),
        order: Number(fd.get("order") || 0),
        image: images.image()
      };
    }
    function refreshPreview() {
      var data = currentData();
      var place = [data.address, [data.postalCode, data.city].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
      previewEl.innerHTML = '<div class="partner-preview">' +
        '<div class="partner-preview__media">' + (data.image ? '<img src="' + esc(data.image) + '" alt="">' : '<span aria-hidden="true">' + esc((data.name || "?").charAt(0).toUpperCase()) + '</span>') + '</div>' +
        '<div><span class="tag">' + esc(PARTNER_CATEGORIES[data.category] || "Autre") + '</span>' +
          '<h3 class="partner-preview__title">' + esc(data.name || "Nom du partenaire") + '</h3>' +
          (place ? '<p class="partner-preview__meta">' + esc(place) + '</p>' : "") +
          (data.description ? '<p class="partner-preview__desc">' + esc(data.description) + '</p>' : "") +
          (data.longDescription ? '<p class="partner-preview__desc">' + esc(data.longDescription) + '</p>' : "") +
          (data.phone ? '<p class="partner-preview__meta">' + esc(data.phone) + '</p>' : "") +
          (data.website ? '<p class="partner-preview__meta">' + esc(data.website) + '</p>' : "") +
          (data.facebookUrl || data.instagramUrl ? '<p class="partner-preview__meta">' + esc([data.facebookUrl ? "Facebook" : "", data.instagramUrl ? "Instagram" : ""].filter(Boolean).join(" · ")) + '</p>' : "") +
        '</div>' +
      '</div>';
    }
    refreshPreview();
    form.addEventListener("input", refreshPreview);
    form.addEventListener("change", refreshPreview);
    var nameInput = form.querySelector("#pt-name");
    var slugInput = form.querySelector("#pt-slug");
    if (nameInput && slugInput) {
      nameInput.addEventListener("input", function () {
        if (!slugInput.value.trim()) slugInput.value = slugFromText(nameInput.value);
      });
    }

    async function save(status) {
      errorEl.textContent = "";
      var data = currentData();
      if (data.name.length < 2) { errorEl.textContent = "Le nom du partenaire est requis."; return; }
      var payload = Object.assign(data, { status: status, gallery: images.gallery() });
      var button = form.querySelector(status === "draft" ? "[data-partner-draft]" : "[data-partner-publish]");
      button.disabled = true;
      var label = button.textContent;
      button.innerHTML = '<span class="admin-btn__spinner"></span> Enregistrement…';
      try {
        if (isEdit) await api("/partners/" + encodeURIComponent(partner.id), { method: "PUT", body: JSON.stringify(payload) });
        else await api("/partners", { method: "POST", body: JSON.stringify(payload) });
        toast(status === "draft" ? "Partenaire enregistré en brouillon." : "Partenaire publié.");
        state.view = "partners"; state.editingPartner = null;
        renderApp();
      } catch (error) {
        errorEl.textContent = error.message + " Aucune modification n'a été enregistrée.";
        button.disabled = false;
        button.textContent = label;
      }
    }
    form.querySelector("[data-partner-publish]").addEventListener("click", function () { save("published"); });
    form.querySelector("[data-partner-draft]").addEventListener("click", function () { save("draft"); });
    form.querySelector("[data-partner-back]").addEventListener("click", function () { state.view = "partners"; state.editingPartner = null; renderApp(); });
    var archive = form.querySelector("[data-partner-archive]");
    if (archive) archive.addEventListener("click", async function () {
      if (!window.confirm("Archiver ce partenaire ? Il ne sera plus visible sur le site public.")) return;
      try { await api("/partners/" + encodeURIComponent(partner.id) + "/status", { method: "PATCH", body: JSON.stringify({ status: "archived" }) }); toast("Partenaire archivé."); state.view = "partners"; state.editingPartner = null; renderApp(); }
      catch (error) { errorEl.textContent = error.message; }
    });
    var remove = form.querySelector("[data-partner-delete]");
    if (remove) remove.addEventListener("click", async function () {
      if (!window.confirm("Supprimer définitivement ce partenaire ?")) return;
      try { await api("/partners/" + encodeURIComponent(partner.id), { method: "DELETE" }); toast("Partenaire supprimé."); state.view = "partners"; state.editingPartner = null; renderApp(); }
      catch (error) { errorEl.textContent = error.message; }
    });
  }

  /* ------------------------------------------- Bandeau publicitaire */
  async function viewTicker(el) {
    el.innerHTML = '<div class="panel"><p class="admin-hint">Chargement du bandeau…</p></div>';
    var data = null;
    var loadError = "";
    try { data = await api("/ticker"); } catch (error) { loadError = error.message; }
    var settings = (data && data.data && data.data.settings) || { enabled: true, mode: "auto", categories: [], max: 9, perCategory: 2, speed: 55, priority: [] };
    var announcements = (data && data.data && data.data.announcements) || [];
    var preview = (data && data.data && data.data.preview) || [];
    var content = (data && data.data && data.data.content) || [];
    var selectedIds = Array.isArray(settings.selected) ? settings.selected.slice() : [];
    state.ticker = data && data.data;
    state.stickers = (data && data.data && data.data.stickers) || [];
    state.tickerPriority = settings.priority.slice();

    function priorityMarkup() {
      return state.tickerPriority.map(function (category, index) {
        return '<div class="ticker-priority__row"><span>' + esc(TICKER_CATEGORY_LABELS[category] || category) + '</span>' +
          '<span class="ticker-priority__actions">' +
            '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-priority-up="' + index + '"' + (index === 0 ? " disabled" : "") + ' aria-label="Monter ' + esc(TICKER_CATEGORY_LABELS[category] || category) + '">↑</button>' +
            '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-priority-down="' + index + '"' + (index === state.tickerPriority.length - 1 ? " disabled" : "") + ' aria-label="Descendre ' + esc(TICKER_CATEGORY_LABELS[category] || category) + '">↓</button>' +
          '</span></div>';
      }).join("");
    }

    function announcementRow(announcement) {
      return '<article class="post-row" draggable="true" data-ann-id="' + esc(announcement.id) + '">' +
        '<div class="post-row__thumb">' + (announcement.image ? '<img src="' + esc(announcement.image) + '" alt="">' : '<span aria-hidden="true">≋</span>') + '</div>' +
        '<div class="post-row__body">' +
          '<div class="post-row__title">' + esc(announcement.title) + '<span class="admin-table__tag">' + (announcement.active === false ? "Désactivée" : "Active") + '</span>' +
            (announcement.state === "scheduled" ? '<span class="admin-table__tag">Programmée</span>' : announcement.state === "expired" ? '<span class="admin-table__tag">Expirée</span>' : "") + '</div>' +
          '<div class="post-row__meta">' + esc(TICKER_CATEGORY_LABELS[announcement.category] || announcement.category || "Autre") + ' · ordre ' + (announcement.order || 0) + ' · ' + esc([announcement.startDate, announcement.endDate].filter(Boolean).join(" → ") || "sans dates") + '</div>' +
          (announcement.link ? '<div class="post-row__updated">' + esc(announcement.link) + '</div>' : "") +
        '</div>' +
        '<div class="post-row__actions">' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-ann-up="' + esc(announcement.id) + '" aria-label="Monter">↑</button>' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-ann-down="' + esc(announcement.id) + '" aria-label="Descendre">↓</button>' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-ann-edit="' + esc(announcement.id) + '">Modifier</button>' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-ann-toggle="' + esc(announcement.id) + '" data-active="' + (announcement.active === false ? "1" : "0") + '">' + (announcement.active === false ? "Activer" : "Désactiver") + '</button>' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-ann-duplicate="' + esc(announcement.id) + '">Dupliquer</button>' +
          '<button class="admin-btn admin-btn--danger admin-btn--small" type="button" data-ann-delete="' + esc(announcement.id) + '">Supprimer</button>' +
        '</div>' +
      '</article>';
    }

    el.innerHTML =
      (loadError ? '<div class="banner banner--warn"><span class="banner__icon" aria-hidden="true">◉</span><span><strong>Chargement impossible.</strong> ' + esc(loadError) + '</span></div>' : '') +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Réglages du bandeau</h2><p class="panel__sub">Mode automatique, manuel ou mixte, catégories, priorité et vitesse.</p></div><span class="erp-badge ' + (settings.enabled ? "is-on" : "is-off") + '">' + (settings.enabled ? "Activé" : "Désactivé") + '</span></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<label class="switch" for="ticker-enabled"><input id="ticker-enabled" type="checkbox"' + (settings.enabled ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Afficher le bandeau</span></label>' +
          '<div class="admin-field"><label for="ticker-mode">Mode</label><select id="ticker-mode"><option value="auto"' + (settings.mode === "auto" ? " selected" : "") + '>Automatique</option><option value="manual"' + (settings.mode === "manual" ? " selected" : "") + '>Manuel</option><option value="mixed"' + (settings.mode === "mixed" ? " selected" : "") + '>Mixte (manuel + automatique)</option><option value="selection"' + (settings.mode === "selection" ? " selected" : "") + '>Sélection de contenus</option></select></div>' +
          '<div class="admin-field"><label for="ticker-max">Nombre maximum d\'annonces</label><input id="ticker-max" type="number" min="1" max="20" value="' + settings.max + '"></div>' +
          '<div class="admin-field"><label for="ticker-per-category">Maximum par catégorie</label><input id="ticker-per-category" type="number" min="1" max="10" value="' + (settings.perCategory || 2) + '"><p class="admin-hint">Évite qu\'une catégorie occupe tout le bandeau.</p></div>' +
          '<div class="admin-field"><label for="ticker-speed">Vitesse de défilement (px/s)</label><input id="ticker-speed" type="range" min="20" max="120" step="5" value="' + settings.speed + '"><output class="admin-hint" data-speed-value>' + settings.speed + ' px/s</output></div>' +
          '<label class="switch" for="ticker-auto-new"><input id="ticker-auto-new" type="checkbox"' + (settings.autoNewSticker !== false ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Sticker NEW! automatique</span></label>' +
        '</div>' +
        '<fieldset class="admin-form__section"><legend>Catégories automatiques</legend><div class="admin-checks">' + Object.keys(TICKER_CATEGORY_LABELS).filter(function (key) { return key !== "autre"; }).map(function (key) {
          return '<label class="admin-check"><input type="checkbox" name="ticker-category" value="' + key + '"' + (settings.categories.includes(key) ? " checked" : "") + '><span><strong>' + esc(TICKER_CATEGORY_LABELS[key]) + '</strong></span></label>';
        }).join("") + '</div></fieldset>' +
        '<fieldset class="admin-form__section"><legend>Ordre de priorité</legend><div class="ticker-priority" data-priority-list>' + priorityMarkup() + '</div></fieldset>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="button" data-ticker-save>Enregistrer les réglages</button></div>' +
      '</div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Aperçu du bandeau</h2><p class="panel__sub">Aperçu réel de l\'état enregistré, pas des modifications en cours.</p></div><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-preview-refresh>Rafraîchir</button></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div><p class="admin-hint">Desktop</p><div class="ticker-preview-frame"><iframe src="/apercu-bandeau.html" title="Aperçu desktop du bandeau publicitaire" loading="lazy"></iframe></div></div>' +
          '<div><p class="admin-hint">Mobile 390 px</p><div class="ticker-preview-frame ticker-preview-frame--mobile"><iframe src="/apercu-bandeau.html?mobile=1" title="Aperçu mobile du bandeau publicitaire" loading="lazy"></iframe></div></div>' +
        '</div>' +
        '<p class="admin-hint">' + preview.length + ' annonce(s) valide(s) actuellement. Le défilement se met en pause au survol.</p>' +
      '</div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Contenus à afficher</h2><p class="panel__sub">Mode sélection : seuls les contenus cochés apparaîtront, dans l\'ordre choisi. Seuls les contenus publiés et valides sont proposés.</p></div><span class="erp-badge is-on" data-selected-count>' + selectedIds.length + ' sélectionné(s)</span></div>' +
        '<div class="ticker-selected" data-selected-list></div>' +
        '<div class="admin-filters" data-content-filters></div>' +
        '<div class="admin-field"><label for="ticker-content-search" class="admin-hint">Rechercher un contenu</label><input class="admin-input" id="ticker-content-search" type="search" placeholder="Titre, ville, catégorie…"></div>' +
        '<div class="ticker-content-list" data-content-list></div>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="button" data-save-selection>Enregistrer la sélection</button><span class="admin-hint">Passe automatiquement le bandeau en mode « Sélection ».</span></div>' +
      '</div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Annonces manuelles</h2><p class="panel__sub">Glissez-déposez pour réorganiser. Les dates de début et de fin s\'appliquent en Europe/Paris.</p></div><button class="admin-btn admin-btn--solid" type="button" data-ann-new>Ajouter une annonce</button></div>' +
        '<div class="post-list" data-ann-list>' + (announcements.length ? announcements.map(announcementRow).join("") : '<div class="empty-panel"><strong>Aucune annonce manuelle</strong><p>Créez une annonce pour un mode manuel ou mixte.</p></div>') + '</div>' +
      '</div>';

    /* Sélection individuelle des contenus */
    var contentFilters = el.querySelector("[data-content-filters]");
    var contentList = el.querySelector("[data-content-list]");
    var selectedList = el.querySelector("[data-selected-list]");
    var contentQuery = "";
    var contentFilter = "all";

    function contentCategoryLabel(category) { return TICKER_CATEGORY_LABELS[category] || category; }
    function selectedContent(id) { return content.find((item) => item.id === id); }

    function renderSelectedContent() {
      selectedList.innerHTML = selectedIds.length ? selectedIds.map(function (id, index) {
        var item = selectedContent(id);
        return '<div class="ticker-selected__item"><span class="ticker-selected__index">' + (index + 1) + '</span>' +
          '<span class="ticker-selected__title">' + esc(item ? item.title : id) + '</span>' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-selected-up="' + index + '"' + (index === 0 ? " disabled" : "") + ' aria-label="Monter">↑</button>' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-selected-down="' + index + '"' + (index === selectedIds.length - 1 ? " disabled" : "") + ' aria-label="Descendre">↓</button>' +
          '<button class="admin-btn admin-btn--danger admin-btn--small" type="button" data-selected-remove="' + index + '">Retirer</button></div>';
      }).join("") : '<p class="admin-hint">Aucun contenu sélectionné. Cochez des contenus ci-dessous.</p>';
      var counter = el.querySelector("[data-selected-count]");
      if (counter) counter.textContent = selectedIds.length + " sélectionné(s)";
    }

    function renderContentFilters() {
      contentFilters.innerHTML = [["all", "Tous"]].concat(["marches", "produits", "actualites", "evenements", "activites"].map(function (category) { return [category, contentCategoryLabel(category)]; })).map(function (entry) {
        return '<button type="button" class="admin-filter' + (contentFilter === entry[0] ? " is-active" : "") + '" data-content-filter="' + entry[0] + '">' + esc(entry[1]) + '</button>';
      }).join("");
    }

    function renderContentList() {
      var query = contentQuery.toLowerCase();
      var list = content.filter(function (item) {
        if (contentFilter !== "all" && item.category !== contentFilter) return false;
        return !query || [item.title, item.meta, contentCategoryLabel(item.category)].join(" ").toLowerCase().includes(query);
      });
      contentList.innerHTML = list.length ? list.map(function (item) {
        var checked = selectedIds.includes(item.id);
        return '<label class="ticker-content__row"><input type="checkbox" data-content-id="' + esc(item.id) + '"' + (checked ? " checked" : "") + '>' +
          '<span class="ticker-content__thumb">' + (item.image ? '<img src="' + esc(item.image) + '" alt="" loading="lazy">' : esc((item.title || "?").charAt(0))) + '</span>' +
          '<span class="ticker-content__body"><strong>' + esc(item.title) + '</strong><small>' + esc(contentCategoryLabel(item.category) + (item.meta ? " · " + item.meta : "")) + '</small></span></label>';
      }).join("") : '<p class="admin-hint" style="padding:12px">Aucun contenu publié ne correspond.</p>';
    }
    renderSelectedContent();
    renderContentFilters();
    renderContentList();

    contentFilters.addEventListener("click", function (event) {
      var button = event.target.closest("[data-content-filter]");
      if (!button) return;
      contentFilter = button.getAttribute("data-content-filter");
      renderContentFilters();
      renderContentList();
    });
    el.querySelector("#ticker-content-search").addEventListener("input", function (event) {
      contentQuery = event.target.value.trim();
      renderContentList();
    });
    contentList.addEventListener("change", function (event) {
      var input = event.target.closest("[data-content-id]");
      if (!input) return;
      var id = input.getAttribute("data-content-id");
      if (input.checked && !selectedIds.includes(id)) selectedIds.push(id);
      else if (!input.checked) selectedIds = selectedIds.filter((item) => item !== id);
      renderSelectedContent();
    });
    selectedList.addEventListener("click", function (event) {
      var up = event.target.closest("[data-selected-up]");
      var down = event.target.closest("[data-selected-down]");
      var remove = event.target.closest("[data-selected-remove]");
      if (up) {
        var upIndex = Number(up.getAttribute("data-selected-up"));
        if (upIndex > 0) selectedIds.splice(upIndex - 1, 0, selectedIds.splice(upIndex, 1)[0]);
      } else if (down) {
        var downIndex = Number(down.getAttribute("data-selected-down"));
        if (downIndex < selectedIds.length - 1) selectedIds.splice(downIndex + 1, 0, selectedIds.splice(downIndex, 1)[0]);
      } else if (remove) {
        selectedIds.splice(Number(remove.getAttribute("data-selected-remove")), 1);
      } else return;
      renderSelectedContent();
      renderContentList();
    });
    el.querySelector("[data-save-selection]").addEventListener("click", async function () {
      try {
        await api("/ticker/settings", { method: "PUT", body: JSON.stringify({ selected: selectedIds, mode: "selection" }) });
        toast("Sélection enregistrée : le bandeau est en mode Sélection.");
        renderApp();
      } catch (error) { toast(error.message); }
    });

    var priorityList = el.querySelector("[data-priority-list]");
    function paintPriority() { priorityList.innerHTML = priorityMarkup(); }
    el.addEventListener("click", function (event) {
      var up = event.target.closest("[data-priority-up]");
      var down = event.target.closest("[data-priority-down]");
      if (up) { var i = Number(up.getAttribute("data-priority-up")); if (i > 0) { var tmp = state.tickerPriority[i - 1]; state.tickerPriority[i - 1] = state.tickerPriority[i]; state.tickerPriority[i] = tmp; paintPriority(); } }
      if (down) { var j = Number(down.getAttribute("data-priority-down")); if (j < state.tickerPriority.length - 1) { var tmp2 = state.tickerPriority[j + 1]; state.tickerPriority[j + 1] = state.tickerPriority[j]; state.tickerPriority[j] = tmp2; paintPriority(); } }
    });
    el.querySelector("#ticker-speed").addEventListener("input", function (event) { el.querySelector("[data-speed-value]").textContent = event.target.value + " px/s"; });
    el.querySelector("[data-ticker-save]").addEventListener("click", async function () {
      try {
        await api("/ticker/settings", { method: "PUT", body: JSON.stringify({
          enabled: el.querySelector("#ticker-enabled").checked,
          mode: el.querySelector("#ticker-mode").value,
          max: Number(el.querySelector("#ticker-max").value || 9),
          perCategory: Number(el.querySelector("#ticker-per-category").value || 2),
          speed: Number(el.querySelector("#ticker-speed").value || 55),
          autoNewSticker: el.querySelector("#ticker-auto-new").checked,
          categories: Array.prototype.map.call(el.querySelectorAll("[name=ticker-category]:checked"), function (input) { return input.value; }),
          priority: state.tickerPriority
        }) });
        toast("Réglages du bandeau enregistrés.");
        renderApp();
      } catch (error) { toast(error.message); }
    });
    el.querySelector("[data-preview-refresh]").addEventListener("click", function () {
      el.querySelectorAll(".ticker-preview-frame iframe").forEach(function (iframe) {
        try { iframe.contentWindow.location.reload(); } catch (error) { iframe.src = iframe.src; }
      });
    });
    el.querySelector("[data-ann-new]").addEventListener("click", function () { state.editingAnnouncement = null; state.view = "tickerAnnouncement"; renderApp(); });

    var list = el.querySelector("[data-ann-list]");
    var draggedId = null;
    list.addEventListener("dragstart", function (event) {
      var row = event.target.closest("[data-ann-id]");
      if (!row) return;
      draggedId = row.getAttribute("data-ann-id");
      event.dataTransfer.effectAllowed = "move";
    });
    list.addEventListener("dragover", function (event) { if (draggedId) event.preventDefault(); });
    list.addEventListener("drop", async function (event) {
      event.preventDefault();
      var row = event.target.closest("[data-ann-id]");
      if (!row || !draggedId) return;
      var ids = announcements.map(function (announcement) { return announcement.id; });
      var from = ids.indexOf(draggedId);
      var to = ids.indexOf(row.getAttribute("data-ann-id"));
      if (from < 0 || to < 0 || from === to) return;
      ids.splice(to, 0, ids.splice(from, 1)[0]);
      try { await api("/ticker/announcements/order", { method: "PUT", body: JSON.stringify({ ids: ids }) }); toast("Ordre enregistré."); renderApp(); }
      catch (error) { toast(error.message); }
      draggedId = null;
    });
    list.addEventListener("click", async function (event) {
      var target = event.target;
      var edit = target.closest("[data-ann-edit]");
      if (edit) { state.editingAnnouncement = announcements.find((announcement) => announcement.id === edit.getAttribute("data-ann-edit")) || null; state.view = "tickerAnnouncementEdit"; renderApp(); return; }
      var toggle = target.closest("[data-ann-toggle]");
      if (toggle) {
        try { await api("/ticker/announcements/" + encodeURIComponent(toggle.getAttribute("data-ann-toggle")) + "/status", { method: "PATCH", body: JSON.stringify({ active: toggle.getAttribute("data-active") === "1" }) }); toast("Annonce mise à jour."); renderApp(); }
        catch (error) { toast(error.message); }
        return;
      }
      var duplicate = target.closest("[data-ann-duplicate]");
      if (duplicate) {
        try { await api("/ticker/announcements/" + encodeURIComponent(duplicate.getAttribute("data-ann-duplicate")) + "/duplicate", { method: "POST" }); toast("Annonce dupliquée."); renderApp(); }
        catch (error) { toast(error.message); }
        return;
      }
      var remove = target.closest("[data-ann-delete]");
      if (remove) {
        if (!window.confirm("Supprimer définitivement cette annonce ?")) return;
        try { await api("/ticker/announcements/" + encodeURIComponent(remove.getAttribute("data-ann-delete")), { method: "DELETE" }); toast("Annonce supprimée."); renderApp(); }
        catch (error) { toast(error.message); }
        return;
      }
      var up = target.closest("[data-ann-up]");
      var down = target.closest("[data-ann-down]");
      if (up || down) {
        var ids = announcements.map(function (announcement) { return announcement.id; });
        var index = ids.indexOf((up || down).getAttribute(up ? "data-ann-up" : "data-ann-down"));
        var next = up ? index - 1 : index + 1;
        if (index < 0 || next < 0 || next >= ids.length) return;
        ids.splice(next, 0, ids.splice(index, 1)[0]);
        try { await api("/ticker/announcements/order", { method: "PUT", body: JSON.stringify({ ids: ids }) }); toast("Ordre enregistré."); renderApp(); }
        catch (error) { toast(error.message); }
      }
    });
  }

  function viewTickerAnnouncementForm(el) {
    var announcement = state.editingAnnouncement || {};
    var isEdit = Boolean(announcement.id);
    el.innerHTML =
      '<form class="panel admin-form" data-announcement-form novalidate>' +
        '<div class="panel__head"><div><h2 class="panel__title">' + (isEdit ? "Modifier l\'annonce" : "Nouvelle annonce") + '</h2><p class="panel__sub">Une annonce courte, lisible dans le bandeau. Les dates sont facultatives.</p></div></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="ann-title">Titre / message court *</label><input id="ann-title" name="title" value="' + esc(announcement.title || "") + '" maxlength="120" required></div>' +
          '<div class="admin-field"><label for="ann-category">Catégorie</label><select id="ann-category" name="category">' + Object.keys(TICKER_CATEGORY_LABELS).map(function (key) { return '<option value="' + key + '"' + ((announcement.category || "autre") === key ? " selected" : "") + '>' + esc(TICKER_CATEGORY_LABELS[key]) + '</option>'; }).join("") + '</select></div>' +
          '<div class="admin-field"><label for="ann-text">Texte complémentaire</label><input id="ann-text" name="text" value="' + esc(announcement.text || "") + '" maxlength="300"></div>' +
          '<div class="admin-field"><label for="ann-extra">Deuxième complément</label><input id="ann-extra" name="extraText" value="' + esc(announcement.extraText || "") + '" maxlength="300"></div>' +
          '<div class="admin-field"><label for="ann-icon">Icône / emoji</label><input id="ann-icon" name="icon" value="' + esc(announcement.icon || "") + '" maxlength="8" placeholder="🎄"></div>' +
          '<div class="admin-field"><label for="ann-order">Ordre</label><input id="ann-order" name="order" type="number" min="0" max="9999" value="' + (announcement.order || 0) + '"></div>' +
        '</div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="ann-date">Date affichée</label><input id="ann-date" name="dateText" value="' + esc(announcement.dateText || "") + '" placeholder="24 décembre 2026"></div>' +
          '<div class="admin-field"><label for="ann-hours">Horaires</label><input id="ann-hours" name="hoursText" value="' + esc(announcement.hoursText || "") + '" placeholder="14 h – 20 h"></div>' +
          '<div class="admin-field"><label for="ann-place">Lieu</label><input id="ann-place" name="placeText" value="' + esc(announcement.placeText || "") + '" placeholder="Chamousset, Savoie"></div>' +
          '<div class="admin-field"><label for="ann-product">Poids / info produit</label><input id="ann-product" name="productInfo" value="' + esc(announcement.productInfo || "") + '" placeholder="360 g · 5,50 €"></div>' +
          '<div class="admin-field"><label for="ann-cta">Libellé du bouton</label><input id="ann-cta" name="ctaLabel" value="' + esc(announcement.ctaLabel || "") + '" placeholder="En savoir plus"></div>' +
        '</div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="ann-link">Lien</label><input id="ann-link" name="link" value="' + esc(announcement.link || "") + '" placeholder="/page.html ou https://…"></div>' +
          '<div class="admin-field"><label for="ann-target">Ouverture</label><select id="ann-target" name="target"><option value="_self"' + (announcement.target !== "_blank" ? " selected" : "") + '>Même onglet</option><option value="_blank"' + (announcement.target === "_blank" ? " selected" : "") + '>Nouvel onglet</option></select></div>' +
          '<div class="admin-field"><label for="ann-start">Date de début</label><input id="ann-start" name="startDate" type="date" value="' + esc(announcement.startDate || "") + '"></div>' +
          '<div class="admin-field"><label for="ann-end">Date de fin</label><input id="ann-end" name="endDate" type="date" value="' + esc(announcement.endDate || "") + '"></div>' +
        '</div>' +
        '<label class="switch" for="ann-active"><input id="ann-active" name="active" type="checkbox"' + (announcement.active !== false ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Annonce active</span></label>' +
        '<div class="image-drop"><div class="image-drop__preview" data-image-preview></div><div><label class="admin-btn admin-btn--ghost admin-btn--small" for="ann-image">Choisir une image</label><input id="ann-image" data-image-input type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-image-remove>Retirer</button><p class="image-drop__hint">JPEG, PNG ou WebP · 2 Mo maximum.</p></div></div>' +
        '<fieldset class="admin-form__section"><legend>Sticker graphique</legend>' +
          '<div class="admin-grid admin-grid--2">' +
            '<div class="admin-field"><label for="ann-sticker">Sticker</label><select id="ann-sticker"><option value="">Aucun</option>' +
              (state.stickers || []).map(function (sticker) { return '<option value="' + esc(sticker.id) + '">' + esc(sticker.label) + '</option>'; }).join("") +
              '<option value="custom">PNG personnalisé</option></select></div>' +
            '<div class="admin-field"><label for="ann-sticker-file">Importer un PNG transparent</label><input id="ann-sticker-file" type="file" accept="image/png"><p class="admin-hint">PNG avec transparence réelle · 2 Mo max.</p></div>' +
            '<div class="admin-field"><label for="ann-sticker-position">Position sur la photo</label><select id="ann-sticker-position"><option value="top-left">En haut à gauche</option><option value="top-right">En haut à droite</option><option value="bottom-left">En bas à gauche</option><option value="bottom-right">En bas à droite</option><option value="edge">Chevauchement photo / panneau</option></select></div>' +
            '<div class="admin-field"><label for="ann-sticker-size">Taille</label><input id="ann-sticker-size" type="range" min="50" max="160" step="5" value="100"><output class="admin-hint" data-sticker-size>Ajustez la taille du sticker</output></div>' +
          '</div>' +
          '<div class="admin-actions"><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-sticker-disable>Désactiver le sticker</button></div>' +
          '<div class="sticker-preview" data-sticker-preview></div>' +
        '</fieldset>' +
        '<fieldset class="admin-form__section"><legend>Prévisualisation de l\'annonce</legend><div data-ann-preview></div></fieldset>' +
        '<p class="admin-error" data-form-error></p>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="button" data-ann-save>Enregistrer</button>' +
          (isEdit ? '<button class="admin-btn admin-btn--danger" type="button" data-ann-remove>Supprimer</button>' : "") +
          '<span class="admin-actions__spacer"></span><button class="admin-btn admin-btn--ghost" type="button" data-ann-back>Annuler</button></div>' +
      '</form>';

    var form = el.querySelector("[data-announcement-form]");
    var errorEl = form.querySelector("[data-form-error]");
    var previewEl = form.querySelector("[data-ann-preview]");
    var images = imageEditor(form, announcement.image, [], refreshPreview);
    var stickerState = announcement.sticker && announcement.sticker.enabled !== false && announcement.sticker.src
      ? { enabled: true, type: announcement.sticker.type || "custom", src: announcement.sticker.src, position: announcement.sticker.position || "top-left", size: Number(announcement.sticker.size) || 100 }
      : { enabled: false, type: "", src: "", position: "top-left", size: 100 };
    var stickerSelect = form.querySelector("#ann-sticker");
    var stickerPosition = form.querySelector("#ann-sticker-position");
    var stickerSize = form.querySelector("#ann-sticker-size");
    var stickerSizeOut = form.querySelector("[data-sticker-size]");
    stickerPosition.value = stickerState.position;
    stickerSize.value = String(stickerState.size);
    stickerSizeOut.textContent = stickerState.size + " %";
    if (stickerState.enabled && stickerState.src) {
      var preset = (state.stickers || []).find(function (sticker) { return sticker.src === stickerState.src; });
      stickerSelect.value = preset ? preset.id : "custom";
    } else {
      stickerSelect.value = "";
    }

    function refreshStickerPreview() {
      var wrap = form.querySelector("[data-sticker-preview]");
      if (!wrap) return;
      var photo = images.image();
      var position = stickerState.position;
      var style = position === "top-left" ? "top:10px;left:10px"
        : position === "top-right" ? "top:10px;right:10px"
        : position === "bottom-left" ? "bottom:10px;left:10px"
        : "bottom:10px;right:10px";
      var width = Math.round(64 * stickerState.size / 100);
      wrap.innerHTML = '<div class="sticker-preview__photo">' +
        (photo ? '<img src="' + esc(photo) + '" alt="">' : '<span>Photo de l\'annonce</span>') +
        (stickerState.enabled && stickerState.src ? '<img class="sticker-preview__sticker" style="' + style + ';width:' + width + 'px" src="' + esc(stickerState.src) + '" alt="">' : "") +
      '</div>';
    }
    refreshStickerPreview();

    stickerSelect.addEventListener("change", function () {
      if (!stickerSelect.value) { stickerState.enabled = false; stickerState.src = ""; }
      else if (stickerSelect.value === "custom") { stickerState.enabled = true; stickerState.type = "custom"; }
      else {
        var chosen = (state.stickers || []).find(function (sticker) { return sticker.id === stickerSelect.value; });
        if (chosen) { stickerState.enabled = true; stickerState.type = chosen.id; stickerState.src = chosen.src; }
      }
      refreshStickerPreview();
    });
    stickerPosition.addEventListener("change", function () { stickerState.position = stickerPosition.value; refreshStickerPreview(); });
    stickerSize.addEventListener("input", function () { stickerState.size = Number(stickerSize.value); stickerSizeOut.textContent = stickerState.size + " %"; refreshStickerPreview(); });
    form.querySelector("[data-sticker-disable]").addEventListener("click", function () {
      stickerState.enabled = false; stickerState.src = ""; stickerSelect.value = ""; refreshStickerPreview();
    });
    form.querySelector("#ann-sticker-file").addEventListener("change", function (event) {
      var file = event.target.files && event.target.files[0];
      if (!file) return;
      errorEl.textContent = "";
      if (file.type !== "image/png") { errorEl.textContent = "Le sticker doit être un PNG."; event.target.value = ""; return; }
      if (file.size > 2 * 1024 * 1024) { errorEl.textContent = "Le sticker dépasse 2 Mo."; event.target.value = ""; return; }
      var reader = new FileReader();
      reader.onload = function () {
        var source = String(reader.result);
        var image = new Image();
        image.onload = function () {
          var canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          var drawing = canvas.getContext("2d");
          drawing.drawImage(image, 0, 0);
          var pixels = drawing.getImageData(0, 0, canvas.width, canvas.height).data;
          var transparent = false;
          for (var i = 3; i < pixels.length; i += 4) { if (pixels[i] < 250) { transparent = true; break; } }
          if (!transparent) { errorEl.textContent = "Ce PNG est opaque : le fond serait visible. Utilisez un PNG avec transparence réelle."; return; }
          stickerState.enabled = true;
          stickerState.type = "custom";
          stickerState.src = source;
          stickerSelect.value = "custom";
          refreshStickerPreview();
        };
        image.onerror = function () { errorEl.textContent = "Image PNG illisible."; };
        image.src = source;
      };
      reader.readAsDataURL(file);
    });

    function currentData() {
      var fd = new FormData(form);
      return {
        title: String(fd.get("title") || "").trim(),
        category: String(fd.get("category") || "autre"),
        text: String(fd.get("text") || "").trim(),
        extraText: String(fd.get("extraText") || "").trim(),
        dateText: String(fd.get("dateText") || "").trim(),
        hoursText: String(fd.get("hoursText") || "").trim(),
        placeText: String(fd.get("placeText") || "").trim(),
        productInfo: String(fd.get("productInfo") || "").trim(),
        ctaLabel: String(fd.get("ctaLabel") || "").trim(),
        icon: String(fd.get("icon") || "").trim(),
        link: String(fd.get("link") || "").trim(),
        target: String(fd.get("target") || "_self"),
        startDate: String(fd.get("startDate") || ""),
        endDate: String(fd.get("endDate") || ""),
        active: form.querySelector("[name=active]").checked,
        order: Number(fd.get("order") || 0),
        image: images.image(),
        sticker: stickerState.enabled && stickerState.src
          ? { enabled: true, type: stickerState.type, src: stickerState.src, position: stickerState.position, size: stickerState.size }
          : null
      };
    }
    function refreshPreview() {
      var data = currentData();
      previewEl.innerHTML = '<div class="ticker-ann-preview"><span class="ticker-ann-preview__label">' + esc(TICKER_CATEGORY_LABELS[data.category] || "Annonce") + '</span>' +
        (data.image ? '<img class="ticker-ann-preview__img" src="' + esc(data.image) + '" alt="">' : "") +
        (data.icon ? '<span aria-hidden="true">' + esc(data.icon) + '</span>' : "") +
        '<span class="ticker-ann-preview__main"><strong>' + esc(data.title || "Titre de l'annonce") + '</strong>' +
          ([data.dateText, data.hoursText].filter(Boolean).length ? '<small>' + esc([data.dateText, data.hoursText].filter(Boolean).join(" · ")) + '</small>' : "") +
          ([data.placeText, data.productInfo].filter(Boolean).length ? '<small>' + esc([data.placeText, data.productInfo].filter(Boolean).join(" · ")) + '</small>' : "") +
          ([data.text, data.extraText].filter(Boolean).length ? '<small>' + esc([data.text, data.extraText].filter(Boolean).join(" · ")) + '</small>' : "") +
        '</span>' +
        '<span aria-hidden="true">→</span></div>' +
        (data.link ? '<p class="admin-hint">Lien : ' + esc(data.link) + (data.target === "_blank" ? " (nouvel onglet)" : "") + '</p>' : "");
    }
    refreshPreview();
    form.addEventListener("input", refreshPreview);
    form.addEventListener("change", refreshPreview);

    form.querySelector("[data-ann-save]").addEventListener("click", async function () {
      errorEl.textContent = "";
      var data = currentData();
      if (data.title.length < 2) { errorEl.textContent = "Le titre de l'annonce est requis."; return; }
      var button = form.querySelector("[data-ann-save]");
      button.disabled = true;
      var label = button.textContent;
      button.innerHTML = '<span class="admin-btn__spinner"></span> Enregistrement…';
      try {
        if (isEdit) await api("/ticker/announcements/" + encodeURIComponent(announcement.id), { method: "PUT", body: JSON.stringify(data) });
        else await api("/ticker/announcements", { method: "POST", body: JSON.stringify(data) });
        toast("Annonce enregistrée.");
        state.view = "ticker"; state.editingAnnouncement = null;
        renderApp();
      } catch (error) {
        errorEl.textContent = error.message + " Aucune modification n'a été enregistrée.";
        button.disabled = false;
        button.textContent = label;
      }
    });
    form.querySelector("[data-ann-back]").addEventListener("click", function () { state.view = "ticker"; state.editingAnnouncement = null; renderApp(); });
    var remove = form.querySelector("[data-ann-remove]");
    if (remove) remove.addEventListener("click", async function () {
      if (!window.confirm("Supprimer définitivement cette annonce ?")) return;
      try { await api("/ticker/announcements/" + encodeURIComponent(announcement.id), { method: "DELETE" }); toast("Annonce supprimée."); state.view = "ticker"; state.editingAnnouncement = null; renderApp(); }
      catch (error) { errorEl.textContent = error.message; }
    });
  }

  /* -------------------------------------- Emplacements publicitaires */
  var AD_STATE_LABELS = { free: "Libre", occupied: "Occupé", scheduled: "Programmé", disabled: "Désactivé" };

  async function viewAds(el) {
    el.innerHTML = '<div class="panel"><p class="admin-hint">Chargement des emplacements…</p></div>';
    var data = null;
    var loadError = "";
    try { data = await api("/ads"); } catch (error) { loadError = error.message; }
    var payload = (data && data.data) || { slots: [], panels: [], assignments: [], formats: {} };
    state.ads = payload;
    var pages = [];
    payload.slots.forEach(function (slot) {
      var group = pages.find(function (item) { return item.page === slot.page; });
      if (!group) { group = { page: slot.page, pagePath: slot.pagePath, slots: [] }; pages.push(group); }
      group.slots.push(slot);
    });

    function slotRow(slot) {
      return '<article class="request-item"><div class="request-item__head"><span class="request-item__ref">' + esc(slot.name) + '</span><span class="ad-state ad-state--' + esc(slot.state) + '">' + esc(AD_STATE_LABELS[slot.state] || slot.state) + ' · ' + esc(payload.formats[slot.format] || slot.format) + '</span></div>' +
        '<p class="request-item__meta">' + esc(slot.position) + ' - ' + esc(slot.description) + '</p>' +
        '<p class="request-item__items">' + (slot.active ? "Panneau affiché : " + esc(slot.active.panelName) : "Aucun panneau affiché pour le moment.") + '</p>' +
        '<div class="admin-table__actions"><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-slot-assign="' + esc(slot.id) + '">Affecter un panneau</button><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-slot-preview="' + esc(slot.pagePath) + '">Prévisualiser la page</button></div></article>';
    }
    function panelRow(panel) {
      return '<article class="post-row"><div class="post-row__thumb">' + (panel.image ? '<img src="' + esc(panel.image) + '" alt="">' : '<span aria-hidden="true">▦</span>') + '</div>' +
        '<div class="post-row__body"><div class="post-row__title">' + esc(panel.name) + '<span class="admin-table__tag">' + esc(payload.formats[panel.format] || panel.format) + '</span><span class="admin-table__tag">' + (panel.active === false ? "Inactif" : "Actif") + '</span></div>' +
        '<div class="post-row__meta">' + esc(panel.title || "") + (panel.usage ? " · utilisé sur " + panel.usage + " emplacement(s)" : " · non affecté") + '</div></div>' +
        '<div class="post-row__actions"><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-panel-edit="' + esc(panel.id) + '">Modifier</button><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-panel-duplicate="' + esc(panel.id) + '">Dupliquer</button><button class="admin-btn admin-btn--danger admin-btn--small" type="button" data-panel-delete="' + esc(panel.id) + '">Supprimer</button></div></article>';
    }
    function assignmentRow(assignment) {
      return '<article class="post-row"><div class="post-row__body"><div class="post-row__title">' + esc(assignment.panelName || "Panneau") + '<span class="ad-state ad-state--' + esc(assignment.state) + '">' + esc(assignment.state) + '</span></div>' +
        '<div class="post-row__meta">' + esc(assignment.slotName) + ' · ' + esc(isoToLocalInput(assignment.startAt) || assignment.startAt || "") + (assignment.endAt ? " → " + esc(isoToLocalInput(assignment.endAt)) : " → sans fin") + '</div></div>' +
        '<div class="post-row__actions"><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-assignment-edit="' + esc(assignment.id) + '">Modifier</button><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-assignment-toggle="' + esc(assignment.id) + '" data-active="' + (assignment.active === false ? "1" : "0") + '">' + (assignment.active === false ? "Activer" : "Désactiver") + '</button><button class="admin-btn admin-btn--danger admin-btn--small" type="button" data-assignment-delete="' + esc(assignment.id) + '">Supprimer</button></div></article>';
    }

    el.innerHTML =
      (loadError ? '<div class="banner banner--warn"><span class="banner__icon" aria-hidden="true">◉</span><span><strong>Chargement impossible.</strong> ' + esc(loadError) + '</span></div>' : '') +
      '<div class="banner banner--info"><span class="banner__icon" aria-hidden="true">✦</span><span><strong>Bandeau publicitaire</strong> = annonces courtes qui défilent. <strong>Emplacements publicitaires</strong> = affiches fixes intégrées aux pages. Les deux systèmes sont indépendants.</span></div>' +
      pages.map(function (group) {
        return '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">' + esc(group.page) + '</h2><p class="panel__sub">' + group.slots.length + ' emplacement(s) défini(s) dans cette page.</p></div><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-slot-preview="' + esc(group.pagePath) + '">Prévisualiser la page</button></div>' +
          '<div class="request-list">' + group.slots.map(slotRow).join("") + '</div></div>';
      }).join("") +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Panneaux publicitaires</h2><p class="panel__sub">Une affiche peut être réutilisée sur plusieurs emplacements compatibles.</p></div><button class="admin-btn admin-btn--solid" type="button" data-panel-new>Créer un panneau</button></div>' +
        '<div class="post-list">' + (payload.panels.length ? payload.panels.map(panelRow).join("") : '<div class="empty-panel"><strong>Aucun panneau</strong><p>Créez une affiche puis affectez-la à un emplacement.</p></div>') + '</div></div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Affectations</h2><p class="panel__sub">Période, activation et priorité par emplacement.</p></div></div>' +
        '<div class="post-list">' + (payload.assignments.length ? payload.assignments.map(assignmentRow).join("") : '<p class="admin-hint">Aucune affectation.</p>') + '</div></div>' +
      '<div class="panel" data-ads-preview hidden><div class="panel__head"><div><h2 class="panel__title">Aperçu de la page</h2><p class="panel__sub">Les emplacements sont entourés en pointillés, avec le panneau affiché s\'il y en a un.</p></div><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-preview-close>Fermer</button></div><iframe class="ads-preview-frame" data-ads-iframe title="Aperçu de la page avec emplacements" loading="lazy"></iframe></div>';

    el.addEventListener("click", async function (event) {
      var target = event.target;
      var assign = target.closest("[data-slot-assign]");
      if (assign) { state.adSlotTarget = assign.getAttribute("data-slot-assign"); state.editingAssignment = null; state.view = "adAssignment"; renderApp(); return; }
      var preview = target.closest("[data-slot-preview]");
      if (preview) {
        var panel = el.querySelector("[data-ads-preview]");
        var iframe = el.querySelector("[data-ads-iframe]");
        iframe.src = preview.getAttribute("data-slot-preview") + "?ads-preview=1";
        panel.hidden = false;
        panel.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      if (target.closest("[data-preview-close]")) { el.querySelector("[data-ads-preview]").hidden = true; return; }
      if (target.closest("[data-panel-new]")) { state.editingAdPanel = null; state.view = "adPanel"; renderApp(); return; }
      var panelEdit = target.closest("[data-panel-edit]");
      if (panelEdit) { state.editingAdPanel = payload.panels.find((item) => item.id === panelEdit.getAttribute("data-panel-edit")) || null; state.view = "adPanelEdit"; renderApp(); return; }
      var panelDuplicate = target.closest("[data-panel-duplicate]");
      if (panelDuplicate) {
        try { await api("/ads/panels/" + encodeURIComponent(panelDuplicate.getAttribute("data-panel-duplicate")) + "/duplicate", { method: "POST" }); toast("Panneau dupliqué."); renderApp(); }
        catch (error) { toast(error.message); }
        return;
      }
      var panelDelete = target.closest("[data-panel-delete]");
      if (panelDelete) {
        if (!window.confirm("Supprimer ce panneau ? Il ne doit plus être affecté.")) return;
        try { await api("/ads/panels/" + encodeURIComponent(panelDelete.getAttribute("data-panel-delete")), { method: "DELETE" }); toast("Panneau supprimé."); renderApp(); }
        catch (error) { toast(error.message); }
        return;
      }
      var assignmentEdit = target.closest("[data-assignment-edit]");
      if (assignmentEdit) { state.editingAssignment = payload.assignments.find((item) => item.id === assignmentEdit.getAttribute("data-assignment-edit")) || null; state.view = "adAssignmentEdit"; renderApp(); return; }
      var assignmentToggle = target.closest("[data-assignment-toggle]");
      if (assignmentToggle) {
        try { await api("/ads/assignments/" + encodeURIComponent(assignmentToggle.getAttribute("data-assignment-toggle")) + "/status", { method: "PATCH", body: JSON.stringify({ active: assignmentToggle.getAttribute("data-active") === "1" }) }); toast("Affectation mise à jour."); renderApp(); }
        catch (error) { toast(error.message); }
        return;
      }
      var assignmentDelete = target.closest("[data-assignment-delete]");
      if (assignmentDelete) {
        if (!window.confirm("Supprimer cette affectation ?")) return;
        try { await api("/ads/assignments/" + encodeURIComponent(assignmentDelete.getAttribute("data-assignment-delete")), { method: "DELETE" }); toast("Affectation supprimée."); renderApp(); }
        catch (error) { toast(error.message); }
      }
    });
  }

  function adPanelPreviewMarkup(data) {
    return '<div class="ad-admin-preview ad-admin-preview--' + esc(data.theme || "bordeaux") + '">' +
      (data.image ? '<img class="ad-admin-preview__img" src="' + esc(data.image) + '" alt="">' : '') +
      '<div class="ad-admin-preview__body"><span class="admin-table__tag">' + esc(data.format || "large") + '</span>' +
        (data.subtitle ? '<p class="ad-admin-preview__eyebrow">' + esc(data.subtitle) + '</p>' : "") +
        '<h3>' + esc(data.title || "Titre de l'affiche") + '</h3>' +
        (data.text ? '<p>' + esc(data.text) + '</p>' : "") +
        (data.cta ? '<span class="ad-admin-preview__cta">' + esc(data.cta) + ' →</span>' : "") +
      '</div></div>';
  }

  function viewAdPanelForm(el) {
    var panel = state.editingAdPanel || {};
    var isEdit = Boolean(panel.id);
    var formats = (state.ads && state.ads.formats) || {};
    el.innerHTML =
      '<form class="panel admin-form" data-ad-panel-form novalidate>' +
        '<div class="panel__head"><div><h2 class="panel__title">' + (isEdit ? "Modifier « " + esc(panel.name) + " »" : "Créer un panneau") + '</h2><p class="panel__sub">Le format doit correspondre à celui de l\'emplacement.</p></div></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="adp-name">Nom interne *</label><input id="adp-name" name="name" value="' + esc(panel.name || "") + '" required></div>' +
          '<div class="admin-field"><label for="adp-format">Format</label><select id="adp-format" name="format">' + Object.keys(formats).map(function (key) { return '<option value="' + key + '"' + ((panel.format || "large") === key ? " selected" : "") + '>' + esc(formats[key]) + '</option>'; }).join("") + '</select></div>' +
          '<div class="admin-field"><label for="adp-theme">Ambiance</label><select id="adp-theme" name="theme">' + [["bordeaux", "Bordeaux profond"], ["cream", "Crème"], ["sage", "Sauge"]].map(function (item) { return '<option value="' + item[0] + '"' + ((panel.theme || "bordeaux") === item[0] ? " selected" : "") + '>' + item[1] + '</option>'; }).join("") + '</select></div>' +
          '<div class="admin-field"><label for="adp-active">Statut</label><label class="switch" for="adp-active"><input id="adp-active" name="active" type="checkbox"' + (panel.active !== false ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Panneau actif</span></label></div>' +
        '</div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="adp-title">Titre</label><input id="adp-title" name="title" value="' + esc(panel.title || "") + '"></div>' +
          '<div class="admin-field"><label for="adp-subtitle">Sur-titre / marque</label><input id="adp-subtitle" name="subtitle" value="' + esc(panel.subtitle || "") + '"></div>' +
        '</div>' +
        '<div class="admin-field"><label for="adp-text">Texte</label><textarea id="adp-text" name="text" rows="3">' + esc(panel.text || "") + '</textarea></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="adp-link">Lien</label><input id="adp-link" name="link" value="' + esc(panel.link || "") + '" placeholder="/confitures.html ou https://…"></div>' +
          '<div class="admin-field"><label for="adp-target">Ouverture</label><select id="adp-target" name="target"><option value="_self"' + (panel.target !== "_blank" ? " selected" : "") + '>Même onglet</option><option value="_blank"' + (panel.target === "_blank" ? " selected" : "") + '>Nouvel onglet</option></select></div>' +
          '<div class="admin-field"><label for="adp-cta">Libellé du bouton</label><input id="adp-cta" name="cta" value="' + esc(panel.cta || "") + '" placeholder="Découvrir"></div>' +
        '</div>' +
        '<div class="image-drop"><div class="image-drop__preview" data-image-preview>' + (panel.image ? '<img src="' + esc(panel.image) + '" alt="">' : "Aucune image") + '</div><div><label class="admin-btn admin-btn--ghost admin-btn--small" for="adp-image">Choisir une image</label><input id="adp-image" data-image-input type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-image-remove>Retirer</button><p class="image-drop__hint">JPEG, PNG ou WebP · 2 Mo maximum.</p></div></div>' +
        '<fieldset class="admin-form__section"><legend>Prévisualisation</legend><div data-ad-panel-preview></div></fieldset>' +
        '<p class="admin-error" data-form-error></p>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="submit">Enregistrer le panneau</button><span class="admin-actions__spacer"></span><button class="admin-btn admin-btn--ghost" type="button" data-adp-back>Annuler</button></div>' +
      '</form>';

    var form = el.querySelector("[data-ad-panel-form]");
    var errorEl = form.querySelector("[data-form-error]");
    var previewEl = form.querySelector("[data-ad-panel-preview]");
    var images = imageEditor(form, panel.image, [], refreshPreview);
    function currentData() {
      var fd = new FormData(form);
      return {
        name: String(fd.get("name") || "").trim(), format: String(fd.get("format") || "large"), theme: String(fd.get("theme") || "bordeaux"),
        title: String(fd.get("title") || "").trim(), subtitle: String(fd.get("subtitle") || "").trim(), text: String(fd.get("text") || "").trim(),
        link: String(fd.get("link") || "").trim(), target: String(fd.get("target") || "_self"), cta: String(fd.get("cta") || "").trim(),
        active: form.querySelector("[name=active]").checked, image: images.image()
      };
    }
    function refreshPreview() { previewEl.innerHTML = adPanelPreviewMarkup(currentData()); }
    refreshPreview();
    form.addEventListener("input", refreshPreview);
    form.addEventListener("change", refreshPreview);
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      errorEl.textContent = "";
      if (!currentData().name) { errorEl.textContent = "Le nom du panneau est requis."; return; }
      try {
        if (isEdit) await api("/ads/panels/" + encodeURIComponent(panel.id), { method: "PUT", body: JSON.stringify(currentData()) });
        else await api("/ads/panels", { method: "POST", body: JSON.stringify(currentData()) });
        toast("Panneau enregistré.");
        state.view = "ads"; state.editingAdPanel = null;
        renderApp();
      } catch (error) { errorEl.textContent = error.message; }
    });
    form.querySelector("[data-adp-back]").addEventListener("click", function () { state.view = "ads"; state.editingAdPanel = null; renderApp(); });
  }

  function viewAdAssignmentForm(el) {
    var assignment = state.editingAssignment || {};
    var isEdit = Boolean(assignment.id);
    var payload = state.ads || { slots: [], panels: [], formats: {} };
    var slotId = assignment.slotId || state.adSlotTarget || (payload.slots[0] && payload.slots[0].id) || "";
    el.innerHTML =
      '<form class="panel admin-form" data-ad-assignment-form novalidate>' +
        '<div class="panel__head"><div><h2 class="panel__title">' + (isEdit ? "Modifier l'affectation" : "Affecter un panneau") + '</h2><p class="panel__sub">Un seul panneau actif à la fois par emplacement. Les dates sont en Europe/Paris.</p></div></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="ada-slot">Emplacement</label><select id="ada-slot" name="slotId">' + payload.slots.map(function (slot) { return '<option value="' + esc(slot.id) + '"' + (slotId === slot.id ? " selected" : "") + '>' + esc(slot.page + " · " + slot.name) + ' (' + esc(payload.formats[slot.format] || slot.format) + ')</option>'; }).join("") + '</select></div>' +
          '<div class="admin-field"><label for="ada-panel">Panneau</label><select id="ada-panel" name="panelId">' + payload.panels.map(function (panel) { return '<option value="' + esc(panel.id) + '"' + (assignment.panelId === panel.id ? " selected" : "") + '>' + esc(panel.name) + ' (' + esc(payload.formats[panel.format] || panel.format) + ')</option>'; }).join("") + '</select></div>' +
          '<div class="admin-field"><label for="ada-start">Début *</label><input id="ada-start" name="startAt" type="datetime-local" value="' + esc(isoToLocalInput(assignment.startAt) || "") + '"></div>' +
          '<div class="admin-field"><label for="ada-end">Fin (facultative)</label><input id="ada-end" name="endAt" type="datetime-local" value="' + esc(isoToLocalInput(assignment.endAt) || "") + '"></div>' +
          '<div class="admin-field"><label for="ada-priority">Priorité</label><input id="ada-priority" name="priority" type="number" min="-100" max="100" value="' + (assignment.priority || 0) + '"></div>' +
          '<div class="admin-field"><label for="ada-destination">Destination au clic (facultative)</label><input id="ada-destination" name="destination" value="' + esc(assignment.destination || "") + '" placeholder="Remplace le lien du panneau"></div>' +
        '</div>' +
        '<label class="switch" for="ada-active"><input id="ada-active" type="checkbox"' + (assignment.active !== false ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Affectation active</span></label>' +
        '<p class="admin-hint" data-format-hint></p>' +
        '<p class="admin-error" data-form-error></p>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="submit">Enregistrer l\'affectation</button><span class="admin-actions__spacer"></span><button class="admin-btn admin-btn--ghost" type="button" data-ada-back>Annuler</button></div>' +
      '</form>';

    var form = el.querySelector("[data-ad-assignment-form]");
    var errorEl = form.querySelector("[data-form-error]");
    var hint = form.querySelector("[data-format-hint]");
    function updateHint() {
      var slot = payload.slots.find((item) => item.id === form.slotId.value);
      var panel = payload.panels.find((item) => item.id === form.panelId.value);
      hint.textContent = slot && panel
        ? "Emplacement : " + (payload.formats[slot.format] || slot.format) + " · Panneau : " + (payload.formats[panel.format] || panel.format) + (slot.format === panel.format ? " (compatible)" : " (incompatible)")
        : "";
    }
    updateHint();
    form.addEventListener("change", updateHint);
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      errorEl.textContent = "";
      var fd = new FormData(form);
      var body = {
        slotId: String(fd.get("slotId") || ""), panelId: String(fd.get("panelId") || ""),
        startAt: String(fd.get("startAt") || "") || null, endAt: String(fd.get("endAt") || "") || null,
        priority: Number(fd.get("priority") || 0), destination: String(fd.get("destination") || "").trim() || null,
        active: form.querySelector("#ada-active").checked
      };
      try {
        if (isEdit) await api("/ads/assignments/" + encodeURIComponent(assignment.id), { method: "PUT", body: JSON.stringify(body) });
        else await api("/ads/assignments", { method: "POST", body: JSON.stringify(body) });
        toast("Affectation enregistrée.");
        state.view = "ads"; state.editingAssignment = null; state.adSlotTarget = null;
        renderApp();
      } catch (error) { errorEl.textContent = error.message; }
    });
    form.querySelector("[data-ada-back]").addEventListener("click", function () { state.view = "ads"; state.editingAssignment = null; state.adSlotTarget = null; renderApp(); });
  }

  /* ------------------------------------------------- Thèmes saisonniers */
  var THEME_STATUS = { actif: "Actif", programme: "Programmé", desactive: "Désactivé", termine: "Terminé" };

  async function viewThemes(el) {
    el.innerHTML = '<div class="panel"><p class="admin-hint">Chargement des thèmes…</p></div>';
    var data = null;
    var loadError = "";
    try { data = await api("/themes"); } catch (error) { loadError = error.message; }
    var payload = (data && data.data) || { mode: "auto", manualThemeId: null, items: [], zones: [], pages: [], motifs: [], animations: [] };
    state.themes = payload;

    function periodText(item) {
      return item.kind === "easter" ? "Autour de Pâques (-" + item.easterBefore + " j / +" + item.easterAfter + " j)" : item.start + " → " + item.end;
    }
    function card(item) {
      return '<article class="theme-card" data-theme-id="' + esc(item.id) + '">' +
        '<div class="theme-card__swatch" style="--swatch:' + esc((item.colors && item.colors.accent) || "#681B2B") + ';--swatch2:' + esc((item.colors && item.colors.accent2) || "#F2D34F") + '"><span>' + esc(item.motif || "star") + '</span></div>' +
        '<div class="theme-card__body"><div class="post-row__title">' + esc(item.name) + '<span class="ad-state ad-state--' + (item.status === "actif" ? "occupied" : item.status === "programme" ? "scheduled" : "disabled") + '">' + esc(THEME_STATUS[item.status] || item.status) + '</span>' + (item.custom ? '<span class="admin-table__tag">Personnalisé</span>' : "") + '<span class="admin-table__tag">Intro ' + (item.introEnabled ? "activée" : "désactivée") + '</span></div>' +
          '<p class="admin-hint">' + esc(item.description || "") + '</p>' +
          '<p class="post-row__meta">' + esc(periodText(item)) + ' · priorité ' + (item.priority || 0) + ' · ' + (item.enabled === false ? "désactivé" : "activé") + '</p>' +
          '<div class="admin-table__actions"><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-theme-preview="' + esc(item.id) + '">Prévisualiser</button><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-theme-intro="' + esc(item.id) + '">Voir l\'intro</button><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-theme-replay="' + esc(item.id) + '">Rejouer l\'intro</button><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-theme-edit="' + esc(item.id) + '">Modifier</button><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-theme-toggle="' + esc(item.id) + '">' + (item.enabled === false ? "Activer" : "Désactiver") + '</button>' + (item.custom ? '<button class="admin-btn admin-btn--danger admin-btn--small" type="button" data-theme-delete="' + esc(item.id) + '">Supprimer</button>' : "") + '</div>' +
        '</div></article>';
    }

    el.innerHTML =
      (loadError ? '<div class="banner banner--warn"><span class="banner__icon" aria-hidden="true">◉</span><span><strong>Chargement impossible.</strong> ' + esc(loadError) + '</span></div>' : "") +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Mode d\'affichage</h2><p class="panel__sub">Automatique selon la date (Europe/Paris), manuel jusqu\'à désactivation, ou aucun thème.</p></div><span class="erp-badge ' + (payload.mode === "disabled" ? "is-off" : "is-on") + '">' + esc(payload.mode) + '</span></div>' +
        '<div class="admin-grid admin-grid--2"><div class="admin-field"><label for="theme-mode">Mode</label><select id="theme-mode"><option value="auto"' + (payload.mode === "auto" ? " selected" : "") + '>Automatique (calendrier)</option><option value="manual"' + (payload.mode === "manual" ? " selected" : "") + '>Manuel</option><option value="disabled"' + (payload.mode === "disabled" ? " selected" : "") + '>Désactivé</option></select></div>' +
          '<div class="admin-field"><label for="theme-manual">Thème manuel</label><select id="theme-manual">' + payload.items.map(function (item) { return '<option value="' + esc(item.id) + '"' + (payload.manualThemeId === item.id ? " selected" : "") + (item.enabled === false ? " disabled" : "") + '>' + esc(item.name) + (item.enabled === false ? " (désactivé)" : "") + '</option>'; }).join("") + '</select></div></div>' +
        '<p class="admin-hint" data-theme-manual-warning' + (payload.items.some(function (item) { return item.id === payload.manualThemeId && item.enabled === false; }) ? '' : ' hidden') + '>Le thème manuel choisi est désactivé : aucun thème ne s\'affiche tant que vous ne le réactivez pas ou n\'en choisissez pas un autre.</p>' +
        '<p class="admin-error" data-theme-mode-error></p><div class="admin-actions"><button class="admin-btn admin-btn--solid" type="button" data-theme-mode-save>Enregistrer le mode</button></div></div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Prévisualisation</h2><p class="panel__sub">Le thème est appliqué uniquement dans cet aperçu, jamais chez les visiteurs.</p></div><div class="admin-actions"><button class="admin-btn admin-btn--ghost admin-btn--small is-active" type="button" data-preview-size="desktop">Desktop</button><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-preview-size="mobile">Mobile</button></div></div>' +
        '<div class="theme-preview-shell" data-theme-preview-shell><iframe data-theme-preview title="Prévisualisation du thème" loading="lazy"></iframe></div></div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Thèmes</h2><p class="panel__sub">' + payload.items.length + ' thème(s) · aujourd\'hui ' + esc(payload.today || "") + ' · actif : ' + esc(payload.activeId || "aucun") + '</p></div><button class="admin-btn admin-btn--solid" type="button" data-theme-new>Créer un thème</button></div>' +
        '<div class="theme-grid">' + payload.items.map(card).join("") + '</div></div>';

    el.querySelector("[data-theme-mode-save]").addEventListener("click", async function () {
      var error = el.querySelector("[data-theme-mode-error]");
      error.textContent = "";
      try {
        await api("/themes", { method: "PUT", body: JSON.stringify({ mode: el.querySelector("#theme-mode").value, manualThemeId: el.querySelector("#theme-manual").value }) });
        toast("Mode d'affichage enregistré.");
        renderApp();
      } catch (err) { error.textContent = err.message; }
    });
    var modeSelect = el.querySelector("#theme-mode");
    var manualSelect = el.querySelector("#theme-manual");
    function syncManualSelect() { manualSelect.disabled = modeSelect.value !== "manual"; }
    modeSelect.addEventListener("change", syncManualSelect);
    syncManualSelect();
    el.querySelectorAll("[data-preview-size]").forEach(function (button) {
      button.addEventListener("click", function () {
        el.querySelectorAll("[data-preview-size]").forEach(function (other) { other.classList.toggle("is-active", other === button); });
        el.querySelector("[data-theme-preview-shell]").classList.toggle("is-mobile", button.getAttribute("data-preview-size") === "mobile");
      });
    });
    el.addEventListener("click", async function (event) {
      var preview = event.target.closest("[data-theme-preview]");
      if (preview) {
        var iframe = el.querySelector("[data-theme-preview]");
        iframe.src = "/?theme-preview=" + encodeURIComponent(preview.getAttribute("data-theme-preview"));
        el.querySelector("[data-theme-preview-shell]").scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      var intro = event.target.closest("[data-theme-intro]");
      if (intro) {
        var introFrame = el.querySelector("[data-theme-preview]");
        introFrame.src = "/?theme-intro=" + encodeURIComponent(intro.getAttribute("data-theme-intro"));
        el.querySelector("[data-theme-preview-shell]").scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      var replay = event.target.closest("[data-theme-replay]");
      if (replay) {
        var replayFrame = el.querySelector("[data-theme-preview]");
        replayFrame.src = "/?theme-intro=" + encodeURIComponent(replay.getAttribute("data-theme-replay")) + "&replay=" + Date.now();
        el.querySelector("[data-theme-preview-shell]").scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      var edit = event.target.closest("[data-theme-edit]");
      if (edit) { state.editingTheme = payload.items.find((item) => item.id === edit.getAttribute("data-theme-edit")) || null; state.view = "themeEdit"; renderApp(); return; }
      var toggle = event.target.closest("[data-theme-toggle]");
      if (toggle) {
        var item = payload.items.find((entry) => entry.id === toggle.getAttribute("data-theme-toggle"));
        try { await api("/themes/items/" + encodeURIComponent(item.id), { method: "PUT", body: JSON.stringify({ enabled: item.enabled === false }) }); toast("Thème mis à jour."); renderApp(); }
        catch (error) { toast(error.message); }
        return;
      }
      var remove = event.target.closest("[data-theme-delete]");
      if (remove) {
        if (!window.confirm("Supprimer ce thème personnalisé ?")) return;
        try { await api("/themes/items/" + encodeURIComponent(remove.getAttribute("data-theme-delete")), { method: "DELETE" }); toast("Thème supprimé."); renderApp(); }
        catch (error) { toast(error.message); }
        return;
      }
      if (event.target.closest("[data-theme-new]")) { state.editingTheme = null; state.view = "themeEdit"; renderApp(); }
    });
  }

  function viewThemeForm(el) {
    var item = state.editingTheme || {};
    var isEdit = Boolean(item.id);
    var payload = state.themes || { zones: [], pages: [], motifs: [], animations: [] };
    var colors = item.colors || { accent: "#681B2B", accent2: "#F2D34F", soft: "#FDF2E1" };
    var pages = Array.isArray(item.pages) ? item.pages : ["all"];
    var zones = Array.isArray(item.zones) ? item.zones : ["header", "hero", "separators", "footer"];
    el.innerHTML =
      '<form class="panel admin-form" data-theme-form novalidate>' +
        '<div class="panel__head"><div><h2 class="panel__title">' + (isEdit ? "Modifier « " + esc(item.name) + " »" : "Créer un thème") + '</h2><p class="panel__sub">Les dates sont récurrentes chaque année. Pâques est calculée automatiquement.</p></div></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="th-name">Nom *</label><input id="th-name" value="' + esc(item.name || "") + '" required></div>' +
          '<div class="admin-field"><label for="th-kind">Type de période</label><select id="th-kind"><option value="event"' + ((item.kind || "event") === "event" ? " selected" : "") + '>Période fixe / événement</option><option value="season"' + (item.kind === "season" ? " selected" : "") + '>Saison</option><option value="easter"' + (item.kind === "easter" ? " selected" : "") + '>Autour de Pâques</option></select></div>' +
          '<div class="admin-field"><label for="th-start">Début (MM-JJ)</label><input id="th-start" value="' + esc(item.start || "12-01") + '" placeholder="12-01"></div>' +
          '<div class="admin-field"><label for="th-end">Fin (MM-JJ)</label><input id="th-end" value="' + esc(item.end || "12-26") + '" placeholder="12-26"></div>' +
          '<div class="admin-field"><label for="th-before">Pâques : jours avant</label><input id="th-before" type="number" min="0" max="60" value="' + (item.easterBefore || 7) + '"></div>' +
          '<div class="admin-field"><label for="th-after">Pâques : jours après</label><input id="th-after" type="number" min="0" max="60" value="' + (item.easterAfter || 7) + '"></div>' +
          '<div class="admin-field"><label for="th-priority">Priorité</label><input id="th-priority" type="number" min="0" max="100" value="' + (item.priority || 30) + '"><p class="admin-hint">En cas de chevauchement, la priorité la plus haute gagne.</p></div>' +
          '<div class="admin-field"><label for="th-motif">Motif</label><select id="th-motif">' + (payload.motifs || []).map(function (motif) { return '<option value="' + motif + '"' + (item.motif === motif ? " selected" : "") + '>' + motif + '</option>'; }).join("") + '</select></div>' +
          '<div class="admin-field"><label for="th-animation">Animation</label><select id="th-animation">' + (payload.animations || []).map(function (animation) { return '<option value="' + animation + '"' + (item.animation === animation ? " selected" : "") + '>' + animation + '</option>'; }).join("") + '</select></div>' +
          '<div class="admin-field"><label for="th-intensity">Intensité des formes (1 à 5)</label><input id="th-intensity" type="range" min="1" max="5" value="' + (item.intensity || 3) + '"><output class="admin-hint" data-intensity-value></output></div>' +
        '</div>' +
        '<div class="admin-field"><label for="th-description">Description</label><textarea id="th-description" rows="2">' + esc(item.description || "") + '</textarea></div>' +
        '<div class="admin-grid admin-grid--3">' +
          '<div class="admin-field"><label for="th-accent">Couleur principale</label><input id="th-accent" type="color" value="' + esc(colors.accent) + '"></div>' +
          '<div class="admin-field"><label for="th-accent2">Couleur secondaire</label><input id="th-accent2" type="color" value="' + esc(colors.accent2) + '"></div>' +
          '<div class="admin-field"><label for="th-soft">Fond doux</label><input id="th-soft" type="color" value="' + esc(colors.soft) + '"></div>' +
        '</div>' +
        '<fieldset class="admin-form__section"><legend>Zones décorées</legend><div class="admin-checks">' + (payload.zones || []).map(function (zone) { return '<label class="admin-check"><input type="checkbox" name="theme-zone" value="' + zone + '"' + (zones.indexOf(zone) !== -1 ? " checked" : "") + '><span><strong>' + zone + '</strong></span></label>'; }).join("") + '</div></fieldset>' +
        '<fieldset class="admin-form__section"><legend>Pages concernées</legend><div class="admin-checks"><label class="admin-check"><input type="checkbox" id="th-all-pages"' + (pages.indexOf("all") !== -1 ? " checked" : "") + '><span><strong>Toutes les pages</strong></span></label>' + (payload.pages || []).map(function (page) { return '<label class="admin-check"><input type="checkbox" name="theme-page" value="' + page + '"' + (pages.indexOf(page) !== -1 ? " checked" : "") + '><span><strong>' + page + '</strong></span></label>'; }).join("") + '</div></fieldset>' +
        '<fieldset class="admin-form__section"><legend>Introduction festive</legend>' +
          '<label class="switch" for="th-intro-enabled"><input id="th-intro-enabled" type="checkbox"' + (item.introEnabled ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Afficher l\'introduction</span></label>' +
          '<div class="admin-grid admin-grid--2">' +
            '<div class="admin-field"><label for="th-intro-title">Titre de la banderole</label><input id="th-intro-title" value="' + esc(item.introTitle || "") + '" maxlength="160"></div>' +
            '<div class="admin-field"><label for="th-intro-duration">Durée (3 à 6 s)</label><input id="th-intro-duration" type="number" min="3" max="6" step=".5" value="' + (item.introDuration || 4.5) + '"></div>' +
          '</div>' +
          '<div class="admin-field"><label for="th-intro-text">Sous-titre de la banderole</label><textarea id="th-intro-text" rows="2" maxlength="300">' + esc(item.introText || "") + '</textarea></div>' +
          '<div class="admin-grid admin-grid--2">' +
            '<div class="admin-field"><label for="th-intro-position">Position de la banderole</label><select id="th-intro-position"><option value="center"' + ((item.introBannerPosition || "center") === "center" ? " selected" : "") + '>Centrée</option><option value="top"' + (item.introBannerPosition === "top" ? " selected" : "") + '>En haut</option><option value="bottom"' + (item.introBannerPosition === "bottom" ? " selected" : "") + '>En bas</option></select></div>' +
            '<div class="admin-field"><label>Options</label><label class="switch" for="th-intro-banner"><input id="th-intro-banner" type="checkbox"' + (item.introBanner !== false ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Banderole visible</span></label><label class="switch" for="th-intro-skip"><input id="th-intro-skip" type="checkbox"' + (item.introSkip !== false ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Bouton Passer</span></label></div>' +
          '</div>' +
          '<p class="admin-hint">L\'aperçu de l\'introduction utilise <code>?theme-intro=&lt;id&gt;</code> sans consommer la lecture du visiteur. « Rejouer » efface la clé de période de ce navigateur.</p>' +
        '</fieldset>' +
        '<label class="switch" for="th-enabled"><input id="th-enabled" type="checkbox"' + (item.enabled !== false ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Thème activé</span></label>' +
        '<div class="image-drop"><div class="image-drop__preview" data-image-preview></div><div><label class="admin-btn admin-btn--ghost admin-btn--small" for="th-illustration">Choisir une illustration</label><input id="th-illustration" data-image-input type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-image-remove>Retirer</button><p class="image-drop__hint">Facultatif · JPEG, PNG ou WebP · 2 Mo max.</p></div></div>' +
        '<fieldset class="admin-form__section"><legend>Prévisualisation</legend><div class="theme-form-preview" data-theme-form-preview></div></fieldset>' +
        '<p class="admin-error" data-form-error></p>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="submit">Enregistrer le thème</button><span class="admin-actions__spacer"></span><button class="admin-btn admin-btn--ghost" type="button" data-theme-back>Annuler</button></div>' +
      '</form>';

    var form = el.querySelector("[data-theme-form]");
    var preview = form.querySelector("[data-theme-form-preview]");
    var images = imageEditor(form, item.illustration, [], refreshPreview);
    function refreshPreview() {
      var intensity = Number(form.querySelector("#th-intensity").value || 3);
      var count = intensity * 4 + 6;
      var opacity = [0, .35, .52, .7, .82, .92][intensity];
      var scale = [0, .78, .9, 1, 1.12, 1.25][intensity];
      var shapes = "";
      for (var i = 0; i < Math.min(count, 20); i++) {
        shapes += '<i style="opacity:' + opacity + ';transform:scale(' + scale + ')"></i>';
      }
      preview.innerHTML = '<span class="theme-form-preview__dot" style="background:' + esc(form.querySelector("#th-accent").value) + '"></span>' +
        '<span class="theme-form-preview__dot" style="background:' + esc(form.querySelector("#th-accent2").value) + '"></span>' +
        '<span class="theme-form-preview__dot" style="background:' + esc(form.querySelector("#th-soft").value) + '"></span>' +
        '<strong>' + esc(form.querySelector("#th-name").value || "Thème") + '</strong>' +
        '<span class="theme-form-preview__shapes" aria-hidden="true">' + shapes + '</span>' +
        '<span>' + esc(form.querySelector("#th-motif").value) + ' · ' + esc(form.querySelector("#th-animation").value) + ' · ' + count + ' formes · opacité ' + Math.round(opacity * 100) + ' % · taille ×' + scale + '</span>';
      var output = form.querySelector("[data-intensity-value]");
      if (output) output.textContent = count + " formes · opacité " + Math.round(opacity * 100) + " % · taille ×" + scale;
    }
    refreshPreview();
    form.addEventListener("input", refreshPreview);
    form.addEventListener("change", refreshPreview);
    form.querySelector("#th-all-pages").addEventListener("change", function (event) {
      form.querySelectorAll("[name=theme-page]").forEach(function (input) { input.disabled = event.target.checked; });
    });
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      var error = form.querySelector("[data-form-error]");
      error.textContent = "";
      var allPages = form.querySelector("#th-all-pages").checked;
      var body = {
        name: form.querySelector("#th-name").value,
        kind: form.querySelector("#th-kind").value,
        start: form.querySelector("#th-start").value,
        end: form.querySelector("#th-end").value,
        easterBefore: Number(form.querySelector("#th-before").value || 7),
        easterAfter: Number(form.querySelector("#th-after").value || 7),
        priority: Number(form.querySelector("#th-priority").value || 30),
        description: form.querySelector("#th-description").value,
        motif: form.querySelector("#th-motif").value,
        animation: form.querySelector("#th-animation").value,
        intensity: Number(form.querySelector("#th-intensity").value || 2),
        colors: { accent: form.querySelector("#th-accent").value, accent2: form.querySelector("#th-accent2").value, soft: form.querySelector("#th-soft").value },
        zones: Array.prototype.map.call(form.querySelectorAll("[name=theme-zone]:checked"), function (input) { return input.value; }),
        pages: allPages ? ["all"] : Array.prototype.map.call(form.querySelectorAll("[name=theme-page]:checked"), function (input) { return input.value; }),
        enabled: form.querySelector("#th-enabled").checked,
        introEnabled: form.querySelector("#th-intro-enabled").checked,
        introTitle: form.querySelector("#th-intro-title").value,
        introText: form.querySelector("#th-intro-text").value,
        introDuration: Number(form.querySelector("#th-intro-duration").value || 4.5),
        introBanner: form.querySelector("#th-intro-banner").checked,
        introSkip: form.querySelector("#th-intro-skip").checked,
        introBannerPosition: form.querySelector("#th-intro-position").value,
        illustration: images.image()
      };
      try {
        if (isEdit) await api("/themes/items/" + encodeURIComponent(item.id), { method: "PUT", body: JSON.stringify(body) });
        else await api("/themes/items", { method: "POST", body: JSON.stringify(body) });
        toast("Thème enregistré.");
        state.view = "themes"; state.editingTheme = null;
        renderApp();
      } catch (err) { error.textContent = err.message; }
    });
    form.querySelector("[data-theme-back]").addEventListener("click", function () { state.view = "themes"; state.editingTheme = null; renderApp(); });
  }

  /* ------------------------------------------------------------- Marchés */
  function marketPlace(market) {
    return [market.address, [market.postalCode, market.city].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
  }

  async function viewMarkets(el) {
    el.innerHTML = '<div class="panel"><p class="admin-hint">Chargement des marchés…</p></div>';
    var data = null;
    var loadError = "";
    try { data = await api("/markets"); } catch (error) { loadError = error.message; }
    var markets = (data && data.data && data.data.markets) || [];
    var settings = (data && data.data && data.data.settings) || { fallbackMessage: "" };
    state.markets = markets;
    state.marketSettings = settings;

    var upcoming = markets.filter(function (m) { return m.status === "scheduled" && !m.isPast; }).sort(function (a, b) {
      return String(a.date + "T" + (a.startTime || "00:00")).localeCompare(String(b.date + "T" + (b.startTime || "00:00")));
    });
    var past = markets.filter(function (m) { return (m.isPast || m.status === "done") && m.status !== "archived" && m.status !== "cancelled"; }).sort(function (a, b) {
      return String(b.date).localeCompare(String(a.date));
    });
    var others = markets.filter(function (m) { return m.status === "cancelled" || m.status === "archived"; }).sort(function (a, b) {
      return String(b.date).localeCompare(String(a.date));
    });

    function row(market) {
      var place = marketPlace(market);
      return '<div class="market-row">' +
        '<div class="market-row__date"><strong>' + esc(marketDate(market.date)) + '</strong><span>' + esc(marketHours(market) || "Horaires à préciser") + '</span></div>' +
        '<div class="market-row__body"><strong>' + esc(market.name) + '</strong>' + (place ? '<span>' + esc(place) + '</span>' : "") + '<span class="admin-table__tag">' + esc(MARKET_STATUS[market.status] || market.status) + (market.isPast && market.status === "scheduled" ? " · passé" : "") + '</span></div>' +
        '<div class="admin-table__actions">' +
          '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-market-edit="' + esc(market.id) + '">Modifier</button>' +
          (market.status === "scheduled" ? '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-market-cancel="' + esc(market.id) + '">Annuler</button>' : '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-market-restore="' + esc(market.id) + '">Reprogrammer</button>') +
          (market.status !== "archived" ? '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-market-archive="' + esc(market.id) + '">Archiver</button>' : "") +
          '<button class="admin-btn admin-btn--danger admin-btn--small" type="button" data-market-delete="' + esc(market.id) + '">Supprimer</button>' +
        '</div>' +
      '</div>';
    }
    function group(title, list, empty) {
      return '<div class="market-group"><h3 class="market-group__title">' + esc(title) + ' <span>' + list.length + '</span></h3>' +
        (list.length ? list.map(row).join("") : '<p class="admin-hint">' + esc(empty) + '</p>') + '</div>';
    }

    el.innerHTML =
      (loadError ? '<div class="banner banner--warn"><span class="banner__icon" aria-hidden="true">◉</span><span><strong>Les marchés n\'ont pas pu être chargés.</strong> ' + esc(loadError) + '</span></div>' : '') +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Bandeau d\'accueil</h2><p class="panel__sub">Le prochain marché s\'affiche automatiquement en haut de l\'accueil. S\'il n\'y a aucun marché à venir, le message de remplacement peut prendre le relais (laissez-le vide pour masquer le bandeau).</p></div></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="market-sign-title">Texte d\'accroche du bandeau</label><input id="market-sign-title" value="' + esc(settings.signTitle || "Retrouvez-nous au marché !") + '" maxlength="80" placeholder="Retrouvez-nous au marché !"><p class="admin-hint">80 caractères maximum. Affiché en haut du bandeau d\'accueil.</p></div>' +
          '<div class="admin-field"><label for="market-fallback">Message de remplacement</label><input id="market-fallback" value="' + esc(settings.fallbackMessage || "") + '" maxlength="280" placeholder="Ex. Retrouvez bientôt nos pots sur les marchés de Savoie."><p class="admin-hint">280 caractères maximum. Affiché uniquement quand aucun marché futur n\'est programmé.</p></div>' +
        '</div>' +
        '<div class="admin-actions"><button class="admin-btn" type="button" data-market-settings>Enregistrer les réglages</button></div>' +
      '</div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Mes marchés</h2><p class="panel__sub">Créer, modifier, annuler, archiver ou supprimer un marché. Le site public se met à jour automatiquement.</p></div><button class="admin-btn admin-btn--solid" type="button" data-market-new>Ajouter un marché</button></div>' +
        group("À venir", upcoming, "Aucun marché à venir pour le moment.") +
        group("Passés", past, "Aucun marché passé enregistré.") +
        (others.length ? group("Annulés et archivés", others, "") : "") +
      '</div>';

    el.querySelector("[data-market-new]").addEventListener("click", function () { state.editingMarket = null; state.marketImageData = null; state.view = "market"; renderApp(); });
    el.querySelector("[data-market-settings]").addEventListener("click", async function () {
      var signTitle = el.querySelector("#market-sign-title");
      var fallback = el.querySelector("#market-fallback");
      try {
        await api("/markets/settings", { method: "PUT", body: JSON.stringify({ signTitle: signTitle.value, fallbackMessage: fallback.value }) });
        toast("Réglages du bandeau enregistrés.");
      } catch (error) { toast(error.message); }
    });
    el.addEventListener("click", async function (event) {
      var target = event.target;
      var edit = target.closest("[data-market-edit]");
      if (edit) {
        state.editingMarket = markets.find(function (m) { return m.id === edit.getAttribute("data-market-edit"); }) || null;
        state.marketImageData = null;
        state.view = "marketEdit";
        renderApp();
        return;
      }
      var action = target.closest("[data-market-cancel],[data-market-restore],[data-market-archive],[data-market-delete]");
      if (!action) return;
      var id = action.getAttribute("data-market-cancel") || action.getAttribute("data-market-restore") || action.getAttribute("data-market-archive") || action.getAttribute("data-market-delete");
      var market = markets.find(function (m) { return m.id === id; });
      if (!market) return;
      try {
        if (action.hasAttribute("data-market-delete")) {
          if (!window.confirm("Supprimer définitivement « " + market.name + " » ? Cette action est irréversible.")) return;
          await api("/markets/" + encodeURIComponent(id), { method: "DELETE" });
          toast("Marché supprimé.");
        } else {
          var status = action.hasAttribute("data-market-cancel") ? "cancelled" : action.hasAttribute("data-market-archive") ? "archived" : "scheduled";
          var question = status === "cancelled" ? "Annuler ce marché ? Il disparaîtra du site public." : status === "archived" ? "Archiver ce marché ?" : "Reprogrammer ce marché ? Il réapparaîtra s\'il est à venir.";
          if (!window.confirm(question)) return;
          await api("/markets/" + encodeURIComponent(id) + "/status", { method: "PATCH", body: JSON.stringify({ status: status }) });
          toast("Marché mis à jour.");
        }
        renderApp();
      } catch (error) { toast(error.message); }
    });
  }

  function viewMarketForm(el) {
    var m = state.editingMarket || {};
    var isEdit = Boolean(m.id);
    var image = state.marketImageData === null || typeof state.marketImageData === "undefined" ? (m.image || "") : state.marketImageData;
    el.innerHTML =
      '<form class="panel admin-form" data-market-form novalidate>' +
        '<div class="panel__head"><div><h2 class="panel__title">' + (isEdit ? "Modifier « " + esc(m.name) + " »" : "Ajouter un marché") + '</h2><p class="panel__sub">Une fois programmé, le prochain marché s\'affiche automatiquement sur l\'accueil et sur la page « Où trouver nos confitures ? ».</p></div></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="m-name">Nom du marché *</label><input id="m-name" name="name" value="' + esc(m.name || "") + '" placeholder="Marché de Chamousset" required></div>' +
          '<div class="admin-field"><label for="m-date">Date *</label><input id="m-date" name="date" type="date" value="' + esc(m.date || "") + '" required></div>' +
          '<div class="admin-field"><label for="m-start">Heure de début</label><input id="m-start" name="startTime" type="time" value="' + esc(m.startTime || "") + '"></div>' +
          '<div class="admin-field"><label for="m-end">Heure de fin</label><input id="m-end" name="endTime" type="time" value="' + esc(m.endTime || "") + '"></div>' +
          '<div class="admin-field"><label for="m-city">Ville</label><input id="m-city" name="city" value="' + esc(m.city || "") + '"></div>' +
          '<div class="admin-field"><label for="m-postal">Code postal</label><input id="m-postal" name="postalCode" value="' + esc(m.postalCode || "") + '"></div>' +
        '</div>' +
        '<div class="admin-field"><label for="m-address">Adresse</label><input id="m-address" name="address" value="' + esc(m.address || "") + '" placeholder="Place de la mairie"><p class="admin-hint">Si une adresse est renseignée, la page publique propose une carte et un itinéraire.</p></div>' +
        '<div class="admin-field"><label for="m-description">Description (facultative)</label><textarea id="m-description" name="description" rows="3">' + esc(m.description || "") + '</textarea></div>' +
        '<div class="admin-field"><label for="m-status">Statut</label><select id="m-status" name="status">' + Object.keys(MARKET_STATUS).map(function (key) {
          return '<option value="' + key + '"' + ((m.status || "scheduled") === key ? " selected" : "") + '>' + esc(MARKET_STATUS[key]) + '</option>';
        }).join("") + '</select></div>' +
        '<div class="image-drop"><div class="image-drop__preview" data-market-image-preview>' + (image ? '<img src="' + esc(image) + '" alt="">' : "Aucune image") + '</div>' +
          '<div><label class="admin-btn admin-btn--ghost admin-btn--small" for="m-image">Choisir une photo</label><input id="m-image" data-market-image type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-market-image-remove>Retirer</button><p class="image-drop__hint">JPEG, PNG ou WebP · 2 Mo maximum.</p></div>' +
        '</div>' +
        '<p class="admin-error" data-market-error></p>' +
        '<div class="admin-actions">' +
          '<button class="admin-btn admin-btn--solid" type="submit" data-market-save>Enregistrer le marché</button>' +
          (isEdit ? '<button class="admin-btn admin-btn--danger" type="button" data-market-delete>Supprimer</button>' : '') +
          '<span class="admin-actions__spacer"></span><button class="admin-btn admin-btn--ghost" type="button" data-market-back>Annuler</button>' +
        '</div>' +
      '</form>';

    var form = el.querySelector("[data-market-form]");
    var errorEl = form.querySelector("[data-market-error]");

    form.querySelector("[data-market-image]").addEventListener("change", function (event) {
      var file = event.target.files && event.target.files[0];
      if (!file) return;
      errorEl.textContent = "";
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { errorEl.textContent = "Format d'image non accepté (JPEG, PNG ou WebP)."; event.target.value = ""; return; }
      if (file.size > 2 * 1024 * 1024) { errorEl.textContent = "L'image dépasse 2 Mo."; event.target.value = ""; return; }
      var reader = new FileReader();
      reader.onload = function () {
        state.marketImageData = String(reader.result);
        form.querySelector("[data-market-image-preview]").innerHTML = '<img src="' + esc(state.marketImageData) + '" alt="Aperçu de la photo">';
      };
      reader.readAsDataURL(file);
    });
    form.querySelector("[data-market-image-remove]").addEventListener("click", function () {
      state.marketImageData = "";
      form.querySelector("[data-market-image-preview]").textContent = "Aucune image";
    });

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      errorEl.textContent = "";
      var fd = new FormData(form);
      var payload = {
        name: String(fd.get("name") || "").trim(),
        date: String(fd.get("date") || ""),
        startTime: String(fd.get("startTime") || "") || null,
        endTime: String(fd.get("endTime") || "") || null,
        city: String(fd.get("city") || "").trim() || null,
        postalCode: String(fd.get("postalCode") || "").trim() || null,
        address: String(fd.get("address") || "").trim() || null,
        description: String(fd.get("description") || "").trim() || null,
        status: String(fd.get("status") || "scheduled"),
        image: state.marketImageData === null || typeof state.marketImageData === "undefined" ? (m.image || null) : (state.marketImageData || null)
      };
      if (!payload.name || !payload.date) { errorEl.textContent = "Le nom et la date du marché sont requis."; return; }
      var btn = form.querySelector("[data-market-save]");
      btn.disabled = true;
      var label = btn.textContent;
      btn.innerHTML = '<span class="admin-btn__spinner"></span> Enregistrement…';
      try {
        if (isEdit) await api("/markets/" + encodeURIComponent(m.id), { method: "PUT", body: JSON.stringify(payload) });
        else await api("/markets", { method: "POST", body: JSON.stringify(payload) });
        toast(isEdit ? "Marché mis à jour." : "Marché créé.");
        state.view = "markets"; state.editingMarket = null; state.marketImageData = null;
        renderApp();
      } catch (error) {
        errorEl.textContent = error.message + " Aucune modification n'a été enregistrée.";
        btn.disabled = false;
        btn.textContent = label;
      }
    });

    form.querySelector("[data-market-back]").addEventListener("click", function () { state.view = "markets"; state.editingMarket = null; state.marketImageData = null; renderApp(); });
    var remove = form.querySelector("[data-market-delete]");
    if (remove) remove.addEventListener("click", async function () {
      if (!window.confirm("Supprimer définitivement « " + m.name + " » ? Cette action est irréversible.")) return;
      try {
        await api("/markets/" + encodeURIComponent(m.id), { method: "DELETE" });
        toast("Marché supprimé.");
        state.view = "markets"; state.editingMarket = null; renderApp();
      } catch (error) { errorEl.textContent = error.message; }
    });
  }

  /* ------------------------------------------------------------------ Avis */
  var POT_ICON = '<svg viewBox="0 0 20 24" aria-hidden="true"><rect x="5" y="1" width="10" height="3" rx="1"/><path d="M4 6h12v13a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"/></svg>';

  function potsMarkup(rating) {
    var value = Math.max(0, Math.min(5, Number(rating) || 0));
    return '<span class="review-pots" role="img" aria-label="' + value + ' pot(s) sur 5">' + [1, 2, 3, 4, 5].map(function (n) {
      return '<span class="review-pot' + (n <= value ? " is-on" : "") + '">' + POT_ICON + '</span>';
    }).join("") + '</span>';
  }

  async function viewReviews(el) {
    el.innerHTML = '<div class="panel"><p class="admin-hint">Chargement des avis…</p></div>';
    var data = null;
    var loadError = "";
    try { data = await api("/reviews"); } catch (error) { loadError = error.message; }
    var reviews = (data && data.data && data.data.reviews) || [];
    var counts = (data && data.data && data.data.counts) || {};
    state.reviews = reviews;
    var STATUS = { pending: "En attente", approved: "Publié", refused: "Refusé", archived: "Archivé" };

    function reviewCard(review) {
      var date = "";
      try { date = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(new Date(review.createdAt)); } catch (e) {}
      var actions = "";
      function action(status, label) {
        return '<button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-review-id="' + esc(review.id) + '" data-review-status="' + status + '">' + label + '</button>';
      }
      if (review.status !== "approved") actions += action("approved", "Approuver");
      if (review.status !== "refused") actions += action("refused", "Refuser");
      if (review.status !== "pending") actions += action("pending", "Remettre en attente");
      if (review.status !== "archived") actions += action("archived", "Archiver");
      return '<article class="review-item review-item--' + esc(review.status) + '">' +
        '<div class="review-item__head">' + potsMarkup(review.rating) +
          '<span class="review-item__status">' + esc(STATUS[review.status] || review.status) + '</span>' +
          '<span class="review-item__date">' + esc(date) + '</span>' +
        '</div>' +
        '<p class="review-item__comment">« ' + esc(review.comment) + ' »</p>' +
        '<p class="review-item__meta">' + esc(review.name || "Client") + (review.email ? ' · ' + esc(review.email) : "") + (review.productName ? ' · ' + esc(review.productName) : "") + '</p>' +
        '<div class="admin-table__actions">' + actions + '</div>' +
      '</article>';
    }

    function group(status, title, empty) {
      var list = reviews.filter(function (review) { return review.status === status; });
      return '<div class="review-group"><h3 class="market-group__title">' + esc(title) + ' <span>' + list.length + '</span></h3>' +
        (list.length ? list.map(reviewCard).join("") : '<p class="admin-hint">' + esc(empty) + '</p>') + '</div>';
    }

    el.innerHTML =
      (loadError ? '<div class="banner banner--warn"><span class="banner__icon" aria-hidden="true">◉</span><span><strong>Les avis n\'ont pas pu être chargés.</strong> ' + esc(loadError) + '</span></div>' : '') +
      '<div class="banner banner--info"><span class="banner__icon" aria-hidden="true">✦</span><span>Aucun avis n\'est publié automatiquement. Approuvez un avis pour l\'afficher dans la section « Avis clients » de l\'accueil ; refusez-le ou archivez-le pour le retirer.</span></div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Avis clients</h2><p class="panel__sub">' + reviews.length + ' avis reçu(s) · ' + (counts.pending || 0) + ' en attente de modération.</p></div></div>' +
        group("pending", "À modérer", "Aucun avis en attente.") +
        group("approved", "Publiés", "Aucun avis publié pour le moment.") +
        group("refused", "Refusés", "Aucun avis refusé.") +
        group("archived", "Archivés", "Aucun avis archivé.") +
      '</div>';

    el.addEventListener("click", async function (event) {
      var btn = event.target.closest("[data-review-status]");
      if (!btn) return;
      var status = btn.getAttribute("data-review-status");
      var id = btn.getAttribute("data-review-id");
      if (status === "archived" && !window.confirm("Archiver cet avis ? Il ne sera plus affiché sur le site.")) return;
      btn.disabled = true;
      try {
        await api("/reviews/" + encodeURIComponent(id) + "/status", { method: "PATCH", body: JSON.stringify({ status: status }) });
        toast(status === "approved" ? "Avis approuvé et publié." : status === "refused" ? "Avis refusé." : status === "archived" ? "Avis archivé." : "Avis remis en attente.");
        renderApp();
      } catch (error) { toast(error.message); btn.disabled = false; }
    });
  }

  /* ------------------------------------------------------ Assistant virtuel */
  async function viewChatbot(el) {
    el.innerHTML = '<div class="panel"><p class="admin-hint">Chargement de l\'assistant…</p></div>';
    var data = null;
    var loadError = "";
    try { data = await api("/chatbot"); } catch (error) { loadError = error.message; }
    var payload = (data && data.data) || { settings: {}, faq: [], unanswered: [], proRequests: [] };
    var settings = payload.settings || {};
    var faq = payload.faq || [];
    var unanswered = payload.unanswered || [];
    var proRequests = payload.proRequests || [];
    var editing = state.editingFaq || null;

    function faqRow(item) {
      return '<article class="request-item"><div class="request-item__head"><span class="request-item__ref">' + esc(item.question) + '</span><span class="request-item__meta">' + esc(item.category || "Sans catégorie") + ' · ' + (item.active === false ? "Inactive" : "Active") + '</span></div>' +
        '<p class="request-item__items">' + esc(item.answer) + '</p>' +
        '<div class="admin-table__actions"><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-faq-edit="' + esc(item.id) + '">Modifier</button><button class="admin-btn admin-btn--danger admin-btn--small" type="button" data-faq-delete="' + esc(item.id) + '">Supprimer</button></div></article>';
    }
    function unansweredRow(item) {
      return '<article class="request-item"><div class="request-item__head"><span class="request-item__ref">' + esc(item.question) + '</span><span class="request-item__meta">× ' + (item.count || 1) + ' · ' + esc(item.lastAt || "") + '</span></div>' +
        '<div class="admin-table__actions"><button class="admin-btn admin-btn--ghost admin-btn--small" type="button" data-unanswered-faq="' + esc(item.id) + '">Créer une FAQ</button><button class="admin-btn admin-btn--danger admin-btn--small" type="button" data-unanswered-delete="' + esc(item.id) + '">Supprimer</button></div></article>';
    }
    function proRow(item) {
      return '<article class="request-item"><div class="request-item__head"><span class="request-item__ref">' + esc(item.company || item.name || "Demande pro") + '</span><span class="request-item__meta">' + esc(item.createdAt || "") + '</span></div>' +
        '<p class="request-item__meta">' + esc([item.name, item.email, item.phone, item.activity].filter(Boolean).join(" · ")) + '</p>' +
        '<p class="request-item__items">' + esc(item.subject || "") + ' - ' + esc(item.message || "") + '</p>' +
        '<p class="request-item__meta">ERP : ' + esc(item.erpStatus || "-") + ' · E-mail : ' + esc(item.emailStatus || "-") + '</p>' +
        '<div class="admin-actions"><select class="admin-input" data-pro-status="' + esc(item.id) + '">' + ["new", "treated", "archived"].map(function (status) { return '<option value="' + status + '"' + (item.status === status ? " selected" : "") + '>' + (status === "new" ? "Nouvelle" : status === "treated" ? "Traitée" : "Archivée") + '</option>'; }).join("") + '</select></div></article>';
    }

    el.innerHTML =
      (loadError ? '<div class="banner banner--warn"><span class="banner__icon" aria-hidden="true">◉</span><span><strong>Chargement impossible.</strong> ' + esc(loadError) + '</span></div>' : '') +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Réglages de l\'assistant</h2><p class="panel__sub">Les réponses produits, marchés et activités sont calculées depuis les données réelles du site.</p></div><span class="erp-badge ' + (settings.enabled ? "is-on" : "is-off") + '">' + (settings.enabled ? "Activé" : "Désactivé") + '</span></div>' +
        '<label class="switch" for="chat-enabled"><input id="chat-enabled" type="checkbox"' + (settings.enabled ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Activer l\'assistant</span></label>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="chat-name">Nom de l\'assistant</label><input id="chat-name" value="' + esc(settings.name || "") + '" maxlength="80"></div>' +
          '<div class="admin-field"><label for="chat-retention">Conservation des questions (jours)</label><input id="chat-retention" type="number" min="1" max="3650" value="' + (settings.retentionDays || 90) + '"></div>' +
        '</div>' +
        '<div class="admin-field"><label for="chat-welcome">Message de bienvenue</label><textarea id="chat-welcome" rows="3" maxlength="500">' + esc(settings.welcome || "") + '</textarea></div>' +
        '<div class="admin-field"><label for="chat-suggestions">Suggestions (une par ligne)</label><textarea id="chat-suggestions" rows="4">' + esc((settings.suggestions || []).join("\n")) + '</textarea></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="chat-hours">Horaires d\'accueil (facultatif)</label><textarea id="chat-hours" rows="2">' + esc(settings.hours || "") + '</textarea></div>' +
          '<div class="admin-field"><label for="chat-visit">Conditions de visite (facultatif)</label><textarea id="chat-visit" rows="2">' + esc(settings.visitConditions || "") + '</textarea></div>' +
          '<div class="admin-field"><label for="chat-market">Informations marchés (facultatif)</label><textarea id="chat-market" rows="2">' + esc(settings.marketInfo || "") + '</textarea></div>' +
          '<div class="admin-field"><label for="chat-story">Histoire / savoir-faire validé (facultatif)</label><textarea id="chat-story" rows="2">' + esc(settings.story || "") + '</textarea></div>' +
          '<div class="admin-field"><label for="chat-pro">Informations professionnelles (facultatif)</label><textarea id="chat-pro" rows="2">' + esc(settings.proInfo || "") + '</textarea></div>' +
        '</div>' +
        '<p class="admin-hint">Aucune information n\'est inventée : laissez vide ce qui n\'est pas validé, l\'assistant proposera de contacter Vanessa.</p>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="button" data-chat-save>Enregistrer les réglages</button></div>' +
      '</div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Questions / réponses validées</h2><p class="panel__sub">Seules les réponses écrites ici sont utilisées pour les sujets non structurés.</p></div></div>' +
        '<form class="admin-form" data-faq-form>' +
          '<div class="admin-grid admin-grid--2"><div class="admin-field"><label for="faq-question">Question *</label><input id="faq-question" name="question" value="' + esc(editing ? editing.question : "") + '" required></div><div class="admin-field"><label for="faq-category">Catégorie</label><input id="faq-category" name="category" value="' + esc(editing ? editing.category || "" : "") + '"></div></div>' +
          '<div class="admin-field"><label for="faq-answer">Réponse *</label><textarea id="faq-answer" name="answer" rows="3" required>' + esc(editing ? editing.answer : "") + '</textarea></div>' +
          '<label class="switch" for="faq-active"><input id="faq-active" name="active" type="checkbox"' + (!editing || editing.active !== false ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Active</span></label>' +
          '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="submit">' + (editing ? "Enregistrer la FAQ" : "Ajouter la FAQ") + '</button>' + (editing ? '<button class="admin-btn admin-btn--ghost" type="button" data-faq-cancel>Annuler</button>' : '') + '</div><p class="admin-error" data-faq-error></p>' +
        '</form>' +
        '<div class="request-list">' + (faq.length ? faq.map(faqRow).join("") : '<div class="empty-panel"><strong>Aucune FAQ</strong><p>Ajoutez les réponses que Vanessa souhaite faire donner à l\'assistant.</p></div>') + '</div>' +
      '</div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Questions fréquentes des visiteurs</h2><p class="panel__sub">Questions sans réponse et demandes professionnelles, sans conversation complète.</p></div></div>' +
        '<h3 class="panel__title" style="font-size:18px">Sans réponse</h3>' +
        '<div class="request-list">' + (unanswered.length ? unanswered.map(unansweredRow).join("") : '<p class="admin-hint">Aucune question sans réponse.</p>') + '</div>' +
        '<h3 class="panel__title" style="font-size:18px;margin-top:12px">Demandes professionnelles</h3>' +
        '<div class="request-list">' + (proRequests.length ? proRequests.map(proRow).join("") : '<p class="admin-hint">Aucune demande professionnelle.</p>') + '</div>' +
      '</div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Tester l\'assistant</h2><p class="panel__sub">Teste une question sur les données enregistrées, sans l\'ajouter aux questions des visiteurs.</p></div></div>' +
        '<div class="admin-grid admin-grid--2"><div class="admin-field"><label for="chat-test-input">Question de test</label><input id="chat-test-input" placeholder="Ex. Quels sont vos horaires ?"></div><div class="admin-field"><label>&nbsp;</label><button class="admin-btn" type="button" data-chat-test>Envoyer le test</button></div></div>' +
        '<div class="request-item" data-chat-test-answer hidden></div>' +
      '</div>';

    el.querySelector("[data-chat-save]").addEventListener("click", async function () {
      try {
        await api("/chatbot", { method: "PUT", body: JSON.stringify({
          enabled: el.querySelector("#chat-enabled").checked,
          name: el.querySelector("#chat-name").value,
          welcome: el.querySelector("#chat-welcome").value,
          suggestions: el.querySelector("#chat-suggestions").value.split("\n").map((item) => item.trim()).filter(Boolean),
          hours: el.querySelector("#chat-hours").value,
          visitConditions: el.querySelector("#chat-visit").value,
          marketInfo: el.querySelector("#chat-market").value,
          story: el.querySelector("#chat-story").value,
          proInfo: el.querySelector("#chat-pro").value,
          retentionDays: Number(el.querySelector("#chat-retention").value || 90)
        }) });
        toast("Réglages de l'assistant enregistrés.");
        renderApp();
      } catch (error) { toast(error.message); }
    });

    var faqForm = el.querySelector("[data-faq-form]");
    faqForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      var errorEl = faqForm.querySelector("[data-faq-error]");
      errorEl.textContent = "";
      var payload = { question: faqForm.question.value, answer: faqForm.answer.value, category: faqForm.category.value, active: faqForm.active.checked };
      try {
        if (editing) await api("/chatbot/faq/" + encodeURIComponent(editing.id), { method: "PUT", body: JSON.stringify(payload) });
        else await api("/chatbot/faq", { method: "POST", body: JSON.stringify(payload) });
        toast("FAQ enregistrée.");
        state.editingFaq = null;
        renderApp();
      } catch (error) { errorEl.textContent = error.message; }
    });
    var cancelFaq = el.querySelector("[data-faq-cancel]");
    if (cancelFaq) cancelFaq.addEventListener("click", function () { state.editingFaq = null; renderApp(); });

    el.addEventListener("click", async function (event) {
      var edit = event.target.closest("[data-faq-edit]");
      if (edit) { state.editingFaq = faq.find((item) => item.id === edit.getAttribute("data-faq-edit")) || null; renderApp(); return; }
      var removeFaq = event.target.closest("[data-faq-delete]");
      if (removeFaq) {
        if (!window.confirm("Supprimer cette FAQ ?")) return;
        try { await api("/chatbot/faq/" + encodeURIComponent(removeFaq.getAttribute("data-faq-delete")), { method: "DELETE" }); toast("FAQ supprimée."); renderApp(); }
        catch (error) { toast(error.message); }
        return;
      }
      var toFaq = event.target.closest("[data-unanswered-faq]");
      if (toFaq) {
        var source = unanswered.find((item) => item.id === toFaq.getAttribute("data-unanswered-faq"));
        faqForm.question.value = source ? source.question : "";
        faqForm.answer.focus();
        faqForm.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      var removeUnanswered = event.target.closest("[data-unanswered-delete]");
      if (removeUnanswered) {
        try { await api("/chatbot/unanswered/" + encodeURIComponent(removeUnanswered.getAttribute("data-unanswered-delete")), { method: "DELETE" }); toast("Question supprimée."); renderApp(); }
        catch (error) { toast(error.message); }
        return;
      }
      var test = event.target.closest("[data-chat-test]");
      if (test) {
        var input = el.querySelector("#chat-test-input");
        var output = el.querySelector("[data-chat-test-answer]");
        try {
          var result = await api("/chatbot/test", { method: "POST", body: JSON.stringify({ message: input.value }) });
          output.hidden = false;
          output.innerHTML = '<div class="request-item__head"><span class="request-item__ref">Réponse simulée</span><span class="request-item__meta">' + esc(result.data.intent) + '</span></div><p class="request-item__items">' + esc(result.data.answer) + '</p>';
        } catch (error) { output.hidden = false; output.textContent = error.message; }
      }
    });
    el.addEventListener("change", async function (event) {
      var select = event.target.closest("[data-pro-status]");
      if (!select) return;
      try { await api("/chatbot/pro-requests/" + encodeURIComponent(select.getAttribute("data-pro-status")), { method: "PATCH", body: JSON.stringify({ status: select.value }) }); toast("Statut mis à jour."); }
      catch (error) { toast(error.message); }
    });
  }

  /* ---------------------------------------------------------------- Demandes */
  async function viewRequests(el) {
    el.innerHTML = '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Demandes clients</h2><p class="panel__sub">Les demandes sont enregistrées dans l\'ERP de La Ferme Savoyarde (module « Demandes entrantes »).</p></div></div><div data-requests-body><p class="admin-hint">Chargement…</p></div></div>';
    var body = el.querySelector("[data-requests-body]");
    try {
      var data = await api("/requests");
      var list = Array.isArray(data.data) ? data.data : (data.data && (data.data.requests || data.data.items)) || [];
      if (!list.length) {
        body.innerHTML = '<div class="empty-panel"><strong>Aucune demande pour le moment</strong><p>Les nouvelles demandes envoyées depuis le site apparaîtront ici.</p></div>';
        return;
      }
      body.innerHTML = '<div class="request-list">' + list.map(function (r) {
        var items = Array.isArray(r.items) ? r.items : [];
        return '<div class="request-item"><div class="request-item__head"><span class="request-item__ref">' + esc(r.reference || r.id || "Demande") + '</span><span class="request-item__meta">' + esc(r.submittedAt || r.createdAt || "") + '</span></div>' +
          '<span class="request-item__meta">' + esc([r.customer && (r.customer.firstName + " " + r.customer.lastName), r.customer && r.customer.email].filter(Boolean).join(" · ")) + '</span>' +
          (items.length ? '<span class="request-item__items">' + items.map(function (i) { return esc(i.quantity || 1) + " × " + esc(i.name || i.productId || ""); }).join(" · ") + '</span>' : '') + '</div>';
      }).join("") + '</div>';
    } catch (error) {
      body.innerHTML = '<div class="banner banner--warn"><span class="banner__icon" aria-hidden="true">◉</span><span><strong>' + esc(error.message) + '</strong><br>Endpoint requis côté ERP : <code>GET ' + esc(ERP_PATHS.requests) + '</code>. Aucune demande n\'est inventée localement.</span></div>';
    }
  }

  /* -------------------------------------------------------------- Paramètres */
  async function viewSettings(el) {
    var user = state.session.user || {};
    var o = state.overview || {};
    var christmas = null;
    try { var christmasResponse = await api("/christmas"); christmas = christmasResponse.data; } catch (error) { christmas = null; }
    var social = null;
    try { var socialResponse = await api("/social"); social = socialResponse.data; } catch (error) { social = null; }
    var emailSettings = null;
    try { var emailResponse = await api("/email-settings"); emailSettings = emailResponse.data; } catch (error) { emailSettings = null; }
    var locationSettings = null;
    try { var locationResponse = await api("/location"); locationSettings = locationResponse.data; } catch (error) { locationSettings = null; }
    var locationValue = (locationSettings && locationSettings.location) || { name: "La Ferme Savoyarde", address: "28 rue de la Mairie", postalCode: "73390", city: "Chamousset", region: "Savoie", country: "France", latitude: 45.557242, longitude: 6.203107 };
    var marker = Boolean(window.LFSNoel && window.LFSNoel.getToken());
    var noelStatusText = !christmas ? "Réglage indisponible" : christmas.armed ? "Activée" : "Désactivée";
    var noelStatusClass = christmas && christmas.armed ? "is-active" : "is-off";
    var noelLocalNote = !christmas ? "Le réglage n'a pas pu être chargé." : christmas.armed
      ? (marker ? "Déclencheur présent dans ce navigateur : l'animation se jouera à chaque chargement de l'accueil tant qu'elle reste activée." : "Ce navigateur ne possède pas le déclencheur. Activez et enregistrez pour l'armer ici.")
      : "Aucun déclencheur n'est posé dans ce navigateur.";
    var christmasPanel =
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">🎄 Surprise de Noël</h2><p class="panel__sub">L\'animation reste active jusqu\'à ce que vous la désactiviez.</p></div><span class="noel-status ' + noelStatusClass + '">' + esc(noelStatusText) + '</span></div>' +
        '<div class="noel-setting">' +
          '<label class="switch" for="noel-armed"><input id="noel-armed" data-noel-armed type="checkbox"' + (christmas && christmas.armed ? " checked" : "") + (christmas ? "" : " disabled") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Prêt pour le cadeau</span></label>' +
          '<span class="noel-toggle-word" data-noel-toggle-word>' + (christmas && christmas.armed ? "Désactiver" : "Activer") + '</span>' +
        '</div>' +
        '<p class="admin-hint">Le déclenchement vise uniquement le navigateur où la surprise est armée (marqueur local), jamais tous les visiteurs. Elle se rejoue à chaque chargement de l\'accueil tant que le réglage reste activé.</p>' +
        '<p class="admin-hint" data-noel-local>' + esc(noelLocalNote) + '</p>' +
        '<p class="admin-error" data-noel-error></p>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="button" data-noel-save' + (christmas ? "" : " disabled") + '>Enregistrer</button><button class="admin-btn" type="button" data-noel-preview>Prévisualiser la surprise</button></div>' +
      '</div>';

    var socialPanel =
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Réseaux sociaux</h2><p class="panel__sub">Page Facebook affichée sur l\'accueil, chargée seulement après consentement du visiteur.</p></div><span class="erp-badge ' + (social && social.facebookEnabled ? "is-on" : "is-off") + '">Facebook ' + (social && social.facebookEnabled ? "activé" : "désactivé") + '</span></div>' +
        '<div class="admin-field"><label for="social-facebook-url">URL de la page Facebook</label><input id="social-facebook-url" value="' + esc((social && social.facebookUrl) || "") + '" placeholder="https://www.facebook.com/..."><p class="admin-hint">Adresse publique de la page, en https.</p></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="social-facebook-title">Titre de la rubrique</label><input id="social-facebook-title" maxlength="120" value="' + esc((social && social.facebookTitle) || "") + '"></div>' +
          '<div class="admin-field"><label for="social-facebook-intro">Texte d\'introduction</label><textarea id="social-facebook-intro" rows="3" maxlength="500">' + esc((social && social.facebookIntro) || "") + '</textarea></div>' +
        '</div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<label class="switch" for="social-facebook-enabled"><input id="social-facebook-enabled" type="checkbox"' + (social && social.facebookEnabled ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Afficher sur le site</span></label>' +
          '<label class="switch" for="social-facebook-home"><input id="social-facebook-home" type="checkbox"' + (social && social.facebookOnHome ? " checked" : "") + '><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Afficher sur l\'accueil</span></label>' +
        '</div>' +
        '<p class="admin-hint">Le plugin officiel Facebook n\'est chargé qu\'après consentement et à l\'approche de la section. Vanessa ne recopie jamais les publications : Facebook reste la source.</p>' +
        '<p class="admin-error" data-social-error></p>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="button" data-social-save>Enregistrer</button></div>' +
      '</div>';
    var emailPanel =
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Notifications par e-mail</h2><p class="panel__sub">Adresse qui reçoit les notifications des formulaires.</p></div><span class="erp-badge ' + (emailSettings && emailSettings.emailConfigured ? "is-on" : "is-off") + '">' + (emailSettings && emailSettings.emailConfigured ? "Service e-mail configuré" : "Service e-mail non configuré") + '</span></div>' +
        '<div class="admin-field"><label for="email-recipient">Adresse e-mail de réception des formulaires</label><input id="email-recipient" type="email" value="' + esc((emailSettings && emailSettings.recipient) || "chatelainnils@gmail.com") + '"><p class="admin-hint">Adresse par défaut : chatelainnils@gmail.com. Priorité : ce réglage, puis EMAIL_TO, puis l\'adresse par défaut.</p></div>' +
        '<p class="admin-hint">S\'applique aux notifications e-mail gérées par le site : demandes de produits, avis clients, demandes professionnelles et tests. Le formulaire de contact est transmis directement à l\'ERP.</p>' +
        '<p class="admin-hint">L\'adresse seule ne suffit pas : l\'envoi nécessite un service configuré côté serveur (SMTP Gmail via SMTP_* dans le fichier .env, ou Brevo/Resend via EMAIL_API_* ; voir env.example). Aucune clé n\'est exposée dans le navigateur.</p>' +
        '<p class="admin-error" data-email-error></p><p class="admin-notice admin-notice--success" data-email-ok hidden></p>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="button" data-email-save>Enregistrer</button><button class="admin-btn" type="button" data-email-test>Tester l\'envoi</button><button class="admin-btn admin-btn--ghost" type="button" data-email-reset>Réinitialiser</button></div>' +
      '</div>';
    var locationPanel =
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Localisation de La Ferme Savoyarde</h2><p class="panel__sub">Adresse et coordonnées affichées sur la carte de l\'accueil.</p></div><span class="erp-badge is-on">Carte OpenStreetMap</span></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="admin-field"><label for="loc-name">Nom affiché</label><input id="loc-name" value="' + esc(locationValue.name) + '"></div>' +
          '<div class="admin-field"><label for="loc-address">Adresse</label><input id="loc-address" value="' + esc(locationValue.address) + '"></div>' +
          '<div class="admin-field"><label for="loc-postal">Code postal</label><input id="loc-postal" value="' + esc(locationValue.postalCode) + '"></div>' +
          '<div class="admin-field"><label for="loc-city">Ville</label><input id="loc-city" value="' + esc(locationValue.city) + '"></div>' +
          '<div class="admin-field"><label for="loc-region">Région</label><input id="loc-region" value="' + esc(locationValue.region) + '"></div>' +
          '<div class="admin-field"><label for="loc-country">Pays</label><input id="loc-country" value="' + esc(locationValue.country) + '"></div>' +
          '<div class="admin-field"><label for="loc-lat">Latitude</label><input id="loc-lat" type="number" step="0.000001" value="' + esc(locationValue.latitude) + '"></div>' +
          '<div class="admin-field"><label for="loc-lon">Longitude</label><input id="loc-lon" type="number" step="0.000001" value="' + esc(locationValue.longitude) + '"></div>' +
        '</div>' +
        '<p class="admin-hint">Valeurs par défaut fournies par le géocodage Nominatim de l\'adresse réelle : 45.557242, 6.203107. Vérifiez-les si l\'adresse change.</p>' +
        '<p class="admin-error" data-location-error></p><p class="admin-notice admin-notice--success" data-location-ok hidden></p>' +
        '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="button" data-location-save>Enregistrer la localisation</button></div>' +
      '</div>';
    el.innerHTML =
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Mon compte</h2><p class="panel__sub">' + esc(user.email || "") + '</p></div><span class="erp-badge is-on">Session active</span></div>' +
        '<p class="admin-hint">Les comptes administrateurs sont créés uniquement côté serveur : <code>node admin-cli.js create</code>. Aucun mot de passe n\'est stocké dans le projet.</p>' +
      '</div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Changer mon mot de passe</h2><p class="panel__sub">12 caractères minimum, plusieurs types de caractères.</p></div></div>' +
        '<form class="admin-form" data-password-form novalidate>' +
          '<div class="admin-grid admin-grid--2"><div class="admin-field"><label for="pw-current">Mot de passe actuel</label><input id="pw-current" name="current" type="password" autocomplete="current-password" required></div>' +
          '<div class="admin-field"><label for="pw-new">Nouveau mot de passe</label><input id="pw-new" name="next" type="password" autocomplete="new-password" required></div></div>' +
          '<p class="admin-error" data-password-error></p><p class="admin-notice admin-notice--success" data-password-ok hidden></p>' +
          '<div class="admin-actions"><button class="admin-btn admin-btn--solid" type="submit">Mettre à jour</button></div>' +
        '</form>' +
      '</div>' +
      '<div class="panel"><div class="panel__head"><div><h2 class="panel__title">Connexions</h2><p class="panel__sub">État des services configurés sur le serveur.</p></div></div>' +
        '<div class="admin-grid admin-grid--2">' +
          '<div class="stat-card"><span class="stat-card__label">Catalogue du site</span><span class="erp-badge is-on">serveur</span><span class="stat-card__note">Stockage : <code>data/catalogue.json</code><br>API publique : <code>/api/catalogue</code></span></div>' +
          '<div class="stat-card"><span class="stat-card__label">Marchés du site</span><span class="erp-badge is-on">serveur</span><span class="stat-card__note">Stockage : <code>data/markets.json</code><br>API publique : <code>/api/markets</code> · fuseau Europe/Paris</span></div>' +
          '<div class="stat-card"><span class="stat-card__label">ERP demandes</span><span class="erp-badge ' + (o.erpConfigured ? "is-on" : "is-off") + '">' + (o.erpConfigured ? "configuré" : "non configuré") + '</span><span class="stat-card__note">Demandes clients : ' + esc(ERP_PATHS.requests) + '</span></div>' +
          '<div class="stat-card"><span class="stat-card__label">E-mail</span><span class="erp-badge ' + (o.emailConfigured ? "is-on" : "is-off") + '">' + (o.emailConfigured ? "configuré" : "non configuré") + '</span><span class="stat-card__note">Réinitialisation de mot de passe et notifications.</span></div>' +
        '</div>' +
      '</div>' + christmasPanel + socialPanel + emailPanel + locationPanel;

    var form = el.querySelector("[data-password-form]");
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      var error = form.querySelector("[data-password-error]");
      var ok = form.querySelector("[data-password-ok]");
      error.textContent = ""; ok.hidden = true;
      try {
        var data = await api("/password/change", { method: "POST", body: JSON.stringify({ currentPassword: form.current.value, newPassword: form.next.value }) });
        ok.textContent = data.message || "Mot de passe mis à jour.";
        ok.hidden = false;
        form.reset();
      } catch (err) { error.textContent = err.message; }
    });

    /* Surprise de Noël */
    var noelCheckbox = el.querySelector("[data-noel-armed]");
    var noelError = el.querySelector("[data-noel-error]");
    if (noelCheckbox) {
      noelCheckbox.addEventListener("change", function () {
        var word = el.querySelector("[data-noel-toggle-word]");
        if (word) word.textContent = noelCheckbox.checked ? "Désactiver" : "Activer";
      });
    }
    var noelSave = el.querySelector("[data-noel-save]");
    if (noelSave) noelSave.addEventListener("click", async function () {
      noelError.textContent = "";
      var armed = noelCheckbox.checked;
      if (armed && (!window.LFSNoel || !window.LFSNoel.canStore())) {
        noelError.textContent = "Ce navigateur n'autorise pas le stockage local : la surprise ne peut pas être armée de façon fiable.";
        return;
      }
      noelSave.disabled = true;
      try {
        var result = await api("/christmas", { method: "PUT", body: JSON.stringify({ armed: armed }) });
        if (armed) {
          if (!result.data.token || !window.LFSNoel.setToken(result.data.token)) {
            await api("/christmas", { method: "PUT", body: JSON.stringify({ armed: false }) });
            throw new Error("Le déclencheur n'a pas pu être conservé dans ce navigateur : la surprise a été désactivée.");
          }
          if (window.LFSNoel) window.LFSNoel.clearSession();
          toast("Surprise activée pour ce navigateur.");
        } else {
          if (window.LFSNoel) window.LFSNoel.clearToken();
          toast("Surprise désactivée.");
        }
        renderApp();
      } catch (error) {
        noelError.textContent = error.message;
        noelSave.disabled = false;
      }
    });
    var noelPreview = el.querySelector("[data-noel-preview]");
    if (noelPreview) noelPreview.addEventListener("click", function () {
      if (window.LFSNoel) window.LFSNoel.play({ preview: true });
      else if (noelError) noelError.textContent = "L'animation n'est pas disponible dans ce navigateur.";
    });

    /* Réseaux sociaux */
    var socialSave = el.querySelector("[data-social-save]");
    if (socialSave) socialSave.addEventListener("click", async function () {
      var error = el.querySelector("[data-social-error]");
      error.textContent = "";
      socialSave.disabled = true;
      try {
        await api("/social", {
          method: "PUT",
          body: JSON.stringify({
            facebookUrl: el.querySelector("#social-facebook-url").value,
            facebookTitle: el.querySelector("#social-facebook-title").value,
            facebookIntro: el.querySelector("#social-facebook-intro").value,
            facebookEnabled: el.querySelector("#social-facebook-enabled").checked,
            facebookOnHome: el.querySelector("#social-facebook-home").checked
          })
        });
        toast("Réseaux sociaux enregistrés.");
        renderApp();
      } catch (err) {
        error.textContent = err.message;
        socialSave.disabled = false;
      }
    });

    /* Notifications par e-mail */
    var emailError = el.querySelector("[data-email-error]");
    var emailOk = el.querySelector("[data-email-ok]");
    function showEmailMessage(success, message) {
      if (emailError) emailError.textContent = success ? "" : message;
      if (emailOk) { emailOk.hidden = !success; emailOk.textContent = success ? message : ""; }
    }
    var emailSave = el.querySelector("[data-email-save]");
    if (emailSave) emailSave.addEventListener("click", async function () {
      try {
        var result = await api("/email-settings", { method: "PUT", body: JSON.stringify({ recipient: el.querySelector("#email-recipient").value }) });
        showEmailMessage(true, "Adresse enregistrée : " + result.data.recipient);
      } catch (error) { showEmailMessage(false, error.message); }
    });
    var emailTest = el.querySelector("[data-email-test]");
    if (emailTest) emailTest.addEventListener("click", async function () {
      showEmailMessage(true, "Envoi du test en cours…");
      try {
        var result = await api("/email-settings/test", { method: "POST" });
        showEmailMessage(true, result.message || "E-mail de test envoyé.");
      } catch (error) { showEmailMessage(false, error.message); }
    });
    var emailReset = el.querySelector("[data-email-reset]");
    if (emailReset) emailReset.addEventListener("click", async function () {
      try {
        var result = await api("/email-settings/reset", { method: "POST" });
        el.querySelector("#email-recipient").value = result.data.recipient;
        showEmailMessage(true, "Adresse réinitialisée à " + result.data.recipient + ".");
      } catch (error) { showEmailMessage(false, error.message); }
    });

    var locationSave = el.querySelector("[data-location-save]");
    if (locationSave) locationSave.addEventListener("click", async function () {
      var error = el.querySelector("[data-location-error]");
      var ok = el.querySelector("[data-location-ok]");
      error.textContent = "";
      ok.hidden = true;
      try {
        await api("/location", { method: "PUT", body: JSON.stringify({
          name: el.querySelector("#loc-name").value,
          address: el.querySelector("#loc-address").value,
          postalCode: el.querySelector("#loc-postal").value,
          city: el.querySelector("#loc-city").value,
          region: el.querySelector("#loc-region").value,
          country: el.querySelector("#loc-country").value,
          latitude: el.querySelector("#loc-lat").value,
          longitude: el.querySelector("#loc-lon").value
        }) });
        ok.textContent = "Localisation enregistrée. La carte de l'accueil sera mise à jour au prochain chargement.";
        ok.hidden = false;
      } catch (err) { error.textContent = err.message; }
    });
  }

  /* ------------------------------------------------- Miniatures avec Gemini (studio)
     Le studio est entièrement manuel : le prompt est copié dans Gemini par
     Vanessa, qui joint elle-même les images nécessaires. Aucun appel API
     Gemini n'est effectué depuis le navigateur. */
  var GEMINI_FRUIT_TOKENS = ["groseille", "griotte", "fraise", "myrtille", "framboise", "pomme", "abricot", "cerise", "mure", "cassis", "poire", "peche", "melon", "figue", "coing", "agrumes", "citron", "orange", "kiwi", "banane", "mirabelle", "prune", "quetsche", "rhubarbe", "menthe", "vanille", "pamplemousse"];
  function geminiDeaccent(text) {
    return String(text == null ? "" : text).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  function geminiDetectFruits(texts) {
    var found = [];
    (Array.isArray(texts) ? texts : [texts]).forEach(function (text) {
      var words = geminiDeaccent(String(text || "")).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      words.forEach(function (word) {
        if (GEMINI_FRUIT_TOKENS.indexOf(word) !== -1 && found.indexOf(word) === -1) found.push(word);
      });
    });
    return found;
  }
  function geminiStudioData(product) {
    if (!product) return { name: "", line: "", ingredients: [], image: null };
    return {
      name: String(product.name || "").trim(),
      line: String(product.line || "").trim(),
      ingredients: Array.isArray(product.ingredients) ? product.ingredients.slice() : [],
      image: (typeof product.image === "string" && product.image) || null
    };
  }
  function geminiReadDraftData() {
    var form = document.querySelector("[data-product-form]");
    if (!form) return null;
    var nameInput = form.querySelector("#p-name");
    var lineInput = form.querySelector("#p-line");
    var ingredientsInput = form.querySelector("#p-ingredients");
    if (!nameInput && !lineInput && !ingredientsInput) return null;
    var image = null;
    if (state.imageData) image = state.imageData;
    else if (state.editing && state.editing.image) image = state.editing.image;
    return {
      name: nameInput ? String(nameInput.value || "").trim() : "",
      line: lineInput ? String(lineInput.value || "").trim() : "",
      ingredients: ingredientsInput ? splitList(ingredientsInput.value) : [],
      image: image
    };
  }
  function geminiPrepareData(data) {
    var texts = [data.name, data.line].concat(data.ingredients || []);
    data.fruits = geminiDetectFruits(texts);
    data.missingName = String(data.name || "").trim().length < 2;
    data.missingFruits = !(data.fruits && data.fruits.length);
    return data;
  }
  function geminiBuildPrompt(data, modelText) {
    var name = String(data.name || "").trim();
    var fruits = data.fruits && data.fruits.length ? data.fruits.join(", ") : "à compléter";
    var prompt = String(modelText || "").split("{produit}").join(name || "le produit sélectionné");
    prompt = prompt.split("{fruits}").join(fruits);
    return prompt;
  }
  function geminiCopyFallback(value) {
    var ta = document.createElement("textarea");
    ta.value = value;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    ta.remove();
    return ok;
  }
  function geminiCopyText(text) {
    var value = String(text || "");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(value).then(function () { return true; }, function () { return geminiCopyFallback(value); });
    }
    return Promise.resolve(geminiCopyFallback(value));
  }
  function showGeminiError(studio, message) {
    var warning = studio.querySelector("#gs-warning");
    if (warning) { warning.hidden = false; warning.textContent = message; }
  }
  function closeGeminiStudio() {
    var el = document.getElementById("gemini-studio");
    if (el) el.remove();
  }
  function geminiCreateStudio() {
    var el = document.createElement("div");
    el.className = "gemini-studio";
    el.id = "gemini-studio";
    el.innerHTML =
      '<div class="gemini-studio__panel">' +
      '  <h2>Miniature avec Gemini</h2>' +
      '  <p class="gemini-studio__source">Produit : <strong id="gs-name"></strong> <span id="gs-source"></span></p>' +
      '  <div class="gemini-studio__photos">' +
      '    <figure><h4>Photo du pot</h4><div id="gs-pot" class="gemini-studio__img"><span>Aucune photo</span></div><p class="gemini-studio__hint">La photo du pot, si elle existe, est utilisée comme référence principale.</p></figure>' +
      '    <figure><h4>Photo de référence de la collection</h4><div id="gs-ref" class="gemini-studio__img"><span>Aucune photo</span></div><p class="gemini-studio__hint">Une photo existante du site illustre le style de la collection.</p></figure>' +
      '  </div>' +
      '  <p id="gs-fruits" class="gemini-studio__fruits"></p>' +
      '  <p id="gs-warning" class="gemini-studio__warning" hidden>Aucun fruit détecté dans les informations du produit. Complétez les fruits avant de générer le prompt.</p>' +
      '  <div class="gemini-studio__prompt">' +
      '    <label for="gs-model">Modèle de prompt</label>' +
      '    <select id="gs-model"></select>' +
      '    <label for="gs-prompt">Prompt</label>' +
      '    <textarea id="gs-prompt" rows="8"></textarea>' +
      '    <p class="gemini-studio__hint">Le prompt peut être modifié. Les modèles de la bibliothèque sont gérés ci-dessous.</p>' +
      '  </div>' +
      '  <ol id="gs-instructions">' +
      '    <li>Copier le prompt.</li><li>Ouvrir Gemini.</li><li>Ajouter la photo du véritable pot.</li><li>Ajouter la photo de référence de la collection.</li><li>Coller le prompt et générer l\'image.</li><li>Télécharger le résultat.</li><li>Revenir dans l\'administration et importer l\'image.</li>' +
      '  </ol>' +
      '  <div class="gemini-studio__actions">' +
      '    <button type="button" class="admin-btn admin-btn--ghost" data-gemini-copy>Copier le prompt</button>' +
      '    <button type="button" class="admin-btn admin-btn--ghost" data-gemini-gemini>Ouvrir Gemini</button>' +
      '    <button type="button" class="admin-btn admin-btn--ghost" data-gemini-import>Importer le résultat</button>' +
      '    <button type="button" class="admin-btn admin-btn--ghost" data-gemini-restart>Recommencer</button>' +
      '    <button type="button" class="admin-btn admin-btn--solid" data-gemini-validate>Valider</button>' +
      '    <button type="button" class="admin-btn" data-gemini-cancel>Annuler</button>' +
      '  </div>' +
      '  <input type="file" id="gs-import-input" accept="image/jpeg,image/png,image/webp" hidden>' +
      '  <div id="gs-import-preview" hidden>' +
      '    <h4>Résultat importé</h4>' +
      '    <div class="gemini-studio__compare"><div><h5>Importée</h5><img id="gs-imported-img"></div><div><h5>Photo actuelle</h5><img id="gs-current-img"></div></div>' +
      '  </div>' +
      '  <div id="gs-models" hidden>' +
      '    <h3>Bibliothèque de prompts</h3>' +
      '    <ul id="gs-models-list"></ul>' +
      '    <button type="button" class="admin-btn admin-btn--ghost" data-gemini-add-model>Ajouter un modèle</button>' +
      '    <button type="button" class="admin-btn admin-btn--ghost" data-gemini-reset>Réinitialiser le modèle principal</button>' +
      '  </div>' +
      '</div>';
    return el;
  }
  function geminiModelOptionsHtml(models, selectedId) {
    return models.map(function (m) {
      return '<option value="' + esc(m.id) + '"' + (m.id === selectedId ? " selected" : "") + ">" + esc(m.label || m.id) + "</option>";
    }).join("");
  }
  function geminiSetPrompt(studio, gemini) {
    var modelSelect = studio.querySelector("#gs-model");
    var model = gemini.models.find(function (m) { return m.id === gemini.modelId; }) || null;
    var prompt = geminiBuildPrompt(gemini.data, model ? String(model.text || "") : "");
    var promptArea = studio.querySelector("#gs-prompt");
    promptArea.value = prompt;
    promptArea.addEventListener("input", function () {
      gemini.prompt = promptArea.value;
    });
    modelSelect.addEventListener("change", function () {
      gemini.modelId = modelSelect.value;
      var nextModel = gemini.models.find(function (m) { return m.id === gemini.modelId; }) || null;
      promptArea.value = geminiBuildPrompt(gemini.data, nextModel ? String(nextModel.text || "") : "");
      gemini.prompt = promptArea.value;
    });
  }
  function renderGeminiStudio(studio, gemini, referenceImage) {
    var nameEl = studio.querySelector("#gs-name");
    nameEl.textContent = gemini.data.missingName ? "Nom manquant" : String(gemini.data.name || "Produit");
    var sourceEl = studio.querySelector("#gs-source");
    sourceEl.textContent = gemini.sourceLabel;
    var potEl = studio.querySelector("#gs-pot");
    if (gemini.data.image) potEl.innerHTML = '<img src="' + esc(gemini.data.image) + '" alt="Photo du pot">';
    else potEl.innerHTML = '<span>Aucune photo</span>';
    var refEl = studio.querySelector("#gs-ref");
    if (referenceImage) refEl.innerHTML = '<img src="' + esc(referenceImage) + '" alt="Photo de référence de la collection">';
    else refEl.innerHTML = '<span>Aucune photo</span>';
    var fruitsEl = studio.querySelector("#gs-fruits");
    var fruits = gemini.data.fruits || [];
    if (fruits.length) fruitsEl.textContent = "Fruits détectés (uniquement ceux présents dans les informations du produit) : " + fruits.join(", ");
    else fruitsEl.textContent = "Aucun fruit détecté dans les informations du produit.";
    var warningEl = studio.querySelector("#gs-warning");
    if (gemini.data.missingName || gemini.data.missingFruits) {
      warningEl.hidden = false;
      warningEl.textContent = gemini.data.missingName
        ? "Le nom du produit est requis pour générer le prompt."
        : "Aucun fruit détecté dans les informations du produit. Complétez les fruits avant de générer le prompt.";
    } else {
      warningEl.hidden = true;
    }
    var modelSelect = studio.querySelector("#gs-model");
    modelSelect.innerHTML = geminiModelOptionsHtml(gemini.models, gemini.modelId);
    geminiSetPrompt(studio, gemini);
    var modelsList = studio.querySelector("#gs-models-list");
    modelsList.innerHTML = gemini.models.map(function (m) {
      return '<li><strong>' + esc(m.id) + '</strong> — ' + esc(m.label || m.id) + "</li>";
    }).join("");
  }
  function renderGeminiImport(studio, gemini) {
    var preview = studio.querySelector("#gs-import-preview");
    preview.hidden = false;
    var importedImg = studio.querySelector("#gs-imported-img");
    importedImg.src = gemini.imported;
    var currentImg = studio.querySelector("#gs-current-img");
    currentImg.src = gemini.currentImage || gemini.data.image || "";
  }
  async function openGeminiStudio(data, sourceLabel, product) {
    if (document.getElementById("gemini-studio")) return;
    var studio = geminiCreateStudio();
    document.body.appendChild(studio);
    var gemini = {
      data: geminiPrepareData(data || { name: "", line: "", ingredients: [], image: null }),
      sourceLabel: sourceLabel,
      sourceType: product ? "product" : "draft",
      product: product || null,
      imported: null,
      modelId: null,
      prompt: "",
      models: [],
      currentImage: null
    };
    if (gemini.sourceType === "product" && gemini.product) gemini.currentImage = gemini.product.image || null;
    else if (gemini.data.image) gemini.currentImage = gemini.data.image;
    try {
      var modelsRes = await api("/gemini/prompts");
      gemini.models = ((modelsRes.data && modelsRes.data.models) || []).slice();
      if (!gemini.models.length) throw new Error("Bibliothèque de prompts vide.");
      var mainModel = gemini.models.find(function (m) { return m.id === "main"; }) || gemini.models[0];
      gemini.modelId = mainModel ? mainModel.id : null;
      var cfgRes = await api("/gemini/config");
      var referenceImage = (cfgRes.data && cfgRes.data.referenceImage) || null;
      renderGeminiStudio(studio, gemini, referenceImage);
      wireGeminiStudio(studio, gemini);
    } catch (error) {
      showGeminiError(studio, error.message || "Impossible de charger la bibliothèque de prompts.");
    }
  }
  function wireGeminiStudio(studio, gemini) {
    var copyBtn = studio.querySelector("[data-gemini-copy]");
    copyBtn.addEventListener("click", function () {
      var promptArea = studio.querySelector("#gs-prompt");
      gemini.prompt = promptArea ? promptArea.value : gemini.prompt;
      geminiCopyText(gemini.prompt).then(function (ok) {
        toast(ok ? "Prompt copié dans le presse-papiers." : "Copier impossible dans ce navigateur.");
      });
    });
    studio.querySelector("[data-gemini-gemini]").addEventListener("click", function () {
      window.open("https://gemini.google.com/app", "_blank", "noopener,noreferrer");
    });
    var importInput = studio.querySelector("#gs-import-input");
    studio.querySelector("[data-gemini-import]").addEventListener("click", function () {
      importInput.click();
    });
    importInput.addEventListener("change", function (event) {
      var file = event.target.files && event.target.files[0];
      if (!file) return;
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { showGeminiError(studio, "Format d'image non accepté (JPEG, PNG ou WebP)."); event.target.value = ""; return; }
      if (file.size > 2 * 1024 * 1024) { showGeminiError(studio, "L'image dépasse 2 Mo."); event.target.value = ""; return; }
      var reader = new FileReader();
      reader.onload = function () {
        gemini.imported = String(reader.result);
        renderGeminiImport(studio, gemini);
      };
      reader.readAsDataURL(file);
    });
    studio.querySelector("[data-gemini-restart]").addEventListener("click", function () {
      gemini.imported = null;
      var preview = studio.querySelector("#gs-import-preview");
      if (preview) preview.hidden = true;
    });
    studio.querySelector("[data-gemini-validate]").addEventListener("click", async function () {
      if (!gemini.imported) { showGeminiError(studio, "Importez d'abord le résultat généré."); return; }
      if (gemini.sourceType === "draft") {
        state.imageData = gemini.imported;
        var form = document.querySelector("[data-product-form]");
        if (form) {
          var prev = form.querySelector("[data-image-preview]");
          if (prev) prev.innerHTML = '<img src="' + esc(state.imageData) + '" alt="Aperçu de la photo">';
        }
        toast("Miniature importée : elle sera utilisée comme photo principale du produit à l'enregistrement.");
        closeGeminiStudio();
        return;
      }
      var product = gemini.product;
      if (!product) { showGeminiError(studio, "Produit introuvable."); return; }
      var gallery = (Array.isArray(product.gallery) ? product.gallery.slice() : []);
      [product.image, gemini.imported].forEach(function (src) {
        if (src && gallery.indexOf(src) === -1) gallery.push(src);
      });
      if (gallery.length > 8) gallery = gallery.slice(0, 8);
      var payload = { image: gemini.imported, gallery: gallery };
      try {
        await api("/products/" + encodeURIComponent(product.id), { method: "PUT", body: JSON.stringify(payload) });
        toast("Miniature validée et enregistrée pour " + product.name + ".");
        closeGeminiStudio();
        renderApp();
      } catch (error) {
        showGeminiError(studio, error.message + " Aucune modification n'a été enregistrée.");
      }
    });
    studio.querySelector("[data-gemini-cancel]").addEventListener("click", function () {
      closeGeminiStudio();
    });
    studio.querySelector("[data-gemini-reset]").addEventListener("click", async function () {
      if (!window.confirm("Réinitialiser la bibliothèque de prompts aux modèles par défaut ?")) return;
      try {
        await api("/gemini/prompts/reset", { method: "POST" });
        var res = await api("/gemini/prompts");
        gemini.models = (res.data && res.data.models) || [];
        var modelSelect = studio.querySelector("#gs-model");
        modelSelect.innerHTML = geminiModelOptionsHtml(gemini.models, gemini.modelId);
        geminiSetPrompt(studio, gemini);
        toast("Bibliothèque de prompts réinitialisée.");
      } catch (error) {
        showGeminiError(studio, error.message);
      }
    });
    studio.querySelector("[data-gemini-add-model]").addEventListener("click", async function () {
      var id = window.prompt("Identifiant du nouveau modèle (minuscules, chiffres, tirets) :");
      if (!id) return;
      var label = window.prompt("Libellé du modèle :");
      if (label === null) return;
      var text = window.prompt("Texte du modèle (placeholders {produit} et {fruits}) :");
      if (!text || String(text).trim().length < 10) { showGeminiError(studio, "Le prompt doit contenir au moins 10 caractères."); return; }
      try {
        await api("/gemini/prompts/add", { method: "POST", body: JSON.stringify({ id: String(id).trim(), label: label.trim(), text: String(text).trim() }) });
        var res = await api("/gemini/prompts");
        gemini.models = (res.data && res.data.models) || [];
        var modelSelect = studio.querySelector("#gs-model");
        modelSelect.innerHTML = geminiModelOptionsHtml(gemini.models, gemini.modelId);
        geminiSetPrompt(studio, gemini);
        toast("Modèle ajouté à la bibliothèque.");
      } catch (error) {
        showGeminiError(studio, error.message);
      }
    });
  }

  init();
})();
