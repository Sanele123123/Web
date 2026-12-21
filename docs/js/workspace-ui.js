"use strict";
// Presentation only: operates on rows the existing authenticated dashboard has already rendered.
// No additional network requests, storage, or database access.
(function () {
  function byId(id) { return document.getElementById(id); }
  function filterTable(kind, tbodyId) {
    var body = byId(tbodyId), tools = byId(kind + "Filter");
    var search = byId(kind + "Search"), status = byId(kind + "Status"), matches = byId(kind + "Matches");
    function refresh() {
      var rows = Array.from(body.rows), term = search.value.trim().toLocaleLowerCase(), selected = status.value;
      var visible = 0;
      tools.hidden = rows.length === 0;
      rows.forEach(function (row) {
        var control = row.querySelector("select");
        if (control) control.dataset.state = control.value;
        var text = Array.from(row.cells).filter(function (cell) { return !cell.querySelector("select, button"); })
          .map(function (cell) { return cell.textContent; }).join(" ").toLocaleLowerCase();
        var match = (!selected || (control && control.value === selected)) && (!term || text.indexOf(term) !== -1);
        // A pending write must remain in view even when its chosen status changes.
        if (control && control.disabled) match = true;
        row.hidden = !match;
        if (match) visible++;
      });
      var summary = rows.length ? visible + " of " + rows.length + " records" : "";
      if (rows.length && visible === 0) summary = "No matching records. Clear filters to see all.";
      if (matches.textContent !== summary) matches.textContent = summary;
    }
    search.addEventListener("input", refresh);
    status.addEventListener("change", refresh);
    byId(kind + "Clear").addEventListener("click", function () { search.value = ""; status.value = ""; refresh(); search.focus(); });
    body.addEventListener("change", refresh);
    new MutationObserver(refresh).observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
    refresh();
  }
  filterTable("quotes", "quoteRows");
  filterTable("leads", "leadRows");
  var clients = byId("clientsSection"), link = byId("clientsNav");
  function syncClients() { link.hidden = clients.hidden; }
  new MutationObserver(syncClients).observe(clients, { attributes: true, attributeFilter: ["hidden"] });
  syncClients();
  var links = document.querySelectorAll(".workspace-nav a");
  function activeNav() {
    var current = location.hash || "#quotesSection";
    links.forEach(function (a) { if (a.getAttribute("href") === current && !a.hidden) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current"); });
  }
  window.addEventListener("hashchange", activeNav);
  activeNav();
})();
