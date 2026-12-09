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
  parseRequestQuery,
} from './_utils.js';

const PHOTO_ID_REGEX = /^[a-zA-Z0-9_-]{1,100}$/;

export interface PhotoLikesHandlerDeps {
  getSupabase?: () => SupabaseClient;
  isRateLimitedFn?: (key: string, limit?: number, windowMs?: number) => boolean;
}

export function hashPhotoVisitorId(salt: string, visitorId: string): string {
  return crypto
    .createHash('sha256')
    .update(`${salt}:photo-like:${visitorId}`)
    .digest('hex');
}

async function readSinglePhotoLikeCount(supabase: SupabaseClient, photoId: string): Promise<number> {
  const { data, error } = await supabase
    .from('photo_likes')
    .select('like_count')
    .eq('photo_id', photoId)
    .maybeSingle();

  if (error && error.code !== 'PGRST116') {
    throw error;
  }

  return typeof data?.like_count === 'number'
    ? data.like_count
    : Number(data?.like_count) || 0;
}

export function createPhotoLikesHandler(deps: PhotoLikesHandlerDeps = {}) {
  const getSupabase = deps.getSupabase ?? getAdminSupabase;
  const checkRateLimit = deps.isRateLimitedFn ?? isRateLimited;

  return async function handler(req: ApiRequest, res: ApiResponse) {
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'OPTIONS') {
      return res.status(204).json({});
    }

    const ip = getClientIp(req);
    if (checkRateLimit(`photo-likes:${ip}`, 60, 60 * 1000)) {
      return res.status(429).json({
        error: 'Too many requests. Please try again later.',
      });
    }

    let supabase: SupabaseClient;
    try {
      supabase = getSupabase();
    } catch (err: any) {
      console.error('Supabase initialization error in photo-likes API:', err?.message || err);
      return res.status(500).json({ error: 'Database service configuration error.' });
    }

    // Handle GET request: support single photoId and batch GET
    if (req.method === 'GET') {
      const query = parseRequestQuery(req);
      const photoId = query.photoId?.trim();
      const visitorId = query.visitorId?.trim();
      const photoIdsParam = query.photoIds?.trim();

      const salt = process.env.VISITOR_HASH_SALT;
      const validVisitor = Boolean(visitorId && VISITOR_ID_REGEX.test(visitorId));
      const idsToCheck = validVisitor
        ? salt
          ? [hashPhotoVisitorId(salt, visitorId!), visitorId!]
          : [visitorId!]
        : [];

      // 1. Single photo GET: ?photoId=...&visitorId=...
      if (photoId) {
        if (!PHOTO_ID_REGEX.test(photoId)) {
          return res.status(400).json({ error: 'Valid photoId is required.' });
        }

        try {
          const [likeResult, visitorResult] = await Promise.all([
            supabase
              .from('photo_likes')
              .select('like_count')
              .eq('photo_id', photoId)
              .maybeSingle(),
            idsToCheck.length > 0
              ? supabase
                  .from('photo_like_visitors')
                  .select('visitor_id')
                  .eq('photo_id', photoId)
                  .in('visitor_id', idsToCheck)
                  .limit(1)
                  .maybeSingle()
              : Promise.resolve({ data: null, error: null }),
          ]);

          if (likeResult.error) {
            console.error('Error fetching single photo likes:', likeResult.error.message || likeResult.error);
            return res.status(500).json({ error: 'Failed to fetch photo likes.' });
          }

          const count =
            typeof likeResult.data?.like_count === 'number'
              ? likeResult.data.like_count
              : Number(likeResult.data?.like_count) || 0;
          const hasLiked = Boolean(visitorResult.data);

          return res.status(200).json({
            likeCount: count,
            like_count: count,
            hasLiked,
          });
        } catch (err: any) {
          console.error('Unexpected error in single GET /api/photo-likes:', err?.message || err);
          return res.status(500).json({ error: 'Internal server error.' });
        }
      }

      // 2. Batch GET: ?photoIds=a,b,c&visitorId=... (or ?visitorId=...)
      try {
        let photoQuery = supabase.from('photo_likes').select('photo_id, like_count');
        const requestedIds: string[] = [];

        if (photoIdsParam) {
          const ids = photoIdsParam
            .split(',')
            .map((id) => id.trim())
            .filter((id) => PHOTO_ID_REGEX.test(id))
            .slice(0, 100);
          if (ids.length > 0) {
            requestedIds.push(...ids);
            photoQuery = photoQuery.in('photo_id', ids);
          }
        }

        let visitorQuery =
          idsToCheck.length > 0
            ? supabase
                .from('photo_like_visitors')
                .select('photo_id')
                .in('visitor_id', idsToCheck)
            : null;

        if (visitorQuery && requestedIds.length > 0) {
          visitorQuery = visitorQuery.in('photo_id', requestedIds);
        }

        const [likesResult, visitorsResult] = await Promise.all([
          photoQuery,
          visitorQuery ? visitorQuery : Promise.resolve({ data: [], error: null }),
        ]);

        if (likesResult.error) {
          console.error('Error fetching batch photo likes:', likesResult.error.message || likesResult.error);
          return res.status(500).json({ error: 'Failed to fetch photo likes.' });
        }

        const counts: Record<string, number> = {};
        const hasLiked: Record<string, boolean> = {};
        const userLikes: string[] = [];
        const likes: Record<string, { likeCount: number; hasLiked: boolean }> = {};

        for (const id of requestedIds) {
          counts[id] = 0;
          hasLiked[id] = false;
          likes[id] = { likeCount: 0, hasLiked: false };
        }

        if (Array.isArray(likesResult.data)) {
          for (const item of likesResult.data) {
            if (item.photo_id) {
              const count =
                typeof item.like_count === 'number'
                  ? item.like_count
                  : Number(item.like_count) || 0;
              counts[item.photo_id] = count;
            }
          }
        }

        if (Array.isArray(visitorsResult.data)) {
          for (const item of visitorsResult.data) {
            if (item.photo_id && !hasLiked[item.photo_id]) {
              hasLiked[item.photo_id] = true;
              userLikes.push(item.photo_id);
            }
          }
        }

        for (const [key, count] of Object.entries(counts)) {
          const isLiked = Boolean(hasLiked[key]);
          hasLiked[key] = isLiked;
          likes[key] = {
            likeCount: count,
            hasLiked: isLiked,
          };
        }

        return res.status(200).json({
          counts,
          hasLiked,
          userLikes,
          likes,
        });
      } catch (err: any) {
        console.error('Unexpected error in batch GET /api/photo-likes:', err?.message || err);
        return res.status(500).json({ error: 'Internal server error.' });
      }
    }

    // Handle POST request: record photo like/unlike atomically via RPC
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
        console.error('Error parsing request body in POST /api/photo-likes:', parseErr?.message || parseErr);
        return res.status(400).json({ error: 'Invalid request body.' });
      }

      const photoId = typeof body?.photoId === 'string' ? body.photoId.trim() : '';
      const visitorId = typeof body?.visitorId === 'string' ? body.visitorId.trim() : '';
      const action = typeof body?.action === 'string' ? body.action.trim() : 'like';

      if (!photoId) {
        return res.status(400).json({ error: 'photoId is required.' });
      }
      if (!visitorId) {
        return res.status(400).json({ error: 'visitorId is required.' });
      }
      if (!PHOTO_ID_REGEX.test(photoId)) {
        return res.status(400).json({ error: 'Invalid photoId format.' });
      }
      if (!VISITOR_ID_REGEX.test(visitorId)) {
        return res.status(400).json({ error: 'Invalid visitorId format.' });
      }
      if (action !== 'like' && action !== 'unlike') {
        return res.status(400).json({ error: 'Invalid action.' });
      }

      const isLocal =
        isLocalhostRequest(req) ||
        ip === '127.0.0.1' ||
        ip === '::1' ||
        ip === '::ffff:127.0.0.1';

      if (isLocal) {
        try {
          const count = await readSinglePhotoLikeCount(supabase, photoId);
          return res.status(200).json({
            success: true,
            likeCount: count,
            like_count: count,
            hasLiked: action === 'like',
            alreadyLiked: false,
          });
        } catch (err: any) {
          console.error('Error reading photo likes on localhost:', err?.message || err);
          return res.status(500).json({ error: 'Failed to fetch photo likes.' });
        }
      }

      const visitorHash = hashPhotoVisitorId(salt, visitorId);

      try {
        const rpcName = action === 'unlike' ? 'decrement_photo_like' : 'increment_photo_like';
        const { data: rpcData, error: rpcError } = await supabase.rpc(rpcName, {
          photo_id_input: photoId,
          visitor_hash_input: visitorHash,
          legacy_visitor_id_input: visitorId,
        });

        if (rpcError) {
          console.error(`Error in ${rpcName} RPC:`, rpcError.message || rpcError);
          return res.status(500).json({ error: action === 'unlike' ? 'Failed to unlike photo.' : 'Failed to record photo like.' });
        }

        const payload = Array.isArray(rpcData)
          ? (rpcData[0] as Record<string, unknown> | undefined)
          : (rpcData as Record<string, unknown> | null);
        const rawCount = payload?.like_count ?? payload?.likeCount;
        const count = typeof rawCount === 'number' ? rawCount : Number(rawCount);

        if (!Number.isFinite(count)) {
          console.error(`Invalid like_count returned by ${rpcName} RPC:`, rpcData);
          return res.status(500).json({ error: 'Failed to update like count.' });
        }

        if (action === 'unlike') {
          return res.status(200).json({
            success: true,
            likeCount: count,
            like_count: count,
            hasLiked: false,
            alreadyLiked: false,
          });
        }

        const alreadyLiked = Boolean(payload?.alreadyLiked);
        return res.status(200).json({
          success: true,
          likeCount: count,
          like_count: count,
          hasLiked: true,
          alreadyLiked,
        });
      } catch (err: any) {
        console.error('Unexpected error in POST /api/photo-likes:', err?.message || err);
        return res.status(500).json({ error: 'Internal server error.' });
      }
    }

    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(405).json({ error: 'Method Not Allowed' });
  };
}

export default createPhotoLikesHandler();
