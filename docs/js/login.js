"use strict";

var form = document.getElementById("loginForm");
var button = document.getElementById("loginBtn");
var message = document.getElementById("loginMessage");

// Already logged in? Go straight to the dashboard.
db.auth.getSession().then(function (result) {
  if (result.data.session) window.location.replace("dashboard.html");
});

form.addEventListener("submit", function (event) {
  event.preventDefault();
  message.textContent = "";

  var email = form.email.value.trim();
  var password = form.password.value;
  if (!email || !password) {
    message.textContent = "Enter your email and password.";
    return;
  }

  button.disabled = true;
  button.textContent = "Logging in...";

  db.auth.signInWithPassword({ email: email, password: password }).then(function (result) {
    if (result.error) {
      // One message for every failure, so the page never reveals which emails exist.
      message.textContent = "That email or password is not correct. Please try again.";
      button.disabled = false;
      button.textContent = "Log in";
      return;
    }
    window.location.replace("dashboard.html");
  });
});
