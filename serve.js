/* =========================================================================
   Serveur de La Ferme Savoyarde
   - sert le site statique ;
   - reçoit les demandes du formulaire (POST /api/demandes) ;
   - enregistre la demande dans l'ERP (POST {ERP_API_URL}/api/public/demandes) ;
   - notifie Vanessa par e-mail (API e-mail côté serveur) ;
   - relance l'e-mail si nécessaire, sans recréer la demande.

   Démarrage : node serve.js
   Variables d'environnement : voir env.example (aucun secret dans le navigateur).
   ========================================================================= */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const net = require("node:net");
const tls = require("node:tls");

/* Charge un fichier .env local (jamais servi : voir serveStatic). Les
   variables déjà définies dans l'environnement restent prioritaires. */
(function loadEnvFile() {
  try {
    const file = path.join(__dirname, ".env");
    if (!fs.existsSync(file)) return;
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match) continue;
      let value = match[2].trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
      if (typeof process.env[match[1]] === "undefined") process.env[match[1]] = value;
    }
  } catch (error) {
    console.warn("[env] fichier .env illisible :", error.message);
  }
})();

const { createAdmin, getEmailRecipient } = require("./admin-server");

const root = __dirname;
const port = Number(process.env.PORT) || 4173;

const config = {
  erpUrl: (process.env.ERP_API_URL || "").replace(/\/+$/, ""),
  erpKey: process.env.ERP_API_KEY || "",
  erpContactPath: process.env.ERP_CONTACT_PATH || "/api/public/contact-requests",
  erpTimeout: Number(process.env.ERP_TIMEOUT_MS) || 15000,
  emailProvider: (process.env.EMAIL_PROVIDER || "generic").toLowerCase(),
  emailUrl: process.env.EMAIL_API_URL || "",
  emailKey: process.env.EMAIL_API_KEY || "",
  emailFrom: process.env.EMAIL_FROM || "",
  emailTo: process.env.EMAIL_TO || "",
  /* Envoi direct par SMTP (ex. Gmail smtp.gmail.com:587 avec mot de passe
     d'application). Aucun secret ne transite par le navigateur. */
  smtpHost: process.env.SMTP_HOST || "",
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpSecure: /^(1|true|yes)$/i.test(process.env.SMTP_SECURE || "") || Number(process.env.SMTP_PORT) === 465,
  smtpStarttls: !/^(0|false|no)$/i.test(process.env.SMTP_STARTTLS || ""),
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || process.env.SMTP_PASSWORD || "",
  emailTimeout: Number(process.env.EMAIL_TIMEOUT_MS) || 10000,
  retryBase: Number(process.env.EMAIL_RETRY_BASE_MS) || 30000,
  logFile: process.env.NOTIFICATION_LOG || path.join(root, "logs", "notifications.log")
};

const apiEmailConfigured = Boolean(config.emailUrl && config.emailKey && config.emailFrom);
const smtpConfigured = Boolean(config.smtpHost && config.smtpUser && config.smtpPass);
const emailConfigured = apiEmailConfigured || smtpConfigured;
const erpConfigured = Boolean(config.erpUrl);

/* ---------------------------------------------------------------- Utils */
class HttpError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.status = status;
    this.code = code || "ERROR";
    this.details = details;
  }
}

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}

function clean(value, max) {
  return typeof value === "string" ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max) : "";
}

function readJson(req, limit = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) { reject(new HttpError(413, "Demande trop volumineuse.")); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch (e) { reject(new HttpError(400, "Le contenu envoyé n'est pas un JSON valide.")); }
    });
    req.on("error", reject);
  });
}

/* ------------------------------------------------------- Journal notifications */
async function logNotification(reference, status, detail) {
  const line = JSON.stringify({ at: new Date().toISOString(), reference, status, detail: detail || undefined }) + "\n";
  try {
    await fs.promises.mkdir(path.dirname(config.logFile), { recursive: true });
    await fs.promises.appendFile(config.logFile, line, "utf8");
  } catch (e) {
    console.error("[notification-log] écriture impossible :", e.message);
  }
  console.log("[notification]", reference, status, detail || "");
}

