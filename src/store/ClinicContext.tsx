import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { ClinicState, Language, Patient } from '../types'
import { clinicStore } from '../services/clinicStore'
interface ClinicContextValue { state: ClinicState; language: Language; setLanguage:(v:Language)=>void; update:(fn:(s:ClinicState)=>ClinicState)=>void; callNext:()=>void; mark:(id:string,status:Patient['status'])=>void }
const Context = createContext<ClinicContextValue | null>(null)
export function ClinicProvider({children}:{children:ReactNode}) {
  const [state,setState] = useState<ClinicState>(()=>clinicStore.get())
  const [language,setLanguage] = useState<Language>('EN')
  useEffect(()=>clinicStore.save(state),[state])
  const update = (fn:(s:ClinicState)=>ClinicState)=>setState(s=>clinicStore.syncPatientProfiles(fn(s)))
  const callNext = () => update(s => {
    const next = s.patients.find(p=>p.status==='Waiting')
    if (!next) return s
    return {...s,activePatientId:next.id,patients:s.patients.map(p=>p.id===s.activePatientId?{...p,status:'Done'}:p.id===next.id?{...p,status:'Serving'}:p)}
  })
  const mark = (id:string,status:Patient['status'])=>update(s=>({...s,patients:s.patients.map(p=>p.id===id?{...p,status}:p),activePatientId:s.activePatientId===id&&status!=='Serving'?null:s.activePatientId}))
  const value=useMemo(()=>({state,language,setLanguage,update,callNext,mark}),[state,language])
  return <Context.Provider value={value}>{children}</Context.Provider>
}
export const useClinic=()=>{const value=useContext(Context);if(!value)throw new Error('useClinic must be inside ClinicProvider');return value}