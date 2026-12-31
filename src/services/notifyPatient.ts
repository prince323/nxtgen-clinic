import type {
  NotificationChannel,
  NotificationEvent,
  NotificationLog,
  NotificationSettings,
  NotificationStatus,
  NotificationToastDetail,
  PatientNotificationPayload,
} from '../types/notification'
import { supabase } from '../lib/supabase'

const LOG_KEY = 'clinicflow_notification_logs'
const MAX_LOGS = 500
const LOG_EVENT = 'clinicflow:notification-log'
const TOAST_EVENT = 'clinicflow:notification-toast'
const NOTIFY_MODE = import.meta.env.VITE_NOTIFY_MODE || 'mock'

interface ApiResponse {
  status: NotificationStatus | 'queued' | 'sent' | 'mock_sent' | 'failed' | 'skipped'
  providerMessageId?: string
  message?: string
}

export interface WhatsAppReportPayload {
  phone: string
  patientName: string
  clinicName: string
  testName: string
  reportUrl: string
  lang: 'en' | 'hi'
  pdfUrl?: string
  token?: string
}

export interface WhatsAppReportResult {
  status: 'mock_sent' | 'sent'
  messageId?: string
}

export interface TokenSmsPayload {
  phone: string
  patientName: string
  token: string
  currentToken: string
  etaMinutes: number
  trackUrl: string
  lang: 'en' | 'hi'
}

export interface TokenSmsResult {
  status: 'mock_sent' | 'sent'
  providerMessageId?: string
}

export function buildTokenSmsMessage(payload: TokenSmsPayload): string {
  return payload.lang === 'hi'
    ? `NXTgen clinic solutions: नमस्ते ${payload.patientName}, आपका टोकन ${payload.token} है। अभी चल रहा है: ${payload.currentToken}। देखें: ${payload.trackUrl}`
    : `NXTgen clinic solutions: Namaste ${payload.patientName}, your token is ${payload.token}. Serving: ${payload.currentToken}. Track: ${payload.trackUrl}`
}

export async function sendTokenSMS(payload: TokenSmsPayload): Promise<TokenSmsResult> {
  const phone = normalizeIndianPhoneDigits(payload.phone)
  const normalizedPayload = { ...payload, phone }
  const logPayload: PatientNotificationPayload = {
    event: 'TOKEN_CREATED',
    channel: 'sms',
    phone: `+91${phone}`,
    patientName: normalizedPayload.patientName,
    token: normalizedPayload.token,
    currentToken: normalizedPayload.currentToken,
    etaMinutes: normalizedPayload.etaMinutes,
    lang: normalizedPayload.lang === 'hi' ? 'HI' : 'EN',
  }
  const queued = {
    ...createLog(logPayload, 'Queued', buildTokenSmsMessage(normalizedPayload)),
    trackUrl: normalizedPayload.trackUrl,
  }
  persistLog(queued)

  try {
    let result: TokenSmsResult
    if (NOTIFY_MODE === 'mock') {
      await new Promise(resolve => window.setTimeout(resolve, 500))
      result = { status: 'mock_sent' }
    } else if (NOTIFY_MODE === 'api') {
      result = await sendTokenSmsWithApi(normalizedPayload)
    } else {
      throw new Error(`Unsupported VITE_NOTIFY_MODE: ${NOTIFY_MODE}`)
    }

    const log = {
      ...queued,
      status: result.status === 'mock_sent' ? 'Mock Sent' as const : 'Sent' as const,
      message: buildTokenSmsMessage(normalizedPayload),
      ...(result.providerMessageId ? { providerMessageId: result.providerMessageId } : {}),
    }
    persistLog(log)
    if (result.status === 'mock_sent') {
      window.dispatchEvent(new CustomEvent(TOAST_EVENT, {
        detail: { status: 'Mock Sent', message: `Token SMS sent to +91${phone}` },
      }))
    } else {
      showToast(log)
    }
    return result
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Token SMS delivery failed.'
    const log = { ...queued, status: 'Failed' as const, message }
    persistLog(log)
    showToast(log)
    throw error
  }
}

