# La Ferme Savoyarde - site vitrine

Site statique en HTML, CSS et JavaScript pour **La Ferme Savoyarde**, confitures artisanales de Vanessa Châtelain, à Chamousset, en Savoie.

La direction artistique reprend le rythme éditorial du template Framer **Deux** (grands titres, panneaux arrondis, étiquettes en pilule, marquee, photographies généreuses, accordéons, footer à grand logotype) avec une identité, une palette et des contenus propres à La Ferme Savoyarde. Aucun fichier propriétaire du template n'est utilisé : l'implémentation est originale.

## Démarrage

```bash
node serve.js
```

Puis ouvrir <http://localhost:4173>.

Le site fonctionne aussi en ouvrant `index.html` directement, mais un serveur local est recommandé (chemins, polices et éventuelles requêtes API).

## Structure

```
index.html                    Accueil
notre-histoire.html           Histoire et portrait de Vanessa
confitures.html               Catalogue (catégories, produits, filtres)
produit.html                  Fiche produit éditoriale (?slug=...)
ma-demande.html               Sélection + formulaire de demande
ou-trouver-nos-confitures.html Marchés : prochain, à venir, passés, carte
evenements-activites.html     Événements, souvenirs et activités
nos-partenaires.html          Points de vente et partenaires
apercu-bandeau.html           Aperçu réel du bandeau publicitaire (admin)
actualites.html               Actualités &amp; Recettes (journal)
article.html                  Article (?slug=...)
contact.html                  Contact + carte + formulaire d'avis
mentions-legales.html         Mentions légales
politique-confidentialite.html Politique de confidentialité
404.html                      Page introuvable
admin.html                    Espace privé (servi sur /admin)
admin-cli.js                  Comptes administrateurs (CLI serveur)
admin-server.js               API privée, sessions, catalogue, marchés, avis
data/catalogue.json           Contenus du site : catalogue, actualités, avis, événements, activités
data/markets.json             Marchés et message de remplacement du bandeau
serve.js                      Serveur : site statique, API demandes, espace privé
env.example                   Variables d'environnement (ERP, e-mail)

assets/
  admin/admin.css             Styles de l'espace privé
  admin/admin.js              Interface de l'espace privé
  css/fonts.css               Polices locales (Fraunces, Geist, Caveat)
  css/style.css               Styles du site (tokens, composants, responsive)
  css/pages.css               Marchés, fiches produits détaillées, avis en pots
  css/noel.css                Surprise de Noël (overlay, neige, message)
  css/selection.css           Styles du tiroir de demande et du formulaire
  js/config.js                Configuration publique (ERP, contenus)
  js/data.js                  Contenus administrables (produits, articles, FAQ, avis)
  js/jam-visual.js            Illustrations de pots partagés
  js/main.js                  Navigation, menu mobile, révélations, accordéons
  js/selection.js             Sélection persistante, compteur, tiroir « Ma demande »
  js/request.js               Formulaire de demande, envoi et confirmation
  js/markets.js               Bandeau du prochain marché et page des marchés
  js/home-carousel.js         Carrousel éditorial de l'accueil (événements, activités)
  js/events.js                Rendu public des événements et activités
  js/osm-map.js               Carte OpenStreetMap/Leaflet partagée (marchés, partenaires)
  js/partners.js              Section, page et fiches publiques des partenaires
  js/facebook.js              Plugin Facebook officiel après consentement
  js/noel.js                  Surprise de Noël, neige canvas et ciblage navigateur
  js/sound.js                 Sons Web Audio centralisés et préférences visiteur
  js/back-to-top.js           Bouton flottant « Retour en haut » en tache de confiture
  js/chatbot.js               Assistant virtuel public (réponses serveur)
  js/theme.js                 Thèmes saisonniers et décorations SVG légères
  js/catalogue.js             Rendu du journal, FAQ, catalogue, produit, avis, blog
  js/contact.js               Contact, note en pots, avis et préremplissage devis
  fonts/                      Fichiers woff2
  images/                     Photographies (placeholders à remplacer)
  images/stickers/            Stickers PNG transparents du bandeau publicitaire
  favicon.svg
```

## Direction artistique

- **Palette** : crème et ivoire, beige chaud, bordeaux et framboise, vert sauge, brun doux (tokens dans `assets/css/style.css`). Le jaune citron (`--c-lemon`) est un accent ponctuel : pastilles de badges, icônes de boutons, soulignements décoratifs, marqueurs saisonniers et détails de cartes. Il n'est jamais utilisé en grande surface ni avec du texte crème.
- **Typographie** : Fraunces (titres éditoriaux), Geist (texte et étiquettes), Caveat (accents manuscrits).
- **Rythme** : conteneur 1360 px, sections fluides, images plein cadre, cartes arrondies, séparateurs fins.
- **Motif vichy** : damier de nappe de pique-nique défini une seule fois par les variables `--vichy-*` et la classe `.vichy`. Utilisé comme accent sur 4 éléments : le bandeau du prochain marché, un fin ruban au-dessus de « Sélection du moment », un liseré en haut du panneau CTA et un liseré de l'invitation « Votre avis compte ! ». Jamais sous un texte long sans cartouche crème.
- **Mouvement** : apparitions au scroll, survols d'images, marquee, accordéons, parallaxe légère sur les tampons. Tout est désactivé sous `prefers-reduced-motion: reduce`.
- **Coulis de confiture** : au survol ou au focus clavier d'un onglet du menu, une tache bordeaux s'étale puis des gouttes irrégulières s'allongent ; rétraction visqueuse à la sortie. L'onglet actif conserve le coulis. Aucun effet au toucher, `prefers-reduced-motion` respecté. L'ancien pseudo-élément `::before` qui dessinait un trait horizontal arrondi sous les gouttes a été supprimé : le coulis ne repose plus que sur les formes radiales organiques de `::after`. Captures : `docs/captures/menu-jam-hover.png`, `menu-jam-mobile.png`.
- **Responsive** : adaptations dédiées ordinateur / tablette / mobile (menu plein écran, grilles empilées, typographie fluide).

## Gérer les contenus

Les contenus vivants sont servis par `GET /api/catalogue` depuis `data/catalogue.json` : produits, actualités en ligne et avis approuvés. `assets/js/data.js` reste le contenu initial et de secours (produits des fiches de tarifs, actualités historiques, FAQ, catégories) :

- `products` : les 80 pots des fiches de tarifs de La Ferme Savoyarde (tarifs août 2026), avec nom, contenance et prix. Ils servent de contenu initial ; le catalogue vivant est `data/catalogue.json`, servi par `/api/catalogue` et modifiable dans l'espace privé. Les photographies individuelles restent des illustrations d'étiquette tant que de vraies photos ne sont pas importées.
- `posts` : les 3 actualités historiques du journal ont été **migrées dans l'admin** (`data/catalogue.json`, clé `posts`) ; elles restent dans `data.js` comme secours pour l'ouverture directe des fichiers. Les nouvelles actualités se créent dans `/admin` → Actualités.
- `testimonials` : avis clients. **Vide** : aucun faux avis n'est généré.
- `faqs` : questions / réponses.
- `categories` : catégories du catalogue.

Pour brancher l'ERP sans toucher au code des pages, renseigner `CONTENT_API_URL` dans `assets/js/config.js`. L'URL doit renvoyer un JSON de la forme :

```json
{ "products": [], "posts": [], "testimonials": [], "faqs": [], "categories": [] }
```

Les clés absentes conservent les contenus locaux. En cas d'échec, le site continue d'afficher les contenus locaux.

La page **Nos confitures** filtre par type : Fruits jaunes, Fruits rouges, Gelées, Agrumes, Spéciaux, Fête et Coffrets. Un type est déduit de la gamme (`line`) du produit, ou fixé explicitement avec `types` sur un produit (les anciens liens `#saisons` et `#coffrets` restent pris en charge).

### Schéma produit

```js
{
  id: "confiture-fraise",
  slug: "confiture-fraise",
  reference: "LFS-FRAISE-001",       // référence unique (id par défaut)
  name: "Confiture de fraise",
  category: "confitures",           // confitures | saisons | coffrets
  line: "Fruits rouges",
  types: ["fruits-rouges", "fete"], // filtres de la page catalogue (optionnel)
  image: "assets/images/uploads/....jpg",
  gallery: ["assets/images/uploads/....jpg"],
  description: "Description courte",
  longDescription: "Texte éditorial de la fiche",
  ingredients: ["Fraise", "Sucre"],
  allergens: ["Fraise"],            // uniquement si confirmé
  nutrition: {                      // uniquement les valeurs connues, pour 100 g
    energyKcal: 250, sugars: 60
  },
  weight: "250 g",                  // poids net
  unit: "pot",
  price: 6.5,                       // null si prix non publié
  availability: "available",        // available | made_to_order | out_of_stock | unknown
  tastingAdvice: "Sur une tartine.",
  pairingAdvice: "Avec un fromage frais.",
  storageAdvice: "À conserver au frais après ouverture.",
  afterOpeningAdvice: "À consommer dans les trois semaines.",
  status: "published",              // draft | published | archived
  published: true
}
```

