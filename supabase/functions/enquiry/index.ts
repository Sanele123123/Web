// Public enquiry endpoint: receives the website's contact form and saves it as a lead.
//
// Why a function instead of letting the website write to the database directly:
// the leads table stays closed to the public, and every submission is checked here first.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to this function by Supabase.
// They are never written in code and never sent to the browser.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = ["https://sanele123123.github.io"];
const HOURLY_CAP = 20; // most website leads accepted per hour, to blunt spam floods
const MAX_BODY_BYTES = 16 * 1024;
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

async function readEnquiry(req: Request): Promise<
  { body: Record<string, unknown> } | { status: 400 | 413 }
> {
  if (!req.body) return { status: 400 };
  const reader = req.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let total = 0;
  let json = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        void reader.cancel().catch(() => {});
        return { status: 413 };
      }
      json += decoder.decode(value, { stream: true });
    }
    json += decoder.decode();
    const parsed: unknown = JSON.parse(json);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { status: 400 };
    }
    return { body: parsed as Record<string, unknown> };
  } catch {
    void reader.cancel().catch(() => {});
    return { status: 400 };
  } finally {
    reader.releaseLock();
  }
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

  const input = await readEnquiry(req);
  if ("status" in input) {
    return reply(input.status, {
      error: input.status === 413 ? "This message is too large. Please shorten it." : "Invalid request.",
    }, origin);
  }
  const { body } = input;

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

  // Tell the owner. This runs after the lead is saved and in the background, so a slow or
  // broken alert can never lose a lead or make the visitor wait.
  const alerting = sendAlerts({ name, contact, message }).catch((e) =>
    console.error("alerts failed:", String(e))
  );
  // @ts-ignore: EdgeRuntime exists on Supabase, not in local test runners
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(alerting);

  return reply(201, { ok: true }, origin);
});

/* ---------- New-lead alerts ---------- */
// Each channel switches on only when its settings exist, so either can be off.
// The settings are Supabase secrets, never written in code.

type Lead = { name: string; contact: string; message: string };

// Visitor text goes into an email subject and a WhatsApp field: strip line breaks and
// control characters so it cannot add headers or break the layout.
function oneLine(text: string, max: number): string {
  // Replace every control character and line/paragraph separator with a space.
  let flat = "";
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    flat += c < 32 || c === 127 || c === 0x2028 || c === 0x2029 ? " " : ch;
  }
  flat = flat.replace(/ {2,}/g, " ").trim();
  return flat.length > max ? flat.slice(0, max - 1) + "…" : flat;
}

async function sendAlerts(lead: Lead) {
  const results = await Promise.allSettled([sendEmailAlert(lead), sendWhatsAppAlert(lead)]);
  results.forEach((r, i) => {
    if (r.status === "rejected") console.error((i === 0 ? "email" : "whatsapp") + " alert failed:", String(r.reason));
  });
}

async function sendEmailAlert(lead: Lead) {
  const key = Deno.env.get("RESEND_API_KEY");
  const to = Deno.env.get("ALERT_EMAIL_TO");
  if (!key || !to) {
    // Say what is missing (names only, never values) and which alert-looking names DO exist,
    // so a typo in a secret name shows up in the logs.
    let seen: string[] = [];
    try {
      seen = Object.keys(Deno.env.toObject()).filter((k) => /RESEND|ALERT|WHATSAPP/i.test(k));
    } catch { /* not allowed to list: skip */ }
    console.log(
      "email alert skipped: missing " + [!key && "RESEND_API_KEY", !to && "ALERT_EMAIL_TO"].filter(Boolean).join(", ") +
        " | alert-related settings found: " + (seen.length ? seen.join(", ") : "none"),
    );
    return;
  }
  const from = Deno.env.get("ALERT_EMAIL_FROM") ?? "Website alerts <onboarding@resend.dev>";

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "New enquiry from " + oneLine(lead.name, 60),
      // Plain text on purpose: nothing a visitor types can be treated as markup.
      text:
        "Someone filled in the form on your website.\n\n" +
        "Name: " + lead.name + "\n" +
        "Contact: " + lead.contact + "\n\n" +
        lead.message + "\n\n" +
        "Open your dashboard to follow up: https://sanele123123.github.io/Web/dashboard.html",
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error("Resend answered " + res.status + " " + (await res.text()).slice(0, 300));
  console.log("email alert sent");
}

async function sendWhatsAppAlert(lead: Lead) {
  const token = Deno.env.get("WHATSAPP_TOKEN");
  const phoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  const to = Deno.env.get("ALERT_WHATSAPP_TO"); // digits with country code, e.g. 27821234567
  if (!token || !phoneId || !to) return; // WhatsApp alerts not set up
  const template = Deno.env.get("WHATSAPP_TEMPLATE") ?? "new_lead_alert";

  // WhatsApp only lets a business start a chat with an approved template, so the alert is
  // a template with three blanks: name, contact, message.
  const res = await fetch("https://graph.facebook.com/v21.0/" + encodeURIComponent(phoneId) + "/messages", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: to.replace(/\D/g, ""),
      type: "template",
      template: {
        name: template,
        language: { code: "en" },
        components: [{
          type: "body",
          parameters: [
            { type: "text", text: oneLine(lead.name, 60) },
            { type: "text", text: oneLine(lead.contact, 80) },
            { type: "text", text: oneLine(lead.message, 300) },
          ],
        }],
      },
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error("WhatsApp answered " + res.status);
}
