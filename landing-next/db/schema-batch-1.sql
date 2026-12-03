-- =====================================================================
-- Batch 1 (December 2026): run once in the Supabase SQL Editor. Idempotent.
--
-- 1) New sector "דתי" (religious) for gallery filtering.
--    Until this is applied, a course with this sector is still created and shows the
--    sector on its page; only the gallery filter by sector does not find it.
-- 2) registrations.answers: answers to the extra registration questions a guide adds.
--    Until this is applied, the answers are saved as readable text in registrations.notes.
-- =====================================================================

alter type public.sector_kind add value if not exists 'religious';

alter table public.registrations
  add column if not exists answers jsonb;
