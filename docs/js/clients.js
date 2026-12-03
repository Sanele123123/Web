"use strict";

// Owner only: create a client's login and business, and reset a client's password.
// The real work happens in the manage-clients function, which checks again that the
// caller is the owner. Hiding this section from clients is only a convenience.
(function () {
  var FUNCTION_URL = "https://lhiqldatpgvofawwjiin.supabase.co/functions/v1/manage-clients";
  var PUBLIC_KEY = "sb_publishable_9xJ3CPjctFy9h62rX20Jrg_syEjgx_g";

  function $(id) { return document.getElementById(id); }

  function showMessage(text, ok) {
    var box = $("clientMsg");
    box.textContent = text;
    box.className = "auth-message" + (ok ? " is-ok" : "");
  }

  function callFunction(payload) {
    return db.auth.getSession().then(function (result) {
      var session = result.data.session;
      if (!session) return { ok: false, data: { error: "Please log in again." } };
      return fetch(FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: PUBLIC_KEY,
          Authorization: "Bearer " + session.access_token
        },
        body: JSON.stringify(payload)
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (data) {
            return { ok: res.ok, data: data };
          });
        })
        .catch(function () {
          return { ok: false, data: { error: "Could not reach the server. Please try again." } };
        });
    });
  }

  /* ---------- Login details to send to the client ---------- */

  function loginMessage(contact, email, password) {
    var loginUrl = new URL("login.html", window.location.href).href;
    return "Hi " + contact + ", here is your login for your dashboard:\n" +
      loginUrl + "\n" +
      "Email: " + email + "\n" +
      "Temporary password: " + password + "\n" +
      "Please change the password after you log in. You will find Change password at the bottom of the page.";
  }

  function showCredentials(title, contact, email, password) {
    $("credTitle").textContent = title;
    $("credText").value = loginMessage(contact, email, password);
    $("credCopied").textContent = "";
    $("credBox").hidden = false;
    $("credBox").scrollIntoView({ block: "center" });
  }

  function hideCredentials() {
    $("credText").value = ""; // do not leave the password sitting on the page
    $("credBox").hidden = true;
  }

  function copyCredentials() {
    var area = $("credText");
    var done = function () { $("credCopied").textContent = "Copied. Paste it into WhatsApp."; };
    var fallback = function () {
      area.select();
      try { if (document.execCommand("copy")) done(); } catch (e) { /* the text stays selected for manual copy */ }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(area.value).then(done, fallback);
    } else {
      fallback();
    }
  }

  /* ---------- Client list ---------- */

  function renderClients(clients) {
    var body = $("clientRows");
    body.replaceChildren();
    $("clientEmpty").hidden = clients.length > 0;
    $("clientTable").parentNode.hidden = clients.length === 0;

    clients.forEach(function (c) {
      var business = c.businesses ? c.businesses.name : "";
      var tr = document.createElement("tr");
      [business, c.full_name, c.email].forEach(function (text) {
        var td = document.createElement("td");
        td.textContent = text || "";
        tr.appendChild(td);
      });
      var action = document.createElement("td");
      var reset = document.createElement("button");
      reset.type = "button";
      reset.className = "link-btn";
      reset.textContent = "Reset password";
      reset.setAttribute("aria-label", "Reset password for " + (c.full_name || c.email));
      reset.addEventListener("click", function () { resetPassword(c, reset); });
      action.appendChild(reset);
      tr.appendChild(action);
      body.appendChild(tr);
    });
  }

  function loadClients() {
    return db
      .from("profiles")
      .select("id, full_name, email, businesses(name)")
      .eq("role", "client")
      .order("created_at", { ascending: false })
      .then(function (res) {
        if (res.error) {
          showMessage("Could not load your clients. Please refresh the page.", false);
          return;
        }
        renderClients(res.data);
      });
  }

  function resetPassword(client, button) {
    var who = client.full_name || client.email;
    if (!window.confirm("Reset the password for " + who + "? Their current password will stop working.")) return;
    showMessage("", false);
    button.disabled = true;
    callFunction({ action: "reset_password", userId: client.id }).then(function (result) {
      button.disabled = false;
      if (!result.ok) {
        showMessage(result.data.error || "Could not reset the password. Please try again.", false);
        return;
      }
      showCredentials("New password for " + who, client.full_name || "there", result.data.email, result.data.temporaryPassword);
    });
  }

  /* ---------- Create a client ---------- */

  function onCreate(event) {
    event.preventDefault();
    showMessage("", false);

    var businessName = $("cBusiness").value.trim();
    var contactName = $("cName").value.trim();
    var email = $("cEmail").value.trim();

    if (!businessName) return showMessage("Enter the business name.", false);
    if (!contactName) return showMessage("Enter the contact person's name.", false);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showMessage("Enter a valid email address.", false);

    var button = $("clientBtn");
    button.disabled = true;
    button.textContent = "Creating...";
    callFunction({ action: "create", businessName: businessName, contactName: contactName, email: email }).then(function (result) {
      button.disabled = false;
      button.textContent = "Create client login";
      if (!result.ok) {
        showMessage(result.data.error || "Could not create the client. Please try again.", false);
        return;
      }
      $("clientForm").reset();
      showCredentials("Login created for " + result.data.business, contactName, result.data.email, result.data.temporaryPassword);
      loadClients();
      document.dispatchEvent(new CustomEvent("businesses-changed"));
    });
  }

  window.initClients = function (options) {
    if (!options.isOwner) return;
    $("clientsSection").hidden = false;
    $("clientForm").addEventListener("submit", onCreate);
    $("credCopy").addEventListener("click", copyCredentials);
    $("credDone").addEventListener("click", hideCredentials);
    loadClients();
  };
})();
