"use strict";

// Note: this page only decides what to SHOW. The real protection is the
// database rules, which refuse to return or change data for anyone not allowed.

var QUOTE_STATUSES = [
  ["sent", "Sent"],
  ["followed_up", "Followed up"],
  ["accepted", "Accepted"],
  ["declined", "Declined"]
];
var LEAD_STATUSES = [
  ["new", "New"],
  ["contacted", "Contacted"],
  ["won", "Won"],
  ["lost", "Lost"]
];

var state = { businessId: null, isOwner: false };

var quoteForm = document.getElementById("quoteForm");
var quoteBtn = document.getElementById("quoteBtn");
var quoteMsg = document.getElementById("quoteMsg");
var quoteRows = document.getElementById("quoteRows");
var quoteEmpty = document.getElementById("quoteEmpty");
var leadMsg = document.getElementById("leadMsg");
var leadRows = document.getElementById("leadRows");
var leadEmpty = document.getElementById("leadEmpty");

function goToLogin() {
  window.location.replace("login.html");
}

// Log out and also clear the saved login on this device even if the sign-out request fails.
// Otherwise the login page would see the saved session and send the person straight back here.
function forceLogout() {
  return db.auth
    .signOut()
    .catch(function () {})
    .then(function () {
      try {
        Object.keys(localStorage).forEach(function (key) {
          if (key.indexOf("sb-") === 0) localStorage.removeItem(key);
        });
      } catch (e) { /* storage unavailable: nothing saved to clear */ }
      goToLogin();
    });
}

// All text goes in with textContent, so nothing a visitor types can run as code.
function cell(text, className) {
  var td = document.createElement("td");
  td.textContent = text == null ? "" : text;
  if (className) td.className = className;
  return td;
}

function localDate(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function todayISO() {
  return localDate(new Date());
}

function daysSince(dateStr) {
  var sent = new Date(dateStr + "T00:00:00");
  var today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today - sent) / 86400000));
}

function waitingText(q) {
  if (q.status !== "sent" && q.status !== "followed_up") return "";
  var d = daysSince(q.sent_on);
  return d === 0 ? "Today" : d === 1 ? "1 day" : d + " days";
}

