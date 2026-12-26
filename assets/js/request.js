/* =========================================================================
   Page « Votre demande gourmande » : récapitulatif de la sélection,
   validation du formulaire et envoi au service serveur /api/demandes.
   ========================================================================= */
(function () {
  "use strict";

  var form = document.querySelector("[data-request-form]");
  if (!form) return;

  var C = window.LFS_CONFIG || {};
  var recapList = document.querySelector("[data-request-recap-list]");
  var recapCount = document.querySelector("[data-request-recap-count]");
  var emptyState = document.querySelector("[data-request-empty]");
  var layout = document.querySelector("[data-request-layout]");
  var confirmation = document.querySelector("[data-request-confirmation]");
  var status = form.querySelector("[data-request-status]");
  var submit = form.querySelector("[type=submit]");
  var submitLabel = submit ? submit.querySelector("[data-submit-label]") : null;
  var defaultLabel = submitLabel ? submitLabel.textContent : "Envoyer ma demande";
  var inFlight = false;
  var attempted = false;
  var idemKey = getKey();

  function getKey() {
    try {
      var key = sessionStorage.getItem("lfs.demande.idem");
      if (!key) {
        key = window.crypto && crypto.randomUUID ? crypto.randomUUID() : "dem-" + Date.now() + "-" + Math.random().toString(16).slice(2);
        sessionStorage.setItem("lfs.demande.idem", key);
      }
      return key;
    } catch (e) { return "dem-" + Date.now() + "-" + Math.random().toString(16).slice(2); }
  }
  function newKey() {
    idemKey = window.crypto && crypto.randomUUID ? crypto.randomUUID() : "dem-" + Date.now() + "-" + Math.random().toString(16).slice(2);
    try { sessionStorage.setItem("lfs.demande.idem", idemKey); } catch (e) {}
  }
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  var EURO = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
  function items() { return window.LFSSelection ? window.LFSSelection.getItems() : []; }
  function totalCount(list) { return list.reduce(function (n, i) { return n + i.qty; }, 0); }
  function itemMeta(item) {
    return [item.weight, item.unit, typeof item.price === "number" ? EURO.format(item.price) : ""].filter(Boolean).join(" · ");
  }

  function renderRecap() {
    var list = items();
    if (!recapList) return;
    recapList.innerHTML = list.length
      ? list.map(function (item) {
          var mini = window.LFSJam ? window.LFSJam.potMarkup(item, { compact: true }) : "";
          return '<div class="request-recap__item">' +
            '<span class="request-recap__thumb">' + mini + '</span>' +
            '<span><span class="request-recap__name">' + esc(item.name) + '</span><br><span class="request-recap__meta">' + esc(itemMeta(item) || item.line || "") + '</span></span>' +
            '<span class="request-recap__qty">× ' + item.qty + '</span>' +
          '</div>';
        }).join("")
      : '<p class="empty-note">Aucun produit sélectionné.</p>';
    if (recapCount) recapCount.textContent = totalCount(list) + (totalCount(list) === 1 ? " pot" : " pots");
    var hasItems = list.length > 0;
    if (layout) layout.hidden = !hasItems;
    if (emptyState) emptyState.hidden = hasItems;
  }

  document.addEventListener("lfs:selection-change", function () {
    renderRecap();
    if (attempted && !inFlight) { newKey(); attempted = false; }
  });

  /* ------------------------------------------------ Préremplissage */
  var params = new URLSearchParams(location.search);
  var type = params.get("type");
  var select = form.elements.requestType;
  if (select && type) {
    var map = { produit: "produits", coffret: "personnalisee", avis: "autre", renseignement: "renseignements" };
    var value = map[type] || type;
    if (Array.prototype.some.call(select.options, function (o) { return o.value === value; })) select.value = value;
  }

  /* ------------------------------------------------ Validation */
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var PHONE_RE = /^[+()\d\s.\-]{6,24}$/;
  function wrap(name) { return form.querySelector('[data-field="' + name + '"]'); }
  function val(name) { return form.elements[name] ? String(form.elements[name].value || "").trim() : ""; }
  function setError(name, message) {
    var field = wrap(name);
    if (!field) return;
    var input = field.querySelector("input, select, textarea");
    var error = field.querySelector(".field__error");
    field.classList.toggle("has-error", Boolean(message));
    if (input) input.setAttribute("aria-invalid", message ? "true" : "false");
    if (error) error.textContent = message || "";
  }
  function clearErrors() {
    Array.prototype.forEach.call(form.querySelectorAll("[data-field]"), function (field) { setError(field.getAttribute("data-field"), ""); });
  }
  function validate() {
    var errors = {};
    if (val("firstName").length < 2) errors.firstName = "Merci d'indiquer votre prénom.";
    if (val("lastName").length < 2) errors.lastName = "Merci d'indiquer votre nom.";
    if (!EMAIL_RE.test(val("email"))) errors.email = "Merci d'indiquer une adresse e-mail valide.";
    if (val("phone") && !PHONE_RE.test(val("phone"))) errors.phone = "Ce numéro de téléphone ne semble pas valide.";
    if (!val("requestType")) errors.requestType = "Merci de choisir un type de demande.";
    if (!items().length) errors.selection = "Votre sélection est vide.";
    if (!form.elements.consent.checked) errors.consent = "Merci d'accepter la politique de confidentialité.";
    return errors;
  }
  function applyErrors(errors) {
    clearErrors();
    var first = null;
    Object.keys(errors).forEach(function (name) {
      if (name === "selection") return;
      setError(name, errors[name]);
      if (!first) first = form.elements[name];
    });
    if (first && first.focus) first.focus();
  }

  function setStatus(kind, message) {
    if (!status) return;
    if (kind === "error" && window.LFSSound) window.LFSSound.play("error");
    status.className = "form-status is-visible form-status--" + kind;
    status.textContent = message;
    status.setAttribute("role", kind === "error" ? "alert" : "status");
  }
  function clearStatus() { if (status) { status.className = "form-status"; status.textContent = ""; } }
  function setLoading(loading) {
    inFlight = loading;
    if (submit) {
      submit.disabled = loading;
      submit.setAttribute("aria-busy", loading ? "true" : "false");
      var spinner = submit.querySelector(".spinner");
      if (spinner) spinner.hidden = !loading;
    }
    if (submitLabel) submitLabel.textContent = loading ? "Envoi en cours…" : defaultLabel;
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (inFlight) return;
    clearStatus();
    var errors = validate();
    if (Object.keys(errors).length) {
      applyErrors(errors);
      setStatus("error", errors.selection || "Quelques champs sont à compléter avant l'envoi.");
      return;
    }
    clearErrors();

    var list = items();
    var payload = {
      idempotencyKey: idemKey,
      origin: "site_internet",
      submittedAt: new Date().toISOString(),
      customer: {
        firstName: val("firstName"),
        lastName: val("lastName"),
        email: val("email"),
        phone: val("phone") || null
      },
      requestType: val("requestType"),
      message: val("message"),
      consent: true,
      consentAt: new Date().toISOString(),
      items: list.map(function (i) {
        return {
          id: i.id,
          name: i.name,
          weight: i.weight || null,
          unit: i.unit || null,
          price: typeof i.price === "number" ? i.price : null,
          quantity: i.qty
        };
      }),
      locale: "fr-FR",
      page: location.href
    };
    var snapshot = list.slice();

    attempted = true;
    setLoading(true);
    var controller = new AbortController();
    var timer = window.setTimeout(function () { controller.abort(); }, C.REQUEST_TIMEOUT_MS || 30000);

    fetch(C.REQUEST_API_URL || "/api/demandes", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "Idempotency-Key": idemKey },
      body: JSON.stringify(payload),
      signal: controller.signal
    })
      .then(function (response) {
        return response.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (e) {}
          return { ok: response.ok, status: response.status, data: data };
        });
      })
      .then(function (result) {
        if (!result.ok) {
          var message = result.data && (result.data.message || (result.data.error && result.data.error.message));
          if (!message && result.status === 502) message = "Le service de La Ferme Savoyarde n'a pas pu enregistrer votre demande pour le moment.";
          if (!message && result.status === 503) message = "Le service de réception n'est pas encore configuré sur ce site.";
          setStatus("error", (message || "L'envoi a échoué (" + result.status + ").") + " Votre sélection et vos informations ont été conservées : vous pouvez réessayer.");
          return;
        }
        var reference = result.data && (result.data.reference || result.data.requestReference);
        showConfirmation(reference, snapshot, result.data);
      })
      .catch(function (error) {
        var message = error && error.name === "AbortError"
          ? "Le service met trop de temps à répondre. Vérifiez votre connexion puis réessayez."
          : "Impossible de joindre le service pour le moment. Vérifiez votre connexion puis réessayez.";
        setStatus("error", message + " Votre sélection et vos informations ont été conservées.");
      })
      .finally(function () {
        window.clearTimeout(timer);
        setLoading(false);
      });
  });

  function showConfirmation(reference, snapshot, result) {
    if (window.LFSSound) window.LFSSound.play("success");
    var refEl = confirmation ? confirmation.querySelector("[data-confirmation-ref]") : null;
    if (refEl) refEl.textContent = reference || "—";
    if (confirmation) {
      var note = confirmation.querySelector("[data-confirmation-note]");
      if (result && result.erpStatus && result.erpStatus !== "sent") {
        if (!note) {
          note = document.createElement("p");
          note.className = "request-confirmation__note";
          note.setAttribute("data-confirmation-note", "");
          var refBlock = confirmation.querySelector(".request-confirmation__ref");
          if (refBlock && refBlock.parentNode) refBlock.parentNode.insertBefore(note, refBlock.nextSibling);
          else confirmation.appendChild(note);
        }
        note.textContent = result.message || "Votre demande a été transmise par e-mail. L'enregistrement dans l'ERP n'est pas disponible pour le moment.";
      } else if (note) {
        note.remove();
      }
    }
    var listEl = confirmation ? confirmation.querySelector("[data-confirmation-items]") : null;
    if (listEl) {
      listEl.innerHTML = snapshot.map(function (item) {
        return '<div class="request-recap__item">' +
          '<span><span class="request-recap__name">' + esc(item.name) + '</span><br><span class="request-recap__meta">' + esc(itemMeta(item) || item.line || "") + '</span></span>' +
          '<span class="request-recap__qty">× ' + item.qty + '</span>' +
        '</div>';
      }).join("");
    }
    if (window.LFSSelection) window.LFSSelection.clear();
    try { sessionStorage.removeItem("lfs.demande.idem"); } catch (e) {}
    if (layout) layout.hidden = true;
    if (emptyState) emptyState.hidden = true;
    if (confirmation) {
      confirmation.hidden = false;
      confirmation.scrollIntoView({ behavior: "smooth", block: "start" });
      var focusTarget = confirmation.querySelector(".request-confirmation__title");
      if (focusTarget) { focusTarget.setAttribute("tabindex", "-1"); focusTarget.focus(); }
    }
  }

  form.addEventListener("input", function (event) {
    var field = event.target.closest("[data-field]");
    if (field) setError(field.getAttribute("data-field"), "");
  });

  /* Depuis cette page, « Continuer ma demande » referme simplement le tiroir. */
  document.addEventListener("click", function (event) {
    if (event.target.closest("[data-selection-continue]") && window.LFSSelection) {
      event.preventDefault();
      window.LFSSelection.close();
    }
  });

  renderRecap();
})();