/* ------------------------------------------------------------- Validation */
const REQUEST_TYPES = ["renseignements", "produits", "personnalisee", "autre"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validatePayload(payload) {
  if (!payload || typeof payload !== "object") throw new HttpError(400, "Demande invalide.");
  const customer = payload.customer && typeof payload.customer === "object" ? payload.customer : {};
  const fields = {};
  const firstName = clean(customer.firstName, 80);
  const lastName = clean(customer.lastName, 80);
  const email = clean(customer.email, 200);
  const phone = clean(customer.phone, 40);
  if (firstName.length < 2) fields.firstName = "Prénom requis.";
  if (lastName.length < 2) fields.lastName = "Nom requis.";
  if (!EMAIL_RE.test(email)) fields.email = "Adresse e-mail invalide.";
  if (!REQUEST_TYPES.includes(payload.requestType)) fields.requestType = "Type de demande invalide.";
  if (payload.consent !== true) fields.consent = "Consentement requis.";

  /* Un avis est une demande modérée : note de 1 à 5 pots + commentaire. */
  let review = null;
  if (payload.review && typeof payload.review === "object") {
    const rating = parseInt(payload.review.rating, 10);
    const comment = clean(payload.review.comment || payload.message, 4000);
    if (!(rating >= 1 && rating <= 5)) fields.rating = "Merci de choisir une note de 1 à 5 pots.";
    if (comment.length < 10) fields.reviewComment = "Votre avis doit contenir au moins 10 caractères.";
    review = { rating, comment };
  } else if (!Array.isArray(payload.items) || payload.items.length === 0) {
    fields.items = "Sélection vide.";
  }
  if (Array.isArray(payload.items) && payload.items.length > 200) fields.items = "Trop de produits dans la demande.";

  const items = (Array.isArray(payload.items) ? payload.items : []).map((item) => {
    /* Prix applicable au moment de la sélection : conservé avec la demande,
       jamais recalculé ensuite. Une valeur absente ou invalide reste nulle. */
    const rawPrice = item && item.price;
    let price = null;
    if (rawPrice !== null && typeof rawPrice !== "undefined" && rawPrice !== "") {
      const number = Number(rawPrice);
      if (isFinite(number) && number >= 0 && number <= 10000) price = Math.round(number * 100) / 100;
    }
    return {
      id: clean(item && item.id, 120),
      name: clean(item && item.name, 160),
      weight: clean(item && item.weight, 60) || null,
      unit: clean(item && item.unit, 40) || null,
      price,
      quantity: Math.min(99, Math.max(1, parseInt(item && item.quantity, 10) || 1))
    };
  }).filter((item) => item.id && item.name);

  if (!review && !items.length) fields.items = "Sélection invalide.";
  if (Object.keys(fields).length) {
    const error = new HttpError(400, "Certains champs de la demande sont invalides.", "VALIDATION", fields);
    throw error;
  }

  const now = new Date().toISOString();
  const isoOr = (value) => { const d = new Date(value); return isNaN(d.getTime()) ? now : d.toISOString(); };
  return {
    customer: { firstName, lastName, email, phone: phone || null },
    requestType: payload.requestType,
    message: clean(payload.message, 5000),
    items,
    review,
    submittedAt: isoOr(payload.submittedAt),
    consentAt: isoOr(payload.consentAt),
    idempotencyKey: clean(payload.idempotencyKey, 200),
    locale: "fr-FR",
    page: clean(payload.page, 2000)
  };
}

/* ------------------------------------------------------------------- ERP */
async function sendToErp(data, idempotencyKey) {
  if (!erpConfigured) throw new HttpError(503, "Le service de réception des demandes n'est pas configuré (ERP_API_URL manquant).", "ERP_NOT_CONFIGURED");

  /* Contrat supposé de l'API publique : à ajuster ici si l'ERP diffère. */
  const erpPayload = {
    origin: "site_internet",
    submittedAt: data.submittedAt,
    customer: data.customer,
    requestType: data.requestType,
    message: data.message || null,
    review: data.review ? { rating: data.review.rating, comment: data.review.comment } : undefined,
    consent: true,
    consentAt: data.consentAt,
    items: data.items.map((item) => ({
      id: item.id,
      name: item.name,
      weight: item.weight,
      unit: item.unit,
      price: item.price,
      quantity: item.quantity
    })),
    metadata: { locale: data.locale, page: data.page }
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.erpTimeout);
  let response;
  try {
    response = await fetch(config.erpUrl + "/api/public/demandes", {
      method: "POST",
      headers: Object.assign({
        "Content-Type": "application/json",
        Accept: "application/json",
        "Idempotency-Key": idempotencyKey
      }, config.erpKey ? { Authorization: "Bearer " + config.erpKey } : {}),
      body: JSON.stringify(erpPayload),
      signal: controller.signal
    });
  } catch (error) {
    if (error.name === "AbortError") throw new HttpError(504, "L'ERP met trop de temps à répondre.", "ERP_TIMEOUT");
    throw new HttpError(502, "Impossible de joindre l'ERP de La Ferme Savoyarde.", "ERP_UNREACHABLE");
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch (e) { body = null; }
  if (!response.ok) {
    throw new HttpError(502, "L'ERP n'a pas accepté la demande (HTTP " + response.status + ").", "ERP_REJECTED", body);
  }
  const reference = body && (
    body.reference || body.requestReference ||
    (body.data && (body.data.reference || body.data.requestReference || body.data.id)) ||
    body.id
  );
  if (!reference) throw new HttpError(502, "L'ERP n'a pas renvoyé de référence pour la demande.", "ERP_NO_REFERENCE");
  return { reference: String(reference), raw: body };
}

/* ----------------------------------------------------------------- E-mail */
const TYPE_LABELS = { renseignements: "Renseignements", produits: "Demande de produits", personnalisee: "Demande personnalisée", autre: "Autre" };
const EURO = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
function euro(value) { return typeof value === "number" ? EURO.format(value) : ""; }

function emailSubject(request) {
  return "Nouvelle demande client – La Ferme Savoyarde – " + request.reference;
}

function emailText(request) {
  const lines = [];
  lines.push("Bonjour Vanessa,", "");
  lines.push("Tu as reçu une nouvelle demande depuis le site internet de La Ferme Savoyarde.", "");
  lines.push("INFORMATIONS CLIENT");
  lines.push("- Prénom et nom : " + request.customer.firstName + " " + request.customer.lastName);
  lines.push("- Adresse e-mail : " + request.customer.email);
  lines.push("- Téléphone : " + (request.customer.phone || "non renseigné"));
  lines.push("- Type de demande : " + (TYPE_LABELS[request.requestType] || request.requestType), "");
  lines.push("PRODUITS SÉLECTIONNÉS");
  request.items.forEach((item) => {
    const details = [item.weight, item.unit, euro(item.price)].filter(Boolean).join(" · ");
    lines.push("- " + item.quantity + " × " + item.name + (details ? " (" + details + ")" : ""));
  });
  lines.push("", "MESSAGE DU CLIENT");
  lines.push(request.message || "(aucun message)", "");
  lines.push("RÉFÉRENCE");
  lines.push(request.reference, "");
  lines.push(request.erpRecorded === false
    ? "Cette demande n'a pas pu être enregistrée dans l'ERP : elle t'a été transmise uniquement par e-mail."
    : "Retrouve cette demande dans l'ERP, module « Demandes entrantes », avec cette référence.");
  return lines.join("\n");
}

function emailHtml(request) {
  const rows = request.items.map((item) => (
    '<tr>' +
      '<td style="padding:10px 0;border-bottom:1px solid #e6d5c0;font-family:Georgia,serif;font-size:15px;color:#3f2a1e;">' + escapeHtml(item.name) +
        ([item.weight, item.unit, euro(item.price)].filter(Boolean).length
          ? '<span style="font-family:Arial,sans-serif;font-size:11px;color:#6e5646;"> · ' + escapeHtml([item.weight, item.unit, euro(item.price)].filter(Boolean).join(" · ")) + '</span>'
          : '') +
      '</td>' +
      '<td style="padding:10px 0;border-bottom:1px solid #e6d5c0;text-align:right;font-family:Arial,sans-serif;font-size:12px;font-weight:bold;color:#661b2a;">× ' + item.quantity + '</td>' +
    '</tr>'
  )).join("");

  return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>' + escapeHtml(emailSubject(request)) + '</title></head>' +
    '<body style="margin:0;padding:24px 12px;background:#f3e8d8;">' +
      '<div style="max-width:620px;margin:0 auto;background:#fff3e3;border-radius:22px;overflow:hidden;">' +
        '<div style="background:#661b2a;padding:28px 32px;color:#fff3e3;">' +
          '<p style="margin:0;font-family:Arial,sans-serif;font-size:10px;letter-spacing:.22em;text-transform:uppercase;opacity:.8;">La Ferme Savoyarde · Chamousset</p>' +
          '<h1 style="margin:8px 0 0;font-family:Georgia,serif;font-weight:normal;font-size:29px;line-height:1.1;">Nouvelle demande client</h1>' +
          '<p style="margin:10px 0 0;font-family:Arial,sans-serif;font-size:12px;letter-spacing:.08em;">Référence : <strong>' + escapeHtml(request.reference) + '</strong></p>' +
        '</div>' +
        '<div style="padding:28px 32px;color:#3f2a1e;">' +
          '<p style="margin:0 0 14px;font-family:Georgia,serif;font-size:16px;">Bonjour Vanessa,</p>' +
          '<p style="margin:0 0 22px;font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#6e5646;">Tu as reçu une nouvelle demande depuis le site internet de La Ferme Savoyarde.</p>' +
          '<h2 style="margin:0 0 10px;font-family:Arial,sans-serif;font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:#661b2a;">Informations client</h2>' +
          '<table style="width:100%;border-collapse:collapse;font-family:Arial,sans-serif;font-size:13px;line-height:1.7;color:#3f2a1e;">' +
            '<tr><td style="padding:2px 0;color:#6e5646;width:150px;">Prénom et nom</td><td>' + escapeHtml(request.customer.firstName + " " + request.customer.lastName) + '</td></tr>' +
            '<tr><td style="padding:2px 0;color:#6e5646;">Adresse e-mail</td><td>' + escapeHtml(request.customer.email) + '</td></tr>' +
            '<tr><td style="padding:2px 0;color:#6e5646;">Téléphone</td><td>' + escapeHtml(request.customer.phone || "Non renseigné") + '</td></tr>' +
            '<tr><td style="padding:2px 0;color:#6e5646;">Type de demande</td><td>' + escapeHtml(TYPE_LABELS[request.requestType] || request.requestType) + '</td></tr>' +
          '</table>' +
          '<h2 style="margin:26px 0 4px;font-family:Arial,sans-serif;font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:#661b2a;">Produits sélectionnés</h2>' +
          '<table style="width:100%;border-collapse:collapse;">' + rows + '</table>' +
          '<h2 style="margin:26px 0 8px;font-family:Arial,sans-serif;font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:#661b2a;">Message du client</h2>' +
          '<div style="padding:14px 16px;background:#f7ecdc;border-radius:12px;font-family:Arial,sans-serif;font-size:13px;line-height:1.6;white-space:pre-wrap;">' + escapeHtml(request.message || "Aucun message complémentaire.") + '</div>' +
          '<h2 style="margin:26px 0 8px;font-family:Arial,sans-serif;font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:#661b2a;">Référence</h2>' +
          '<p style="margin:0;font-family:Georgia,serif;font-size:18px;color:#661b2a;"><strong>' + escapeHtml(request.reference) + '</strong></p>' +
          '<p style="margin:10px 0 0;font-family:Arial,sans-serif;font-size:12px;line-height:1.6;color:#6e5646;">' + (request.erpRecorded === false ? "Cette demande n'a pas pu être enregistrée dans l'ERP : elle t'a été transmise uniquement par e-mail." : "Retrouve cette demande dans l'ERP, module « Demandes entrantes », avec cette référence.") + '</p>' +
        '</div>' +
        '<div style="padding:16px 32px;background:#f0dfc7;font-family:Arial,sans-serif;font-size:11px;color:#6e5646;">Site internet de La Ferme Savoyarde · Chamousset, Savoie</div>' +
      '</div>' +
    '</body></html>';
}

/* ------------------------------------------------- Envoi SMTP (léger) */
function smtpHeader(value) { return String(value || "").replace(/[\r\n]+/g, " ").trim(); }
function extractMailbox(value) {
  const text = smtpHeader(value);
  const match = text.match(/<([^>]+)>/);
  return match ? match[1].trim() : text;
}
function encodeMailSubject(value) {
  const text = smtpHeader(value);
  if (/^[\x20-\x7e]*$/.test(text)) return text;
  return "=?utf-8?B?" + Buffer.from(text, "utf8").toString("base64") + "?=";
}
function wrapBase64(text) {
  return (Buffer.from(String(text || ""), "utf8").toString("base64").match(/.{1,76}/g) || [""]).join("\r\n");
}

function sendViaSmtp({ from, to, subject, text, html, replyTo }) {
  return new Promise((resolve, reject) => {
    const host = config.smtpHost;
    const port = config.smtpPort;
    let socket = config.smtpSecure ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
    let partial = "";
    let queued = [];
    let waiter = null;
    let settled = false;
    const timer = setTimeout(() => fail(new Error("Délai SMTP dépassé")), Math.max(5000, config.emailTimeout));

    function fail(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket.destroy(); } catch (e) {}
      reject(error);
    }
    function pushLine(line) {
      if (waiter) {
        waiter.lines.push(line);
        if (/^\d{3}( |$)/.test(line)) {
          const done = waiter;
          waiter = null;
          done.resolve({ code: Number(line.slice(0, 3)), raw: done.lines.join("\n") });
        }
      } else {
        queued.push(line);
      }
    }
    function onData(chunk) {
      partial += chunk.toString("utf8");
      let index;
      while ((index = partial.indexOf("\n")) >= 0) {
        pushLine(partial.slice(0, index).replace(/\r$/, ""));
        partial = partial.slice(index + 1);
      }
    }
    function attach(sock) {
      sock.on("data", onData);
      sock.on("error", fail);
    }
    function readReply() {
      return new Promise((res) => {
        if (queued.length) {
          const lines = [];
          let line;
          while (queued.length && !/^\d{3}( |$)/.test(lines[lines.length - 1] || "")) {
            line = queued.shift();
            lines.push(line);
            if (/^\d{3}( |$)/.test(line)) break;
          }
          if (lines.length && /^\d{3}( |$)/.test(lines[lines.length - 1])) {
            res({ code: Number(lines[lines.length - 1].slice(0, 3)), raw: lines.join("\n") });
            return;
          }
          waiter = { lines, resolve: res };
          return;
        }
        waiter = { lines: [], resolve: res };
      });
    }
    function expect(reply, codes, stage) {
      if (!codes.includes(reply.code)) {
        throw new Error("SMTP " + stage + " : réponse " + reply.code + " " + (reply.raw.split("\n").pop() || "").slice(0, 120));
      }
      return reply;
    }
    function command(text) {
      return new Promise((res, rej) => {
        const replyPromise = readReply();
        socket.write(text + "\r\n", (error) => { if (error) rej(error); });
        replyPromise.then(res, rej);
      });
    }
    function upgradeToTls() {
      return new Promise((res, rej) => {
        const plain = socket;
        plain.removeAllListeners("data");
        plain.removeAllListeners("error");
        const secureSocket = tls.connect({ socket: plain, servername: host }, () => res());
        secureSocket.once("error", rej);
        socket = secureSocket;
        attach(socket);
      });
    }

    async function run() {
      attach(socket);
      expect(await readReply(), [220], "connexion");
      let reply = expect(await command("EHLO lfs.local"), [250], "EHLO");
      let extensions = reply.raw.toUpperCase();
      if (!config.smtpSecure && config.smtpStarttls && extensions.includes("STARTTLS")) {
        expect(await command("STARTTLS"), [220], "STARTTLS");
        await upgradeToTls();
        reply = expect(await command("EHLO lfs.local"), [250], "EHLO après STARTTLS");
      }
      expect(await command("AUTH LOGIN"), [334], "AUTH");
      expect(await command(Buffer.from(config.smtpUser, "utf8").toString("base64")), [334], "AUTH utilisateur");
      expect(await command(Buffer.from(config.smtpPass, "utf8").toString("base64")), [235], "AUTH mot de passe");

      expect(await command("MAIL FROM:<" + extractMailbox(from) + ">"), [250], "MAIL FROM");
      expect(await command("RCPT TO:<" + extractMailbox(to) + ">"), [250, 251], "RCPT TO");
      expect(await command("DATA"), [354], "DATA");

      const boundary = "lfs_" + Date.now().toString(36) + "_" + Math.random().toString(16).slice(2);
      const headers = [
        "From: " + smtpHeader(from),
        "To: " + smtpHeader(to)
      ];
      if (replyTo) headers.push("Reply-To: " + smtpHeader(replyTo));
      headers.push(
        "Subject: " + encodeMailSubject(subject),
        "Date: " + new Date().toUTCString(),
        "Message-ID: <" + Date.now() + "." + Math.random().toString(16).slice(2) + "@lfs.local>",
        "MIME-Version: 1.0"
      );
      let body;
      if (html) {
        headers.push('Content-Type: multipart/alternative; boundary="' + boundary + '"');
        body = headers.join("\r\n") + "\r\n\r\n" +
          "--" + boundary + "\r\n" +
          "Content-Type: text/plain; charset=utf-8\r\n" +
          "Content-Transfer-Encoding: base64\r\n\r\n" +
          wrapBase64(text || "") + "\r\n" +
          "--" + boundary + "\r\n" +
          "Content-Type: text/html; charset=utf-8\r\n" +
          "Content-Transfer-Encoding: base64\r\n\r\n" +
          wrapBase64(html) + "\r\n" +
          "--" + boundary + "--\r\n";
      } else {
        headers.push("Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64");
        body = headers.join("\r\n") + "\r\n\r\n" + wrapBase64(text || "") + "\r\n";
      }
      const dataReply = readReply();
      socket.write(body + ".\r\n");
      expect(await dataReply, [250], "contenu du message");
      try { socket.write("QUIT\r\n"); } catch (e) {}
      clearTimeout(timer);
      settled = true;
      try { socket.end(); } catch (e) {}
      resolve();
    }

    run().catch(fail);
  });
}

async function sendMail({ subject, html, text, replyTo }) {
  if (!emailConfigured) throw new Error("Configuration e-mail incomplète : renseignez EMAIL_API_* (Brevo/Resend) ou SMTP_HOST/SMTP_USER/SMTP_PASS/EMAIL_FROM dans le fichier .env (voir env.example).");

  /* Destinataire centralisé : réglage admin, sinon EMAIL_TO, sinon adresse
     par défaut. Aucune adresse codée en dur dans les formulaires. */
  const recipient = getEmailRecipient();
  if (smtpConfigured && (config.emailProvider === "smtp" || !apiEmailConfigured)) {
    await sendViaSmtp({
      from: config.emailFrom || config.smtpUser,
      to: recipient,
      subject,
      text,
      html,
      replyTo
    });
    return;
  }
  let body;
  if (config.emailProvider === "brevo") {
    body = { sender: { name: "La Ferme Savoyarde", email: config.emailFrom }, to: [{ email: recipient }], subject, htmlContent: html, textContent: text };
  } else if (config.emailProvider === "resend") {
    body = { from: config.emailFrom, to: [recipient], subject, html, text };
  } else {
    body = { from: config.emailFrom, to: recipient, subject, html, text };
  }

  const headers = { "Content-Type": "application/json", Accept: "application/json" };
  if (config.emailProvider === "brevo") headers["api-key"] = config.emailKey;
  else headers.Authorization = "Bearer " + config.emailKey;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.emailTimeout);
  try {
    const response = await fetch(config.emailUrl, { method: "POST", headers, body: JSON.stringify(body), signal: controller.signal });
    if (!response.ok) throw new Error("Fournisseur e-mail : HTTP " + response.status);
  } finally {
    clearTimeout(timer);
  }
}