export function buildNotificationMessage(payload: PatientNotificationPayload): string {
  const trackUrl = `${window.location.origin}/track/${encodeURIComponent(payload.token)}`
  const eta = payload.etaMinutes ?? 0
  const currentToken = payload.currentToken ?? '—'

  const messages = {
    EN: {
      TOKEN_CREATED: `Hello ${payload.patientName}, your queue token is ${payload.token}. Currently serving ${currentToken}. Approx. wait: ${eta} minutes. Track your queue: ${trackUrl}`,
      TURN_APPROACHING: `Hello ${payload.patientName}, your turn is approaching. Your token is ${payload.token}; currently serving ${currentToken}. Please be ready. Track your queue: ${trackUrl}`,
      REPORT_READY: `Hello ${payload.patientName}, your report (${payload.token}) is ready. Verify to view it securely: ${trackUrl}`,
    },
    HI: {
      TOKEN_CREATED: `नमस्ते ${payload.patientName}, आपका कतार टोकन ${payload.token} है। अभी ${currentToken} बुलाया जा रहा है। अनुमानित प्रतीक्षा: ${eta} मिनट। कतार देखें: ${trackUrl}`,
      TURN_APPROACHING: `नमस्ते ${payload.patientName}, आपकी बारी जल्द आने वाली है। आपका टोकन ${payload.token} है; अभी ${currentToken} बुलाया जा रहा है। कृपया तैयार रहें। कतार देखें: ${trackUrl}`,
      REPORT_READY: `नमस्ते ${payload.patientName}, आपकी रिपोर्ट (${payload.token}) तैयार है। सुरक्षित रूप से देखने के लिए सत्यापित करें: ${trackUrl}`,
    },
  }

  return messages[payload.lang][payload.event]
}

export async function sendWhatsAppReport(
  payload: WhatsAppReportPayload,
): Promise<WhatsAppReportResult> {
  const normalizedPayload = { ...payload, phone: formatIndianPhone(payload.phone) }
  const logPayload: PatientNotificationPayload = {
    event: 'REPORT_READY',
    channel: 'whatsapp',
    phone: normalizedPayload.phone,
    patientName: normalizedPayload.patientName,
    token: normalizedPayload.token ?? 'REPORT',
    lang: normalizedPayload.lang === 'hi' ? 'HI' : 'EN',
  }
  const queued = createLog(logPayload, 'Queued', 'WhatsApp report delivery queued.')
  persistLog(queued)

  try {
    let result: WhatsAppReportResult
    if (NOTIFY_MODE === 'mock') {
      await new Promise(resolve => window.setTimeout(resolve, 600))
      result = { status: 'mock_sent' }
    } else if (NOTIFY_MODE === 'api') {
      result = await sendWhatsAppReportWithApi(normalizedPayload)
    } else {
      throw new Error(`Unsupported VITE_NOTIFY_MODE: ${NOTIFY_MODE}`)
    }

    const log = {
      ...queued,
      status: 'Sent' as const,
      message: result.status === 'mock_sent'
        ? 'Mock WhatsApp report delivery completed; no message was sent.'
        : 'WhatsApp report template accepted by Meta.',
      ...(result.messageId ? { providerMessageId: result.messageId } : {}),
    }
    persistLog(log)
    showToast(log)
    return result
  } catch (error) {
    const message = error instanceof Error ? error.message : 'WhatsApp report delivery failed.'
    const log = { ...queued, status: 'Failed' as const, message }
    persistLog(log)
    showToast(log)
    throw error
  }
}

export function openWhatsAppFallback(payload: WhatsAppReportPayload): void {
  const phone = formatIndianPhone(payload.phone).slice(1)
  const message = payload.lang === 'hi'
    ? `नमस्ते ${payload.patientName}, ${payload.clinicName} की ${payload.testName} रिपोर्ट तैयार है। सुरक्षित रूप से देखने और सत्यापित करने के लिए: ${payload.reportUrl}`
    : `Hello ${payload.patientName}, your ${payload.testName} report from ${payload.clinicName} is ready. View and verify it securely: ${payload.reportUrl}`
  window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer')
}

export function createWhatsAppDeepLink(payload: PatientNotificationPayload): string {
  const phone = formatIndianPhone(payload.phone).slice(1)
  return `https://wa.me/${phone}?text=${encodeURIComponent(buildNotificationMessage(payload))}`
}

export function readNotificationLogs(): NotificationLog[] {
  const stored = localStorage.getItem(LOG_KEY)
  if (!stored) return []

  try {
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) {
      console.error('Notification logs in localStorage are not an array.')
      return []
    }
    return parsed.filter(isNotificationLog)
  } catch (error) {
    console.error('Unable to read notification logs from localStorage.', error)
    return []
  }
}

export function recordSkippedPatientNotification(
  payload: PatientNotificationPayload,
  message: string,
): NotificationLog {
  const log = createLog(payload, 'Skipped', message)
  persistLog(log)
  showToast(log)
  return log
}

