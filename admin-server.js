/* =========================================================================
   API d'administration privée - La Ferme Savoyarde
   Authentification (scrypt), sessions en mémoire, cookies HttpOnly,
   protection CSRF, limitation des tentatives, réinitialisation de mot de passe.
   Les opérations produit sont déléguées à l'ERP : aucune base produit locale.
   ========================================================================= */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { verifyPassword, validatePassword, findUser, upsertUser, readUsers } = require("./admin-cli");

const COOKIE = "lfs_admin_sid";
const SESSION_MS = 12 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW = 15 * 60 * 1000;
const RESET_MS = 30 * 60 * 1000;

const CATALOGUE_FILE = path.join(__dirname, "data", "catalogue.json");
const MARKETS_FILE = path.join(__dirname, "data", "markets.json");
const UPLOAD_DIR = path.join(__dirname, "assets", "images", "uploads");

/* Statuts d'un marché : programmé, annulé, terminé, archivé.
   La notion « passé » est calculée à part, à partir de la date et de l'heure
   de fin (fuseau Europe/Paris), pour que le prochain marché change tout seul. */
const MARKET_STATUSES = ["scheduled", "cancelled", "done", "archived"];
const DEFAULT_MARKET_SETTINGS = { fallbackMessage: "", signTitle: "Retrouvez-nous au marché\u00A0!" };
const NUTRITION_FIELDS = ["energyKcal", "fat", "saturatedFat", "carbohydrates", "sugars", "protein", "salt"];
const REVIEW_STATUSES = ["pending", "approved", "refused", "archived"];
const POST_STATUSES = ["draft", "published", "scheduled", "archived"];
const POST_BLOCK_TYPES = ["p", "h2", "h3", "ul", "quote", "link", "image"];
const EVENT_STATUSES = ["draft", "published", "archived"];
const PARTNER_CATEGORIES = ["epicerie", "station-montagne", "commerce-proximite", "boutique-regionale", "autre"];
const AUTO_SECTION_ID = "toutes-les-confitures";
const DEFAULT_EMAIL_RECIPIENT = "chatelainnils@gmail.com";
function emailServiceConfigured() {
  const api = Boolean(process.env.EMAIL_API_URL && process.env.EMAIL_API_KEY && process.env.EMAIL_FROM);
  const smtp = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && (process.env.SMTP_PASS || process.env.SMTP_PASSWORD));
  return api || smtp;
}
const DEFAULT_LOCATION = {
  name: "La Ferme Savoyarde",
  address: "28 rue de la Mairie",
  postalCode: "73390",
  city: "Chamousset",
  region: "Savoie",
  country: "France",
  latitude: 45.557242,
  longitude: 6.203107
};
const ADMIN_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TICKER_CATEGORIES = ["marches", "produits", "actualites", "evenements", "activites"];
const TICKER_LABELS = { marches: "Prochain marché", produits: "Nouveau pot", actualites: "Actualité", evenements: "Événement", activites: "Atelier", autre: "La Ferme Savoyarde" };
const DEFAULT_TICKER_SETTINGS = {
  enabled: true,
  mode: "auto",
  categories: TICKER_CATEGORIES.slice(),
  max: 9,
  perCategory: 2,
  speed: 55,
  priority: ["marches", "produits", "actualites", "evenements", "activites"],
  autoNewSticker: true,
  announcements: []
};
const STICKERS = [
  { id: "new", label: "NEW!", src: "assets/images/stickers/new.png" },
  { id: "nouveaute", label: "Nouveauté", src: "assets/images/stickers/nouveaute.png" },
  { id: "exclusivite", label: "Exclusivité", src: "assets/images/stickers/exclusivite.png" },
  { id: "a-decouvrir", label: "À découvrir", src: "assets/images/stickers/a-decouvrir.png" },
  { id: "coup-de-coeur", label: "Coup de cœur", src: "assets/images/stickers/coup-de-coeur.png" },
  { id: "edition-limitee", label: "Édition limitée", src: "assets/images/stickers/edition-limitee.png" },
  { id: "de-saison", label: "De saison", src: "assets/images/stickers/de-saison.png" },
  { id: "best-seller", label: "Best-seller", src: "assets/images/stickers/best-seller.png" }
];
const DEFAULT_SOCIAL_SETTINGS = {
  facebookUrl: "https://www.facebook.com/profile.php?id=100090678233048",
  facebookEnabled: true,
  facebookOnHome: true,
  facebookTitle: "Retrouvez-nous sur Facebook",
  facebookIntro: "Les nouvelles de La Ferme Savoyarde, nos marchés, nos nouveautés et les coulisses de fabrication : suivez la vie de La Ferme Savoyarde !"
};

/* Chemins ERP à confirmer avec le contrat réel de l'ERP. */
const ERP_PATHS = {
  requests: "/api/public/admin/requests"
};

/* ------------------------------------------------------- Catalogue du site
   Source de vérité du catalogue public : data/catalogue.json (serveur).
   Écritures sérialisées + remplacement atomique du fichier. */
let writeQueue = Promise.resolve();

function readCatalogueStore() {
  try {
    const data = JSON.parse(fs.readFileSync(CATALOGUE_FILE, "utf8"));
    return {
      version: 1,
      updatedAt: data.updatedAt || null,
      settings: data.settings && typeof data.settings === "object" ? data.settings : {},
      products: Array.isArray(data.products) ? data.products : [],
      reviews: Array.isArray(data.reviews) ? data.reviews : [],
      posts: Array.isArray(data.posts) ? data.posts : [],
      events: Array.isArray(data.events) ? data.events : [],
      activities: Array.isArray(data.activities) ? data.activities : [],
      partners: Array.isArray(data.partners) ? data.partners : [],
      sections: Array.isArray(data.sections) ? data.sections : [],
      adsPanels: Array.isArray(data.adsPanels) ? data.adsPanels : [],
      adsAssignments: Array.isArray(data.adsAssignments) ? data.adsAssignments : []
    };
  } catch (e) {
    return { version: 1, updatedAt: null, settings: {}, products: [], reviews: [], posts: [], events: [], activities: [], partners: [], sections: [], adsPanels: [], adsAssignments: [] };
  }
}

function readCatalogue() {
  return readCatalogueStore().products;
}

function writeCatalogueStoreSync(store) {
  fs.mkdirSync(path.dirname(CATALOGUE_FILE), { recursive: true });
  const tmp = CATALOGUE_FILE + ".tmp";
  const payload = Object.assign({}, store, { version: 1, updatedAt: new Date().toISOString() });
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2));
  fs.renameSync(tmp, CATALOGUE_FILE);
}

/* Lecture + modification + écriture sérialisées : deux requêtes simultanées
   (produit, avis) ne peuvent plus s'écraser mutuellement. */
function updateCatalogueStore(mutator) {
  const run = () => {
    const store = readCatalogueStore();
    const result = mutator(store);
    writeCatalogueStoreSync(store);
    return result;
  };
  writeQueue = writeQueue.then(run, run);
  return writeQueue;
}

/* ------------------------------------------------------------- Avis clients
   Un avis est une demande modérée : il est enregistré dans le même fichier de
   contenus que le catalogue (clé reviews), jamais publié sans validation. */
function appendReview(input) {
  input = input || {};
  const rating = parseInt(input.rating, 10);
  if (!(rating >= 1 && rating <= 5)) throw Object.assign(new Error("La note doit être comprise entre 1 et 5 pots."), { status: 400 });
  const comment = String(input.comment || input.message || "").trim().slice(0, 4000);
  if (comment.length < 10) throw Object.assign(new Error("Votre avis doit contenir au moins 10 caractères."), { status: 400 });
  const firstName = String(input.firstName || "").trim().slice(0, 80);
  const lastName = String(input.lastName || "").trim().slice(0, 80);
  const email = String(input.email || "").trim().slice(0, 200);
  const review = {
    id: "avis-" + Date.now().toString(36) + "-" + crypto.randomBytes(3).toString("hex"),
    rating,
    comment,
    name: [firstName, lastName].filter(Boolean).join(" ").slice(0, 120) || "Client de La Ferme Savoyarde",
    email,
    city: input.city ? String(input.city).trim().slice(0, 120) : null,
    productId: input.productId ? String(input.productId).slice(0, 120) : null,
    productName: input.productName ? String(input.productName).slice(0, 160) : null,
    status: "pending",
    source: "formulaire-contact",
    erpReference: input.erpReference ? String(input.erpReference).slice(0, 120) : null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  return updateCatalogueStore((store) => {
    store.reviews.push(review);
    return review;
  });
}

function updateReviewStatus(id, status, moderator) {
  if (!REVIEW_STATUSES.includes(status)) throw Object.assign(new Error("Statut d'avis invalide."), { status: 400 });
  return updateCatalogueStore((store) => {
    const review = store.reviews.find((item) => item.id === id);
    if (!review) throw Object.assign(new Error("Avis introuvable."), { status: 404 });
    review.status = status;
    review.moderatedAt = new Date().toISOString();
    review.moderatedBy = moderator || null;
    review.updatedAt = review.moderatedAt;
    return review;
  });
}

/* --------------------------------------------------------------- Actualités
   Les actualités étendent le même fichier de contenus (clé posts). Le statut
   et la date de publication décident seuls de leur visibilité publique. */
function safeUrl(value) {
  const url = String(value == null ? "" : value).trim().slice(0, 2000);
  if (!url) return null;
  if (/^(https?:\/\/|mailto:|\/|#)/i.test(url)) return url;
  if (/^[a-z0-9][a-z0-9._\/-]*$/i.test(url)) return url;
  return null;
}

function cleanBlocks(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 200).map((block) => {
    block = block || {};
    const type = POST_BLOCK_TYPES.includes(block.type) ? block.type : "p";
    if (type === "ul") return { type, items: listOfText(block.items, 60, 1000) };
    if (type === "image") {
      const src = imageInput(block.src);
      return src ? { type, src, alt: textOrNull(block.alt, 200) } : null;
    }
    if (type === "link") {
      const href = safeUrl(block.href);
      if (!href) return null;
      return { type, href, text: textOrNull(block.text, 300) || href };
    }
    const text = textOrNull(block.text, 10000);
    return text ? { type, text } : null;
  }).filter(Boolean);
}

function cleanPost(input, existing) {
  input = input || {};
  existing = existing || {};
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const pick = (key, fallback) => (has(key) ? input[key] : fallback);

  const title = String(pick("title", existing.title) || "").trim().slice(0, 200);
  if (title.length < 2) throw Object.assign(new Error("Le titre de l'actualité est requis."), { status: 400 });

  let status = POST_STATUSES.includes(pick("status", existing.status)) ? pick("status", existing.status) : "draft";
  let publishedAt = parisLocalToIso(pick("publishedAt", existing.publishedAt));
  if (publishedAt && status === "published" && Date.parse(publishedAt) > Date.now() + 60000) status = "scheduled";
  if (publishedAt && status === "scheduled" && Date.parse(publishedAt) <= Date.now()) status = "published";
  if (status === "published" && !publishedAt) publishedAt = new Date().toISOString();
  if (status === "scheduled" && !publishedAt) throw Object.assign(new Error("Choisissez une date de programmation future."), { status: 400 });

  return Object.assign({}, existing, {
    id: existing.id,
    title,
    slug: existing.slug || uniquePostSlug([], title),
    excerpt: textOrNull(pick("excerpt", existing.excerpt), 600),
    category: textOrNull(pick("category", existing.category), 80) || "Actualité de la ferme",
    image: imageInput(pick("image", existing.image)),
    body: has("body") ? cleanBlocks(input.body) : (Array.isArray(existing.body) ? existing.body : []),
    status,
    publishedAt,
    featured: Boolean(pick("featured", existing.featured)),
    updatedAt: new Date().toISOString()
  });
}

function materializePostImages(post) {
  post.image = saveImage(post.image);
  post.body = (post.body || []).map((block) => {
    if (block.type !== "image") return block;
    const src = saveImage(block.src);
    return src ? Object.assign({}, block, { src }) : null;
  }).filter(Boolean);
  return post;
}

function uniquePostSlug(posts, title, ignoreId) {
  const base = slugify(title);
  let slug = base;
  let n = 2;
  while (posts.some((post) => post.id !== ignoreId && (post.slug || post.id) === slug)) slug = base + "-" + n++;
  return slug;
}

function uniquePostId(posts, title) {
  const base = "post-" + slugify(title);
  let id = base;
  let n = 2;
  while (posts.some((post) => post.id === id)) id = base + "-" + n++;
  return id;
}

function postIsLive(post, now) {
  const time = now || Date.now();
  if (!post || post.status === "draft" || post.status === "archived") return false;
  const at = post.publishedAt ? Date.parse(post.publishedAt) : null;
  if (post.status === "scheduled") return Boolean(at) && at <= time;
  return !at || at <= time;
}

function postSortKey(post) {
  const at = post.publishedAt ? Date.parse(post.publishedAt) : NaN;
  return isNaN(at) ? -Infinity : at;
}

function sortPostsDesc(posts) {
  return posts.slice().sort((a, b) => postSortKey(b) - postSortKey(a));
}

/* ---------------------------------------------------- Surprise de Noël
   Le réglage serveur ne contient qu'un condensat du jeton. Le jeton en clair
   n'existe que dans le localStorage du navigateur qui a armé la surprise. */
function christmasSetting(store) {
  const raw = (store && store.settings && store.settings.christmasSurprise) || {};
  return {
    armed: raw.armed === true,
    tokenHash: raw.tokenHash || null,
    armedAt: raw.armedAt || null,
    armedBy: raw.armedBy || null,
    consumedAt: raw.consumedAt || null,
    presentedAt: raw.presentedAt || null,
    disabledAt: raw.disabledAt || null
  };
}

function publicChristmasSetting(setting) {
  return {
    armed: setting.armed,
    status: setting.armed ? "active" : "disabled",
    armedAt: setting.armedAt,
    consumedAt: setting.consumedAt
  };
}

function setChristmasArmed(armed, moderator) {
  return updateCatalogueStore((store) => {
    store.settings = store.settings || {};
    const current = christmasSetting(store);
    if (armed) {
      const token = crypto.randomBytes(32).toString("base64url");
      const now = new Date().toISOString();
      store.settings.christmasSurprise = {
        armed: true,
        tokenHash: sha256(token),
        armedAt: now,
        armedBy: moderator || null,
        consumedAt: null,
        presentedAt: null,
        disabledAt: null
      };
      return { token, setting: publicChristmasSetting(christmasSetting(store)) };
    }
    store.settings.christmasSurprise = Object.assign({}, current, {
      armed: false,
      tokenHash: null,
      disabledAt: new Date().toISOString()
    });
    return { token: null, setting: publicChristmasSetting(christmasSetting(store)) };
  });
}

/* Autorise la lecture de l'animation dans le navigateur porteur du jeton.
   Le réglage reste armé : Vanessa le désactive elle-même quand elle le souhaite. */
function triggerChristmas(token) {
  if (typeof token !== "string" || token.length < 20 || token.length > 200) {
    throw Object.assign(new Error("Déclencheur de la surprise invalide."), { status: 403 });
  }
  const current = christmasSetting(readCatalogueStore());
  if (!current.armed || !current.tokenHash) {
    throw Object.assign(new Error("La surprise est désactivée."), { status: 409 });
  }
  const provided = sha256(token);
  const expected = current.tokenHash;
  const valid = provided.length === expected.length && crypto.timingSafeEqual(Buffer.from(provided, "hex"), Buffer.from(expected, "hex"));
  if (!valid) throw Object.assign(new Error("Déclencheur de la surprise invalide."), { status: 403 });
  return { ok: true, play: true };
}

/* ------------------------------------------------------- Réseaux sociaux */
function socialSetting(store) {
  const raw = (store && store.settings && store.settings.social) || {};
  return {
    facebookUrl: typeof raw.facebookUrl === "string" && raw.facebookUrl ? raw.facebookUrl : DEFAULT_SOCIAL_SETTINGS.facebookUrl,
    facebookEnabled: raw.facebookEnabled !== false,
    facebookOnHome: raw.facebookOnHome !== false,
    facebookTitle: String(raw.facebookTitle || DEFAULT_SOCIAL_SETTINGS.facebookTitle).trim().slice(0, 120),
    facebookIntro: String(raw.facebookIntro || DEFAULT_SOCIAL_SETTINGS.facebookIntro).trim().slice(0, 500)
  };
}

function validFacebookUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    return url.protocol === "https:" && /(^|\.)facebook\.com$/i.test(url.hostname);
  } catch (e) { return false; }
}

/* ---------------------------------------------------- Événements & activités */
function isEventPast(event, now) {
  const end = String(event.date || "") + "T" + (event.endTime || event.startTime || "23:59");
  return end < (now || parisNow());
}

function eventState(event, now) {
  if (event.status === "archived") return "archived";
  if (event.status === "draft") return "draft";
  return isEventPast(event, now) ? "past" : "upcoming";
}

function uniqueContentId(items, prefix, label) {
  const base = prefix + "-" + slugify(label);
  let id = base;
  let n = 2;
  while (items.some((item) => item.id === id)) id = base + "-" + n++;
  return id;
}

function uniqueContentSlug(items, label, ignoreId) {
  const base = slugify(label);
  let slug = base;
  let n = 2;
  while (items.some((item) => item.id !== ignoreId && (item.slug || item.id) === slug)) slug = base + "-" + n++;
  return slug;
}

function materializeContentImages(item) {
  item.image = saveImage(item.image);
  item.gallery = (item.gallery || []).map(saveImage).filter(Boolean);
  return item;
}

function cleanEvent(input, existing) {
  input = input || {};
  existing = existing || {};
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const pick = (key, fallback) => (has(key) ? input[key] : fallback);

  const title = String(pick("title", existing.title) || "").trim().slice(0, 200);
  if (title.length < 2) throw Object.assign(new Error("Le titre de l'événement est requis."), { status: 400 });
  const date = String(pick("date", existing.date) || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date + "T12:00:00Z").getTime()) || new Date(date + "T12:00:00Z").toISOString().slice(0, 10) !== date) {
    throw Object.assign(new Error("La date de l'événement est requise (format AAAA-MM-JJ)."), { status: 400 });
  }
  const startRaw = pick("startTime", existing.startTime);
  const endRaw = pick("endTime", existing.endTime);
  const startTime = normalizeTime(startRaw);
  const endTime = normalizeTime(endRaw);
  if (startRaw && !startTime) throw Object.assign(new Error("Heure de début invalide."), { status: 400 });
  if (endRaw && !endTime) throw Object.assign(new Error("Heure de fin invalide."), { status: 400 });
  if (startTime && endTime && endTime < startTime) throw Object.assign(new Error("L'heure de fin doit suivre l'heure de début."), { status: 400 });
  const status = EVENT_STATUSES.includes(pick("status", existing.status)) ? pick("status", existing.status) : "draft";

  return Object.assign({}, existing, {
    id: existing.id,
    title,
    description: textOrNull(pick("description", existing.description), 4000),
    longDescription: textOrNull(pick("longDescription", existing.longDescription), 20000),
    date,
    startTime,
    endTime,
    place: textOrNull(pick("place", existing.place), 160),
    address: textOrNull(pick("address", existing.address), 200),
    postalCode: textOrNull(pick("postalCode", existing.postalCode), 20),
    city: textOrNull(pick("city", existing.city), 120),
    practicalInfo: textOrNull(pick("practicalInfo", existing.practicalInfo), 4000),
    actionLabel: textOrNull(pick("actionLabel", existing.actionLabel), 80),
    actionUrl: safeUrl(pick("actionUrl", existing.actionUrl)),
    image: imageInput(pick("image", existing.image)),
    gallery: Array.isArray(pick("gallery", existing.gallery)) ? pick("gallery", existing.gallery).slice(0, 8).map(imageInput).filter(Boolean) : [],
    status,
    updatedAt: new Date().toISOString()
  });
}

function cleanActivity(input, existing) {
  input = input || {};
  existing = existing || {};
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const pick = (key, fallback) => (has(key) ? input[key] : fallback);

  const name = String(pick("name", existing.name) || "").trim().slice(0, 200);
  if (name.length < 2) throw Object.assign(new Error("Le nom de l'activité est requis."), { status: 400 });
  const status = EVENT_STATUSES.includes(pick("status", existing.status)) ? pick("status", existing.status) : "draft";

  return Object.assign({}, existing, {
    id: existing.id,
    name,
    category: textOrNull(pick("category", existing.category), 80),
    description: textOrNull(pick("description", existing.description), 4000),
    longDescription: textOrNull(pick("longDescription", existing.longDescription), 20000),
    ageRange: textOrNull(pick("ageRange", existing.ageRange), 80),
    duration: textOrNull(pick("duration", existing.duration), 80),
    capacity: textOrNull(pick("capacity", existing.capacity), 80),
    conditions: textOrNull(pick("conditions", existing.conditions), 4000),
    price: numberOrNull(pick("price", existing.price), 0, 10000),
    quoted: Boolean(pick("quoted", existing.quoted)),
    availability: pick("availability", existing.availability) !== false,
    image: imageInput(pick("image", existing.image)),
    gallery: Array.isArray(pick("gallery", existing.gallery)) ? pick("gallery", existing.gallery).slice(0, 8).map(imageInput).filter(Boolean) : [],
    status,
    updatedAt: new Date().toISOString()
  });
}

