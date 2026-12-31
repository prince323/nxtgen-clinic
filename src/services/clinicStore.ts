import type {
  ClinicState,
  Gender,
  LabReport,
  Patient,
  PatientProfile,
  PatientType,
  PatientVisit,
} from '../types'

const KEY = 'clinicflow-state-v1'
const today = new Date()
const iso = (minutesAgo: number) => new Date(today.getTime() - minutesAgo * 60000).toISOString()
const isoDate = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10)

const seedPatients: Patient[] = [
  { id: 'p1', token: 'T-101', name: 'Aarav Kumar', phone: '9876543210', age: 28, gender: 'Male', visitType: 'Consultation', status: 'Done', createdAt: iso(95) },
  { id: 'p2', token: 'T-102', name: 'Priya Singh', phone: '9876543211', age: 34, gender: 'Female', visitType: 'Consultation', status: 'Serving', createdAt: iso(80) },
  { id: 'p3', token: 'T-103', name: 'Rahul Verma', phone: '9876543212', age: 42, gender: 'Male', visitType: 'Follow-up', status: 'Waiting', createdAt: iso(65) },
  { id: 'p4', token: 'T-104', name: 'Ananya Das', phone: '9876543213', age: 25, gender: 'Female', visitType: 'Lab Test', status: 'Waiting', createdAt: iso(52) },
  { id: 'p5', token: 'T-105', name: 'Vikram Patel', phone: '9876543214', age: 51, gender: 'Male', visitType: 'Consultation', status: 'Waiting', createdAt: iso(41) },
  { id: 'p6', token: 'T-106', name: 'Meera Joshi', phone: '9876543215', age: 30, gender: 'Female', visitType: 'Follow-up', status: 'Waiting', createdAt: iso(30) },
  { id: 'p7', token: 'T-107', name: 'Imran Khan', phone: '9876543216', age: 37, gender: 'Male', visitType: 'Consultation', status: 'Waiting', createdAt: iso(18) },
  { id: 'p8', token: 'T-108', name: 'Kavya Rao', phone: '9876543217', age: 19, gender: 'Female', visitType: 'Lab Test', status: 'Waiting', createdAt: iso(8) },
]

const seedNotes = [
  { diagnosis: 'Viral fever', notes: 'Fever and body aches reported. Rest, fluids, and symptom monitoring advised.' },
  { diagnosis: 'Routine consultation', notes: 'General health reviewed. No urgent concerns reported.' },
  { diagnosis: 'Cold and cough', notes: 'Mild upper respiratory symptoms reported. Supportive care and follow-up discussed.' },
  { diagnosis: 'Follow-up', notes: 'Symptoms and response to the previous plan reviewed.' },
]

function createSeedProfile(patient: Patient, visitDaysAgo: number[]): PatientProfile {
  const visits = visitDaysAgo.map((daysAgo, index): PatientVisit => {
    const note = seedNotes[index % seedNotes.length]
    const isCurrentVisit = daysAgo === 0 && !visitDaysAgo.slice(0, index).includes(0)
    return {
      id: isCurrentVisit ? `visit-${patient.id}` : `history-${patient.id}-${index}`,
      ...(isCurrentVisit ? { patientId: patient.id } : {}),
      token: isCurrentVisit ? patient.token : `H-${patient.token.slice(2)}-${index + 1}`,
      visitDate: isoDate(daysAgo),
      diagnosis: note.diagnosis,
      notes: note.notes,
    }
  })
  return profileFromVisits(patient, visits)
}

function profileFromVisits(
  patient: Pick<Patient, 'id' | 'name' | 'phone' | 'age' | 'gender'>,
  visits: PatientVisit[],
  previousTotal = visits.length,
): PatientProfile {
  const normalizedPhone = normalizePhoneDigits(patient.phone)
  const sortedVisits = [...visits].sort((left, right) => right.visitDate.localeCompare(left.visitDate))
  const visitDates = sortedVisits.map(visit => visit.visitDate).sort()
  const firstVisitDate = visitDates[0] ?? isoDate(0)
  const lastVisitDate = visitDates[visitDates.length - 1] ?? isoDate(0)
  const totalVisits = Math.max(sortedVisits.length, previousTotal)
  return {
    id: normalizedPhone ? `patient-${normalizedPhone}` : `patient-${patient.id}`,
    normalizedPhone,
    phone: normalizedPhone ? `+91${normalizedPhone}` : patient.phone,
    name: patient.name,
    age: patient.age,
    gender: patient.gender,
    firstVisitDate,
    lastVisitDate,
    totalVisits,
    patientType: getPatientType(totalVisits),
    visits: sortedVisits,
  }
}

