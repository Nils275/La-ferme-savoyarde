/* =========================================================================
   Assistant virtuel public - La Ferme Savoyarde
   Réponses déterministes fournies par le serveur (données réelles).
   Aucune clé d'IA, aucun catalogue parallèle. Historique en mémoire de page.
   ========================================================================= */
(function () {
  "use strict";

  var config = null;
  var history = [];
  var busy = false;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function build(data) {
    config = data;
    var root = document.createElement("div");
    root.className = "chatbot";
    root.innerHTML =
      '<button class="chatbot__launcher" type="button" data-chatbot-open aria-haspopup="dialog" aria-controls="chatbot-panel" aria-expanded="false">' +
        '<span class="chatbot__launcher-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M4 4h16v12H9l-5 4Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="9" cy="10" r="1.2" fill="currentColor"/><circle cx="12.5" cy="10" r="1.2" fill="currentColor"/><circle cx="16" cy="10" r="1.2" fill="currentColor"/></svg></span>' +
        '<span class="chatbot__launcher-label">Une question ?</span>' +
      '</button>' +
      '<section class="chatbot__panel" id="chatbot-panel" role="dialog" aria-modal="false" aria-labelledby="chatbot-title" hidden>' +
        '<header class="chatbot__head">' +
          '<div><p class="chatbot__status"><span aria-hidden="true"></span>Assistant disponible</p><h2 class="chatbot__title" id="chatbot-title">' + esc(data.name) + '</h2></div>' +
          '<button class="chatbot__close" type="button" data-chatbot-close aria-label="Fermer l\'assistant">×</button>' +
        '</header>' +
        '<div class="chatbot__log" data-chatbot-log aria-live="polite" aria-relevant="additions"></div>' +
        '<div class="chatbot__suggestions" data-chatbot-suggestions></div>' +
        '<div class="chatbot__pro" data-chatbot-pro hidden>' +
          '<form data-pro-form class="chatbot__pro-form">' +
            '<h3>Demande professionnelle</h3>' +
            '<p>Épicerie, restaurant, revendeur : laissez vos coordonnées, je vous répondrai.</p>' +
            '<label>Nom et prénom *<input name="name" autocomplete="name" required></label>' +
            '<label>Établissement *<input name="company" autocomplete="organization" required></label>' +
            '<label>Type d\'activité *<input name="activity" placeholder="Épicerie, restaurant…" required></label>' +
            '<label>E-mail *<input name="email" type="email" autocomplete="email" required></label>' +
            '<label>Téléphone<input name="phone" type="tel" autocomplete="tel"></label>' +
            '<label>Objet<input name="subject" placeholder="Tarifs professionnels, référencement…"></label>' +
            '<label>Votre demande *<textarea name="message" rows="3" required></textarea></label>' +
            '<label class="chatbot__consent"><input name="consent" type="checkbox" required> J\'accepte que ces informations soient transmises à La Ferme Savoyarde pour traiter ma demande.</label>' +
            '<div class="chatbot__pro-actions"><button class="button button--solid" type="submit">Envoyer ma demande<span class="button__icon" aria-hidden="true">→</span></button><button class="chatbot__reset" type="button" data-pro-cancel>Annuler</button></div>' +
            '<p class="chatbot__pro-status" data-pro-status aria-live="polite"></p>' +
          '</form>' +
        '</div>' +
        '<form class="chatbot__form" data-chatbot-form>' +
          '<label class="visually-hidden" for="chatbot-input">Votre question</label>' +
          '<input id="chatbot-input" data-chatbot-input autocomplete="off" maxlength="500" placeholder="Posez votre question…">' +
          '<button type="submit" aria-label="Envoyer la question">→</button>' +
        '</form>' +
        '<footer class="chatbot__foot"><button type="button" data-chatbot-reset>Recommencer</button><span>Réponses issues des données du site.</span></footer>' +
      '</section>';
    document.body.appendChild(root);
    document.body.classList.add("has-chatbot");

    var launcher = root.querySelector("[data-chatbot-open]");
    var panel = root.querySelector(".chatbot__panel");
    var log = root.querySelector("[data-chatbot-log]");
    var input = root.querySelector("[data-chatbot-input]");
    var form = root.querySelector("[data-chatbot-form]");
    var suggestions = root.querySelector("[data-chatbot-suggestions]");
    var pro = root.querySelector("[data-chatbot-pro]");

    function append(role, text) {
      var message = document.createElement("div");
      message.className = "chatbot__msg chatbot__msg--" + role;
      var paragraph = document.createElement("p");
      paragraph.textContent = text;
      message.appendChild(paragraph);
      log.appendChild(message);
      log.scrollTop = log.scrollHeight;
      return message;
    }

    function welcome() {
      log.innerHTML = "";
      history = [];
      append("bot", config.welcome);
      renderSuggestions();
    }

    function renderSuggestions() {
      suggestions.innerHTML = "";
      (config.suggestions || []).forEach(function (suggestion) {
        var button = document.createElement("button");
        button.type = "button";
        button.textContent = suggestion;
        button.addEventListener("click", function () { input.value = suggestion; form.dispatchEvent(new Event("submit", { cancelable: true })); });
        suggestions.appendChild(button);
      });
    }

    function openPanel() {
      panel.hidden = false;
      launcher.setAttribute("aria-expanded", "true");
      window.requestAnimationFrame(function () { panel.classList.add("is-open"); input.focus(); });
    }
    function closePanel() {
      panel.classList.remove("is-open");
      launcher.setAttribute("aria-expanded", "false");
      launcher.focus();
      window.setTimeout(function () { panel.hidden = true; }, 250);
    }

    launcher.addEventListener("click", function () { if (panel.hidden) openPanel(); else closePanel(); });
    root.querySelector("[data-chatbot-close]").addEventListener("click", closePanel);
    root.querySelector("[data-chatbot-reset]").addEventListener("click", welcome);
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !panel.hidden) closePanel();
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (busy) return;
      var message = input.value.trim();
      if (message.length < 2) return;
      input.value = "";
      append("user", message);
      history.push({ role: "user", text: message });
      busy = true;
      var typing = append("bot", "…");
      typing.classList.add("chatbot__msg--typing");
      fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ message: message }) })
        .then(function (response) {
          return response.text().then(function (text) {
            var data = null;
            try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
            return { ok: response.ok, data: data };
          });
        })
        .then(function (result) {
          typing.remove();
          if (!result.ok || !result.data || !result.data.ok) {
            append("bot", (result.data && result.data.message) || "L'assistant est momentanément indisponible. Écrivez-moi via le formulaire de contact.");
            return;
          }
          var payload = result.data.data || {};
          append("bot", payload.answer || "Je n'ai pas de réponse pour le moment.");
          history.push({ role: "bot", text: payload.answer || "" });
          if (payload.action === "pro-form") {
            pro.hidden = false;
            append("bot", "Vous pouvez compléter le formulaire professionnel ci-dessous.");
          }
        })
        .catch(function () {
          typing.remove();
          append("bot", "Impossible de joindre l'assistant. Écrivez-moi via le formulaire de contact.");
        })
        .finally(function () { busy = false; });
    });

    var proForm = root.querySelector("[data-pro-form]");
    root.querySelector("[data-pro-cancel]").addEventListener("click", function () { pro.hidden = true; });
    proForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var status = proForm.querySelector("[data-pro-status]");
      var data = new FormData(proForm);
      status.textContent = "Envoi en cours…";
      fetch("/api/chat/pro", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: data.get("name"), company: data.get("company"), activity: data.get("activity"),
          email: data.get("email"), phone: data.get("phone"), subject: data.get("subject"),
          message: data.get("message"), consent: data.get("consent") === "on"
        })
      })
        .then(function (response) { return response.json().then(function (body) { return { ok: response.ok, body: body }; }); })
        .then(function (result) {
          status.textContent = result.ok && result.body.message ? result.body.message : (result.body && result.body.message) || "L'envoi a échoué. Réessayez ou utilisez le formulaire de contact.";
          if (result.ok) proForm.reset();
        })
        .catch(function () { status.textContent = "Impossible d'envoyer la demande. Utilisez le formulaire de contact."; });
    });

    welcome();
  }

  fetch("/api/chatbot", { headers: { Accept: "application/json" } })
    .then(function (response) { if (!response.ok) throw new Error("HTTP " + response.status); return response.json(); })
    .then(function (payload) { if (payload && payload.data && payload.data.enabled) build(payload.data); })
    .catch(function (error) { console.warn("[LFS] Assistant indisponible.", error); });
})();
