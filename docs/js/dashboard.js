"use strict";

// Note: this page only decides what to SHOW. The real protection is the
// database rules, which refuse to return or change data for anyone not allowed.

var STATUSES = [
  ["sent", "Sent"],
  ["followed_up", "Followed up"],
  ["accepted", "Accepted"],
  ["declined", "Declined"]
];

var state = { businessId: null, isOwner: false };

var quoteForm = document.getElementById("quoteForm");
var quoteBtn = document.getElementById("quoteBtn");
var quoteMsg = document.getElementById("quoteMsg");
var quoteRows = document.getElementById("quoteRows");
var quoteEmpty = document.getElementById("quoteEmpty");

function goToLogin() {
  window.location.replace("login.html");
}

function cell(text) {
  var td = document.createElement("td");
  td.textContent = text == null ? "" : text;
  return td;
}

function todayISO() {
  var now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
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

function statusSelect(quote) {
  var select = document.createElement("select");
  select.setAttribute("aria-label", "Status for " + quote.customer_name);
  STATUSES.forEach(function (s) {
    var option = document.createElement("option");
    option.value = s[0];
    option.textContent = s[1];
    if (s[0] === quote.status) option.selected = true;
    select.appendChild(option);
  });
  select.addEventListener("change", function () {
    changeStatus(quote, select);
  });
  return select;
}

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
    statusCell.appendChild(statusSelect(q));
    tr.appendChild(statusCell);
    if (state.isOwner) tr.appendChild(cell(q.businesses ? q.businesses.name : ""));
    quoteRows.appendChild(tr);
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

function changeStatus(quote, select) {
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
      business_id: state.businessId,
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

document.getElementById("logoutBtn").addEventListener("click", function () {
  db.auth.signOut().then(goToLogin);
});

db.auth.getSession().then(function (result) {
  var session = result.data.session;
  if (!session) return goToLogin();

  db.from("profiles")
    .select("full_name, role, business_id, businesses(name)")
    .eq("id", session.user.id)
    .single()
    .then(function (res) {
      var profile = res.data;
      var name = (profile && profile.full_name) || session.user.email;
      var role = profile && profile.role === "owner" ? "Owner" : "Client";
      var business = profile && profile.businesses ? profile.businesses.name : null;

      state.isOwner = role === "Owner";
      state.businessId = profile ? profile.business_id : null;

      document.getElementById("welcome").textContent = "Welcome, " + name;
      document.getElementById("roleLine").textContent =
        role + (business ? " • " + business : " • No business linked yet");

      document.getElementById("colBusiness").hidden = !state.isOwner;
      if (state.businessId) {
        document.getElementById("qSent").value = todayISO();
        quoteForm.hidden = false;
      } else {
        quoteMsg.textContent = "Your account is not linked to a business yet. Ask Sanele to link it.";
      }

      document.getElementById("loading").hidden = true;
      document.getElementById("dash").hidden = false;
      loadQuotes();
    });
});