function getPatientType(totalVisits: number): PatientType {
  return totalVisits >= 2 ? 'Returning' : 'New'
}

function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  const localNumber = digits.length === 12 && digits.startsWith('91')
    ? digits.slice(2)
    : digits.length === 11 && digits.startsWith('0')
      ? digits.slice(1)
      : digits
  return /^[6-9]\d{9}$/.test(localNumber) ? localNumber : ''
}

const seedProfiles: PatientProfile[] = [
  createSeedProfile(seedPatients[0], [120, 90, 45, 0]),
  createSeedProfile(seedPatients[1], [0]),
  createSeedProfile(seedPatients[2], [12, 0]),
  createSeedProfile(seedPatients[3], [45, 18, 0]),
  createSeedProfile(seedPatients[4], [120, 60, 0]),
  createSeedProfile(seedPatients[5], [1, 0]),
  createSeedProfile(seedPatients[6], [0]),
  createSeedProfile(seedPatients[7], [0]),
  profileFromVisits(
    { id: 'p9', name: 'Sana Malik', phone: '9876543218', age: 31, gender: 'Female' },
    [{
      id: 'history-p9-0',
      token: 'H-109-1',
      visitDate: isoDate(1),
      diagnosis: 'Routine consultation',
      notes: 'First consultation recorded. Follow-up if symptoms develop.',
    }],
  ),
]

const seed: ClinicState = {
  clinicName: "Dr. Sharma's Clinic",
  nextToken: 109,
  activePatientId: 'p2',
  patients: seedPatients,
  patientProfiles: seedProfiles,
  reports: [
    { id: 'r1', token: 'R-501', name: 'Aarav Kumar', phone: '9876543210', testName: 'Complete Blood Count (CBC)', status: 'Ready', dobPin: '1205', fileName: 'aarav-cbc-demo.pdf', createdAt: iso(180) },
    { id: 'r2', token: 'R-502', name: 'Priya Singh', phone: '9876543211', testName: 'Thyroid Profile', status: 'Pending', dobPin: '0811', fileName: '', createdAt: iso(35) },
  ],
}

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

function isSeedQueue(patients: Patient[]): boolean {
  return seedPatients.every((sample, index) => {
    const patient = patients[index]
    return patient?.id === sample.id
      && patient.token === sample.token
      && normalizePhoneDigits(patient.phone) === normalizePhoneDigits(sample.phone)
  })
}

function queueVisit(patient: Patient): PatientVisit {
  return {
    id: `visit-${patient.id}`,
    patientId: patient.id,
    token: patient.token,
    visitDate: patient.createdAt.slice(0, 10),
    diagnosis: '',
    notes: '',
  }
}

function mergeVisits(existing: PatientVisit[], additions: PatientVisit[]): PatientVisit[] {
  const merged = new Map<string, PatientVisit>()
  for (const visit of [...existing, ...additions]) {
    const identity = visit.patientId ? `patient:${visit.patientId}` : `visit:${visit.id}`
    const previous = merged.get(identity)
    merged.set(identity, previous
      ? {
        ...previous,
        ...visit,
        diagnosis: visit.diagnosis || previous.diagnosis,
        notes: visit.notes || previous.notes,
      }
      : visit)
  }
  return [...merged.values()]
}

