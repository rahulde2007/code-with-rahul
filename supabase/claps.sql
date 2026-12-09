-- Supabase Schema for Blog Post Claps
-- Run this in your Supabase Dashboard -> SQL Editor
-- Safe to run on existing databases: preserves all existing post_claps and post_clap_visitors rows.

CREATE TABLE IF NOT EXISTS public.post_claps (
  post_slug TEXT PRIMARY KEY,
  clap_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.post_clap_visitors (
  post_slug TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (post_slug, visitor_id)
);

-- Enable Row Level Security (RLS) on both tables with no public policies
-- (Access is handled securely via serverless functions using service_role key)
ALTER TABLE public.post_claps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_clap_visitors ENABLE ROW LEVEL SECURITY;

DROP FUNCTION IF EXISTS public.increment_clap(TEXT, TEXT);

-- Atomic RPC function to increment claps safely without race conditions
CREATE OR REPLACE FUNCTION public.increment_clap(
  slug_input TEXT,
  visitor_hash_input TEXT,
  legacy_visitor_id_input TEXT DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inserted INT := 0;
  v_new_count INT := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(slug_input || ':' || visitor_hash_input));

  -- 1. Already clapped under canonical hashed visitor_id
  IF EXISTS (
    SELECT 1 FROM public.post_clap_visitors
    WHERE post_slug = slug_input AND visitor_id = visitor_hash_input
  ) THEN
    SELECT COALESCE(clap_count, 0) INTO v_new_count
    FROM public.post_claps
    WHERE post_slug = slug_input;

    RETURN json_build_object('success', true, 'alreadyClapped', true, 'clap_count', COALESCE(v_new_count, 0));
  END IF;

  -- 2. Legacy compatibility: if raw visitor_id already exists, backfill hash without incrementing
  IF legacy_visitor_id_input IS NOT NULL
     AND legacy_visitor_id_input <> ''
     AND EXISTS (
       SELECT 1 FROM public.post_clap_visitors
       WHERE post_slug = slug_input AND visitor_id = legacy_visitor_id_input
     ) THEN
    INSERT INTO public.post_clap_visitors (post_slug, visitor_id)
    VALUES (slug_input, visitor_hash_input)
    ON CONFLICT (post_slug, visitor_id) DO NOTHING;

    SELECT COALESCE(clap_count, 0) INTO v_new_count
    FROM public.post_claps
    WHERE post_slug = slug_input;

    RETURN json_build_object('success', true, 'alreadyClapped', true, 'clap_count', COALESCE(v_new_count, 0));
  END IF;

  -- 3. New clap: record hash and increment clap_count in post_claps atomically
  INSERT INTO public.post_clap_visitors (post_slug, visitor_id)
  VALUES (slug_input, visitor_hash_input)
  ON CONFLICT (post_slug, visitor_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  IF v_inserted > 0 THEN
    INSERT INTO public.post_claps (post_slug, clap_count)
    VALUES (slug_input, 1)
    ON CONFLICT (post_slug)
    DO UPDATE SET clap_count = public.post_claps.clap_count + 1
    RETURNING clap_count INTO v_new_count;

    RETURN json_build_object('success', true, 'alreadyClapped', false, 'clap_count', v_new_count);
  ELSE
    SELECT COALESCE(clap_count, 0) INTO v_new_count
    FROM public.post_claps
    WHERE post_slug = slug_input;

    RETURN json_build_object('success', true, 'alreadyClapped', true, 'clap_count', COALESCE(v_new_count, 0));
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_clap(TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.increment_clap(TEXT, TEXT, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.increment_clap(TEXT, TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.increment_clap(TEXT, TEXT, TEXT) TO service_role;
