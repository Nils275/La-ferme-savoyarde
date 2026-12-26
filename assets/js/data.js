/* =========================================================================
   Contenus du site - La Ferme Savoyarde
   -------------------------------------------------------------------------
   Source unique et administrable des contenus.
   L'ERP pourra alimenter tout ou partie de ces données (voir CONTENT_API_URL
   dans config.js) sans changer le code des pages.

   FORME D'UN PRODUIT (products)
   {
     id: "identifiant-unique",
     slug: "nom-du-produit",
     name: "Nom du produit",
     category: "confitures" | "saisons" | "coffrets",
     image: "assets/images/...jpg",
     gallery: ["assets/images/...jpg"],
     description: "Description courte",
     longDescription: "Texte de la fiche produit",
     ingredients: ["Fraise", "Sucre de canne"],
     weight: "220 g",
     price: 7.5,                 // null si prix non publié
     availability: "available" | "made_to_order" | "out_of_stock" | "unknown",
     types: ["fruits-rouges"],  // filtres du catalogue (optionnel)
     soldOut: false,
     published: true,
     placeholder: false        // true = contenu d'illustration à remplacer
   }

   Ne jamais publier de produit, prix ou disponibilité non confirmés :
   laisser price: null et availability: "unknown" en attendant l'ERP.
   ========================================================================= */