async function sendEmail(request) {
  return sendMail({ subject: emailSubject(request), html: emailHtml(request), text: emailText(request), replyTo: request.customer && request.customer.email });
}

const admin = createAdmin({ sendMail, log: console });

async function notifyVanessa(request) {
  try {
    await sendEmail(request);
    await logNotification(request.reference, "sent");
    return "sent";
  } catch (error) {
    await logNotification(request.reference, "failed", error.message);
    scheduleEmailRetry(request, 1);
    return "pending";
  }
}

function scheduleEmailRetry(request, attempt) {
  if (attempt > 4) { logNotification(request.reference, "abandoned", "4 relances épuisées"); return; }
  const delay = Math.min(config.retryBase * Math.pow(2, attempt - 1), 10 * 60 * 1000);
  const timer = setTimeout(async () => {
    try {
      await sendEmail(request);
      await logNotification(request.reference, "sent", "après relance " + attempt);
    } catch (error) {
      await logNotification(request.reference, "retry_failed", "relance " + attempt + " : " + error.message);
      scheduleEmailRetry(request, attempt + 1);
    }
  }, delay);
  if (timer.unref) timer.unref();
}

/* -------------------------------------------------------- Traitement demande */
const idempotency = new Map();

async function notifyReview(review) {
  if (!emailConfigured) return "not_configured";
  try {
    await sendMail({
      subject: "Nouvel avis client à modérer – La Ferme Savoyarde",
      text: [
        "Bonjour Vanessa,",
        "",
        "Un nouvel avis a été déposé depuis le site internet.",
        "",
        "Note : " + review.rating + " pot(s) sur 5",
        "Avis : " + review.comment,
        "Signé : " + review.name + (review.email ? " (" + review.email + ")" : ""),
        "",
        "Il n'est pas publié automatiquement. Modérez-le dans l'espace privé, rubrique « Avis clients ».",
        "",
        "Référence : " + review.id
      ].join("\n"),
      html: '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:26px;background:#fff3e3;color:#3f2a1e;border-radius:18px">' +
        '<h1 style="font-family:Georgia,serif;font-size:23px;color:#661b2a;margin:0 0 12px">Nouvel avis client à modérer</h1>' +
        '<p style="margin:0 0 12px">Note : <strong>' + review.rating + ' pot(s) sur 5</strong></p>' +
        '<blockquote style="margin:0 0 14px;padding:12px 16px;background:#f7ecdc;border-radius:12px;font-style:italic">' + escapeHtml(review.comment) + '</blockquote>' +
        '<p style="margin:0 0 8px;font-size:13px;color:#6e5646">' + escapeHtml(review.name) + (review.email ? ' · ' + escapeHtml(review.email) : '') + '</p>' +
        '<p style="margin:16px 0 0;font-size:12px;color:#6e5646">Aucune publication automatique : modérez cet avis depuis l\'espace privé, rubrique « Avis clients ».</p>' +
        '<p style="margin:6px 0 0;font-size:11px;color:#6e5646">Référence : ' + escapeHtml(review.id) + '</p></div>'
    });
    return "sent";
  } catch (error) {
    console.error("[avis] e-mail non envoyé :", error.message);
    return "failed";
  }
}

