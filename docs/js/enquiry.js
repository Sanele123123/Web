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

form.addEventListener("submit", function (event) {
  event.preventDefault();
  message.textContent = "";

  var name = document.getElementById("eName").value.trim();
  var contact = document.getElementById("eContact").value.trim();
  var text = document.getElementById("eMessage").value.trim();

  if (!name) return show("Please enter your name.", false);
  if (!contact) return show("Please enter a phone number or email address.", false);
  if (!text) return show("Please tell me how I can help.", false);

  button.disabled = true;
  button.textContent = "Sending...";

  fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: PUBLIC_KEY },
    body: JSON.stringify({
      name: name,
      contact: contact,
      message: text,
      website: document.getElementById("eWebsite").value
    })
  })
    .then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { ok: res.ok, data: data };
      });
    })
    .then(function (result) {
      if (result.ok) {
        form.reset();
        show("Thank you. I will get back to you soon.", true);
      } else {
        show(result.data.error || "Your message could not be sent. Please try WhatsApp instead.", false);
      }
    })
    .catch(function () {
      show("Your message could not be sent. Please try WhatsApp instead.", false);
    })
    .then(function () {
      button.disabled = false;
      button.textContent = "Send enquiry";
    });
});
