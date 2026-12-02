"use strict";

// Note: this page check only decides what to SHOW. The real protection is
// the database rules, which refuse to return data to anyone not allowed to see it.
function goToLogin() {
  window.location.replace("login.html");
}

document.getElementById("logoutBtn").addEventListener("click", function () {
  db.auth.signOut().then(goToLogin);
});

db.auth.getSession().then(function (result) {
  var session = result.data.session;
  if (!session) return goToLogin();

  db.from("profiles")
    .select("full_name, role, businesses(name)")
    .eq("id", session.user.id)
    .single()
    .then(function (res) {
      var profile = res.data;
      var name = (profile && profile.full_name) || session.user.email;
      var role = profile && profile.role === "owner" ? "Owner" : "Client";
      var business = profile && profile.businesses ? profile.businesses.name : null;

      document.getElementById("welcome").textContent = "Welcome, " + name;
      document.getElementById("roleLine").textContent =
        role + (business ? " • " + business : " • No business linked yet");
      document.getElementById("loading").hidden = true;
      document.getElementById("dash").hidden = false;
    });
});