async function processReview(data, key) {
  /* L'avis est d'abord enregistré dans le stockage de contenus du site :
     il est ainsi modérable même si l'ERP ou l'e-mail ne sont pas joignables. */
  const review = await admin.addReview({
    rating: data.review.rating,
    comment: data.review.comment,
    firstName: data.customer.firstName,
    lastName: data.customer.lastName,
    email: data.customer.email
  });
  let erpStatus = "not_configured";
  let erpReference = null;
  let erpMessage = null;
  if (erpConfigured) {
    try {
      const erp = await sendToErp(data, key);
      erpStatus = "sent";
      erpReference = erp.reference;
    } catch (error) {
      erpStatus = "failed";
      erpMessage = error.message;
    }
  }
  const notification = await notifyReview(review);
  return {
    ok: true,
    reference: review.id,
    message: "Votre avis a bien été enregistré pour La Ferme Savoyarde.",
    erpStatus,
    erpReference,
    erpMessage,
    notification,
    review: { id: review.id, rating: review.rating, status: review.status, createdAt: review.createdAt }
  };
}

async function processRequest(data, key) {
  if (data.review) return processReview(data, key);

  let erp = null;
  let erpStatus = "sent";
  if (erpConfigured) {
    erp = await sendToErp(data, key);
  } else if (!emailConfigured) {
    throw new HttpError(503, "La réception des demandes n'est pas configurée (ERP et e-mail indisponibles). Votre sélection et vos informations sont conservées.", "NOT_CONFIGURED");
  } else {
    erpStatus = "not_configured";
  }

  const reference = erp ? erp.reference : "MAIL-" + Date.now().toString(36).toUpperCase();
  const request = {
    reference,
    customer: data.customer,
    requestType: data.requestType,
    message: data.message,
    items: data.items,
    submittedAt: data.submittedAt,
    erpRecorded: erpStatus === "sent"
  };

  let notification;
  if (erpStatus === "sent") {
    notification = await notifyVanessa(request);
  } else {
    /* ERP indisponible : on transmet au moins par e-mail, sans jamais
       prétendre que la demande a été enregistrée dans l'ERP. */
    try {
      await sendEmail(request);
      await logNotification(reference, "sent", "e-mail seul, ERP non configuré");
      notification = "sent";
    } catch (error) {
      await logNotification(reference, "failed", "e-mail seul : " + error.message);
      throw new HttpError(502, "L'e-mail n'a pas pu être envoyé. Votre sélection et vos informations sont conservées : vous pouvez réessayer.", "EMAIL_FAILED");
    }
  }

  return {
    ok: true,
    reference,
    erpStatus,
    notification,
    message: erpStatus === "sent"
      ? null
      : "Votre demande a été transmise par e-mail. L'enregistrement dans l'ERP n'est pas disponible pour le moment : la demande n'a pas été créée dans l'ERP.",
    request: {
      reference,
      submittedAt: data.submittedAt,
      requestType: data.requestType,
      customer: { firstName: data.customer.firstName, lastName: data.customer.lastName },
      items: data.items
    }
  };
}

