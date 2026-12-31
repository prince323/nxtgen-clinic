import { useEffect, useState } from 'react'
import { Bell, X } from 'lucide-react'
import { t } from '../i18n'
import type { Language } from '../types'
import type { NotificationEvent, NotificationLog } from '../types/notification'
import { useNotificationLogs } from '../hooks/useNotificationLogs'
import { useNotificationSettings } from '../hooks/useNotificationSettings'
import NotificationStatusBadge from './NotificationStatusBadge'

type LogFilter = 'All' | 'Sent' | 'Failed'

const eventLabels: Record<NotificationEvent, Parameters<typeof t>[1]> = {
  TOKEN_CREATED: 'tokenCreated',
  TURN_APPROACHING: 'turnApproaching',
  REPORT_READY: 'reportReady',
}

export default function NotificationCenter({
  clinicName,
  language,
}: {
  clinicName: string
  language: Language
}) {
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<LogFilter>('All')
  const logs = useNotificationLogs()
  const { settings, update } = useNotificationSettings(clinicName)
  const templateId = import.meta.env.VITE_NOTIFY_DLT_TEMPLATE_ID || ''
  const senderId = import.meta.env.VITE_NOTIFY_SENDER_ID || ''
  const filteredLogs = logs.filter(log => filter === 'All'
    || log.status === filter
    || (filter === 'Sent' && log.status === 'Mock Sent'))

  useEffect(() => {
    if (!open) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [open])

  return <>
    <button
      type="button"
      className="touch-button border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
      aria-label={t(language, 'notifications')}
      title={t(language, 'notifications')}
      onClick={() => setOpen(true)}
    >
      <Bell size={18} />
      <span className="hidden sm:inline">{t(language, 'notifications')}</span>
    </button>
    {open && <div
      className="fixed inset-0 z-50 bg-slate-950/40"
      onMouseDown={event => {
        if (event.target === event.currentTarget) setOpen(false)
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="notification-center-title"
        className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col overflow-hidden bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 id="notification-center-title" className="text-lg font-bold text-slate-900">{t(language, 'notifications')}</h2>
            <p className="text-xs text-slate-500">{clinicName} · {t(language, 'recentDeliveries')}</p>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label={t(language, 'close')}
            onClick={() => setOpen(false)}
          ><X size={18} /></button>
        </div>
        <div className="space-y-5 overflow-y-auto p-5">
          <section aria-labelledby="notification-settings-title">
            <h3 id="notification-settings-title" className="section-title">{t(language, 'notificationSettings')}</h3>
            <p className="mt-1 text-xs text-slate-500">{t(language, 'notificationPrefsHint')}</p>
            <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 px-3">
              <SettingToggle
                checked={settings.autoNotifyOnToken}
                label={t(language, 'autoNotifyToken')}
                onChange={checked => update({ autoNotifyOnToken: checked })}
              />
              <SettingToggle
                checked={settings.smsEnabled}
                label={t(language, 'smsEnabled')}
                onChange={checked => update({ smsEnabled: checked })}
              />
              <SettingToggle
                checked={settings.whatsappEnabled}
                label={t(language, 'whatsappEnabled')}
                onChange={checked => update({ whatsappEnabled: checked })}
              />
            </div>
            <div className="mt-3 grid gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
              <div><span className="font-semibold">{t(language, 'dltTemplate')}:</span> {templateId || t(language, 'notConfigured')}</div>
              <div><span className="font-semibold">{t(language, 'senderId')}:</span> {senderId || t(language, 'notConfigured')}</div>
            </div>
          </section>

          <section aria-labelledby="notification-deliveries-title">
            <div className="flex items-center justify-between gap-2">
              <h3 id="notification-deliveries-title" className="section-title">{t(language, 'recentDeliveries')}</h3>
              <div className="flex gap-1" aria-label={t(language, 'notificationSettings')}>
                {(['All', 'Sent', 'Failed'] as const).map(value => {
                  const labelKey = value === 'All' ? 'filterAll' : value === 'Sent' ? 'filterSent' : 'filterFailed'
                  return <button
                    key={value}
                    type="button"
                    aria-pressed={filter === value}
                    onClick={() => setFilter(value)}
                    className={`touch-button min-h-10 border px-2 text-xs font-semibold ${filter === value ? 'border-teal-200 bg-teal-50 text-teal-800' : 'border-slate-200 bg-white text-slate-600'}`}
                  >{t(language, labelKey)}</button>
                })}
              </div>
            </div>
            <div className="mt-3 space-y-2">
              {filteredLogs.length === 0
                ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">{t(language, 'noNotifications')}</p>
                : filteredLogs.map(log => <DeliveryRow key={log.id} log={log} language={language} />)}
            </div>
          </section>
        </div>
      </section>
    </div>}
  </>
}

function SettingToggle({
  checked,
  label,
  onChange,
}: {
  checked: boolean
  label: string
  onChange: (checked: boolean) => void
}) {
  return <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 py-2 text-sm font-medium text-slate-700">
    <span>{label}</span>
    <input
      type="checkbox"
      checked={checked}
      onChange={event => onChange(event.target.checked)}
      className="h-5 w-5 accent-teal-600"
    />
  </label>
}

function DeliveryRow({ log, language }: { log: NotificationLog; language: Language }) {
  const date = new Date(log.createdAt).toLocaleString(language === 'HI' ? 'hi-IN' : 'en-IN')
  return <article className="rounded-xl border border-slate-200 p-3">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold text-slate-800">{log.patientName} · {log.token}</div>
        <div className="mt-1 text-xs text-slate-500">{t(language, eventLabels[log.event])} · {log.channel === 'sms' ? 'SMS' : 'WhatsApp'} · {log.phone}</div>
      </div>
      <NotificationStatusBadge status={log.status} language={language} />
    </div>
    <p className="mt-2 break-words text-xs text-slate-600">{log.message}</p>
    {log.trackUrl && <a
      className="mt-1 block break-all text-xs font-semibold text-teal-700 underline"
      href={log.trackUrl}
      target="_blank"
      rel="noreferrer"
    >{log.trackUrl}</a>}
    {log.providerMessageId && <p className="mt-1 break-all text-xs text-slate-400">ID: {log.providerMessageId}</p>}
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
      <time dateTime={log.createdAt}>{date}</time>
      {log.whatsappUrl && <a
        className="font-semibold text-teal-700 underline"
        href={log.whatsappUrl}
        target="_blank"
        rel="noreferrer"
      >{t(language, 'openWhatsApp')}</a>}
    </div>
  </article>
}
