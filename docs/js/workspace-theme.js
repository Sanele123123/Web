"use strict";
(function () {
  var key = "accessible-intelligence.theme";
  var root = document.documentElement;
  function apply(dark) {
    if (dark) root.setAttribute("data-theme", "dark");
    else root.removeAttribute("data-theme");
    var toggle = document.getElementById("themeToggle");
    if (toggle) toggle.setAttribute("aria-pressed", String(dark));
  }
  try { apply(window.localStorage.getItem(key) === "dark"); } catch (_) { apply(false); }
  document.addEventListener("DOMContentLoaded", function () {
    var toggle = document.getElementById("themeToggle");
    if (!toggle) return;
    toggle.hidden = false;
    apply(root.getAttribute("data-theme") === "dark");
    toggle.addEventListener("click", function () {
      var dark = root.getAttribute("data-theme") !== "dark";
      apply(dark);
      try { window.localStorage.setItem(key, dark ? "dark" : "light"); } catch (_) {}
    });
  });
  window.addEventListener("storage", function (event) {
    if (event.key === key || event.key === null) apply(event.newValue === "dark");
  });
})();
