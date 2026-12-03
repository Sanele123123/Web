# Sanele Hlatshwayo Portfolio Website

A simple site with a login and dashboard. There is no build step.

- `index.html`: public one-page site
- `login.html`, `dashboard.html`: log in and the user's dashboard
- `css/styles.css`: styling
- `js/supabase-client.js`: connects to Supabase (public URL and publishable key only)
- `js/login.js`, `js/dashboard.js`, `js/numbers.js`: page behaviour (numbers.js draws the sales and costs chart and table)
- `js/vendor/supabase.js`: copy of supabase-js 2.120.0, kept in the repo so the login page does not load code from a third party

Access to data is controlled by Row Level Security rules in the Supabase database, not by the pages. Never commit the `service_role` key.

To run locally, serve the `docs` folder with any static server, for example `python3 -m http.server` from inside `docs`.

## Enquiry form

The contact form on `index.html` posts to a Supabase Edge Function (source in `supabase/functions/enquiry/index.ts`). The function checks the submission, rejects spam, limits website leads to 20 per hour, and saves the lead. The `leads` table is not open to the public. To change the function, edit that file and redeploy it in Supabase.

## New-lead alerts (email and WhatsApp)

The `enquiry` function can tell the owner when a website enquiry arrives. Each channel
switches on only when its secrets exist (Supabase dashboard > Edge Functions > Secrets):

- Email (Resend): `RESEND_API_KEY`, `ALERT_EMAIL_TO`, optional `ALERT_EMAIL_FROM`
- WhatsApp (Meta Cloud API): `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `ALERT_WHATSAPP_TO`,
  optional `WHATSAPP_TEMPLATE` (default `new_lead_alert`, English, body with three
  variables: name, contact, message)

Alerts run after the lead is saved, so a failing channel never loses a lead.