function syncPatientProfiles(state: ClinicState): ClinicState {
  const sourceProfiles = Array.isArray(state.patientProfiles)
    ? state.patientProfiles
    : isSeedQueue(state.patients) ? seedProfiles : []
  const profilesByPhone = new Map<string, PatientProfile>()
  const profilesWithoutPhone: PatientProfile[] = []

  for (const storedProfile of sourceProfiles) {
    const normalizedPhone = normalizePhoneDigits(storedProfile.phone)
    const visits = Array.isArray(storedProfile.visits) ? storedProfile.visits : []
    const canonical = profileFromVisits(
      storedProfile,
      visits,
      storedProfile.totalVisits || visits.length,
    )
    if (!normalizedPhone) {
      profilesWithoutPhone.push(canonical)
      continue
    }
    const existing = profilesByPhone.get(normalizedPhone)
    if (existing) {
      const visits = mergeVisits(existing.visits, canonical.visits)
      profilesByPhone.set(normalizedPhone, profileFromVisits(
        canonical,
        visits,
        Math.max(existing.totalVisits, canonical.totalVisits, visits.length),
      ))
    } else {
      profilesByPhone.set(normalizedPhone, canonical)
    }
  }

  for (const patient of state.patients) {
    const normalizedPhone = normalizePhoneDigits(patient.phone)
    if (!normalizedPhone) {
      const existing = profilesWithoutPhone.find(profile =>
        profile.visits.some(visit => visit.patientId === patient.id))
      if (!existing) profilesWithoutPhone.push(profileFromVisits(patient, [queueVisit(patient)]))
      continue
    }
    const existing = profilesByPhone.get(normalizedPhone)
    const visits = mergeVisits(existing?.visits ?? [], [queueVisit(patient)])
    profilesByPhone.set(normalizedPhone, profileFromVisits(
      patient,
      visits,
      existing?.totalVisits ?? visits.length,
    ))
  }

  return {
    ...state,
    patientProfiles: [...profilesByPhone.values(), ...profilesWithoutPhone]
      .sort((left, right) => right.lastVisitDate.localeCompare(left.lastVisitDate)),
  }
}

const clinicStore = {
  get(): ClinicState {
    try {
      const raw = localStorage.getItem(KEY)
      if (raw) {
        const stored = JSON.parse(raw) as ClinicState
        const patientProfiles = Array.isArray(stored.patientProfiles)
          ? stored.patientProfiles
          : isSeedQueue(stored.patients) ? seedProfiles : []
        return syncPatientProfiles({ ...stored, patientProfiles })
      }
    } catch {
      // Invalid local data falls back to the demo seed.
    }
    localStorage.setItem(KEY, JSON.stringify(seed))
    return clone(seed)
  },
  save(state: ClinicState) {
    localStorage.setItem(KEY, JSON.stringify(syncPatientProfiles(state)))
  },
  reset() {
    localStorage.setItem(KEY, JSON.stringify(seed))
    return clone(seed)
  },
  syncPatientProfiles,
  addPatient(state: ClinicState, input: Omit<Patient, 'id' | 'token' | 'status' | 'createdAt'>): ClinicState {
    const patient: Patient = {
      ...input,
      id: crypto.randomUUID(),
      token: `T-${state.nextToken}`,
      status: 'Waiting',
      createdAt: new Date().toISOString(),
    }
    return syncPatientProfiles({
      ...state,
      nextToken: state.nextToken + 1,
      patients: [...state.patients, patient],
    })
  },
  saveConsultationNote(
    state: ClinicState,
    patientId: string,
    diagnosis: string,
    notes: string,
  ): ClinicState {
    const patient = state.patients.find(item => item.id === patientId)
    if (!patient) return state
    const normalizedPhone = normalizePhoneDigits(patient.phone)
    return {
      ...state,
      patientProfiles: state.patientProfiles.map(profile => profile.normalizedPhone === normalizedPhone
        ? {
          ...profile,
          visits: profile.visits.map(visit => visit.patientId === patient.id
            ? { ...visit, diagnosis: diagnosis.trim(), notes: notes.trim() }
            : visit),
        }
        : profile),
    }
  },
  addReport(state: ClinicState, input: Omit<LabReport, 'id' | 'token' | 'createdAt'>): ClinicState {
    const report: LabReport = {
      ...input,
      id: crypto.randomUUID(),
      token: `R-${501 + state.reports.length}`,
      createdAt: new Date().toISOString(),
    }
    return { ...state, reports: [report, ...state.reports] }
  },
}

export { clinicStore }