function cleanPartner(input, existing) {
  input = input || {};
  existing = existing || {};
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const pick = (key, fallback) => (has(key) ? input[key] : fallback);

  const name = String(pick("name", existing.name) || "").trim().slice(0, 160);
  if (name.length < 2) throw Object.assign(new Error("Le nom du partenaire est requis."), { status: 400 });
  const category = PARTNER_CATEGORIES.includes(pick("category", existing.category)) ? pick("category", existing.category) : "autre";
  const status = EVENT_STATUSES.includes(pick("status", existing.status)) ? pick("status", existing.status) : "draft";
  let website = null;
  const rawWebsite = pick("website", existing.website);
  if (rawWebsite) {
    const candidate = safeUrl(rawWebsite);
    if (!candidate || !/^https?:\/\//i.test(candidate)) throw Object.assign(new Error("Le lien du partenaire doit être une adresse http(s) valide."), { status: 400 });
    website = candidate;
  }
  const order = numberOrNull(pick("order", existing.order), 0, 9999);
  const slugInput = pick("slug", existing.slug);
  const slug = slugInput ? slugify(String(slugInput)).slice(0, 80) : null;

  function socialUrl(value, host) {
    if (!value) return null;
    const candidate = safeUrl(value);
    if (!candidate || !/^https?:\/\//i.test(candidate)) throw Object.assign(new Error("Le lien social doit être une adresse http(s) valide."), { status: 400 });
    try {
      if (host && !new URL(candidate).hostname.endsWith(host)) throw new Error("host");
    } catch (e) { throw Object.assign(new Error("Le lien doit pointer vers " + host + "."), { status: 400 }); }
    return candidate;
  }

  return Object.assign({}, existing, {
    id: existing.id,
    slug,
    name,
    category,
    city: textOrNull(pick("city", existing.city), 120),
    postalCode: textOrNull(pick("postalCode", existing.postalCode), 20),
    address: textOrNull(pick("address", existing.address), 240),
    website,
    phone: textOrNull(pick("phone", existing.phone), 40),
    facebookUrl: socialUrl(pick("facebookUrl", existing.facebookUrl), "facebook.com"),
    instagramUrl: socialUrl(pick("instagramUrl", existing.instagramUrl), "instagram.com"),
    description: textOrNull(pick("description", existing.description), 2000),
    longDescription: textOrNull(pick("longDescription", existing.longDescription), 20000),
    image: imageInput(pick("image", existing.image)),
    gallery: Array.isArray(pick("gallery", existing.gallery)) ? pick("gallery", existing.gallery).slice(0, 8).map(imageInput).filter(Boolean) : [],
    order: order === null ? 0 : order,
    status,
    updatedAt: new Date().toISOString()
  });
}

/* ------------------------------------------------- Rubriques du catalogue */
function isAutomaticSection(section) {
  return Boolean(section && (section.automatic === true || section.id === AUTO_SECTION_ID));
}

function sortedSections(sections) {
  return (sections || []).slice().sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.name || "").localeCompare(String(b.name || ""), "fr"));
}

function cleanSection(input, existing) {
  input = input || {};
  existing = existing || {};
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const pick = (key, fallback) => (has(key) ? input[key] : fallback);
  const name = String(pick("name", existing.name) || "").trim().slice(0, 120);
  if (name.length < 2) throw Object.assign(new Error("Le nom de la rubrique est requis."), { status: 400 });
  const order = numberOrNull(pick("order", existing.order), 0, 9999);
  return Object.assign({}, existing, {
    id: existing.id,
    name,
    description: textOrNull(pick("description", existing.description), 600),
    order: order === null ? 0 : order,
    active: pick("active", existing.active) !== false,
    automatic: Boolean(existing.automatic),
    updatedAt: new Date().toISOString()
  });
}

function validateProductSections(product, sections) {
  const allowed = new Set((sections || []).filter((section) => !isAutomaticSection(section)).map((section) => section.id));
  product.sectionIds = (Array.isArray(product.sectionIds) ? product.sectionIds : []).filter((id) => allowed.has(id));
  if (!product.sectionIds.length) {
    throw Object.assign(new Error("Choisissez au moins une rubrique du catalogue pour ce produit."), { status: 400 });
  }
  return product;
}

/* ------------------------------------------------- Bandeau publicitaire */
function tickerSetting(store) {
  const raw = (store && store.settings && store.settings.ticker) || {};
  const categories = Array.isArray(raw.categories) ? raw.categories.filter((category) => TICKER_CATEGORIES.includes(category)) : DEFAULT_TICKER_SETTINGS.categories.slice();
  let priority = Array.isArray(raw.priority) ? raw.priority.filter((category) => TICKER_CATEGORIES.includes(category)) : [];
  priority = priority.concat(TICKER_CATEGORIES.filter((category) => !priority.includes(category)));
  return {
    enabled: raw.enabled !== false,
    mode: ["auto", "manual", "mixed", "selection"].includes(raw.mode) ? raw.mode : "auto",
    categories: categories,
    max: numberOrNull(raw.max, 1, 20) || 9,
    perCategory: numberOrNull(raw.perCategory, 1, 10) || 2,
    speed: numberOrNull(raw.speed, 20, 120) || 55,
    priority: priority,
    autoNewSticker: raw.autoNewSticker !== false,
    selected: Array.isArray(raw.selected) ? raw.selected.filter((item) => typeof item === "string").slice(0, 100) : [],
    announcements: Array.isArray(raw.announcements) ? raw.announcements : []
  };
}

function tickerToday() { return parisNow().slice(0, 10); }

function serverDateLabel(iso) {
  if (!iso) return "";
  const date = new Date(iso + "T12:00:00Z");
  if (isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" }).format(date);
}
function serverTime(value) {
  if (!value) return "";
  const parts = String(value).split(":");
  return Number(parts[0]) + " h" + (Number(parts[1] || 0) ? " " + parts[1] : "");
}
function serverMoney(value) {
  return typeof value === "number" ? new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(value) : "";
}
function shortText(value, max) {
  const text = String(value || "").trim();
  return text.length > max ? text.slice(0, max - 1).trim() + "…" : text;
}

function contentRecency(item) {
  const date = Date.parse(item.publishedAt || item.updatedAt || item.createdAt || "");
  return isNaN(date) ? 0 : date;
}

function tickerAutoGroups(store, full) {
  const now = parisNow();
  const settings = tickerSetting(store);
  const groups = {};
  const marketStore = readMarketStore();
  const upcomingMarkets = marketStore.markets
    .filter((market) => market.status === "scheduled" && !isMarketPast(market, now))
    .sort((a, b) => marketSortKey(a).localeCompare(marketSortKey(b)));
  const shownMarkets = full ? upcomingMarkets : upcomingMarkets.slice(0, 1);
  groups.marches = shownMarkets.length ? shownMarkets.map((market, index) => ({
    id: "auto-marche-" + market.id,
    source: "auto",
    category: "marches",
    tone: "market",
    label: TICKER_LABELS.marches,
    badge: index === 0 ? "Prochain marché" : "Marché à venir",
    title: market.name,
    subtitle: [serverDateLabel(market.date), [serverTime(market.startTime), serverTime(market.endTime)].filter(Boolean).join(" – ")].filter(Boolean).join(" · "),
    detail: [market.city, market.address].filter(Boolean).join(" · "),
    description: shortText(market.description, 80),
    cta: "Découvrir le marché",
    text: [market.name, serverDateLabel(market.date), [serverTime(market.startTime), serverTime(market.endTime)].filter(Boolean).join(" – "), market.city].filter(Boolean).join(" · "),
    href: index === 0 ? "ou-trouver-nos-confitures.html#prochain-marche" : "ou-trouver-nos-confitures.html",
    target: "_self",
    image: market.image || null,
    icon: market.image ? null : "◉"
  })) : marketStore.settings.fallbackMessage ? [{
    id: "auto-marche-message",
    source: "auto",
    category: "marches",
    tone: "market",
    label: TICKER_LABELS.marches,
    badge: "La Ferme Savoyarde",
    title: marketStore.settings.fallbackMessage,
    subtitle: "",
    detail: "",
    description: "",
    cta: "Voir nos marchés",
    text: marketStore.settings.fallbackMessage,
    href: "ou-trouver-nos-confitures.html",
    target: "_self",
    image: null,
    icon: "◉"
  }] : [];

  const productList = store.products
    .filter((product) => isPublic(product) && product.availability !== "out_of_stock" && product.soldOut !== true)
    .slice()
    .sort((a, b) => contentRecency(b) - contentRecency(a));
  groups.produits = (full ? productList : productList.slice(0, 4)).map((product) => ({
    id: "auto-produit-" + product.id,
    source: "auto",
    category: "produits",
    tone: "product",
    label: TICKER_LABELS.produits,
    badge: "Nouveau pot",
    title: product.name,
    subtitle: [product.weight, product.unit].filter(Boolean).join(" · "),
    detail: serverMoney(product.price),
    description: shortText(product.description, 80),
    cta: "Voir le pot",
    text: product.name + (product.weight ? " · " + product.weight : ""),
    href: "produit.html?slug=" + encodeURIComponent(product.slug || product.id),
    target: "_self",
    image: product.image || null,
    icon: product.image ? null : "✦",
    sticker: product.isNew === true && settings.autoNewSticker
      ? { enabled: true, type: "new", src: "assets/images/stickers/new.png", position: "top-right", size: 110 }
      : null
  }));

  const posts = sortPostsDesc(store.posts.filter((post) => postIsLive(post)));
  groups.actualites = (full ? posts : posts.slice(0, 4)).map((post) => ({
    id: "auto-actualite-" + post.id,
    source: "auto",
    category: "actualites",
    tone: "news",
    label: TICKER_LABELS.actualites,
    badge: post.category || "Actualité",
    title: post.title,
    subtitle: serverDateLabel(String(post.publishedAt || post.date || "").slice(0, 10)),
    detail: "",
    description: shortText(post.excerpt, 80),
    cta: "Lire l'actualité",
    text: post.title,
    href: "article.html?slug=" + encodeURIComponent(post.slug || post.id),
    target: "_self",
    image: post.image || null,
    icon: post.image ? null : "✎"
  }));

  const events = store.events
    .filter((event) => event.status === "published" && !isEventPast(event, now))
    .sort((a, b) => String(a.date + "T" + (a.startTime || "00:00")).localeCompare(String(b.date + "T" + (b.startTime || "00:00"))));
  groups.evenements = (full ? events : events.slice(0, 4)).map((event) => ({
    id: "auto-evenement-" + event.id,
    source: "auto",
    category: "evenements",
    tone: "event",
    label: TICKER_LABELS.evenements,
    badge: "Événement",
    title: event.title,
    subtitle: [serverDateLabel(event.date), [serverTime(event.startTime), serverTime(event.endTime)].filter(Boolean).join(" – ")].filter(Boolean).join(" · "),
    detail: [event.place, event.city].filter(Boolean).join(" · "),
    description: shortText(event.description, 80),
    cta: "Voir l'événement",
    text: event.title + (event.date ? " · " + serverDateLabel(event.date) : ""),
    href: "evenements-activites.html#prochains-evenements",
    target: "_self",
    image: event.image || null,
    icon: event.image ? null : "✦"
  }));

  const activities = store.activities.filter((activity) => activity.status === "published");
  groups.activites = (full ? activities : activities.slice(0, 3)).map((activity) => ({
    id: "auto-activite-" + activity.id,
    source: "auto",
    category: "activites",
    tone: "activity",
    label: TICKER_LABELS.activites,
    badge: "Atelier",
    title: activity.name,
    subtitle: [activity.duration, activity.ageRange].filter(Boolean).join(" · "),
    detail: activity.quoted ? "Sur devis" : serverMoney(activity.price),
    description: shortText(activity.description, 80),
    cta: "Découvrir l'atelier",
    text: activity.name,
    href: "evenements-activites.html#nos-activites",
    target: "_self",
    image: activity.image || null,
    icon: activity.image ? null : "✿"
  }));

  return groups;
}

function mixTickerGroups(groups, priority, max, perCategory) {
  const queues = priority.map((category) => ({ category: category, items: (groups[category] || []).slice(0, perCategory || 2) }));
  const out = [];
  let added = true;
  while (out.length < max && added) {
    added = false;
    for (const queue of queues) {
      if (!queue.items.length) continue;
      out.push(queue.items.shift());
      added = true;
      if (out.length >= max) break;
    }
  }
  return out;
}

function manualTickerAnnouncements(settings, today) {
  return settings.announcements
    .filter((announcement) => announcement && announcement.active !== false)
    .filter((announcement) => !announcement.startDate || announcement.startDate <= today)
    .filter((announcement) => !announcement.endDate || announcement.endDate >= today)
    .slice()
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.createdAt || "").localeCompare(String(b.createdAt || "")))
    .map((announcement) => ({
      id: announcement.id,
      source: "manual",
      category: announcement.category || "autre",
      tone: "manual",
      label: TICKER_LABELS[announcement.category] || "Annonce",
      badge: TICKER_LABELS[announcement.category] || "Annonce",
      title: announcement.title,
      subtitle: [announcement.dateText, announcement.hoursText].filter(Boolean).join(" · "),
      detail: [announcement.placeText, announcement.productInfo].filter(Boolean).join(" · "),
      description: [announcement.text, announcement.extraText].filter(Boolean).join(" · "),
      cta: announcement.ctaLabel || "En savoir plus",
      text: [announcement.title, announcement.text, announcement.extraText].filter(Boolean).join(" · "),
      href: announcement.link || null,
      target: announcement.target === "_blank" ? "_blank" : "_self",
      icon: announcement.icon || null,
      image: announcement.image || null,
      sticker: announcement.sticker || null
    }));
}

function buildTickerAnnouncements(store) {
  const settings = tickerSetting(store);
  if (!settings.enabled) return [];
  const manual = manualTickerAnnouncements(settings, tickerToday());
  let list = [];
  if (settings.mode === "manual") {
    list = manual;
  } else if (settings.mode === "selection") {
    const all = tickerAutoGroups(store, true);
    const byId = new Map();
    Object.keys(all).forEach((category) => all[category].forEach((item) => byId.set(item.id, item)));
    list = settings.selected.map((id) => byId.get(id)).filter(Boolean);
  } else {
    const auto = mixTickerGroups(tickerAutoGroups(store), settings.priority.filter((category) => settings.categories.includes(category)), settings.max, settings.perCategory);
    list = settings.mode === "mixed" ? manual.concat(auto) : auto;
  }
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = item.href ? "href:" + item.href : "text:" + String(item.text || "").toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= settings.max) break;
  }
  return out;
}

function cleanTickerAnnouncement(input, existing) {
  input = input || {};
  existing = existing || {};
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const pick = (key, fallback) => (has(key) ? input[key] : fallback);
  const title = String(pick("title", existing.title) || "").trim().slice(0, 120);
  if (title.length < 2) throw Object.assign(new Error("Le titre ou message court de l'annonce est requis."), { status: 400 });
  const linkRaw = pick("link", existing.link);
  let link = null;
  if (linkRaw) {
    link = safeUrl(linkRaw);
    if (!link) throw Object.assign(new Error("Le lien de l'annonce doit être une adresse http(s) ou un chemin interne valide."), { status: 400 });
  }
  const dateValue = (value, label) => {
    if (!value) return null;
    const date = String(value).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date + "T12:00:00Z").getTime())) throw Object.assign(new Error(label + " invalide."), { status: 400 });
    return date;
  };
  const startDate = dateValue(pick("startDate", existing.startDate), "Date de début");
  const endDate = dateValue(pick("endDate", existing.endDate), "Date de fin");
  if (startDate && endDate && endDate < startDate) throw Object.assign(new Error("La date de fin doit suivre la date de début."), { status: 400 });
  const category = TICKER_CATEGORIES.includes(pick("category", existing.category)) ? pick("category", existing.category) : "autre";
  const order = numberOrNull(pick("order", existing.order), 0, 9999);
  const rawSticker = pick("sticker", existing.sticker);
  let sticker = null;
  if (rawSticker && typeof rawSticker === "object" && rawSticker.enabled !== false) {
    const stickerSrc = imageInput(rawSticker.src);
    if (stickerSrc) {
      sticker = {
        enabled: true,
        type: textOrNull(rawSticker.type, 40) || "custom",
        src: stickerSrc,
        position: ["top-left", "top-right", "bottom-left", "bottom-right", "edge"].includes(rawSticker.position) ? rawSticker.position : "top-left",
        size: numberOrNull(rawSticker.size, 50, 160) || 100
      };
    }
  }
  return Object.assign({}, existing, {
    id: existing.id,
    title,
    sticker,
    text: textOrNull(pick("text", existing.text), 300),
    extraText: textOrNull(pick("extraText", existing.extraText), 300),
    dateText: textOrNull(pick("dateText", existing.dateText), 120),
    hoursText: textOrNull(pick("hoursText", existing.hoursText), 120),
    placeText: textOrNull(pick("placeText", existing.placeText), 160),
    productInfo: textOrNull(pick("productInfo", existing.productInfo), 120),
    ctaLabel: textOrNull(pick("ctaLabel", existing.ctaLabel), 80),
    category,
    image: imageInput(pick("image", existing.image)),
    icon: textOrNull(pick("icon", existing.icon), 8),
    link,
    target: pick("target", existing.target) === "_blank" ? "_blank" : "_self",
    startDate,
    endDate,
    active: pick("active", existing.active) !== false,
    order: order === null ? 0 : order,
    updatedAt: new Date().toISOString()
  });
}

/* ------------------------------------------------------- Assistant virtuel */
const DEFAULT_CHATBOT_SETTINGS = {
  enabled: true,
  name: "L'Assistant de La Ferme Savoyarde",
  welcome: "Bonjour et bienvenue à La Ferme Savoyarde ! Je peux vous renseigner sur nos confitures, nos marchés, nos ateliers ou nos horaires.",
  suggestions: ["Nos confitures", "Nos marchés", "Où nous trouver ?", "Nos horaires", "Nos ateliers", "Une autre question"],
  hours: "",
  visitConditions: "",
  marketInfo: "",
  story: "",
  proInfo: "",
  retentionDays: 90,
  faq: [],
  unanswered: [],
  proRequests: []
};

function chatbotSetting(store) {
  const raw = (store && store.settings && store.settings.chatbot) || {};
  const list = (value) => Array.isArray(value) ? value : [];
  return {
    enabled: raw.enabled !== false,
    name: String(raw.name || DEFAULT_CHATBOT_SETTINGS.name).slice(0, 80),
    welcome: String(raw.welcome || DEFAULT_CHATBOT_SETTINGS.welcome).slice(0, 500),
    suggestions: Array.isArray(raw.suggestions) ? raw.suggestions.filter((item) => typeof item === "string").slice(0, 8) : DEFAULT_CHATBOT_SETTINGS.suggestions.slice(),
    hours: textOrNull(raw.hours, 500) || "",
    visitConditions: textOrNull(raw.visitConditions, 1000) || "",
    marketInfo: textOrNull(raw.marketInfo, 1000) || "",
    story: textOrNull(raw.story, 3000) || "",
    proInfo: textOrNull(raw.proInfo, 2000) || "",
    retentionDays: numberOrNull(raw.retentionDays, 1, 3650) || 90,
    faq: list(raw.faq).filter((item) => item && item.question && item.answer).slice(0, 100),
    unanswered: list(raw.unanswered).slice(-200),
    proRequests: list(raw.proRequests).slice(-200)
  };
}

