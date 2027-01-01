import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { LogOut, LockKeyhole } from 'lucide-react'
import { isSupabaseConfigured, supabase, supabaseConfigError } from '../lib/supabase'

const DEMO_SESSION_KEY = 'clinicflow-local-demo-session'

export default function StaffGuard({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [demoMode, setDemoMode] = useState(
    () => sessionStorage.getItem(DEMO_SESSION_KEY) === 'enabled',
  )

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession)
        setLoading(false)
      }
    })
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) setError(sessionError.message)
      setSession(data.session)
      setLoading(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setError('')
    setSubmitting(true)
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
    if (signInError) setError(signInError.message)
    setSubmitting(false)
  }

  async function signOut() {
    if (!supabase) return
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) setError(signOutError.message)
  }

  function enterDemoMode() {
    sessionStorage.setItem(DEMO_SESSION_KEY, 'enabled')
    setDemoMode(true)
  }

  function exitDemoMode() {
    sessionStorage.removeItem(DEMO_SESSION_KEY)
    setDemoMode(false)
  }

  if (loading) {
    return <div className="panel mx-auto max-w-md text-center text-sm text-slate-500" role="status">Checking staff session…</div>
  }

  const isDemoSession = demoMode && !isSupabaseConfigured

  if (!session && !isDemoSession) {
    return <section className="panel mx-auto max-w-md" aria-labelledby="staff-login-title">
      <div className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-teal-50 text-teal-700"><LockKeyhole size={23} /></div>
      <p className="eyebrow">STAFF ACCESS</p>
      <h1 id="staff-login-title" className="page-title mt-1 text-3xl">Sign in</h1>
      <p className="mt-2 text-sm text-slate-500">Use your clinic staff account to continue.</p>
      {!isSupabaseConfigured ? <div className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
        <p role={supabaseConfigError ? 'alert' : undefined}>
          {supabaseConfigError ?? 'Supabase is not configured, so staff sign-in is unavailable.'}
          {' '}You can still explore the app with local demo data.
        </p>
        <p className="mt-2">Demo mode has no account protection. Do not use it with real patient data.</p>
        <button className="touch-button mt-4 w-full bg-teal-700 font-semibold text-white hover:bg-teal-800" type="button" onClick={enterDemoMode}>
          Continue in local demo mode
        </button>
      </div> : <form className="mt-6 space-y-4" onSubmit={signIn}>
        <label className="field-label">Email
          <input className="field" type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} />
        </label>
        <label className="field-label">Password
          <input className="field" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} />
        </label>
        {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
        <button className="touch-button w-full bg-teal-700 font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={submitting}>
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>}
      {error && !isSupabaseConfigured && <p className="mt-4 text-sm text-rose-700" role="alert">{error}</p>}
    </section>
  }

  return <>
    <div className="mb-4 flex items-center justify-end gap-3 text-sm text-slate-500">
      {isDemoSession
        ? <span className="mr-auto rounded-lg bg-amber-50 px-3 py-2 text-amber-900">Local demo mode — no account protection</span>
        : <span>{session?.user.email}</span>}
      <button className="touch-button border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50" type="button" onClick={isDemoSession ? exitDemoMode : signOut}>
        <LogOut size={16} /> {isDemoSession ? 'Exit demo' : 'Sign out'}
      </button>
    </div>
    {children}
  </>
}
