-- Deleted activities are kept for 30 days so they can be restored.
-- Run once in the Supabase SQL editor. Safe to run again.

create table if not exists public.deleted_landings (
  id text primary key,                       -- the landing id (restored under the same id)
  title text,
  owner_id uuid,
  deleted_by uuid,
  deleted_at timestamptz not null default now(),
  snapshot jsonb not null                    -- { landing: {...}, tables: { registrations: [...], ... } }
);

create index if not exists deleted_landings_deleted_at_idx on public.deleted_landings (deleted_at);
create index if not exists deleted_landings_owner_idx on public.deleted_landings (owner_id);

-- Only the server (service role) touches this table.
alter table public.deleted_landings enable row level security;
