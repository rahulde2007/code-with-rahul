-- Manual Migration: Reset Website Visitor Counter to Zero
-- Run this in Supabase Dashboard -> SQL Editor when you are ready to reset the counter.
--
-- What this does:
-- 1. Runs inside a single transaction (BEGIN ... COMMIT) so it is all-or-nothing.
-- 2. Deletes all recorded visitor hashes from public.site_visitors (without dropping the table).
-- 3. Resets public.site_stats.visitor_count to 0 for id = 1 (preserving the row).
-- 4. Leaves public.record_site_visit(TEXT, TEXT), RLS, permissions, and all unrelated tables intact.
-- 5. Next genuinely new visitor will increment visitor_count from 0 to 1.

BEGIN;

DELETE FROM public.site_visitors;

INSERT INTO public.site_stats (id, visitor_count)
VALUES (1, 0)
ON CONFLICT (id)
DO UPDATE SET visitor_count = 0;

COMMIT;
