# NXTgen clinic solutions

![NXTgen clinic solutions](./public/nxtgen-clinic-solutions.png)

Mobile-first clinic queue and diagnostic workflow PWA built with React, Vite, TypeScript and Tailwind CSS.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Create a production build with `npm run build`.

## Staff authentication and Supabase

For staff sign-in, copy `.env.example` to `.env.local` and set
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from your Supabase project.
For Vercel, set both variables in the project's Environment Variables settings
for each deployment environment, using the real project URL and anon/publishable
key (not the example placeholders, Markdown links, or surrounding punctuation),
then redeploy.
Create staff accounts in Supabase Auth; the reception (`/`), doctor (`/doctor`),
and reports (`/reports`) routes then require an email/password staff session.
Without Supabase configured, those routes offer an explicit local demo mode
using browser-stored sample data. Demo mode has no account protection and must
not be used with real patient data. The explicit demo choice lasts for the
current browser tab and can be cleared with **Exit demo**. The TV (`/tv`) and patient tracking
(`/track/:token`) routes remain public. The client setup and SQL schema
reference for `clinics`, `patients_queue`, and `lab_reports` are in
`src/lib/supabase.ts`.

The route guard is only a UI-level gate. Configure database Row Level Security
policies and server-side authorization before using real clinic or patient data.

## Patient text notifications

Notifications default to `VITE_NOTIFY_MODE=mock`: deliveries are simulated,
logged in browser storage (`clinicflow_notification_logs`), and shown as a toast.
Clinic-specific notification preferences are stored on the same device. Mock
mode does not send SMS or WhatsApp messages.
Reception's **Auto-send Token SMS** toggle is on by default. New token
confirmations use a 500ms mock delivery or the `send-token-sms` Supabase Edge
Function in API mode; the row status and send timestamp persist with the patient.
Configure `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_SENDER_ID`, and
`SMS_DLT_TEMPLATE_ID` as Edge Function secrets (the setup/deploy commands are
in the function header), never as `VITE_` variables. Reception also supports
two-tokens-away reminders and manual SMS / WhatsApp resends with a 30-second
per-patient cooldown. Reports
can be sent manually by SMS. On `/reports`, **Auto-send WhatsApp when Ready**
uses the WhatsApp Cloud API when `VITE_NOTIFY_MODE=api`, or records a simulated
delivery in mock mode. Delivery state and the send timestamp persist with each
local report to prevent duplicate sends. See
[README_WHATSAPP_SETUP.md](./README_WHATSAPP_SETUP.md) for Meta and Supabase setup.

Set `VITE_NOTIFY_MODE=api` to send automated report templates through the
`send-whatsapp-report` Supabase Edge Function. The existing
`/api/notify-patient` integration remains a validation stub for other
notifications. Never put provider credentials in `VITE_` variables. Optional
`VITE_NOTIFY_DLT_TEMPLATE_ID` and `VITE_NOTIFY_SENDER_ID` values are displayed
in the Notifications drawer.

## Routes

- `/` Reception Desk — walk-ins, queue actions, track links and WhatsApp alerts.
- `/tv` Waiting-room display — large serving token, next patients, privacy and optional chime.
- `/doctor` Doctor workspace — patient summary, note templates, print and copy.
- `/reports` Lab report register and verification modal.
- `/track/:token` Patient queue / report portal.

## Demo data

First launch seeds Dr. Sharma's Clinic with eight queue entries and two sample lab report records. Changes persist in browser `localStorage`. Use browser storage controls to clear `clinicflow-state-v1` and restore the seed data.

The `src/services/clinicStore.ts` module is the persistence boundary. Replace its implementation with Supabase reads/writes while preserving the current UI-facing API.

## PWA

The manifest and lightweight service worker are in `public/`. In development,
the app unregisters its service worker to avoid stale Vite modules. In
production it caches the app shell and built assets. Serve over HTTPS and add
platform-specific PNG icons if required by your deployment targets.

## Important demo / production notes

- WhatsApp actions open `wa.me` with a prefilled message; the user sends it.
- Report attachment currently stores the selected filename only. No file bytes are uploaded or served.
- The report PIN is a demo verification mechanism stored in localStorage and shown in the UI for testing. **Do not use this for real patient data.** Production requires authenticated access, server-side authorization, secure OTP delivery, private object storage, signed expiring URLs, audit logs, and appropriate Indian privacy/security compliance.
- Queue state is local to one browser/device and is not real-time synchronized across devices. Use Supabase Realtime or another backend for multi-device operation.
- This is a prototype, not a certified medical records system. Doctor note templates are generic prompts and do not replace clinical judgment.
