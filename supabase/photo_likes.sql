-- Supabase Schema for Gallery Photo Likes
-- Run this in your Supabase Dashboard -> SQL Editor
-- Safe to run on existing databases: preserves all existing photo_likes and photo_like_visitors rows.

CREATE TABLE IF NOT EXISTS public.photo_likes (
  photo_id TEXT PRIMARY KEY,
  like_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.photo_like_visitors (
  photo_id TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (photo_id, visitor_id)
);

-- Enable Row Level Security (RLS) on both tables with no public policies
-- (Access is handled securely via serverless functions using service_role key)
ALTER TABLE public.photo_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photo_like_visitors ENABLE ROW LEVEL SECURITY;

DROP FUNCTION IF EXISTS public.increment_photo_like(TEXT, TEXT);

-- Atomic RPC function to increment photo likes safely without race conditions
CREATE OR REPLACE FUNCTION public.increment_photo_like(
  photo_id_input TEXT,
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
  PERFORM pg_advisory_xact_lock(hashtext(photo_id_input || ':' || visitor_hash_input));

  -- 1. Already liked under canonical hashed visitor_id
  IF EXISTS (
    SELECT 1 FROM public.photo_like_visitors
    WHERE photo_id = photo_id_input AND visitor_id = visitor_hash_input
  ) THEN
    SELECT COALESCE(like_count, 0) INTO v_new_count
    FROM public.photo_likes
    WHERE photo_id = photo_id_input;

    RETURN json_build_object('success', true, 'alreadyLiked', true, 'like_count', COALESCE(v_new_count, 0));
  END IF;

  -- 2. Legacy compatibility: if raw visitor_id already exists, backfill hash without incrementing
  IF legacy_visitor_id_input IS NOT NULL
     AND legacy_visitor_id_input <> ''
     AND EXISTS (
       SELECT 1 FROM public.photo_like_visitors
       WHERE photo_id = photo_id_input AND visitor_id = legacy_visitor_id_input
     ) THEN
    INSERT INTO public.photo_like_visitors (photo_id, visitor_id)
    VALUES (photo_id_input, visitor_hash_input)
    ON CONFLICT (photo_id, visitor_id) DO NOTHING;

    SELECT COALESCE(like_count, 0) INTO v_new_count
    FROM public.photo_likes
    WHERE photo_id = photo_id_input;

    RETURN json_build_object('success', true, 'alreadyLiked', true, 'like_count', COALESCE(v_new_count, 0));
  END IF;

  -- 3. New like: record hash and increment like_count atomically
  INSERT INTO public.photo_like_visitors (photo_id, visitor_id)
  VALUES (photo_id_input, visitor_hash_input)
  ON CONFLICT (photo_id, visitor_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  IF v_inserted > 0 THEN
    INSERT INTO public.photo_likes (photo_id, like_count)
    VALUES (photo_id_input, 1)
    ON CONFLICT (photo_id)
    DO UPDATE SET like_count = public.photo_likes.like_count + 1
    RETURNING like_count INTO v_new_count;

    RETURN json_build_object('success', true, 'alreadyLiked', false, 'like_count', v_new_count);
  ELSE
    SELECT COALESCE(like_count, 0) INTO v_new_count
    FROM public.photo_likes
    WHERE photo_id = photo_id_input;

    RETURN json_build_object('success', true, 'alreadyLiked', true, 'like_count', COALESCE(v_new_count, 0));
  END IF;
END;
$$;

-- Atomic RPC function to unlike a photo only if a visitor like actually existed
CREATE OR REPLACE FUNCTION public.decrement_photo_like(
  photo_id_input TEXT,
  visitor_hash_input TEXT,
  legacy_visitor_id_input TEXT DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted INT := 0;
  v_new_count INT := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(photo_id_input || ':' || visitor_hash_input));

  DELETE FROM public.photo_like_visitors
  WHERE photo_id = photo_id_input
    AND (
      visitor_id = visitor_hash_input
      OR (legacy_visitor_id_input IS NOT NULL AND legacy_visitor_id_input <> '' AND visitor_id = legacy_visitor_id_input)
    );

  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted > 0 THEN
    UPDATE public.photo_likes
    SET like_count = GREATEST(0, public.photo_likes.like_count - 1)
    WHERE photo_id = photo_id_input
    RETURNING like_count INTO v_new_count;

    RETURN json_build_object('success', true, 'like_count', COALESCE(v_new_count, 0));
  ELSE
    SELECT COALESCE(like_count, 0) INTO v_new_count
    FROM public.photo_likes
    WHERE photo_id = photo_id_input;

    RETURN json_build_object('success', true, 'like_count', COALESCE(v_new_count, 0));
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_photo_like(TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.increment_photo_like(TEXT, TEXT, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.increment_photo_like(TEXT, TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.increment_photo_like(TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.decrement_photo_like(TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.decrement_photo_like(TEXT, TEXT, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.decrement_photo_like(TEXT, TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.decrement_photo_like(TEXT, TEXT, TEXT) TO service_role;