export async function sendPatientNotification(
  payload: PatientNotificationPayload,
): Promise<NotificationLog> {
  let phone: string
  try {
    phone = formatIndianPhone(payload.phone)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid Indian mobile number.'
    const log = createLog(payload, 'Failed', message)
    persistLog(log)
    showToast(log)
    return log
  }

  const normalizedPayload = { ...payload, phone }
  const queued = createLog(normalizedPayload, 'Queued', 'Notification queued.')
  persistLog(queued)

  let finalLog: NotificationLog
  if (NOTIFY_MODE === 'api') {
    finalLog = await sendWithApi(normalizedPayload, queued)
  } else {
    await new Promise(resolve => window.setTimeout(resolve, 450))
    finalLog = {
      ...queued,
      status: 'Sent',
      message: normalizedPayload.lang === 'HI'
        ? 'डेमो डिलीवरी पूरी; वास्तविक संदेश नहीं भेजा गया।'
        : 'Mock delivery completed; no message was sent.',
    }
  }

  persistLog(finalLog)
  showToast(finalLog)
  return finalLog
}

export function getNotificationSettingsKey(clinicName: string): string {
  return `clinicflow_notification_settings:${encodeURIComponent(clinicName)}`
}

export function getDefaultNotificationSettings(): NotificationSettings {
  return { autoNotifyOnToken: true, smsEnabled: true, whatsappEnabled: true }
}

export function isNotificationChannelEnabled(
  settings: NotificationSettings,
  channel: NotificationChannel,
): boolean {
  return channel === 'sms' ? settings.smsEnabled : settings.whatsappEnabled
}

async function sendTokenSmsWithApi(payload: TokenSmsPayload): Promise<TokenSmsResult> {
  const projectUrl = import.meta.env.VITE_SUPABASE_URL
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!projectUrl || !anonKey) {
    throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to send token SMS.')
  }

  let accessToken = anonKey
  if (supabase) {
    const { data, error } = await supabase.auth.getSession()
    if (error) throw new Error(`Unable to read the Supabase session: ${error.message}`)
    accessToken = data.session?.access_token ?? anonKey
  }

  const response = await fetch(
    `${projectUrl.replace(/\/+$/, '')}/functions/v1/send-token-sms`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    },
  )

  let result: unknown
  try {
    result = await response.json()
  } catch {
    throw new Error(`Token SMS function returned an invalid response (${response.status}).`)
  }
  if (!response.ok || !isRecord(result) || result.status !== 'sent') {
    const error = isRecord(result) && isRecord(result.error) ? result.error : null
    const message = error && typeof error.message === 'string'
      ? error.message
      : isRecord(result) && typeof result.message === 'string'
        ? result.message
        : `Token SMS function returned ${response.status}.`
    throw new Error(message)
  }
  if (typeof result.providerMessageId !== 'string' || !result.providerMessageId) {
    throw new Error('Token SMS function did not return a provider message ID.')
  }
  return { status: 'sent', providerMessageId: result.providerMessageId }
}

async function sendWhatsAppReportWithApi(
  payload: WhatsAppReportPayload,
): Promise<WhatsAppReportResult> {
  const projectUrl = import.meta.env.VITE_SUPABASE_URL
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!projectUrl || !anonKey) {
    throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to send WhatsApp reports.')
  }

  let accessToken = anonKey
  if (supabase) {
    const { data, error } = await supabase.auth.getSession()
    if (error) throw new Error(`Unable to read the Supabase session: ${error.message}`)
    accessToken = data.session?.access_token ?? anonKey
  }

  const response = await fetch(
    `${projectUrl.replace(/\/+$/, '')}/functions/v1/send-whatsapp-report`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    },
  )

  let result: unknown
  try {
    result = await response.json()
  } catch {
    throw new Error(`WhatsApp report function returned an invalid response (${response.status}).`)
  }

  if (!response.ok || !isRecord(result) || result.status !== 'sent') {
    const error = isRecord(result) && isRecord(result.error) ? result.error : null
    const message = error && typeof error.message === 'string'
      ? error.message
      : isRecord(result) && typeof result.message === 'string'
        ? result.message
        : `WhatsApp report function returned ${response.status}.`
    throw new Error(message)
  }
  if (typeof result.messageId !== 'string' || !result.messageId) {
    throw new Error('WhatsApp report function did not return a message ID.')
  }
  return { status: 'sent', messageId: result.messageId }
}

