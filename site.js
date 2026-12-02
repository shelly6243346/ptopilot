(function () {
  "use strict";

  var KEY = "ptopilot.waitlist.v1";
  var form = document.getElementById("waitlist-form");
  if (!form) return;

  var success = document.getElementById("waitlist-success");
  var error = document.getElementById("form-error");
  var countNote = document.getElementById("waitlist-count");
  var another = document.getElementById("add-another");
  var successName = document.getElementById("success-name");

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return null;
    }
  }

  function save(entries) {
    try {
      localStorage.setItem(KEY, JSON.stringify(entries));
      return true;
    } catch (err) {
      return false;
    }
  }

  function showCount() {
    var entries = load();
    if (!countNote) return;
    if (!entries) {
      countNote.hidden = false;
      countNote.textContent = "This browser is not allowing local storage, so a signup cannot be kept.";
      return;
    }
    if (!entries.length) {
      countNote.hidden = true;
      return;
    }
    countNote.hidden = false;
    countNote.textContent = entries.length === 1
      ? "1 signup is saved in this browser."
      : entries.length + " signups are saved in this browser.";
  }

  function setError(message) {
    if (!error) return;
    if (!message) {
      error.hidden = true;
      error.textContent = "";
      return;
    }
    error.hidden = false;
    error.textContent = message;
  }

  function validEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    setError("");

    var name = form.name.value.trim();
    var email = form.email.value.trim();
    var company = form.company.value.trim();
    var installsRaw = form.installs.value.trim();
    var installs = Number(installsRaw);

    if (name.length < 2) {
      setError("Add your name so we know who joined.");
      form.name.focus();
      return;
    }
    if (!validEmail(email)) {
      setError("Enter an email address like name@company.com.");
      form.email.focus();
      return;
    }
    if (company.length < 2) {
      setError("Add the company name.");
      form.company.focus();
      return;
    }
    if (installsRaw === "" || !Number.isFinite(installs) || !Number.isInteger(installs) || installs < 0 || installs > 10000) {
      setError("Enter the number of installs per month as a whole number, 0 or more.");
      form.installs.focus();
      return;
    }

    var entries = load();
    if (!entries) {
      setError("This browser blocked local storage, so the signup was not saved.");
      return;
    }

    var now = new Date().toISOString();
    var existing = null;
    for (var i = 0; i < entries.length; i += 1) {
      if (String(entries[i].email).toLowerCase() === email.toLowerCase()) existing = entries[i];
    }
    if (existing) {
      existing.name = name;
      existing.company = company;
      existing.installsPerMonth = installs;
      existing.updatedAt = now;
    } else {
      entries.push({
        name: name,
        email: email,
        company: company,
        installsPerMonth: installs,
        createdAt: now
      });
    }

    if (!save(entries)) {
      setError("The signup could not be saved in this browser.");
      return;
    }

    form.hidden = true;
    if (success) {
      success.hidden = false;
      if (successName) successName.textContent = name;
      var detail = document.getElementById("success-detail");
      if (detail) {
        detail.textContent = existing
          ? "We updated the signup already stored for this email. It stays in this browser only. This demo does not email you, and the form is not sent to a server."
          : "We stored this signup in this browser only. This demo does not email you, and the form is not sent to a server.";
      }
    }
    showCount();
  });

  if (another) {
    another.addEventListener("click", function () {
      form.reset();
      form.hidden = false;
      if (success) success.hidden = true;
      setError("");
      form.name.focus();
    });
  }

  showCount();
})();