Chaque champ facultatif absent n'est pas affiché sur la fiche publique : aucun ingrédient, allergène, prix, poids, valeur nutritionnelle ou conseil n'est inventé. Les images sont importées depuis l'admin (JPEG/PNG/WebP, 2 Mo max) et enregistrées dans `assets/images/uploads/`.

### Rubriques du catalogue

- Chaque produit possède un champ obligatoire `sectionIds` (une ou plusieurs rubriques). Un produit sans rubrique valide est refusé par l'API admin.
- Les rubriques sont stockées dans `data/catalogue.json`, clé `sections` : `{ id, name, description, order, active, automatic }`.
- La rubrique **« Toutes les confitures »** (`automatic: true`) affiche automatiquement tous les produits publiés, sans association manuelle. Elle ne peut être ni modifiée, ni désactivée, ni supprimée.
- Admin : **Mon catalogue → Rubriques** (créer, renommer, décrire, ordonner, activer/désactiver, supprimer). Une rubrique associée à des produits ne peut pas être supprimée : l'admin indique le nombre de produits à réaffecter.
- Les 11 rubriques initiales reprennent les catégories et types existants (`confitures`, `saisons`, `coffrets`, `fruits-jaunes`, `fruits-rouges`, `gelees`, `agrumes`, `speciaux`, `fete`) plus « Autres gourmandises ». Tous les produits existants (83 au moment de la migration) ont été associés sans perte.
- Public : les filtres sont les rubriques actives, dans l'ordre défini, avec un compteur par rubrique et un filtre « Tout voir ». La rubrique automatique affiche tout le catalogue. Un produit multi-rubriques apparaît dans chacune mais une seule fois dans « Tout voir ». Les rubriques désactivées ne sont plus proposées ; les produits restent visibles via leurs autres rubriques.
- API : `GET /api/catalogue` renvoie les rubriques actives et les produits ; l'admin utilise `GET/POST /api/admin/sections`, `PUT/DELETE /api/admin/sections/:id` et `PATCH /api/admin/sections/:id/status` (auth + CSRF).

### Marchés

Les marchés sont administrés dans `/admin` et stockés dans `data/markets.json` :

```js
{
  id: "marche-de-chamousset-2026-01-17",
  name: "Marché de Chamousset",
  date: "2026-01-17",             // date locale
  startTime: "08:00",            // facultatif
  endTime: "13:00",              // facultatif
  address: "Place de l'église",   // facultatif
  postalCode: "73390",
  city: "Chamousset",
  description: "…",
  image: "assets/images/uploads/…jpg",
  status: "scheduled"            // scheduled | cancelled | done | archived
}
```