window.LFS_DATA = {
  site: {
    name: "La Ferme Savoyarde",
    tagline: "Confitures artisanales",
    artisan: "Vanessa Châtelain",
    city: "Chamousset",
    region: "Savoie",
    country: "France",
    email: null,
    phone: null,
    social: []
  },

  categories: [
    {
      id: "confitures",
      name: "Confitures",
      description: "Mes pots préparés au fil des fruits et des envies.",
      image: "assets/images/categorie-confitures.jpg"
    },
    {
      id: "saisons",
      name: "Sélections de saison",
      description: "Des fruits du moment réunis en sélections gourmandes.",
      image: "assets/images/categorie-saison.jpg"
    },
    {
      id: "coffrets",
      name: "Coffrets et assortiments",
      description: "Pour partager un peu de Savoie autour d'une table.",
      image: "assets/images/categorie-coffrets.jpg"
    }
  ],

  /* Aucun produit confirmé à ce jour : le catalogue se remplit depuis l'ERP. */
  products: [
    { id: "cedrat-360-g", name: "Cédrat", weight: "360 g", price: 5.5, category: "saisons", line: "Nouveautés & séries limitées" },
    { id: "cerise-noire-kirsch-360-g", name: "Cerise noire kirsch", weight: "360 g", price: 5.5, category: "saisons", line: "Nouveautés & séries limitées" },
    { id: "choco-poire", name: "Choco poire", price: 5.5, category: "saisons", line: "Nouveautés & séries limitées" },
    { id: "abricot-tonka-360-g", name: "Abricot tonka", weight: "360 g", price: 5.5, category: "saisons", line: "Nouveautés & séries limitées" },
    { id: "ananas-360-g", name: "Ananas", weight: "360 g", price: 5.5, category: "saisons", line: "Nouveautés & séries limitées" },
    { id: "banane-vanille", name: "Banane vanille", price: 5.5, category: "saisons", line: "Nouveautés & séries limitées" },
    { id: "banane-chocolat-cacahuete", name: "Banane chocolat cacahuète", price: 5.5, category: "saisons", line: "Nouveautés & séries limitées" },
    { id: "pomme-generi-360-g", name: "Pomme Généri", weight: "360 g", price: 5.5, category: "saisons", line: "Nouveautés & séries limitées" },
    { id: "coquelicot-230-g", name: "Coquelicot", weight: "230 g", price: 4.5, category: "saisons", line: "Nouveautés & séries limitées" },
    { id: "gingembre-230-g", name: "Gingembre", weight: "230 g", price: 4.5, category: "saisons", line: "Nouveautés & séries limitées" },
    { id: "douceur-d-automne-360-g", name: "Douceur d'automne", weight: "360 g", price: 6.5, category: "saisons", line: "Nouveautés & séries limitées", ingredients: ["Pommes caramélisées","Noix","Noisettes","Amandes"] },
    { id: "pomme-rhum-vanille-360-g", name: "Pomme rhum vanille", weight: "360 g", price: 6.5, category: "saisons", line: "Nouveautés & séries limitées" },
    { id: "mojito-250-g", name: "Mojito", weight: "250 g", price: 6, category: "saisons", line: "Nouveautés & séries limitées", ingredients: ["Citron vert","Menthe","Rhum"] },
    { id: "spritz-250-g", name: "Spritz", weight: "250 g", price: 6, category: "saisons", line: "Nouveautés & séries limitées", ingredients: ["Orange","Apérol"] },
    { id: "pina-colada-250-g", name: "Pina colada", weight: "250 g", price: 6, category: "saisons", line: "Nouveautés & séries limitées", ingredients: ["Ananas","Coco","Rhum"] },
    { id: "abricot-romarin-120-g", name: "Abricot romarin", weight: "120 g", price: 3, category: "saisons", line: "Plateau de fromage" },
    { id: "cerise-noire-piment-d-espelette-120-g", name: "Cerise noire piment d'Espelette", weight: "120 g", price: 3, category: "saisons", line: "Plateau de fromage" },
    { id: "tomate-verte-epices-120-g", name: "Tomate verte épices", weight: "120 g", price: 3, category: "saisons", line: "Plateau de fromage" },
    { id: "citron-360-g", name: "Citron", weight: "360 g", price: 5.5, line: "Agrumes" },
    { id: "mandarine-360-g", name: "Mandarine", weight: "360 g", price: 5.5, line: "Agrumes" },
    { id: "orange-360-g", name: "Orange", weight: "360 g", price: 5.5, line: "Agrumes" },
    { id: "orange-amere-360-g", name: "Orange amère", weight: "360 g", price: 5.5, line: "Agrumes" },
    { id: "bourgeon-de-sapin-360-g", name: "Bourgeon de sapin", weight: "360 g", price: 5.5, line: "Gelées" },
    { id: "edelweiss-360-g", name: "Edelweiss", weight: "360 g", price: 8.5, line: "Gelées" },
    { id: "genepi-360-g", name: "Génépi", weight: "360 g", price: 5.5, line: "Gelées" },
    { id: "pissenlit-360-g", name: "Pissenlit", weight: "360 g", price: 5.5, line: "Gelées" },
    { id: "vin-chaud-myrtille-360-g", name: "Vin chaud myrtille", weight: "360 g", price: 5.5, line: "Gelées" },
    { id: "abricot-360-g", name: "Abricot", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "abricot-peche-cannelle-360-g", name: "Abricot pêche cannelle", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "ananas-coco-360-g", name: "Ananas coco", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "ananas-mangue-360-g", name: "Ananas mangue", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "chataigne-370-g", name: "Châtaigne", weight: "370 g", price: 6.9, line: "Fruits jaunes" },
    { id: "coing-360-g", name: "Coing", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "figue-360-g", name: "Figue", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "kiwi-fraise-360-g", name: "Kiwi fraise", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "kiwi-mangue-360-g", name: "Kiwi mangue", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "mangue-360-g", name: "Mangue", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "melon-360-g", name: "Melon", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "melon-abricot-360-g", name: "Melon abricot", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "melon-citron-360-g", name: "Melon citron", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "mirabelle-360-g", name: "Mirabelle", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "peche-360-g", name: "Pêche", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "peche-de-vigne-360-g", name: "Pêche de vigne", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "peche-gingembre-360-g", name: "Pêche gingembre", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "poire-noix-gingembre-360-g", name: "Poire noix gingembre", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "poire-pamplemousse-360-g", name: "Poire pamplemousse", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "poire-poivre-sichuan-360-g", name: "Poire poivre sichuan", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "poire-williams-360-g", name: "Poire williams", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "pomme-cannelle-360-g", name: "Pomme cannelle", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "quetsche-360-g", name: "Quetsche", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "reine-claude-360-g", name: "Reine claude", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "rhubarbe-360-g", name: "Rhubarbe", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "tomate-verte-360-g", name: "Tomate verte", weight: "360 g", price: 5.5, line: "Fruits jaunes" },
    { id: "4-fruits-rouges-360-g", name: "4 fruits rouges", weight: "360 g", price: 5.5, line: "Fruits rouges" },
    { id: "cassis-360-g", name: "Cassis", weight: "360 g", price: 5.5, line: "Fruits rouges" },
    { id: "cassis-pain-d-epices-360-g", name: "Cassis pain d'épices", weight: "360 g", price: 5.5, line: "Fruits rouges" },
    { id: "cerise-noire-360-g", name: "Cerise noire", weight: "360 g", price: 5.5, line: "Fruits rouges" },
    { id: "fraise-360-g", name: "Fraise", weight: "360 g", price: 5.5, line: "Fruits rouges" },
    { id: "fraise-rhubarbe-360-g", name: "Fraise rhubarbe", weight: "360 g", price: 5.5, line: "Fruits rouges" },
    { id: "framboise-360-g", name: "Framboise", weight: "360 g", price: 5.5, line: "Fruits rouges" },
    { id: "framboise-epepinee-360-g", name: "Framboise épépinée", weight: "360 g", price: 6.5, line: "Fruits rouges" },
    { id: "framboise-rose-gingembre-360-g", name: "Framboise rose gingembre", weight: "360 g", price: 5.5, line: "Fruits rouges" },
    { id: "fruits-des-bois-360-g", name: "Fruits des bois", weight: "360 g", price: 5.5, line: "Fruits rouges" },
    { id: "gratte-cul-360-g", name: "Gratte-cul", weight: "360 g", price: 5.5, line: "Fruits rouges" },
    { id: "griotte-360-g", name: "Griotte", weight: "360 g", price: 5.5, line: "Fruits rouges" },
    { id: "groseille-360-g", name: "Groseille", weight: "360 g", price: 5.5, line: "Fruits rouges" },
    { id: "groseille-griotte-360-g", name: "Groseille griotte", weight: "360 g", price: 5.5, line: "Fruits rouges" },
    { id: "mure-360-g", name: "Mûre", weight: "360 g", price: 5.5, line: "Fruits rouges" },
    { id: "myrtille-sauvage-360-g", name: "Myrtille sauvage", weight: "360 g", price: 6, line: "Fruits rouges" },
    { id: "bourgeon-de-sapin-230-g", name: "Bourgeon de sapin", weight: "230 g", price: 4.5, line: "Pots 230 g" },
    { id: "edelweiss-230-g", name: "Edelweiss", weight: "230 g", price: 5.5, line: "Pots 230 g" },
    { id: "genepi-230-g", name: "Génépi", weight: "230 g", price: 4.5, line: "Pots 230 g" },
    { id: "pissenlit-230-g", name: "Pissenlit", weight: "230 g", price: 4.5, line: "Pots 230 g" },
    { id: "4-fruits-rouges-230-g", name: "4 fruits rouges", weight: "230 g", price: 4.5, line: "Pots 230 g" },
    { id: "framboise-230-g", name: "Framboise", weight: "230 g", price: 4.5, line: "Pots 230 g" },
    { id: "gratte-cul-230-g", name: "Gratte-cul", weight: "230 g", price: 4.5, line: "Pots 230 g" },
    { id: "mure-230-g", name: "Mûre", weight: "230 g", price: 4.5, line: "Pots 230 g" },
    { id: "myrtille-sauvage-230-g", name: "Myrtille sauvage", weight: "230 g", price: 5, line: "Pots 230 g" },
    { id: "myrtille-sauvage-850-g", name: "Myrtille sauvage", weight: "850 g", price: 11.5, line: "Pots 850 g" },
    { id: "trio-de-saveurs-des-montagnes-3-x-120-g", name: "Trio de saveurs des montagnes", weight: "3 x 120 g", price: 8.5, category: "coffrets", line: "Trio", description: "Trois saveurs différentes typiques de nos montagnes." }
  ],

  /* Articles éditoriaux de présentation, à remplacer par les vraies
     actualités de La Ferme Savoyarde. Aucune date de publication n'est affichée
     tant qu'elle n'est pas fournie. */
  posts: [
    {
      id: "post-degustation",
      slug: "trois-facons-de-deguster-une-confiture",
      title: "Trois façons de déguster une confiture artisanale",
      category: "Idées de dégustation",
      date: null,
      image: "assets/images/blog-degustation.jpg",
      excerpt: "Sur une tartine, avec un fromage frais ou à la cuillère : quelques idées simples pour profiter d'un pot.",
      featured: true,
      body: [
        { type: "p", text: "Un pot de confiture ne se résume pas au petit-déjeuner. Selon le fruit et la texture, il peut accompagner un goûter, une assiette de fromage ou un dessert improvisé." },
        { type: "h2", text: "Sur une tartine, évidemment" },
        { type: "p", text: "Le pain de campagne grillé reste l'allié naturel d'une confiture artisanale. Une couche généreuse, un peu de beurre si l'on aime le contraste, et le tour est joué." },
        { type: "h2", text: "Avec un fromage frais" },
        { type: "p", text: "Une confiture de fruits rouges avec un fromage frais légèrement acidulé crée un équilibre étonnant. Essayez aussi avec un yaourt nature pour un dessert rapide." },
        { type: "h2", text: "À la cuillère, sans détour" },
        { type: "p", text: "Certaines confitures se suffisent à elles-mêmes. Une cuillère, un fauteuil, et l'on retrouve le goût du fruit comme au premier jour." },
        { type: "quote", text: "La meilleure façon de déguster une confiture, c'est celle qui vous fait plaisir." }
      ]
    },
    {
      id: "post-fruits",
      slug: "framboise-fraise-abricot-ce-qui-change",
      title: "Framboise, fraise, abricot : ce qui change en confiture",
      category: "Présentation des fruits",
      date: null,
      image: "assets/images/blog-fruits.jpg",
      excerpt: "Chaque fruit apporte sa couleur, son acidité et sa texture. Petit tour des classiques d'un pot.",
      featured: false,
      body: [
        { type: "p", text: "Framboise, fraise, abricot : derrière la même envie de confiture, chaque fruit raconte une histoire différente. Sa teneur en pectine, son acidité et sa maturité changent tout." },
        { type: "h2", text: "La framboise, vive et parfumée" },
        { type: "p", text: "La framboise apporte une acidité franche et un parfum qui s'exprime vite. Ses petits pépins donnent une texture bien à elle, que certains adorent et d'autres préfèrent lisser." },
        { type: "h2", text: "La fraise, douce et généreuse" },
        { type: "p", text: "Plus sucrée, la fraise demande un peu d'acidité pour ne pas devenir écœurante. Une pointe de citron suffit souvent à lui redonner son éclat." },
        { type: "h2", text: "L'abricot, fondant et doré" },
        { type: "p", text: "L'abricot se tient bien à la cuisson et donne des pots ambrés, à la chair fondante. Il aime les amandes, la vanille et les épices douces." },
        { type: "quote", text: "Le fruit décide de la couleur, du parfum et de la texture : le reste, c'est une affaire de goût." }
      ]
    },
    {
      id: "post-rituel",
      slug: "le-petit-rituel-du-pot-quon-ouvre",
      title: "Le petit rituel du pot qu'on ouvre",
      category: "Gourmandises",
      date: null,
      image: "assets/images/blog-atelier.jpg",
      excerpt: "Le bruit du couvercle, la première cuillère, le pot posé au milieu de la table : un plaisir tout simple.",
      featured: false,
      body: [
        { type: "p", text: "Il y a un moment que les confitures partagent avec peu d'aliments : celui de l'ouverture. Le couvercle cède, le parfum monte, et l'on cherche déjà une cuillère." },
        { type: "h2", text: "Un pot, plusieurs instants" },
        { type: "p", text: "Le premier matin, on l'ouvre avec précaution. Les jours suivants, on y revient au goûter, puis sur une tartine avant de partir. Chaque pot accompagne finalement plusieurs moments de vie." },
        { type: "h2", text: "La question du partage" },
        { type: "p", text: "Rien ne vaut un pot posé au milieu de la table, entre deux tasses et quelques tranches de pain. C'est souvent comme cela que les discussions commencent." },
        { type: "quote", text: "Un pot bien rempli, c'est un prétexte pour rester un peu plus longtemps à table." }
      ]
    }
  ],

  /* Aucun avis confirmé à ce jour. Ne jamais générer de faux témoignages.
     Forme attendue : { quote, author, city, rating (optionnel), date } */
  testimonials: [],

  faqs: [
    {
      id: "ou-fabriquees",
      question: "Où sont fabriquées les confitures ?",
      answer: "Mes confitures sont préparées à Chamousset, en Savoie."
    },
    {
      id: "decouvrir",
      question: "Comment découvrir les différentes confitures ?",
      answer: "La page Nos confitures présente les pots publiés, avec leur description, leurs ingrédients, leur contenance et leur prix lorsqu'il est renseigné. Vous pouvez aussi m'écrire via le formulaire de contact."
    },
    {
      id: "contacter",
      question: "Comment vous contacter ?",
      answer: "Le formulaire de contact est le moyen le plus direct : choisissez le type de demande, écrivez votre message et je vous répondrai."
    },
    {
      id: "demande",
      question: "Comment effectuer une demande ?",
      answer: "Rendez-vous sur la page Contact, sélectionnez un type de demande (renseignement, coffret, avis, autre) et détaillez votre besoin. Une référence de demande vous est affichée après l'envoi."
    },
    {
      id: "renseignements",
      question: "Comment obtenir des renseignements sur les produits ?",
      answer: "Chaque fiche produit regroupe les informations disponibles. Pour une question précise (ingrédients, disponibilité, coffret), utilisez le formulaire en précisant le pot concerné."
    }
  ],

  postCategories: [
    "Actualités de la ferme",
    "Présentation des fruits",
    "Idées de dégustation",
    "Recettes",
    "Nouveautés"
  ]
};