function normalizeChat(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function levenshtein(a, b) {
  const rows = [];
  for (let i = 0; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = i === 0 ? j : Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return rows[a.length][b.length];
}

function chatHas(text, words) {
  const tokens = text.split(" ");
  return words.some((word) => {
    const normalized = normalizeChat(word);
    if (!normalized) return false;
    if (normalized.includes(" ")) return text.includes(normalized);
    return tokens.some((token) => token === normalized || (normalized.length > 4 && Math.abs(token.length - normalized.length) <= 2 && levenshtein(token, normalized) <= (normalized.length > 6 ? 2 : 1)));
  });
}

function chatMoney(value) {
  return typeof value === "number" ? new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(value) : "";
}

function chatAvailability(product) {
  if (product.soldOut) return "épuisé";
  if (product.availability === "available") return "disponible";
  if (product.availability === "made_to_order") return "sur commande";
  if (product.availability === "out_of_stock") return "épuisé";
  return "disponibilité à confirmer";
}

function findChatProduct(products, text) {
  let best = null;
  let bestScore = 0;
  products.filter(isPublic).forEach((product) => {
    const name = normalizeChat(product.name);
    if (!name) return;
    let score = 0;
    if (text.includes(name)) score = name.length;
    else {
      const tokens = name.split(" ").filter((token) => token.length > 2);
      const hits = tokens.filter((token) => text.split(" ").includes(token)).length;
      score = tokens.length ? hits / tokens.length : 0;
    }
    if (score > bestScore && score >= .8) { best = product; bestScore = score; }
  });
  return best;
}

function chatMarketLine(market) {
  return [market.name, serverDateLabel(market.date), [serverTime(market.startTime), serverTime(market.endTime)].filter(Boolean).join(" – "), market.city, market.address].filter(Boolean).join(" · ");
}

function nextChatMarket() {
  const now = parisNow();
  const store = readMarketStore();
  const next = store.markets.filter((market) => market.status === "scheduled" && !isMarketPast(market, now)).sort((a, b) => marketSortKey(a).localeCompare(marketSortKey(b)))[0] || null;
  return { next, settings: store.settings };
}

function chatWeekendDates() {
  const today = new Date(parisNow().slice(0, 10) + "T12:00:00Z");
  const day = today.getUTCDay();
  let saturday;
  let sunday;
  if (day === 0) {
    saturday = new Date(today); saturday.setUTCDate(today.getUTCDate() - 1);
    sunday = new Date(today);
  } else if (day === 6) {
    saturday = new Date(today);
    sunday = new Date(today); sunday.setUTCDate(today.getUTCDate() + 1);
  } else {
    saturday = new Date(today); saturday.setUTCDate(today.getUTCDate() + (6 - day));
    sunday = new Date(saturday); sunday.setUTCDate(saturday.getUTCDate() + 1);
  }
  return [saturday.toISOString().slice(0, 10), sunday.toISOString().slice(0, 10)];
}

function answerChatbot(store, message) {
  const settings = chatbotSetting(store);
  const text = normalizeChat(message);
  const products = store.products.filter(isPublic);
  const fallback = "Je n'ai pas cette information sous les yeux, et je préfère ne rien inventer. Vous pouvez reformuler votre question ou m'écrire via le formulaire de contact.";
  if (!text) return { answer: fallback, intent: "vide", logUnanswered: false };

  const has = (...words) => chatHas(text, words);

  if (has("organiser un evenement", "animation privee", "privatiser", "mariage", "evenement entreprise") || (text.includes("organis") && has("evenement"))) {
    return { answer: "Pour organiser un événement ou une animation privée, décrivez-moi votre projet via le formulaire de contact ou retrouvez les ateliers sur la page Événements & activités.", intent: "evenement" };
  }
  if (has("professionnel", "professionnelle", "revendeur", "grossiste", "tarif pro", "tarifs pro", "tarifs professionnels", "prix pro", "devis pro", "epicerie", "achat pour magasin", "mon magasin", "ma boutique", "pour revendre", "mon restaurant") || (has("restaurant") && has("acheter", "commander", "revendre"))) {
    return {
      answer: (settings.proInfo || "Pour les professionnels (épiceries, restaurants, revendeurs), J'étudie les demandes au cas par cas. Les tarifs professionnels ne sont pas publiés sur le site.") + " Vous pouvez laisser vos coordonnées dans le formulaire professionnel de l'assistant.",
      intent: "professionnel",
      action: "pro-form"
    };
  }

  const product = findChatProduct(products, text);
  if (product) {
    const lines = [];
    lines.push(product.name + (product.weight ? " · " + product.weight : "") + (typeof product.price === "number" ? " · " + chatMoney(product.price) : "") + ".");
    lines.push("Disponibilité : " + chatAvailability(product) + ".");
    if (has("ingredient")) {
      if (Array.isArray(product.ingredients) && product.ingredients.length) lines.push("Ingrédients indiqués : " + product.ingredients.join(", ") + ".");
      else lines.push("Les ingrédients de ce pot ne sont pas renseignés sur le site. Écrivez-moi via le formulaire de contact, je pourrai vous répondre.");
    } else if (Array.isArray(product.ingredients) && product.ingredients.length) {
      lines.push("Ingrédients : " + product.ingredients.join(", ") + ".");
    }
    if (has("allergene")) {
      if (Array.isArray(product.allergens) && product.allergens.length) lines.push("Allergènes indiqués : " + product.allergens.join(", ") + ".");
      else lines.push("Aucun allergène n'est renseigné pour ce pot sur le site : demandez-moi confirmation via le formulaire de contact.");
    }
    if (has("conservation", "apres ouverture")) {
      lines.push(product.storageAdvice ? "Conservation : " + product.storageAdvice : "La conservation de ce pot n'est pas renseignée sur le site. Demandez-moi conseil via le formulaire de contact.");
    }
    if (!has("ingredient", "allergene", "conservation", "apres ouverture") && product.description) lines.push(product.description);
    lines.push("Retrouvez la fiche complète sur produit.html?slug=" + encodeURIComponent(product.slug || product.id) + ".");
    return { answer: lines.join(" "), intent: "produit" };
  }

  if (has("combien") && has("pot", "parfum", "variete", "gout", "confiture")) {
    const names = new Set(products.map((item) => item.name));
    return { answer: products.length ? "Le catalogue en ligne compte actuellement " + products.length + " pots publiés, pour " + names.size + " parfums différents. Retrouvez-les sur la page Nos confitures." : "Aucun pot n'est publié pour le moment sur le site.", intent: "nombre-produits" };
  }
  if (has("parfum", "variete", "gouts", "liste des confitures", "quelles confitures")) {
    const names = Array.from(new Set(products.map((item) => item.name)));
    return { answer: names.length ? "Quelques parfums disponibles : " + names.slice(0, 12).join(", ") + (names.length > 12 ? "… et " + (names.length - 12) + " autres" : "") + ". Le catalogue complet est sur Nos confitures." : "Aucun pot n'est publié pour le moment sur le site.", intent: "varietes" };
  }
  if (has("prix") && has("pot", "confiture", "tarif")) {
    const prices = products.map((item) => item.price).filter((value) => typeof value === "number");
    if (!prices.length) return { answer: "Les prix ne sont pas publiés sur le site. Écrivez-moi via le formulaire de contact pour les connaître.", intent: "prix" };
    const min = Math.min.apply(null, prices);
    const max = Math.max.apply(null, prices);
    return { answer: min === max ? "Le prix publié est " + chatMoney(min) + " par pot." : "Les prix publiés vont de " + chatMoney(min) + " à " + chatMoney(max) + " selon le pot et le format. Chaque fiche produit indique le prix exact.", intent: "prix" };
  }
  if (has("marche", "ou nous trouver", "ou trouver", "week-end", "weekend", "samedi", "dimanche")) {
    const info = nextChatMarket();
    if (has("week-end", "weekend", "samedi", "dimanche")) {
      const weekend = chatWeekendDates();
      if (info.next && weekend.includes(info.next.date)) return { answer: "Oui, ce week-end : " + chatMarketLine(info.next) + ".", intent: "marche-weekend" };
      return { answer: "Aucun marché n'est annoncé pour ce week-end." + (info.next ? " Le prochain marché est " + chatMarketLine(info.next) + "." : " Les prochaines dates seront annoncées dès qu'elles seront connues.") + " Retrouvez toutes les dates sur la page Où trouver nos confitures ?.", intent: "marche-weekend" };
    }
    if (info.next) return { answer: "Le prochain marché est " + chatMarketLine(info.next) + ". Toutes les dates sont sur la page Où trouver nos confitures ?.", intent: "marches" };
    if (info.settings.fallbackMessage) return { answer: info.settings.fallbackMessage + " Toutes les informations sont sur la page Où trouver nos confitures ?.", intent: "marches" };
    return { answer: "Aucune date de marché n'est annoncée pour le moment. Revenez bientôt ou écrivez-moi via le formulaire de contact.", intent: "marches" };
  }
  if (has("atelier", "activite", "animation")) {
    const activities = store.activities.filter((activity) => activity.status === "published");
    if (!activities.length) return { answer: "Aucune activité n'est publiée pour le moment. Les ateliers seront présentés sur la page Événements & activités dès qu'ils seront en ligne.", intent: "activites" };
    return { answer: "Activités proposées : " + activities.slice(0, 4).map((activity) => [activity.name, activity.duration, activity.ageRange, activity.quoted ? "sur devis" : chatMoney(activity.price)].filter(Boolean).join(" · ")).join(" ; ") + ". Les conditions et disponibilités sont détaillées sur la page Événements & activités.", intent: "activites" };
  }
  if (has("partenaire", "point de vente", "ou acheter")) {
    const partners = store.partners.filter((partner) => partner.status === "published");
    if (!partners.length) return { answer: "Aucun partenaire n'est publié pour le moment. Écrivez-moi pour connaître les points de vente.", intent: "partenaires" };
    return { answer: "Nos confitures sont proposées chez " + partners.length + " partenaire" + (partners.length > 1 ? "s" : "") + ", par exemple " + partners.slice(0, 4).map((partner) => partner.name + (partner.city ? " (" + partner.city + ")" : "")).join(", ") + ". Retrouvez-les sur la page Nos partenaires.", intent: "partenaires" };
  }
  if (has("horaire", "ouvert", "ouverture", "quand etes")) {
    return { answer: settings.hours ? "Nos horaires d'accueil : " + settings.hours + "." : "Les horaires d'accueil ne sont pas renseignés sur le site. Je préfère ne pas les inventer : écrivez-moi via le formulaire de contact.", intent: "horaires" };
  }
  if (has("visite", "venir vous voir", "accueil")) {
    return { answer: settings.visitConditions ? settings.visitConditions : "Les conditions de visite ne sont pas renseignées sur le site. Écrivez-moi via le formulaire de contact pour organiser une visite.", intent: "visite" };
  }
  if (has("commander", "commande", "acheter")) {
    return { answer: "Les demandes de produits se font via Ma demande : ajoutez vos pots au catalogue puis envoyez le formulaire. Aucun paiement en ligne n'est proposé.", intent: "commande" };
  }
  if (has("contact", "joindre", "telephone", "mail", "email")) {
    return { answer: "Le formulaire de contact est le meilleur moyen de me joindre : contact.html.", intent: "contact" };
  }
  if (has("histoire", "vanessa", "fabrication", "savoir faire")) {
    return { answer: settings.story || "L'histoire de La Ferme Savoyarde est racontée sur la page Notre histoire. Pour les détails de fabrication, je vous répondrai via le formulaire de contact.", intent: "histoire" };
  }
  let bestFaq = null;
  let bestScore = 0;
  settings.faq.filter((entry) => entry.active !== false).forEach((entry) => {
    const words = normalizeChat(entry.question).split(" ").filter((word) => word.length > 3);
    if (!words.length) return;
    const score = words.filter((word) => text.includes(word)).length / words.length;
    if (score > bestScore) { bestScore = score; bestFaq = entry; }
  });
  if (bestFaq && bestScore >= .6) return { answer: bestFaq.answer, intent: "faq" };

  if (has("livraison", "expedition", "envoi")) {
    return { answer: "Les modalités de livraison ne sont pas renseignées sur le site. Je ne les inventerai pas : écrivez-moi via le formulaire de contact.", intent: "livraison" };
  }

  return { answer: fallback, intent: "inconnu", logUnanswered: true };
}

/* ------------------------------------------------ Emplacements publicitaires
   Système séparé du bandeau défilant. Les emplacements sont déclarés ici avec
   des identifiants stables ; les panneaux et affectations vivent dans le même
   fichier de contenus (data/catalogue.json). */
const AD_FORMATS = {
  large: "Grand horizontal",
  medium: "Horizontal intermédiaire",
  square: "Carré",
  vertical: "Vertical",
  small: "Petit encart"
};
const AD_SLOTS = [
  { id: "accueil-apres-hero", page: "Accueil", pagePath: "/index.html", name: "Accueil · après la présentation", position: "Après le hero", format: "large", description: "Grande affiche horizontale, juste avant les catégories." },
  { id: "accueil-avant-fruits", page: "Accueil", pagePath: "/index.html", name: "Accueil · avant la sélection du moment", position: "Avant « Les fruits ont leur mot à dire »", format: "large", description: "Grande affiche ou composition éditoriale." },
  { id: "accueil-avant-actualites", page: "Accueil", pagePath: "/index.html", name: "Accueil · avant le journal", position: "Avant les actualités", format: "medium", description: "Format horizontal intermédiaire." },
  { id: "confitures-avant-catalogue", page: "Nos confitures", pagePath: "/confitures.html", name: "Confitures · avant le catalogue", position: "Avant les filtres et produits", format: "large", description: "Affiche pleine largeur au-dessus du catalogue." },
  { id: "confitures-bas", page: "Nos confitures", pagePath: "/confitures.html", name: "Confitures · bas de catalogue", position: "Après la grille", format: "medium", description: "Bandeau de fin de catalogue." },
  { id: "produit-sous-presentation", page: "Fiche produit", pagePath: "/produit.html", name: "Fiche produit · sous la présentation", position: "Après la fiche", format: "medium", description: "Affichage discret sous la présentation du pot." },
  { id: "actualites-avant", page: "Actualités", pagePath: "/actualites.html", name: "Actualités · avant les articles", position: "Avant la liste", format: "large", description: "Grande affiche avant le journal." },
  { id: "actualites-apres", page: "Actualités", pagePath: "/actualites.html", name: "Actualités · après les articles", position: "Après la liste", format: "medium", description: "Affiche de fin de journal." },
  { id: "histoire-apres-vanessa", page: "Notre histoire", pagePath: "/notre-histoire.html", name: "Notre histoire · après le portrait", position: "Après la présentation de Vanessa", format: "large", description: "Affiche pleine largeur." },
  { id: "evenements-avant-prochains", page: "Événements & activités", pagePath: "/evenements-activites.html", name: "Événements · avant les prochains", position: "Avant les prochains événements", format: "large", description: "Grande affiche." },
  { id: "marches-avant-prochains", page: "Où trouver nos confitures", pagePath: "/ou-trouver-nos-confitures.html", name: "Marchés · avant les prochains", position: "Avant la liste des marchés", format: "large", description: "Grande affiche contextuelle." }
];

function adStore(store) {
  return {
    panels: Array.isArray(store.adsPanels) ? store.adsPanels : [],
    assignments: Array.isArray(store.adsAssignments) ? store.adsAssignments : []
  };
}

function adAssignmentState(assignment, now) {
  const time = now || Date.now();
  if (!assignment || assignment.active === false) return "disabled";
  const start = assignment.startAt ? Date.parse(assignment.startAt) : 0;
  const end = assignment.endAt ? Date.parse(assignment.endAt) : Infinity;
  if (start > time) return "scheduled";
  if (end < time) return "expired";
  return "active";
}

function adSlotState(store, slotId, now) {
  const list = adStore(store).assignments.filter((assignment) => assignment.slotId === slotId);
  if (!list.length) return "free";
  const states = list.map((assignment) => adAssignmentState(assignment, now));
  if (states.includes("active")) return "occupied";
  if (states.includes("scheduled")) return "scheduled";
  return "disabled";
}

function activeAdForSlot(store, slotId, now) {
  const data = adStore(store);
  const time = now || Date.now();
  return data.assignments
    .filter((assignment) => assignment.slotId === slotId && adAssignmentState(assignment, time) === "active")
    .map((assignment) => ({ assignment, panel: data.panels.find((panel) => panel.id === assignment.panelId) }))
    .filter((entry) => entry.panel && entry.panel.active !== false)
    .sort((a, b) => (Number(b.assignment.priority) || 0) - (Number(a.assignment.priority) || 0) || String(b.assignment.startAt || "").localeCompare(String(a.assignment.startAt || "")))[0] || null;
}

function publicAdsForSlots(store, slotIds) {
  const output = {};
  slotIds.forEach((slotId) => {
    if (!AD_SLOTS.some((slot) => slot.id === slotId)) return;
    const hit = activeAdForSlot(store, slotId);
    if (!hit) return;
    output[slotId] = {
      panel: {
        id: hit.panel.id,
        name: hit.panel.name,
        format: hit.panel.format,
        theme: hit.panel.theme,
        title: hit.panel.title,
        subtitle: hit.panel.subtitle,
        text: hit.panel.text,
        image: hit.panel.image || null,
        link: hit.assignment.destination || hit.panel.link || null,
        target: hit.panel.target === "_blank" ? "_blank" : "_self",
        cta: hit.panel.cta
      },
      assignment: { id: hit.assignment.id, startAt: hit.assignment.startAt, endAt: hit.assignment.endAt || null }
    };
  });
  return output;
}

function cleanAdPanel(input, existing) {
  input = input || {};
  existing = existing || {};
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const pick = (key, fallback) => (has(key) ? input[key] : fallback);
  const name = String(pick("name", existing.name) || "").trim().slice(0, 120);
  if (name.length < 2) throw Object.assign(new Error("Le nom du panneau est requis."), { status: 400 });
  const format = AD_FORMATS[pick("format", existing.format)] ? pick("format", existing.format) : "large";
  const theme = ["bordeaux", "cream", "sage"].includes(pick("theme", existing.theme)) ? pick("theme", existing.theme) : "bordeaux";
  const link = pick("link", existing.link) ? safeUrl(pick("link", existing.link)) : null;
  return Object.assign({}, existing, {
    id: existing.id,
    name,
    format,
    theme,
    title: textOrNull(pick("title", existing.title), 160),
    subtitle: textOrNull(pick("subtitle", existing.subtitle), 200),
    text: textOrNull(pick("text", existing.text), 800),
    image: imageInput(pick("image", existing.image)),
    link,
    target: pick("target", existing.target) === "_blank" ? "_blank" : "_self",
    cta: textOrNull(pick("cta", existing.cta), 60),
    active: pick("active", existing.active) !== false,
    updatedAt: new Date().toISOString()
  });
}

function cleanAdAssignment(input, existing, store) {
  input = input || {};
  existing = existing || {};
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const pick = (key, fallback) => (has(key) ? input[key] : fallback);
  const slotId = String(pick("slotId", existing.slotId) || "");
  const slot = AD_SLOTS.find((item) => item.id === slotId);
  if (!slot) throw Object.assign(new Error("Emplacement inconnu."), { status: 400 });
  const panelId = String(pick("panelId", existing.panelId) || "");
  const panel = adStore(store).panels.find((item) => item.id === panelId);
  if (!panel) throw Object.assign(new Error("Panneau introuvable."), { status: 400 });
  if (panel.format !== slot.format) {
    throw Object.assign(new Error("Format incompatible : cet emplacement attend « " + (AD_FORMATS[slot.format] || slot.format) + " », le panneau est en « " + (AD_FORMATS[panel.format] || panel.format) + " »."), { status: 400 });
  }
  const startAt = parisLocalToIso(pick("startAt", existing.startAt)) || new Date().toISOString();
  const endAt = parisLocalToIso(pick("endAt", existing.endAt));
  if (endAt && endAt < startAt) throw Object.assign(new Error("La date de fin doit suivre la date de début."), { status: 400 });
  return Object.assign({}, existing, {
    id: existing.id,
    slotId,
    panelId,
    startAt,
    endAt,
    active: pick("active", existing.active) !== false,
    priority: numberOrNull(pick("priority", existing.priority), -100, 100) || 0,
    destination: pick("destination", existing.destination) ? safeUrl(pick("destination", existing.destination)) : null,
    updatedAt: new Date().toISOString()
  });
}

function adAssignmentOverlaps(assignments, candidate, ignoreId) {
  if (candidate.active === false) return null;
  const start = Date.parse(candidate.startAt || 0);
  const end = candidate.endAt ? Date.parse(candidate.endAt) : Infinity;
  return assignments.find((other) => {
    if (other.id === ignoreId || other.slotId !== candidate.slotId || other.active === false) return false;
    const otherStart = Date.parse(other.startAt || 0);
    const otherEnd = other.endAt ? Date.parse(other.endAt) : Infinity;
    return start < otherEnd && otherStart < end;
  }) || null;
}

/* Adresse de réception des notifications des formulaires.
   Priorité : réglage admin → EMAIL_TO d'environnement → adresse par défaut. */
function emailRecipientSetting(store) {
  const stored = store && store.settings && store.settings.emailRecipient;
  if (typeof stored === "string" && stored.trim()) return stored.trim();
  const env = String(process.env.EMAIL_TO || "").trim();
  return env || DEFAULT_EMAIL_RECIPIENT;
}

function getEmailRecipient() {
  return emailRecipientSetting(readCatalogueStore());
}

function locationSetting(store) {
  const raw = (store && store.settings && store.settings.location) || {};
  const latitude = Number(raw.latitude);
  const longitude = Number(raw.longitude);
  return {
    name: textOrNull(raw.name, 120) || DEFAULT_LOCATION.name,
    address: textOrNull(raw.address, 200) || DEFAULT_LOCATION.address,
    postalCode: textOrNull(raw.postalCode, 20) || DEFAULT_LOCATION.postalCode,
    city: textOrNull(raw.city, 120) || DEFAULT_LOCATION.city,
    region: textOrNull(raw.region, 120) || DEFAULT_LOCATION.region,
    country: textOrNull(raw.country, 120) || DEFAULT_LOCATION.country,
    latitude: isFinite(latitude) && latitude >= -90 && latitude <= 90 ? latitude : DEFAULT_LOCATION.latitude,
    longitude: isFinite(longitude) && longitude >= -180 && longitude <= 180 ? longitude : DEFAULT_LOCATION.longitude
  };
}

/* ---------------------------------------------------- Thèmes saisonniers */
const THEME_MOTIFS = ["snowflake", "star", "heart", "egg", "flower", "leaf", "berry", "pumpkin", "pancake", "confetti"];
const THEME_ANIMATIONS = ["snow", "twinkle", "fall", "float", "confetti", "none"];
const THEME_ZONES = ["header", "nav", "hero", "separators", "footer"];
const THEME_PAGES = ["home", "story", "catalogue", "product", "blog", "article", "contact", "markets", "events", "partners", "partner", "request"];

function defaultTheme(id, name, description, options) {
  return Object.assign({
    id, name, description,
    kind: "event", start: "01-01", end: "01-01", easterBefore: 7, easterAfter: 7,
    priority: 30, enabled: true, pages: ["all"], zones: ["header", "nav", "hero", "separators", "footer"],
    colors: { accent: "#681B2B", accent2: "#F2D34F", soft: "#FDF2E1" },
    intensity: 3, animation: "twinkle", motif: "star", illustration: null, custom: false,
    introEnabled: true, introDuration: 4.5, introTitle: "", introText: "",
    introSkip: true, introBanner: true, introBannerPosition: "center"
  }, options || {});
}

const DEFAULT_THEME_ITEMS = [
  defaultTheme("noel", "Noël", "Sapins, étoiles dorées et neige discrète.", { start: "12-01", end: "12-26", motif: "snowflake", animation: "snow", colors: { accent: "#681B2B", accent2: "#F2D34F", soft: "#FDF2E1" } }),
  defaultTheme("nouvel-an", "Nouvel An", "Scintillements dorés et confettis élégants.", { start: "12-27", end: "01-03", motif: "confetti", animation: "confetti", colors: { accent: "#522A27", accent2: "#F2D34F", soft: "#FDF2E1" } }),
  defaultTheme("chandeleur", "Chandeleur", "Crêpes gourmandes, citron et doré.", { start: "01-25", end: "02-05", motif: "pancake", animation: "float", colors: { accent: "#B96578", accent2: "#F2D34F", soft: "#FDF2E1" } }),
  defaultTheme("saint-valentin", "Saint-Valentin", "Cœurs framboise, romantique et sobre.", { start: "02-08", end: "02-15", motif: "heart", animation: "float", colors: { accent: "#B96578", accent2: "#681B2B", soft: "#FDF2E1" } }),
  defaultTheme("paques", "Pâques", "Œufs décoratifs, fleurs printanières et pousses.", { kind: "easter", easterBefore: 7, easterAfter: 7, motif: "egg", animation: "float", colors: { accent: "#879078", accent2: "#F2D34F", soft: "#FDF2E1" } }),
  defaultTheme("printemps", "Printemps", "Fleurs, feuillages et couleurs fraîches.", { kind: "season", start: "03-01", end: "05-31", priority: 10, motif: "flower", animation: "float", colors: { accent: "#879078", accent2: "#B96578", soft: "#FDF2E1" } }),
  defaultTheme("ete", "Été", "Fruits rouges et lumière ensoleillée.", { kind: "season", start: "06-01", end: "08-31", priority: 10, motif: "berry", animation: "twinkle", colors: { accent: "#B96578", accent2: "#F2D34F", soft: "#FDF2E1" } }),
  defaultTheme("automne", "Automne", "Feuilles discrètes et couleurs chaudes.", { kind: "season", start: "09-01", end: "11-30", priority: 10, motif: "leaf", animation: "fall", colors: { accent: "#522A27", accent2: "#D8BFA5", soft: "#FDF2E1" } }),
  defaultTheme("halloween", "Halloween", "Citrouilles illustrées et feuilles, sans effrayer.", { start: "10-20", end: "11-01", motif: "pumpkin", animation: "fall", colors: { accent: "#522A27", accent2: "#B96578", soft: "#FDF2E1" } })
];

const THEME_INTRO_COPY = {
  noel: { title: "Joyeux Noël", text: "Toute la magie de Noël s'invite à La Ferme Savoyarde." },
  "nouvel-an": { title: "Belle et heureuse année", text: "Que cette nouvelle année soit douce et gourmande." },
  chandeleur: { title: "Bonne Chandeleur", text: "Une crêpe, un pot, et l'on partage." },
  "saint-valentin": { title: "Bonne Saint-Valentin", text: "Un peu d'amour dans chaque pot." },
  paques: { title: "Joyeuses Pâques", text: "Des œufs, des fleurs et une touche de printemps." },
  printemps: { title: "Bienvenue au printemps", text: "Les fruits renaissent, les pots aussi." },
  ete: { title: "Bel été", text: "Des fruits rouges et du soleil dans chaque pot." },
  automne: { title: "Bel automne", text: "Des couleurs chaudes et des saveurs de saison." },
  halloween: { title: "Joyeux Halloween", text: "Des citrouilles, des feuilles et quelques douceurs." }
};
DEFAULT_THEME_ITEMS.forEach((item) => {
  const copy = THEME_INTRO_COPY[item.id];
  if (copy) { item.introTitle = copy.title; item.introText = copy.text; }
});

function easterSunday(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return year + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
}

function addIsoDays(iso, days) {
  const date = new Date(iso + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function themeMatches(item, dateStr) {
  if (!item || item.enabled === false) return false;
  if (item.kind === "easter") {
    const year = Number(dateStr.slice(0, 4));
    const easter = easterSunday(year);
    return dateStr >= addIsoDays(easter, -Math.abs(Number(item.easterBefore) || 0)) && dateStr <= addIsoDays(easter, Math.abs(Number(item.easterAfter) || 0));
  }
  const monthDay = dateStr.slice(5);
  if (item.start <= item.end) return monthDay >= item.start && monthDay <= item.end;
  return monthDay >= item.start || monthDay <= item.end;
}

function themeSettings(store) {
  const raw = (store && store.settings && store.settings.themes) || {};
  const saved = Array.isArray(raw.items) ? raw.items : [];
  const byId = new Map(saved.map((item) => [item.id, item]));
  const items = DEFAULT_THEME_ITEMS.map((item) => Object.assign({}, item, byId.get(item.id) || {}));
  saved.forEach((item) => { if (!items.some((entry) => entry.id === item.id)) items.push(item); });
  return {
    mode: ["auto", "manual", "disabled"].includes(raw.mode) ? raw.mode : "auto",
    manualThemeId: raw.manualThemeId || null,
    items
  };
}

function activeTheme(store, dateStr) {
  const settings = themeSettings(store);
  if (settings.mode === "disabled") return null;
  if (settings.mode === "manual") {
    const chosen = settings.items.find((item) => item.id === settings.manualThemeId);
    return chosen && chosen.enabled !== false ? chosen : null;
  }
  const matches = settings.items.filter((item) => themeMatches(item, dateStr));
  matches.sort((a, b) => (Number(b.priority) || 0) - (Number(a.priority) || 0) || (b.kind === "event" ? 1 : 0) - (a.kind === "event" ? 1 : 0) || String(a.name).localeCompare(String(b.name), "fr"));
  return matches[0] || null;
}

function publicThemePayload(item) {
  if (!item) return null;
  return {
    id: item.id, name: item.name, description: item.description,
    kind: item.kind, pages: Array.isArray(item.pages) ? item.pages : ["all"],
    zones: Array.isArray(item.zones) ? item.zones : ["header", "hero", "separators", "footer"],
    colors: item.colors || {}, intensity: Number(item.intensity) || 2,
    animation: THEME_ANIMATIONS.includes(item.animation) ? item.animation : "twinkle",
    motif: THEME_MOTIFS.includes(item.motif) ? item.motif : "star",
    illustration: item.illustration || null,
    introEnabled: item.introEnabled === true,
    introDuration: Number(item.introDuration) || 4.5,
    introTitle: item.introTitle || item.name || "",
    introText: item.introText || item.description || "",
    introSkip: item.introSkip !== false,
    introBanner: item.introBanner !== false,
    introBannerPosition: item.introBannerPosition || "center"
  };
}

/* Clé stable par occurrence : une intro par période et par navigateur. */
function themePeriodKey(item, dateStr) {
  const year = Number(dateStr.slice(0, 4));
  const periods = [themePeriodForYear(item, year - 1), themePeriodForYear(item, year), themePeriodForYear(item, year + 1)];
  const current = periods.find((period) => dateStr >= period.start && dateStr <= period.end);
  return item.id + "-" + (current ? current.start : year);
}

function cleanTheme(input, existing) {
  input = input || {};
  existing = existing || {};
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const pick = (key, fallback) => (has(key) ? input[key] : fallback);
  const name = String(pick("name", existing.name) || "").trim().slice(0, 120);
  if (name.length < 2) throw Object.assign(new Error("Le nom du thème est requis."), { status: 400 });
  const kind = ["event", "season", "easter"].includes(pick("kind", existing.kind)) ? pick("kind", existing.kind) : "event";
  const validTime = (value, fallback) => /^\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : fallback;
  const start = validTime(pick("start", existing.start), "01-01");
  const end = validTime(pick("end", existing.end), "01-01");
  const color = (value, fallback) => /^#[0-9a-f]{6}$/i.test(String(value || "")) ? String(value) : fallback;
  const colors = pick("colors", existing.colors) || {};
  return Object.assign({}, existing, {
    id: existing.id,
    name,
    description: textOrNull(pick("description", existing.description), 500),
    kind,
    start,
    end,
    easterBefore: numberOrNull(pick("easterBefore", existing.easterBefore), 0, 60) || 7,
    easterAfter: numberOrNull(pick("easterAfter", existing.easterAfter), 0, 60) || 7,
    priority: numberOrNull(pick("priority", existing.priority), 0, 100) || 30,
    enabled: pick("enabled", existing.enabled) !== false,
    pages: Array.isArray(pick("pages", existing.pages)) ? pick("pages", existing.pages).filter((page) => page === "all" || THEME_PAGES.includes(page)).slice(0, 30) : ["all"],
    zones: Array.isArray(pick("zones", existing.zones)) ? pick("zones", existing.zones).filter((zone) => THEME_ZONES.includes(zone)) : ["header", "hero", "separators", "footer"],
    colors: {
      accent: color(colors.accent, existing.colors ? existing.colors.accent : "#681B2B"),
      accent2: color(colors.accent2, existing.colors ? existing.colors.accent2 : "#F2D34F"),
      soft: color(colors.soft, existing.colors ? existing.colors.soft : "#FDF2E1")
    },
    intensity: numberOrNull(pick("intensity", existing.intensity), 1, 5) || 3,
    animation: THEME_ANIMATIONS.includes(pick("animation", existing.animation)) ? pick("animation", existing.animation) : "twinkle",
    motif: THEME_MOTIFS.includes(pick("motif", existing.motif)) ? pick("motif", existing.motif) : "star",
    illustration: imageInput(pick("illustration", existing.illustration)),
    introEnabled: pick("introEnabled", existing.introEnabled) === true,
    introDuration: numberOrNull(pick("introDuration", existing.introDuration), 3, 6) || 4.5,
    introTitle: textOrNull(pick("introTitle", existing.introTitle), 160) || "",
    introText: textOrNull(pick("introText", existing.introText), 300) || "",
    introSkip: pick("introSkip", existing.introSkip) !== false,
    introBanner: pick("introBanner", existing.introBanner) !== false,
    introBannerPosition: ["center", "top", "bottom"].includes(pick("introBannerPosition", existing.introBannerPosition)) ? pick("introBannerPosition", existing.introBannerPosition) : "center",
    updatedAt: new Date().toISOString()
  });
}

function themePeriodForYear(item, year) {
  if (item.kind === "easter") {
    const easter = easterSunday(year);
    return { start: addIsoDays(easter, -Math.abs(Number(item.easterBefore) || 0)), end: addIsoDays(easter, Math.abs(Number(item.easterAfter) || 0)) };
  }
  const endYear = item.start <= item.end ? year : year + 1;
  return { start: year + "-" + item.start, end: endYear + "-" + item.end };
}

function themeStatus(item, dateStr, activeId) {
  if (item.enabled === false) return "desactive";
  if (themeMatches(item, dateStr)) return activeId === item.id ? "actif" : "programme";
  const year = Number(dateStr.slice(0, 4));
  const periods = [themePeriodForYear(item, year - 1), themePeriodForYear(item, year), themePeriodForYear(item, year + 1)];
  if (periods.some((period) => dateStr >= period.start && dateStr <= period.end)) return activeId === item.id ? "actif" : "programme";
  const next = periods.filter((period) => period.start > dateStr).sort((a, b) => a.start.localeCompare(b.start))[0];
  return next ? "programme" : "termine";
}

function isPublic(product) {
  return product.published !== false && product.status !== "draft" && product.status !== "archived";
}

/* ----------------------------------------------------------- Marchés du site
   Source de vérité locale : data/markets.json. Le format est volontairement
   proche d'une future entité ERP « Marché » (statuts, dates ISO, photo). */
let marketWriteQueue = Promise.resolve();

function readMarketStore() {
  try {
    const data = JSON.parse(fs.readFileSync(MARKETS_FILE, "utf8"));
    return {
      version: 1,
      updatedAt: data.updatedAt || null,
      settings: {
        fallbackMessage: String((data.settings && data.settings.fallbackMessage) || "").trim().slice(0, 280),
        signTitle: String((data.settings && data.settings.signTitle) || DEFAULT_MARKET_SETTINGS.signTitle).trim().slice(0, 80) || DEFAULT_MARKET_SETTINGS.signTitle
      },
      markets: Array.isArray(data.markets) ? data.markets : []
    };
  } catch (e) {
    return { version: 1, updatedAt: null, settings: Object.assign({}, DEFAULT_MARKET_SETTINGS), markets: [] };
  }
}

function writeMarketStore(store) {
  const run = () => {
    fs.mkdirSync(path.dirname(MARKETS_FILE), { recursive: true });
    const tmp = MARKETS_FILE + ".tmp";
    const payload = {
      version: 1,
      updatedAt: new Date().toISOString(),
      settings: store.settings || Object.assign({}, DEFAULT_MARKET_SETTINGS),
      markets: store.markets || []
    };
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2));
    fs.renameSync(tmp, MARKETS_FILE);
  };
  marketWriteQueue = marketWriteQueue.then(run, run);
  return marketWriteQueue;
}

/* Heure murale de Paris, au format ISO local « YYYY-MM-DDTHH:MM ».
   Comparer deux chaînes de ce format revient à comparer deux instants locaux,
   sans erreur d'une heure lors des changements d'heure été/hiver. */
const PARIS_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});

