import * as crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  type ApiRequest,
  type ApiResponse,
  VISITOR_ID_REGEX,
  getAdminSupabase,
  getClientIp,
  isLocalhostRequest,
  isRateLimited,
  parseRequestBody,
} from './_utils.js';

export interface VisitHandlerDeps {
  getSupabase?: () => SupabaseClient;
  isRateLimitedFn?: (key: string, limit?: number, windowMs?: number) => boolean;
}

export function hashVisitorId(salt: string, visitorId: string): string {
  return crypto
    .createHash('sha256')
    .update(`${salt}:visitor:${visitorId}`)
    .digest('hex');
}

export function hashLegacyVisitor(salt: string, clientIp: string, userAgent: string): string {
  return crypto
    .createHash('sha256')
    .update(`${salt}:${clientIp}:${userAgent}`)
    .digest('hex');
}

async function readCurrentVisitorCount(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase
    .from('site_stats')
    .select('visitor_count')
    .eq('id', 1)
    .maybeSingle();

  if (error && error.code !== 'PGRST116') {
    throw error;
  }

  return typeof data?.visitor_count === 'number'
    ? data.visitor_count
    : Number(data?.visitor_count) || 0;
}

export function createVisitHandler(deps: VisitHandlerDeps = {}) {
  const getSupabase = deps.getSupabase ?? getAdminSupabase;
  const checkRateLimit = deps.isRateLimitedFn ?? isRateLimited;

  return async function handler(req: ApiRequest, res: ApiResponse) {
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'OPTIONS') {
      return res.status(204).json({});
    }

    const ip = getClientIp(req);
    if (checkRateLimit(`visit:${ip}`, 30, 60 * 1000)) {
      return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }

    let supabase: SupabaseClient;
    try {
      supabase = getSupabase();
    } catch (err: any) {
      console.error('Supabase initialization error in visit API:', err?.message || err);
      return res.status(500).json({ error: 'Database service configuration error.' });
    }

    // Handle GET request: only read site_stats.visitor_count and return { visitorCount }
    if (req.method === 'GET') {
      try {
        const count = await readCurrentVisitorCount(supabase);
        return res.status(200).json({ visitorCount: count });
      } catch (err: any) {
        console.error('Error fetching visitor count in GET /api/visit:', err?.message || err);
        return res.status(500).json({ error: 'Failed to fetch visitor count.' });
      }
    }

    // Handle POST request: record visitor atomically using salted SHA-256 hash of persistent visitorId
    if (req.method === 'POST') {
      const salt = process.env.VISITOR_HASH_SALT;
      if (!salt) {
        console.error('Server configuration error: VISITOR_HASH_SALT environment variable is required.');
        return res.status(500).json({ error: 'Server security configuration error.' });
      }

      const isLocal =
        isLocalhostRequest(req) ||
        ip === '127.0.0.1' ||
        ip === '::1' ||
        ip === '::ffff:127.0.0.1';

      if (isLocal) {
        try {
          const count = await readCurrentVisitorCount(supabase);
          return res.status(200).json({ visitorCount: count });
        } catch (err: any) {
          console.error('Error fetching visitor count on localhost:', err?.message || err);
          return res.status(500).json({ error: 'Failed to fetch visitor count.' });
        }
      }

      let body: Record<string, any>;
      try {
        body = await parseRequestBody(req);
      } catch (parseErr: any) {
        console.error('Error parsing request body in POST /api/visit:', parseErr?.message || parseErr);
        return res.status(400).json({ error: 'Invalid request body.' });
      }

      const rawBodyVisitorId = body?.visitorId;
      const visitorId = typeof rawBodyVisitorId === 'string' ? rawBodyVisitorId.trim() : '';

      if (!visitorId || !VISITOR_ID_REGEX.test(visitorId)) {
        return res.status(400).json({ error: 'Invalid or missing visitorId.' });
      }

      const visitorHash = hashVisitorId(salt, visitorId);

      // Compute legacy IP/User-Agent hash in memory only for transition backfill; never persisted as a new ID
      const rawUa = req.headers?.['user-agent'];
      const userAgent = Array.isArray(rawUa) ? rawUa[0] : (typeof rawUa === 'string' ? rawUa : '');
      const legacyHash = hashLegacyVisitor(salt, ip, userAgent);

      try {
        const { data: rpcData, error: rpcError } = await supabase.rpc('record_site_visit', {
          visitor_id_input: visitorHash,
          legacy_visitor_id_input: legacyHash,
        });

        if (rpcError) {
          console.error('Error recording site visit via RPC:', rpcError.message || rpcError);
          return res.status(500).json({ error: 'Failed to record site visit.' });
        }

        const rawCount = Array.isArray(rpcData)
          ? rpcData[0]?.visitorCount
          : (rpcData as Record<string, unknown> | null)?.visitorCount;
        const count = typeof rawCount === 'number' ? rawCount : Number(rawCount);

        if (!Number.isFinite(count)) {
          console.error('Invalid visitorCount returned by record_site_visit RPC:', rpcData);
          return res.status(500).json({ error: 'Failed to record site visit.' });
        }

        return res.status(200).json({ visitorCount: count });
      } catch (err: any) {
        console.error('Unexpected error in POST /api/visit:', err?.message || err);
        return res.status(500).json({ error: 'Internal server error.' });
      }
    }

    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(405).json({ error: 'Method Not Allowed' });
  };
}

export default createVisitHandler();
