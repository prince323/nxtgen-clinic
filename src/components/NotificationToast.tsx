import { useEffect, useState } from 'react'
import type { NotificationStatus, NotificationToastDetail } from '../types/notification'

const TOAST_EVENT = 'clinicflow:notification-toast'

interface ToastItem extends NotificationToastDetail {
  id: number
}

const styles: Record<NotificationStatus, string> = {
  Queued: 'border-sky-200 bg-sky-50 text-sky-900',
  Sent: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  'Mock Sent': 'border-amber-200 bg-amber-50 text-amber-900',
  Failed: 'border-rose-200 bg-rose-50 text-rose-900',
  Skipped: 'border-slate-200 bg-white text-slate-800',
}

export default function NotificationToast() {
  const [toast, setToast] = useState<ToastItem | null>(null)

  useEffect(() => {
    const onToast = (event: Event) => {
      const detail = (event as CustomEvent<NotificationToastDetail>).detail
      setToast({ ...detail, id: Date.now() })
    }
    window.addEventListener(TOAST_EVENT, onToast)
    return () => window.removeEventListener(TOAST_EVENT, onToast)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(timeout)
  }, [toast])

  if (!toast) return null
  return <div
    className={`fixed right-4 top-20 z-[60] max-w-sm rounded-xl border px-4 py-3 text-sm shadow-lg ${styles[toast.status]}`}
    role={toast.status === 'Failed' ? 'alert' : 'status'}
  >{toast.message}</div>
}
