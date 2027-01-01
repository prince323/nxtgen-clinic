import { createClient } from '@supabase/supabase-js'

/**
 * Supabase schema reference (run in the Supabase SQL editor).
 * Enable Row Level Security and add policies appropriate to your deployment
 * before storing real patient data. Staff authorization must be enforced by RLS,
 * not only by this client-side route guard.
 *
 * create table public.clinics (
 *   id uuid primary key default gen_random_uuid(),
 *   name text not null,
 *   created_at timestamptz not null default now()
 * );
 *
 * create table public.patients_queue (
 *   id uuid primary key default gen_random_uuid(),
 *   clinic_id uuid not null references public.clinics(id) on delete cascade,
 *   token text not null,
 *   patient_name text not null,
 *   phone text not null default '',
 *   age smallint,
 *   gender text check (gender in ('Male', 'Female', 'Other')),
 *   visit_type text not null check (visit_type in ('Consultation', 'Follow-up', 'Lab Test')),
 *   status text not null default 'Waiting'
 *     check (status in ('Waiting', 'Serving', 'Done', 'Skipped')),
 *   created_at timestamptz not null default now(),
 *   unique (clinic_id, token)
 * );
 *
 * create table public.lab_reports (
 *   id uuid primary key default gen_random_uuid(),
 *   clinic_id uuid not null references public.clinics(id) on delete cascade,
 *   patient_queue_id uuid references public.patients_queue(id) on delete set null,
 *   patient_name text not null,
 *   phone text not null default '',
 *   test_name text not null,
 *   status text not null default 'Pending' check (status in ('Pending', 'Ready')),
 *   file_path text,
 *   created_at timestamptz not null default now()
 * );
 */

function normalizeSupabaseUrl(value: string | undefined): string {
  const trimmed = value?.trim() ?? ''
  const markdownLink = /^\[(https?:\/\/[^\]]+)\]\((https?:\/\/[^)]+)\)$/.exec(trimmed)
  if (markdownLink && markdownLink[1] === markdownLink[2]) return markdownLink[2]
  return trimmed.replace(/\)+$/, '')
}

const supabaseUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL)
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''

function getSupabaseConfigError(url: string, anonKey: string): string | null {
  if (!url && !anonKey) return null
  if (!url || !anonKey) {
    return 'Set both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable staff sign-in.'
  }

  try {
    const parsedUrl = new URL(url)
    if ((parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') || !parsedUrl.hostname) {
      return 'VITE_SUPABASE_URL must be a valid HTTP or HTTPS URL.'
    }
  } catch {
    return 'VITE_SUPABASE_URL must be a valid HTTP or HTTPS URL.'
  }

  return null
}

export const supabaseConfigError = getSupabaseConfigError(supabaseUrl, supabaseAnonKey)
export const isSupabaseConfigured = supabaseConfigError === null && Boolean(supabaseUrl && supabaseAnonKey)

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null
