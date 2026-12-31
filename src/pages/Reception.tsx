import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Copy, Plus, Send, SkipForward, Volume2 } from 'lucide-react'
import { useClinic } from '../store/ClinicContext'
import { t } from '../i18n'
import StatusBadge from '../components/StatusBadge'
import NotificationStatusBadge from '../components/NotificationStatusBadge'
import ThermalTokenSlip from '../components/ThermalTokenSlip'
import { useNotificationLogs } from '../hooks/useNotificationLogs'
import { useNotificationSettings } from '../hooks/useNotificationSettings'
import {
  isNotificationChannelEnabled,
  readNotificationLogs,
  recordSkippedPatientNotification,
  sendTokenSMS,
  sendPatientNotification,
  type TokenSmsPayload,
} from '../services/notifyPatient'
import type { Patient } from '../types'
import type { Gender, VisitType } from '../types'
import type {
  NotificationChannel,
  NotificationEvent,
  NotificationLog,
  PatientNotificationPayload,
} from '../types/notification'

export default function Reception() {
  const { state, language, update, callNext, mark } = useClinic()
  const [form, setForm] = useState({
    name: '',
    phone: '',
    age: '',
    gender: 'Female' as Gender,
    visitType: 'Consultation' as VisitType,
  })
  const [printTicket, setPrintTicket] = useState<{ patient: Patient; queuePosition: number } | null>(null)
  const [selectedChannels, setSelectedChannels] = useState<Record<string, NotificationChannel>>({})
  const [busyPatients, setBusyPatients] = useState<Record<string, boolean>>({})
  const tokenSmsInFlight = useRef(new Set<string>())
  const recoveredInterruptedSms = useRef(false)
  const [cooldowns, setCooldowns] = useState<Record<string, number>>(
    () => readCooldowns(state.clinicName),
  )
  const [now, setNow] = useState(Date.now())
  const logs = useNotificationLogs()
  const { settings, update: updateSettings } = useNotificationSettings(state.clinicName)
  const waiting = state.patients.filter(patient => patient.status === 'Waiting')
  const current = state.patients.find(patient => patient.id === state.activePatientId)
  const approaching = waiting[1]
  const avgWait = 7
  const set = (key: string, value: string) => setForm(formState => ({ ...formState, [key]: value }))
  const track = (token: string) => `${window.location.origin}/track/${encodeURIComponent(token)}`

  const createTokenSmsPayload = (
    patient: Patient,
    currentToken: string | undefined,
    etaMinutes: number,
  ): TokenSmsPayload => ({
    phone: patient.phone,
    patientName: patient.name,
    token: patient.token,
    currentToken: currentToken ?? '—',
    etaMinutes,
    trackUrl: track(patient.token),
    lang: language === 'HI' ? 'hi' : 'en',
  })

  const updateTokenSmsState = (patientId: string, patch: Partial<Patient>) => update(currentState => ({
    ...currentState,
    patients: currentState.patients.map(patient => patient.id === patientId
      ? { ...patient, ...patch }
      : patient),
  }))

  const deliverTokenSms = async (
    patient: Patient,
    payload: TokenSmsPayload,
    allowResend = false,
  ) => {
    if (tokenSmsInFlight.current.has(patient.id) || (!allowResend && patient.tokenSmsSentAt)) return
    tokenSmsInFlight.current.add(patient.id)
    updateTokenSmsState(patient.id, { tokenSmsStatus: 'sending', tokenSmsError: undefined })
    try {
      const result = await sendTokenSMS(payload)
      updateTokenSmsState(patient.id, {
        tokenSmsSentAt: new Date().toISOString(),
        tokenSmsStatus: result.status === 'mock_sent' ? 'mock-sent' : 'sms-sent',
        tokenSmsError: undefined,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Token SMS delivery failed.'
      updateTokenSmsState(patient.id, { tokenSmsStatus: 'failed', tokenSmsError: message })
      console.error('Token confirmation SMS failed.', error)
    } finally {
      tokenSmsInFlight.current.delete(patient.id)
    }
  }

  const startCooldown = (patientId: string) => {
    const startedAt = Date.now()
    setNow(startedAt)
    const nextCooldowns = { ...cooldowns, [patientId]: startedAt + 30_000 }
    localStorage.setItem(cooldownStorageKey(state.clinicName), JSON.stringify(nextCooldowns))
    setCooldowns(nextCooldowns)
  }

  useEffect(() => {
    if (!Object.values(cooldowns).some(until => until > now)) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [cooldowns, now])

  useEffect(() => {
    setCooldowns(readCooldowns(state.clinicName))
  }, [state.clinicName])

  useEffect(() => {
    if (recoveredInterruptedSms.current) return
    recoveredInterruptedSms.current = true
    const interruptedIds = new Set(state.patients
      .filter(patient => patient.tokenSmsStatus === 'sending')
      .map(patient => patient.id))
    if (interruptedIds.size) {
      update(currentState => ({
        ...currentState,
        patients: currentState.patients.map(patient => interruptedIds.has(patient.id)
          ? {
            ...patient,
            tokenSmsStatus: 'failed',
            tokenSmsError: 'Delivery was interrupted. Check the provider before retrying.',
          }
          : patient),
      }))
    }
  }, [state.patients, update])

  useEffect(() => {
    if (!approaching || !current) return
    if (logs.some(log => log.event === 'TURN_APPROACHING' && log.token === approaching.token)
      || readNotificationLogs().some(log => log.event === 'TURN_APPROACHING' && log.token === approaching.token)) return

    const channel = preferredChannel(settings)
    const payload = createPayload(
      approaching,
      'TURN_APPROACHING',
      channel ?? 'sms',
      current.token,
      avgWait,
      language,
    )
    if (channel) {
      startNotification(payload)
    } else {
      recordSkippedPatientNotification(payload, 'SMS and WhatsApp are disabled for this clinic.')
    }
  }, [approaching?.id, current?.id, language, logs, settings])

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!form.name.trim() || !/^[6-9]\d{9}$/.test(form.phone)) return
    const patient: Patient = {
      id: crypto.randomUUID(),
      token: `T-${state.nextToken}`,
      name: form.name.trim(),
      phone: form.phone,
      age: Number(form.age) || 0,
      gender: form.gender,
      visitType: form.visitType,
      status: 'Waiting',
      createdAt: new Date().toISOString(),
    }
    const queuePosition = waiting.length + 1
    update(currentState => ({
      ...currentState,
      patients: [...currentState.patients, patient],
      nextToken: currentState.nextToken + 1,
    }))

    const notificationPayload = createPayload(
      patient,
      'TOKEN_CREATED',
      'sms',
      current?.token,
      waiting.length * avgWait,
      language,
    )
    if (!settings.autoNotifyOnToken) {
      recordSkippedPatientNotification(notificationPayload, 'Automatic token SMS is turned off.')
    } else if (!settings.smsEnabled) {
      recordSkippedPatientNotification(notificationPayload, 'SMS is disabled for this clinic.')
    } else {
      startCooldown(patient.id)
      void deliverTokenSms(
        patient,
        createTokenSmsPayload(patient, current?.token, waiting.length * avgWait),
      )
    }

    setPrintTicket({ patient, queuePosition })
    setForm({ name: '', phone: '', age: '', gender: 'Female', visitType: 'Consultation' })
  }

  const copyLink = async (token: string) => {
    await navigator.clipboard.writeText(track(token))
  }

  const latestLogByToken = new Map<string, NotificationLog>()
  for (const log of logs) {
    if (!latestLogByToken.has(log.token)) latestLogByToken.set(log.token, log)
  }

  const resend = (patient: Patient) => {
    if (
      busyPatients[patient.id]
      || tokenSmsInFlight.current.has(patient.id)
      || (cooldowns[patient.id] ?? 0) > now
    ) return
    const channel = selectedChannels[patient.id] ?? 'sms'
    if (!isNotificationChannelEnabled(settings, channel)) return

    if (channel === 'sms') {
      const position = waiting.findIndex(item => item.id === patient.id)
      startCooldown(patient.id)
      void deliverTokenSms(
        patient,
        createTokenSmsPayload(
          patient,
          current?.token,
          position < 0 ? 0 : position * avgWait,
        ),
        true,
      )
      return
    }

    const latest = latestLogByToken.get(patient.token)
    const event: NotificationEvent = latest?.event === 'TURN_APPROACHING'
      ? 'TURN_APPROACHING'
      : 'TOKEN_CREATED'
    const position = waiting.findIndex(item => item.id === patient.id)
    const payload = createPayload(
      patient,
      event,
      channel,
      current?.token,
      position < 0 ? 0 : position * avgWait,
      language,
    )
    setBusyPatients(currentBusy => ({ ...currentBusy, [patient.id]: true }))
    startCooldown(patient.id)
    void sendPatientNotification(payload)
      .catch(error => reportNotificationError(error))
      .finally(() => setBusyPatients(currentBusy => ({ ...currentBusy, [patient.id]: false })))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="eyebrow">FRONT DESK</p><h1 className="page-title">{t(language, 'reception')}</h1><p className="mt-1 text-sm text-slate-500">Manage arrivals, calls and patient updates.</p></div>
        <button onClick={callNext} className="touch-button flex items-center gap-2 bg-teal-600 px-5 font-semibold text-white hover:bg-teal-700"><Volume2 size={18}/>{t(language, 'callNext')}</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="stat-card"><span>Waiting</span><strong>{waiting.length}</strong><small>Patients in queue</small></div>
        <div className="stat-card"><span>Now serving</span><strong>{current?.token ?? '—'}</strong><small>{current?.name ?? 'No active patient'}</small></div>
        <div className="stat-card"><span>Estimated wait</span><strong>{waiting.length * avgWait} <small className="text-base">min</small></strong><small>Approx. 7 min per patient</small></div>
      </div>
      <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
        <section className="panel h-fit">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2"><Plus className="text-teal-600" size={19}/><h2 className="section-title">{t(language, 'addWalkIn')}</h2></div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={settings.autoNotifyOnToken}
                onChange={event => updateSettings({ autoNotifyOnToken: event.target.checked })}
                className="h-4 w-4 accent-teal-700"
              />
              {t(language, 'autoNotifyToken')}
            </label>
          </div>
          <form onSubmit={add} className="space-y-3">
            <label className="field-label">{t(language, 'name')}<input required value={form.name} onChange={event => set('name', event.target.value)} className="field" placeholder="e.g. Riya Gupta"/></label>
            <label className="field-label">{t(language, 'phone')}<div className="flex"><span className="rounded-l-xl border border-r-0 border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-500">+91</span><input required inputMode="tel" pattern="[6-9][0-9]{9}" maxLength={16} value={form.phone} onChange={event => {
              const digits = event.target.value.replace(/\D/g, '')
              const localNumber = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits
              set('phone', localNumber.slice(0, 10))
            }} className="field rounded-l-none" placeholder="10-digit mobile"/></div></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="field-label">{t(language, 'age')}<input type="number" min="0" max="120" value={form.age} onChange={event => set('age', event.target.value)} className="field" placeholder="Age"/></label>
              <label className="field-label">{t(language, 'gender')}<select value={form.gender} onChange={event => set('gender', event.target.value as Gender)} className="field"><option>Female</option><option>Male</option><option>Other</option></select></label>
            </div>
            <label className="field-label">{t(language, 'visitType')}<select value={form.visitType} onChange={event => set('visitType', event.target.value as VisitType)} className="field"><option>Consultation</option><option>Follow-up</option><option>Lab Test</option></select></label>
            <button className="touch-button w-full bg-teal-600 font-semibold text-white hover:bg-teal-700">{t(language, 'addPatient')}</button>
          </form>
        </section>
        <section className="panel overflow-hidden !p-0">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="section-title">{t(language, 'queue')}</h2><p className="text-xs text-slate-500">{state.patients.length} registered today</p></div><span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">{waiting.length} waiting</span></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[920px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Token / Patient</th><th className="px-3 py-3">Visit</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">{t(language, 'notificationStatus')}</th><th className="px-3 py-3">Actions</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{state.patients.map(patient => {
              const latestLog = latestLogByToken.get(patient.token)
              const selectedChannel = selectedChannels[patient.id] ?? 'sms'
              const cooldownRemaining = Math.max(0, Math.ceil(((cooldowns[patient.id] ?? 0) - now) / 1000))
              const channelEnabled = isNotificationChannelEnabled(settings, selectedChannel)
              return <tr key={patient.id} className="hover:bg-slate-50/70">
                <td className="px-5 py-3"><div className="font-bold text-teal-700">{patient.token}</div><div className="font-semibold text-slate-800">{patient.name}</div><div className="text-xs text-slate-500">{patient.age} yrs · {patient.phone}</div></td>
                <td className="px-3 py-3 text-slate-600">{patient.visitType}</td>
                <td className="px-3 py-3"><StatusBadge status={patient.status}/></td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(!patient.tokenSmsStatus || latestLog?.event !== 'TOKEN_CREATED')
                      && <NotificationStatusBadge status={latestLog?.status ?? 'Skipped'} language={language}/>}
                    {patient.tokenSmsStatus === 'sending' && <span className="rounded-full bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700">Sending...</span>}
                    {patient.tokenSmsStatus === 'sms-sent' && <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">SMS Sent</span>}
                    {patient.tokenSmsStatus === 'mock-sent' && <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">Mock Sent</span>}
                    {patient.tokenSmsStatus === 'failed' && <span className="rounded-full bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700" title={patient.tokenSmsError}>Failed</span>}
                  </div>
                </td>
                <td className="px-3 py-3"><div className="flex flex-wrap items-center gap-1.5">
                  <button title={t(language, 'copyLink')} aria-label={`${t(language, 'copyLink')} ${patient.token}`} onClick={() => copyLink(patient.token)} className="icon-button"><Copy size={15}/></button>
                  <select
                    aria-label={`${t(language, 'notificationChannel')} ${patient.token}`}
                    value={selectedChannel}
                    onChange={event => setSelectedChannels(channels => ({ ...channels, [patient.id]: event.target.value as NotificationChannel }))}
                    className="min-h-11 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                  >
                    <option value="sms" disabled={!settings.smsEnabled}>SMS</option>
                    <option value="whatsapp" disabled={!settings.whatsappEnabled}>WhatsApp</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => resend(patient)}
                    disabled={busyPatients[patient.id] || tokenSmsInFlight.current.has(patient.id) || cooldownRemaining > 0 || !channelEnabled}
                    className="touch-button min-h-11 bg-teal-700 px-3 text-xs font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                  ><Send size={14}/>{cooldownRemaining > 0
                    ? t(language, 'cooldown').replace('{seconds}', String(cooldownRemaining))
                    : selectedChannel === 'sms' ? t(language, 'resendSms') : t(language, 'resendText')}</button>
                  {patient.status === 'Waiting' && <>
                    <button title={t(language, 'markDone')} aria-label={`${t(language, 'markDone')} ${patient.token}`} onClick={() => mark(patient.id, 'Done')} className="icon-button text-emerald-700"><Check size={15}/></button>
                    <button title={t(language, 'skip')} aria-label={`${t(language, 'skip')} ${patient.token}`} onClick={() => mark(patient.id, 'Skipped')} className="icon-button text-slate-500"><SkipForward size={15}/></button>
                  </>}
                </div></td>
              </tr>
            })}</tbody>
          </table></div>
        </section>
      </div>
      {printTicket && <ThermalTokenSlip patient={printTicket.patient} clinicName={state.clinicName} queuePosition={printTicket.queuePosition} trackUrl={track(printTicket.patient.token)} onClose={() => setPrintTicket(null)}/>}
    </div>
  )
}

