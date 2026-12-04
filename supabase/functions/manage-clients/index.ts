// Owner-only client management: create a client's business and login, or reset a client's password.
//
// Why a function: creating accounts needs admin power that must never reach the browser.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to this function by Supabase.
// They are never written in code and never sent to the browser.
//
// Every request must carry the caller's login token. The function asks Supabase Auth who
// that is, then checks in the database that the person is the owner. Nobody else gets in.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = ["https://sanele123123.github.io"];
const PASSWORD_LENGTH = 14;
// No look-alike characters (0/O, 1/l/I) so a password read out or typed from WhatsApp is hard to get wrong.
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";

function corsHeaders(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, apikey, authorization",
    "Vary": "Origin",
  };
}

function reply(status: number, body: unknown, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function tempPassword(): string {
  const limit = 256 - (256 % ALPHABET.length); // reject values that would bias the choice
  let out = "";
  while (out.length < PASSWORD_LENGTH) {
    for (const b of crypto.getRandomValues(new Uint8Array(PASSWORD_LENGTH))) {
      if (b < limit && out.length < PASSWORD_LENGTH) out += ALPHABET[b % ALPHABET.length];
    }
  }
  return out;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  if (!ALLOWED_ORIGINS.includes(origin)) return new Response("Forbidden", { status: 403 });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed." }, origin);

  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return reply(401, { error: "Please log in again." }, origin);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  // 1. Who is calling?
  const who = await admin.auth.getUser(token);
  if (who.error || !who.data.user) return reply(401, { error: "Please log in again." }, origin);

  // 2. Are they the owner? Read from the database, never from anything the caller can edit.
  const me = await admin.from("profiles").select("role").eq("id", who.data.user.id).maybeSingle();
  if (me.error || me.data?.role !== "owner") return reply(403, { error: "Only the owner can do this." }, origin);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: "Invalid request." }, origin);
  }

  if (body.action === "create") {
    const businessName = clean(body.businessName, 100);
    const contactName = clean(body.contactName, 100);
    const email = clean(body.email, 150).toLowerCase();
    if (!businessName) return reply(422, { error: "Enter the business name." }, origin);
    if (!contactName) return reply(422, { error: "Enter the contact person's name." }, origin);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(422, { error: "Enter a valid email address." }, origin);

    const password = tempPassword();
    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: contactName },
    });
    if (created.error || !created.data.user) {
      const taken = /already|registered|exists/i.test(created.error?.message ?? "");
      return reply(taken ? 409 : 500, { error: taken ? "That email already has an account." : "Something went wrong." }, origin);
    }
    const userId = created.data.user.id;

    const business = await admin.from("businesses").insert({ name: businessName }).select("id, name").single();
    if (business.error || !business.data) {
      await admin.auth.admin.deleteUser(userId); // undo, so nothing is left half-made
      return reply(500, { error: "Something went wrong." }, origin);
    }

    const linked = await admin
      .from("profiles")
      .update({ business_id: business.data.id, full_name: contactName, email, role: "client" })
      .eq("id", userId);
    if (linked.error) {
      await admin.auth.admin.deleteUser(userId);
      await admin.from("businesses").delete().eq("id", business.data.id);
      return reply(500, { error: "Something went wrong." }, origin);
    }

    return reply(201, { ok: true, business: business.data.name, email, temporaryPassword: password }, origin);
  }

  if (body.action === "reset_password") {
    const userId = clean(body.userId, 60);
    if (!userId) return reply(422, { error: "Choose a client." }, origin);

    const target = await admin.from("profiles").select("role, email").eq("id", userId).maybeSingle();
    if (target.error || !target.data) return reply(404, { error: "Client not found." }, origin);
    if (target.data.role !== "client") return reply(403, { error: "Only client passwords can be reset here." }, origin);

    const password = tempPassword();
    const updated = await admin.auth.admin.updateUserById(userId, { password });
    if (updated.error) return reply(500, { error: "Something went wrong." }, origin);

    return reply(200, { ok: true, email: target.data.email, temporaryPassword: password }, origin);
  }

  // Switch a client off (keeps their data, blocks their login) or back on.
  if (body.action === "set_active") {
    const userId = clean(body.userId, 60);
    if (!userId || typeof body.active !== "boolean") return reply(422, { error: "Choose a client." }, origin);
    const active = body.active;

    const target = await admin.from("profiles").select("role").eq("id", userId).maybeSingle();
    if (target.error || !target.data) return reply(404, { error: "Client not found." }, origin);
    if (target.data.role !== "client") return reply(403, { error: "Only clients can be switched on or off." }, origin);

    // Two layers: the database flag cuts off their data at once (the database rules read it),
    // and the login ban stops them signing in or refreshing a session.
    // Switching off: flag first, so a failure leaves them cut off, not half-on.
    // Switching on: lift the ban first, so a failure leaves them still cut off.
    const flag = () => admin.from("profiles").update({ active }).eq("id", userId);
    const ban = () => admin.auth.admin.updateUserById(userId, { ban_duration: active ? "none" : "876000h" });
    if (active) {
      const b = await ban();
      if (b.error) return reply(500, { error: "Something went wrong." }, origin);
      const f = await flag();
      if (f.error) return reply(500, { error: "Something went wrong." }, origin);
    } else {
      const f = await flag();
      if (f.error) return reply(500, { error: "Something went wrong." }, origin);
      const b = await ban();
      if (b.error) return reply(500, { error: "Switched off their data, but the login ban failed. Try again." }, origin);
    }
    return reply(200, { ok: true, active }, origin);
  }

  // Delete a client for good: their login, their business, and all its quotes, leads and numbers.
  if (body.action === "delete_client") {
    const userId = clean(body.userId, 60);
    const confirmName = clean(body.confirmName, 150);
    if (!userId) return reply(422, { error: "Choose a client." }, origin);

    const target = await admin
      .from("profiles")
      .select("role, email, business_id, businesses(name)")
      .eq("id", userId)
      .maybeSingle();
    if (target.error || !target.data) return reply(404, { error: "Client not found." }, origin);
    if (target.data.role !== "client") return reply(403, { error: "Only clients can be deleted here." }, origin);

    // The caller must type the business name (or the email, if the business is already gone).
    // Checked here as well as in the page, so a stray request cannot delete anything.
    // deno-lint-ignore no-explicit-any
    const businessName: string | null = (target.data as any).businesses?.name ?? null;
    const expected = (businessName ?? target.data.email ?? "").trim().toLowerCase();
    if (!expected || confirmName.toLowerCase() !== expected) {
      return reply(422, { error: "The name you typed does not match." }, origin);
    }

    // Business first (its quotes, leads and numbers go with it), then the login.
    // If the second step fails, the client is left with a login and no business: harmless, and a retry finishes the job.
    if (target.data.business_id) {
      const removed = await admin.from("businesses").delete().eq("id", target.data.business_id);
      if (removed.error) return reply(500, { error: "Something went wrong." }, origin);
    }
    const gone = await admin.auth.admin.deleteUser(userId);
    if (gone.error) return reply(500, { error: "The business was deleted but the login was not. Try deleting again." }, origin);

    return reply(200, { ok: true }, origin);
  }

  return reply(400, { error: "Unknown request." }, origin);
});
