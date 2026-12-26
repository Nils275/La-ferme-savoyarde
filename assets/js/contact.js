/* =========================================================================
   Formulaire de contact -> serveur du site (/api/contact).
   Le serveur transmet à l'ERP s'il est configuré, sinon par e-mail à
   l'adresse réglée dans l'administration. Aucun secret côté navigateur.
   ========================================================================= */
(function () {
  "use strict";

  var form = document.querySelector("[data-contact-form]");
  if (!form) return;

  var D = window.LFS_DATA || {};
  var C = window.LFS_CONFIG || {};
  var status = document.querySelector("[data-form-status]");
  var success = document.querySelector("[data-form-success]");
  var successRef = document.querySelector("[data-success-ref]");
  var submit = form.querySelector("[type=submit]");
  var submitLabel = submit ? submit.querySelector("[data-submit-label]") : null;
  var defaultLabel = submitLabel ? submitLabel.textContent : "Envoyer la demande";
  var honeypot = form.querySelector("[name=website]");
  var ratingField = form.querySelector("[data-review-field]");
  var ratingPots = form.querySelector("[data-rating-pots]");
  var ratingCurrent = form.querySelector("[data-rating-current]");
  var RATING_LABELS = { 1: "Décevant", 2: "Peut mieux faire", 3: "Correct", 4: "Très bien", 5: "Excellent" };
  var successTitle = success ? success.querySelector("h2") : null;
  var successText = success ? success.querySelector("p") : null;
  var successTitleDefault = successTitle ? successTitle.textContent : "";
  var successTextDefault = successText ? successText.textContent : "";

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var PHONE_RE = /^[+()\d\s.\-]{6,24}$/;

  /* ------------------------------------------------------ Préremplissage */
  var params = new URLSearchParams(location.search);
  var typeFromUrl = params.get("type");
  var subjectFromUrl = params.get("sujet");
  var typeMap = { avis: "avis", coffret: "coffret", produit: "renseignement", commande: "commande" };
  if (typeFromUrl) {
    var select = form.querySelector("[name=requestType]");
    var mapped = typeMap[typeFromUrl] || typeFromUrl;
    if (select) {
      var exists = Array.prototype.some.call(select.options, function (o) { return o.value === mapped; });
      if (exists) select.value = mapped;
    }
  }
  if (subjectFromUrl) {
    var subject = form.querySelector("[name=subject]");
    if (subject && !subject.value) subject.value = subjectFromUrl;
  }
  var activityFromUrl = params.get("activite");
  if (activityFromUrl) {
    var messageField = form.querySelector("[name=message]");
    if (messageField && !messageField.value) messageField.value = "Bonjour, je souhaite un devis pour l'activité « " + activityFromUrl + " ».";
  }

  /* ------------------------------------------------------- Note en pots */
  function isReview() { return valueOf("requestType") === "avis"; }

  function paintRating(hover) {
    var selected = Number(valueOf("rating")) || 0;
    var shown = hover || selected;
    if (!ratingPots) return;
    Array.prototype.forEach.call(ratingPots.querySelectorAll(".rating-pot"), function (label) {
      var value = Number(label.getAttribute("data-pot"));
      label.classList.toggle("is-on", value <= shown);
      label.classList.toggle("is-selected", value <= selected);
    });
    if (ratingCurrent) {
      ratingCurrent.textContent = shown
        ? shown + (shown > 1 ? " pots" : " pot") + " : " + RATING_LABELS[shown]
        : "Choisissez une note.";
    }
  }

  function updateReviewMode() {
    var review = isReview();
    if (ratingField) ratingField.hidden = !review;
    if (ratingPots) {
      Array.prototype.forEach.call(ratingPots.querySelectorAll("input"), function (input) { input.disabled = !review; });
    }
    if (review) {
      var subjectInput = form.querySelector("[name=subject]");
      if (subjectInput && !subjectInput.value) subjectInput.value = "Partage d'avis";
    }
    paintRating(0);
  }

  if (ratingPots) {
    Array.prototype.forEach.call(ratingPots.querySelectorAll(".rating-pot"), function (label) {
      var value = Number(label.getAttribute("data-pot"));
      label.addEventListener("mouseenter", function () { paintRating(value); });
      label.addEventListener("focusin", function () { paintRating(value); });
    });
    ratingPots.addEventListener("mouseleave", function () { paintRating(0); });
    ratingPots.addEventListener("change", function () { paintRating(0); });
    ratingPots.addEventListener("focusout", function (event) {
      if (!ratingPots.contains(event.relatedTarget)) paintRating(0);
    });
  }
  var requestTypeSelect = form.querySelector("[name=requestType]");
  if (requestTypeSelect) requestTypeSelect.addEventListener("change", updateReviewMode);
  updateReviewMode();

  /* ------------------------------------------------------------- Erreurs */
  function fieldWrap(name) { return form.querySelector('[data-field="' + name + '"]'); }
  function setError(name, message) {
    var wrap = fieldWrap(name);
    if (!wrap) return;
    var input = wrap.querySelector("input, select, textarea");
    var error = wrap.querySelector(".field__error");
    wrap.classList.toggle("has-error", Boolean(message));
    if (input) input.setAttribute("aria-invalid", message ? "true" : "false");
    if (error) error.textContent = message || "";
  }
  function clearErrors() {
    Array.prototype.forEach.call(form.querySelectorAll("[data-field]"), function (wrap) {
      var name = wrap.getAttribute("data-field");
      setError(name, "");
    });
  }
  function valueOf(name) {
    var el = form.elements[name];
    return el ? String(el.value || "").trim() : "";
  }

  function validate() {
    var errors = {};
    if (valueOf("firstName").length < 2) errors.firstName = "Merci d'indiquer votre prénom.";
    if (valueOf("lastName").length < 2) errors.lastName = "Merci d'indiquer votre nom.";
    if (!EMAIL_RE.test(valueOf("email"))) errors.email = "Merci d'indiquer une adresse e-mail valide.";
    var phone = valueOf("phone");
    if (phone && !PHONE_RE.test(phone)) errors.phone = "Ce numéro de téléphone ne semble pas valide.";
    if (valueOf("subject").length < 3) errors.subject = "Merci de préciser un sujet.";
    if (!valueOf("requestType")) errors.requestType = "Merci de choisir un type de demande.";
    if (valueOf("message").length < 10) errors.message = "Merci d'écrire un message d'au moins 10 caractères.";
    if (isReview() && !valueOf("rating")) errors.rating = "Merci de choisir une note de 1 à 5 pots.";
    if (!form.elements.consent || !form.elements.consent.checked) errors.consent = "Merci d'accepter la politique de confidentialité.";
    return errors;
  }

  function applyErrors(errors) {
    clearErrors();
    var first = null;
    Object.keys(errors).forEach(function (name) {
      setError(name, errors[name]);
      if (!first) first = form.querySelector('[name="' + name + '"]');
    });
    if (first && first.focus) first.focus();
  }

  /* ------------------------------------------------------------- Statuts */
  function setStatus(type, message, reference) {
    if (!status) return;
    if (type === "error" && window.LFSSound) window.LFSSound.play("error");
    status.className = "form-status is-visible form-status--" + type;
    status.innerHTML = message + (reference ? '<span class="form-status__ref">Référence : ' + escapeHtml(reference) + "</span>" : "");
    status.setAttribute("role", type === "error" ? "alert" : "status");
  }
  function clearStatus() {
    if (!status) return;
    status.className = "form-status";
    status.textContent = "";
  }
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function setLoading(loading) {
    if (!submit) return;
    submit.disabled = loading;
    submit.setAttribute("aria-busy", loading ? "true" : "false");
    if (submitLabel) submitLabel.textContent = loading ? "Envoi en cours…" : defaultLabel;
    var spinner = submit.querySelector(".spinner");
    if (spinner) spinner.hidden = !loading;
  }

  /* --------------------------------------------------------------- Envoi */
  function apiUrl() {
    /* Le serveur du site transmet à l'ERP s'il est configuré, sinon par
       e-mail à l'adresse réglée dans l'administration. Aucune clé exposée. */
    return "/api/contact";
  }

  function contactKey() {
    try {
      var key = sessionStorage.getItem("lfs.contact.idem");
      if (!key) {
        key = window.crypto && crypto.randomUUID ? crypto.randomUUID() : "contact-" + Date.now() + "-" + Math.random().toString(16).slice(2);
        sessionStorage.setItem("lfs.contact.idem", key);
      }
      return key;
    } catch (e) { return "contact-" + Date.now() + "-" + Math.random().toString(16).slice(2); }
  }

  function extractReference(payload) {
    if (!payload || typeof payload !== "object") return "";
    var data = payload.data && typeof payload.data === "object" ? payload.data : {};
    return payload.reference || payload.requestReference || payload.requestId || payload.id || data.reference || data.requestReference || data.id || "";
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    clearStatus();

    /* Champ piège : un humain le laisse vide. */
    if (honeypot && honeypot.value) {
      setStatus("error", "Votre demande n'a pas pu être envoyée. Merci de réessayer.");
      return;
    }

    var errors = validate();
    if (Object.keys(errors).length) {
      applyErrors(errors);
      setStatus("error", "Quelques champs sont à compléter avant l'envoi.");
      return;
    }
    clearErrors();

    /* Un avis passe par le pipeline de demande côté serveur : il est conservé
       pour la modération, puis transmis à l'ERP s'il est configuré. */
    if (isReview()) { sendReview(); return; }

    var url = apiUrl();
    if (!url) {
      var fallback = D.site && D.site.email
        ? ' Vous pouvez écrire directement à <a href="mailto:' + escapeHtml(D.site.email) + '">' + escapeHtml(D.site.email) + "</a>."
        : "";
      setStatus("info", "L'envoi n'est pas encore disponible : l'adresse de l'API de l'ERP n'est pas configurée sur ce site. Votre message n'a pas été envoyé." + fallback);
      return;
    }

    var payload = {
      idempotencyKey: contactKey(),
      submittedAt: new Date().toISOString(),
      firstName: valueOf("firstName"),
      lastName: valueOf("lastName"),
      email: valueOf("email"),
      phone: valueOf("phone") || null,
      subject: valueOf("subject"),
      requestType: valueOf("requestType"),
      message: valueOf("message"),
      consent: true,
      consentAt: new Date().toISOString(),
      source: "site-web",
      locale: "fr-FR",
      page: location.href
    };

    var controller = new AbortController();
    var timeout = window.setTimeout(function () { controller.abort(); }, C.REQUEST_TIMEOUT_MS || 30000);
    setLoading(true);

    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "Idempotency-Key": contactKey() },
      body: JSON.stringify(payload),
      signal: controller.signal
    })
      .then(function (response) {
        return response.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
          return { ok: response.ok, status: response.status, data: data };
        });
      })
      .then(function (result) {
        if (!result.ok) {
          var message = result.data && (result.data.message || result.data.error) ? String(result.data.message || result.data.error) : "Le service a renvoyé une erreur (" + result.status + ").";
          setStatus("error", escapeHtml(message) + " Votre demande n'a pas été enregistrée. Merci de réessayer.");
          return;
        }
        var reference = extractReference(result.data);
        if (window.LFSSound) window.LFSSound.play("success");
        try { sessionStorage.removeItem("lfs.contact.idem"); } catch (e) {}
        if (form) form.hidden = true;
        if (success) {
          success.hidden = false;
          if (successText) successText.textContent = (result.data && result.data.message) ? result.data.message : successTextDefault;
          if (successRef) {
            successRef.hidden = !reference;
            var refValue = successRef.querySelector("strong");
            if (refValue) refValue.textContent = reference || "";
          }
          var focusTarget = success.querySelector("h2, p, a");
          if (focusTarget && focusTarget.focus) { focusTarget.setAttribute("tabindex", "-1"); focusTarget.focus(); }
        }
      })
      .catch(function (error) {
        var message = error && error.name === "AbortError"
          ? "Le service met trop de temps à répondre. Vérifiez votre connexion puis réessayez."
          : "Impossible de joindre le service pour le moment. Vérifiez votre connexion puis réessayez.";
        setStatus("error", message + " Votre demande n'a pas été enregistrée.");
      })
      .finally(function () {
        window.clearTimeout(timeout);
        setLoading(false);
      });
  });

  /* --------------------------------------------------------- Envoi d'un avis */
  function reviewKey() {
    try {
      var key = sessionStorage.getItem("lfs.avis.idem");
      if (!key) {
        key = window.crypto && crypto.randomUUID ? crypto.randomUUID() : "avis-" + Date.now() + "-" + Math.random().toString(16).slice(2);
        sessionStorage.setItem("lfs.avis.idem", key);
      }
      return key;
    } catch (e) { return "avis-" + Date.now() + "-" + Math.random().toString(16).slice(2); }
  }

  function showReviewSuccess(data) {
    if (window.LFSSound) window.LFSSound.play("success");
    var reference = data && data.reference;
    if (form) form.hidden = true;
    if (!success) return;
    success.hidden = false;
    if (successTitle) successTitle.textContent = "Merci pour votre avis !";
    if (successText) {
      successText.textContent = "Votre avis a bien été enregistré. Je le relirai avant de le publier." +
        (data && data.erpStatus && data.erpStatus !== "sent" ? " La transmission automatique à l'ERP n'est pas disponible sur ce site : aucun envoi ERP n'a été simulé." : "");
    }
    if (successRef) {
      successRef.hidden = !reference;
      var strong = successRef.querySelector("strong");
      if (strong) strong.textContent = reference || "";
    }
    var focusTarget = success.querySelector("h2, p, a");
    if (focusTarget && focusTarget.focus) { focusTarget.setAttribute("tabindex", "-1"); focusTarget.focus(); }
  }

  function sendReview() {
    var key = reviewKey();
    var payload = {
      idempotencyKey: key,
      customer: {
        firstName: valueOf("firstName"),
        lastName: valueOf("lastName"),
        email: valueOf("email"),
        phone: valueOf("phone") || null
      },
      requestType: "autre",
      message: valueOf("message"),
      consent: true,
      consentAt: new Date().toISOString(),
      items: [],
      review: { rating: Number(valueOf("rating")), comment: valueOf("message") },
      submittedAt: new Date().toISOString(),
      locale: "fr-FR",
      page: location.href
    };
    var controller = new AbortController();
    var timeout = window.setTimeout(function () { controller.abort(); }, C.REQUEST_TIMEOUT_MS || 30000);
    setLoading(true);
    fetch(C.REQUEST_API_URL || "/api/demandes", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "Idempotency-Key": key },
      body: JSON.stringify(payload),
      signal: controller.signal
    })
      .then(function (response) {
        return response.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
          return { ok: response.ok, status: response.status, data: data };
        });
      })
      .then(function (result) {
        if (!result.ok) {
          var message = result.data && result.data.message ? String(result.data.message) : "Le service a renvoyé une erreur (" + result.status + ").";
          setStatus("error", escapeHtml(message) + " Votre avis n'a pas été enregistré. Merci de réessayer.");
          return;
        }
        try { sessionStorage.removeItem("lfs.avis.idem"); } catch (e) {}
        showReviewSuccess(result.data);
      })
      .catch(function (error) {
        var message = error && error.name === "AbortError"
          ? "Le service met trop de temps à répondre. Vérifiez votre connexion puis réessayez."
          : "Impossible de joindre le service pour le moment. Vérifiez votre connexion puis réessayez.";
        setStatus("error", message + " Votre avis n'a pas été enregistré.");
      })
      .finally(function () {
        window.clearTimeout(timeout);
        setLoading(false);
      });
  }

  /* Effacer l'erreur d'un champ dès qu'il est corrigé. */
  form.addEventListener("input", function (event) {
    var wrap = event.target.closest("[data-field]");
    if (wrap) setError(wrap.getAttribute("data-field"), "");
  });

  /* Nouvelle demande après confirmation. */
  var again = document.querySelector("[data-form-again]");
  if (again) {
    again.addEventListener("click", function () {
      if (success) success.hidden = true;
      if (successTitle) successTitle.textContent = successTitleDefault;
      if (successText) successText.textContent = successTextDefault;
      if (form) {
        form.hidden = false;
        form.reset();
        clearErrors();
        clearStatus();
        updateReviewMode();
        var first = form.querySelector("input, select, textarea");
        if (first) first.focus();
      }
    });
  }
})();