function money(n) {
  if (n === null || n === undefined) return "";
  return "R" + Number(n).toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function statusSelect(options, current, label, onChange) {
  var select = document.createElement("select");
  select.setAttribute("aria-label", label);
  options.forEach(function (s) {
    var option = document.createElement("option");
    option.value = s[0];
    option.textContent = s[1];
    if (s[0] === current) option.selected = true;
    select.appendChild(option);
  });
  select.addEventListener("change", function () {
    onChange(select);
  });
  return select;
}

/* ---------- Business picker (owner only) ---------- */

// The owner can add quotes and leads for any client's business. Clients never see a picker:
// their business is fixed, and the database refuses anything for another business anyway.
var PICKERS = [["qBusiness", "qBusinessRow"], ["lBusiness", "lBusinessRow"]];

function fillBusinessPickers(list) {
  PICKERS.forEach(function (pair) {
    var select = document.getElementById(pair[0]);
    var wanted = select.value || state.businessId; // keep the current choice when the list refreshes
    select.replaceChildren();
    list.forEach(function (b) {
      var option = document.createElement("option");
      option.value = b.id;
      option.textContent = b.name;
      if (b.id === wanted) option.selected = true;
      select.appendChild(option);
    });
    document.getElementById(pair[1]).hidden = list.length < 2;
  });
}

function loadBusinessPickers() {
  return db
    .from("businesses")
    .select("id, name")
    .order("name")
    .then(function (res) {
      fillBusinessPickers(res.data || []);
    });
}

function chosenBusiness(selectId) {
  var select = document.getElementById(selectId);
  return state.isOwner && select.value ? select.value : state.businessId;
}

/* ---------- Quotes ---------- */

function renderQuotes(quotes) {
  quoteRows.replaceChildren();
  quoteEmpty.hidden = quotes.length > 0;
  quotes.forEach(function (q) {
    var tr = document.createElement("tr");
    tr.appendChild(cell(q.customer_name));
    tr.appendChild(cell(q.description));
    tr.appendChild(cell(money(q.amount)));
    tr.appendChild(cell(q.sent_on));
    tr.appendChild(cell(waitingText(q)));
    var statusCell = document.createElement("td");
    statusCell.appendChild(
      statusSelect(QUOTE_STATUSES, q.status, "Status for " + q.customer_name, function (select) {
        changeQuoteStatus(q, select);
      })
    );
    tr.appendChild(statusCell);
    if (state.isOwner) tr.appendChild(cell(q.businesses ? q.businesses.name : ""));
    var actionCell = document.createElement("td");
    var del = document.createElement("button");
    del.type = "button";
    del.className = "link-btn";
    del.textContent = "Delete";
    del.setAttribute("aria-label", "Delete the quote for " + q.customer_name);
    del.addEventListener("click", function () { deleteQuote(q, del); });
    actionCell.appendChild(del);
    tr.appendChild(actionCell);
    quoteRows.appendChild(tr);
  });
}

function deleteQuote(quote, button) {
  if (!window.confirm("Delete the quote for " + quote.customer_name + "? This cannot be undone.")) return;
  quoteMsg.textContent = "";
  button.disabled = true;
  // .select() returns the rows that were really deleted, so a refusal by the database is not mistaken for success.
  db.from("quotes")
    .delete()
    .eq("id", quote.id)
    .select("id")
    .then(function (res) {
      button.disabled = false;
      if (res.error || !res.data || res.data.length === 0) {
        quoteMsg.textContent = "Could not delete the quote. Please try again.";
        return;
      }
      loadQuotes();
    });
}

function loadQuotes() {
  return db
    .from("quotes")
    .select("id, customer_name, description, amount, sent_on, status, businesses(name)")
    .order("sent_on", { ascending: false })
    .order("created_at", { ascending: false })
    .then(function (res) {
      if (res.error) {
        quoteMsg.textContent = "Could not load your quotes. Please refresh the page.";
        return;
      }
      renderQuotes(res.data);
    });
}

function changeQuoteStatus(quote, select) {
  quoteMsg.textContent = "";
  var changes = { status: select.value };
  if (select.value === "followed_up") changes.last_followup_on = todayISO();
  db.from("quotes")
    .update(changes)
    .eq("id", quote.id)
    .then(function (res) {
      if (res.error) {
        quoteMsg.textContent = "Could not change the status. Please try again.";
        select.value = quote.status;
        return;
      }
      quote.status = select.value;
      loadQuotes();
    });
}

quoteForm.addEventListener("submit", function (event) {
  event.preventDefault();
  quoteMsg.textContent = "";

  var customer = document.getElementById("qCustomer").value.trim();
  var description = document.getElementById("qDescription").value.trim();
  var amountText = document.getElementById("qAmount").value;
  var sent = document.getElementById("qSent").value;

  if (!customer) {
    quoteMsg.textContent = "Enter the customer's name.";
    return;
  }
  if (!sent) {
    quoteMsg.textContent = "Choose the date the quote was sent.";
    return;
  }
  var amount = amountText === "" ? null : Number(amountText);
  if (amount !== null && (isNaN(amount) || amount < 0)) {
    quoteMsg.textContent = "The amount must be a number, 0 or more.";
    return;
  }

  quoteBtn.disabled = true;
  db.from("quotes")
    .insert({
      business_id: chosenBusiness("qBusiness"),
      customer_name: customer,
      description: description || null,
      amount: amount,
      sent_on: sent
    })
    .then(function (res) {
      quoteBtn.disabled = false;
      if (res.error) {
        quoteMsg.textContent = "Could not save the quote. Please try again.";
        return;
      }
      quoteForm.reset();
      document.getElementById("qSent").value = todayISO();
      loadQuotes();
    });
});

/* ---------- Leads ---------- */

function renderLeads(leads) {
  leadRows.replaceChildren();
  leadEmpty.hidden = leads.length > 0;

  var newCount = leads.filter(function (l) { return l.status === "new"; }).length;
  document.getElementById("leadsCount").textContent = newCount ? "(" + newCount + " new)" : "";

  leads.forEach(function (l) {
    var tr = document.createElement("tr");
    tr.appendChild(cell(l.name));
    tr.appendChild(cell(l.contact));
    tr.appendChild(cell(l.message, "msg"));
    tr.appendChild(cell(localDate(new Date(l.created_at))));
    var statusCell = document.createElement("td");
    statusCell.appendChild(
      statusSelect(LEAD_STATUSES, l.status, "Status for " + l.name, function (select) {
        changeLeadStatus(l, select);
      })
    );
    tr.appendChild(statusCell);
    if (state.isOwner) tr.appendChild(cell(l.businesses ? l.businesses.name : ""));
    var actionCell = document.createElement("td");
    var del = document.createElement("button");
    del.type = "button";
    del.className = "link-btn";
    del.textContent = "Delete";
    del.setAttribute("aria-label", "Delete the lead from " + l.name);
    del.addEventListener("click", function () { deleteLead(l, del); });
    actionCell.appendChild(del);
    tr.appendChild(actionCell);
    leadRows.appendChild(tr);
  });
}

function deleteLead(lead, button) {
  if (!window.confirm("Delete the lead from " + lead.name + "? This cannot be undone.")) return;
  leadMessage("", false);
  button.disabled = true;
  // .select() returns the rows really deleted, so a refusal by the database is not shown as success.
  db.from("leads")
    .delete()
    .eq("id", lead.id)
    .select("id")
    .then(function (res) {
      button.disabled = false;
      if (res.error || !res.data || res.data.length === 0) {
        leadMessage("Could not delete the lead. Please try again.", false);
        return;
      }
      loadLeads();
    });
}

function loadLeads() {
  return db
    .from("leads")
    .select("id, name, contact, message, status, created_at, businesses(name)")
    .order("created_at", { ascending: false })
    .then(function (res) {
      if (res.error) {
        leadMsg.textContent = "Could not load your leads. Please refresh the page.";
        return;
      }
      renderLeads(res.data);
    });
}

function changeLeadStatus(lead, select) {
  leadMsg.textContent = "";
  db.from("leads")
    .update({ status: select.value })
    .eq("id", lead.id)
    .then(function (res) {
      if (res.error) {
        leadMsg.textContent = "Could not change the status. Please try again.";
        select.value = lead.status;
        return;
      }
      lead.status = select.value;
      loadLeads();
    });
}

var leadForm = document.getElementById("leadForm");
var leadBtn = document.getElementById("leadBtn");

function leadMessage(text, ok) {
  leadMsg.textContent = text;
  leadMsg.className = "auth-message" + (ok ? " is-ok" : "");
}

leadForm.addEventListener("submit", function (event) {
  event.preventDefault();
  leadMessage("", false);

  var name = document.getElementById("lName").value.trim();
  var contact = document.getElementById("lContact").value.trim();
  var message = document.getElementById("lMessage").value.trim();

  if (!name) return leadMessage("Enter the person's name.", false);
  if (!contact) return leadMessage("Enter a phone number or email so you can reach them.", false);

  leadBtn.disabled = true;
  db.from("leads")
    .insert({
      business_id: chosenBusiness("lBusiness"),
      name: name,
      contact: contact,
      message: message || null,
      source: "manual"
    })
    .then(function (res) {
      leadBtn.disabled = false;
      if (res.error) {
        leadMessage("Could not save the lead. Please try again.", false);
        return;
      }
      document.getElementById("lName").value = "";
      document.getElementById("lContact").value = "";
      document.getElementById("lMessage").value = "";
      leadMessage("Lead added.", true);
      loadLeads();
    });
});

/* ---------- Page start ---------- */

document.getElementById("logoutBtn").addEventListener("click", function () {
  db.auth.signOut().then(goToLogin);
});

db.auth.getSession().then(function (result) {
  var session = result.data.session;
  if (!session) return goToLogin();

  db.from("profiles")
    .select("full_name, role, business_id, active, businesses(name)")
    .eq("id", session.user.id)
    .single()
    .then(function (res) {
      var profile = res.data;
      // A switched-off client is logged out. (The database already refuses them any data.)
      if (profile && profile.active === false) return forceLogout();
      var name = (profile && profile.full_name) || session.user.email;
      var role = profile && profile.role === "owner" ? "Owner" : "Client";
      var business = profile && profile.businesses ? profile.businesses.name : null;

      state.isOwner = role === "Owner";
      state.businessId = profile ? profile.business_id : null;

      document.getElementById("welcome").textContent = "Welcome, " + name;
      document.getElementById("roleLine").textContent =
        role + (business ? " • " + business : " • No business linked yet");

      document.getElementById("colBusiness").hidden = !state.isOwner;
      document.getElementById("colLeadBusiness").hidden = !state.isOwner;
      if (state.businessId) {
        document.getElementById("qSent").value = todayISO();
        quoteForm.hidden = false;
        leadForm.hidden = false;
        if (state.isOwner) {
          loadBusinessPickers();
          // A client was created or deleted: refresh the pickers and the lists.
          document.addEventListener("businesses-changed", function () {
            loadBusinessPickers();
            loadQuotes();
            loadLeads();
          });
        }
      } else {
        quoteMsg.textContent = "Your account is not linked to a business yet. Ask Sanele to link it.";
      }

      document.getElementById("loading").hidden = true;
      document.getElementById("dash").hidden = false;
      loadQuotes();
      loadLeads();
      initNumbers({ isOwner: state.isOwner, businessId: state.businessId });
      initClients({ isOwner: state.isOwner });
    });
});