/* ---------------------------------------------------------- Contact (site) */
function buildContactMail(data, reference) {
  const typeLabel = data.requestType || "Message";
  const subject = "Nouveau message – La Ferme Savoyarde – " + reference;
  const text = [
    "Bonjour Vanessa,", "",
    "Tu as reçu un nouveau message depuis le site internet de La Ferme Savoyarde.", "",
    "INFORMATIONS",
    "- Prénom et nom : " + data.firstName + " " + data.lastName,
    "- Adresse e-mail : " + data.email,
    "- Téléphone : " + (data.phone || "non renseigné"),
    "- Sujet : " + data.subject,
    "- Type de demande : " + typeLabel, "",
    "MESSAGE",
    data.message, "",
    "RÉFÉRENCE",
    reference
  ].join("\n");
  const html = '<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:26px;background:#fff3e3;color:#3f2a1e;border-radius:18px">' +
    '<h1 style="font-family:Georgia,serif;font-size:23px;color:#661b2a;margin:0 0 14px">Nouveau message depuis le site</h1>' +
    '<p style="font-size:13px;color:#6e5646">Sujet : <strong>' + escapeHtml(data.subject) + '</strong> · ' + escapeHtml(typeLabel) + '</p>' +
    '<p style="font-size:13px;line-height:1.7"><strong>' + escapeHtml(data.firstName + " " + data.lastName) + '</strong><br>' + escapeHtml(data.email) + (data.phone ? '<br>' + escapeHtml(data.phone) : '') + '</p>' +
    '<div style="padding:14px 16px;background:#f7ecdc;border-radius:12px;font-size:13px;line-height:1.6;white-space:pre-wrap">' + escapeHtml(data.message) + '</div>' +
    '<p style="font-size:11px;color:#6e5646;margin-top:16px">Référence : ' + escapeHtml(reference) + ' · Répondre directement à ce message arrive chez l\'expéditeur (Reply-To).</p></div>';
  return { subject, text, html, replyTo: data.email };
}

