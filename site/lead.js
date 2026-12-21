/* Care-community inquiry form -> Lead Net. Adults only.
   Defenses: two honeypots, js_check token, real-interaction check, 3 s minimum, spam/link filter
   (asks the person to edit, never drops silently), validation that focuses the field at fault,
   required consent box. The endpoint is assembled at submit time and never appears in markup.
   No email address anywhere in this file. */
(function () {
  "use strict";
  var CALL = document.documentElement.getAttribute("data-phone") || "";
  function endpoint() { return ["https://clients", ".eyetoad.com", "/lead/", "send.php"].join(""); }
  var SPAM = ["viagra", "casino", "payday", "backlink", "link building", "guest post", "seo service", "crypto", "bitcoin", "free money", "telegram", "whatsapp group", "click here"];
  function spammy(t) {
    t = String(t || "").toLowerCase();
    for (var i = 0; i < SPAM.length; i++) { if (t.indexOf(SPAM[i]) > -1) { return true; } }
    if (/[\u0400-\u04FF\u4E00-\u9FFF\u0600-\u06FF]/.test(t)) { return true; }
    return (t.match(/https?:\/\/|www\./g) || []).length > 0;
  }
  Array.prototype.forEach.call(document.querySelectorAll("form[data-lead]"), function (form) {
    var started = Date.now(), human = false, busy = false;
    var jc = form.querySelector("input[name=js_check]"); if (jc) { jc.value = "human-js-ok"; }
    ["pointerdown", "keydown", "touchstart", "input", "change", "click"].forEach(function (ev) { form.addEventListener(ev, function () { human = true; }, { passive: true }); });
    form.addEventListener("input", function (e) { if (e.target && e.target.removeAttribute) { e.target.removeAttribute("aria-invalid"); } });
    var msg = form.querySelector(".form-msg");
    var btn = form.querySelector("button[type=submit]");
    function say(text, bad, field) {
      msg.textContent = text; msg.className = bad ? "form-msg bad" : "form-msg";
      var f = field && form.elements[field];
      if (f && f.focus) { f.setAttribute("aria-invalid", "true"); f.focus(); } else { msg.focus(); }
    }
    function g(n) { var f = form.elements[n]; return f && typeof f.value === "string" ? f.value.trim() : ""; }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (busy) { return; }
      if (g("_honey") || g("website_url")) { form.reset(); say("Thanks. We got your inquiry."); return; }
      if (!human || Date.now() - started < 3000) { say("Please take a moment to check your details, then send again.", true); return; }
      var digits = g("phone").replace(/\D+/g, "");
      if (digits.length === 11 && digits.charAt(0) === "1") { digits = digits.slice(1); }
      if (!g("name") || g("name").length < 2) { say("Please add your name.", true, "name"); return; }
      if (!g("organization") || g("organization").length < 2) { say("Please add your organization.", true, "organization"); return; }
      if (!g("email") && !g("phone")) { say("Please add an email or a phone number so we can reach you.", true, "email"); return; }
      if (g("email") && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(g("email"))) { say("That email doesn't look right. Fix it or leave it blank.", true, "email"); return; }
      if (g("phone") && (!/^[2-9]\d{2}[2-9]\d{6}$/.test(digits) || /^(\d)\1{9}$/.test(digits))) { say("Please enter a 10-digit phone number, area code first, or leave it blank.", true, "phone"); return; }
      if (!g("community_type")) { say("Please choose the type of community.", true, "community_type"); return; }
      if (g("participants") && !/^\d{1,5}$/.test(g("participants"))) { say("Please enter a whole number for residents or participants, or leave it blank.", true, "participants"); return; }
      var flagged = spammy(g("name")) ? "name" : (spammy(g("organization")) ? "organization" : (spammy(g("message")) ? "message" : ""));
      if (flagged) { say("Please take web links and promotional wording out of your " + flagged + ", keep it in plain English, then send again.", true, flagged); return; }
      var consent = form.querySelector("input[name=consent]");
      if (!consent || !consent.checked) { say("Please confirm you are an adult and agree to be contacted about this inquiry.", true, "consent"); return; }
      busy = true;
      var host = location.hostname.replace(/^www\./, "");
      var ctext = form.querySelector(".consent-text");
      var fd = new FormData();
      ["name", "organization", "role", "email", "community_type", "participants"].forEach(function (n) { if (g(n)) { fd.append(n, g(n).slice(0, 120)); } });
      if (digits) { fd.append("phone", digits); }
      fd.append("message", g("message").slice(0, 800));
      fd.append("consent", "yes");
      fd.append("consent_text", ctext ? ctext.textContent.replace(/\s+/g, " ").trim() : "");
      fd.append("consent_at", new Date().toISOString());
      fd.append("site", "couchcape.com");
      fd.append("page", location.pathname.slice(0, 200));
      fd.append("form", "care-inquiry");
      fd.append("source", host + " care-inquiry form");
      fd.append("_subject", "New CouchCape inquiry - couchcape.com - " + g("name").slice(0, 40));
      fd.append("Referrer", (document.referrer || "Direct / none").slice(0, 300));
      fd.append("Submitted At", new Date().toLocaleString("en-US", { timeZone: "America/Denver" }) + " MT");
      fd.append("lead_device", window.innerWidth < 760 ? "phone" : "desktop");
      fd.append("js_check", "human-js-ok");
      fd.append("_t", String(started));
      fd.append("_honey", "");
      btn.disabled = true; btn.textContent = "Sending\u2026";
      fetch(endpoint(), { method: "POST", body: fd, headers: { "Accept": "application/json" }, credentials: "omit", referrerPolicy: "strict-origin-when-cross-origin" })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || !j.ok) { throw new Error("send failed"); } return j; }); })
        .then(function () {
          form.reset(); form.hidden = true;
          var box = form.parentNode.querySelector(".form-done");
          if (box) { box.hidden = false; box.focus(); }
        })
        .catch(function () {
          busy = false; btn.disabled = false; btn.textContent = btn.getAttribute("data-label");
          say("Sorry, that didn't go through." + (CALL ? " Please call " + CALL + " so your inquiry isn't lost." : " Please try again."), true);
        });
    });
  });
})();