function preferredChannel(settings: ReturnType<typeof useNotificationSettings>['settings']): NotificationChannel | null {
  if (settings.smsEnabled) return 'sms'
  if (settings.whatsappEnabled) return 'whatsapp'
  return null
}

function createPayload(
  patient: Patient,
  event: NotificationEvent,
  channel: NotificationChannel,
  currentToken: string | undefined,
  etaMinutes: number,
  lang: PatientNotificationPayload['lang'],
): PatientNotificationPayload {
  return {
    event,
    channel,
    phone: patient.phone,
    patientName: patient.name,
    token: patient.token,
    currentToken,
    etaMinutes,
    lang,
  }
}

function startNotification(payload: PatientNotificationPayload): void {
  void sendPatientNotification(payload).catch(error => reportNotificationError(error))
}

function reportNotificationError(error: unknown): void {
  const message = error instanceof Error ? error.message : 'Notification could not be completed.'
  console.error('Patient notification failed.', error)
  window.dispatchEvent(new CustomEvent('clinicflow:notification-toast', {
    detail: { status: 'Failed', message },
  }))
}

function cooldownStorageKey(clinicName: string): string {
  return `clinicflow_notification_cooldowns:${encodeURIComponent(clinicName)}`
}

function readCooldowns(clinicName: string): Record<string, number> {
  const raw = localStorage.getItem(cooldownStorageKey(clinicName))
  if (!raw) return {}
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      console.error(`Notification cooldowns for "${clinicName}" have an invalid shape.`)
      return {}
    }
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, number] =>
      typeof entry[1] === 'number' && Number.isFinite(entry[1]),
    ))
  } catch (error) {
    console.error(`Unable to read notification cooldowns for "${clinicName}".`, error)
    return {}
  }
}
