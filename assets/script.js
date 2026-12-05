(function () {
  "use strict";

  const STRINGS = window.APP_STRINGS || {};
  const LANG = (window.APP_LANG || "en");

  // Backend = the WordPress REST API (see assets/config.js).
  const API = String(window.ABHOLEN_API_BASE || "").replace(/\/+$/, "");

  const form        = document.getElementById("pickup-form");
  const stepsNav     = document.getElementById("steps");
  const panels       = Array.from(document.querySelectorAll(".panel"));
  const prevBtn       = document.getElementById("prev-btn");
  const nextBtn       = document.getElementById("next-btn");
  const submitBtn     = document.getElementById("submit-btn");
  const formError      = document.getElementById("form-error");
  const resultEl       = document.getElementById("result");

  const TOTAL_STEPS = panels.length;
  let currentStep = 1;
  
  
  // ---------- Error helpers (field highlighting + messages with phone link) ----------

  const SUPPORT_PHONE = window.SUPPORT_PHONE || "+41782570450";
  const SUPPORT_PHONE_DISPLAY = window.SUPPORT_PHONE_DISPLAY || "+41 78 257 04 50";

  /** Writes a message into `el`; the {phone} placeholder becomes a tel: link. */
  function setMessage(el, template) {
    el.textContent = "";
    const parts = String(template || "").split("{phone}");
    parts.forEach((part, i) => {
      if (part) el.appendChild(document.createTextNode(part));
      if (i < parts.length - 1) {
        const a = document.createElement("a");
        a.href = "tel:" + SUPPORT_PHONE;
        a.textContent = SUPPORT_PHONE_DISPLAY;
        el.appendChild(a);
      }
    });
  }

  // "validation" = the summary under the form belongs to highlighted fields,
  // "order" = the order request itself failed. Either way it must not outlive
  // the problem it describes.
  let formErrorKind = "";

  function clearFormError() {
    formError.textContent = "";
    formErrorKind = "";
  }

  /** Drops the summary once no field is highlighted any more (or the user edits after a failed order). */
  function clearSummaryIfResolved() {
    if (!formError.textContent) return;
    if (formErrorKind === "order" || !document.querySelector(".field.has-error")) {
      clearFormError();
    }
  }

  function clearFieldError(input) {
    const field = input && input.closest ? input.closest(".field") : null;
    if (!field) return;
    field.classList.remove("has-error");
    const p = field.querySelector(".field-error");
    if (p) p.remove();
    input.removeAttribute("aria-invalid");
    clearSummaryIfResolved();
  }

  function clearFieldErrors() {
    document.querySelectorAll(".field.has-error").forEach((f) => f.classList.remove("has-error"));
    document.querySelectorAll(".field-error").forEach((p) => p.remove());
    document.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
    clearFormError();
  }

  /** Highlights the field only; the reason is already shown elsewhere (e.g. the message under the address field). */
  function markFieldInvalid(input) {
    const field = input.closest(".field");
    if (!field) return;
    field.classList.add("has-error");
    input.setAttribute("aria-invalid", "true");
  }

  function setFieldError(input, message) {
    const field = input.closest(".field");
    if (!field) return;
    markFieldInvalid(input);
    const p = document.createElement("p");
    p.className = "field-error";
    setMessage(p, message);
    field.appendChild(p);
  }

  /**
   * errors: [{ input, message, kind: "missing" | "invalid", inline?: true }]
   * Highlights every failing field and shows one summary. The phone link is
   * only added when something other than "field missing" is wrong.
   * inline: the reason is already visible next to the field, so the field is only
   * highlighted and gets no second message. The summary below the form stays.
   */
  function reportErrors(errors) {
    clearFieldErrors();
    if (!errors.length) return true;
    errors.forEach((e) => (e.inline ? markFieldInvalid(e.input) : setFieldError(e.input, e.message)));
    // The summary (with the phone link when something is wrong beyond "missing")
    // always stays, inline errors included.
    const onlyMissing = errors.every((e) => e.kind === "missing");
    setMessage(formError, onlyMissing ? STRINGS.err_summary_missing : STRINGS.err_summary_with_phone);
    formErrorKind = "validation";
    errors[0].input.focus();
    return false;
  }

  // Typing or changing a field removes its own error.
  form.addEventListener("input", (e) => clearFieldError(e.target));
  form.addEventListener("change", (e) => clearFieldError(e.target));

    // Accepts Swiss landline or mobile numbers in national (0627970260) or
  // international (+41786021989) form; spaces, dashes, slashes, brackets are
  // ignored. Foreign +numbers are allowed too. Returns the cleaned number
  // or null if it doesn't look like a phone number.
  function normalizePhone(raw) {
    let d = String(raw).replace(/[\s().\-\/]/g, "");
    if (d.startsWith("0041")) d = "+" + d.slice(2);
    else if (/^41\d{9}$/.test(d)) d = "+" + d;
    d = d.replace(/^\+410/, "+41");                 // +41 (0)78 ... -> +4178 ...
    if (/^\+41\d{9}$/.test(d)) return d;            // +41786021989
    if (/^0\d{9}$/.test(d)) return d;               // 0627970260
    if (/^\+(?!41)[1-9]\d{7,14}$/.test(d)) return d; // other countries
    return null;
  }

    // ---------- Name length limit (first + last name combined) ----------

  // Combined limit, counted as "first last" (the two names plus the space between).
  const MAX_NAME_LENGTH = 49;
  const firstNameInput = document.getElementById("first_name");
  const lastNameInput  = document.getElementById("last_name");
  const nameLimitMsg   = document.getElementById("name-limit-message");

  function combinedNameLength(first, last) {
    return first.length + last.length + (first && last ? 1 : 0);
  }

  function showNameLimit(show) {
    nameLimitMsg.hidden = !show;
    nameLimitMsg.textContent = show
      ? (STRINGS.name_limit || "First and last name combined can be at most {max} characters.")
          .replace("{max}", String(MAX_NAME_LENGTH))
      : "";
  }

  /** Cuts the edited field so first + last never exceed the limit. */
  function enforceNameLimit(input, other) {
    const otherLen = other.value.length;
    const room = Math.max(0, MAX_NAME_LENGTH - otherLen - (otherLen ? 1 : 0));
    let exceeded = false;

    if (input.value.length > room) {
      const caret = input.selectionStart;
      input.value = input.value.slice(0, room);
      if (caret !== null) input.setSelectionRange(Math.min(caret, room), Math.min(caret, room));
      exceeded = true;
    }
    showNameLimit(exceeded);
  }

  firstNameInput.addEventListener("input", () => enforceNameLimit(firstNameInput, lastNameInput));
  lastNameInput.addEventListener("input", () => enforceNameLimit(lastNameInput, firstNameInput));

  // Typing into a field that is already at the limit changes nothing, so no
  // "input" event fires: catch that attempt here and show the message.
  [[firstNameInput, lastNameInput], [lastNameInput, firstNameInput]].forEach(([input, other]) => {
    input.addEventListener("beforeinput", (e) => {
      if (!e.data && e.inputType !== "insertFromPaste") return;
      const selected = input.selectionEnd - input.selectionStart;
      const room = MAX_NAME_LENGTH - other.value.length - (other.value ? 1 : 0);
      if (input.value.length - selected >= room) {
        showNameLimit(true);
      }
    });
  });

    // ---------- Customer type switch (individual / company) ----------

  const typeRadios       = Array.from(document.querySelectorAll('input[name="customer_type"]'));
  const individualFields = document.getElementById("individual-fields");
  const companyFields    = document.getElementById("company-fields");
  const companyInput     = document.getElementById("company");

  function getCustomerType() {
    const checked = typeRadios.find((r) => r.checked);
    return checked ? checked.value : "individual";
  }

  function applyCustomerType() {
    const isCompany = getCustomerType() === "company";
    individualFields.hidden = isCompany;
    companyFields.hidden = !isCompany;
	
    clearFieldErrors();

    // Typed values stay in their (hidden) inputs so switching back loses
    // nothing. Data of the inactive mode is never sent: validation and the
    // order request both look at getCustomerType().
    if (isCompany) showNameLimit(false);
  }

  typeRadios.forEach((r) => r.addEventListener("change", applyCustomerType));

  // ---------- Step 1: address autocomplete + validation ----------

  const addressInput = document.getElementById("address");
  const suggestBox    = document.getElementById("suggestions");
  const statusIcon     = document.getElementById("address-status-icon");
  const statusMessage  = document.getElementById("address-status-message");
  const addressField   = document.getElementById("address-field");
  const numberChoicesBox  = document.getElementById("number-choices");
  const numberChoicesList = document.getElementById("number-choices-list");
  
    const addressHelp     = document.getElementById("address-help");
  const addressHelpText = document.getElementById("address-help-text");

  function showAddressHelp(show) {
    addressHelp.hidden = !show;
    if (show) setMessage(addressHelpText, STRINGS.address_not_found_text);
    else addressHelpText.textContent = "";
  }

  const hidden = {
    street: document.getElementById("hidden-street"),
    house_number: document.getElementById("hidden-house-number"),
    zip: document.getElementById("hidden-zip"),
    city: document.getElementById("hidden-city"),
    country: document.getElementById("hidden-country"),
    house_key: document.getElementById("hidden-house-key"),
  };

  let debounceTimer = null;
  let activeIndex = -1;
  let currentSuggestions = [];
  let addressValidated = false;
  // Bumped on every new input/selection so a slow, outdated response is ignored.
  let validationSeq = 0;
  // Suggestion waiting for the user to pick one of its house numbers.
  let pendingAddress = null;

  // ---- Typed addresses (not in the suggestion list) ----------------------
  // If no suggestion fits, the customer just types the full address. When
  // they stop typing (pause / leave the field / Enter) the typed text is sent
  // straight to Swiss Post. A house number is optional here: if Post returns
  // a house key the address is fine (e.g. "Kloster Fahr, 8109").
  const TYPED_IDLE_MS = 2000;
  let typedTimer = null;
  // The address being checked came from typed text (house number may be empty).
  let currentIsTyped = false;
  // Verified label from a pause-check while the customer is still in the field.
  // The input text is NOT rewritten under their fingers; it is applied on blur / Continue.
  let deferredLabel = "";
  function applyDeferredLabel() {
    if (deferredLabel && addressValidated) addressInput.value = deferredLabel;
    deferredLabel = "";
  }
  // The dropdown currently shows city candidates for a typed zip.
  let cityPickerShown = false;
  // Swiss Post answers by address, so repeated checks cost no extra API call.
  const validationCache = new Map();
  // City names per zip (MapTiler), so the pause-check can tell a finished city from half a city.
  const zipCityCache = new Map();
  // The input text the suggestion list was built for (Enter must not pick from a stale list).
  let renderedQuery = "";
  // Continue was clicked while the address check was still running: go on once it is done.
  let pendingContinue = false;
  // The Continue handler is working (check + step change); further clicks are ignored.
  let continueRunning = false;

  /** "St. Gallen" / "Sankt Gallen" / "Zürich" -> comparable form. */
  function normCity(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/\b(sankt|saint|sainte|st|ste)\b\.?/g, "st")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  // "Bahnhofstrasse 12a, 9000 St. Gallen" / "Rue X 5-7 1003 Lausanne" / "Kloster Fahr, 8109"
  // street, optional house number, 4-digit zip, optional city.
  const TYPED_ADDRESS_RE =
    /^(.+?)(?:\s+(\d{1,4}\s?[a-zA-Z]?(?:\s?[-\u2013\/]\s?\d{1,4}\s?[a-zA-Z]?)?))?(?:\s*,\s*|\s+)(?:CH[-\s])?(\d{4})(?:\s+(.+))?$/i;

  /** Free text -> {street, house_number, zip, city, country} or null when there is no street + zip yet. */
  function parseTypedAddress(text) {
    const clean = String(text || "").trim().replace(/\s+/g, " ");
    const m = clean.match(TYPED_ADDRESS_RE);
    if (!m) return null;
    const street = m[1].replace(/[,\s]+$/, "");
    if (!street) return null;
    return {
      street,
      house_number: (m[2] || "").replace(/\s+/g, ""),
      zip: m[3],
      city: (m[4] || "").replace(/^[,\s]+|[,\s]+$/g, ""),
      country: "CH",
    };
  }

  /** City names for a 4-digit zip via MapTiler (already allowed in the CSP). [] when nothing found. */
  async function lookupCitiesByZip(zip) {
    if (zipCityCache.has(zip)) return zipCityCache.get(zip);
    const url =
      "https://api.maptiler.com/geocoding/" + encodeURIComponent(zip) + ".json?" +
      new URLSearchParams({
        key: window.MAPTILER_KEY || "",
        country: "ch",
        language: LANG,
        limit: "5",
        types: "postal_code",
      });
    try {
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      const names = [];
      const add = (n) => {
        n = String(n || "").replace(zip, "").replace(/^[,\s]+|[,\s]+$/g, "");
        if (n && !/^\d+$/.test(n) && names.indexOf(n) === -1) names.push(n);
      };
      (data.features || []).forEach((f) => {
        const ctx = Array.isArray(f.context) ? f.context : [];
        ["municipality", "locality", "place"].forEach((prefix) => {
          const hit = ctx.find((c) => typeof c.id === "string" && c.id.indexOf(prefix + ".") === 0);
          if (hit) add(hit.text);
        });
        add(f.text);
        // "3172 Niederwangen, Köniz, Bern" -> first part after the zip
        if (f.place_name) add(String(f.place_name).split(",")[0]);
      });
      if (names.length) zipCityCache.set(zip, names);
      return names;
    } catch (err) {
      return [];
    }
  }

  function clearSuggestions() {
    suggestBox.innerHTML = "";
    suggestBox.classList.remove("show");
    currentSuggestions = [];
    activeIndex = -1;
    renderedQuery = "";
  }

  function clearHiddenFields() {
    Object.values(hidden).forEach((el) => (el.value = ""));
  }

  function clearNumberChoices() {
    pendingAddress = null;
    numberChoicesList.innerHTML = "";
    numberChoicesBox.hidden = true;
  }

  function setAddressStatus(state, message) {
    showAddressHelp(false);	
    statusIcon.classList.remove("valid", "invalid", "loading", "show");
    statusMessage.classList.remove("valid", "invalid");
    addressField.classList.remove("has-status");

    if (state === "none") {
      statusMessage.textContent = "";
      updateNextButton();
      return;
    }

    addressField.classList.add("has-status");
    statusIcon.classList.add("show", state);
    setMessage(statusMessage, message || "");
    if (state === "valid" || state === "invalid") {
      statusMessage.classList.add(state);
    }
    updateNextButton();
  }

  /** "Schwimmbadweg 1, 9104 Waldstatt" - one label format for the whole flow. */
  function formatAddressLabel(a) {
    const streetLine = [a.street, a.house_number].filter(Boolean).join(" ");
    const cityLine = [a.zip, a.city].filter(Boolean).join(" ");
    return [streetLine, cityLine].filter(Boolean).join(", ");
  }

  function setHidden(a) {
    hidden.street.value = a.street || "";
    hidden.house_number.value = a.house_number || "";
    hidden.zip.value = a.zip || "";
    hidden.city.value = a.city || "";
    hidden.country.value = a.country || "CH";
    hidden.house_key.value = "";
    clearFieldError(addressInput);	
  }

  function renderSuggestions(list) {
    currentSuggestions = list;
    activeIndex = -1;
    suggestBox.innerHTML = "";

    if (!list.length) {
      suggestBox.classList.remove("show");
      return;
    }

    list.forEach((item, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = item.label;
      btn.addEventListener("click", () => selectSuggestion(item));
      btn.dataset.index = String(index);
      suggestBox.appendChild(btn);
    });

    suggestBox.classList.add("show");
  }

  /** "26 - 28" / "26-28" -> ["26","27","28"]; null when not a numeric range. */
  function expandHouseNumberRange(value) {
    const match = String(value).trim().match(/^(\d+)\s*[-\u2013]\s*(\d+)$/);
    if (!match) return null;
    const start = Number(match[1]);
    const end = Number(match[2]);
    if (end <= start) return null;
    // Absurdly wide ranges are bad data; offer just the endpoints.
    if (end - start > 12) return [String(start), String(end)];
    const numbers = [];
    for (let n = start; n <= end; n++) numbers.push(String(n));
    return numbers;
  }

  async function selectSuggestion(item, opts) {
    opts = opts || {};
    const seq = ++validationSeq;
    addressValidated = false;
    clearNumberChoices();
    // An automatic check (typing pause) must not take the choices away from the
    // customer: the list stays until the address is verified or something is picked.
    if (!opts.silent) clearSuggestions();
    cityPickerShown = false;
    setHidden(item);
    currentIsTyped = !!(opts.typed || item.typed);
    if (!opts.keepText) addressInput.value = item.label; // typed text stays as typed

    // Suggestions from the list need a house number; typed addresses may go without.
    if (!String(item.house_number).trim() && !currentIsTyped) {
      setAddressStatus("invalid", STRINGS.house_number_missing || "House number is missing.");
      return;
    }

    // OSM sometimes maps a whole building row as one range entry ("26 - 28");
    // Swiss Post only knows the single numbers, so let the user pick theirs.
    const range = expandHouseNumberRange(item.house_number);
    if (!range) {
      return validateAddress(item, opts);
    }

    setAddressStatus("loading", STRINGS.validating || "");
    let existing = range;
    try {
      const res = await fetch(
        API + "/house-numbers?" + new URLSearchParams({
          zip: item.zip,
          street: item.street,
          numbers: range.join(","),
        })
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.numbers)) existing = data.numbers;
      }
    } catch (err) {
      // Lookup failed: keep every candidate, validation is the final gate.
    }
    if (seq !== validationSeq) return;

    const choices = existing.length ? existing : range;
    if (choices.length === 1) {
      return validateAddress(withHouseNumber(item, choices[0]), opts);
    }

    setAddressStatus("none");
    clearSuggestions(); // the house-number buttons take over
    pendingAddress = item;
    choices.forEach((number) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = number;
      btn.addEventListener("click", () => chooseNumber(number));
      numberChoicesList.appendChild(btn);
    });
    numberChoicesBox.hidden = false;
  }

  function withHouseNumber(item, houseNumber) {
    const next = Object.assign({}, item, { house_number: houseNumber });
    next.label = formatAddressLabel(next);
    return next;
  }

  function chooseNumber(houseNumber) {
    if (!pendingAddress) return;
    const address = withHouseNumber(pendingAddress, houseNumber);
    clearNumberChoices();
    ++validationSeq;
    setHidden(address);
    addressInput.value = address.label;
    validateAddress(address);
  }

  async function fetchSuggestions(query) {
    try {
      const url =
        "https://api.maptiler.com/geocoding/" + encodeURIComponent(query) + ".json?" +
        new URLSearchParams({
          key: window.MAPTILER_KEY || "",
          country: "ch",
          language: LANG,
          limit: "6",
          autocomplete: "true",
          types: "address",
        });

      const res = await fetch(url);
      if (!res.ok) throw new Error("bad_response");
      const data = await res.json();
	  if (query !== addressInput.value.trim()) return; // outdated response
      if (cityPickerShown || addressValidated) return; // city choices / verified address stay as they are

      // MapTiler's `municipality.*` is the commune; `place.*` is only a
      // neighbourhood/hamlet, so it is the last resort.
      const CITY_PREFIXES = ["municipality", "locality", "place"];
      const contextText = (context, prefix) => {
        const hit = context.find((c) => typeof c.id === "string" && c.id.indexOf(prefix + ".") === 0);
        return hit && hit.text ? String(hit.text).trim() : "";
      };

      const suggestions = (data.features || [])
        .map((f) => {
          // Second line of defence next to `country=ch`: Swiss street addresses only.
          if (!f.properties || f.properties.country_code !== "ch") return null;
          if (!Array.isArray(f.place_type) || f.place_type.indexOf("address") === -1) return null;

          const context = Array.isArray(f.context) ? f.context : [];
          const street = String(f.text || "").trim();
          const houseNumber = typeof f.address === "string" ? f.address.trim() : "";
          const zip = contextText(context, "postal_code");
          let city = "";
          for (const prefix of CITY_PREFIXES) {
            city = contextText(context, prefix);
            if (city) break;
          }
          if (!street || !city) return null;

          const item = { street, house_number: houseNumber, zip, city, country: "CH" };
          item.label = formatAddressLabel(item);
          return item;
        })
        .filter(Boolean);

      renderSuggestions(suggestions);
      renderedQuery = query;
      // Nothing found for a reasonably complete query: explain + offer the way out.
      // 8 = minimum characters before we conclude "not found"; tune as needed.
      // A typed full address is checked by Swiss Post once the customer stops typing instead.
      if (!suggestions.length && query.length >= 8 && !parseTypedAddress(query)) {
        setAddressStatus("none");
        showAddressHelp(true);
      }
    } catch (err) {
      clearSuggestions();
    }
  }

  /**
   * A finished check that did not verify the address always tells the customer,
   * also after the automatic check following a typing pause: that check only runs
   * once the city is a real city for the zip, so staying silent would just leave
   * the customer waiting (it used to, e.g. after fixing a spacing in a street
   * that still had no house number).
   */
  function reportFailure(address, technical) {
    if (technical) {
      // Not the customer's fault: apologise + phone number.
      setAddressStatus("invalid", STRINGS.address_check_failed || STRINGS.address_invalid || "");
    } else if (!String(address.house_number).trim()) {
      // Typed without a number: that is the real reason, not "not supported by Swiss Post".
      setAddressStatus("invalid", STRINGS.house_number_missing || "House number is missing.");
    } else {
      // Address not supported by Swiss Post: explanation + solution (3ai).
      setAddressStatus("invalid", STRINGS.not_deliverable || STRINGS.address_invalid || "");
      showAddressHelp(true);
    }
  }

  async function validateAddress(address, opts) {
    opts = opts || {};
    const seq = ++validationSeq;
    addressValidated = false;
    hidden.house_key.value = "";

    if (!String(address.house_number).trim() && !currentIsTyped) {
      setAddressStatus("invalid", STRINGS.house_number_missing || "House number is missing.");
      return;
    }

    setAddressStatus("loading", STRINGS.validating || "");

    try {
      const payload = {
        // Swiss Post requires the name keys, but company mode sends them empty.
        first_name: getCustomerType() === "company" ? "" : document.getElementById("first_name").value,
        last_name: getCustomerType() === "company" ? "" : document.getElementById("last_name").value,
        street: address.street,
        house_number: address.house_number,
        zip: address.zip,
        city: address.city,
        country: address.country,
      };
      const cacheKey = JSON.stringify(payload).toLowerCase();

      let data = validationCache.get(cacheKey);
      if (!data) {
        const res = await fetch(API + "/validate-address", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        data = await res.json();
        const isTechnical = !data.valid &&
          ["rate_limited", "auth_failed", "validation_unreachable"].indexOf(data.message) !== -1;
        if (!isTechnical) validationCache.set(cacheKey, data);
      }
      if (seq !== validationSeq) return; // user typed or picked something else meanwhile

      if (data.valid && data.houseKey) {
        // The backend may have matched a postal locality that differs from
        // MapTiler's commune (6067 Melchtal vs Kerns) - use the matched one.
        const city = data.city || address.city;
        hidden.city.value = city;
        hidden.house_key.value = data.houseKey;
        const label = formatAddressLabel(Object.assign({}, address, { city }));
        // Pause-check while the customer is still in the field: don't touch their text.
        const defer = !!opts.silent && document.activeElement === addressInput;
        if (defer) deferredLabel = label;
        else { addressInput.value = label; deferredLabel = ""; }
        addressValidated = true;
        clearSuggestions(); // verified: nothing left to choose
        setAddressStatus("valid", defer
          ? (STRINGS.address_valid || "") + ": " + label
          : (STRINGS.address_valid || ""));
        // Start loading the dates now, so step 2 is usually ready instantly.
        loadPickupOptions();
      } else if (data.valid) {
        // Matched but without a building key: pickup dates can't be looked up.
        reportFailure(address, false);
      } else {
        const technical = ["rate_limited", "auth_failed", "validation_unreachable"].indexOf(data.message) !== -1;
        reportFailure(address, technical);
      }
    } catch (err) {
      if (seq !== validationSeq) return;
      reportFailure(address, true);
    }
  }

  /**
   * The customer typed the whole address instead of picking a suggestion.
   * trigger: "pause" (only runs for a complete address; a failed check is reported), "blur" (quiet: never complains about
   * unfinished text, never opens the city picker) or "enter" (Enter key / Continue).
   */
  async function submitTypedAddress(trigger) {
    clearTimeout(typedTimer);
    if (addressValidated || pendingAddress) return;
    if (statusIcon.classList.contains("loading")) return;
    const text = addressInput.value.trim();
    if (!text) return;

    // The automatic check only runs while the customer types at the END of the text
    // (the city). With the caret further left they are editing the street or house
    // number ("1" on its way to "12"): don't guess, wait for Enter / leaving the field / Continue.
    if (trigger === "pause" && addressInput.selectionStart !== addressInput.value.length) return;

    const parsed = parseTypedAddress(text);
    if (!parsed) {
      // Only an explicit Enter / Continue complains about unfinished text. Merely
      // leaving the field (blur) stays quiet; Continue reports it later anyway.
      if (trigger === "enter" && text.length >= 3) {
        setAddressStatus("invalid", STRINGS.address_incomplete || "");
      }
      return;
    }
    // Pause-check only for addresses that already carry a plausible city; a bare zip
    // (or half a city name) waits for Enter / leaving the field / Continue.
    if (trigger === "pause" && (!parsed.city || parsed.city.length < 3)) return;

    // ...and only when that city is a real city for this zip. This keeps half-typed
    // names ("Sankt" of "Sankt Gallen") away from Swiss Post.
    if (trigger === "pause") {
      const seqBefore = validationSeq;
      const known = await lookupCitiesByZip(parsed.zip);
      if (seqBefore !== validationSeq || addressValidated || pendingAddress) return;
      const typedCity = normCity(parsed.city);
      if (!known.some((c) => normCity(c) === typedCity)) return; // not finished yet: wait
    }
    clearTimeout(debounceTimer);

    // No house number typed, but the suggestion list knows numbers for this
    // street: the number is simply missing, don't let Swiss Post guess a building.
    if (!parsed.house_number) {
      const street = parsed.street.toLowerCase();
      const streetHasNumbers = currentSuggestions.some((sg) =>
        sg.house_number && String(sg.street).toLowerCase() === street && (!sg.zip || sg.zip === parsed.zip));
      if (streetHasNumbers) {
        if (trigger !== "pause") setAddressStatus("invalid", STRINGS.house_number_missing || "");
        return;
      }
    }

    // City missing: find the city for this zip. One hit is used, several are offered.
    if (!parsed.city) {
      const seqBefore = validationSeq;
      setAddressStatus("loading", STRINGS.validating || "");
      const cities = await lookupCitiesByZip(parsed.zip);
      if (seqBefore !== validationSeq) return; // customer typed on meanwhile
      if (cities.length === 1) {
        parsed.city = cities[0];
      } else if (cities.length > 1) {
        const list = cities.map((city) => {
          const item = { street: parsed.street, house_number: parsed.house_number, zip: parsed.zip, city, country: "CH", typed: true };
          item.label = formatAddressLabel(item);
          return item;
        });
        setAddressStatus("none");
        // The customer already left the field: don't pop a list open under it.
        if (trigger === "blur") return;
        renderSuggestions(list);
        cityPickerShown = true;
        return;
      } else {
        if (trigger === "pause") setAddressStatus("none");
        else setAddressStatus("invalid", STRINGS.city_missing || STRINGS.address_incomplete || "");
        return;
      }
    }

    parsed.label = formatAddressLabel(parsed);
    return selectSuggestion(parsed, { keepText: true, typed: true, silent: trigger === "pause" });
  }

  addressInput.addEventListener("input", () => {
    pendingContinue = false; // the address changed: an earlier Continue click no longer applies
    ++validationSeq;
    addressValidated = false;
    deferredLabel = "";
    setAddressStatus("none");
    clearHiddenFields();
    clearNumberChoices();
    currentIsTyped = false;
    cityPickerShown = false;

    const query = addressInput.value.trim();
    clearTimeout(debounceTimer);
    clearTimeout(typedTimer);

    if (query.length < 2) {
      clearSuggestions();
      return;
    }

    debounceTimer = setTimeout(() => fetchSuggestions(query), 250);

    // Looks like a complete address (street + postcode)? Check it once the customer pauses.
    if (parseTypedAddress(query)) {
      typedTimer = setTimeout(() => submitTypedAddress("pause"), TYPED_IDLE_MS);
    }
  });

  addressInput.addEventListener("keydown", (e) => {
    // Enter without a highlighted suggestion.
    if (e.key === "Enter" && activeIndex < 0 && !e.isComposing && !addressValidated && !pendingAddress) {
      e.preventDefault();
      const text = addressInput.value.trim();
      const complete = !!parseTypedAddress(text);
      if (currentSuggestions.length && cityPickerShown) {
        // City choices are open: highlight the first one instead of guessing.
        activeIndex = 0;
        Array.from(suggestBox.querySelectorAll("button")).forEach((b, i) => b.classList.toggle("active", i === 0));
      } else if (currentSuggestions.length && !complete) {
        // Unfinished text with a list open: Enter picks the top suggestion.
        // A list built for older text is not trusted; wait for the fresh one.
        if (renderedQuery === text) selectSuggestion(currentSuggestions[0]);
      } else if (text) {
        submitTypedAddress("enter");
      }
      return;
    }
    if (!currentSuggestions.length) return;
    const buttons = Array.from(suggestBox.querySelectorAll("button"));

    if (e.key === "ArrowDown") {
      e.preventDefault();
      activeIndex = Math.min(activeIndex + 1, buttons.length - 1);
      buttons.forEach((b, i) => b.classList.toggle("active", i === activeIndex));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activeIndex = Math.max(activeIndex - 1, 0);
      buttons.forEach((b, i) => b.classList.toggle("active", i === activeIndex));
    } else if (e.key === "Enter") {
      if (activeIndex >= 0) {
        e.preventDefault();
        selectSuggestion(currentSuggestions[activeIndex]);
      }
    } else if (e.key === "Escape") {
      clearSuggestions();
    }
  });

  // Clicking a suggestion must not blur the input (that would count as "done typing").
  suggestBox.addEventListener("mousedown", (e) => e.preventDefault());

  // Leaving the field without picking a suggestion: check what was typed.
  function scheduleBlurCheck() {
    const seqAtBlur = validationSeq;
    setTimeout(() => {
      // Something else happened meanwhile (suggestion picked, typing resumed).
      if (seqAtBlur !== validationSeq) return;
      if (addressValidated) { applyDeferredLabel(); return; }
      if (pendingAddress) return;
      submitTypedAddress("blur");
    }, 200);
  }

  const insideChoices = (el) => !!el && (suggestBox.contains(el) || numberChoicesBox.contains(el));

  addressInput.addEventListener("blur", (e) => {
    // Tabbing into the suggestion / house-number buttons is not "leaving".
    if (insideChoices(e.relatedTarget)) return;
    scheduleBlurCheck();
  });

  // Keyboard users: once focus leaves the list (and doesn't go back to the field), it counts as leaving.
  [suggestBox, numberChoicesBox].forEach((box) => {
    box.addEventListener("focusout", (e) => {
      const to = e.relatedTarget;
      if (to === addressInput || insideChoices(to)) return;
      scheduleBlurCheck();
    });
  });

  document.addEventListener("click", (e) => {
    if (!addressField.contains(e.target)) {
      clearSuggestions();
    }
  });

  // ---------- Step 2: pickup date / place ----------

  const pickupDateSelect  = document.getElementById("pickup_date");
  const pickupPlaceSelect = document.getElementById("pickup_place");
  const pickupLoading      = document.getElementById("pickup-options-loading");
  const pickupError        = document.getElementById("pickup-options-error");
   setMessage(pickupError, STRINGS.pickup_options_error);
  let pickupOptionsLoaded = false;
  // The house_key the dates/places in the selects were loaded for. If the
  // address (and so its house_key) changes, they are stale and get reloaded.
  let pickupOptionsKey = "";
  let pickupSeq = 0;

  function resetPickupOptions() {
    pickupOptionsLoaded = false;
    pickupOptionsKey = "";
    pickupDateSelect.innerHTML = '<option value="">' + (STRINGS.choose_date || "") + "</option>";
    pickupPlaceSelect.innerHTML = '<option value="">' + (STRINGS.choose_place || "") + "</option>";
  }

  // house_key currently being fetched (prefetch or step-2 load), "" if none.
  let pickupInflightKey = "";

  async function loadPickupOptions() {
    const key = hidden.house_key.value;
    if (!key) return;
    // Already loaded or already loading for this exact address: nothing to do.
    if (key === pickupOptionsKey && pickupOptionsLoaded) return;
    if (key === pickupInflightKey) return;

    const seq = ++pickupSeq;
    pickupInflightKey = key;
    resetPickupOptions();
    pickupLoading.style.display = "block";
    pickupError.style.display = "none";

    try {
      const res = await fetch(
        API + "/collection-instructions?house_key=" + encodeURIComponent(key) + "&lang=" + LANG
      );
      const data = await res.json();
      if (seq !== pickupSeq) return; // a newer load replaced this one

      pickupDateSelect.innerHTML = '<option value="">' + (STRINGS.choose_date || "") + "</option>";
      (data.dates || []).forEach((date) => {
        const opt = document.createElement("option");
        opt.value = date;
        opt.textContent = date;
        pickupDateSelect.appendChild(opt);
      });

      pickupPlaceSelect.innerHTML = '<option value="">' + (STRINGS.choose_place || "") + "</option>";
      (data.places || []).forEach((place) => {
        const opt = document.createElement("option");
        opt.value = place.name;
        opt.textContent = place.label;
        pickupPlaceSelect.appendChild(opt);
      });

      pickupLoading.style.display = "none";
      pickupInflightKey = "";

      if (!(data.dates || []).length && !(data.places || []).length) {
        pickupError.style.display = "block";
      } else {
        pickupOptionsLoaded = true;
        pickupOptionsKey = key;
      }
    } catch (err) {
      if (seq !== pickupSeq) return;
      pickupInflightKey = "";
      pickupLoading.style.display = "none";
      pickupError.style.display = "block";
    }
  }

  // ---------- Step navigation ----------

  /**
   * Step 1: while the address check runs, "Continue" shows a spinner and looks
   * disabled (aria-disabled), but it is NOT a disabled element: a click during the
   * check is remembered and carried out when the check finishes, so it is never
   * lost. Otherwise it stays clickable so the click can check what was typed and
   * show exactly what is missing. Other steps: always enabled.
   */
  function isAddressChecking() {
    return currentStep === 1 && statusIcon.classList.contains("loading");
  }

  function updateNextButton() {
    const loading = isAddressChecking();
    // index.html ships the button with the "disabled" attribute; it must never stay
    // disabled, otherwise clicks during the check could not be remembered.
    nextBtn.disabled = false;
    nextBtn.setAttribute("aria-disabled", String(loading));
    nextBtn.classList.toggle("is-loading", loading);
    nextBtn.setAttribute("aria-busy", String(loading));

    // Check finished and Continue was clicked meanwhile: carry on now.
    if (!loading && pendingContinue && currentStep === 1) {
      pendingContinue = false;
      setTimeout(() => nextBtn.click(), 0);
    }
  }

  function updateStepUI() {
    panels.forEach((p) => p.classList.toggle("active", Number(p.dataset.panel) === currentStep));
    stepsNav.querySelectorAll(".step").forEach((li) => {
      const n = Number(li.dataset.step);
      li.classList.toggle("active", n === currentStep);
      li.classList.toggle("done", n < currentStep);
    });

    prevBtn.style.display = currentStep === 1 ? "none" : "inline-block";
    nextBtn.style.display = currentStep === TOTAL_STEPS ? "none" : "inline-flex";
    submitBtn.style.display = currentStep === TOTAL_STEPS ? "inline-block" : "none";
    updateNextButton();
  }

      function validateStep1() {
    const isCompany = getCustomerType() === "company";
    const firstName = firstNameInput.value.trim();
    const lastName = lastNameInput.value.trim();
    const errors = [];

    if (isCompany) {
      if (!companyInput.value.trim()) {
        errors.push({ input: companyInput, kind: "missing", message: STRINGS.err_company_missing });
      }
    } else {
      if (!firstName) errors.push({ input: firstNameInput, kind: "missing", message: STRINGS.err_first_name_missing });
      if (!lastName) errors.push({ input: lastNameInput, kind: "missing", message: STRINGS.err_last_name_missing });
      if (firstName && lastName && combinedNameLength(firstName, lastName) > MAX_NAME_LENGTH) {
        showNameLimit(true);
        errors.push({
          input: firstNameInput,
          kind: "invalid",
          message: (STRINGS.name_limit || "").replace("{max}", String(MAX_NAME_LENGTH)),
        });
      }
    }

    if (!addressInput.value.trim()) {
      errors.push({ input: addressInput, kind: "missing", message: STRINGS.err_address_missing });
    } else if (!addressValidated || !hidden.house_key.value) {
      if (pendingAddress) {
        errors.push({ input: addressInput, kind: "missing", message: STRINGS.err_pick_number });
      } else if (statusIcon.classList.contains("loading")) {
        errors.push({ input: addressInput, kind: "missing", message: STRINGS.address_checking });
      } else if (hidden.street.value && !hidden.house_number.value.trim() && !currentIsTyped) {
        errors.push({
          input: addressInput, kind: "missing", message: STRINGS.house_number_missing,
          inline: statusMessage.classList.contains("invalid") && !!statusMessage.textContent,
        });
      } else if (!addressHelp.hidden || statusMessage.classList.contains("invalid")) {
        // The message under the field (or the help box) already says what is wrong.
        errors.push({ input: addressInput, kind: "invalid", message: STRINGS.err_address_failed, inline: true });
      } else {
        errors.push({ input: addressInput, kind: "missing", message: STRINGS.select_suggestion });
      }
    }

    return reportErrors(errors);
  }

  function validateStep2() {
    if (!pickupOptionsLoaded || pickupOptionsKey !== hidden.house_key.value) {
      return reportErrors([{ input: pickupDateSelect, kind: "invalid", message: STRINGS.pickup_options_error }]);
    }
    const errors = [];
    if (!pickupDateSelect.value) {
      errors.push({ input: pickupDateSelect, kind: "missing", message: STRINGS.err_pickup_date_missing });
    }
    if (!pickupPlaceSelect.value) {
      errors.push({ input: pickupPlaceSelect, kind: "missing", message: STRINGS.err_pickup_place_missing });
    }
    return reportErrors(errors);
  }

  function validateStep4() {
    const emailInput = document.getElementById("email");
    const phoneInput = document.getElementById("phone");
    const email = emailInput.value.trim();
    const phone = phoneInput.value.trim();
    const errors = [];

    if (!email) {
      errors.push({ input: emailInput, kind: "missing", message: STRINGS.err_email_missing });
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      errors.push({ input: emailInput, kind: "invalid", message: STRINGS.err_email_invalid });
    }

    if (!phone) {
      errors.push({ input: phoneInput, kind: "missing", message: STRINGS.err_phone_missing });
    } else if (!normalizePhone(phone)) {
      errors.push({ input: phoneInput, kind: "invalid", message: STRINGS.err_phone_invalid });
    }

    return reportErrors(errors);
  }

  nextBtn.addEventListener("click", async () => {
    if (currentStep === 1) {
      if (continueRunning) return;
      if (isAddressChecking()) { pendingContinue = true; return; } // runs when the check is done
      pendingContinue = false;
      continueRunning = true;
      try {
        clearFieldErrors();
        applyDeferredLabel();
        // Typed address nobody has checked yet (Continue pressed right away): check it now.
        if (!addressValidated && !pendingAddress && addressInput.value.trim()) {
          await submitTypedAddress("enter");
        }
        if (!validateStep1()) return;
        currentStep = 2;
        updateStepUI();
      } finally {
        continueRunning = false;
      }
      // Normally already prefetched (or still in flight); this only starts a
      // load if the prefetch failed or the address changed since.
      if (!pickupOptionsLoaded || pickupOptionsKey !== hidden.house_key.value) {
        await loadPickupOptions();
      }
      return;
    }

    clearFieldErrors();

    if (currentStep === 2) {
      if (!validateStep2()) return;
      currentStep = 3;
      updateStepUI();
      return;
    }
  });

  prevBtn.addEventListener("click", () => {
    clearFieldErrors();
    if (currentStep > 1) {
      currentStep -= 1;
      updateStepUI();
    }
  });

  // ---------- Final submit ----------

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (currentStep !== TOTAL_STEPS) return; // safety net: never submit early
    clearFieldErrors();

    if (!validateStep4()) return;

    submitBtn.disabled = true;
    submitBtn.textContent = STRINGS.processing || "";

    try {
      const res = await fetch(API + "/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_type: getCustomerType(),
          first_name: getCustomerType() === "company" ? "" : firstNameInput.value,
          last_name: getCustomerType() === "company" ? "" : lastNameInput.value,
          company: getCustomerType() === "company" ? companyInput.value : "",
          street: hidden.street.value,
          house_number: hidden.house_number.value,
          zip: hidden.zip.value,
          city: hidden.city.value,
          house_key: hidden.house_key.value,
          pickup_date: pickupDateSelect.value,
          pickup_place: pickupPlaceSelect.value,
          parcel_size: "LARGE",
          email: document.getElementById("email").value,
          phone: normalizePhone(document.getElementById("phone").value) || "",
          lang: LANG,
          contact_hp: document.getElementById("contact_hp").value, // honeypot, must stay empty
        }),
      });
      const data = await res.json();

      if (data.success) {
        form.style.display = "none";
        stepsNav.style.display = "none";
        resultEl.style.display = "block";
        resultEl.className = "result success";
        resultEl.textContent = "";
        const addLine = (text) => {
          const p = document.createElement("p");
          p.textContent = text;
          resultEl.appendChild(p);
          return p;
        };
        addLine(STRINGS.order_success || "");
        addLine((STRINGS.order_reference || "") + ": " + data.reference);
        if (data.trackingUrl && /^https:\/\//i.test(data.trackingUrl)) {
          const p = document.createElement("p");
          const a = document.createElement("a");
          a.href = data.trackingUrl;
          a.target = "_blank";
          a.rel = "noopener";
          a.textContent = STRINGS.track_shipment || "";
          p.appendChild(a);
          resultEl.appendChild(p);
        }
      } else {
        setMessage(formError, STRINGS.order_failed);
        formErrorKind = "order";
        submitBtn.disabled = false;
        submitBtn.textContent = STRINGS.submit || "";
      }
    } catch (err) {
      setMessage(formError, STRINGS.order_failed);
      formErrorKind = "order";
      submitBtn.disabled = false;
      submitBtn.textContent = STRINGS.submit || "";
    }
  });

  // Enter in a field: advance to the next step, only submit on the last one.
  // (Without this the browser clicks the hidden submit button on step 1/2 and
  // the final-step validation complains about fields the user can't see.)
  form.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.defaultPrevented || e.isComposing) return;
    const t = e.target;
    if (!t || (t.tagName !== "INPUT" && t.tagName !== "SELECT")) return;
    if (t.type === "radio" || t.type === "checkbox") return;
    e.preventDefault();
    if (currentStep < TOTAL_STEPS) nextBtn.click();
    else form.requestSubmit ? form.requestSubmit() : submitBtn.click();
  });

  updateStepUI();
})();