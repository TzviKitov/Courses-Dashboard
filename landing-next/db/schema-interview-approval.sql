-- Interview approval, the guide's interview questions, and what is filled in during an interview.
-- Run once in the Supabase SQL editor, after schema-interviews.sql. Safe to run again.

-- Times booked before approval existed were already final, so they start out approved.
-- Only on the first run, so running again never approves new ones.
do $$ begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'interview_slots' and column_name = 'approved_at') then
    alter table public.interview_slots add column approved_at timestamptz;
    update public.interview_slots set approved_at = now() where registration_id is not null;
  end if;
end $$;
alter table public.interview_slots add column if not exists approved_by uuid;

-- One row per registrant: "no time suits me", and the answers the guide typed in the interview.
create table if not exists public.interview_records (
  registration_id uuid primary key references public.registrations(id) on delete cascade,
  landing_id text not null references public.landings(id) on delete cascade,
  unavailable boolean not null default false,
  unavailable_note text,
  answers jsonb not null default '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
create index if not exists interview_records_landing_idx on public.interview_records (landing_id);

-- The questions are not in landings.form because that is sent to the public page.
create table if not exists public.interview_settings (
  landing_id text primary key references public.landings(id) on delete cascade,
  questions jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- Only the server (service role) reads and writes these tables.
alter table public.interview_records enable row level security;
alter table public.interview_settings enable row level security;
