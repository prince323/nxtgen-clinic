import { useEffect, useRef } from 'react'
import type { Patient } from '../types'

type ThermalTokenSlipProps = {
  patient: Patient
  clinicName: string
  queuePosition: number
  trackUrl: string
  onClose: () => void
}

export default function ThermalTokenSlip({ patient, clinicName, queuePosition, trackUrl, onClose }: ThermalTokenSlipProps) {
  const autoPrintRequested = useRef(false)
  const createdAt = new Date(patient.createdAt).toLocaleString()

  useEffect(() => {
    document.body.classList.add('printing-thermal-slip')
    const timer = window.setTimeout(() => {
      if (autoPrintRequested.current) return
      autoPrintRequested.current = true
      window.print()
    }, 350)

    return () => {
      window.clearTimeout(timer)
      document.body.classList.remove('printing-thermal-slip')
    }
  }, [])

  return <div className="thermal-print-overlay fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="thermal-slip-title">
    <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
      <div className="thermal-screen-actions mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 id="thermal-slip-title" className="font-bold text-slate-900">Token slip ready</h2>
          <p className="text-sm text-slate-500">Print on 58mm thermal paper.</p>
        </div>
        <button className="touch-button border border-slate-200 bg-white font-semibold text-slate-700" type="button" onClick={onClose}>Done</button>
      </div>
      <article className="thermal-slip" aria-label={`Token slip ${patient.token}`}>
        <img
          src="/nxtgen-clinic-solutions.png"
          alt="NXTgen clinic solutions"
          className="mb-2 h-[28mm] w-full object-cover"
          style={{ objectPosition: 'center 44%' }}
        />
        <div className="thermal-clinic-name">{clinicName}</div>
        <div className="thermal-divider" />
        <div className="thermal-token-label">QUEUE TOKEN</div>
        <div className="thermal-token-number">{patient.token}</div>
        <div className="thermal-divider" />
        <div className="thermal-detail"><span>Patient</span><strong>{patient.name}</strong></div>
        <div className="thermal-detail"><span>Visit</span><strong>{patient.visitType}</strong></div>
        <div className="thermal-detail"><span>Queue position</span><strong>#{queuePosition}</strong></div>
        <div className="thermal-detail"><span>Issued</span><strong>{createdAt}</strong></div>
        <div className="thermal-divider" />
        <div className="thermal-track-label">Track your queue</div>
        <div className="thermal-track-url">{trackUrl}</div>
        <div className="thermal-thanks">Please keep this slip until your visit.</div>
      </article>
      <div className="thermal-screen-actions mt-4 flex gap-2">
        <button className="touch-button flex-1 bg-teal-700 font-semibold text-white hover:bg-teal-800" type="button" onClick={() => window.print()}>Print slip</button>
        <button className="touch-button border border-slate-200 bg-white font-semibold text-slate-700" type="button" onClick={onClose}>Close</button>
      </div>
    </div>
  </div>
}
