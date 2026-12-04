"use strict";

// "Show password" tick boxes. A box carries data-show-password="id1 id2": the password
// fields it controls. Ticking it shows what was typed; unticking hides it again.
Array.prototype.forEach.call(document.querySelectorAll("input[data-show-password]"), function (box) {
  box.addEventListener("change", function () {
    box.getAttribute("data-show-password").split(" ").forEach(function (id) {
      var field = document.getElementById(id);
      if (field) field.type = box.checked ? "text" : "password";
    });
  });
});