function scheduleMailRetry(mail, reference, attempt) {
  if (attempt > 4) { logNotification(reference, "abandoned", "contact : 4 relances épuisées"); return; }
  const delay = Math.min(config.retryBase * Math.pow(2, attempt - 1), 10 * 60 * 1000);
  const timer = setTimeout(async () => {
    try { await sendMail(mail); await logNotification(reference, "sent", "contact après relance " + attempt); }
    catch (error) { await logNotification(reference, "retry_failed", "contact relance " + attempt + " : " + error.message); scheduleMailRetry(mail, reference, attempt + 1); }
  }, delay);
  if (timer.unref) timer.unref();
}

async function sendToErpContact(data, key) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.erpTimeout);
  let response;
  try {
    response = await fetch(config.erpUrl + config.erpContactPath, {
      method: "POST",
      headers: Object.assign({
        "Content-Type": "application/json",
        Accept: "application/json",
        "Idempotency-Key": key
      }, config.erpKey ? { Authorization: "Bearer " + config.erpKey } : {}),
      body: JSON.stringify({
        firstName: data.firstName, lastName: data.lastName, email: data.email, phone: data.phone || null,
        subject: data.subject, requestType: data.requestType, message: data.message,
        consent: true, consentAt: data.consentAt, source: "site-web",
        locale: data.locale || "fr-FR", page: data.page || null
      }),
      signal: controller.signal
    });
  } catch (error) {
    if (error.name === "AbortError") throw new HttpError(504, "L'ERP met trop de temps à répondre.", "ERP_TIMEOUT");
    throw new HttpError(502, "Impossible de joindre l'ERP de La Ferme Savoyarde.", "ERP_UNREACHABLE");
  } finally { clearTimeout(timer); }
  const textBody = await response.text();
  let body = null;
  try { body = textBody ? JSON.parse(textBody) : null; } catch (e) { body = null; }
  if (!response.ok) throw new HttpError(502, "L'ERP n'a pas accepté le message (HTTP " + response.status + ").", "ERP_REJECTED");
  const reference = body && (body.reference || body.requestReference || (body.data && (body.data.reference || body.data.requestReference || body.data.id)) || body.id);
  if (!reference) throw new HttpError(502, "L'ERP n'a pas renvoyé de référence pour le message.", "ERP_NO_REFERENCE");
  return { reference: String(reference) };
}

