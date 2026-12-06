-- Interview calendar: slots the guide opens, and who took each one.
-- Run once in the Supabase SQL editor. Safe to run again.

create table if not exists public.interview_slots (
  id uuid primary key default gen_random_uuid(),
  landing_id text not null references public.landings(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  booked_by uuid,                 -- the account that took the slot (null = free)
  registration_id uuid,           -- the registration that holds it
  booked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (landing_id, starts_at)
);

create index if not exists interview_slots_landing_idx on public.interview_slots (landing_id, starts_at);
create index if not exists interview_slots_registration_idx on public.interview_slots (registration_id);

-- Only the server (service role) reads and writes this table.
alter table public.interview_slots enable row level security;
