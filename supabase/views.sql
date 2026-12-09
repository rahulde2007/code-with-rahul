-- Supabase Schema for Unique Per-Blog Views
-- Run this in your Supabase Dashboard -> SQL Editor
-- Safe to run on existing databases: preserves all existing blog_views counts.

CREATE TABLE IF NOT EXISTS public.blog_views (
  blog_slug TEXT PRIMARY KEY,
  view_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.blog_view_visitors (
  blog_slug TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (blog_slug, visitor_hash)
);

-- If blog_view_visitors already existed with legacy visitor_id column, rename it to visitor_hash
-- without deleting any existing rows.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'blog_view_visitors'
      AND column_name = 'visitor_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'blog_view_visitors'
      AND column_name = 'visitor_hash'
  ) THEN
    ALTER TABLE public.blog_view_visitors RENAME COLUMN visitor_id TO visitor_hash;
  END IF;
END $$;

-- Ensure unique index exists on (blog_slug, visitor_hash)
CREATE UNIQUE INDEX IF NOT EXISTS blog_view_visitors_slug_hash_idx
  ON public.blog_view_visitors (blog_slug, visitor_hash);

-- Enable Row Level Security (access via service_role serverless function)
ALTER TABLE public.blog_view_visitors ENABLE ROW LEVEL SECURITY;

-- Atomic RPC function to record at most one unique view per (blog_slug, visitor_hash)
CREATE OR REPLACE FUNCTION public.record_blog_view(
  blog_slug_input TEXT,
  visitor_hash_input TEXT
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
  INSERT INTO public.blog_view_visitors (blog_slug, visitor_hash)
  VALUES (blog_slug_input, visitor_hash_input)
  ON CONFLICT (blog_slug, visitor_hash) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  IF v_inserted > 0 THEN
    INSERT INTO public.blog_views (blog_slug, view_count)
    VALUES (blog_slug_input, 1)
    ON CONFLICT (blog_slug)
    DO UPDATE SET view_count = public.blog_views.view_count + 1
    RETURNING view_count INTO v_new_count;

    RETURN json_build_object(
      'success', true,
      'isNewView', true,
      'viewCount', v_new_count
    );
  ELSE
    SELECT COALESCE(view_count, 0) INTO v_new_count
    FROM public.blog_views
    WHERE blog_slug = blog_slug_input;

    RETURN json_build_object(
      'success', true,
      'isNewView', false,
      'viewCount', COALESCE(v_new_count, 0)
    );
  END IF;
END;
$$;

-- Restrict RPC execution to service_role only
REVOKE ALL ON FUNCTION public.record_blog_view(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_blog_view(TEXT, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.record_blog_view(TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.record_blog_view(TEXT, TEXT) TO service_role;