function createLog(
  payload: PatientNotificationPayload,
  status: NotificationStatus,
  message: string,
): NotificationLog {
  return {
    ...payload,
    id: crypto.randomUUID(),
    status,
    message,
    createdAt: new Date().toISOString(),
    ...(payload.channel === 'whatsapp' ? { whatsappUrl: safeWhatsAppLink(payload) } : {}),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

async function sendWithApi(
  payload: PatientNotificationPayload,
  queued: NotificationLog,
): Promise<NotificationLog> {
  try {
    const response = await fetch('/api/notify-patient', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const result = await response.json() as Partial<ApiResponse>
    if (!response.ok) {
      throw new Error(result.message || `Notification API returned ${response.status}.`)
    }
    const status = normalizeNotificationStatus(result.status)
    if (!status) {
      throw new Error('Notification API returned an invalid delivery status.')
    }
    return {
      ...queued,
      status,
      message: result.message || apiStatusMessage(payload.lang, status),
      ...(typeof result.providerMessageId === 'string'
        ? { providerMessageId: result.providerMessageId }
        : {}),
    }
  } catch (error) {
    return {
      ...queued,
      status: 'Failed',
      message: error instanceof Error ? error.message : 'Notification API request failed.',
    }
  }
}

function formatIndianPhone(phone: string): string {
  const digits = normalizeIndianPhoneDigits(phone)
  return `+91${digits}`
}

function normalizeIndianPhoneDigits(phone: string): string {
  const digits = phone.trim().replace(/\D/g, '')
  const localNumber = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits
  if (!/^[6-9]\d{9}$/.test(localNumber)) {
    throw new Error('Enter a valid Indian mobile number with 10 digits.')
  }
  return localNumber
}

function safeWhatsAppLink(payload: PatientNotificationPayload): string | undefined {
  try {
    return createWhatsAppDeepLink(payload)
  } catch (error) {
    console.error('Unable to create WhatsApp fallback link.', error)
    return undefined
  }
}

function persistLog(log: NotificationLog): void {
  const logs = readNotificationLogs()
  localStorage.setItem(
    LOG_KEY,
    JSON.stringify([log, ...logs.filter(item => item.id !== log.id)].slice(0, MAX_LOGS)),
  )
  window.dispatchEvent(new CustomEvent(LOG_EVENT))
}

function showToast(log: NotificationLog): void {
  const statusText: Record<NotificationStatus, { EN: string; HI: string }> = {
    Queued: { EN: 'queued', HI: 'कतार में जोड़ा गया' },
    Sent: { EN: 'sent', HI: 'भेजा गया' },
    'Mock Sent': { EN: 'mock sent', HI: 'मॉक भेजा गया' },
    Failed: { EN: 'failed', HI: 'विफल' },
    Skipped: { EN: 'skipped', HI: 'छोड़ा गया' },
  }
  const channelText = log.channel === 'sms' ? 'SMS' : 'WhatsApp'
  const message = log.lang === 'HI'
    ? `${channelText} ${statusText[log.status].HI}: ${log.patientName}. ${log.message}`
    : `${channelText} ${statusText[log.status].EN}: ${log.patientName}. ${log.message}`
  const detail: NotificationToastDetail = { status: log.status, message }
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail }))
}

function apiStatusMessage(lang: PatientNotificationPayload['lang'], status: NotificationStatus): string {
  const messages: Record<NotificationStatus, { EN: string; HI: string }> = {
    Queued: { EN: 'Notification queued.', HI: 'सूचना कतार में जोड़ी गई।' },
    Sent: { EN: 'Notification sent.', HI: 'सूचना भेजी गई।' },
    'Mock Sent': { EN: 'Mock notification sent.', HI: 'मॉक सूचना भेजी गई।' },
    Failed: { EN: 'Notification failed.', HI: 'सूचना भेजने में विफल।' },
    Skipped: { EN: 'Notification skipped.', HI: 'सूचना छोड़ दी गई।' },
  }
  return messages[status][lang]
}

function isNotificationLog(value: unknown): value is NotificationLog {
  if (typeof value !== 'object' || value === null) return false
  const log = value as Partial<NotificationLog>
  return typeof log.id === 'string'
    && (log.event === 'TOKEN_CREATED' || log.event === 'TURN_APPROACHING' || log.event === 'REPORT_READY')
    && (log.channel === 'sms' || log.channel === 'whatsapp')
    && typeof log.phone === 'string'
    && typeof log.patientName === 'string'
    && typeof log.token === 'string'
    && (log.lang === 'EN' || log.lang === 'HI')
    && isNotificationStatus(log.status)
    && typeof log.createdAt === 'string'
}

function isNotificationStatus(value: unknown): value is NotificationStatus {
  return value === 'Queued' || value === 'Sent' || value === 'Failed'
    || value === 'Mock Sent' || value === 'Skipped'
}

function normalizeNotificationStatus(value: unknown): NotificationStatus | null {
  if (isNotificationStatus(value)) return value
  if (typeof value !== 'string') return null
  const normalized = value.toLowerCase()
  if (normalized === 'queued') return 'Queued'
  if (normalized === 'sent') return 'Sent'
  if (normalized === 'mock_sent' || normalized === 'mock sent') return 'Mock Sent'
  if (normalized === 'failed') return 'Failed'
  if (normalized === 'skipped') return 'Skipped'
  return null
}