function parisStamp(date) {
  const parts = {};
  for (const part of PARIS_FORMAT.formatToParts(date || new Date())) parts[part.type] = part.value;
  return parts.year + "-" + parts.month + "-" + parts.day + "T" + parts.hour + ":" + parts.minute;
}

function parisNow() {
  return parisStamp(new Date());
}

/* Convertit une date locale Europe/Paris (« AAAA-MM-JJTHH:MM ») en ISO UTC.
   Une valeur déjà ISO avec fuseau est respectée. */
function parisLocalToIso(value) {
  if (!value) return null;
  const raw = String(value).trim();
  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(raw)) {
    const date = new Date(raw);
    return isNaN(date.getTime()) ? null : date.toISOString();
  }
  const local = raw.slice(0, 16);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  let guess = Date.parse(local + ":00Z");
  for (let i = 0; i < 3; i++) {
    const wall = parisStamp(new Date(guess));
    const diff = Date.parse(local + ":00Z") - Date.parse(wall + ":00Z");
    if (!diff) break;
    guess += diff;
  }
  return new Date(guess).toISOString();
}

function isoToParisLocal(value) {
  if (!value) return "";
  const date = new Date(value);
  return isNaN(date.getTime()) ? "" : parisStamp(date);
}

function marketSortKey(market) {
  return String(market.date || "") + "T" + (market.startTime || "00:00");
}

function marketEndKey(market) {
  return String(market.date || "") + "T" + (market.endTime || market.startTime || "23:59");
}

function isMarketPast(market, now) {
  return marketEndKey(market) < (now || parisNow());
}

function slugify(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "pot";
}

function uniqueId(products, name) {
  const base = slugify(name);
  let id = base;
  let n = 2;
  while (products.some((p) => p.id === id)) id = base + "-" + n++;
  return id;
}

function ensureUniqueReference(products, product, ignoreId) {
  if (!product.reference) product.reference = product.id;
  const clash = products.find((p) => p.id !== ignoreId && (p.reference || p.id) === product.reference);
  if (clash) throw Object.assign(new Error("La référence « " + product.reference + " » est déjà utilisée par « " + clash.name + " »."), { status: 400 });
}

function safeImagePath(value) {
  if (typeof value !== "string" || !value.startsWith("assets/images/")) return null;
  const segments = value.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) return null;
  return /^assets\/images\/[A-Za-z0-9._\/-]+$/.test(value) ? value : null;
}

function saveImage(value) {
  if (typeof value !== "string" || !value) return null;
  if (value.startsWith("data:image/")) {
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(value);
    if (!match) throw Object.assign(new Error("Format d'image non accepté (JPEG, PNG ou WebP)."), { status: 400 });
    const buffer = Buffer.from(match[2], "base64");
    if (buffer.length > 2 * 1024 * 1024) throw Object.assign(new Error("L'image dépasse 2 Mo."), { status: 400 });
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const filename = Date.now() + "-" + crypto.randomBytes(6).toString("hex") + "." + (match[1] === "jpeg" ? "jpg" : match[1]);
    fs.writeFileSync(path.join(UPLOAD_DIR, filename), buffer);
    return "assets/images/uploads/" + filename;
  }
  /* Chemin déjà enregistré sur le serveur : conservé s'il reste dans assets/images. */
  return safeImagePath(value);
}

/* Vérifie qu'un PNG possède un vrai canal alpha avec des pixels transparents.
   Refuse les PNG opaques (fond blanc compris) sans dégrader l'original. */
function pngAlphaInfo(buffer) {
  if (!buffer || buffer.length < 33 || buffer.slice(0, 8).toString("hex") !== "89504e470d0a1a0a") {
    return { ok: false, reason: "Ce n'est pas un fichier PNG." };
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat = [];
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    const data = buffer.slice(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === "IDAT") idat.push(data);
    offset += 12 + length;
    if (type === "IEND") break;
  }
  if (!width || !height) return { ok: false, reason: "PNG illisible." };
  if (bitDepth !== 8 || interlace !== 0 || (colorType !== 6 && colorType !== 2)) {
    return { ok: false, reason: "Format PNG non pris en charge : utilisez un PNG RGBA 8 bits non entrelacé avec fond transparent." };
  }
  if (colorType === 2) return { ok: false, reason: "Ce PNG n'a pas de canal alpha : le fond serait visible." };
  let raw;
  try { raw = zlib.inflateSync(Buffer.concat(idat)); } catch (e) { return { ok: false, reason: "PNG corrompu." }; }
  const bpp = 4;
  const stride = width * bpp;
  if (raw.length < height * (stride + 1)) return { ok: false, reason: "PNG incomplet." };
  let previous = Buffer.alloc(stride);
  let position = 0;
  let transparentPixels = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[position++];
    const row = Buffer.from(raw.slice(position, position + stride));
    position += stride;
    for (let x = 0; x < stride; x++) {
      const left = x >= bpp ? row[x - bpp] : 0;
      const up = previous[x];
      const upLeft = x >= bpp ? previous[x - bpp] : 0;
      let value = row[x];
      if (filter === 1) value = (value + left) & 255;
      else if (filter === 2) value = (value + up) & 255;
      else if (filter === 3) value = (value + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        const predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
        value = (value + predictor) & 255;
      } else if (filter !== 0) {
        return { ok: false, reason: "Filtre PNG invalide." };
      }
      row[x] = value;
    }
    for (let x = 0; x < width; x++) if (row[x * 4 + 3] < 250) transparentPixels++;
    previous = row;
  }
  if (!transparentPixels) return { ok: false, reason: "Ce PNG est entièrement opaque : importez un sticker avec un fond réellement transparent." };
  return { ok: true, width, height, transparentPixels };
}

function saveSticker(value) {
  if (typeof value !== "string" || !value) return null;
  if (!value.startsWith("data:")) return safeImagePath(value);
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!match) throw Object.assign(new Error("Le sticker doit être un fichier PNG."), { status: 400 });
  const buffer = Buffer.from(match[1], "base64");
  if (buffer.length > 2 * 1024 * 1024) throw Object.assign(new Error("Le sticker dépasse 2 Mo."), { status: 400 });
  const info = pngAlphaInfo(buffer);
  if (!info.ok) throw Object.assign(new Error(info.reason), { status: 400 });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const filename = "sticker-" + Date.now() + "-" + crypto.randomBytes(4).toString("hex") + ".png";
  fs.writeFileSync(path.join(UPLOAD_DIR, filename), buffer);
  return "assets/images/uploads/" + filename;
}

/* Enregistre l'image principale et la galerie d'un produit : si la galerie
   contient la même image (data URL) que l'image principale, on réutilise
   le même fichier enregistré (pas de doublon). */
function saveProductImages(image, gallery) {
  const imagePath = saveImage(image);
  const out = [];
  (Array.isArray(gallery) ? gallery : []).forEach((value) => {
    if (typeof value !== "string" || !value) return;
    if (value === image) {
      if (imagePath && out.indexOf(imagePath) === -1) out.push(imagePath);
      return;
    }
    const path = saveImage(value);
    if (path && out.indexOf(path) === -1) out.push(path);
  });
  return { image: imagePath, gallery: out };
}

function textOrNull(value, max) {
  const text = typeof value === "string" ? value.trim() : "";
  return text ? text.slice(0, max) : null;
}

/* Une image peut arriver en data URL (importée depuis l'admin) : ne jamais la
   tronquer, sinon le fichier enregistré serait corrompu. Les chemins déjà
   stockés restent limités à une longueur raisonnable. */
function imageInput(value) {
  if (typeof value !== "string" || !value) return null;
  if (value.startsWith("data:image/")) return value;
  return value.slice(0, 500);
}

function listOfText(value, maxItems, maxLength) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, maxItems).map((item) => String(item == null ? "" : item).trim().slice(0, maxLength)).filter(Boolean);
}

function numberOrNull(value, min, max) {
  if (value === "" || value === null || typeof value === "undefined") return null;
  const number = Number(value);
  return isFinite(number) && number >= min && number <= max ? number : null;
}

