-- Acceptance, completion and follow-up filled inside the site, by several guides together.
-- Run once in the Supabase SQL editor, after schema-followups.sql. Safe to run again.

alter table public.registrations add column if not exists followup_outcomes text[];
alter table public.registrations add column if not exists followup_updated_by uuid;
alter table public.registrations add column if not exists followup_updated_at timestamptz;

alter table public.landing_followups add column if not exists suppliers jsonb not null default '[]'::jsonb;

-- Who is looking at what right now, so two guides see each other. Rows are short lived.
create table if not exists public.followup_presence (
  landing_id text not null references public.landings(id) on delete cascade,
  user_id uuid not null,
  name text not null default '',
  target text not null default '',
  seen_at timestamptz not null default now(),
  primary key (landing_id, user_id)
);

-- Only the server (service role) reads and writes this table.
alter table public.followup_presence enable row level security;

-- The guides' own questions for completion and follow-up. registration_id is empty for a
-- question everyone gets, and set for a question about one person only.
create table if not exists public.followup_questions (
  landing_id text not null references public.landings(id) on delete cascade,
  id text not null,
  stage text not null check (stage in ('finish', 'follow')),
  registration_id uuid references public.registrations(id) on delete cascade,
  label text not null,
  type text not null check (type in ('text', 'single', 'multi')),
  options jsonb not null default '[]'::jsonb,
  removed_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  primary key (landing_id, id)
);

-- One row per person and question, so two guides never overwrite each other's answers.
create table if not exists public.followup_answers (
  registration_id uuid not null references public.registrations(id) on delete cascade,
  question_id text not null,
  landing_id text not null references public.landings(id) on delete cascade,
  value text not null default '',
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (registration_id, question_id)
);

alter table public.followup_questions enable row level security;
alter table public.followup_answers enable row level security;
