import type { Language } from '../types'

export type NotificationEvent = 'TOKEN_CREATED' | 'TURN_APPROACHING' | 'REPORT_READY'
export type NotificationChannel = 'sms' | 'whatsapp'
export type NotificationStatus = 'Queued' | 'Sent' | 'Mock Sent' | 'Failed' | 'Skipped'

export interface PatientNotificationPayload {
  event: NotificationEvent
  channel: NotificationChannel
  phone: string
  patientName: string
  token: string
  currentToken?: string
  etaMinutes?: number
  lang: Language
}

export interface NotificationLog extends PatientNotificationPayload {
  id: string
  status: NotificationStatus
  createdAt: string
  message: string
  providerMessageId?: string
  whatsappUrl?: string
  trackUrl?: string
}

export interface NotificationSettings {
  autoNotifyOnToken: boolean
  smsEnabled: boolean
  whatsappEnabled: boolean
}

export interface NotificationToastDetail {
  status: NotificationStatus
  message: string
}
