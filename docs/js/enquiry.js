"use strict";

// Sends the contact form to the "enquiry" function, which checks it and saves it as a lead.
// The key below is public by design. It does not let anyone read or change your data.
var ENDPOINT = "https://lhiqldatpgvofawwjiin.supabase.co/functions/v1/enquiry";
var PUBLIC_KEY = "sb_publishable_9xJ3CPjctFy9h62rX20Jrg_syEjgx_g";

var form = document.getElementById("enquiryForm");
var button = document.getElementById("enqBtn");
var message = document.getElementById("enqMessage");

function show(text, ok) {
  message.textContent = text;
  message.className = "enq-message " + (ok ? "is-ok" : "is-error");
}

var fields = ["eName", "eContact", "eMessage"].map(function (id) { return document.getElementById(id); });
var sending = false;
fields.forEach(function (field) {
  field.addEventListener("input", function () {
    if (!field.hasAttribute("aria-invalid")) return;
    field.removeAttribute("aria-invalid");
    field.removeAttribute("aria-describedby");
    message.textContent = "";
  });
});
function invalid(field, text) {
  field.setAttribute("aria-invalid", "true");
  field.setAttribute("aria-describedby", "enqMessage");
  show(text, false);
  field.focus();
}
form.addEventListener("submit", async function (event) {
  event.preventDefault();
  if (sending) return;
  fields.forEach(function (field) {
    field.removeAttribute("aria-invalid");
    field.removeAttribute("aria-describedby");
  });
  message.textContent = "";
  var name = fields[0].value.trim(), contact = fields[1].value.trim(), text = fields[2].value.trim();
  if (!name) return invalid(fields[0], "Please enter your name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) &&
      !(/^[+0-9().\-\s]+$/.test(contact) && contact.replace(/\D/g, "").length >= 9)) {
    return invalid(fields[1], "Please enter a valid phone number or email address.");
  }
  if (!text) return invalid(fields[2], "Please tell us how we can help.");
  sending = true;
  button.disabled = true;
  button.textContent = "Sending…";
  try {
    var response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: PUBLIC_KEY },
      body: JSON.stringify({name: name, contact: contact, message: text, website: document.getElementById("eWebsite").value})
    });
    var data = await response.json().catch(function () { return {}; });
    if (response.ok && data.ok === true) {
      form.reset();
      show("Thanks. We received your enquiry and will get back to you.", true);
    } else if (response.status === 429) {
      show("We’re receiving a lot of messages. Please try again later or use a contact option beside this form.", false);
    } else {
      show("We couldn’t confirm that your enquiry was received. Your message is still here. Try again, or use a contact option beside this form.", false);
    }
  } catch (_) {
    show("We couldn’t confirm that your enquiry was received. Your message is still here. Try again, or use a contact option beside this form.", false);
  } finally {
    sending = false;
    button.disabled = false;
    button.textContent = "Send enquiry";
  }
});
