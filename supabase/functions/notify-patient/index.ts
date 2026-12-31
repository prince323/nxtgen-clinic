interface NotificationRequest {
  event: 'TOKEN_CREATED' | 'TURN_APPROACHING' | 'REPORT_READY'
  channel: 'sms' | 'whatsapp'
  phone: string
  patientName: string
  token: string
  currentToken?: string
  etaMinutes?: number
  lang: 'EN' | 'HI'
}

interface NotificationResponse {
  status: 'sent' | 'failed' | 'skipped'
  providerMessageId: string | null
}

const json = (body: NotificationResponse, status = 200) => new Response(
  JSON.stringify(body),
  { status, headers: { 'Content-Type': 'application/json' } },
)

Deno.serve(async request => {
  if (request.method !== 'POST') {
    return json({ status: 'failed', providerMessageId: null }, 405)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ status: 'failed', providerMessageId: null }, 400)
  }

  if (typeof body !== 'object' || body === null) {
    return json({ status: 'failed', providerMessageId: null }, 400)
  }
  const payload = body as Partial<NotificationRequest>

  if (
    typeof payload.phone !== 'string'
    || !/^\+91[6-9]\d{9}$/.test(payload.phone)
    || (payload.channel !== 'sms' && payload.channel !== 'whatsapp')
    || !['TOKEN_CREATED', 'TURN_APPROACHING', 'REPORT_READY'].includes(payload.event ?? '')
    || typeof payload.patientName !== 'string'
    || typeof payload.token !== 'string'
    || (payload.lang !== 'EN' && payload.lang !== 'HI')
  ) {
    return json({ status: 'failed', providerMessageId: null }, 400)
  }

  const credential = payload.channel === 'sms'
    ? Deno.env.get('SMS_API_KEY')
    : Deno.env.get('WHATSAPP_TOKEN')
  if (!credential) {
    return json({ status: 'skipped', providerMessageId: null })
  }

  return json({ status: 'failed', providerMessageId: null }, 501)
})
