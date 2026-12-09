-- Supabase SQL Function for Atomic Blog Post Likes
-- Run this in your Supabase Project's SQL Editor (Dashboard -> SQL Editor -> New Query)
-- Safe to run on existing databases: preserves all existing post_likes and post_like_visitors rows.

CREATE TABLE IF NOT EXISTS public.post_likes (
  post_slug TEXT PRIMARY KEY,
  like_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.post_like_visitors (
  post_slug TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (post_slug, visitor_id)
);

ALTER TABLE public.post_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_like_visitors ENABLE ROW LEVEL SECURITY;

DROP FUNCTION IF EXISTS public.increment_like(TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.increment_like(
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

  -- 1. Already liked under canonical hashed visitor_id
  IF EXISTS (
    SELECT 1 FROM public.post_like_visitors
    WHERE post_slug = slug_input AND visitor_id = visitor_hash_input
  ) THEN
    SELECT COALESCE(like_count, 0) INTO v_new_count
    FROM public.post_likes
    WHERE post_slug = slug_input;

    RETURN json_build_object('success', true, 'alreadyLiked', true, 'like_count', COALESCE(v_new_count, 0));
  END IF;

  -- 2. Legacy compatibility: if raw visitor_id already exists, backfill hash without incrementing
  IF legacy_visitor_id_input IS NOT NULL
     AND legacy_visitor_id_input <> ''
     AND EXISTS (
       SELECT 1 FROM public.post_like_visitors
       WHERE post_slug = slug_input AND visitor_id = legacy_visitor_id_input
     ) THEN
    INSERT INTO public.post_like_visitors (post_slug, visitor_id)
    VALUES (slug_input, visitor_hash_input)
    ON CONFLICT (post_slug, visitor_id) DO NOTHING;

    SELECT COALESCE(like_count, 0) INTO v_new_count
    FROM public.post_likes
    WHERE post_slug = slug_input;

    RETURN json_build_object('success', true, 'alreadyLiked', true, 'like_count', COALESCE(v_new_count, 0));
  END IF;

  -- 3. Brand new like: record hash and increment post_likes atomically
  INSERT INTO public.post_like_visitors (post_slug, visitor_id)
  VALUES (slug_input, visitor_hash_input)
  ON CONFLICT (post_slug, visitor_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  IF v_inserted > 0 THEN
    INSERT INTO public.post_likes (post_slug, like_count)
    VALUES (slug_input, 1)
    ON CONFLICT (post_slug)
    DO UPDATE SET like_count = public.post_likes.like_count + 1
    RETURNING like_count INTO v_new_count;

    RETURN json_build_object('success', true, 'alreadyLiked', false, 'like_count', v_new_count);
  ELSE
    SELECT COALESCE(like_count, 0) INTO v_new_count
    FROM public.post_likes
    WHERE post_slug = slug_input;

    RETURN json_build_object('success', true, 'alreadyLiked', true, 'like_count', COALESCE(v_new_count, 0));
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_like(TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.increment_like(TEXT, TEXT, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.increment_like(TEXT, TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.increment_like(TEXT, TEXT, TEXT) TO service_role;
