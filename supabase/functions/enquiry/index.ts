// Public enquiry endpoint: receives the website's contact form and saves it as a lead.
//
// Why a function instead of letting the website write to the database directly:
// the leads table stays closed to the public, and every submission is checked here first.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to this function by Supabase.
// They are never written in code and never sent to the browser.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = ["https://sanele123123.github.io"];
const HOURLY_CAP = 20; // most website leads accepted per hour, to blunt spam floods
const LIMITS = { name: 100, contact: 150, message: 1000 };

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
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function looksLikeContact(text: string): boolean {
  const digits = text.replace(/\D/g, "");
  return /.+@.+\..+/.test(text) || digits.length >= 9;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  if (!ALLOWED_ORIGINS.includes(origin)) {
    return new Response("Forbidden", { status: 403 });
  }
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return reply(405, { error: "Method not allowed." }, origin);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: "Invalid request." }, origin);
  }

  // Decoy field: people never see it, spam bots fill it in. Pretend it worked.
  if (clean(body.website, 200) !== "") {
    return reply(200, { ok: true }, origin);
  }

  const name = clean(body.name, LIMITS.name);
  const contact = clean(body.contact, LIMITS.contact);
  const message = clean(body.message, LIMITS.message);

  if (!name) return reply(422, { error: "Please enter your name." }, origin);
  if (!looksLikeContact(contact)) {
    return reply(422, { error: "Please enter a phone number or email address." }, origin);
  }
  if (!message) return reply(422, { error: "Please tell me how I can help." }, origin);

  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const recent = await db
    .from("leads")
    .select("id", { count: "exact", head: true })
    .eq("source", "website")
    .gte("created_at", since);
  if (recent.error) return reply(500, { error: "Something went wrong." }, origin);
  if ((recent.count ?? 0) >= HOURLY_CAP) {
    return reply(429, { error: "Too many messages right now. Please use WhatsApp instead." }, origin);
  }

  // Website leads belong to the owner's own business.
  const owner = await db
    .from("profiles")
    .select("business_id")
    .eq("role", "owner")
    .not("business_id", "is", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (owner.error || !owner.data) return reply(500, { error: "Something went wrong." }, origin);

  const saved = await db.from("leads").insert({
    business_id: owner.data.business_id,
    name,
    contact,
    message,
    source: "website",
  });
  if (saved.error) return reply(500, { error: "Something went wrong." }, origin);

  return reply(201, { ok: true }, origin);
});
