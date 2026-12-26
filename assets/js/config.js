/* =========================================================================
   Configuration PUBLIQUE du site - aucun secret ne doit figurer ici.
   -------------------------------------------------------------------------
   ERP_API_URL        : adresse de l'API publique de l'ERP (ex. https://erp.exemple.fr)
   ERP_CONTACT_PATH   : chemin de réception des demandes de contact
   ERP_TIMEOUT_MS     : délai maximal d'attente de l'ERP
   CONTENT_API_URL    : URL JSON optionnelle qui fournit produits/articles
                        (même forme que window.LFS_DATA : { products, posts, ... })
   Le navigateur ne doit jamais recevoir de clé secrète : si l'API de l'ERP
   exige une authentification, passer par un proxy côté serveur.
   ========================================================================= */
window.LFS_CONFIG = {
  /* Une variable globale injectée au déploiement peut prendre le relais. */
  ERP_API_URL: window.LFS_ERP_API_URL || "",
  ERP_CONTACT_PATH: "/api/public/contact-requests",
  ERP_TIMEOUT_MS: 15000,
  CONTENT_API_URL: window.LFS_CONTENT_API_URL || "/api/catalogue",
  CONTENT_TIMEOUT_MS: 8000,
  /* Service serveur qui enregistre la demande dans l'ERP puis notifie Vanessa.
     Jamais de clé ERP ou e-mail dans ce fichier public. */
  REQUEST_API_URL: "/api/demandes",
  REQUEST_TIMEOUT_MS: 30000
};
