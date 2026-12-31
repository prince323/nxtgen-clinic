import type { NotificationSettings } from '../types/notification'
import {
  getDefaultNotificationSettings,
  getNotificationSettingsKey,
} from './notifyPatient'

export const NOTIFICATION_SETTINGS_EVENT = 'clinicflow:notification-settings'

export function getNotificationSettings(clinicName: string): NotificationSettings {
  const raw = localStorage.getItem(getNotificationSettingsKey(clinicName))
  if (!raw) return getDefaultNotificationSettings()

  try {
    const parsed: unknown = JSON.parse(raw)
    if (isSettings(parsed)) return parsed
    console.error(`Notification settings for "${clinicName}" have an invalid shape.`)
  } catch (error) {
    console.error(`Unable to read notification settings for "${clinicName}".`, error)
  }
  return getDefaultNotificationSettings()
}

export function updateNotificationSettings(
  clinicName: string,
  patch: Partial<NotificationSettings>,
): NotificationSettings {
  const settings = { ...getNotificationSettings(clinicName), ...patch }
  localStorage.setItem(getNotificationSettingsKey(clinicName), JSON.stringify(settings))
  window.dispatchEvent(new CustomEvent(NOTIFICATION_SETTINGS_EVENT, {
    detail: { clinicName, settings },
  }))
  return settings
}

function isSettings(value: unknown): value is NotificationSettings {
  if (typeof value !== 'object' || value === null) return false
  const settings = value as Partial<NotificationSettings>
  return typeof settings.autoNotifyOnToken === 'boolean'
    && typeof settings.smsEnabled === 'boolean'
    && typeof settings.whatsappEnabled === 'boolean'
}
