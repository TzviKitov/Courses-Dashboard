-- =====================================================================
-- Batch 1 (December 2026): run once in the Supabase SQL Editor. Idempotent.
--
-- 1) New sector "דתי" (religious) for gallery filtering.
--    Until this is applied, a course with this sector is still created and shows the
--    sector on its page; only the gallery filter by sector does not find it.
-- =====================================================================

alter type public.sector_kind add value if not exists 'religious';