function cleanProduct(input, existing) {
  input = input || {};
  existing = existing || {};
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const pick = (key, fallback) => (has(key) ? input[key] : fallback);

  const name = String(pick("name", existing.name) || "").trim().slice(0, 160);
  if (name.length < 2) throw Object.assign(new Error("Le nom du produit est requis."), { status: 400 });

  let price = pick("price", existing.price);
  if (price === "" || price === null || typeof price === "undefined") price = null;
  else price = Number(price);
  if (price !== null && (!isFinite(price) || price < 0 || price > 10000)) throw Object.assign(new Error("Prix invalide."), { status: 400 });

  const status = ["draft", "published", "archived"].includes(pick("status", existing.status))
    ? pick("status", existing.status)
    : "draft";
  const availability = ["available", "made_to_order", "out_of_stock", "unknown"].includes(pick("availability", existing.availability))
    ? pick("availability", existing.availability)
    : "unknown";

  const nutritionInput = pick("nutrition", existing.nutrition);
  const nutrition = {};
  if (nutritionInput && typeof nutritionInput === "object") {
    NUTRITION_FIELDS.forEach((key) => {
      const value = numberOrNull(nutritionInput[key], 0, 100000);
      if (value !== null) nutrition[key] = value;
    });
  }

  const gallery = Array.isArray(pick("gallery", existing.gallery))
    ? pick("gallery", existing.gallery).slice(0, 8).map(imageInput).filter(Boolean)
    : [];

  return Object.assign({}, existing, {
    id: existing.id,
    reference: textOrNull(pick("reference", existing.reference), 80),
    name,
    price,
    weight: textOrNull(pick("weight", existing.weight), 60),
    unit: textOrNull(pick("unit", existing.unit), 40),
    category: String(pick("category", existing.category) || "confitures").slice(0, 40),
    line: textOrNull(pick("line", existing.line), 80),
    types: has("types") ? listOfText(input.types, 12, 60) : (Array.isArray(existing.types) ? existing.types : []),
    sectionIds: has("sectionIds") ? listOfText(input.sectionIds, 40, 80) : (Array.isArray(existing.sectionIds) ? existing.sectionIds : []),
    description: textOrNull(pick("description", existing.description), 4000),
    longDescription: textOrNull(pick("longDescription", existing.longDescription), 20000),
    ingredients: has("ingredients") ? listOfText(input.ingredients, 40, 120) : (Array.isArray(existing.ingredients) ? existing.ingredients : []),
    allergens: has("allergens") ? listOfText(input.allergens, 20, 120) : (Array.isArray(existing.allergens) ? existing.allergens : []),
    nutrition,
    availability,
    isNew: Boolean(pick("isNew", existing.isNew)),
    tastingAdvice: textOrNull(pick("tastingAdvice", existing.tastingAdvice), 4000),
    pairingAdvice: textOrNull(pick("pairingAdvice", existing.pairingAdvice), 4000),
    storageAdvice: textOrNull(pick("storageAdvice", existing.storageAdvice), 4000),
    afterOpeningAdvice: textOrNull(pick("afterOpeningAdvice", existing.afterOpeningAdvice), 4000),
    status,
    published: status === "published",
    image: imageInput(pick("image", existing.image)),
    gallery,
    updatedAt: new Date().toISOString()
  });
}

function normalizeTime(value) {
  if (value === "" || value === null || typeof value === "undefined") return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value).trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0");
}

function cleanMarket(input, existing) {
  input = input || {};
  existing = existing || {};
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const pick = (key, fallback) => (has(key) ? input[key] : fallback);

  const name = String(pick("name", existing.name) || "").trim().slice(0, 160);
  if (name.length < 2) throw Object.assign(new Error("Le nom du marché est requis."), { status: 400 });

  const date = String(pick("date", existing.date) || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date + "T12:00:00Z").getTime()) || new Date(date + "T12:00:00Z").toISOString().slice(0, 10) !== date) {
    throw Object.assign(new Error("La date du marché est requise (format AAAA-MM-JJ)."), { status: 400 });
  }

  const startRaw = pick("startTime", existing.startTime);
  const endRaw = pick("endTime", existing.endTime);
  const startTime = normalizeTime(startRaw);
  const endTime = normalizeTime(endRaw);
  if (startRaw && !startTime) throw Object.assign(new Error("Heure de début invalide (format HH:MM)."), { status: 400 });
  if (endRaw && !endTime) throw Object.assign(new Error("Heure de fin invalide (format HH:MM)."), { status: 400 });
  if (startTime && endTime && endTime < startTime) throw Object.assign(new Error("L'heure de fin doit suivre l'heure de début."), { status: 400 });

  const status = MARKET_STATUSES.includes(pick("status", existing.status))
    ? pick("status", existing.status)
    : "scheduled";

  return Object.assign({}, existing, {
    id: existing.id,
    name,
    date,
    startTime,
    endTime,
    address: textOrNull(pick("address", existing.address), 200),
    postalCode: textOrNull(pick("postalCode", existing.postalCode), 20),
    city: textOrNull(pick("city", existing.city), 120),
    description: textOrNull(pick("description", existing.description), 4000),
    image: imageInput(pick("image", existing.image)),
    status,
    updatedAt: new Date().toISOString()
  });
}

function uniqueMarketId(markets, name, date) {
  const base = slugify(name + "-" + date);
  let id = base;
  let n = 2;
  while (markets.some((market) => market.id === id)) id = base + "-" + n++;
  return id;
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "X-Content-Type-Options": "nosniff" });
  res.end(JSON.stringify(payload));
}

function readJson(req, limit = 6 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) { reject(Object.assign(new Error("Contenu trop volumineux."), { status: 413 })); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch (e) { reject(Object.assign(new Error("JSON invalide."), { status: 400 })); }
    });
    req.on("error", reject);
  });
}

function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || "").split(";").forEach((part) => {
    const index = part.indexOf("=");
    if (index > -1) out[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  });
  return out;
}

function sha256(value) { return crypto.createHash("sha256").update(value).digest("hex"); }

