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
      var status = document.createElement("td");
      status.textContent = c.active === false ? "Switched off" : "Active";
      tr.appendChild(status);

      var action = document.createElement("td");
      var row = document.createElement("div");
      row.className = "row-actions";
      var who = c.full_name || c.email;
      [
        ["Reset password", "Reset password for " + who, function (b) { resetPassword(c, b); }],
        [c.active === false ? "Switch on" : "Switch off", (c.active === false ? "Switch on " : "Switch off ") + who, function (b) { setActive(c, b); }],
        ["Delete", "Delete " + who, function (b) { deleteClient(c, b); }]
      ].forEach(function (item) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "link-btn";
        button.textContent = item[0];
        button.setAttribute("aria-label", item[1]);
        button.addEventListener("click", function () { item[2](button); });
        row.appendChild(button);
      });
      action.appendChild(row);
      tr.appendChild(action);
      body.appendChild(tr);
    });
  }

  function loadClients() {
    return db
      .from("profiles")
      .select("id, full_name, email, active, businesses(name)")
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

  // Switching off keeps everything but stops the client logging in or seeing their data.
  function setActive(client, button) {
    var turnOn = client.active === false;
    var who = client.full_name || client.email;
    var question = turnOn
      ? "Switch " + who + " back on? They will be able to log in again."
      : "Switch off " + who + "? They will be logged out and cannot log in. Their data is kept and you can switch them back on.";
    if (!window.confirm(question)) return;
    showMessage("", false);
    button.disabled = true;
    callFunction({ action: "set_active", userId: client.id, active: turnOn }).then(function (result) {
      button.disabled = false;
      if (!result.ok) {
        showMessage(result.data.error || "Could not change this client. Please try again.", false);
        loadClients();
        return;
      }
      showMessage(who + (turnOn ? " is switched on." : " is switched off."), true);
      loadClients();
    });
  }

  // Deleting cannot be undone, so the business name has to be typed in. The server checks it too.
  function deleteClient(client, button) {
    var who = client.full_name || client.email;
    var label = client.businesses ? client.businesses.name : client.email;
    var typed = window.prompt(
      "This permanently deletes " + who + "'s login and the business " + label +
      ", with all its quotes, leads and numbers. It cannot be undone.\n\nTo continue, type: " + label
    );
    if (typed === null) return;
    showMessage("", false);
    button.disabled = true;
    callFunction({ action: "delete_client", userId: client.id, confirmName: typed }).then(function (result) {
      button.disabled = false;
      if (!result.ok) {
        showMessage(result.data.error || "Could not delete the client. Please try again.", false);
        loadClients();
        return;
      }
      hideCredentials();
      showMessage("Deleted " + label + ".", true);
      loadClients();
      document.dispatchEvent(new CustomEvent("businesses-changed"));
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
