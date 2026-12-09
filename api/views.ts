import * as crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  type ApiRequest,
  type ApiResponse,
  SLUG_REGEX,
  VISITOR_ID_REGEX,
  getAdminSupabase,
  getClientIp,
  isLocalhostRequest,
  isRateLimited,
  parseRequestBody,
  parseRequestQuery,
} from './_utils.js';

export interface ViewsHandlerDeps {
  getSupabase?: () => SupabaseClient;
  isRateLimitedFn?: (key: string, limit?: number, windowMs?: number) => boolean;
}

export function hashBlogVisitorId(salt: string, visitorId: string): string {
  return crypto
    .createHash('sha256')
    .update(`${salt}:blog-visitor:${visitorId}`)
    .digest('hex');
}

async function readSingleBlogViewCount(supabase: SupabaseClient, slug: string): Promise<number> {
  const { data, error } = await supabase
    .from('blog_views')
    .select('view_count')
    .eq('blog_slug', slug)
    .maybeSingle();

  if (error && error.code !== 'PGRST116') {
    throw error;
  }

  return typeof data?.view_count === 'number'
    ? data.view_count
    : Number(data?.view_count) || 0;
}

export function createViewsHandler(deps: ViewsHandlerDeps = {}) {
  const getSupabase = deps.getSupabase ?? getAdminSupabase;
  const checkRateLimit = deps.isRateLimitedFn ?? isRateLimited;

  return async function handler(req: ApiRequest, res: ApiResponse) {
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'OPTIONS') {
      return res.status(204).json({});
    }

    const ip = getClientIp(req);
    if (checkRateLimit(`views:${ip}`, 120, 60 * 1000)) {
      return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }

    let supabase: SupabaseClient;
    try {
      supabase = getSupabase();
    } catch (err: any) {
      console.error('Supabase initialization error in views API:', err?.message || err);
      return res.status(500).json({ error: 'Database service configuration error.' });
    }

    // Handle GET request: read single blog viewCount or batch/all blog views
    if (req.method === 'GET') {
      const query = parseRequestQuery(req);
      const slug = query.slug?.trim();

      if (slug) {
        if (!SLUG_REGEX.test(slug)) {
          return res.status(400).json({ error: 'Valid blog slug is required.' });
        }

        try {
          const viewCount = await readSingleBlogViewCount(supabase, slug);
          return res.status(200).json({ viewCount, slug });
        } catch (err: any) {
          console.error('Error fetching view count in GET /api/views:', err?.message || err);
          return res.status(500).json({ error: 'Failed to fetch view count.' });
        }
      }

      // Return all blog views for listing page
      try {
        const { data, error } = await supabase
          .from('blog_views')
          .select('blog_slug, view_count');

        if (error) {
          console.error('Error fetching all views in GET /api/views:', error.message || error);
          return res.status(500).json({ error: 'Failed to fetch all views.' });
        }

        const views: Record<string, number> = {};
        if (Array.isArray(data)) {
          for (const row of data) {
            if (row?.blog_slug) {
              views[row.blog_slug] =
                typeof row.view_count === 'number'
                  ? row.view_count
                  : Number(row.view_count) || 0;
            }
          }
        }

        return res.status(200).json({ views });
      } catch (err: any) {
        console.error('Unexpected error in GET /api/views:', err?.message || err);
        return res.status(500).json({ error: 'Internal server error.' });
      }
    }

    // Handle POST request: record unique view atomically using salted SHA-256 hash of visitorId
    if (req.method === 'POST') {
      const salt = process.env.VISITOR_HASH_SALT;
      if (!salt) {
        console.error('Server configuration error: VISITOR_HASH_SALT environment variable is required.');
        return res.status(500).json({ error: 'Server security configuration error.' });
      }

      let body: Record<string, any>;
      try {
        body = await parseRequestBody(req);
      } catch (parseErr: any) {
        console.error('Error parsing request body in POST /api/views:', parseErr?.message || parseErr);
        return res.status(400).json({ error: 'Invalid request body.' });
      }

      const rawSlug = body.slug;
      const slug = typeof rawSlug === 'string' ? rawSlug.trim() : '';

      if (!slug || !SLUG_REGEX.test(slug)) {
        return res.status(400).json({ error: 'Valid blog slug is required.' });
      }

      const isLocal =
        isLocalhostRequest(req) ||
        ip === '127.0.0.1' ||
        ip === '::1' ||
        ip === '::ffff:127.0.0.1';

      if (isLocal) {
        try {
          const viewCount = await readSingleBlogViewCount(supabase, slug);
          return res.status(200).json({ viewCount, slug });
        } catch (err: any) {
          console.error('Error reading view count on localhost:', err?.message || err);
          return res.status(500).json({ error: 'Failed to fetch view count.' });
        }
      }

      const rawVisitorId = body.visitorId;
      const visitorId = typeof rawVisitorId === 'string' ? rawVisitorId.trim() : '';

      if (!visitorId || !VISITOR_ID_REGEX.test(visitorId)) {
        return res.status(400).json({ error: 'Valid visitorId is required.' });
      }

      const visitorHash = hashBlogVisitorId(salt, visitorId);

      try {
        const { data: rpcData, error: rpcError } = await supabase.rpc('record_blog_view', {
          blog_slug_input: slug,
          visitor_hash_input: visitorHash,
        });

        if (rpcError) {
          console.error('Error recording blog view via RPC:', rpcError.message || rpcError);
          return res.status(500).json({ error: 'Failed to record blog view.' });
        }

        const rawCount = Array.isArray(rpcData)
          ? rpcData[0]?.viewCount
          : (rpcData as Record<string, unknown> | null)?.viewCount;
        const viewCount = typeof rawCount === 'number' ? rawCount : Number(rawCount);

        if (!Number.isFinite(viewCount)) {
          console.error('Invalid viewCount returned by record_blog_view RPC:', rpcData);
          return res.status(500).json({ error: 'Failed to record blog view.' });
        }

        return res.status(200).json({ viewCount, slug });
      } catch (err: any) {
        console.error('Unexpected error in POST /api/views:', err?.message || err);
        return res.status(500).json({ error: 'Internal server error.' });
      }
    }

    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(405).json({ error: 'Method Not Allowed' });
  };
}

export default createViewsHandler();