function createAdmin({ sendMail, log = console }) {
  const sessions = new Map();
  const attempts = new Map();
  const resets = new Map();

  const sessionCleanup = setInterval(() => {
    const now = Date.now();
    for (const [sid, session] of sessions) if (now - session.createdAt > SESSION_MS) sessions.delete(sid);
    for (const [key, entry] of attempts) if (now - entry.first > ATTEMPT_WINDOW) attempts.delete(key);
    for (const [token, entry] of resets) if (now > entry.expires) resets.delete(token);
  }, 10 * 60 * 1000);
  if (sessionCleanup.unref) sessionCleanup.unref();

  function clientIp(req) {
    const forwarded = req.headers["x-forwarded-for"];
    return (typeof forwarded === "string" ? forwarded.split(",")[0].trim() : "") || req.socket.remoteAddress || "inconnu";
  }

  function setCookie(req, res, value, maxAge) {
    const secure = Boolean(req.socket.encrypted) || req.headers["x-forwarded-proto"] === "https";
    const parts = [`${COOKIE}=${encodeURIComponent(value)}`, "Path=/", "HttpOnly", "SameSite=Strict", `Max-Age=${maxAge}`];
    if (secure) parts.push("Secure");
    res.setHeader("Set-Cookie", parts.join("; "));
  }

  function currentSession(req) {
    const sid = parseCookies(req)[COOKIE];
    if (!sid) return null;
    const session = sessions.get(sid);
    if (!session) return null;
    if (Date.now() - session.createdAt > SESSION_MS) { sessions.delete(sid); return null; }
    return { sid, ...session };
  }

  function requireAuth(req, res) {
    const session = currentSession(req);
    if (!session) { sendJson(res, 401, { ok: false, authenticated: false, message: "Authentification requise." }); return null; }
    return session;
  }

  function requireCsrf(req, res, session) {
    const token = req.headers["x-csrf-token"];
    if (!token || token !== session.csrf) { sendJson(res, 403, { ok: false, message: "Jeton CSRF invalide ou manquant." }); return false; }
    return true;
  }

  function rateLimited(key) {
    const entry = attempts.get(key);
    if (!entry) return 0;
    if (Date.now() - entry.first > ATTEMPT_WINDOW) { attempts.delete(key); return 0; }
    return entry.count >= MAX_ATTEMPTS ? Math.ceil((ATTEMPT_WINDOW - (Date.now() - entry.first)) / 1000) : 0;
  }
  function recordFailure(key) {
    const entry = attempts.get(key);
    if (!entry || Date.now() - entry.first > ATTEMPT_WINDOW) attempts.set(key, { count: 1, first: Date.now() });
    else entry.count++;
  }

  function erpConfig() {
    return (process.env.ERP_API_URL || "").replace(/\/+$/, "");
  }
  async function erpFetch(req, method, erpPath, body) {
    const base = erpConfig();
    if (!base) throw Object.assign(new Error("L'API de l'ERP n'est pas encore connectée. Configurez ERP_API_URL sur le serveur."), { status: 503, code: "ERP_NOT_CONFIGURED" });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Number(process.env.ERP_TIMEOUT_MS) || 15000);
    try {
      const response = await fetch(base + erpPath, {
        method,
        headers: Object.assign({ Accept: "application/json" }, body ? { "Content-Type": "application/json" } : {}, (process.env.ERP_ADMIN_API_KEY || process.env.ERP_API_KEY) ? { Authorization: "Bearer " + (process.env.ERP_ADMIN_API_KEY || process.env.ERP_API_KEY) } : {}),
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal
      });
      const text = await response.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch (e) {}
      if (!response.ok) throw Object.assign(new Error((data && (data.message || data.error)) || "L'ERP a répondu " + response.status + "."), { status: 502, code: "ERP_ERROR" });
      return data;
    } catch (error) {
      if (error.name === "AbortError") throw Object.assign(new Error("L'ERP met trop de temps à répondre."), { status: 504, code: "ERP_TIMEOUT" });
      throw error;
    } finally { clearTimeout(timer); }
  }

  /* -------------------------------------------------- Assistant virtuel */
  const chatAttempts = new Map();
  function chatLimited(ip) {
    const now = Date.now();
    const entry = chatAttempts.get(ip);
    if (!entry || now - entry.first > 60000) {
      chatAttempts.set(ip, { first: now, count: 1 });
      if (chatAttempts.size > 500) {
        for (const [key, value] of chatAttempts) if (now - value.first > 60000) chatAttempts.delete(key);
      }
      return false;
    }
    entry.count++;
    return entry.count > 30;
  }

  function pruneChatbotData(current) {
    const cutoff = Date.now() - current.retentionDays * 86400000;
    current.unanswered = current.unanswered.filter((item) => !item.lastAt || Date.parse(item.lastAt) >= cutoff);
    current.proRequests = current.proRequests.filter((item) => !item.createdAt || Date.parse(item.createdAt) >= cutoff);
    return current;
  }

  function publicChatbot(res) {
    const settings = chatbotSetting(readCatalogueStore());
    return sendJson(res, 200, {
      ok: true,
      data: { enabled: settings.enabled, name: settings.name, welcome: settings.welcome, suggestions: settings.suggestions }
    });
  }

  async function chat(req, res) {
    try {
      const body = await readJson(req, 16 * 1024);
      const message = String(body.message || "").trim().slice(0, 500);
      if (message.length < 2) return sendJson(res, 400, { ok: false, message: "Posez une question d'au moins deux caractères." });
      if (chatLimited(clientIp(req))) return sendJson(res, 429, { ok: false, message: "Trop de questions rapides. Réessayez dans une minute." });
      const store = readCatalogueStore();
      const settings = chatbotSetting(store);
      if (!settings.enabled) return sendJson(res, 200, { ok: true, data: { answer: "L'assistant est momentanément désactivé. La Ferme Savoyarde reste joignable via le formulaire de contact.", intent: "desactive", action: null } });
      const result = answerChatbot(store, message);
      if (result.logUnanswered) {
        await updateCatalogueStore((current) => {
          const settingsNow = chatbotSetting(current);
          const question = message.slice(0, 300);
          const existing = settingsNow.unanswered.find((item) => String(item.question || "").toLowerCase() === question.toLowerCase());
          if (existing) {
            existing.count = (existing.count || 1) + 1;
            existing.lastAt = new Date().toISOString();
          } else {
            settingsNow.unanswered.push({ id: "q-" + Date.now().toString(36) + "-" + crypto.randomBytes(2).toString("hex"), question, count: 1, lastAt: new Date().toISOString(), intent: result.intent });
          }
          settingsNow.unanswered = settingsNow.unanswered.slice(-100);
          current.settings = current.settings || {};
          current.settings.chatbot = Object.assign({}, pruneChatbotData(settingsNow));
          return settingsNow;
        });
      }
      return sendJson(res, 200, { ok: true, data: { answer: result.answer, intent: result.intent, action: result.action || null } });
    } catch (error) {
      return sendJson(res, error.status || 500, { ok: false, message: error.message });
    }
  }

  async function chatPro(req, res) {
    try {
      const body = await readJson(req, 32 * 1024);
      const name = String(body.name || "").trim().slice(0, 120);
      const company = String(body.company || "").trim().slice(0, 160);
      const activity = String(body.activity || "").trim().slice(0, 120);
      const email = String(body.email || "").trim().slice(0, 200);
      const phone = String(body.phone || "").trim().slice(0, 40) || null;
      const subject = String(body.subject || "").trim().slice(0, 160) || "Demande professionnelle";
      const message = String(body.message || "").trim().slice(0, 4000);
      const consent = body.consent === true;
      const fields = {};
      if (name.length < 2) fields.name = "Nom requis.";
      if (company.length < 2) fields.company = "Établissement requis.";
      if (activity.length < 2) fields.activity = "Type d'activité requis.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fields.email = "E-mail invalide.";
      if (message.length < 10) fields.message = "Message trop court.";
      if (!consent) fields.consent = "Consentement requis.";
      if (Object.keys(fields).length) return sendJson(res, 400, { ok: false, message: "Certains champs sont invalides.", fields });
      if (chatLimited(clientIp(req))) return sendJson(res, 429, { ok: false, message: "Trop de demandes rapides. Réessayez dans une minute." });

      const record = {
        id: "pro-" + Date.now().toString(36) + "-" + crypto.randomBytes(2).toString("hex"),
        name, company, activity, email, phone, subject, message,
        status: "new", erpStatus: "not_attempted", emailStatus: "not_attempted",
        createdAt: new Date().toISOString()
      };
      await updateCatalogueStore((current) => {
        const settings = pruneChatbotData(chatbotSetting(current));
        settings.proRequests.push(record);
        current.settings = current.settings || {};
        current.settings.chatbot = Object.assign({}, settings);
        return settings;
      });

      let emailStatus = "not_configured";
      if (emailServiceConfigured()) {
        try {
          await sendMail({
            subject: "Nouvelle demande professionnelle – La Ferme Savoyarde – " + company,
            text: ["Bonjour Vanessa,", "", "Nouvelle demande professionnelle depuis le site :", "", "Contact : " + name, "Établissement : " + company, "Type d'activité : " + activity, "E-mail : " + email, "Téléphone : " + (phone || "non renseigné"), "Objet : " + subject, "", message, "", "Référence : " + record.id].join("\n"),
            html: '<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:26px;background:#fff3e3;color:#3f2a1e;border-radius:18px"><h1 style="font-family:Georgia,serif;color:#661b2a;font-size:23px;margin:0 0 14px">Nouvelle demande professionnelle</h1>' +
              '<p><strong>' + escapeHtml(company) + '</strong> · ' + escapeHtml(activity) + '</p>' +
              '<p>' + escapeHtml(name) + ' · ' + escapeHtml(email) + (phone ? ' · ' + escapeHtml(phone) : '') + '</p>' +
              '<p><strong>Objet :</strong> ' + escapeHtml(subject) + '</p>' +
              '<div style="padding:14px 16px;background:#f7ecdc;border-radius:12px;white-space:pre-wrap">' + escapeHtml(message) + '</div>' +
              '<p style="font-size:11px;color:#6e5646;margin-top:16px">Référence : ' + escapeHtml(record.id) + '</p></div>'
          });
          emailStatus = "sent";
        } catch (error) { emailStatus = "failed"; }
      }

      let erpStatus = "not_configured";
      try {
        await erpFetch(req, "POST", "/api/public/demandes", {
          origin: "site_internet",
          submittedAt: new Date().toISOString(),
          customer: { firstName: name, lastName: company, email, phone },
          requestType: "renseignements",
          message: "Demande professionnelle\nÉtablissement : " + company + "\nType d'activité : " + activity + "\nObjet : " + subject + "\n\n" + message,
          consent: true,
          consentAt: new Date().toISOString(),
          items: [],
          metadata: { locale: "fr-FR", segment: "professionnel", reference: record.id }
        });
        erpStatus = "sent";
      } catch (error) {
        erpStatus = error.code === "ERP_NOT_CONFIGURED" ? "not_configured" : "failed";
      }

      await updateCatalogueStore((current) => {
        const settings = chatbotSetting(current);
        const stored = settings.proRequests.find((item) => item.id === record.id);
        if (stored) { stored.erpStatus = erpStatus; stored.emailStatus = emailStatus; stored.updatedAt = new Date().toISOString(); }
        current.settings = current.settings || {};
        current.settings.chatbot = Object.assign({}, settings);
        return settings;
      });

      const confirmed = erpStatus === "sent";
      return sendJson(res, 201, {
        ok: true,
        id: record.id,
        confirmed,
        erpStatus,
        emailStatus,
        message: confirmed
          ? "Votre demande professionnelle a bien été transmise. Vous serez recontacté(e) au sujet de votre demande."
          : "Votre demande professionnelle a été enregistrée pour La Ferme Savoyarde. La transmission automatique à l'ERP n'est pas disponible pour le moment : elle sera traitée manuellement."
      });
    } catch (error) {
      return sendJson(res, error.status || 500, { ok: false, message: error.message });
    }
  }

  async function handle(req, res, url) {
    const path = url.pathname.replace(/^\/api\/admin/, "") || "/";
    const method = req.method;

    /* ------------------------------------------------------------ Session */
    if (path === "/session" && method === "GET") {
      const session = currentSession(req);
      if (!session) return sendJson(res, 200, { ok: true, authenticated: false });
      return sendJson(res, 200, { ok: true, authenticated: true, user: { email: session.email, name: session.name, role: session.role }, csrfToken: session.csrf, expiresAt: new Date(session.createdAt + SESSION_MS).toISOString() });
    }

    /* -------------------------------------------------------------- Login */
    if (path === "/login" && method === "POST") {
      let body;
      try { body = await readJson(req, 64 * 1024); } catch (e) { return sendJson(res, e.status || 400, { ok: false, message: e.message }); }
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const ip = clientIp(req);
      const retry = Math.max(rateLimited("ip:" + ip), rateLimited("email:" + email));
      if (retry) return sendJson(res, 429, { ok: false, message: "Trop de tentatives. Réessayez dans " + Math.ceil(retry / 60) + " minute(s).", retryAfter: retry });
      if (!email || !password) return sendJson(res, 400, { ok: false, message: "Adresse e-mail et mot de passe requis." });
      const user = findUser(email);
      const valid = user ? verifyPassword(password, user.passwordHash) : false;
      if (!valid) {
        recordFailure("ip:" + ip);
        recordFailure("email:" + email);
        log.warn("[admin] échec de connexion", email || "(vide)", ip);
        return sendJson(res, 401, { ok: false, message: "E-mail ou mot de passe incorrect." });
      }
      attempts.delete("email:" + email);
      const sid = crypto.randomBytes(32).toString("base64url");
      const csrf = crypto.randomBytes(32).toString("base64url");
      sessions.set(sid, { email: user.email, name: user.name || "", role: user.role, csrf, createdAt: Date.now() });
      setCookie(req, res, sid, Math.floor(SESSION_MS / 1000));
      log.log("[admin] connexion", user.email, ip);
      return sendJson(res, 200, { ok: true, user: { email: user.email, name: user.name || "", role: user.role }, csrfToken: csrf });
    }

    /* ------------------------------------------------------------- Logout */
    if (path === "/logout" && method === "POST") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      sessions.delete(session.sid);
      setCookie(req, res, "", 0);
      return sendJson(res, 200, { ok: true });
    }

    /* -------------------------------------------------- Mot de passe oublié */
    if (path === "/password/forgot" && method === "POST") {
      let body;
      try { body = await readJson(req, 64 * 1024); } catch (e) { return sendJson(res, e.status || 400, { ok: false, message: e.message }); }
      const email = String(body.email || "").trim().toLowerCase();
      if (!emailServiceConfigured()) {
        return sendJson(res, 503, { ok: false, message: "Le service d'e-mail n'est pas configuré. Utilisez la procédure serveur : node admin-cli.js reset-password." });
      }
      const user = findUser(email);
      if (user) {
        const token = crypto.randomBytes(32).toString("base64url");
        resets.set(sha256(token), { email: user.email, expires: Date.now() + RESET_MS });
        const origin = process.env.PUBLIC_SITE_URL || (`http${req.headers["x-forwarded-proto"] === "https" ? "s" : ""}://${req.headers.host || "localhost"}`);
        const link = origin.replace(/\/+$/, "") + "/admin?reset=" + encodeURIComponent(token);
        try {
          await sendMail({
            subject: "Réinitialisation de votre mot de passe - La Ferme Savoyarde",
            text: "Bonjour,\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable 30 minutes) :\n" + link + "\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.\n\nLa Ferme Savoyarde",
            html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:28px;background:#fff3e3;color:#3f2a1e;border-radius:18px">' +
              '<h1 style="font-family:Georgia,serif;font-size:24px;color:#661b2a;margin:0 0 14px">Réinitialisation du mot de passe</h1>' +
              '<p>Bonjour,</p><p>Pour choisir un nouveau mot de passe, cliquez sur le bouton ci-dessous. Ce lien est valable <strong>30 minutes</strong>.</p>' +
              '<p style="margin:24px 0"><a href="' + link + '" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#661b2a;color:#fff3e3;text-decoration:none;font-size:13px">Choisir un nouveau mot de passe</a></p>' +
              '<p style="font-size:12px;color:#6e5646">Si vous n\'êtes pas à l\'origine de cette demande, ignorez cet e-mail.</p>' +
              '<p style="font-size:12px;color:#6e5646">La Ferme Savoyarde - Chamousset, Savoie</p></div>'
          });
        } catch (error) { log.error("[admin] e-mail de réinitialisation non envoyé :", error.message); }
      }
      return sendJson(res, 200, { ok: true, message: "Si un compte existe pour cette adresse, un e-mail de réinitialisation a été envoyé." });
    }

    /* ---------------------------------------------- Réinitialisation du mot de passe */
    if (path === "/password/reset" && method === "POST") {
      let body;
      try { body = await readJson(req, 64 * 1024); } catch (e) { return sendJson(res, e.status || 400, { ok: false, message: e.message }); }
      const token = String(body.token || "");
      const password = String(body.password || "");
      const entry = resets.get(sha256(token));
      if (!entry || Date.now() > entry.expires) return sendJson(res, 400, { ok: false, message: "Lien invalide ou expiré. Refaites une demande." });
      const user = findUser(entry.email);
      if (!user) return sendJson(res, 400, { ok: false, message: "Lien invalide ou expiré. Refaites une demande." });
      const problem = validatePassword(password, user.email);
      if (problem) return sendJson(res, 400, { ok: false, message: problem });
      upsertUser({ email: user.email, name: user.name, password });
      resets.delete(sha256(token));
      for (const [sid, session] of sessions) if (session.email === user.email) sessions.delete(sid);
      return sendJson(res, 200, { ok: true, message: "Mot de passe mis à jour. Vous pouvez vous connecter." });
    }

    /* ------------------------------------------- Changement de mot de passe */
    if (path === "/password/change" && method === "POST") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      let body;
      try { body = await readJson(req, 64 * 1024); } catch (e) { return sendJson(res, e.status || 400, { ok: false, message: e.message }); }
      const user = findUser(session.email);
      if (!user || !verifyPassword(String(body.currentPassword || ""), user.passwordHash)) return sendJson(res, 400, { ok: false, message: "Mot de passe actuel incorrect." });
      const problem = validatePassword(String(body.newPassword || ""), user.email);
      if (problem) return sendJson(res, 400, { ok: false, message: problem });
      upsertUser({ email: user.email, name: user.name, password: String(body.newPassword) });
      for (const [sid, other] of sessions) if (other.email === user.email && sid !== session.sid) sessions.delete(sid);
      return sendJson(res, 200, { ok: true, message: "Mot de passe mis à jour." });
    }

    /* ---------------------------------------------------------- État admin */
    if (path === "/overview" && method === "GET") {
      const session = requireAuth(req, res);
      if (!session) return;
      return sendJson(res, 200, {
        ok: true,
        user: { email: session.email, name: session.name, role: session.role },
        erpConfigured: Boolean(erpConfig()),
        emailConfigured: emailServiceConfigured(),
        accounts: readUsers().length,
        markets: readMarketStore().markets.length,
        erpPaths: ERP_PATHS
      });
    }

    /* ------------------------------------------------ Surprise de Noël */
    if (path === "/christmas" && method === "GET") {
      const session = requireAuth(req, res);
      if (!session) return;
      return sendJson(res, 200, { ok: true, data: publicChristmasSetting(christmasSetting(readCatalogueStore())) });
    }
    if (path === "/christmas" && method === "PUT") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        if (typeof body.armed !== "boolean") return sendJson(res, 400, { ok: false, message: "Le réglage « Prêt pour le cadeau » doit être activé ou désactivé." });
        const result = await setChristmasArmed(body.armed, session.email);
        return sendJson(res, 200, { ok: true, data: Object.assign({}, result.setting, { token: result.token }) });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    /* -------------------------------------------------- Réseaux sociaux */
    if (path === "/social" && method === "GET") {
      const session = requireAuth(req, res);
      if (!session) return;
      return sendJson(res, 200, { ok: true, data: socialSetting(readCatalogueStore()) });
    }
    if (path === "/social" && method === "PUT") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        const facebookUrl = String(body.facebookUrl || "").trim();
        if (!validFacebookUrl(facebookUrl)) {
          return sendJson(res, 400, { ok: false, message: "L'URL doit être une adresse Facebook publique en https (ex. https://www.facebook.com/profile.php?id=…)." });
        }
        const next = {
          facebookUrl,
          facebookEnabled: body.facebookEnabled !== false,
          facebookOnHome: body.facebookOnHome !== false,
          facebookTitle: textOrNull(body.facebookTitle, 120) || DEFAULT_SOCIAL_SETTINGS.facebookTitle,
          facebookIntro: textOrNull(body.facebookIntro, 500) || DEFAULT_SOCIAL_SETTINGS.facebookIntro
        };
        await updateCatalogueStore((store) => {
          store.settings = store.settings || {};
          store.settings.social = next;
          return next;
        });
        return sendJson(res, 200, { ok: true, data: next });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    /* --------------------------------------- Notifications e-mail (admin) */
    if (path === "/email-settings" && method === "GET") {
      const session = requireAuth(req, res);
      if (!session) return;
      const store = readCatalogueStore();
      const stored = store.settings && store.settings.emailRecipient;
      return sendJson(res, 200, {
        ok: true,
        data: {
          recipient: emailRecipientSetting(store),
          defaultRecipient: DEFAULT_EMAIL_RECIPIENT,
          envRecipient: process.env.EMAIL_TO || null,
          source: stored ? "admin" : process.env.EMAIL_TO ? "env" : "default",
          emailConfigured: emailServiceConfigured()
        }
      });
    }
    if (path === "/email-settings" && method === "PUT") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 16 * 1024);
        const recipient = String(body.recipient || "").trim();
        if (!ADMIN_EMAIL_RE.test(recipient)) return sendJson(res, 400, { ok: false, message: "Adresse e-mail invalide." });
        await updateCatalogueStore((store) => {
          store.settings = store.settings || {};
          store.settings.emailRecipient = recipient;
          return recipient;
        });
        return sendJson(res, 200, { ok: true, data: { recipient } });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }
    if (path === "/email-settings/reset" && method === "POST") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        await updateCatalogueStore((store) => {
          store.settings = store.settings || {};
          store.settings.emailRecipient = DEFAULT_EMAIL_RECIPIENT;
          return DEFAULT_EMAIL_RECIPIENT;
        });
        return sendJson(res, 200, { ok: true, data: { recipient: DEFAULT_EMAIL_RECIPIENT } });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }
    if (path === "/email-settings/test" && method === "POST") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      if (!emailServiceConfigured()) {
        return sendJson(res, 503, { ok: false, message: "L'envoi d'e-mail n'est pas configuré côté serveur : renseignez EMAIL_API_URL/EMAIL_API_KEY/EMAIL_FROM ou SMTP_HOST/SMTP_USER/SMTP_PASS dans le fichier .env (voir env.example)." });
      }
      const recipient = getEmailRecipient();
      try {
        await sendMail({
          subject: "Test de réception – La Ferme Savoyarde",
          text: "Bonjour,\n\nCeci est un e-mail de test envoyé depuis l'espace privé de La Ferme Savoyarde.\n\nDestinataire : " + recipient + "\n\nLa Ferme Savoyarde",
          html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;background:#fff3e3;color:#3f2a1e;border-radius:16px"><h1 style="font-family:Georgia,serif;font-size:22px;color:#661b2a">Test de réception</h1><p>Ceci est un e-mail de test envoyé depuis l\'espace privé de La Ferme Savoyarde.</p><p><strong>Destinataire :</strong> ' + recipient + '</p></div>'
        });
        return sendJson(res, 200, { ok: true, message: "E-mail de test envoyé à " + recipient + "." });
      } catch (error) {
        log.error("[email] test d'envoi échoué :", error.message);
        return sendJson(res, 502, { ok: false, message: "L'e-mail de test n'a pas pu être envoyé : " + error.message });
      }
    }

    /* ------------------------------------------- Localisation (admin) */
    if (path === "/location" && method === "GET") {
      const session = requireAuth(req, res);
      if (!session) return;
      return sendJson(res, 200, { ok: true, data: { location: locationSetting(readCatalogueStore()), defaultLocation: DEFAULT_LOCATION } });
    }
    if (path === "/location" && method === "PUT") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        const latitude = Number(body.latitude);
        const longitude = Number(body.longitude);
        if (!isFinite(latitude) || latitude < -90 || latitude > 90) return sendJson(res, 400, { ok: false, message: "Latitude invalide (entre -90 et 90)." });
        if (!isFinite(longitude) || longitude < -180 || longitude > 180) return sendJson(res, 400, { ok: false, message: "Longitude invalide (entre -180 et 180)." });
        const location = {
          name: textOrNull(body.name, 120) || DEFAULT_LOCATION.name,
          address: textOrNull(body.address, 200) || DEFAULT_LOCATION.address,
          postalCode: textOrNull(body.postalCode, 20) || DEFAULT_LOCATION.postalCode,
          city: textOrNull(body.city, 120) || DEFAULT_LOCATION.city,
          region: textOrNull(body.region, 120) || DEFAULT_LOCATION.region,
          country: textOrNull(body.country, 120) || DEFAULT_LOCATION.country,
          latitude,
          longitude
        };
        await updateCatalogueStore((store) => {
          store.settings = store.settings || {};
          store.settings.location = location;
          return location;
        });
        return sendJson(res, 200, { ok: true, data: location });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    /* -------------------------------------- Thèmes saisonniers (admin) */
    if (path === "/themes" && method === "GET") {
      const session = requireAuth(req, res);
      if (!session) return;
      const store = readCatalogueStore();
      const settings = themeSettings(store);
      const today = parisNow().slice(0, 10);
      const active = activeTheme(store, today);
      return sendJson(res, 200, {
        ok: true,
        data: {
          mode: settings.mode, manualThemeId: settings.manualThemeId, today,
          activeId: active ? active.id : null,
          items: settings.items.map((item) => Object.assign({}, item, { status: themeStatus(item, today, active ? active.id : null) })),
          zones: THEME_ZONES, pages: THEME_PAGES, motifs: THEME_MOTIFS, animations: THEME_ANIMATIONS
        }
      });
    }
    if (path === "/themes" && method === "PUT") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        const mode = ["auto", "manual", "disabled"].includes(body.mode) ? body.mode : "auto";
        const saved = await updateCatalogueStore((store) => {
          const current = themeSettings(store);
          const manualThemeId = body.manualThemeId && current.items.some((item) => item.id === body.manualThemeId) ? body.manualThemeId : current.manualThemeId;
          if (mode === "manual") {
            const chosen = current.items.find((item) => item.id === manualThemeId);
            if (!chosen) throw Object.assign(new Error("Choisissez un thème pour le mode manuel."), { status: 400 });
            if (chosen.enabled === false) throw Object.assign(new Error("Ce thème est désactivé : réactivez-le ou choisissez-en un autre."), { status: 400 });
          }
          store.settings = store.settings || {};
          store.settings.themes = { mode, manualThemeId, items: current.items };
          return store.settings.themes;
        });
        return sendJson(res, 200, { ok: true, data: { mode: saved.mode, manualThemeId: saved.manualThemeId } });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }
    if (path === "/themes/items" && method === "POST") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 32 * 1024 * 1024);
        const item = await updateCatalogueStore((store) => {
          const current = themeSettings(store);
          const theme = cleanTheme(body, null);
          let id = "theme-" + slugify(theme.name);
          let n = 2;
          while (current.items.some((entry) => entry.id === id)) id = "theme-" + slugify(theme.name) + "-" + n++;
          theme.id = id;
          theme.custom = true;
          theme.createdAt = new Date().toISOString();
          theme.illustration = saveImage(theme.illustration);
          current.items.push(theme);
          store.settings = store.settings || {};
          store.settings.themes = Object.assign({}, current, { items: current.items });
          return theme;
        });
        return sendJson(res, 201, { ok: true, data: item });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }
    const themeItemMatch = path.match(/^\/themes\/items\/([^/]+)$/);
    if (themeItemMatch && (method === "PUT" || method === "DELETE")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const id = decodeURIComponent(themeItemMatch[1]);
        if (method === "DELETE") {
          const removed = await updateCatalogueStore((store) => {
            const current = themeSettings(store);
            const index = current.items.findIndex((item) => item.id === id);
            if (index === -1) throw Object.assign(new Error("Thème introuvable."), { status: 404 });
            if (!current.items[index].custom) throw Object.assign(new Error("Un thème fourni ne peut pas être supprimé ; désactivez-le."), { status: 400 });
            const removed = current.items.splice(index, 1)[0];
            store.settings.themes = Object.assign({}, current, { items: current.items, manualThemeId: current.manualThemeId === id ? null : current.manualThemeId });
            return removed;
          });
          return sendJson(res, 200, { ok: true, data: removed });
        }
        const body = await readJson(req, 32 * 1024 * 1024);
        const item = await updateCatalogueStore((store) => {
          const current = themeSettings(store);
          const index = current.items.findIndex((entry) => entry.id === id);
          if (index === -1) throw Object.assign(new Error("Thème introuvable."), { status: 404 });
          const theme = cleanTheme(body, current.items[index]);
          theme.id = id;
          theme.illustration = saveImage(theme.illustration);
          current.items[index] = theme;
          store.settings.themes = Object.assign({}, current, { items: current.items });
          return theme;
        });
        return sendJson(res, 200, { ok: true, data: item });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }
    if (path === "/themes/active" && method === "GET") {
      const session = requireAuth(req, res);
      if (!session) return;
      const today = parisNow().slice(0, 10);
      const requested = url.searchParams.get("date");
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(requested || "")) ? requested : today;
      const store = readCatalogueStore();
      const active = activeTheme(store, date);
      const matches = themeSettings(store).items.filter((item) => themeMatches(item, date)).sort((a, b) => (Number(b.priority) || 0) - (Number(a.priority) || 0) || (b.kind === "event" ? 1 : 0) - (a.kind === "event" ? 1 : 0) || String(a.name).localeCompare(String(b.name), "fr"));
      return sendJson(res, 200, { ok: true, data: { date, active: active ? publicThemePayload(active) : null, matches: matches.map((item) => ({ id: item.id, name: item.name, priority: item.priority, kind: item.kind })) } });
    }

    /* ------------------------------------------------------ Marchés (admin) */
    if (path === "/markets/settings" && method === "PUT") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        const store = readMarketStore();
        if (Object.prototype.hasOwnProperty.call(body, "fallbackMessage")) {
          store.settings.fallbackMessage = String(body.fallbackMessage || "").trim().slice(0, 280);
        }
        if (Object.prototype.hasOwnProperty.call(body, "signTitle")) {
          store.settings.signTitle = String(body.signTitle || "").trim().slice(0, 80) || DEFAULT_MARKET_SETTINGS.signTitle;
        }
        await writeMarketStore(store);
        return sendJson(res, 200, { ok: true, data: store.settings });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    if (path === "/markets" && (method === "GET" || method === "POST")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (method === "GET") {
        const store = readMarketStore();
        const now = parisNow();
        return sendJson(res, 200, {
          ok: true,
          data: {
            markets: store.markets.map((market) => Object.assign({}, market, { isPast: isMarketPast(market, now) })),
            settings: store.settings,
            updatedAt: store.updatedAt
          }
        });
      }
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req);
        const store = readMarketStore();
        const market = cleanMarket(body, null);
        market.id = uniqueMarketId(store.markets, market.name, market.date);
        market.image = saveImage(market.image);
        market.createdAt = new Date().toISOString();
        store.markets.push(market);
        await writeMarketStore(store);
        return sendJson(res, 201, { ok: true, data: market });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    const marketMatch = path.match(/^\/markets\/([^/]+)(\/status)?$/);
    if (marketMatch && (method === "PUT" || method === "PATCH" || method === "DELETE")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const id = decodeURIComponent(marketMatch[1]);
        const store = readMarketStore();
        const index = store.markets.findIndex((market) => market.id === id);
        if (index === -1) return sendJson(res, 404, { ok: false, message: "Marché introuvable." });

        if (method === "DELETE") {
          const [removed] = store.markets.splice(index, 1);
          await writeMarketStore(store);
          return sendJson(res, 200, { ok: true, data: removed });
        }

        const body = await readJson(req);
        if (marketMatch[2]) {
          if (!MARKET_STATUSES.includes(body.status)) return sendJson(res, 400, { ok: false, message: "Statut de marché invalide." });
          store.markets[index] = Object.assign({}, store.markets[index], { status: body.status, updatedAt: new Date().toISOString() });
        } else {
          const updated = cleanMarket(body, store.markets[index]);
          updated.image = saveImage(updated.image);
          store.markets[index] = updated;
        }
        await writeMarketStore(store);
        return sendJson(res, 200, { ok: true, data: store.markets[index] });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    /* ------------------------------------------------- Bibliothèque de prompts (miniatures Gemini) */
/* Le studio de miniatures est manuel : le prompt est copié dans Gemini par
   Vanessa, qui joint elle-même les images nécessaires. La bibliothèque est
   centralisée dans les réglages du catalogue. */
const GEMINI_PROMPT_DEFAULT = "Crée une photographie publicitaire professionnelle carrée d'un pot de confiture artisanale {produit}. Utilise la photographie du vrai pot fournie en référence. Préserve intégralement son apparence, son couvercle, son tissu, son étiquette et ses proportions. Place le pot au centre de la composition, avec les fruits frais correspondant réellement à cette variété disposés naturellement autour : {fruits}. Direction artistique strictement identique à la collection La Ferme Savoyarde : fond rouge frambois profond avec un léger dégradé vers le bordeaux, éclairage studio professionnel, ombres naturelles, reflets réalistes, photographie culinaire premium. Les fruits doivent être réalistes, frais, reconnaissables et fidèles au parfum du produit. Conserver exactement le même fond, le même cadrage, la même perspective, la même lumière et la même composition que les autres miniatures de la collection. Ne pas ajouter de texte publicitaire, de logo artificiel, de prix ou de mentions inventées. Format carré 1:1, haute définition.";
function geminiDefaultPromptModels() {
  return [{ id: "main", label: "Modèle principal", text: GEMINI_PROMPT_DEFAULT }];
}
function readGeminiPromptModels(store) {
  const raw = store && store.settings && store.settings.geminiPrompts;
  const models = (Array.isArray(raw) ? raw : []).filter((m) => m && typeof m === "object" && typeof m.id === "string" && typeof m.text === "string" && m.text.trim());
  if (!models.some((m) => m.id === "main")) models.push({ id: "main", label: "Modèle principal", text: GEMINI_PROMPT_DEFAULT });
  return models;
}

/* ------------------------------------------------- Catalogue du site */
    if (path === "/products" && (method === "GET" || method === "POST")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (method === "GET") return sendJson(res, 200, { ok: true, data: readCatalogue() });
      if (!requireCsrf(req, res, session)) return;
      try {
        /* Photo principale + galerie : les data URLs peuvent être volumineuses. */
        const body = await readJson(req, 32 * 1024 * 1024);
        const product = await updateCatalogueStore((store) => {
          const product = cleanProduct(body, null);
          product.id = uniqueId(store.products, product.name);
          product.slug = product.id;
          product.createdAt = new Date().toISOString();
          ensureUniqueReference(store.products, product, null);
          validateProductSections(product, store.sections);
          const images = saveProductImages(product.image, product.gallery || []);
          product.image = images.image;
          product.gallery = images.gallery;
          store.products.push(product);
          return product;
        });
        return sendJson(res, 201, { ok: true, data: product });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }
    /* ------------------------------------------ Prix en masse (catalogue) */
    if (path === "/products/bulk-price" && method === "POST") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        const mode = String(body.mode || "");
        const amount = Number(body.amount);
        const roundHalf = body.roundHalf === true;
        const scope = body.scope === "published" ? "published" : "all-active";
        if (!["add", "percent", "set"].includes(mode)) return sendJson(res, 400, { ok: false, message: "Mode de modification invalide." });
        if (!isFinite(amount)) return sendJson(res, 400, { ok: false, message: "Montant invalide." });
        if (mode === "percent" && (amount <= -100 || amount > 1000)) return sendJson(res, 400, { ok: false, message: "Pourcentage invalide (entre -99 % et +1000 %)." });
        if (mode === "set" && (amount < 0 || amount > 10000)) return sendJson(res, 400, { ok: false, message: "Prix invalide." });
        if (mode === "add" && (amount < -1000 || amount > 1000)) return sendJson(res, 400, { ok: false, message: "Montant en euros invalide." });
        const result = await updateCatalogueStore((store) => {
          let updated = 0;
          let skipped = 0;
          const examples = [];
          const now = new Date().toISOString();
          store.products.forEach((product) => {
            const inScope = scope === "published"
              ? (product.status === "published" && product.published !== false)
              : product.status !== "archived";
            if (!inScope) return;
            if (typeof product.price !== "number" || !isFinite(product.price)) { skipped++; return; }
            let next = mode === "add" ? product.price + amount : mode === "percent" ? product.price * (1 + amount / 100) : amount;
            next = roundHalf ? Math.round(next * 2) / 2 : Math.round(next * 100) / 100;
            if (!isFinite(next) || next < 0) { skipped++; return; }
            const oldPrice = product.price;
            product.price = Number(next.toFixed(2));
            product.updatedAt = now;
            updated++;
            if (examples.length < 6) examples.push({ id: product.id, name: product.name, oldPrice, newPrice: product.price });
          });
          return { updated, skipped, examples, mode, amount, roundHalf, scope };
        });
        return sendJson(res, 200, { ok: true, data: result });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }
        /* ------------------------------------------------- Bibliothèque de prompts (miniatures) */
    if (path === "/gemini/prompts" && method === "GET") {
      const session = requireAuth(req, res);
      if (!session) return;
      return sendJson(res, 200, { ok: true, data: { models: readGeminiPromptModels(readCatalogueStore()) } });
    }
    if (path === "/gemini/prompts" && method === "PUT") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        const id = String(body.id || "");
        const text = String(body.text || "").trim();
        if (!id) return sendJson(res, 400, { ok: false, message: "Identifiant du modèle requis." });
        if (text.length < 10) return sendJson(res, 400, { ok: false, message: "Le prompt doit contenir au moins 10 caractères." });
        const models = await updateCatalogueStore((store) => {
          const list = readGeminiPromptModels(store);
          const target = list.find((m) => m.id === id);
          if (!target) throw Object.assign(new Error("Modèle inconnu."), { status: 404 });
          target.text = text;
          return list;
        });
        return sendJson(res, 200, { ok: true, data: { models } });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }
    if (path === "/gemini/prompts/reset" && method === "POST") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const models = await updateCatalogueStore((store) => {
          store.settings = store.settings || {};
          store.settings.geminiPrompts = geminiDefaultPromptModels();
          return store.settings.geminiPrompts;
        });
        return sendJson(res, 200, { ok: true, data: { models } });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }
    if (path === "/gemini/prompts/add" && method === "POST") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        const id = String(body.id || "");
        const label = String(body.label || "").trim();
        const text = String(body.text || "").trim();
        if (!/^[a-z0-9-]{1,40}$/.test(id)) return sendJson(res, 400, { ok: false, message: "Identifiant de modèle invalide (minuscules, chiffres et tirets)." });
        if (text.length < 10) return sendJson(res, 400, { ok: false, message: "Le prompt doit contenir au moins 10 caractères." });
        const models = await updateCatalogueStore((store) => {
          const list = readGeminiPromptModels(store);
          if (list.some((m) => m.id === id)) throw Object.assign(new Error("Ce modèle existe déjà."), { status: 400 });
          list.push({ id: id, label: label || id, text: text });
          store.settings = store.settings || {};
          store.settings.geminiPrompts = list;
          return list;
        });
        return sendJson(res, 200, { ok: true, data: { models } });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }
    if (path === "/gemini/config" && method === "GET") {
      const session = requireAuth(req, res);
      if (!session) return;
      const store = readCatalogueStore();
      const referenceImage = (store.products || []).find((p) => p && typeof p.image === "string" && p.image) || null;
      return sendJson(res, 200, { ok: true, data: { referenceImage: referenceImage ? referenceImage.image : null } });
    }
