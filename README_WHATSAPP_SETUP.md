# WhatsApp lab report delivery setup

## Checklist

1. Create and get approval for the `lab_report_ready` WhatsApp message template
   in Meta WhatsApp Manager. Submit the English body exactly as:

   ```text
   Hello {{1}}, your {{3}} report from {{2}} is ready. View and verify it securely here: {{4}}.
   ```

   Use these body variables in order: patient name, clinic name, test name, and
   the report's PIN-gated URL. Add an approved Hindi (`hi`) translation using the
   same four variables if Hindi messages are required.
2. Set the secrets on the Supabase project. Replace the placeholders with the
   Meta permanent/system-user access token, phone number ID, and project ref:

   ```sh
   supabase secrets set \
     WHATSAPP_ACCESS_TOKEN="<meta-access-token>" \
     WHATSAPP_PHONE_NUMBER_ID="<meta-phone-number-id>" \
     WHATSAPP_TEMPLATE_NAME="lab_report_ready" \
     --project-ref "<supabase-project-ref>"
   ```

   `WHATSAPP_TEMPLATE_NAME` is optional; if omitted, the function uses
   `lab_report_ready`.
3. Deploy the function:

   ```sh
   supabase functions deploy send-whatsapp-report --project-ref "<supabase-project-ref>"
   ```
4. Configure the frontend `.env.local` with the Supabase project URL and public
   anon key, then set:

   ```dotenv
   VITE_NOTIFY_MODE=api
   ```

   The Meta access token must only be stored as a Supabase Edge Function secret,
   never in a `VITE_` variable.
5. In `/reports`, leave **Auto-send WhatsApp when Ready** enabled. The app sends
   on a Pending-to-Ready transition and when a new report is created as Ready.
   A report with a saved `whatsappSentAt` is not sent again. Failed attempts can
   be retried manually or opened in WhatsApp as a prefilled message.

## Optional PDF header

To send a PDF as a WhatsApp document, submit and get approval for a template
with a document header. The Edge Function accepts an optional HTTPS `pdfUrl`
and adds it as the header document. This prototype only stores the selected
filename; it does not upload report bytes or produce a PDF URL.

## Important data and privacy limitation

The current report portal and report records are browser-local demo data.
Although the `/track/:token` page asks for a four-digit PIN, the record is not
available on a patient's separate device and the demo PIN is not secure
authentication. Do not send real patient information with this prototype.
Before production use, move report records to Supabase, host PDFs in private
storage, create server-verified PIN/OTP-gated links, and enforce staff
authorization and access controls on the server.
