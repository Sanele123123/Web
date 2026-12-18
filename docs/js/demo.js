"use strict";
(function () {
  var message = document.getElementById("demoMessage");
  var result = document.getElementById("demoResult");
  var initial = message.value;
  document.getElementById("demoApprove").addEventListener("click", function () {
    if (!message.value.trim()) {
      result.textContent = "Add a sample message before approving.";
      result.classList.remove("is-ok");
      message.focus();
      return;
    }
    result.textContent = "✓ Demo approved. No message was sent.";
    result.classList.add("is-ok");
  });
  message.addEventListener("input", function () { result.textContent = ""; result.classList.remove("is-ok"); });
  document.getElementById("demoReset").addEventListener("click", function () {
    message.value = initial;
    result.textContent = "Sample reset.";
    result.classList.remove("is-ok");
    message.focus();
  });
})();
