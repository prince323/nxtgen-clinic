import { useEffect, useState } from 'react'
import type { NotificationLog } from '../types/notification'
import { readNotificationLogs } from '../services/notifyPatient'

const LOG_EVENT = 'clinicflow:notification-log'

export function useNotificationLogs(): NotificationLog[] {
  const [logs, setLogs] = useState<NotificationLog[]>(readNotificationLogs)

  useEffect(() => {
    const refresh = () => setLogs(readNotificationLogs())
    window.addEventListener(LOG_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(LOG_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  return logs
}
