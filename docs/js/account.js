"use strict";

// Lets anyone who is logged in change their own password. Clients use this to replace
// the temporary password they were given.
(function () {
  var MIN_LENGTH = 10;
  var form = document.getElementById("passwordForm");
  var button = document.getElementById("pwBtn");
  var message = document.getElementById("pwMsg");

  function show(text, ok) {
    message.textContent = text;
    message.className = "auth-message" + (ok ? " is-ok" : "");
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    show("", false);

    var first = document.getElementById("pwNew").value;
    var second = document.getElementById("pwConfirm").value;

    if (first.length < MIN_LENGTH) return show("Use at least " + MIN_LENGTH + " characters.", false);
    if (first !== second) return show("The two passwords do not match.", false);

    button.disabled = true;
    db.auth.updateUser({ password: first }).then(function (res) {
      button.disabled = false;
      if (res.error) {
        show("Could not change the password. Log out, log in again and try once more.", false);
        return;
      }
      form.reset();
      show("Your password has been changed.", true);
    });
  });
})();