async function processContact(data, key) {
  let erpStatus = "not_configured";
  let reference = null;
  let erpError = null;
  if (erpConfigured) {
    try {
      const erp = await sendToErpContact(data, key);
      reference = erp.reference;
      erpStatus = "sent";
    } catch (error) { erpError = error; }
  }
  if (!reference) {
    if (!emailConfigured) {
      throw new HttpError(503, "L'envoi n'est pas configuré : l'ERP n'est pas connecté et aucun service e-mail n'est configuré côté serveur (voir le fichier .env : SMTP_* ou EMAIL_API_*). Votre message n'a pas été envoyé.", "NOT_CONFIGURED");
    }
    reference = "MAIL-" + Date.now().toString(36).toUpperCase();
    const mail = buildContactMail(data, reference);
    try {
      await sendMail(mail);
      await logNotification(reference, "sent", erpError ? "contact e-mail seul, ERP en échec : " + erpError.message : "contact e-mail seul, ERP non configuré");
    } catch (error) {
      await logNotification(reference, "failed", "contact e-mail seul : " + error.message);
      throw new HttpError(502, "L'e-mail n'a pas pu être envoyé. Votre message n'a pas été transmis : vous pouvez réessayer.", "EMAIL_FAILED");
    }
    return {
      ok: true, reference, erpStatus: erpError ? "failed" : "not_configured", notification: "sent",
      message: erpError
        ? "Votre message a été transmis par e-mail à La Ferme Savoyarde. L'enregistrement dans l'ERP a échoué et n'a pas été créé."
        : "Votre message a été transmis par e-mail à La Ferme Savoyarde. L'enregistrement dans l'ERP n'est pas disponible pour le moment : aucun message n'a été créé dans l'ERP."
    };
  }
  const mail = buildContactMail(data, reference);
  let notification;
  try {
    await sendMail(mail);
    notification = "sent";
    await logNotification(reference, "sent");
  } catch (error) {
    notification = "pending";
    await logNotification(reference, "failed", error.message);
    scheduleMailRetry(mail, reference, 1);
  }
  return { ok: true, reference, erpStatus, notification, message: null };
}

function validateContactPayload(body) {
  if (!body || typeof body !== "object") throw new HttpError(400, "Message invalide.", "VALIDATION");
  const fields = {};
  const data = {
    firstName: clean(body.firstName, 80),
    lastName: clean(body.lastName, 80),
    email: clean(body.email, 200),
    phone: clean(body.phone, 40) || null,
    subject: clean(body.subject, 200),
    requestType: clean(body.requestType, 60),
    message: clean(body.message, 5000),
    idempotencyKey: clean(body.idempotencyKey, 200),
    locale: clean(body.locale, 20) || "fr-FR",
    page: clean(body.page, 2000) || null
  };
  if (data.firstName.length < 2) fields.firstName = "Prénom requis.";
  if (data.lastName.length < 2) fields.lastName = "Nom requis.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) fields.email = "Adresse e-mail invalide.";
  if (data.phone && !/^[+()\d\s.\-]{6,24}$/.test(data.phone)) fields.phone = "Numéro de téléphone invalide.";
  if (data.subject.length < 3) fields.subject = "Sujet requis.";
  const allowed = ["renseignement", "commande", "coffret", "avis", "partenariat", "autre", "renseignements", "produits", "personnalisee"];
  if (!allowed.includes(data.requestType)) fields.requestType = "Type de demande invalide.";
  if (data.message.length < 10) fields.message = "Message trop court (10 caractères minimum).";
  if (body.consent !== true) fields.consent = "Consentement requis.";
  if (Object.keys(fields).length) throw new HttpError(400, "Certains champs du message sont invalides.", "VALIDATION", fields);
  const now = new Date().toISOString();
  const consentDate = new Date(body.consentAt);
  data.consentAt = isNaN(consentDate.getTime()) ? now : consentDate.toISOString();
  data.submittedAt = now;
  return data;
}

async function handleContact(req, res) {
  let body;
  try { body = await readJson(req); }
  catch (error) { return json(res, error.status || 400, { ok: false, message: error.message }); }
  if (body && typeof body.website === "string" && body.website.trim()) {
    return json(res, 400, { ok: false, message: "Votre message n'a pas pu être envoyé. Merci de réessayer." });
  }
  let data;
  try { data = validateContactPayload(body); }
  catch (error) { return json(res, error.status || 400, { ok: false, message: error.message, code: error.code, fields: error.details }); }
  const headerKey = req.headers["idempotency-key"];
  const key = (typeof headerKey === "string" && headerKey.trim() ? headerKey.trim() : "") || data.idempotencyKey || ("contact-" + Date.now() + "-" + Math.random().toString(16).slice(2));
  if (idempotency.has(key)) {
    try { return json(res, 200, await idempotency.get(key)); }
    catch (error) { idempotency.delete(key); return json(res, error.status || 502, { ok: false, message: error.message, code: error.code }); }
  }
  const promise = processContact(data, key);
  idempotency.set(key, promise);
  try {
    const result = await promise;
    const timer = setTimeout(() => idempotency.delete(key), 24 * 60 * 60 * 1000);
    if (timer.unref) timer.unref();
    return json(res, 201, result);
  } catch (error) {
    idempotency.delete(key);
    return json(res, error.status || 502, { ok: false, message: error.message, code: error.code });
  }
}

