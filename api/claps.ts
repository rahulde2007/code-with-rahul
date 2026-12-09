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

export interface ClapsHandlerDeps {
  getSupabase?: () => SupabaseClient;
  isRateLimitedFn?: (key: string, limit?: number, windowMs?: number) => boolean;
}

export function hashClapVisitorId(salt: string, visitorId: string): string {
  return crypto
    .createHash('sha256')
    .update(`${salt}:post-clap:${visitorId}`)
    .digest('hex');
}

async function readPostClapCount(supabase: SupabaseClient, slug: string): Promise<number> {
  const { data, error } = await supabase
    .from('post_claps')
    .select('clap_count')
    .eq('post_slug', slug)
    .maybeSingle();

  if (error && error.code !== 'PGRST116') {
    throw error;
  }

  return typeof data?.clap_count === 'number'
    ? data.clap_count
    : Number(data?.clap_count) || 0;
}

export function createClapsHandler(deps: ClapsHandlerDeps = {}) {
  const getSupabase = deps.getSupabase ?? getAdminSupabase;
  const checkRateLimit = deps.isRateLimitedFn ?? isRateLimited;

  return async function handler(req: ApiRequest, res: ApiResponse) {
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'OPTIONS') {
      return res.status(204).json({});
    }

    const ip = getClientIp(req);
    if (checkRateLimit(`claps:${ip}`, 60, 60 * 1000)) {
      return res.status(429).json({
        error: 'Too many requests. Please try again later.',
      });
    }

    let supabase: SupabaseClient;
    try {
      supabase = getSupabase();
    } catch (err: any) {
      console.error('Supabase initialization error in claps API:', err?.message || err);
      return res.status(500).json({ error: 'Database service configuration error.' });
    }

    // Handle GET request: return clap count and whether visitor has clapped
    if (req.method === 'GET') {
      const query = parseRequestQuery(req);
      const slug = query.slug?.trim();
      const visitorId = query.visitorId?.trim();

      if (!slug || !SLUG_REGEX.test(slug)) {
        return res.status(400).json({ error: 'Valid post slug is required.' });
      }

      const salt = process.env.VISITOR_HASH_SALT;
      const validVisitor = Boolean(visitorId && VISITOR_ID_REGEX.test(visitorId));
      const idsToCheck = validVisitor
        ? salt
          ? [hashClapVisitorId(salt, visitorId!), visitorId!]
          : [visitorId!]
        : [];

      try {
        const [clapResult, visitorResult] = await Promise.all([
          supabase
            .from('post_claps')
            .select('clap_count')
            .eq('post_slug', slug)
            .maybeSingle(),
          idsToCheck.length > 0
            ? supabase
                .from('post_clap_visitors')
                .select('visitor_id')
                .eq('post_slug', slug)
                .in('visitor_id', idsToCheck)
                .limit(1)
                .maybeSingle()
            : Promise.resolve({ data: null, error: null }),
        ]);

        if (clapResult.error) {
          console.error('Error fetching post claps in GET /api/claps:', clapResult.error);
          return res.status(500).json({ error: 'Failed to fetch clap count.' });
        }

        if (visitorResult.error) {
          console.error('Error checking visitor clap status in GET /api/claps:', visitorResult.error);
        }

        const rawCount = clapResult.data?.clap_count;
        const count = typeof rawCount === 'number' ? rawCount : Number(rawCount) || 0;
        const hasClapped = Boolean(visitorResult.data?.visitor_id);

        return res.status(200).json({
          clapCount: count,
          clap_count: count,
          hasClapped,
        });
      } catch (error: any) {
        console.error('Unexpected error in GET /api/claps:', error?.message || error);
        return res.status(500).json({ error: 'Internal server error.' });
      }
    }

    // Handle POST request: record clap and increment count atomically via RPC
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
        console.error('Error parsing request body in POST /api/claps:', parseErr?.message || parseErr);
        return res.status(400).json({ error: 'Invalid request body.' });
      }

      const rawSlug = body.slug;
      const slug = typeof rawSlug === 'string' ? rawSlug.trim() : '';

      const rawVisitorId = body.visitorId;
      const visitorId = typeof rawVisitorId === 'string' ? rawVisitorId.trim() : '';

      if (!slug || !SLUG_REGEX.test(slug)) {
        return res.status(400).json({ error: 'Valid post slug is required.' });
      }

      if (!visitorId || !VISITOR_ID_REGEX.test(visitorId)) {
        return res.status(400).json({ error: 'Valid visitorId is required.' });
      }

      const isLocal =
        isLocalhostRequest(req) ||
        ip === '127.0.0.1' ||
        ip === '::1' ||
        ip === '::ffff:127.0.0.1';

      if (isLocal) {
        try {
          const count = await readPostClapCount(supabase, slug);
          return res.status(200).json({
            success: true,
            alreadyClapped: false,
            clapCount: count,
            clap_count: count,
          });
        } catch (err: any) {
          console.error('Error reading post claps on localhost:', err?.message || err);
          return res.status(500).json({ error: 'Failed to fetch clap count.' });
        }
      }

      const visitorHash = hashClapVisitorId(salt, visitorId);

      try {
        const { data: rpcData, error: rpcError } = await supabase.rpc('increment_clap', {
          slug_input: slug,
          visitor_hash_input: visitorHash,
          legacy_visitor_id_input: visitorId,
        });

        if (rpcError) {
          console.error('Error recording clap via increment_clap RPC:', rpcError.message || rpcError);
          return res.status(500).json({ error: 'Failed to record clap.' });
        }

        const payload = Array.isArray(rpcData)
          ? (rpcData[0] as Record<string, unknown> | undefined)
          : (rpcData as Record<string, unknown> | null);
        const rawCount = payload?.clap_count ?? payload?.clapCount;
        const count = typeof rawCount === 'number' ? rawCount : Number(rawCount);

        if (!Number.isFinite(count)) {
          console.error('Invalid clap_count returned by increment_clap RPC:', rpcData);
          return res.status(500).json({ error: 'Failed to record clap.' });
        }

        const alreadyClapped = Boolean(payload?.alreadyClapped);
        return res.status(200).json({
          success: true,
          alreadyClapped,
          clapCount: count,
          clap_count: count,
        });
      } catch (error: any) {
        console.error('Unexpected error in POST /api/claps:', error?.message || error);
        return res.status(500).json({ error: 'Internal server error.' });
      }
    }

    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(405).json({ error: 'Method Not Allowed' });
  };
}

export default createClapsHandler();
