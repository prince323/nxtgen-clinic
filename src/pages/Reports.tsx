import { useEffect, useRef, useState } from 'react'
import { FileUp, LockKeyhole, MessageCircle, RotateCcw, Send, Share2 } from 'lucide-react'
import { useClinic } from '../store/ClinicContext'
import { t } from '../i18n'
import StatusBadge from '../components/StatusBadge'
import NotificationStatusBadge from '../components/NotificationStatusBadge'
import { useNotificationLogs } from '../hooks/useNotificationLogs'
import { useNotificationSettings } from '../hooks/useNotificationSettings'
import {
  createWhatsAppDeepLink,
  isNotificationChannelEnabled,
  openWhatsAppFallback,
  recordSkippedPatientNotification,
  sendWhatsAppReport,
  sendPatientNotification,
  type WhatsAppReportPayload,
} from '../services/notifyPatient'
import type { LabReport } from '../types'
import type { NotificationChannel, PatientNotificationPayload } from '../types/notification'

type ReportStatus = LabReport['status']
const AUTO_WHATSAPP_KEY_PREFIX = 'clinicflow_auto_whatsapp_reports:'

export default function Reports() {
  const { state, language, update } = useClinic()
  const [autoSendWhatsApp, setAutoSendWhatsApp] = useState(
    () => localStorage.getItem(`${AUTO_WHATSAPP_KEY_PREFIX}${encodeURIComponent(state.clinicName)}`) !== 'false',
  )
  const inFlightWhatsApp = useRef(new Set<string>())
  const recoveredInterruptedSends = useRef(false)
  const [form, setForm] = useState({
    name: '',
    phone: '',
    testName: '',
    status: 'Pending' as ReportStatus,
    dobPin: '',
  })
  const [file, setFile] = useState<File | null>(null)
  const [selected, setSelected] = useState<LabReport | null>(null)
  const [pin, setPin] = useState('')
  const [verified, setVerified] = useState(false)
  const logs = useNotificationLogs()
  const { settings } = useNotificationSettings(state.clinicName)
  const set = (key: string, value: string) => setForm(current => ({ ...current, [key]: value }))

  useEffect(() => {
    if (recoveredInterruptedSends.current) return
    recoveredInterruptedSends.current = true
    const interruptedIds = new Set(state.reports
      .filter(report => report.whatsappDeliveryStatus === 'sending')
      .map(report => report.id))
    if (interruptedIds.size) {
      update(current => ({
        ...current,
        reports: current.reports.map(report => interruptedIds.has(report.id)
          ? {
            ...report,
            whatsappDeliveryStatus: 'failed',
            whatsappError: 'Delivery was interrupted. Check the provider before retrying.',
          }
          : report),
      }))
    }
  }, [state.reports, update])

  const updateReport = (id: string, patch: Partial<LabReport>) => update(current => ({
    ...current,
    reports: current.reports.map(report => report.id === id ? { ...report, ...patch } : report),
  }))

  const createWhatsAppReportPayload = (report: LabReport): WhatsAppReportPayload => ({
    phone: report.phone,
    patientName: report.name,
    clinicName: state.clinicName,
    testName: report.testName,
    reportUrl: `${window.location.origin}/track/${encodeURIComponent(report.token)}`,
    lang: language === 'HI' ? 'hi' : 'en',
    token: report.token,
  })

  const deliverWhatsAppReport = async (report: LabReport) => {
    if (report.whatsappSentAt || inFlightWhatsApp.current.has(report.id)) return
    inFlightWhatsApp.current.add(report.id)
    updateReport(report.id, { whatsappDeliveryStatus: 'sending', whatsappError: undefined })
    try {
      const result = await sendWhatsAppReport(createWhatsAppReportPayload(report))
      updateReport(report.id, {
        whatsappSentAt: new Date().toISOString(),
        whatsappDeliveryStatus: result.status === 'mock_sent' ? 'mock-sent' : 'auto-sent',
        whatsappError: undefined,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'WhatsApp report delivery failed.'
      updateReport(report.id, { whatsappDeliveryStatus: 'failed', whatsappError: message })
      reportNotificationError(error)
    } finally {
      inFlightWhatsApp.current.delete(report.id)
    }
  }

  const setAutoWhatsApp = (enabled: boolean) => {
    localStorage.setItem(
      `${AUTO_WHATSAPP_KEY_PREFIX}${encodeURIComponent(state.clinicName)}`,
      String(enabled),
    )
    setAutoSendWhatsApp(enabled)
  }

  const add = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!form.name.trim() || !/^[6-9]\d{9}$/.test(form.phone) || form.dobPin.length !== 4) return
    const report: LabReport = {
      ...form,
      name: form.name.trim(),
      id: crypto.randomUUID(),
      token: `R-${501 + state.reports.length}`,
      fileName: file?.name ?? 'demo-report.pdf',
      createdAt: new Date().toISOString(),
    }
    update(current => ({ ...current, reports: [report, ...current.reports] }))
    if (report.status === 'Ready' && autoSendWhatsApp) void deliverWhatsAppReport(report)
    setForm({ name: '', phone: '', testName: '', status: 'Pending', dobPin: '' })
    setFile(null)
  }

  const changeStatus = (report: LabReport, status: ReportStatus) => {
    if (report.status === status) return
    update(current => ({
      ...current,
      reports: current.reports.map(item => item.id === report.id ? { ...item, status } : item),
    }))
    if (report.status === 'Pending' && status === 'Ready' && autoSendWhatsApp) {
      void deliverWhatsAppReport(report)
    }
  }

  const sendReportSms = (report: LabReport) => {
    const payload = createReportPayload(report, 'sms', language)
    if (!isNotificationChannelEnabled(settings, 'sms')) {
      recordSkippedPatientNotification(payload, 'SMS is disabled for this clinic.')
      return
    }
    void sendPatientNotification(payload).catch(reportNotificationError)
  }

  const share = (report: LabReport) => {
    const payload = createReportPayload(report, 'whatsapp', language)
    if (!isNotificationChannelEnabled(settings, 'whatsapp')) {
      recordSkippedPatientNotification(payload, 'WhatsApp is disabled for this clinic.')
      return
    }
    window.open(createWhatsAppDeepLink(payload), '_blank', 'noopener,noreferrer')
  }

  const latestLogByToken = new Map<string, (typeof logs)[number]>()
  for (const log of logs) {
    if (!latestLogByToken.has(log.token)) latestLogByToken.set(log.token, log)
  }

  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="eyebrow">DIAGNOSTICS</p><h1 className="page-title">{t(language, 'reports')}</h1><p className="mt-1 text-sm text-slate-500">Register results and share them with patient verification.</p></div>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700">
        <input
          type="checkbox"
          checked={autoSendWhatsApp}
          onChange={event => setAutoWhatsApp(event.target.checked)}
          className="h-4 w-4 accent-teal-700"
        />
        Auto-send WhatsApp when Ready
      </label>
    </div>
    <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
      <section className="panel h-fit">
        <div className="mb-4 flex items-center gap-2"><FileUp className="text-teal-600"/><h2 className="section-title">{t(language, 'addReport')}</h2></div>
        <form onSubmit={add} className="space-y-3">
          <label className="field-label">{t(language, 'name')}<input required value={form.name} onChange={event => set('name', event.target.value)} className="field"/></label>
          <label className="field-label">{t(language, 'phone')}<div className="flex"><span className="rounded-l-xl border border-r-0 border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-500">+91</span><input required pattern="[6-9][0-9]{9}" maxLength={10} inputMode="numeric" value={form.phone} onChange={event => set('phone', event.target.value.replace(/\D/g, ''))} className="field rounded-l-none"/></div></label>
          <label className="field-label">{t(language, 'testName')}<input required value={form.testName} onChange={event => set('testName', event.target.value)} className="field" placeholder="e.g. Lipid Profile"/></label>
          <label className="field-label">{t(language, 'status')}<select value={form.status} onChange={event => set('status', event.target.value as ReportStatus)} className="field"><option value="Pending">{t(language, 'pending')}</option><option value="Ready">{t(language, 'ready')}</option></select></label>
          <label className="field-label">{t(language, 'pin')}<input required pattern="[0-9]{4}" maxLength={4} inputMode="numeric" value={form.dobPin} onChange={event => set('dobPin', event.target.value.replace(/\D/g, ''))} className="field" placeholder="Demo PIN (4 digits)"/></label>
          <label className="field-label">Attach PDF / file<input type="file" accept=".pdf,image/*" onChange={event => setFile(event.target.files?.[0] ?? null)} className="field text-xs"/></label>
          <p className="text-xs text-slate-500">Demo mode stores the file name only. Connect private object storage before handling real reports.</p>
          <button className="touch-button w-full bg-teal-600 text-white">{t(language, 'addReport')}</button>
        </form>
      </section>
      <section className="panel !p-0">
        <div className="border-b border-slate-100 px-5 py-4"><h2 className="section-title">{t(language, 'labReports')}</h2><p className="text-xs text-slate-500">{state.reports.length} report records</p></div>
        <div className="divide-y divide-slate-100">{state.reports.map(report => {
          const latestLog = latestLogByToken.get(report.token)
          return <div key={report.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div className="min-w-0">
              <div className="font-bold text-slate-800">{report.name} <span className="ml-1 text-xs font-semibold text-teal-700">{report.token}</span></div>
              <div className="mt-1 text-sm text-slate-500">{report.testName} · +91 {report.phone}</div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusBadge status={report.status}/>
                {latestLog && <NotificationStatusBadge status={latestLog.status} language={language}/>}
                {report.whatsappDeliveryStatus === 'sending' && <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">Sending...</span>}
                {report.whatsappDeliveryStatus === 'auto-sent' && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Auto-Sent</span>}
                {report.whatsappDeliveryStatus === 'mock-sent' && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">Mock Sent</span>}
                {report.whatsappDeliveryStatus === 'failed' && <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700" title={report.whatsappError}>Failed</span>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="sr-only" htmlFor={`report-status-${report.id}`}>{t(language, 'reportStatus')} {report.token}</label>
              <select
                id={`report-status-${report.id}`}
                value={report.status}
                onChange={event => changeStatus(report, event.target.value as ReportStatus)}
                className="min-h-11 rounded-lg border border-slate-200 bg-white px-2 text-sm"
              >
                <option value="Pending">{t(language, 'pending')}</option>
                <option value="Ready">{t(language, 'ready')}</option>
              </select>
              <button
                type="button"
                onClick={() => sendReportSms(report)}
                disabled={!settings.smsEnabled || report.status !== 'Ready'}
                className="touch-button border border-teal-200 bg-teal-50 px-3 text-sm font-semibold text-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
              ><Send size={16}/>{t(language, 'sendReportSms')}</button>
              {report.whatsappDeliveryStatus === 'failed' && <button
                type="button"
                onClick={() => void deliverWhatsAppReport(report)}
                disabled={Boolean(report.whatsappSentAt)}
                className="touch-button border border-rose-200 bg-rose-50 px-3 text-sm font-semibold text-rose-800 disabled:opacity-50"
              ><RotateCcw size={16}/>Retry</button>}
              {report.status === 'Ready' && <button
                type="button"
                aria-label={`Open WhatsApp fallback for ${report.token}`}
                onClick={() => openWhatsAppFallback(createWhatsAppReportPayload(report))}
                className="touch-button border border-green-200 bg-green-50 px-3 text-sm font-semibold text-green-800"
              ><MessageCircle size={16}/><span className="sr-only">Open WhatsApp</span></button>}
              <button onClick={() => share(report)} className="touch-button border border-slate-200 bg-white px-3 text-sm"><Share2 size={16}/>{t(language, 'share')}</button>
              <button onClick={() => { setSelected(report); setPin(''); setVerified(false) }} className="touch-button bg-slate-900 px-3 text-sm text-white"><LockKeyhole size={16}/>{t(language, 'verify')}</button>
            </div>
          </div>
        })}</div>
      </section>
    </div>
    {selected && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-xl bg-teal-50 text-teal-700"><LockKeyhole/></div><div><h2 className="text-lg font-bold">{t(language, 'verify')}</h2><p className="text-xs text-slate-500">{selected.token} · {selected.name}</p></div></div>
        {!verified ? <>
          <p className="mb-3 text-sm text-slate-600">Enter the 4-digit DOB / OTP provided by the clinic.</p>
          <input autoFocus value={pin} onChange={event => setPin(event.target.value.replace(/\D/g, '').slice(0, 4))} className="field text-center text-2xl tracking-[.5em]" placeholder="••••"/>
          <div className="mt-2 text-xs text-slate-400">Demo PIN for this record: {selected.dobPin}</div>
          <div className="mt-5 flex gap-2"><button onClick={() => setSelected(null)} className="touch-button flex-1 border border-slate-200 bg-white">Cancel</button><button onClick={() => setVerified(pin === selected.dobPin)} className="touch-button flex-1 bg-teal-600 text-white">Verify</button></div>
          {pin.length === 4 && pin !== selected.dobPin && <p className="mt-2 text-xs text-red-600">PIN does not match.</p>}
        </> : <>
          <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">Verified. Report record is ready to view.</div>
          <div className="mt-4 rounded-xl border border-slate-200 p-4"><div className="font-semibold">{selected.fileName || 'No file attached'}</div><p className="mt-1 text-xs text-slate-500">Demo placeholder — no report bytes are stored or exposed.</p></div>
          <button onClick={() => setSelected(null)} className="touch-button mt-5 w-full bg-teal-600 text-white">Close</button>
        </>}
      </div>
    </div>}
  </div>
}

function createReportPayload(
  report: LabReport,
  channel: NotificationChannel,
  lang: PatientNotificationPayload['lang'],
): PatientNotificationPayload {
  return {
    event: 'REPORT_READY',
    channel,
    phone: report.phone,
    patientName: report.name,
    token: report.token,
    lang,
  }
}

function reportNotificationError(error: unknown): void {
  const message = error instanceof Error ? error.message : 'Notification could not be completed.'
  console.error('Report notification failed.', error)
  window.dispatchEvent(new CustomEvent('clinicflow:notification-toast', {
    detail: { status: 'Failed', message },
  }))
}
