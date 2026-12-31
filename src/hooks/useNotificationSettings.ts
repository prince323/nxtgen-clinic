import { useEffect, useState } from 'react'
import type { NotificationSettings } from '../types/notification'
import {
  getNotificationSettings,
  NOTIFICATION_SETTINGS_EVENT,
  updateNotificationSettings,
} from '../services/notificationSettings'

export function useNotificationSettings(clinicName: string) {
  const [settings, setSettings] = useState(() => getNotificationSettings(clinicName))

  useEffect(() => {
    setSettings(getNotificationSettings(clinicName))
    const refresh = (event: Event) => {
      const detail = (event as CustomEvent<{
        clinicName: string
        settings: NotificationSettings
      }>).detail
      if (detail?.clinicName === clinicName) setSettings(detail.settings)
    }
    const refreshFromStorage = () => setSettings(getNotificationSettings(clinicName))
    window.addEventListener(NOTIFICATION_SETTINGS_EVENT, refresh)
    window.addEventListener('storage', refreshFromStorage)
    return () => {
      window.removeEventListener(NOTIFICATION_SETTINGS_EVENT, refresh)
      window.removeEventListener('storage', refreshFromStorage)
    }
  }, [clinicName])

  const update = (patch: Partial<NotificationSettings>) =>
    updateNotificationSettings(clinicName, patch)

  return { settings, update }
}