const productMatch = path.match(/^\/products\/([^/]+)(\/status)?$/);
    if (productMatch && (method === "PUT" || method === "PATCH")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const id = decodeURIComponent(productMatch[1]);
        const body = await readJson(req, 32 * 1024 * 1024);
        if (productMatch[2] && !["draft", "published", "archived"].includes(body.status)) {
          return sendJson(res, 400, { ok: false, message: "Statut invalide." });
        }
        const updated = await updateCatalogueStore((store) => {
          const index = store.products.findIndex((p) => p.id === id);
          if (index === -1) throw Object.assign(new Error("Produit introuvable dans le catalogue."), { status: 404 });
          if (productMatch[2]) {
            store.products[index] = Object.assign({}, store.products[index], { status: body.status, published: body.status === "published", updatedAt: new Date().toISOString() });
          } else {
            const product = cleanProduct(body, store.products[index]);
            validateProductSections(product, store.sections);
            const images = saveProductImages(product.image, product.gallery || []);
            product.image = images.image;
            product.gallery = images.gallery;
            ensureUniqueReference(store.products, product, store.products[index].id);
            store.products[index] = product;
          }
          return store.products[index];
        });
        return sendJson(res, 200, { ok: true, data: updated });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    /* ------------------------------------------------------ Avis clients */
    if (path === "/reviews" && method === "GET") {
      const session = requireAuth(req, res);
      if (!session) return;
      const reviews = readCatalogueStore().reviews
        .slice()
        .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      const counts = REVIEW_STATUSES.reduce((acc, status) => Object.assign(acc, { [status]: reviews.filter((review) => review.status === status).length }), {});
      return sendJson(res, 200, { ok: true, data: { reviews, counts } });
    }
    const reviewMatch = path.match(/^\/reviews\/([^/]+)\/status$/);
    if (reviewMatch && method === "PATCH") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        const review = await updateReviewStatus(decodeURIComponent(reviewMatch[1]), body.status, session.email);
        return sendJson(res, 200, { ok: true, data: review });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    /* -------------------------------------------------------- Actualités */
    if (path === "/posts" && (method === "GET" || method === "POST")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (method === "GET") {
        const store = readCatalogueStore();
        const now = Date.now();
        const posts = sortPostsDesc(store.posts).map((post) => Object.assign({}, post, {
          live: postIsLive(post, now),
          publishedAtLocal: isoToParisLocal(post.publishedAt)
        }));
        const counts = POST_STATUSES.reduce((acc, status) => Object.assign(acc, { [status]: posts.filter((post) => post.status === status).length }), {});
        const categories = Array.from(new Set(posts.map((post) => post.category).filter(Boolean)));
        return sendJson(res, 200, { ok: true, data: { posts, counts, categories } });
      }
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 32 * 1024 * 1024);
        const post = await updateCatalogueStore((store) => {
          const post = cleanPost(body, null);
          post.id = uniquePostId(store.posts, post.title);
          post.slug = uniquePostSlug(store.posts, post.title, post.id);
          post.createdAt = new Date().toISOString();
          materializePostImages(post);
          store.posts.push(post);
          return post;
        });
        return sendJson(res, 201, { ok: true, data: post });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    const postMatch = path.match(/^\/posts\/([^/]+)(\/status)?$/);
    if (postMatch && (method === "PUT" || method === "PATCH" || method === "DELETE")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const id = decodeURIComponent(postMatch[1]);
        if (method === "DELETE") {
          const removed = await updateCatalogueStore((store) => {
            const index = store.posts.findIndex((post) => post.id === id);
            if (index === -1) throw Object.assign(new Error("Actualité introuvable."), { status: 404 });
            return store.posts.splice(index, 1)[0];
          });
          return sendJson(res, 200, { ok: true, data: removed });
        }

        const body = await readJson(req, 32 * 1024 * 1024);
        if (postMatch[2]) {
          const status = body.status;
          if (!POST_STATUSES.includes(status)) return sendJson(res, 400, { ok: false, message: "Statut d'actualité invalide." });
          const updated = await updateCatalogueStore((store) => {
            const post = store.posts.find((item) => item.id === id);
            if (!post) throw Object.assign(new Error("Actualité introuvable."), { status: 404 });
            const patch = { status, updatedAt: new Date().toISOString() };
            if (status === "published") {
              const at = parisLocalToIso(body.publishedAt) || new Date().toISOString();
              patch.publishedAt = at;
              if (Date.parse(at) > Date.now() + 60000) patch.status = "scheduled";
            }
            if (status === "scheduled") {
              const at = parisLocalToIso(body.publishedAt) || post.publishedAt;
              if (!at || Date.parse(at) <= Date.now()) throw Object.assign(new Error("Choisissez une date de programmation future."), { status: 400 });
              patch.publishedAt = at;
            }
            Object.assign(post, patch);
            return post;
          });
          return sendJson(res, 200, { ok: true, data: updated });
        }

        const updated = await updateCatalogueStore((store) => {
          const index = store.posts.findIndex((post) => post.id === id);
          if (index === -1) throw Object.assign(new Error("Actualité introuvable."), { status: 404 });
          const post = cleanPost(body, store.posts[index]);
          if (!post.slug) post.slug = uniquePostSlug(store.posts, post.title, post.id);
          materializePostImages(post);
          store.posts[index] = post;
          return post;
        });
        return sendJson(res, 200, { ok: true, data: updated });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    /* ------------------------------------------- Événements (admin) */
    if (path === "/events" && (method === "GET" || method === "POST")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (method === "GET") {
        const now = parisNow();
        const events = readCatalogueStore().events.slice()
          .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
          .map((event) => Object.assign({}, event, { isPast: isEventPast(event, now), state: eventState(event, now) }));
        return sendJson(res, 200, { ok: true, data: { events } });
      }
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 32 * 1024 * 1024);
        const event = await updateCatalogueStore((store) => {
          const event = cleanEvent(body, null);
          event.id = uniqueContentId(store.events, "evenement", event.title);
          event.slug = uniqueContentSlug(store.events, event.title, event.id);
          event.createdAt = new Date().toISOString();
          materializeContentImages(event);
          store.events.push(event);
          return event;
        });
        return sendJson(res, 201, { ok: true, data: event });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    const eventMatch = path.match(/^\/events\/([^/]+)(\/status)?$/);
    if (eventMatch && (method === "PUT" || method === "PATCH" || method === "DELETE")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const id = decodeURIComponent(eventMatch[1]);
        if (method === "DELETE") {
          const removed = await updateCatalogueStore((store) => {
            const index = store.events.findIndex((event) => event.id === id);
            if (index === -1) throw Object.assign(new Error("Événement introuvable."), { status: 404 });
            return store.events.splice(index, 1)[0];
          });
          return sendJson(res, 200, { ok: true, data: removed });
        }
        const body = await readJson(req, 32 * 1024 * 1024);
        if (eventMatch[2]) {
          if (!EVENT_STATUSES.includes(body.status)) return sendJson(res, 400, { ok: false, message: "Statut d'événement invalide." });
          const updated = await updateCatalogueStore((store) => {
            const event = store.events.find((item) => item.id === id);
            if (!event) throw Object.assign(new Error("Événement introuvable."), { status: 404 });
            event.status = body.status;
            event.updatedAt = new Date().toISOString();
            return event;
          });
          return sendJson(res, 200, { ok: true, data: updated });
        }
        const updated = await updateCatalogueStore((store) => {
          const index = store.events.findIndex((event) => event.id === id);
          if (index === -1) throw Object.assign(new Error("Événement introuvable."), { status: 404 });
          const event = cleanEvent(body, store.events[index]);
          if (!event.slug) event.slug = uniqueContentSlug(store.events, event.title, event.id);
          materializeContentImages(event);
          store.events[index] = event;
          return event;
        });
        return sendJson(res, 200, { ok: true, data: updated });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    /* ------------------------------------------- Activités (admin) */
    if (path === "/activities" && (method === "GET" || method === "POST")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (method === "GET") {
        const activities = readCatalogueStore().activities.slice()
          .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "fr"));
        return sendJson(res, 200, { ok: true, data: { activities } });
      }
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 32 * 1024 * 1024);
        const activity = await updateCatalogueStore((store) => {
          const activity = cleanActivity(body, null);
          activity.id = uniqueContentId(store.activities, "activite", activity.name);
          activity.slug = uniqueContentSlug(store.activities, activity.name, activity.id);
          activity.createdAt = new Date().toISOString();
          materializeContentImages(activity);
          store.activities.push(activity);
          return activity;
        });
        return sendJson(res, 201, { ok: true, data: activity });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    const activityMatch = path.match(/^\/activities\/([^/]+)(\/status)?$/);
    if (activityMatch && (method === "PUT" || method === "PATCH" || method === "DELETE")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const id = decodeURIComponent(activityMatch[1]);
        if (method === "DELETE") {
          const removed = await updateCatalogueStore((store) => {
            const index = store.activities.findIndex((activity) => activity.id === id);
            if (index === -1) throw Object.assign(new Error("Activité introuvable."), { status: 404 });
            return store.activities.splice(index, 1)[0];
          });
          return sendJson(res, 200, { ok: true, data: removed });
        }
        const body = await readJson(req, 32 * 1024 * 1024);
        if (activityMatch[2]) {
          if (!EVENT_STATUSES.includes(body.status)) return sendJson(res, 400, { ok: false, message: "Statut d'activité invalide." });
          const updated = await updateCatalogueStore((store) => {
            const activity = store.activities.find((item) => item.id === id);
            if (!activity) throw Object.assign(new Error("Activité introuvable."), { status: 404 });
            activity.status = body.status;
            activity.updatedAt = new Date().toISOString();
            return activity;
          });
          return sendJson(res, 200, { ok: true, data: updated });
        }
        const updated = await updateCatalogueStore((store) => {
          const index = store.activities.findIndex((activity) => activity.id === id);
          if (index === -1) throw Object.assign(new Error("Activité introuvable."), { status: 404 });
          const activity = cleanActivity(body, store.activities[index]);
          if (!activity.slug) activity.slug = uniqueContentSlug(store.activities, activity.name, activity.id);
          materializeContentImages(activity);
          store.activities[index] = activity;
          return activity;
        });
        return sendJson(res, 200, { ok: true, data: updated });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    /* -------------------------------------------------- Partenaires (admin) */
    if (path === "/partners" && (method === "GET" || method === "POST")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (method === "GET") {
        const partners = readCatalogueStore().partners.slice()
          .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.name || "").localeCompare(String(b.name || ""), "fr"));
        return sendJson(res, 200, { ok: true, data: { partners } });
      }
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 32 * 1024 * 1024);
        const partner = await updateCatalogueStore((store) => {
          const partner = cleanPartner(body, null);
          partner.id = uniqueContentId(store.partners, "partenaire", partner.name);
          if (!partner.slug) partner.slug = uniqueContentSlug(store.partners, partner.name, partner.id);
          else if (store.partners.some((item) => item.id !== partner.id && (item.slug || item.id) === partner.slug)) {
            throw Object.assign(new Error("Ce slug est déjà utilisé par un autre partenaire."), { status: 400 });
          }
          partner.createdAt = new Date().toISOString();
          partner.image = saveImage(partner.image);
          partner.gallery = (partner.gallery || []).map(saveImage).filter(Boolean);
          store.partners.push(partner);
          return partner;
        });
        return sendJson(res, 201, { ok: true, data: partner });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    const partnerMatch = path.match(/^\/partners\/([^/]+)(\/status)?$/);
    if (partnerMatch && (method === "PUT" || method === "PATCH" || method === "DELETE")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const id = decodeURIComponent(partnerMatch[1]);
        if (method === "DELETE") {
          const removed = await updateCatalogueStore((store) => {
            const index = store.partners.findIndex((partner) => partner.id === id);
            if (index === -1) throw Object.assign(new Error("Partenaire introuvable."), { status: 404 });
            return store.partners.splice(index, 1)[0];
          });
          return sendJson(res, 200, { ok: true, data: removed });
        }
        const body = await readJson(req, 32 * 1024 * 1024);
        if (partnerMatch[2]) {
          if (!EVENT_STATUSES.includes(body.status)) return sendJson(res, 400, { ok: false, message: "Statut de partenaire invalide." });
          const updated = await updateCatalogueStore((store) => {
            const partner = store.partners.find((item) => item.id === id);
            if (!partner) throw Object.assign(new Error("Partenaire introuvable."), { status: 404 });
            partner.status = body.status;
            partner.updatedAt = new Date().toISOString();
            return partner;
          });
          return sendJson(res, 200, { ok: true, data: updated });
        }
        const updated = await updateCatalogueStore((store) => {
          const index = store.partners.findIndex((partner) => partner.id === id);
          if (index === -1) throw Object.assign(new Error("Partenaire introuvable."), { status: 404 });
          const partner = cleanPartner(body, store.partners[index]);
          if (!partner.slug) partner.slug = store.partners[index].slug || uniqueContentSlug(store.partners, partner.name, partner.id);
          else if (store.partners.some((item) => item.id !== partner.id && (item.slug || item.id) === partner.slug)) {
            throw Object.assign(new Error("Ce slug est déjà utilisé par un autre partenaire."), { status: 400 });
          }
          partner.image = saveImage(partner.image);
          partner.gallery = (partner.gallery || []).map(saveImage).filter(Boolean);
          store.partners[index] = partner;
          return partner;
        });
        return sendJson(res, 200, { ok: true, data: updated });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    /* ------------------------------------------- Rubriques (admin) */
    if (path === "/sections" && (method === "GET" || method === "POST")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (method === "GET") {
        const store = readCatalogueStore();
        const sections = sortedSections(store.sections).map((section) => Object.assign({}, section, {
          productCount: store.products.filter((product) => Array.isArray(product.sectionIds) && product.sectionIds.includes(section.id)).length,
          publishedCount: store.products.filter((product) => isPublic(product) && Array.isArray(product.sectionIds) && product.sectionIds.includes(section.id)).length
        }));
        return sendJson(res, 200, { ok: true, data: { sections } });
      }
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        const section = await updateCatalogueStore((store) => {
          const section = cleanSection(body, null);
          let id = slugify(section.name);
          let n = 2;
          while (store.sections.some((item) => item.id === id)) id = slugify(section.name) + "-" + n++;
          section.id = id;
          section.automatic = false;
          section.createdAt = new Date().toISOString();
          store.sections.push(section);
          return section;
        });
        return sendJson(res, 201, { ok: true, data: section });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    const sectionMatch = path.match(/^\/sections\/([^/]+)(\/status)?$/);
    if (sectionMatch && (method === "PUT" || method === "PATCH" || method === "DELETE")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const id = decodeURIComponent(sectionMatch[1]);
        if (method === "DELETE") {
          const removed = await updateCatalogueStore((store) => {
            const index = store.sections.findIndex((section) => section.id === id);
            if (index === -1) throw Object.assign(new Error("Rubrique introuvable."), { status: 404 });
            if (isAutomaticSection(store.sections[index])) throw Object.assign(new Error("La rubrique automatique « Toutes les confitures » ne peut pas être supprimée."), { status: 400 });
            const used = store.products.filter((product) => Array.isArray(product.sectionIds) && product.sectionIds.includes(id)).length;
            if (used) throw Object.assign(new Error("Cette rubrique est encore associée à " + used + " produit(s). Réaffectez-les avant de la supprimer."), { status: 409 });
            return store.sections.splice(index, 1)[0];
          });
          return sendJson(res, 200, { ok: true, data: removed });
        }
        const body = await readJson(req, 64 * 1024);
        const updated = await updateCatalogueStore((store) => {
          const section = store.sections.find((item) => item.id === id);
          if (!section) throw Object.assign(new Error("Rubrique introuvable."), { status: 404 });
          if (isAutomaticSection(section)) throw Object.assign(new Error("La rubrique automatique « Toutes les confitures » ne peut pas être modifiée ni désactivée."), { status: 400 });
          if (sectionMatch[2]) {
            if (typeof body.active !== "boolean") throw Object.assign(new Error("Statut d'activation invalide."), { status: 400 });
            section.active = body.active;
            section.updatedAt = new Date().toISOString();
          } else {
            Object.assign(section, cleanSection(body, section));
          }
          return section;
        });
        return sendJson(res, 200, { ok: true, data: updated });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    /* --------------------------------------- Bandeau publicitaire (admin) */
    if (path === "/ticker" && method === "GET") {
      const session = requireAuth(req, res);
      if (!session) return;
      const store = readCatalogueStore();
      const settings = tickerSetting(store);
      const today = tickerToday();
      const announcements = settings.announcements.slice()
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.createdAt || "").localeCompare(String(b.createdAt || "")))
        .map((announcement) => Object.assign({}, announcement, {
          state: announcement.active === false ? "inactive" : announcement.startDate && announcement.startDate > today ? "scheduled" : announcement.endDate && announcement.endDate < today ? "expired" : "active"
        }));
      const fullGroups = tickerAutoGroups(store, true);
      const content = [];
      Object.keys(fullGroups).forEach((category) => fullGroups[category].forEach((item) => content.push({
        id: item.id, category: category, title: item.title,
        meta: [item.subtitle, item.detail].filter(Boolean).join(" · "),
        image: item.image || null
      })));
      return sendJson(res, 200, {
        ok: true,
        data: {
          settings: { enabled: settings.enabled, mode: settings.mode, categories: settings.categories, max: settings.max, perCategory: settings.perCategory, speed: settings.speed, priority: settings.priority, autoNewSticker: settings.autoNewSticker, selected: settings.selected },
          announcements,
          preview: buildTickerAnnouncements(store),
          content,
          stickers: STICKERS,
          title: readMarketStore().settings.signTitle || "",
          today
        }
      });
    }

    if (path === "/ticker/settings" && method === "PUT") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        const has = (key) => Object.prototype.hasOwnProperty.call(body, key);
        const saved = await updateCatalogueStore((store) => {
          const current = tickerSetting(store);
          const mode = has("mode") && ["auto", "manual", "mixed", "selection"].includes(body.mode) ? body.mode : current.mode;
          const categories = has("categories") && Array.isArray(body.categories)
            ? body.categories.filter((category) => TICKER_CATEGORIES.includes(category))
            : current.categories;
          let priority = has("priority") && Array.isArray(body.priority)
            ? body.priority.filter((category) => TICKER_CATEGORIES.includes(category))
            : current.priority.slice();
          priority = priority.concat(TICKER_CATEGORIES.filter((category) => !priority.includes(category)));
          store.settings = store.settings || {};
          store.settings.ticker = Object.assign({}, current, {
            enabled: has("enabled") ? body.enabled !== false : current.enabled,
            mode,
            categories,
            max: has("max") ? (numberOrNull(body.max, 1, 20) || current.max) : current.max,
            perCategory: has("perCategory") ? (numberOrNull(body.perCategory, 1, 10) || current.perCategory) : current.perCategory,
            speed: has("speed") ? (numberOrNull(body.speed, 20, 120) || current.speed) : current.speed,
            priority,
            autoNewSticker: has("autoNewSticker") ? body.autoNewSticker !== false : current.autoNewSticker,
            selected: has("selected") && Array.isArray(body.selected)
              ? body.selected.filter((item) => typeof item === "string").slice(0, 100)
              : current.selected
          });
          return store.settings.ticker;
        });
        return sendJson(res, 200, { ok: true, data: saved });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    if (path === "/ticker/announcements/order" && method === "PUT") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        if (!Array.isArray(body.ids)) return sendJson(res, 400, { ok: false, message: "Ordre invalide." });
        const ordered = await updateCatalogueStore((store) => {
          const current = tickerSetting(store);
          const byId = new Map(current.announcements.map((announcement) => [announcement.id, announcement]));
          const next = [];
          body.ids.forEach((id) => { if (byId.has(id)) { next.push(byId.get(id)); byId.delete(id); } });
          byId.forEach((announcement) => next.push(announcement));
          next.forEach((announcement, index) => { announcement.order = (index + 1) * 10; });
          store.settings = store.settings || {};
          store.settings.ticker = Object.assign({}, current, { announcements: next });
          return next;
        });
        return sendJson(res, 200, { ok: true, data: ordered });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    if (path === "/ticker/announcements" && method === "POST") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 32 * 1024 * 1024);
        const announcement = await updateCatalogueStore((store) => {
          const current = tickerSetting(store);
          const announcement = cleanTickerAnnouncement(body, null);
          let id = "annonce-" + slugify(announcement.title);
          let n = 2;
          while (current.announcements.some((item) => item.id === id)) id = "annonce-" + slugify(announcement.title) + "-" + n++;
          announcement.id = id;
          announcement.order = announcement.order || (current.announcements.length + 1) * 10;
          announcement.createdAt = new Date().toISOString();
          announcement.image = saveImage(announcement.image); if (announcement.sticker) announcement.sticker.src = saveSticker(announcement.sticker.src);
          current.announcements.push(announcement);
          store.settings = store.settings || {};
          store.settings.ticker = Object.assign({}, current, { announcements: current.announcements });
          return announcement;
        });
        return sendJson(res, 201, { ok: true, data: announcement });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    const tickerAnnouncementMatch = path.match(/^\/ticker\/announcements\/([^/]+)(\/status|\/duplicate)?$/);
    if (tickerAnnouncementMatch && (method === "PUT" || method === "PATCH" || method === "DELETE" || method === "POST")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const id = decodeURIComponent(tickerAnnouncementMatch[1]);
        const action = tickerAnnouncementMatch[2];
        if (method === "DELETE") {
          const removed = await updateCatalogueStore((store) => {
            const current = tickerSetting(store);
            const index = current.announcements.findIndex((announcement) => announcement.id === id);
            if (index === -1) throw Object.assign(new Error("Annonce introuvable."), { status: 404 });
            const removed = current.announcements.splice(index, 1)[0];
            store.settings.ticker = Object.assign({}, current, { announcements: current.announcements });
            return removed;
          });
          return sendJson(res, 200, { ok: true, data: removed });
        }
        if (action === "/status" && method === "PATCH") {
          const body = await readJson(req, 64 * 1024);
          if (typeof body.active !== "boolean") return sendJson(res, 400, { ok: false, message: "Statut d'annonce invalide." });
          const updated = await updateCatalogueStore((store) => {
            const current = tickerSetting(store);
            const announcement = current.announcements.find((item) => item.id === id);
            if (!announcement) throw Object.assign(new Error("Annonce introuvable."), { status: 404 });
            announcement.active = body.active;
            announcement.updatedAt = new Date().toISOString();
            store.settings.ticker = Object.assign({}, current, { announcements: current.announcements });
            return announcement;
          });
          return sendJson(res, 200, { ok: true, data: updated });
        }
        if (action === "/duplicate" && method === "POST") {
          const duplicated = await updateCatalogueStore((store) => {
            const current = tickerSetting(store);
            const source = current.announcements.find((item) => item.id === id);
            if (!source) throw Object.assign(new Error("Annonce introuvable."), { status: 404 });
            const copy = Object.assign({}, source, {
              id: source.id + "-copie-" + Date.now().toString(36),
              title: source.title + " (copie)",
              order: (Number(source.order) || 0) + 5,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            });
            current.announcements.push(copy);
            store.settings.ticker = Object.assign({}, current, { announcements: current.announcements });
            return copy;
          });
          return sendJson(res, 201, { ok: true, data: duplicated });
        }
        const body = await readJson(req, 32 * 1024 * 1024);
        const updated = await updateCatalogueStore((store) => {
          const current = tickerSetting(store);
          const index = current.announcements.findIndex((announcement) => announcement.id === id);
          if (index === -1) throw Object.assign(new Error("Annonce introuvable."), { status: 404 });
          const announcement = cleanTickerAnnouncement(body, current.announcements[index]);
          announcement.image = saveImage(announcement.image); if (announcement.sticker) announcement.sticker.src = saveSticker(announcement.sticker.src);
          current.announcements[index] = announcement;
          store.settings.ticker = Object.assign({}, current, { announcements: current.announcements });
          return announcement;
        });
        return sendJson(res, 200, { ok: true, data: updated });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    /* --------------------------------------- Assistant virtuel (admin) */
    if (path === "/chatbot" && method === "GET") {
      const session = requireAuth(req, res);
      if (!session) return;
      const settings = chatbotSetting(readCatalogueStore());
      return sendJson(res, 200, {
        ok: true,
        data: {
          settings: {
            enabled: settings.enabled, name: settings.name, welcome: settings.welcome, suggestions: settings.suggestions,
            hours: settings.hours, visitConditions: settings.visitConditions, marketInfo: settings.marketInfo,
            story: settings.story, proInfo: settings.proInfo, retentionDays: settings.retentionDays
          },
          faq: settings.faq,
          unanswered: settings.unanswered.slice().reverse(),
          proRequests: settings.proRequests.slice().reverse()
        }
      });
    }

    if (path === "/chatbot" && method === "PUT") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        const updated = await updateCatalogueStore((store) => {
          const current = chatbotSetting(store);
          const suggestions = Array.isArray(body.suggestions) ? body.suggestions.map((item) => String(item).trim()).filter(Boolean).slice(0, 8) : current.suggestions;
          store.settings = store.settings || {};
          store.settings.chatbot = Object.assign({}, current, {
            enabled: body.enabled !== false,
            name: textOrNull(body.name, 80) || DEFAULT_CHATBOT_SETTINGS.name,
            welcome: textOrNull(body.welcome, 500) || DEFAULT_CHATBOT_SETTINGS.welcome,
            suggestions,
            hours: textOrNull(body.hours, 500) || "",
            visitConditions: textOrNull(body.visitConditions, 1000) || "",
            marketInfo: textOrNull(body.marketInfo, 1000) || "",
            story: textOrNull(body.story, 3000) || "",
            proInfo: textOrNull(body.proInfo, 2000) || "",
            retentionDays: numberOrNull(body.retentionDays, 1, 3650) || 90
          });
          return store.settings.chatbot;
        });
        return sendJson(res, 200, { ok: true, data: updated });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    if (path === "/chatbot/faq" && method === "POST") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        const entry = await updateCatalogueStore((store) => {
          const current = chatbotSetting(store);
          const question = String(body.question || "").trim().slice(0, 300);
          const answer = String(body.answer || "").trim().slice(0, 4000);
          if (question.length < 3 || answer.length < 3) throw Object.assign(new Error("Question et réponse requises."), { status: 400 });
          let id = "faq-" + slugify(question);
          let n = 2;
          while (current.faq.some((item) => item.id === id)) id = "faq-" + slugify(question) + "-" + n++;
          const faq = { id, question, answer, category: textOrNull(body.category, 80), active: body.active !== false, createdAt: new Date().toISOString() };
          current.faq.push(faq);
          store.settings = store.settings || {};
          store.settings.chatbot = Object.assign({}, current);
          return faq;
        });
        return sendJson(res, 201, { ok: true, data: entry });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    const faqMatch = path.match(/^\/chatbot\/faq\/([^/]+)$/);
    if (faqMatch && (method === "PUT" || method === "DELETE")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const id = decodeURIComponent(faqMatch[1]);
        if (method === "DELETE") {
          await updateCatalogueStore((store) => {
            const current = chatbotSetting(store);
            current.faq = current.faq.filter((item) => item.id !== id);
            store.settings.chatbot = Object.assign({}, current);
          });
          return sendJson(res, 200, { ok: true });
        }
        const body = await readJson(req, 64 * 1024);
        const entry = await updateCatalogueStore((store) => {
          const current = chatbotSetting(store);
          const item = current.faq.find((faq) => faq.id === id);
          if (!item) throw Object.assign(new Error("FAQ introuvable."), { status: 404 });
          item.question = String(body.question || item.question).trim().slice(0, 300);
          item.answer = String(body.answer || item.answer).trim().slice(0, 4000);
          item.category = textOrNull(body.category, 80);
          item.active = body.active !== false;
          item.updatedAt = new Date().toISOString();
          store.settings.chatbot = Object.assign({}, current);
          return item;
        });
        return sendJson(res, 200, { ok: true, data: entry });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    const unansweredMatch = path.match(/^\/chatbot\/unanswered\/([^/]+)$/);
    if (unansweredMatch && method === "DELETE") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const id = decodeURIComponent(unansweredMatch[1]);
        await updateCatalogueStore((store) => {
          const current = chatbotSetting(store);
          current.unanswered = current.unanswered.filter((item) => item.id !== id);
          store.settings.chatbot = Object.assign({}, current);
        });
        return sendJson(res, 200, { ok: true });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    if (path === "/chatbot/test" && method === "POST") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 16 * 1024);
        const result = answerChatbot(readCatalogueStore(), String(body.message || ""));
        return sendJson(res, 200, { ok: true, data: result });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    const proRequestMatch = path.match(/^\/chatbot\/pro-requests\/([^/]+)$/);
    if (proRequestMatch && method === "PATCH") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 16 * 1024);
        if (!["new", "treated", "archived"].includes(body.status)) return sendJson(res, 400, { ok: false, message: "Statut invalide." });
        const id = decodeURIComponent(proRequestMatch[1]);
        const updated = await updateCatalogueStore((store) => {
          const current = chatbotSetting(store);
          const item = current.proRequests.find((entry) => entry.id === id);
          if (!item) throw Object.assign(new Error("Demande introuvable."), { status: 404 });
          item.status = body.status;
          item.updatedAt = new Date().toISOString();
          store.settings.chatbot = Object.assign({}, current);
          return item;
        });
        return sendJson(res, 200, { ok: true, data: updated });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    /* ------------------------------------- Emplacements publicitaires (admin) */
    if (path === "/ads" && method === "GET") {
      const session = requireAuth(req, res);
      if (!session) return;
      const store = readCatalogueStore();
      const data = adStore(store);
      const now = Date.now();
      const panels = data.panels.map((panel) => Object.assign({}, panel, {
        usage: data.assignments.filter((assignment) => assignment.panelId === panel.id).length
      }));
      const slots = AD_SLOTS.map((slot) => {
        const assignments = data.assignments.filter((assignment) => assignment.slotId === slot.id).map((assignment) => Object.assign({}, assignment, {
          state: adAssignmentState(assignment, now),
          panelName: (panels.find((panel) => panel.id === assignment.panelId) || {}).name || null
        }));
        const active = activeAdForSlot(store, slot.id, now);
        return Object.assign({}, slot, {
          state: adSlotState(store, slot.id, now),
          active: active ? { assignmentId: active.assignment.id, panelId: active.panel.id, panelName: active.panel.name, endAt: active.assignment.endAt || null } : null,
          assignments
        });
      });
      const assignments = data.assignments.map((assignment) => Object.assign({}, assignment, {
        state: adAssignmentState(assignment, now),
        panelName: (panels.find((panel) => panel.id === assignment.panelId) || {}).name || null,
        slotName: (AD_SLOTS.find((slot) => slot.id === assignment.slotId) || {}).name || assignment.slotId
      })).sort((a, b) => String(b.startAt || "").localeCompare(String(a.startAt || "")));
      return sendJson(res, 200, { ok: true, data: { slots, panels, assignments, formats: AD_FORMATS } });
    }

    if (path === "/ads/panels" && method === "POST") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 32 * 1024 * 1024);
        const panel = await updateCatalogueStore((store) => {
          const panel = cleanAdPanel(body, null);
          panel.id = uniqueContentId(store.adsPanels, "panneau", panel.name);
          panel.createdAt = new Date().toISOString();
          panel.image = saveImage(panel.image);
          store.adsPanels.push(panel);
          return panel;
        });
        return sendJson(res, 201, { ok: true, data: panel });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    const adPanelMatch = path.match(/^\/ads\/panels\/([^/]+)(\/duplicate)?$/);
    if (adPanelMatch && (method === "PUT" || method === "DELETE" || method === "POST")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const id = decodeURIComponent(adPanelMatch[1]);
        if (adPanelMatch[2] && method === "POST") {
          const copy = await updateCatalogueStore((store) => {
            const source = store.adsPanels.find((panel) => panel.id === id);
            if (!source) throw Object.assign(new Error("Panneau introuvable."), { status: 404 });
            const copy = Object.assign({}, source, { id: uniqueContentId(store.adsPanels, "panneau", source.name + " copie"), name: source.name + " (copie)", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
            store.adsPanels.push(copy);
            return copy;
          });
          return sendJson(res, 201, { ok: true, data: copy });
        }
        if (method === "DELETE") {
          const removed = await updateCatalogueStore((store) => {
            const index = store.adsPanels.findIndex((panel) => panel.id === id);
            if (index === -1) throw Object.assign(new Error("Panneau introuvable."), { status: 404 });
            const used = store.adsAssignments.filter((assignment) => assignment.panelId === id).length;
            if (used) throw Object.assign(new Error("Ce panneau est utilisé par " + used + " affectation(s). Retirez-les avant de le supprimer."), { status: 409 });
            return store.adsPanels.splice(index, 1)[0];
          });
          return sendJson(res, 200, { ok: true, data: removed });
        }
        const body = await readJson(req, 32 * 1024 * 1024);
        const panel = await updateCatalogueStore((store) => {
          const index = store.adsPanels.findIndex((item) => item.id === id);
          if (index === -1) throw Object.assign(new Error("Panneau introuvable."), { status: 404 });
          const panel = cleanAdPanel(body, store.adsPanels[index]);
          panel.image = saveImage(panel.image);
          store.adsPanels[index] = panel;
          return panel;
        });
        return sendJson(res, 200, { ok: true, data: panel });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    if (path === "/ads/assignments" && method === "POST") {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const body = await readJson(req, 64 * 1024);
        const assignment = await updateCatalogueStore((store) => {
          const assignment = cleanAdAssignment(body, null, store);
          const overlap = adAssignmentOverlaps(store.adsAssignments, assignment);
          if (overlap) throw Object.assign(new Error("Cet emplacement possède déjà une campagne active sur cette période."), { status: 409 });
          assignment.id = "affectation-" + Date.now().toString(36) + "-" + crypto.randomBytes(2).toString("hex");
          assignment.createdAt = new Date().toISOString();
          store.adsAssignments.push(assignment);
          return assignment;
        });
        return sendJson(res, 201, { ok: true, data: assignment });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    const adAssignmentMatch = path.match(/^\/ads\/assignments\/([^/]+)(\/status)?$/);
    if (adAssignmentMatch && (method === "PUT" || method === "PATCH" || method === "DELETE")) {
      const session = requireAuth(req, res);
      if (!session) return;
      if (!requireCsrf(req, res, session)) return;
      try {
        const id = decodeURIComponent(adAssignmentMatch[1]);
        if (method === "DELETE") {
          const removed = await updateCatalogueStore((store) => {
            const index = store.adsAssignments.findIndex((assignment) => assignment.id === id);
            if (index === -1) throw Object.assign(new Error("Affectation introuvable."), { status: 404 });
            return store.adsAssignments.splice(index, 1)[0];
          });
          return sendJson(res, 200, { ok: true, data: removed });
        }
        const body = await readJson(req, 64 * 1024);
        const updated = await updateCatalogueStore((store) => {
          const index = store.adsAssignments.findIndex((assignment) => assignment.id === id);
          if (index === -1) throw Object.assign(new Error("Affectation introuvable."), { status: 404 });
          if (adAssignmentMatch[2]) {
            if (typeof body.active !== "boolean") throw Object.assign(new Error("Statut invalide."), { status: 400 });
            store.adsAssignments[index].active = body.active;
            store.adsAssignments[index].updatedAt = new Date().toISOString();
          } else {
            const assignment = cleanAdAssignment(body, store.adsAssignments[index], store);
            const overlap = adAssignmentOverlaps(store.adsAssignments, assignment, id);
            if (overlap) throw Object.assign(new Error("Cet emplacement possède déjà une campagne active sur cette période."), { status: 409 });
            store.adsAssignments[index] = assignment;
          }
          return store.adsAssignments[index];
        });
        return sendJson(res, 200, { ok: true, data: updated });
      } catch (error) { return sendJson(res, error.status || 500, { ok: false, message: error.message }); }
    }

    /* -------------------------------------------------------- Demandes ERP */
    if (path === "/requests" && method === "GET") {
      const session = requireAuth(req, res);
      if (!session) return;
      try {
        const data = await erpFetch(req, "GET", ERP_PATHS.requests, null);
        return sendJson(res, 200, { ok: true, data });
      } catch (error) { return sendJson(res, error.status || 502, { ok: false, message: error.message, code: error.code }); }
    }

    return sendJson(res, 404, { ok: false, message: "Route d'administration inconnue." });
  }

  function publicCatalogue(res) {
    const store = readCatalogueStore();
    const products = store.products.filter(isPublic);
    /* Seuls les avis explicitement approuvés par Vanessa sont publics.
       L'e-mail du client n'est jamais exposé. */
    const testimonials = store.reviews
      .filter((review) => review.status === "approved")
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
      .map((review) => ({
        quote: review.comment,
        author: review.name,
        city: review.city || "",
        rating: review.rating,
        date: review.createdAt
      }));
    /* Actualités réellement en ligne : brouillons, programmées à venir et
       archivées ne sortent jamais de l'API publique. */
    const posts = sortPostsDesc(store.posts.filter((post) => postIsLive(post)));
    const sections = sortedSections(store.sections)
      .filter((section) => section.active !== false)
      .map((section) => ({ id: section.id, name: section.name, description: section.description || null, order: section.order || 0, automatic: isAutomaticSection(section) }));
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(JSON.stringify({ products, testimonials, posts, sections, updatedAt: new Date().toISOString() }));
  }

  /* Marchés publics : annulés et archivés exclus, prochain marché calculé
     à chaque requête dans le fuseau Europe/Paris. */
  function publicMarkets(res) {
    const store = readMarketStore();
    const now = parisNow();
    const visible = store.markets
      .filter((market) => market.status !== "cancelled" && market.status !== "archived")
      .map((market) => Object.assign({}, market, { isPast: isMarketPast(market, now) }));
    const upcoming = visible
      .filter((market) => market.status === "scheduled" && !market.isPast)
      .sort((a, b) => marketSortKey(a).localeCompare(marketSortKey(b)));
    const past = visible
      .filter((market) => market.isPast || market.status === "done")
      .sort((a, b) => marketSortKey(b).localeCompare(marketSortKey(a)));
    const payload = {
      ok: true,
      data: {
        next: upcoming[0] || null,
        upcoming,
        past,
        settings: {
          fallbackMessage: store.settings.fallbackMessage || "",
          signTitle: store.settings.signTitle || DEFAULT_MARKET_SETTINGS.signTitle
        },
        timezone: "Europe/Paris",
        generatedAt: new Date().toISOString()
      }
    };
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(JSON.stringify(payload));
  }

  function publicSocial(res) {
    const social = socialSetting(readCatalogueStore());
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(JSON.stringify({ ok: true, data: social }));
  }

  function publicEvents(res) {
    const store = readCatalogueStore();
    const now = parisNow();
    const visible = store.events
      .filter((event) => event.status === "published" || event.status === "archived")
      .map((event) => Object.assign({}, event, { isPast: isEventPast(event, now), state: eventState(event, now) }));
    const upcoming = visible
      .filter((event) => event.status === "published" && !event.isPast)
      .sort((a, b) => String(a.date + "T" + (a.startTime || "00:00")).localeCompare(String(b.date + "T" + (b.startTime || "00:00"))));
    const past = visible
      .filter((event) => event.isPast || event.status === "archived")
      .sort((a, b) => String(b.date + "T" + (b.startTime || "00:00")).localeCompare(String(a.date + "T" + (a.startTime || "00:00"))));
    const activities = store.activities
      .filter((activity) => activity.status === "published")
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "fr"));
    const payload = { ok: true, data: { upcoming, past, activities, timezone: "Europe/Paris", generatedAt: new Date().toISOString() } };
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(JSON.stringify(payload));
  }

  function publicPartners(res) {
    const partners = readCatalogueStore().partners
      .filter((partner) => partner.status === "published")
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.name || "").localeCompare(String(b.name || ""), "fr"));
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(JSON.stringify({ ok: true, data: { partners } }));
  }

  function publicTicker(res) {
    const store = readCatalogueStore();
    const settings = tickerSetting(store);
    const announcements = buildTickerAnnouncements(store);
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(JSON.stringify({
      ok: true,
      data: {
        title: readMarketStore().settings.signTitle || "",
        speed: settings.speed,
        announcements,
        generatedAt: new Date().toISOString()
      }
    }));
  }

  function publicTheme(res, url) {
    const store = readCatalogueStore();
    const preview = url.searchParams.get("preview");
    const today = parisNow().slice(0, 10);
    const item = preview
      ? themeSettings(store).items.find((theme) => theme.id === preview)
      : activeTheme(store, today);
    const payload = item ? publicThemePayload(item) : null;
    if (payload) payload.periodKey = preview ? "preview" : themePeriodKey(item, today);
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(JSON.stringify({ ok: true, data: { theme: payload } }));
  }

  function publicLocation(res) {
    const location = locationSetting(readCatalogueStore());
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(JSON.stringify({ ok: true, data: location }));
  }

  function publicAds(res, url) {
    const slots = String(url.searchParams.get("slots") || "").split(",").map((item) => item.trim()).filter(Boolean).slice(0, 60);
    const data = publicAdsForSlots(readCatalogueStore(), slots);
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(JSON.stringify({ ok: true, data: { slots: data } }));
  }

  return { handle, publicCatalogue, publicMarkets, publicSocial, publicEvents, publicPartners, publicTicker, publicAds, publicLocation, publicTheme, publicChatbot, chat, chatPro, addReview: appendReview, triggerChristmas };
}

module.exports = { createAdmin, ERP_PATHS, getEmailRecipient };
