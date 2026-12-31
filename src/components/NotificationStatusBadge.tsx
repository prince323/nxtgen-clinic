import { t } from '../i18n'
import type { Language } from '../types'
import type { NotificationStatus } from '../types/notification'

const styles: Record<NotificationStatus, string> = {
  Queued: 'bg-sky-50 text-sky-700',
  Sent: 'bg-emerald-50 text-emerald-700',
  'Mock Sent': 'bg-amber-50 text-amber-800',
  Failed: 'bg-rose-50 text-rose-700',
  Skipped: 'bg-slate-100 text-slate-600',
}

const labels: Record<NotificationStatus, Parameters<typeof t>[1]> = {
  Queued: 'queued',
  Sent: 'sent',
  'Mock Sent': 'mockSent',
  Failed: 'failed',
  Skipped: 'notificationSkipped',
}

export default function NotificationStatusBadge({
  status,
  language,
}: {
  status: NotificationStatus
  language: Language
}) {
  return <span className={`inline-flex min-h-6 items-center rounded-full px-2.5 py-1 text-xs font-semibold ${styles[status]}`}>
    {t(language, labels[status])}
  </span>
}
