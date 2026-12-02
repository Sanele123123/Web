// Connects the site to Supabase.
// These two values are public by design. Access is controlled by the
// Row Level Security rules in the database, not by hiding this key.
// Never put the service_role key in this file or anywhere in this repo.
(function () {
  var SUPABASE_URL = "https://lhiqldatpgvofawwjiin.supabase.co";
  var SUPABASE_KEY = "sb_publishable_9xJ3CPjctFy9h62rX20Jrg_syEjgx_g";
  window.db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
})();