async function handleRequest(req, res) {
  let payload;
  try { payload = await readJson(req); }
  catch (error) { return json(res, error.status || 400, { ok: false, message: error.message }); }

  let data;
  try { data = validatePayload(payload); }
  catch (error) {
    return json(res, error.status || 400, { ok: false, message: error.message, code: error.code, fields: error.details });
  }

  const headerKey = req.headers["idempotency-key"];
  const key = typeof headerKey === "string" && headerKey.trim() ? headerKey.trim() : data.idempotencyKey;
  if (!key || key.length < 8 || key.length > 200) {
    return json(res, 400, { ok: false, message: "Clé d'idempotence manquante ou invalide.", code: "IDEMPOTENCY_KEY" });
  }

  if (idempotency.has(key)) {
    try { return json(res, 200, await idempotency.get(key)); }
    catch (error) {
      idempotency.delete(key);
      return json(res, error.status || 502, { ok: false, message: error.message, code: error.code });
    }
  }

  const promise = processRequest(data, key);
  idempotency.set(key, promise);
  try {
    const result = await promise;
    const timer = setTimeout(() => idempotency.delete(key), 24 * 60 * 60 * 1000);
    if (timer.unref) timer.unref();
    return json(res, 201, result);
  } catch (error) {
    idempotency.delete(key);
    return json(res, error.status || 502, { ok: false, message: error.message, code: error.code });
  }
}

/* ---------------------------------------------------------- Site statique */
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8"
};

function serveStatic(req, res, pathname) {
  const PRIVATE_PATHS = [/^\/data(\/|$)/i, /^\/logs(\/|$)/i, /^\/\./, /^\/(serve|admin-server|admin-cli)\.js$/i, /^\/env\.example$/i, /^\/(README|CREDITS)\.md$/i, /^\/package(-lock)?\.json$/i];
  if (PRIVATE_PATHS.some((re) => re.test(pathname))) {
    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
    fs.readFile(path.join(root, "404.html"), (e, notFound) => res.end(e ? "Page introuvable" : notFound));
    return;
  }
  if (pathname.endsWith("/")) pathname += "index.html";
  const filePath = path.join(root, pathname);
  if (!filePath.startsWith(root)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Accès refusé");
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
      fs.readFile(path.join(root, "404.html"), (e2, notFound) => {
        res.end(e2 ? "Page introuvable" : notFound);
      });
      return;
    }
    res.writeHead(200, {
      "Content-Type": types[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff"
    });
    res.end(data);
  });
}

/* ------------------------------------------------------- Espace privé */
function serveAdmin(res) {
  fs.readFile(path.join(root, "admin.html"), (error, data) => {
    if (error) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      res.end("Espace privé indisponible.");
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    });
    res.end(data);
  });
}

/* ------------------------------------------------------------- Démarrage */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname === "/api/demandes") {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return json(res, 405, { ok: false, message: "Méthode non autorisée." });
    }
    return handleRequest(req, res);
  }
  if (pathname === "/api/noel/trigger") {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return json(res, 405, { ok: false, message: "Méthode non autorisée." });
    }
    try {
      const body = await readJson(req, 16 * 1024);
      const result = admin.triggerChristmas(body.token);
      return json(res, 200, { ok: true, play: result.play });
    } catch (error) {
      return json(res, error.status || 400, { ok: false, message: error.message });
    }
  }
  if (pathname === "/api/contact" && req.method === "POST") return handleContact(req, res);
  if (pathname.startsWith("/api/admin/")) return admin.handle(req, res, url);
  if (pathname === "/api/catalogue" && req.method === "GET") return admin.publicCatalogue(res);
  if (pathname === "/api/markets" && req.method === "GET") return admin.publicMarkets(res);
  if (pathname === "/api/social" && req.method === "GET") return admin.publicSocial(res);
  if (pathname === "/api/events" && req.method === "GET") return admin.publicEvents(res);
  if (pathname === "/api/partners" && req.method === "GET") return admin.publicPartners(res);
  if (pathname === "/api/ticker" && req.method === "GET") return admin.publicTicker(res);
  if (pathname === "/api/ads" && req.method === "GET") return admin.publicAds(res, url);
  if (pathname === "/api/location" && req.method === "GET") return admin.publicLocation(res);
  if (pathname === "/api/theme" && req.method === "GET") return admin.publicTheme(res, url);
  if (pathname === "/api/chatbot" && req.method === "GET") return admin.publicChatbot(res);
  if (pathname === "/api/chat/pro" && req.method === "POST") return admin.chatPro(req, res);
  if (pathname === "/api/chat" && req.method === "POST") return admin.chat(req, res);
  if (pathname === "/admin" || pathname === "/admin/") {
    return serveAdmin(res);
  }
  if (pathname === "/admin.html") {
    res.writeHead(301, { Location: "/admin" });
    return res.end();
  }
  /* URL propre des fiches partenaires : /partenaires/<slug> */
  if (pathname === "/partenaires" || pathname === "/partenaires/") {
    res.writeHead(301, { Location: "/nos-partenaires.html" });
    return res.end();
  }
  if ((req.method === "GET" || req.method === "HEAD") && /^\/partenaires\/[^/]+\/?$/.test(pathname)) {
    return serveStatic(req, res, "/partenaire.html");
  }
  if (pathname === "/api/health") {
    return json(res, 200, {
      ok: true,
      erpConfigured,
      emailConfigured,
      smtpConfigured,
      apiEmailConfigured,
      emailProvider: emailConfigured ? (smtpConfigured && (config.emailProvider === "smtp" || !apiEmailConfigured) ? "smtp" : config.emailProvider) : null
    });
  }
  if (pathname.startsWith("/api/")) {
    return json(res, 404, { ok: false, message: "Route API inconnue." });
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Méthode non autorisée");
    return;
  }
  serveStatic(req, res, pathname);
});

server.listen(port, () => {
  console.log(`La Ferme Savoyarde : http://localhost:${port}`);
  console.log(`  ERP     : ${erpConfigured ? "configuré" : "non configuré (ERP_API_URL)"}`);
  console.log(`  E-mail  : ${emailConfigured ? "configuré (" + (smtpConfigured && (config.emailProvider === "smtp" || !apiEmailConfigured) ? "smtp" : config.emailProvider) + ")" : "non configuré (voir .env : SMTP_* ou EMAIL_API_*)"}`);
});
