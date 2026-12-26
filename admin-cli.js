#!/usr/bin/env node
/* =========================================================================
   Comptes administrateurs de La Ferme Savoyarde.
   - stockage local : data/admin-users.json (hors zone servie au public)
   - mots de passe hachés (scrypt + sel), jamais en clair
   - création / réinitialisation : node admin-cli.js create|reset-password|list
   ========================================================================= */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const DATA_DIR = path.join(__dirname, "data");
const USERS_FILE = path.join(DATA_DIR, "admin-users.json");
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

function verifyPassword(password, stored) {
  try {
    const [scheme, N, r, p, saltB64, hashB64] = String(stored || "").split("$");
    if (scheme !== "scrypt") return false;
    const salt = Buffer.from(saltB64, "base64");
    const expected = Buffer.from(hashB64, "base64");
    const actual = crypto.scryptSync(password, salt, expected.length, { N: Number(N), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024 });
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch (e) { return false; }
}

function validatePassword(password, email) {
  const value = String(password || "");
  if (value.length < 12) return "Le mot de passe doit contenir au moins 12 caractères.";
  if (email && value.toLowerCase().includes(String(email).split("@")[0].toLowerCase())) return "Le mot de passe ne doit pas contenir votre adresse e-mail.";
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter((re) => re.test(value)).length;
  if (classes < 3) return "Utilisez au moins trois types de caractères (minuscule, majuscule, chiffre, symbole).";
  const weak = ["password", "motdepasse", "azerty", "qwerty", "123456", "savoie", "ferme", "vanessa"];
  if (weak.some((w) => value.toLowerCase().includes(w))) return "Ce mot de passe est trop facile à deviner.";
  return "";
}

function readUsers() {
  try {
    const data = JSON.parse(fs.readFileSync(USERS_FILE, "utf8"));
    return Array.isArray(data.users) ? data.users : [];
  } catch (e) { return []; }
}

function writeUsers(users) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = USERS_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, users }, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, USERS_FILE);
  try { fs.chmodSync(USERS_FILE, 0o600); } catch (e) {}
}

function findUser(email) {
  const normalized = String(email || "").trim().toLowerCase();
  return readUsers().find((u) => u.email === normalized) || null;
}

function upsertUser({ email, name, password }) {
  const normalized = String(email || "").trim().toLowerCase();
  const users = readUsers();
  const now = new Date().toISOString();
  const existing = users.find((u) => u.email === normalized);
  if (existing) {
    existing.passwordHash = hashPassword(password);
    existing.updatedAt = now;
  } else {
    users.push({
      id: crypto.randomUUID(),
      email: normalized,
      name: name || "",
      role: "admin",
      passwordHash: hashPassword(password),
      createdAt: now,
      updatedAt: now
    });
  }
  writeUsers(users);
}

/* ------------------------------------------------------------------ CLI */
function ask(question) {
  const readline = require("node:readline");
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (answer) => { rl.close(); resolve(answer.trim()); }));
}

function askHidden(question) {
  if (!process.stdin.isTTY) return Promise.resolve(process.env.ADMIN_PASSWORD || "");
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (chunk) => {
      const char = chunk.toString();
      if (char === "\r" || char === "\n") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        process.stdout.write("\n");
        resolve(value);
      } else if (char === "\u0003") {
        process.stdout.write("\n");
        process.exit(1);
      } else if (char === "\u0008" || char === "\u007f") {
        if (value.length) { value = value.slice(0, -1); process.stdout.write("\b \b"); }
      } else if (char >= " ") {
        value += char;
        process.stdout.write("•");
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const command = process.argv[2] || "list";
  if (command === "list") {
    const users = readUsers();
    if (!users.length) { console.log("Aucun compte administrateur. Lancez : node admin-cli.js create"); return; }
    users.forEach((u) => console.log(`- ${u.email} (${u.role}) créé le ${u.createdAt.slice(0, 10)}`));
    return;
  }
  if (command === "create" || command === "reset-password") {
    const email = (process.argv[3] || await ask("Adresse e-mail de l'administrateur : ")).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { console.error("Adresse e-mail invalide."); process.exit(1); }
    if (command === "reset-password" && !findUser(email)) { console.error("Aucun compte pour cette adresse."); process.exit(1); }
    if (command === "create" && findUser(email)) { console.error("Un compte existe déjà pour cette adresse. Utilisez reset-password."); process.exit(1); }
    const name = command === "create" ? (process.argv[4] || await ask("Nom affiché (optionnel) : ")) : "";
    const password = await askHidden("Mot de passe (saisie masquée) : ");
    const confirm = process.env.ADMIN_PASSWORD ? password : await askHidden("Confirmer le mot de passe : ");
    if (password !== confirm) { console.error("Les mots de passe ne correspondent pas."); process.exit(1); }
    const problem = validatePassword(password, email);
    if (problem) { console.error(problem); process.exit(1); }
    upsertUser({ email, name, password });
    console.log(`Compte ${command === "create" ? "créé" : "réinitialisé"} pour ${email}.`);
    return;
  }
  console.log("Commandes : list | create [email] [nom] | reset-password [email]");
}

if (require.main === module) main();

module.exports = { hashPassword, verifyPassword, validatePassword, readUsers, writeUsers, findUser, upsertUser, USERS_FILE };
