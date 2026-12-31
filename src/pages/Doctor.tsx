import { useMemo, useState } from 'react'
import { Copy, FileText, Printer, Search, X } from 'lucide-react'
import { doctorCopy, t, td } from '../i18n'
import { clinicStore } from '../services/clinicStore'
import { useClinic } from '../store/ClinicContext'
import type { Language, PatientProfile } from '../types'

type DirectoryFilter = 'all' | 'new' | 'returning'
type TemplateKey = 'viralFever' | 'coldCough' | 'followUp'

const templateKeys: TemplateKey[] = ['viralFever', 'coldCough', 'followUp']

function daysBetween(startDate: string, endDate: string): number {
  const start = Date.parse(`${startDate}T00:00:00Z`)
  const end = Date.parse(`${endDate}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0
  return Math.max(0, Math.floor((end - start) / 86400000))
}

function formatDuration(days: number, language: Language): string {
  if (days === 0) return td(language, 'todayDuration')
  if (days === 1) return td(language, 'oneDay')
  if (days < 60) return td(language, 'daysCount').replace('{count}', String(days))

  const months = Math.floor(days / 30)
  const remainingDays = days % 30
  const monthText = months === 1
    ? td(language, 'oneMonth')
    : td(language, 'monthsCount').replace('{count}', String(months))
  return remainingDays > 0
    ? td(language, 'monthsAndDays')
      .replace('{months}', String(months))
      .replace('{days}', String(remainingDays))
    : monthText
}

function formatDate(date: string, language: Language): string {
  const [year, month, day] = date.split('-').map(Number)
  if (!year || !month || !day) return date
  return new Intl.DateTimeFormat(language === 'HI' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(year, month - 1, day))
}

function firstVisitDuration(profile: PatientProfile, language: Language, today: string): string {
  const days = daysBetween(profile.firstVisitDate, today)
  if (days === 0) return td(language, 'todayDuration')
  return td(language, 'takingSince').replace('{duration}', formatDuration(days, language))
}

function lastSeenDuration(profile: PatientProfile, language: Language, today: string): string {
  const days = daysBetween(profile.lastVisitDate, today)
  if (days === 0) return td(language, 'lastSeenToday')
  return td(language, 'lastSeenAgo').replace('{duration}', formatDuration(days, language))
}

function profilePhoneDigits(profile: PatientProfile): string {
  return profile.normalizedPhone || profile.phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
}

export default function Doctor() {
  const { state, language, update } = useClinic()
  const patient = state.patients.find(item => item.id === state.activePatientId)
  const [activeTab, setActiveTab] = useState<'active' | 'directory'>('active')
  const [note, setNote] = useState('')
  const [diagnosis, setDiagnosis] = useState('')
  const [noteSaved, setNoteSaved] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<DirectoryFilter>('all')
  const [selectedProfile, setSelectedProfile] = useState<PatientProfile | null>(null)
  const today = new Date().toISOString().slice(0, 10)

  const templates: Record<TemplateKey, string> = {
    viralFever: td(language, 'viralFeverNote'),
    coldCough: td(language, 'coldCoughNote'),
    followUp: td(language, 'followUpNote'),
  }

  const profiles = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    const queryDigits = query.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
    return (state.patientProfiles ?? [])
      .filter(profile => {
        if (filter === 'new' && profile.patientType !== 'New') return false
        if (filter === 'returning' && profile.patientType !== 'Returning') return false
        if (!query) return true
        return profile.name.toLocaleLowerCase().includes(query)
          || (queryDigits.length > 0 && profilePhoneDigits(profile).includes(queryDigits))
          || profile.phone.toLocaleLowerCase().includes(query)
      })
      .sort((left, right) => right.lastVisitDate.localeCompare(left.lastVisitDate)
        || left.name.localeCompare(right.name))
  }, [filter, search, state.patientProfiles])

  const applyTemplate = (key: TemplateKey) => {
    setDiagnosis(td(language, key))
    setNote(templates[key])
    setNoteSaved(false)
  }

  const saveNote = () => {
    if (!patient) return
    update(current => clinicStore.saveConsultationNote(current, patient.id, diagnosis, note))
    setNoteSaved(true)
  }

  const textNote = `${state.clinicName}\nVISIT NOTE\nPatient: ${patient?.name ?? '—'} (${patient?.token ?? '—'})\nAge / Gender: ${patient?.age ?? '—'} / ${patient?.gender ?? '—'}\nDate: ${new Date().toLocaleDateString()}\nAssessment: ${diagnosis}\nPlan: ${note}\n\nDoctor signature: __________________`
  const filterOptions: Array<{ id: DirectoryFilter; label: string }> = [
    { id: 'all', label: td(language, 'all') },
    { id: 'new', label: td(language, 'new') },
    { id: 'returning', label: td(language, 'returning') },
  ]

  return <div className="space-y-6">
    <div>
      <p className="eyebrow">{td(language, 'workspace')}</p>
      <h1 className="page-title">{t(language, 'doctor')}</h1>
      <p className="mt-1 text-sm text-slate-500">
        {language === 'HI' ? 'वर्तमान परामर्श और मरीजों का इतिहास।' : 'A focused workspace for consultations and patient history.'}
      </p>
    </div>

    <div className="flex flex-wrap gap-2" role="tablist" aria-label={td(language, 'directoryTitle')}>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'active'}
        onClick={() => setActiveTab('active')}
        className={`touch-button px-4 ${activeTab === 'active' ? 'bg-teal-600 text-white' : 'border border-slate-200 bg-white text-slate-700'}`}
      >
        {td(language, 'activeConsultation')}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'directory'}
        onClick={() => setActiveTab('directory')}
        className={`touch-button px-4 ${activeTab === 'directory' ? 'bg-teal-600 text-white' : 'border border-slate-200 bg-white text-slate-700'}`}
      >
        {td(language, 'allPatients')}
      </button>
    </div>

    {activeTab === 'active' ? <div className="grid gap-5 lg:grid-cols-[.85fr_1.15fr]">
      <section className="panel">
        <h2 className="section-title">{t(language, 'activePatient')}</h2>
        {patient ? <div className="mt-4 rounded-2xl bg-teal-50 p-5">
          <div className="text-sm font-bold text-teal-700">{patient.token}</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{patient.name}</div>
          <div className="mt-2 text-sm text-slate-600">
            {patient.age} {language === 'HI' ? 'वर्ष' : 'years'} · {patient.gender} · {patient.visitType}
          </div>
          <div className="mt-1 text-sm text-slate-600">+91 {patient.phone.replace(/\D/g, '').replace(/^91/, '')}</div>
        </div> : <div className="mt-4 rounded-xl bg-slate-50 p-5 text-sm text-slate-500">{t(language, 'noActive')}</div>}
        <div className="mt-5">
          <h3 className="mb-3 text-sm font-bold text-slate-700">{t(language, 'templates')}</h3>
          <div className="grid gap-2">
            {templateKeys.map(key => <button
              key={key}
              type="button"
              onClick={() => applyTemplate(key)}
              className="touch-button justify-start border border-slate-200 bg-white px-4 text-left text-sm font-semibold hover:border-teal-300 hover:bg-teal-50"
            >
              {td(language, key)}
            </button>)}
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="mb-4 flex items-center gap-2">
          <FileText className="text-teal-600" />
          <h2 className="section-title">{t(language, 'preview')}</h2>
        </div>
        <label className="field-label">
          {td(language, 'assessment')}
          <input
            value={diagnosis}
            onChange={event => { setDiagnosis(event.target.value); setNoteSaved(false) }}
            className="field"
            placeholder={td(language, 'enterDiagnosis')}
          />
        </label>
        <label className="field-label mt-3">
          {td(language, 'clinicalNote')}
          <textarea
            value={note}
            onChange={event => { setNote(event.target.value); setNoteSaved(false) }}
            rows={6}
            className="field resize-y"
            placeholder={td(language, 'addNotes')}
          />
        </label>
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
          <pre className="whitespace-pre-wrap font-sans text-sm leading-6 text-slate-700">{textNote}</pre>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => window.print()} className="touch-button bg-teal-600 px-4 text-white">
            <Printer size={17} /> {td(language, 'printNote')}
          </button>
          <button type="button" onClick={() => navigator.clipboard.writeText(textNote)} className="touch-button border border-slate-200 bg-white px-4">
            <Copy size={17} /> {td(language, 'copyNote')}
          </button>
          <button type="button" onClick={saveNote} disabled={!patient} className="touch-button border border-teal-200 bg-teal-50 px-4 font-semibold text-teal-800 disabled:cursor-not-allowed disabled:opacity-50">
            {td(language, 'saveNote')}
          </button>
        </div>
        {noteSaved && <p role="status" className="mt-3 text-sm font-medium text-teal-700">{td(language, 'noteSaved')}</p>}
      </section>
    </div> : <section className="panel">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="section-title">{td(language, 'directoryTitle')}</h2>
          <p className="mt-1 text-sm text-slate-500">{td(language, 'directoryDescription')}</p>
        </div>
        <span className="rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-800">
          {profiles.length} · {td(language, 'all')}
        </span>
      </div>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block w-full sm:max-w-sm">
          <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            className="field pl-10"
            placeholder={td(language, 'searchPatients')}
            aria-label={td(language, 'searchPatients')}
          />
        </label>
        <div className="flex flex-wrap gap-2" aria-label={td(language, 'directoryTitle')}>
          {filterOptions.map(option => <button
            key={option.id}
            type="button"
            aria-pressed={filter === option.id}
            onClick={() => setFilter(option.id)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${filter === option.id ? 'bg-teal-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-teal-300'}`}
          >
            {option.label}
          </button>)}
        </div>
      </div>

      {profiles.length === 0 ? <div className="rounded-xl bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
        {td(language, 'noPatients')}
      </div> : <>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[900px] text-left">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">{t(language, 'name')} / {t(language, 'phone')}</th>
                <th className="px-4 py-3">{td(language, 'firstVisitDate')} / {td(language, 'duration')}</th>
                <th className="px-4 py-3">{td(language, 'totalVisits')}</th>
                <th className="px-4 py-3">{td(language, 'lastVisitDate')}</th>
                <th className="px-4 py-3">{t(language, 'status')}</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {profiles.map(profile => <tr key={profile.id} className="align-top">
                <td className="px-4 py-4">
                  <div className="font-semibold text-slate-900">{profile.name}</div>
                  <div className="mt-1 text-sm text-slate-500">{profile.phone}</div>
                </td>
                <td className="px-4 py-4">
                  <div className="text-sm font-medium text-slate-700">{formatDate(profile.firstVisitDate, language)}</div>
                  <div className="mt-1 max-w-[240px] text-xs text-slate-500">{firstVisitDuration(profile, language, today)}</div>
                </td>
                <td className="px-4 py-4 text-sm font-semibold text-slate-700">{profile.totalVisits}</td>
                <td className="px-4 py-4">
                  <div className="text-sm font-medium text-slate-700">{formatDate(profile.lastVisitDate, language)}</div>
                  <div className="mt-1 text-xs text-slate-500">{lastSeenDuration(profile, language, today)}</div>
                </td>
                <td className="px-4 py-4">
                  <PatientTypeBadge profile={profile} language={language} />
                </td>
                <td className="px-4 py-4">
                  <button type="button" onClick={() => setSelectedProfile(profile)} className="touch-button whitespace-nowrap border border-teal-200 bg-white px-3 text-sm font-semibold text-teal-700 hover:bg-teal-50">
                    <FileText size={16} /> {td(language, 'viewNotes')}
                  </button>
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <div className="space-y-3 md:hidden">
          {profiles.map(profile => <article key={profile.id} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate font-bold text-slate-900">{profile.name}</h3>
                <p className="mt-1 text-sm text-slate-500">{profile.phone}</p>
              </div>
              <PatientTypeBadge profile={profile} language={language} />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <ProfileMetric label={td(language, 'firstVisitDate')} value={formatDate(profile.firstVisitDate, language)} />
              <ProfileMetric label={td(language, 'duration')} value={firstVisitDuration(profile, language, today)} />
              <ProfileMetric label={td(language, 'totalVisits')} value={String(profile.totalVisits)} />
              <ProfileMetric label={td(language, 'lastVisitDate')} value={`${formatDate(profile.lastVisitDate, language)} · ${lastSeenDuration(profile, language, today)}`} />
            </div>
            <button type="button" onClick={() => setSelectedProfile(profile)} className="touch-button mt-4 w-full border border-teal-200 bg-white px-3 text-sm font-semibold text-teal-700 hover:bg-teal-50">
              <FileText size={16} /> {td(language, 'viewNotes')}
            </button>
          </article>)}
        </div>
      </>}
    </section>}

    {selectedProfile && <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4"
      onMouseDown={event => { if (event.target === event.currentTarget) setSelectedProfile(null) }}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="patient-history-title" className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="patient-history-title" className="text-xl font-bold text-slate-900">{selectedProfile.name}</h2>
              <PatientTypeBadge profile={selectedProfile} language={language} />
            </div>
            <p className="mt-1 text-sm text-slate-500">{selectedProfile.phone}</p>
          </div>
          <button type="button" aria-label={td(language, 'close')} onClick={() => setSelectedProfile(null)} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100">
            <X size={18} />
          </button>
        </header>
        <div className="overflow-y-auto px-5 py-4 sm:px-6">
          <h3 className="mb-3 text-sm font-bold text-slate-800">{td(language, 'visitHistory')}</h3>
          <div className="space-y-3">
            {selectedProfile.visits.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">{td(language, 'noVisitNotes')}</p>
              : [...selectedProfile.visits]
                .sort((left, right) => right.visitDate.localeCompare(left.visitDate))
                .map((visit, index) => <article key={visit.id} className="rounded-2xl border border-slate-100 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-800">{td(language, 'visit')} {selectedProfile.visits.length - index}</div>
                    <time className="text-xs text-slate-500">{formatDate(visit.visitDate, language)} · {visit.token}</time>
                  </div>
                  <p className="mt-3 text-sm font-semibold text-teal-800">{visit.diagnosis || td(language, 'noDiagnosis')}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">{visit.notes || td(language, 'noVisitNotes')}</p>
                </article>)}
          </div>
          <h3 className="mb-3 mt-6 text-sm font-bold text-slate-800">{td(language, 'diagnosisTemplates')}</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {templateKeys.map(key => <article key={key} className="rounded-2xl bg-teal-50/70 p-4">
              <h4 className="text-sm font-bold text-teal-900">{td(language, key)}</h4>
              <p className="mt-2 text-xs leading-5 text-slate-600">{td(language, `${key}Note`)}</p>
            </article>)}
          </div>
        </div>
      </section>
    </div>}
  </div>
}

function PatientTypeBadge({ profile, language }: { profile: PatientProfile; language: Language }) {
  const isNew = profile.patientType === 'New'
  return <span className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${isNew ? 'bg-teal-100 text-teal-800' : 'bg-amber-100 text-amber-800'}`}>
    {td(language, isNew ? 'new' : 'returning')}
  </span>
}

function ProfileMetric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0">
    <div className="text-xs font-medium text-slate-500">{label}</div>
    <div className="mt-1 break-words text-sm font-semibold text-slate-800">{value}</div>
  </div>
}