- `GET /api/markets` calcule à chaque requête le prochain marché dans le fuseau **Europe/Paris** (`Intl.DateTimeFormat`, aucun décalage manuel) : seuls les marchés `scheduled` non passés sont candidats ; annulés et archivés sont exclus du public ; un marché dont l'heure de fin est dépassée passe automatiquement au suivant.
- Les sections « à venir » et « passés » sont dérivées de la même liste ; un marché marqué `done` va dans les passés.
- Le bandeau est un **ticker de cartes d'annonces illustrées** défilant de droite à gauche (Web Animations API, sans dépendance), posé sur une **nappe vichy rouge et blanche** (variables `--vichy-*`, sans image). Chaque carte est un cartouche crème cliquable avec photo, badge, titre, informations et appel à l'action.
- Cartes desktop horizontales (photo à gauche), verticales sur mobile avec grande photo. Types différenciés (marché, produit, actualité, événement, atelier, annonce manuelle) par badge, couleur de liseré et composition, dans une identité commune.
- Chaque carte affiche une image si la source en a réellement une (photo du pot, photo d'actualité, d'événement ou d'activité), sinon une icône de repli. Les annonces manuelles utilisent l'import d'image existant. Dimensions réservées (`320×220`) et `loading="lazy"` pour éviter les sauts et limiter le coût.
- **Stickers PNG** : 8 modèles fournis dans `assets/images/stickers` (NEW!, Nouveauté, Exclusivité, À découvrir, Coup de cœur, Édition limitée, De saison, Best-seller), générés avec une vraie transparence. Sélection par annonce, import PNG personnalisé (transparence réelle vérifiée côté serveur, PNG opaque refusé), position et taille réglables, désactivation. Le sticker « NEW! » est associé automatiquement à un produit marqué « Nouveau » si l'option est activée ; il disparaît quand le produit n'est plus nouveau ou si Vanessa le désactive.
- Les contenus dépubliés, archivés, expirés, non publiés ou non atteints sont exclus. Les produits indisponibles pour de nouvelles demandes ne sont pas annoncés. Les partenaires ne sont pas affichés dans le ticker pour le moment.
- Les annonces sont centralisées par `GET /api/ticker` : prochain marché futur, derniers pots publiés, dernières actualités publiées, prochains événements, ateliers et partenaires. Les contenus dépubliés, archivés, expirés ou programmés non atteints sont exclus. Maximum et vitesse réglables.
- Un **séparateur graphique** (petit pot) distingue chaque annonce. Boucle sans saut (groupes dupliqués et masqués aux lecteurs d'écran), **pause au survol et au focus clavier**, aucun vol de focus. `prefers-reduced-motion` : défilement arrêté et annonces affichées statiquement. Pas d'`aria-live`.
- Le texte d'accroche administrable reste affiché dans un cartouche fixe à gauche du ticker.
- Admin **Bandeau publicitaire** : mode automatique, manuel, mixte ou **sélection individuelle** ; catégories à afficher ; nombre maximum total et **par catégorie** ; ordre de priorité ; vitesse ; activation. La sélection individuelle propose les produits, actualités, événements, activités et marchés réellement publiés (recherche, cases à cocher, ordre, retrait) et n'affiche que les contenus choisis. Les annonces manuelles ont titre, sous-titre, texte complémentaire, catégorie, image, icône, date, horaires, lieu, info produit, libellé de bouton, lien interne/externe, cible, dates de début/fin, activation et ordre. Gestion par ajout, modification, suppression, duplication, activation, **glisser-déposer** (et flèches accessibles) et **aperçu réel desktop + mobile** via `apercu-bandeau.html`.
- Il est affiché **une seule fois par page**, au-dessus du titre principal, sur : accueil, `notre-histoire.html`, `confitures.html`, `actualites.html`, `contact.html`, `evenements-activites.html`, ainsi que sur la page des marchés au-dessus de la liste. Même composant et même administration.
- Le bandeau se masque s'il ne reste **aucune annonce** valide.
- Captures réelles de l'application : `docs/captures/ticker-desktop.png`, `ticker-mobile.png`, `ticker-reduced.png`, `admin-ticker.png`, `admin-announcement-form.png`.
- API admin protégée : `GET/POST /api/admin/markets`, `PUT /api/admin/markets/:id`, `PATCH /api/admin/markets/:id/status`, `DELETE /api/admin/markets/:id`, `PUT /api/admin/markets/settings`.
- La page publique propose une carte **OpenStreetMap** (Leaflet) avec un marqueur par adresse réellement géocodée (Nominatim). Sans adresse, pas de carte. Une adresse non localisable reste affichée en texte, sans marqueur approximatif inventé. Le bouton « Itinéraire » ouvre l'adresse dans Google Maps.
- L'administration permet de créer, modifier, annuler, archiver, supprimer (avec confirmation), illustrer et consulter les marchés passés et futurs.

### Avis clients

- Le formulaire de contact existant (`contact.html?type=avis`) sert d'unique point d'entrée. Quand le type « Partager un avis » est choisi, une note de 1 à 5 **pots** apparaît (1 = Décevant, 2 = Peut mieux faire, 3 = Correct, 4 = Très bien, 5 = Excellent).
- L'avis est envoyé au pipeline `POST /api/demandes` (note + commentaire + coordonnées). Il est d'abord enregistré côté serveur dans **`data/catalogue.json`, clé `reviews`** (extension du stockage de contenus existant, pas de seconde base d'avis), puis transmis à l'ERP s'il est configuré.
- Si l'ERP n'est pas configuré, l'avis reste enregistré pour modération. La réponse contient explicitement `erpStatus: "not_configured"` et aucun succès ERP n'est simulé ; le formulaire l'indique à l'utilisateur.
- Modération dans `/admin` → **Avis clients** : note, commentaire, date, auteur, e-mail, statut. Actions : approuver, refuser, remettre en attente, archiver. **Aucun avis n'est publié automatiquement.**
- Seuls les avis `approved` sont servis par `/api/catalogue` (`testimonials`) et affichés dans la section « Avis clients » de l'accueil. L'e-mail n'est jamais exposé publiquement.
- API admin : `GET /api/admin/reviews`, `PATCH /api/admin/reviews/:id/status`.

### Actualités & Recettes

- Libellé de rubrique « Actualités & Recettes » dans les menus, footers, fils d'Ariane et l'administration. Les URL `actualites.html` / `article.html` et les catégories d'articles (ex. « Actualités de la ferme ») restent inchangées.

- Admin `/admin` → **Actualités & Recettes** : liste filtrable (toutes, publiées, brouillons, programmées, archivées) avec recherche, miniature, catégorie, date, statut, dernière modification. Actions : modifier, publier/dépublier, archiver, supprimer avec confirmation.
- Formulaire : titre, résumé, catégorie (liste libre, nouvelles catégories acceptées), photo principale, date de publication, contenu par blocs (paragraphes, titres, sous-titres, listes à puces, citations, liens, photos) et **aperçu avant publication**.
- Mise en forme dans les blocs texte : `**gras**` et `[texte](https://…)`. Les liens sont filtrés (http/https, mailto, chemins internes, ancres).
- Stockage : `data/catalogue.json`, clé `posts` (extension du même fichier de contenus, pas de base indépendante).
- Statuts : `draft`, `published`, `scheduled`, `archived`. La visibilité publique est calculée à chaque requête : seules les actualités publiées (ou programmées arrivées à échéance) sont servies. Brouillons, programmées à venir et archivées ne sortent jamais de l'API.
- La date de publication est saisie en **Europe/Paris** et convertie en UTC côté serveur (changements d'heure été/hiver gérés).
- API admin : `GET/POST /api/admin/posts`, `PUT/DELETE /api/admin/posts/:id`, `PATCH /api/admin/posts/:id/status`.
- Les 3 actualités historiques ont été migrées sans modification de contenu. Leur date de publication était inconnue : elle reste vide, aucune date n'a été inventée.
- Si l'ERP gère déjà les actualités, `CONTENT_API_URL` (`assets/js/config.js`) peut pointer vers son API JSON au format `{ posts: [...] }` : l'ERP redevient alors la référence publique, le stockage local restant le secours d'administration.

### Carrousel de l'accueil

- L'ancienne section « histoire » de l'accueil a été retirée et remplacée par un carrousel éditorial alimenté par `GET /api/events` (prochains événements, souvenirs passés et activités).
- Chaque diapositive affiche un visuel si disponible, l'état ou la catégorie, le titre, la date/lieu ou les infos clés, un court texte et un lien vers la rubrique correspondante.
- Navigation précédent/suivant, puces, clavier (flèches gauche/droite), balayage tactile sur mobile. **Autoplay désactivé**, transitions supprimées sous `prefers-reduced-motion`.
- État vide élégant avec lien vers `evenements-activites.html` si aucune donnée. Aucune diapositive fictive.
- `notre-histoire.html` reste intacte : seule la section de l'accueil a été remplacée.

### Surprise de Noël

- Réglage dans `/admin` → **Paramètres** → « 🎄 Surprise de Noël » : interrupteur « Prêt pour le cadeau » (Activer/Désactiver), indicateur **Activée / Désactivée**, bouton **Prévisualiser la surprise**.
- **Ciblage du navigateur** : à l'activation, le serveur génère un jeton aléatoire, n'en conserve que le condensat SHA-256 (`data/catalogue.json`, `settings.christmasSurprise`) et le renvoie une seule fois à l'admin, qui le stocke dans `localStorage` (`lfs.noel.trigger.v1`). L'accueil public appelle `POST /api/noel/trigger` avec ce jeton : sans marqueur local, aucune animation ne se lance, même si le réglage serveur est activé.
- **L'animation reste active jusqu'à désactivation explicite**, mais **une seule présentation par session de navigation** : `sessionStorage` mémorise la présentation dès son lancement, donc un rechargement de l'accueil ne la rejoue pas. « Passer » la marque comme faite pour la session. Le réarmement (ou une désactivation puis réactivation) depuis l'admin efface ce marqueur de session et autorise une nouvelle présentation. La désactivation depuis l'admin retire aussi le marqueur de navigateur.
- Le bouton de prévisualisation joue l'animation sans modifier le réglage ni le marqueur.
- Si `localStorage` est indisponible, l'activation est refusée : la surprise ne pourrait pas être ciblée de façon fiable.
- **Animation** : canvas neige plein écran (flocons variés, densité adaptée à l'écran), titre « Joyeux Noël ! » lettre par lettre, phrase et signature, scintillements discrets, palette crème/bordeaux/brun/or. Durée totale d'environ 7 s, bouton « Passer », fondu de sortie, nettoyage du canvas, des timers et des écouteurs. Version statique courte si `prefers-reduced-motion: reduce`.
- **Musique** : `assets/audio/noel-christmas-acoustic.mp3` (Velario Music – Christmas Acoustic, fourni par l'utilisateur). Elle ne joue que pendant l'animation : tentative automatique avec son dès le début (jamais en sourdine), volume doux réglable dans le code (`.22`), fondu d'entrée, boucle pendant l'animation, fondu de sortie et suppression de l'élément audio à la fin ou sur « Passer ». Aucun son dans l'admin hors prévisualisation, ni sur les autres pages.
- **Autoplay** : les navigateurs peuvent refuser la lecture automatique avec son. Testé sur Chrome headless avec la politique d'autoplay par défaut : la lecture est bloquée au chargement, l'animation continue et un bouton discret 🔇 permet de lancer la musique en un clic. Après interaction, et en prévisualisation admin (déclenchée par un clic), la musique démarre. Aucun succès n'est supposé sur un navigateur non testé.
- La musique ne démarre pas en version `prefers-reduced-motion`.
- Chargée uniquement sur l'accueil (`assets/js/noel.js` + `assets/css/noel.css`) et dans l'admin pour la prévisualisation. Quand la surprise est inactive ou non ciblée, le script sort immédiatement sans créer d'overlay.
- Limites : effacer les données du navigateur perd le marqueur ; il faut alors réactiver depuis l'admin. Un autre navigateur ne verra jamais la surprise.

### Facebook

- Rubrique « Retrouvez-nous sur Facebook » sur l'accueil, avec le **plugin officiel Meta Page Plugin**. Aucune Graph API, aucun jeton Meta dans le frontend.
- Réglages dans `/admin` → **Paramètres** → **Réseaux sociaux** : URL de la page, affichage sur le site, affichage sur l'accueil, titre et texte d'introduction. Stockage : `data/catalogue.json`, `settings.social`.
- API : `GET /api/social` (publique), `GET/PUT /api/admin/social` (authentifiée + CSRF).
- Confidentialité : un cadre de consentement est affiché d'abord ; l'iframe n'est créée qu'après clic sur « Charger les publications Facebook » **et** à l'approche de la section (`IntersectionObserver`). Facebook peut déposer des cookies, ce qui est indiqué avant chargement.
- La largeur du plugin est adaptée de 180 à 500 px selon l'écran. En cas d'indisponibilité, un lien direct vers la page reste affiché et le site continue de fonctionner.
- Les publications ne sont jamais recopiées ni modifiées. Les liens internes aux publications sont gérés par Facebook dans l'iframe (contenu cross-origin, non inspectable depuis le site).

### Localisation & carte

- Section d'accueil **« Venez nous retrouver »**, sous la FAQ et avant le CTA.
- Adresse réelle par défaut : La Ferme Savoyarde, 28 rue de la Mairie, 73390 Chamousset, Savoie, France.
- Coordonnées par défaut issues du géocodage Nominatim : **45.557242, 6.203107** (marqueur à ces coordonnées, pas au centre approximatif du village).
- Carte Leaflet/OpenStreetMap mutualisée (`osm-map.js`), marqueur personnalisé aux couleurs de La Ferme Savoyarde, popup avec le nom, zoom et déplacement, encart d'informations, bouton d'itinéraire prérempli et lien OpenStreetMap.
- Admin **Paramètres → Localisation de La Ferme Savoyarde** : nom, adresse, code postal, ville, région, pays, latitude, longitude. Stockage `settings.location` dans `data/catalogue.json`, répercuté sans modification du code.
- API publique `GET /api/location` ; API admin `GET/PUT /api/admin/location` (auth + CSRF).
- Aucun horaire non confirmé n'est affiché ; une mention précise que l'atelier n'est pas ouvert au public en permanence et qu'il faut contacter Vanessa avant une visite.
- Captures réelles : `docs/captures/find-us-desktop.png`, `find-us-mobile.png`.

### Partenaires

- Section d'accueil « Ils nous font confiance » (masquée s'il n'y a aucun partenaire publié) et page dédiée `nos-partenaires.html`.
- Les cartes sont entièrement cliquables (lien étiré accessible) et mènent à une **fiche dédiée** `partenaire.html`, servie par une URL propre `/partenaires/<slug>` (réécriture serveur ; `?slug=…` reste accepté). Le bouton « Visiter le site » reste distinct du clic sur la carte.
- Fiche : logo ou photo principale, nom, catégorie, ville/localisation, description courte et complète, adresse, téléphone, site, Facebook/Instagram, galerie facultative, bloc « Retrouvez nos confitures chez ce partenaire », boutons site et itinéraire, retour vers tous les partenaires. Les champs vides ne s'affichent pas ; aucune référence produit ni disponibilité n'est inventée.
- Métadonnées SEO (titre, description, Open Graph, canonique) mises à jour par partenaire.
- Carte interactive sous la fiche : réutilise `assets/js/osm-map.js` (Leaflet/OpenStreetMap, mêmes tuiles et géocodage Nominatim que les marchés, sans clé API). Un marqueur n'apparaît que si l'adresse est réellement géocodée ; sinon l'adresse texte reste affichée et la carte indique qu'elle est indisponible. Les coordonnées géocodées peuvent être mises en cache localement 7 jours.
- Admin **Nos partenaires** : nom, slug modifiable, catégorie, logo/photo, galerie, ville, code postal, adresse, descriptions courte/longue, téléphone, site, Facebook, Instagram, statut publié/dépublié/archivé, ordre d'affichage, aperçu avant publication, suppression après confirmation.
- Stockage : `data/catalogue.json`, clé `partners` (même fichier que les autres contenus). API publique `GET /api/partners` ; API admin protégée `GET/POST /api/admin/partners`, `PUT/DELETE /api/admin/partners/:id`, `PATCH /api/admin/partners/:id/status`.
- Les partenaires existants et leurs images sont conservés ; leurs slugs sont générés depuis leur nom (ex. `garde-manger`, `maison-monte-bianco`).

### Événements & activités

- Page publique `evenements-activites.html` en trois espaces : **Prochains événements**, **Nos souvenirs** (événements passés ou archivés, avec galerie), **Nos activités et prestations** (ateliers, animations privées, fiches détaillées et demande de devis).
- Admin → **Événements & activités**, deux onglets « Événements » et « Activités proposées » : création, modification, photos multiples, dates/horaires, lieu/adresse, description, publication/dépublication, archivage, suppression avec confirmation et aperçu avant publication.
- Activités : âge conseillé, durée, capacité, conditions d'accueil, tarif libre ou « Sur devis », disponibilité, publication.
- Stockage : `data/catalogue.json`, clés `events` et `activities` (pas de base indépendante). API admin : `GET/POST /api/admin/events`, `PUT/DELETE /api/admin/events/:id`, `PATCH /api/admin/events/:id/status`, mêmes routes pour `/api/admin/activities`. API publique : `GET /api/events`.
- États déduits de la date en **Europe/Paris** : À venir / Terminé, sans supprimer l'événement. Les archivés restent consultables dans « Nos souvenirs ». Les brouillons ne sont jamais publics.
- Bouton « Demander un devis » : ouvre le formulaire de contact existant avec `?type=autre&sujet=…&activite=…` ; le sujet et le message sont préremplis avec l'activité. Aucun prix n'est inventé (champ vide, tarif saisi ou « Sur devis »).
- Le brief transmis était tronqué à la fin de la section « 3. Gestion des demandes de devis » : les trois espaces A/B/C décrits ont été livrés, sans inventer de contenu au-delà.

### Assistant virtuel

- Widget public sur toutes les pages : bouton flottant, fenêtre crème/bordeaux, message de bienvenue, disponibilité, suggestions, saisie, indicateur de réponse, historique de la page, recommencer et fermer. Accessible au clavier, responsive, sans masquer les éléments importants.
- Réponses **déterministes** construites depuis les données réelles : nombre de pots publiés, parfums, prix, fiches produit, prochain marché (Europe/Paris, recalculé à chaque question), présence le week-end, ateliers, partenaires, commandes et contact. Les horaires, conditions de visite, histoire et informations pro ne sont utilisés que s'ils ont été saisis et validés dans l'admin.
- **Aucune information n'est inventée** : si la donnée manque, l'assistant le dit et propose le formulaire de contact. Aucune IA générative n'est configurée (aucune clé dans le navigateur) ; le moteur actuel ne fait que restituer des informations validées.
- Compréhension : normalisation des accents/casse, synonymes, tolérance aux fautes courtes (Levenshtein) et formulations indirectes simples.
- Admin **Assistant virtuel** : activation, nom, bienvenue, suggestions, horaires, conditions de visite, infos marchés, histoire validée, informations pro, durée de conservation ; FAQ validées (catégorie, active), questions sans réponse, demandes professionnelles et **outil de test**.
- **Demandes professionnelles** : formulaire intégré au widget (nom, établissement, activité, e-mail, téléphone facultatif, objet, message, consentement). Enregistrement serveur, e-mail à Vanessa si configuré, tentative sur l'ERP existant. La confirmation n'est affichée que si l'ERP a réellement accepté ; sinon le message indique explicitement que la demande est conservée pour traitement manuel.
- Données minimisées : seules les questions sans réponse et les demandes pro sont conservées, pendant une durée réglable (90 jours par défaut), sans conversation complète ni adresse IP. Purge appliquée lors des écritures.
- Limite : sans ERP connecté, la transmission ERP n'est pas testable ici ; elle échoue proprement et n'est jamais simulée.

### Emplacements publicitaires fixes

- Système **totalement indépendant du bandeau défilant**. Le bandeau = annonces courtes qui défilent ; les emplacements = affiches fixes intégrées aux pages.
- Registre d'emplacements stables dans le code (`AD_SLOTS`) : identifiant technique, page, position, format recommandé, description. 11 emplacements répartis sur l'accueil, Nos confitures, fiche produit, Actualités, Notre histoire, Événements et Où trouver nos confitures.
- Les emplacements sont des conteneurs `[data-ad-slot]` placés aux ancres réelles des pages. **Aucun panneau → aucune sortie visible, aucune hauteur, aucun espace vide.** Panneau publié → affichage à l'emplacement ; retiré/désactivé/expiré → disparition immédiate.
- Panneaux réutilisables (`adsPanels`) et affectations datées (`adsAssignments`) stockés dans `data/catalogue.json` : une affiche peut servir sur plusieurs emplacements compatibles. Champs : emplacement, panneau, début, fin facultative, activation, priorité, destination au clic, statut.
- Formats : grand horizontal, horizontal intermédiaire, carré, vertical, petit encart. Le serveur refuse une affectation dont le format ne correspond pas à l'emplacement.
- Un seul panneau actif par emplacement : le chevauchement de deux campagnes est refusé (`409`).
- API publique `GET /api/ads?slots=…` ; API admin protégée `GET /api/admin/ads`, `POST/PUT/DELETE /api/admin/ads/panels`, `POST/PUT/DELETE /api/admin/ads/assignments`, `PATCH /api/admin/ads/assignments/:id/status`.
- Admin **Emplacements publicitaires** distinct de **Bandeau publicitaire** : interface groupée par page, états Libre / Occupé / Programmé / Désactivé, panneau affiché, création/duplication de panneaux, affectation avec dates, activation et aperçu réel de la page (`?ads-preview=1`, emplacements libres entourés en pointillés).
- Certaines positions du brief initial ont été adaptées ou omises lorsqu'elles ne correspondent pas à la structure actuelle (sections supprimées ou rendues dynamiquement), sans créer de fausses sections.
- Captures réelles : `docs/captures/ads-actualites-desktop.png`, `ads-preview-confitures.png`, `ads-actualites-mobile.png`, `admin-ads.png`, `admin-ad-panel.png`.

### Thèmes saisonniers

- Couche décorative centralisée, sans second système de thèmes ni modification du catalogue.
- 9 thèmes fournis : Noël, Nouvel An, Chandeleur, Saint-Valentin, Pâques, Printemps, Été, Automne, Halloween. Périodes annuelles par défaut, modifiables dans l'admin.
- **Pâques est calculée chaque année** (algorithme grégorien), avec une fenêtre avant/après configurable ; aucune date fixe codée en dur.
- Modes : **automatique** selon la date Europe/Paris, **manuel** (thème maintenu jusqu'au retour en auto ou désactivation), **désactivé** (design normal strictement inchangé, aucune classe ni décoration injectée).
- Chaque fête/saison (et thème personnalisé) peut être désactivée individuellement sans perdre sa configuration. Un thème désactivé n'est jamais retenu en automatique ; en manuel, il est signalé « (désactivé) » et le serveur refuse de le forcer tant qu'il n'est pas réactivé.
- Priorité en cas de chevauchement : événementiel > saisonnier, avec un champ `priority` modifiable par thème.
- Zones décoratives activables : header, navigation, hero, séparateurs de sections, footer. Couleurs complémentaires, intensité, animation, motif (flocon, étoile, cœur, œuf, fleur, feuille, fruit rouge, citrouille, crêpe, confettis) et illustration importable.
- Intensité par défaut **3**, réglable par thème de **1 à 5** : de 10 à 26 formes par zone principale (header, hero, footer), 9 dans la navigation, opacité de 35 à 92 %, taille ×0,78 à ×1,25, grand motif en filigrane dans le hero et séparateur sur les en-têtes de section. L'admin affiche l'effet immédiatement (nombre de formes, opacité, taille).
- Pages concernées configurables, thèmes personnalisables, activation/désactivation par thème.
- Aperçu réel via `?theme-preview=<id>` (utilisé dans l'admin, desktop et mobile) sans modifier le thème des visiteurs.
- API publique `GET /api/theme` (et `?preview=id`) ; API admin protégée `GET/PUT /api/admin/themes`, `POST/PUT/DELETE /api/admin/themes/items`, `GET /api/admin/themes/active?date=…` (auth + CSRF).
- Décorations en SVG/CSS légers, chargées uniquement si un thème est actif ; `prefers-reduced-motion` coupe les animations.
- **Introduction festive** : scène plein écran animée au premier passage de la période, propre à chaque fête (guirlande de Noël ampoule par ampoule, feux d'artifice en canvas pour le Nouvel An, crêpe qui se retourne, cœurs et fleurs, œufs et lapin, citrouilles et chauves-souris, fleurs et pétales, soleil et fruits rouges, feuilles d'automne), grande banderole avec fanions et message modifiable.
- Introduction **rejouée à chaque chargement** de la page concernée (aucune clé de période bloquante), bouton **Passer**, son facultatif (jamais automatique), version statique en `prefers-reduced-motion`, aperçu de thème sans intro automatique, aperçu forcé non consommateur et rejeu depuis l'admin.
- Admin : activation, titre, sous-titre, durée 3–6 s, banderole on/off et position, bouton Passer on/off, illustration importable, aperçu desktop/mobile et « Rejouer l'introduction ».
- Pour voir Noël sans changer les réglages : `/?theme-intro=noel` (introduction) ou `/?theme-preview=noel` (décor persistant). Sinon, choisir le mode Automatique ou Noël en manuel dans l'admin.
- Captures réelles : `docs/captures/theme-noel-desktop.png`, `theme-noel-mobile.png`, `intro-noel-desktop.png`, `intro-noel-mobile.png`, `theme-noel-persistent.png`, `admin-themes.png`, `admin-theme-form.png`.

## Formulaire de contact et ERP

Le formulaire envoie une requête `POST` JSON à l'API de l'ERP :

```
POST {ERP_API_URL}{ERP_CONTACT_PATH}
Content-Type: application/json
```

Exception : un **avis** (`contact.html?type=avis`) passe par `POST /api/demandes` côté serveur pour être enregistré et modéré avant publication (voir « Avis clients »). Le reste des messages continue d'aller directement à l'ERP.

avec les champs `firstName`, `lastName`, `email`, `phone`, `subject`, `requestType`, `message`, `consent`, `consentAt`, `source`, `locale`, `page`.

Réponse attendue (2xx) :

```json
{ "reference": "LFS-2026-0042" }
```

La référence (`reference`, `requestReference`, `requestId`, `id` ou `data.reference`) est affichée dans la confirmation.

Réglages dans `assets/js/config.js` :

```js
ERP_API_URL: window.LFS_ERP_API_URL || "",
ERP_CONTACT_PATH: "/api/public/contact-requests",
ERP_TIMEOUT_MS: 15000
```

- L'URL peut être injectée au déploiement via la variable globale `window.LFS_ERP_API_URL`.
- **Aucune clé secrète ne doit être placée dans le JavaScript.** Si l'API exige une authentification, passer par un proxy serveur.
- L'API ERP doit autoriser l'origine du site (CORS) et exposer une limite de débit.
- Tant que `ERP_API_URL` est vide, le formulaire valide les champs puis indique clairement que le service n'est pas configuré : **aucun succès n'est simulé**.

## Sélection de produits et demande client

Parcours : catalogue → « Ajouter » → tiroir **Ma demande** → formulaire `ma-demande.html` → `POST /api/demandes` → ERP → e-mail à Vanessa → confirmation.

- Sélection conservée dans `localStorage` (`lfs.demande.v1`), compteur dans le header de toutes les pages, quantités + / −, suppression. Aucun compte, aucun paiement.
- Le formulaire envoie **une seule demande** contenant tous les produits (identifiants réels du catalogue, noms, poids, unité, prix applicable et quantités). Le prix est mémorisé à l'ajout puis figé dans l'envoi : l'historique de la demande ne change pas si le catalogue évolue.
- Une **clé d'idempotence** est générée côté navigateur, réutilisée en cas de nouvel essai et transmise à l'ERP : deux envois simultanés ne créent qu'une demande.
- La sélection n'est vidée qu'après une réponse ERP réussie contenant une référence.
- Aucun prix total ni frais de livraison ne sont affichés : les tarifs sont échangés avec Vanessa.

Côté serveur (`serve.js`) :

- `POST /api/demandes` valide la demande, l'enregistre dans l'ERP (`POST {ERP_API_URL}/api/public/demandes`), récupère sa référence, puis envoie l'e-mail.
- Échec ERP : erreur explicite, sélection et formulaire conservés, nouvel essai possible.
- Échec e-mail après succès ERP : la demande reste enregistrée, l'échec est journalisé et l'envoi est retenté (délais croissants), sans recréer de demande ERP.
- `/api/health` indique si l'ERP et l'e-mail sont configurés, sans exposer de secret.

Configuration : copier `env.example` et renseigner les variables. Sans `ERP_API_URL` ni `EMAIL_*`, le formulaire affiche une erreur claire (aucun succès simulé).

### Contrat ERP attendu

```
POST {ERP_API_URL}/api/public/demandes
Idempotency-Key: <clé unique>

{
  "origin": "site_internet",
  "submittedAt": "ISO-8601",
  "customer": { "firstName", "lastName", "email", "phone" },
  "requestType": "renseignements | produits | personnalisee | autre",
  "message": "...",
  "consent": true,
  "consentAt": "ISO-8601",
  "items": [{ "id": "fraise-360-g", "name": "Fraise", "weight": "360 g", "unit": "pot", "price": 5.5, "quantity": 2 }],
  "review": { "rating": 4, "comment": "…" },
  "metadata": { "locale": "fr-FR", "page": "..." }
}
```

`review` n'est présent que pour un avis. `price` est le prix applicable **au moment de la sélection** : il est figé dans la demande et n'est jamais recalculé si le catalogue change ensuite.

Réponse attendue (2xx) : `{ "reference": "DEM-2026-0001" }`.

Si le contrat réel diffère, adapter uniquement `sendToErp()` dans `serve.js`. L'ERP doit enregistrer la demande dans son module « Demandes entrantes » et ne jamais créer automatiquement un client ou une commande définitive.

### Notifications par e-mail

- Adresse centralisée : `/admin` → **Paramètres** → **Notifications par e-mail**. Valeur initiale **chatelainnils@gmail.com**, stockée dans `data/catalogue.json` (`settings.emailRecipient`). Priorité : réglage admin → `EMAIL_TO` → adresse par défaut.
- Elle est utilisée par tous les envois e-mail du serveur : demandes de produits, avis clients, demandes professionnelles et tests. Aucune adresse n'est codée dans chaque formulaire, aucun secret n'est exposé au navigateur.
- L'adresse seule ne suffit pas : `EMAIL_API_URL`, `EMAIL_API_KEY` et `EMAIL_FROM` doivent être configurés côté serveur (voir `env.example`). Sans cela, le test renvoie un échec explicite (`503`), jamais un faux succès.
- API admin protégée (auth + CSRF) : `GET/PUT /api/admin/email-settings`, `POST /api/admin/email-settings/test`, `POST /api/admin/email-settings/reset`.
- Demande client : si l'ERP est indisponible mais l'e-mail configuré, la demande est **envoyée par e-mail** avec une référence locale `MAIL-…` et un message honnête : transmise par e-mail, **non créée dans l'ERP**. Si ni l'ERP ni l'e-mail ne sont configurés : erreur claire, sélection conservée. Si l'e-mail échoue en mode e-mail seul : erreur `502`, sélection conservée, aucune fausse confirmation. L'idempotence existante évite les doubles envois.
- Limite connue : le formulaire de contact part directement vers l'ERP et n'utilise pas cette notification e-mail du site.

## Espace privé administrateur

- **URL** : `/admin` - aucun lien depuis le site public, `noindex, nofollow`, en-tête `X-Robots-Tag`, CSP et `X-Frame-Options: DENY`.
- **Connexion** : e-mail + mot de passe, session serveur de 12 h (cookie `HttpOnly`, `SameSite=Strict`, `Secure` en HTTPS), jeton CSRF, limitation à 5 tentatives par 15 minutes, mots de passe hachés en scrypt avec sel.
- **Création du premier compte** (côté serveur, jamais dans le navigateur) :

```bash
node admin-cli.js create vanessa@exemple.fr "Vanessa"
```

La saisie du mot de passe est masquée. En environnement automatisé : `ADMIN_PASSWORD=... node admin-cli.js create ...`.
Autres commandes : `node admin-cli.js list`, `node admin-cli.js reset-password <email>`.
Le fichier `data/admin-users.json` (droits 0600) n'est jamais servi par le serveur.

- **Mot de passe oublié** : lien envoyé par e-mail si `EMAIL_*` est configuré (jeton haché, valable 30 minutes) ; sinon utiliser `admin-cli.js reset-password`.
- **Menu** : tableau de bord, mon catalogue, ajouter un produit, actualités, mes marchés, avis clients, mes demandes clients, paramètres, déconnexion.
- **Gestion produits** : les écritures passent par `/api/admin/*` (authentifié + CSRF) et sont enregistrées dans le catalogue du site (`data/catalogue.json`, écriture sérialisée et atomique). Le formulaire couvre l'identité, la référence unique, les descriptions, le prix, le poids net, l'unité, la disponibilité, les ingrédients, allergènes, valeurs nutritionnelles, conseils, conservation, photo principale et galerie. Un aperçu de la fiche publique est affiché avant enregistrement. Le catalogue public est servi par `GET /api/catalogue` : les produits en brouillon ou archivés sont masqués.
- **Prix en masse** : dans « Mon catalogue », le bouton « Changer tous les prix » (mode ajout/baisse, pourcentage, fixe, scope, arrondi au demi-euro) avec aperçu avant application. L'API `POST /api/admin/products/bulk-price` (auth + CSRF) ignore les produits archivés et ceux sans prix.
- **Gestion des actualités** : création, modification, aperçu, brouillon, publication, programmation, archivage et suppression dans le même stockage de contenus (`data/catalogue.json`, clé `posts`). Détail dans la section « Actualités ».
- **Gestion des marchés** : même modèle local (`data/markets.json`), avec photo, horaires, adresse, ville, description et statuts. Le site public se met à jour automatiquement.
- **Avis clients** : modération des avis reçus (approuver, refuser, remettre en attente, archiver). Les avis approuvés alimentent la section « Avis clients » de l'accueil.
- **Photos** : importées depuis l'admin, contrôlées (JPEG/PNG/WebP, 2 Mo max) et enregistrées dans `assets/images/uploads/`.
- **Demandes clients** : toujours lues depuis l'ERP (`GET /api/public/admin/requests`, à confirmer avec le contrat réel). Sans ERP, la page affiche une erreur explicite, sans données inventées.
- **Miniatures avec Gemini (manuel)** : dans « Mon catalogue », un bouton « Miniature Gemini » par produit ; dans le formulaire produit (section Photographies), le bouton « Créer une miniature avec Gemini ». Le studio récupère les données réelles du produit (nom, ligne/gamme, ingrédients), détecte les fruits uniquement parmi les mots réellement présents, construit le prompt à partir de la bibliothèque de prompts (`GET/PUT/POST reset/POST add` sur `/api/admin/gemini/prompts`, stockée dans `settings.geminiPrompts` du catalogue) avec les placeholders `{produit}` et `{fruits}`, affiche la photo du pot et une photo de référence existante (`GET /api/admin/gemini/config`). Il propose « Copier le prompt » (copie navigateur), « Ouvrir Gemini » (`https://gemini.google.com/app`, nouvel onglet), les instructions pas à pas, et « Importer le résultat » (JPEG/PNG/WebP, 2 Mo max). La validation ne publie rien avant : pour un produit existant, l'image validée devient la photo principale et l'ancienne est conservée dans la galerie ; pour un produit en brouillon depuis le formulaire, elle devient la photo principale du formulaire. Aucun appel API Gemini n'est effectué depuis le navigateur.

## Architecture des données et ERP

**Il n'y a pas de PostgreSQL dans ce projet.** Le serveur Node (`serve.js`) s'appuie sur des fichiers JSON côté serveur, jamais servis publiquement :

| Stockage | Contenu |
| --- | --- |
| `data/catalogue.json` | Produits du catalogue, rubriques (`sections`), actualités (`posts`), avis clients modérés (`reviews`), événements (`events`), activités (`activities`), partenaires (`partners`) et réglages du site (`settings`, dont Facebook, la surprise de Noël, les thèmes saisonniers et la localisation) |
| `data/markets.json` | Marchés et réglages du bandeau (`fallbackMessage`, `signTitle`) |
| `data/admin-users.json` | Comptes administrateurs (scrypt, droits 0600) |

- Les écritures admin sont sérialisées et atomiques (fichier temporaire puis renommage). Une même transaction lecture-modification-écriture protège produits et avis contre les écritures concurrentes.
- Les produits et les marchés sont administrés **localement** dans `/admin` : le stockage est structuré pour une future synchronisation ERP (identifiants stables, statuts de publication, dates ISO, horodatages `createdAt`/`updatedAt`, statuts de modération).
- Les demandes clients (produits ou avis) partent vers l'ERP + e-mail. L'ERP reste la source de référence pour les demandes ; aucun succès ERP n'est simulé quand il n'est pas configuré.
- Les avis ne disposent pas d'une base parallèle : ils étendent le fichier de contenus du catalogue, comme documenté plus haut.
- Éléments ERP encore à raccorder (non inventés ici) : endpoints de synchro produits/marchés, gestion des photos côté ERP, entité « Avis » avec statuts de publication, et contrat des demandes entrantes. Si le contrat réel diffère, adapter `sendToErp()` dans `serve.js` et `erpFetch()` dans `admin-server.js`.

## Contenus volontairement en attente

- **Produits** : noms, contenances et prix issus des fiches de tarifs fournies (août 2026), désormais administrables dans l'espace privé (`data/catalogue.json`). Les prix sont affichés comme indicatifs. Les champs détaillés (description longue, allergènes, nutrition, conseils, conservation…) restent vides tant que Vanessa ne les a pas validés : ils ne s'affichent pas.
- **Marchés** : aucun marché fictif n'est créé. La liste reste vide et le bandeau se masque tant que Vanessa n'a pas saisi un marché dans `/admin`.
- **Avis clients** : uniquement de vrais avis, et uniquement après approbation de Vanessa. La section de l'accueil reste dans son état vide en attendant.
- **Actualités migrées** : les 3 articles historiques n'avaient pas de date de publication ; elle reste vide tant que Vanessa ne la renseigne pas dans l'admin.
- **Événements & activités** : aucune donnée fictive. Les sections publiques restent en état vide tant que Vanessa n'a pas créé d'événement ou d'activité.
- **Photographies** : visuels d'illustration libres de droits (voir `CREDITS.md`) à remplacer par les photos réelles de Vanessa et des pots.
- **Mentions légales / confidentialité** : champs entreprise, hébergeur et durées de conservation signalés « à compléter ».
- **Coordonnées** : ni téléphone ni e-mail n'ont été inventés ; le formulaire de contact est le point d'entrée.

## Univers sonore et micro-interactions

- Moteur unique `assets/js/sound.js` : sons **synthétisés en Web Audio**, sans fichier tiers ni bibliothèque. Chargé sur toutes les pages publiques.
- **Activé par défaut** pour un nouveau visiteur, volume **80 %**. Un choix explicite (coupure ou volume) est mémorisé dans `localStorage` (`lfs.sons.v1`) et reste prioritaire après actualisation. Contrôle discret dans le footer.
- Aucun contexte audio n'est créé avant une interaction utilisateur ; les règles d'autoplay des navigateurs sont respectées. Le contexte est réveillé à la première interaction sur chaque page.
- Gains calibrés pour être nettement audibles sans écrêtage. Crêtes mesurées à 80 % : clic `0,148`, ajout `0,156`, filtre `0,055`, carillon `0,109` ; au maximum (100 %) la crête observée reste à `0,195`, très en dessous de la saturation (`1,0`).
- Cartographie des sons : clic de bouton (bois), survol (tintement), **ouverture de menu** (froissement), **fermeture de menu** (souffle distinct), **changement de page** (transition légère sur un lien interne, avant navigation), **ouverture d'une fiche produit** (papier), **retour explicite** (glissement, via `data-sound-back` sur les liens de retour), **retour en haut** (pop de confiture), **lien externe** (clic discret), **ancre de section** (carillon), ajout/retrait de produit, filtre, réussite et erreur.
- Un seul son par interaction : la règle la plus spécifique gagne (pas de cumul de trois sons sur un clic de lien).
- Anti-superposition : intervalle minimal par son et plafond de 6 voix simultanées.
- Bouton **« Tester les bruitages »** dans le contrôle : initialise ou résume le contexte, joue une démo de quatre sons et affiche une confirmation, ou une erreur compréhensible si l'audio est refusé.
- `prefers-reduced-motion` : le tintement de survol n'est pas joué.
- **Retour en haut** : tache de confiture SVG bordeaux avec flèche crème, apparition après 520 px de défilement, remontée douce, activation clavier, taille mobile réduite. Il passe par le moteur sonore centralisé, sans nouveau gestionnaire audio.

## Voix éditoriale

Les textes publics parlent à la première personne : « je » pour l'histoire, le parcours, le savoir-faire et les remerciements ; « mes » pour les produits et créations ; « nous/nos » pour l'activité et l'accueil. Les mentions légales, la politique de confidentialité, les signatures de pied de page, les textes alternatifs de portrait et les e-mails adressés à Vanessa restent à la troisième personne lorsque c'est factuel ou nécessaire. Les noms de produits, recettes, témoignages, catégories d'articles et informations commerciales n'ont pas été réécrits.

## Accessibilité et qualité

- Lien d'évitement, navigation au clavier, focus visibles, `aria-expanded` / `aria-controls` sur les accordéons et le menu.
- `prefers-reduced-motion` respecté.
- Formulaires avec erreurs par champ, `aria-live` et messages explicites.
- Testé à 1440 px et 390 px (Chrome headless + CDP).

## Tests effectués

Environnement : Chrome headless piloté en CDP (émulation mobile réelle à 390 px), serveur Node local, et **copies isolées** du site pour les tests qui écrivent des données.

- `node --check` sur tous les JS modifiés (serveur, admin, catalogue, sélection, demande, marchés, contact).
- **Marchés** : création, modification, annulation, archivage et suppression via l'API admin sur copie isolée (8/8) ; répercussion publique vérifiée à chaque étape ; sélection automatique du prochain marché dans le fuseau Europe/Paris ; exclusion des annulés et archivés ; message de remplacement ; bandeau masqué sans marché futur.
- **Bandeau marchés (placement)** : 31/31 en CDP sur le parcours public ; vérification en temps réel d'**une seule instance par page** sur l'accueil et la page des marchés, du message de remplacement affiché et du masquage complet sans annonce.
- **Ticker d'annonces** : 28/28 en CDP - annonces réelles et mélangées (prochain marché, nouveaux pots, actualités, atelier, partenaire), séparateurs, liens valides, groupes dupliqués masqués, pause au focus clavier et au survol, reprise, `prefers-reduced-motion` statique et accessible, présence sur les 6 pages demandées + page marchés, mobile 390 px sans débordement, aucune exception JS.
- **Bandeau publicitaire (API)** : 35/35 sur copie isolée - réglages, création d'annonce avec image, dates actives/futures/expirées, dates inversées refusées, activation/désactivation, modification, duplication, ordre, déduplication manuel/automatique, filtrage par catégories, vitesse, suppression, sélection de 2 contenus, retrait, ordre, exclusion d'un contenu dépublié du bandeau et de la liste admin.
- **Admin/navigateur** : 63/63 en CDP (bandeau publicitaire, emplacements fixes, thèmes saisonniers, stickers, sélection de contenus, autres vues admin), mobile 390 px sans débordement et aucune exception JS. Les vérifications dédiées au bandeau couvrent les réglages, catégories, priorité, aperçu réel, formulaire d'annonce, éditeur de sticker et sélection de contenus.
- **Stickers PNG** : 29/29 sur copie isolée - sticker intégré à une annonce et repris dans le flux public, PNG opaque refusé (400), PNG transparent importé et stocké, position/taille enregistrées, sticker NEW! automatique sur un produit marqué « Nouveau » puis retiré quand il ne l'est plus. Les 8 PNG fournis ont été générés par rendu Chrome avec fond transparent. Rendu public réel : 12/12 en CDP - sticker superposé à la photo, position en bas à gauche, largeur 86 px desktop / 70 px mobile, `pointer-events: none`, animation discrète, aucun débordement.
- **Assistant virtuel** : 28/28 sur copie isolée - configuration publique limitée, API admin protégée, nombre de pots/parfums, prix, horaires non inventés, visite, week-end, prochain marché réel, ateliers, intention pro, tarifs pro sans invention, événement, question insoluble, faute de frappe, formulation indirecte, fiche produit ciblée, demande pro enregistrée sans fausse confirmation ERP, FAQ validée utilisée, réglages admin, outil de test, questions sans réponse et demandes pro remontées.
- **Assistant virtuel (interface)** : 13/13 en CDP - bouton et fenêtre publics, bienvenue, suggestions, réponse réelle, formulaire pro proposé, fermeture, mobile 390 px sans débordement, vue admin et absence d'exception JS.
- **Actualités** : 26/26 sur copie isolée - création, import de photo principale et de photo de contenu, brouillon invisible, modification sans doublon, publication, visibilité accueil et page détail, lien « Découvrir », dépublication, archivage, suppression, conservation des 3 actualités existantes. Programmation testée en hiver et en été (conversion Europe/Paris → UTC) et auto-publication après l'échéance.
- **Carrousel de l'accueil** : 15/15 en CDP - section histoire supprimée, diapositives À venir / Passés / Nos services, navigation boutons, clavier et balayage tactile, autoplay désactivé, état vide avec lien, mobile 390 px sans débordement.
- **Rubriques du catalogue** : 22/22 en API sur copie isolée - rubriques existantes et compteurs, produit sans rubrique refusé, multi-rubriques, modification, création/renommage/ordre, désactivation retirée des filtres publics, suppression bloquée si produits associés, rubrique automatique protégée, 83 produits d'origine conservés. Navigateur : 16/16 - filtres publics, compteurs, « Tout voir », rubrique automatique, mobile 390 px, admin des rubriques et cases obligatoires du produit.
- **Partenaires** : 28/28 en API et navigateur sur copie isolée - CRUD, image, catégories, URL invalide refusée, publication/dépublication/archivage, ordre d'affichage, page dédiée, section d'accueil, état vide, mobile 390 px et formulaire admin avec aperçu.
- **Fiches partenaires & carte** : 15/15 en API (slug unique, champs étendus, galerie, téléphone, réseaux, URL directe, refus doublon/lien social invalide, publication) et 14/14 en navigateur (clic carte, bonne fiche, SEO, retour, lien externe, itinéraire, URLs directes, actualisation). Carte OpenStreetMap partagée avec les marchés : marqueur vérifié en desktop sur une adresse complète ; lors de tests répétés, Nominatim a limité les requêtes et la carte a affiché proprement « carte indisponible », sans coordonnée inventée. Sans adresse : aucune carte (3/3). Conteneur mobile 390 px sans débordement ; le chargement effectif de la carte sur mobile n'a pas pu être confirmé à cause de cette limite réseau.
- **Facebook** : 11/11 en navigateur - plugin officiel HTTP 200 (« La Ferme Savoyarde » présent), timeline et photos réelles rendues après consentement, iframe du plugin officiel, liens vers la page, mention cookies, mobile 390 px sans débordement, site fonctionnel avec Facebook bloqué et lien alternatif. Réglages admin : 8/8 (URL, activation, affichage accueil, titre/intro, URL non Facebook refusée).
- **Événements & activités** : 27/27 en API sur copie isolée - CRUD événement/activité, photos et galeries, états par date, archivage conservé dans les souvenirs, publication/dépublication, tarif et « Sur devis », disponibilité. Navigateur : 18/18 - page publique à trois espaces, mobile 390 px, préremplissage du devis dans le formulaire de contact, onglets et formulaires admin, aperçus événement et activité.
- **Surprise de Noël** : 46/46 sur copie isolée en CDP - activation et enregistrement, jeton de navigateur, aucune animation dans l'admin, prévisualisation sans effet sur le réglage, navigateur non armé silencieux, animation complète (7,5 s mesurées), **une seule présentation par session, pas de relance au rechargement**, réarmement qui autorise une nouvelle présentation, « Passer », désactivation explicite, réactivation, mobile 390 px sans débordement, version statique en `prefers-reduced-motion` et aucune exception JS. Musique : autoplay bloqué au chargement avec la politique par défaut, bouton son de repli, lecture après interaction, lecture en prévisualisation admin, arrêt et nettoyage à la fin ou sur « Passer », aucun son hors animation.
- **Mesures du bandeau vichy** : 183 px desktop / 188 px mobile, sans débordement horizontal à 390 px. Les parcours publics et admin sont couverts par les 60/60 ci-dessus.
- **Bandeau sur Notre histoire / Nos confitures** : correction du chargement de `pages.css` (cause du rendu cassé), une seule instance au-dessus du titre, hauteur 183 px desktop / 188 px mobile (cartes illustrées compactes), aucun chevauchement avec le header ou le hero sombre, zéro débordement horizontal. Élévation, soulignement et léger zoom au survol, focus clavier visible, version réduite sans mouvement.
- **Son et retour en haut** : 38/38 en CDP - activé par défaut (volume 80), aucun contexte ni signal avant interaction, contexte réveillé au premier geste, **signal audio non silencieux mesuré via AnalyserNode**, bouton « Tester les bruitages » avec confirmation, préférence et volume mémorisés entre pages et après rechargement, **choix coupé conservé après rechargement**, ré-autorisation du contexte après navigation, plafond de voix, bouton « Retour en haut » invisible en haut, apparition après défilement, clic et clavier, mobile 390 px sans débordement, `prefers-reduced-motion`, désactivation. Les sons n'ont pas pu être écoutés dans l'environnement headless, mais leur signal, leur contexte, leurs crêtes et leur volume ont été mesurés.
- **Cartographie des bruitages** : 22/22 en CDP - ouverture/fermeture de menu (deux sons distincts), clic de bouton, survol, ancre de section, lien interne, lien externe, retour explicite, ouverture de fiche produit, ajout et suppression dans la demande, changement de filtre et retour en haut. Les crêtes des nouveaux sons restent sous `0,14` (aucun écrêtage), le mode mouvement réduit neutralise ancre et survol, et aucune exception JS n'est levée.
- **Avis** : formulaire existant avec cinq pots, sélection persistante, note « 4 pots » enregistrée, confirmation dédiée, récupération dans l'admin, absence de publication avant validation, approbation et refus depuis l'interface, archivage vérifié via l'API, affichage de l'avis approuvé (et de sa note) dans la section « Avis clients » de l'accueil, retrait après refus.
- **Produits** : 26/26 sur copie isolée - création avec tous les champs détaillés, galerie, référence unique, modification, publication/dépublication, fiche publique, sélection de deux produits avec quantités et prix figés dans la demande.
- **Demandes et notifications e-mail** : 20/20 sur copie isolée avec mocks ERP/e-mail - adresse initiale, modification, validation d'adresse invalide, test d'envoi réussi, échec de test réellement signalé, persistance après redémarrage, réinitialisation, ERP absent + e-mail configuré (demande envoyée par e-mail, statut honnête sans confirmation ERP), ni ERP ni e-mail (`503` clair), ERP + e-mail (référence ERP et un seul envoi), idempotence sans double envoi, échec e-mail total (`502`, sélection conservée). Le formulaire de contact reste hors de ce circuit (envoi direct à l'ERP).
- **Accents vichy** : captures ciblées à 1440 px et 390 px du ruban « Sélection du moment », de l'invitation d'avis et du panneau CTA ; aucun débordement horizontal, textes toujours posés sur crème ou fond sombre, jamais directement sur le damier.
- **Emplacements publicitaires (API)** : 24/24 sur copie isolée - registre de 11 emplacements, aucune pub par défaut, création de panneau, affectation, emplacement correct, chevauchement refusé, format incompatible refusé, campagne réutilisée sur deux emplacements, désactivation immédiate, changement de panneau, programmation avant/à l'heure, expiration, suppression d'un panneau utilisé bloquée puis libre, bandeau défilant intact.
- **Emplacements publicitaires (rendu)** : 9/9 en CDP - emplacement vide invisible et sans hauteur, panneau au bon endroit avec image et lien fonctionnel, mode aperçu admin avec emplacements libres repérés, mobile 390 px sans débordement, aucune exception JS.
- **Coulis du menu** : 11/11 en CDP – onglet actif marqué, coulis formé sur chacun des 6 onglets sans effet simultané sur les autres, rétraction après sortie de souris, focus clavier visible, mouvement réduit sans transition perceptible, indicateur mobile sur le lien actif sans effet collant au toucher, aucun débordement à 390 px.
- **Localisation & carte** : 6/6 en API (valeurs par défaut réelles, refus sans session, latitude invalide, modification, API publique, persistance après redémarrage) et 13/13 en CDP (Leaflet chargé, coordonnées 45.557242/6.203107, marqueur personnalisé, popup du nom, encart d'adresse, itinéraire prérempli, lien OSM, desktop et mobile sans débordement).
- **Renommage « Actualités & Recettes »** : 46 libellés mis à jour dans les menus, footers, fils d'Ariane et l'admin ; les URL `actualites.html` / `article.html` et les catégories d'articles sont inchangées.
- **Thèmes saisonniers (API)** : 38/38 sur copie isolée - Noël, Nouvel An, Chandeleur, Saint-Valentin, Halloween prioritaire sur Automne, Automne, Été, Printemps, **Pâques vérifiée pour 2026 à 2030**, passages de période, priorité modifiable, mode manuel hors période, mode désactivé, aperçu public même désactivé, création/modification/suppression d'un thème personnalisé, thème fourni non supprimable.
- **Thèmes saisonniers (rendu)** : 15/15 en CDP - classes du thème, animation et intensité, variables de couleurs, décorations header/hero/footer, séparateurs, SVG présents, non bloquants, desktop et mobile 390 px sans débordement, mouvement réduit, thème inconnu sans décoration et apparence normale, aucune exception JS.
- **Introductions festives** : 63/63 en CDP - neuf scènes (Noël, Nouvel An, Chandeleur, Saint-Valentin, Pâques, Halloween, Printemps, Été, Automne) avec banderole, fanions, formes animées, bouton Passer et aucun son automatique ; aperçu forcé non consommateur ; mouvement réduit statique ; mobile sans débordement ; thème persistant après l'intro et en navigation ; échec réseau sans blocage ; aucune exception JS.
- **Rejeu des introductions** : 8/8 sur copie isolée - affichage automatique, aucune clé de période enregistrée, rejeu après actualisation, bouton Passer, thème persistant, aperçu du thème sans introduction automatique, aperçu forcé qui ne laisse aucune clé.
- **Décorations persistantes enrichies** : 33/33 en CDP - 18 formes par zone principale (header, hero, footer), 9 dans la navigation, motif en filigrane dans le hero, séparateurs, sur les 9 thèmes ; aucun débordement desktop ni mobile 390 px ; mouvement réduit sans animation ; captures réelles dans `docs/captures/theme-noel-decorations-desktop.png` et `theme-halloween-mobile.png`.
- **Mobile** : 390 px vérifié sur l'accueil, la page marchés, la fiche produit, le formulaire d'avis et l'admin marchés.

## Licences

- Code du site : projet La Ferme Savoyarde.
- Polices : Google Fonts / Open Font License (Fraunces, Geist, Caveat).
- Photographies : Pexels License (voir `CREDITS.md`).
- Carte : Leaflet (BSD-2-Clause), données © OpenStreetMap contributors (ODbL), géocodage Nominatim (OpenStreetMap).
- Le template **Deux** reste la propriété de son auteur ; ce projet s'en inspire visuellement sans redistribuer ses fichiers.
