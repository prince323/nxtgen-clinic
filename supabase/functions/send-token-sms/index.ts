// Configure provider secrets:
// supabase secrets set SMS_PROVIDER="fast2sms" SMS_API_KEY="<api-key>" SMS_SENDER_ID="<sender-id>" SMS_DLT_TEMPLATE_ID="<template-id>" --project-ref "<project-ref>"
// For different approved language templates, SMS_DLT_TEMPLATE_ID may be {"en":"<en-id>","hi":"<hi-id>"}.
// Deploy: supabase functions deploy send-token-sms --project-ref "<project-ref>"
// Register approved DLT templates matching the EN/HI message strings in src/services/notifyPatient.ts.
interface TokenSmsRequest {
  phone: string
  patientName: string
  token: string
  currentToken: string
  etaMinutes: number
  trackUrl: string
  lang: 'en' | 'hi'
}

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
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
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

  const phone = normalizePhone(body.phone)
  const patientName = readText(body.patientName, 120)
  const token = readText(body.token, 40)
  const currentToken = readText(body.currentToken, 40) ?? '—'
  const trackUrl = readHttpsUrl(body.trackUrl)
  const etaMinutes = body.etaMinutes
  const lang = body.lang

  if (!phone) return failure('invalid_phone', 'phone must be a 10-digit Indian mobile number.', 400)
  if (!patientName) return failure('invalid_patient_name', 'patientName is required.', 400)
  if (!token) return failure('invalid_token', 'token is required.', 400)
  if (!trackUrl) return failure('invalid_track_url', 'trackUrl must be a valid HTTPS URL.', 400)
  if (typeof etaMinutes !== 'number' || !Number.isFinite(etaMinutes) || etaMinutes < 0) {
    return failure('invalid_eta', 'etaMinutes must be a non-negative number.', 400)
  }
  if (lang !== 'en' && lang !== 'hi') {
    return failure('invalid_language', 'lang must be "en" or "hi".', 400)
  }

  const provider = Deno.env.get('SMS_PROVIDER')
  const apiKey = Deno.env.get('SMS_API_KEY')
  const senderId = Deno.env.get('SMS_SENDER_ID')
  const configuredTemplate = Deno.env.get('SMS_DLT_TEMPLATE_ID')
  if (provider !== 'fast2sms' && provider !== 'msg91') {
    return failure('invalid_configuration', 'SMS_PROVIDER must be fast2sms or msg91.', 500)
  }
  if (!apiKey || !senderId || !configuredTemplate) {
    return failure(
      'missing_configuration',
      'SMS_API_KEY, SMS_SENDER_ID, and SMS_DLT_TEMPLATE_ID must be configured.',
      500,
    )
  }

  const templateId = selectTemplateId(configuredTemplate, lang)
  if (!templateId) {
    return failure('missing_language_template', `No approved DLT template is configured for ${lang}.`, 500)
  }
  const variables = [patientName, token, currentToken, trackUrl]
    .map(value => value.replace(/[|\r\n]/g, ' '))
  let providerResponse: Response
  try {
    providerResponse = provider === 'fast2sms'
      ? await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'dlt',
          sender_id: senderId,
          message: templateId,
          variables_values: variables.join('|'),
          flash: 0,
          numbers: phone,
        }),
      })
      : await fetch('https://control.msg91.com/api/v5/flow/', {
        method: 'POST',
        headers: {
          authkey: apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          template_id: templateId,
          sender: senderId,
          short_url: 0,
          recipients: [{
            mobiles: `91${phone}`,
            VAR1: variables[0],
            VAR2: variables[1],
            VAR3: variables[2],
            VAR4: variables[3],
          }],
        }),
      })
  } catch {
    return failure('provider_unavailable', 'Could not connect to the configured SMS provider.', 502)
  }

  let providerBody: unknown
  try {
    providerBody = await providerResponse.json()
  } catch {
    return failure('invalid_provider_response', 'SMS provider returned invalid JSON.', 502)
  }
  if (!providerResponse.ok || providerRejected(providerBody)) {
    return failure(
      'provider_rejected',
      'SMS provider rejected the message.',
      502,
      providerErrorMessage(providerBody),
    )
  }

  const providerMessageId = readProviderMessageId(providerBody)
  if (!providerMessageId) {
    return failure('missing_message_id', 'SMS provider did not return a message ID.', 502)
  }
  return json({ status: 'sent', providerMessageId })
})

function normalizePhone(value: unknown): string | null {
  if (typeof value !== 'string' || !/^[6-9]\d{9}$/.test(value)) return null
  return value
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

function selectTemplateId(configuredTemplate: string, lang: 'en' | 'hi'): string | null {
  if (!configuredTemplate.trim()) return null
  if (configuredTemplate.trim().startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(configuredTemplate)
      if (isRecord(parsed) && typeof parsed[lang] === 'string' && parsed[lang].trim()) {
        return parsed[lang].trim()
      }
      return null
    } catch {
      return null
    }
  }
  return configuredTemplate.trim()
}

function providerRejected(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (value.return === false || value.type === 'error') return true
  return isRecord(value.error)
}

function providerErrorMessage(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined
  if (typeof value.message === 'string') return value.message
  if (isRecord(value.error) && typeof value.error.message === 'string') {
    return value.error.message
  }
  return undefined
}

function readProviderMessageId(value: unknown): string | null {
  if (!isRecord(value)) return null
  for (const key of ['request_id', 'requestId', 'message_id', 'id']) {
    if (typeof value[key] === 'string' && value[key]) return value[key]
  }
  return null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
