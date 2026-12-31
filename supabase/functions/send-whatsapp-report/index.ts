const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
}

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders })
}

function failure(code: string, message: string, status: number, details?: unknown): Response {
  return json({
    status: 'failed',
    error: { code, message, ...(details === undefined ? {} : { details }) },
  }, status)
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (request.method !== 'POST') {
    return failure('method_not_allowed', 'Only POST requests are supported.', 405)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return failure('invalid_json', 'Request body must be valid JSON.', 400)
  }
  if (!isRecord(body)) {
    return failure('invalid_payload', 'Request body must be a JSON object.', 400)
  }

  const phone = normalizeIndianPhone(body.phone)
  const patientName = readText(body.patientName, 200)
  const clinicName = readText(body.clinicName, 200)
  const testName = readText(body.testName, 200)
  const reportUrl = readHttpsUrl(body.reportUrl)
  const lang = body.lang
  const pdfUrl = body.pdfUrl === undefined ? undefined : readHttpsUrl(body.pdfUrl)

  if (!phone) return failure('invalid_phone', 'Use a valid Indian mobile number.', 400)
  if (!patientName) return failure('invalid_patient_name', 'patientName is required.', 400)
  if (!clinicName) return failure('invalid_clinic_name', 'clinicName is required.', 400)
  if (!testName) return failure('invalid_test_name', 'testName is required.', 400)
  if (!reportUrl) return failure('invalid_report_url', 'reportUrl must be a valid HTTPS URL.', 400)
  if (lang !== 'en' && lang !== 'hi') {
    return failure('invalid_language', 'lang must be "en" or "hi".', 400)
  }
  if (body.pdfUrl !== undefined && !pdfUrl) {
    return failure('invalid_pdf_url', 'pdfUrl must be a valid HTTPS URL.', 400)
  }

  const accessToken = Deno.env.get('WHATSAPP_ACCESS_TOKEN')
  const phoneNumberId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')
  const templateName = Deno.env.get('WHATSAPP_TEMPLATE_NAME') || 'lab_report_ready'
  if (!accessToken || !phoneNumberId) {
    return failure(
      'missing_configuration',
      'WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID must be configured.',
      500,
    )
  }

  const components: Record<string, unknown>[] = []
  if (pdfUrl) {
    components.push({
      type: 'header',
      parameters: [{
        type: 'document',
        document: {
          link: pdfUrl,
          filename: `${testName.replace(/[^a-zA-Z0-9_.-]/g, '_')}.pdf`,
        },
      }],
    })
  }
  components.push({
    type: 'body',
    parameters: [patientName, clinicName, testName, reportUrl].map(text => ({
      type: 'text',
      text,
    })),
  })

  let providerResponse: Response
  try {
    providerResponse = await fetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: phone,
          type: 'template',
          template: {
            name: templateName,
            language: { code: lang },
            components,
          },
        }),
      },
    )
  } catch {
    return failure('provider_unavailable', 'Could not connect to the WhatsApp Cloud API.', 502)
  }

  let providerBody: unknown
  try {
    providerBody = await providerResponse.json()
  } catch {
    return failure('invalid_provider_response', 'WhatsApp Cloud API returned invalid JSON.', 502)
  }
  if (!providerResponse.ok) {
    const providerError = isRecord(providerBody) && isRecord(providerBody.error)
      ? providerBody.error
      : null
    return failure(
      'provider_rejected',
      'WhatsApp Cloud API rejected the message.',
      502,
      providerError && typeof providerError.message === 'string'
        ? providerError.message
        : undefined,
    )
  }

  const messages = isRecord(providerBody) && Array.isArray(providerBody.messages)
    ? providerBody.messages
    : []
  const firstMessage = messages[0]
  const messageId = isRecord(firstMessage) && typeof firstMessage.id === 'string'
    ? firstMessage.id
    : undefined
  if (!messageId) {
    return failure('missing_message_id', 'WhatsApp Cloud API did not return a message ID.', 502)
  }
  return json({ status: 'sent', messageId })
})

function normalizeIndianPhone(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\+?[0-9\s().-]+$/.test(value.trim())) return null
  const digits = value.replace(/\D/g, '')
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`
  if (/^91[6-9]\d{9}$/.test(digits)) return digits
  return null
}

function readText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim()
  return text.length > 0 && text.length <= maxLength ? text : null
}

function readHttpsUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null
    return url.toString()
  } catch {
    return null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
