"use strict";

// On phones each table row is shown as a small card, and every cell then needs its column
// name beside it. This copies the column headings onto the cells (data-label), now and
// again whenever rows are added or a column is shown or hidden. Headings that are only
// there for screen readers (Edit, Delete, Actions) give no label, so buttons stand alone.
function labelRows(table) {
  var heads = Array.prototype.filter
    .call(table.querySelectorAll("thead th"), function (th) { return !th.hidden; })
    .map(function (th) { return th.querySelector(".sr-only") ? "" : th.textContent.trim(); });

  Array.prototype.forEach.call(table.querySelectorAll("tbody tr"), function (tr) {
    Array.prototype.forEach.call(tr.children, function (td, i) {
      td.setAttribute("data-label", heads[i] || "");
    });
  });
}

Array.prototype.forEach.call(document.querySelectorAll(".data-table"), function (table) {
  labelRows(table);
  new MutationObserver(function () { labelRows(table); }).observe(table.tBodies[0], { childList: true });
  new MutationObserver(function () { labelRows(table); }).observe(table.tHead, {
    attributes: true,
    subtree: true,
    attributeFilter: ["hidden"]
  });
});
