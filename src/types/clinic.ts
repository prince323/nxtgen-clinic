export type VisitType = 'Consultation' | 'Follow-up' | 'Lab Test'
export type PatientStatus = 'Waiting' | 'Serving' | 'Done' | 'Skipped'
export type Gender = 'Male' | 'Female' | 'Other'
export type PatientType = 'New' | 'Returning'

export interface Patient {
  id: string
  token: string
  name: string
  phone: string
  age: number
  gender: Gender
  visitType: VisitType
  status: PatientStatus
  createdAt: string
  tokenSmsSentAt?: string
  tokenSmsStatus?: 'sending' | 'sms-sent' | 'mock-sent' | 'failed'
  tokenSmsError?: string
}

export interface PatientVisit {
  id: string
  patientId?: string
  token: string
  visitDate: string
  diagnosis: string
  notes: string
}

export interface PatientProfile {
  id: string
  normalizedPhone: string
  phone: string
  name: string
  age: number
  gender: Gender
  firstVisitDate: string
  lastVisitDate: string
  totalVisits: number
  patientType: PatientType
  visits: PatientVisit[]
}

export interface LabReport {
  id: string
  token: string
  name: string
  phone: string
  testName: string
  status: 'Pending' | 'Ready'
  dobPin: string
  fileName: string
  createdAt: string
  whatsappSentAt?: string
  whatsappDeliveryStatus?: 'sending' | 'auto-sent' | 'mock-sent' | 'failed'
  whatsappError?: string
}

export interface ClinicState {
  clinicName: string
  patients: Patient[]
  patientProfiles: PatientProfile[]
  reports: LabReport[]
  nextToken: number
  activePatientId: string | null
}

export type Language = 'EN' | 'HI'
