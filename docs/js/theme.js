"use strict";
// Apply before paint; the page remains readable if local storage is blocked.
(function () {
  var root = document.documentElement;
  var query = window.matchMedia("(prefers-color-scheme: dark)");
  var key = "accessible-intelligence-theme";
  var preference;
  try { preference = localStorage.getItem(key); } catch (_) {}
  if (preference !== "dark" && preference !== "light") preference = null;
  var control;
  function render() {
    var dark = preference ? preference === "dark" : query.matches;
    root.dataset.theme = dark ? "dark" : "light";
    if (control) control.setAttribute("aria-pressed", String(dark));
  }
  render();
  if (query.addEventListener) query.addEventListener("change", render);
  else if (query.addListener) query.addListener(render);
  window.addEventListener("storage", function (e) {
    if (e.key !== key && e.key !== null) return;
    preference = e.newValue === "dark" || e.newValue === "light" ? e.newValue : null;
    render();
  });
  document.addEventListener("DOMContentLoaded", function () {
    control = document.getElementById("themeToggle");
    if (!control) return;
    control.addEventListener("click", function () {
      preference = root.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem(key, preference); } catch (_) {}
      render();
    });
    control.hidden = false;
    render();
  });
})();
