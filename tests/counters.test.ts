import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createLikesHandler, hashLikeVisitorId } from '../api/likes.js';
import { createClapsHandler, hashClapVisitorId } from '../api/claps.js';
import { createPhotoLikesHandler, hashPhotoVisitorId } from '../api/photo-likes.js';
import type { ApiRequest, ApiResponse } from '../api/_utils.js';

interface CounterMockState {
  likes: Map<string, number>;
  likeVisitors: Set<string>; // `${slug}::${visitor}`
  claps: Map<string, number>;
  clapVisitors: Set<string>;
  photoLikes: Map<string, number>;
  photoVisitors: Set<string>; // `${photoId}::${visitor}`
  failRpc: boolean;
  lock: Promise<void>;
}

function createMockCounterSupabase(seed?: {
  likes?: Record<string, number>;
  likeVisitors?: string[];
  claps?: Record<string, number>;
  clapVisitors?: string[];
  photoLikes?: Record<string, number>;
  photoVisitors?: string[];
  failRpc?: boolean;
}) {
  const state: CounterMockState = {
    likes: new Map(Object.entries(seed?.likes ?? {})),
    likeVisitors: new Set(seed?.likeVisitors ?? []),
    claps: new Map(Object.entries(seed?.claps ?? {})),
    clapVisitors: new Set(seed?.clapVisitors ?? []),
    photoLikes: new Map(Object.entries(seed?.photoLikes ?? {})),
    photoVisitors: new Set(seed?.photoVisitors ?? []),
    failRpc: Boolean(seed?.failRpc),
    lock: Promise.resolve(),
  };

  const runSerialized = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    const prev = state.lock;
    let release!: () => void;
    state.lock = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      await Promise.resolve();
      return await fn();
    } finally {
      release();
    }
  };

  const client = {
    from(table: string) {
      return {
        select() {
          const filters: { eq?: [string, string]; inMap: Record<string, string[]> } = { inMap: {} };
          const chain: any = {
            eq(col: string, val: string) {
              filters.eq = [col, val];
              return chain;
            },
            in(col: string, vals: string[]) {
              filters.inMap[col] = vals;
              return chain;
            },
            limit() {
              return chain;
            },
            async maybeSingle() {
              if (table === 'post_likes' && filters.eq) {
                const count = state.likes.get(filters.eq[1]);
                return { data: count !== undefined ? { like_count: count } : null, error: null };
              }
              if (table === 'post_like_visitors' && filters.eq && filters.inMap.visitor_id) {
                const slug = filters.eq[1];
                const match = filters.inMap.visitor_id.find((v) => state.likeVisitors.has(`${slug}::${v}`));
                return { data: match ? { visitor_id: match } : null, error: null };
              }
              if (table === 'post_claps' && filters.eq) {
                const count = state.claps.get(filters.eq[1]);
                return { data: count !== undefined ? { clap_count: count } : null, error: null };
              }
              if (table === 'post_clap_visitors' && filters.eq && filters.inMap.visitor_id) {
                const slug = filters.eq[1];
                const match = filters.inMap.visitor_id.find((v) => state.clapVisitors.has(`${slug}::${v}`));
                return { data: match ? { visitor_id: match } : null, error: null };
              }
              if (table === 'photo_likes' && filters.eq) {
                const count = state.photoLikes.get(filters.eq[1]);
                return { data: count !== undefined ? { like_count: count } : null, error: null };
              }
              if (table === 'photo_like_visitors' && filters.eq && filters.inMap.visitor_id) {
                const photoId = filters.eq[1];
                const match = filters.inMap.visitor_id.find((v) => state.photoVisitors.has(`${photoId}::${v}`));
                return { data: match ? { visitor_id: match } : null, error: null };
              }
              return { data: null, error: null };
            },
            then(resolve: (val: any) => void) {
              if (table === 'photo_likes') {
                const ids = filters.inMap.photo_id;
                const rows = Array.from(state.photoLikes.entries())
                  .filter(([id]) => !ids || ids.includes(id))
                  .map(([photo_id, like_count]) => ({ photo_id, like_count }));
                return Promise.resolve({ data: rows, error: null }).then(resolve);
              }
              if (table === 'photo_like_visitors') {
                const visitorList = filters.inMap.visitor_id ?? [];
                const photoList = filters.inMap.photo_id;
                const rows: Array<{ photo_id: string }> = [];
                for (const entry of state.photoVisitors) {
                  const [photo_id, v] = entry.split('::');
                  if (visitorList.includes(v) && (!photoList || photoList.includes(photo_id))) {
                    rows.push({ photo_id });
                  }
                }
                return Promise.resolve({ data: rows, error: null }).then(resolve);
              }
              return Promise.resolve({ data: [], error: null }).then(resolve);
            },
          };
          return chain;
        },
      };
    },
    async rpc(fnName: string, params: Record<string, any>) {
      if (state.failRpc) {
        return { data: null, error: { message: 'Simulated DB failure' } };
      }

      return runSerialized(() => {
        if (fnName === 'increment_like') {
          const slug = params.slug_input;
          const hash = params.visitor_hash_input;
          const legacy = params.legacy_visitor_id_input;
          if (state.likeVisitors.has(`${slug}::${hash}`)) {
            return { data: { success: true, alreadyLiked: true, like_count: state.likes.get(slug) ?? 0 }, error: null };
          }
          if (legacy && state.likeVisitors.has(`${slug}::${legacy}`)) {
            state.likeVisitors.add(`${slug}::${hash}`);
            return { data: { success: true, alreadyLiked: true, like_count: state.likes.get(slug) ?? 0 }, error: null };
          }
          state.likeVisitors.add(`${slug}::${hash}`);
          const next = (state.likes.get(slug) ?? 0) + 1;
          state.likes.set(slug, next);
          return { data: { success: true, alreadyLiked: false, like_count: next }, error: null };
        }

        if (fnName === 'increment_clap') {
          const slug = params.slug_input;
          const hash = params.visitor_hash_input;
          const legacy = params.legacy_visitor_id_input;
          if (state.clapVisitors.has(`${slug}::${hash}`)) {
            return { data: { success: true, alreadyClapped: true, clap_count: state.claps.get(slug) ?? 0 }, error: null };
          }
          if (legacy && state.clapVisitors.has(`${slug}::${legacy}`)) {
            state.clapVisitors.add(`${slug}::${hash}`);
            return { data: { success: true, alreadyClapped: true, clap_count: state.claps.get(slug) ?? 0 }, error: null };
          }
          state.clapVisitors.add(`${slug}::${hash}`);
          const next = (state.claps.get(slug) ?? 0) + 1;
          state.claps.set(slug, next);
          return { data: { success: true, alreadyClapped: false, clap_count: next }, error: null };
        }

        if (fnName === 'increment_photo_like') {
          const photoId = params.photo_id_input;
          const hash = params.visitor_hash_input;
          const legacy = params.legacy_visitor_id_input;
          if (state.photoVisitors.has(`${photoId}::${hash}`)) {
            return { data: { success: true, alreadyLiked: true, like_count: state.photoLikes.get(photoId) ?? 0 }, error: null };
          }
          if (legacy && state.photoVisitors.has(`${photoId}::${legacy}`)) {
            state.photoVisitors.add(`${photoId}::${hash}`);
            return { data: { success: true, alreadyLiked: true, like_count: state.photoLikes.get(photoId) ?? 0 }, error: null };
          }
          state.photoVisitors.add(`${photoId}::${hash}`);
          const next = (state.photoLikes.get(photoId) ?? 0) + 1;
          state.photoLikes.set(photoId, next);
          return { data: { success: true, alreadyLiked: false, like_count: next }, error: null };
        }

        if (fnName === 'decrement_photo_like') {
          const photoId = params.photo_id_input;
          const hash = params.visitor_hash_input;
          const legacy = params.legacy_visitor_id_input;
          const deletedHash = state.photoVisitors.delete(`${photoId}::${hash}`);
          const deletedLegacy = legacy ? state.photoVisitors.delete(`${photoId}::${legacy}`) : false;
          if (deletedHash || deletedLegacy) {
            const next = Math.max(0, (state.photoLikes.get(photoId) ?? 0) - 1);
            state.photoLikes.set(photoId, next);
            return { data: { success: true, like_count: next }, error: null };
          }
          return { data: { success: true, like_count: state.photoLikes.get(photoId) ?? 0 }, error: null };
        }

        throw new Error(`Unknown RPC: ${fnName}`);
      });
    },
  } as unknown as SupabaseClient;

  return { client, state };
}

function createMockRes() {
  const result: { statusCode: number; headers: Record<string, string>; body: any } = {
    statusCode: 200,
    headers: {},
    body: null,
  };
  const res: ApiResponse = {
    status(code: number) {
      result.statusCode = code;
      return res;
    },
    setHeader(name: string, value: string) {
      result.headers[name] = value;
    },
    json(body: unknown) {
      result.body = body;
    },
  };
  return { res, result };
}

function makeReq(overrides: Partial<ApiRequest> = {}): ApiRequest {
  return {
    method: 'POST',
    headers: {
      host: 'codewithrahul.vercel.app',
      'x-forwarded-for': '203.0.113.10',
    },
    body: {},
    ...overrides,
  };
}

test('likes: concurrent and repeated requests for same visitor increment once, different visitors increment each', async () => {
  process.env.VISITOR_HASH_SALT = 'counter-salt';
  const { client, state } = createMockCounterSupabase({ likes: { 'my-post': 10 } });
  const handler = createLikesHandler({ getSupabase: () => client, isRateLimitedFn: () => false });

  const visitorA = 'visitor-like-alpha-001';
  const concurrent = await Promise.all(
    Array.from({ length: 5 }, async () => {
      const { res, result } = createMockRes();
      await handler(makeReq({ body: { slug: 'my-post', visitorId: visitorA } }), res);
      return result;
    }),
  );

  for (const r of concurrent) {
    assert.equal(r.statusCode, 200);
    assert.equal(r.body.likeCount, 11);
  }
  assert.equal(concurrent.filter((r) => !r.body.alreadyLiked).length, 1);

  const visitorB = 'visitor-like-bravo-002';
  const bRes = createMockRes();
  await handler(makeReq({ body: { slug: 'my-post', visitorId: visitorB } }), bRes.res);
  assert.equal(bRes.result.body.likeCount, 12);
  assert.equal(bRes.result.body.alreadyLiked, false);
  assert.equal(state.likeVisitors.has(`my-post::${visitorA}`), false);
  assert.equal(state.likeVisitors.has(`my-post::${hashLikeVisitorId('counter-salt', visitorA)}`), true);
});

test('likes: legacy raw visitor_id is recognized on GET and backfilled without double increment', async () => {
  process.env.VISITOR_HASH_SALT = 'counter-salt';
  const legacyId = 'legacy-like-visitor-123';
  const { client, state } = createMockCounterSupabase({
    likes: { 'old-post': 25 },
    likeVisitors: [`old-post::${legacyId}`],
  });
  const handler = createLikesHandler({ getSupabase: () => client, isRateLimitedFn: () => false });

  const getRes = createMockRes();
  await handler(makeReq({ method: 'GET', url: `/api/likes?slug=old-post&visitorId=${legacyId}` }), getRes.res);
  assert.equal(getRes.result.statusCode, 200);
  assert.equal(getRes.result.body.hasLiked, true);
  assert.equal(getRes.result.body.likeCount, 25);

  const postRes = createMockRes();
  await handler(makeReq({ body: { slug: 'old-post', visitorId: legacyId } }), postRes.res);
  assert.equal(postRes.result.statusCode, 200);
  assert.equal(postRes.result.body.alreadyLiked, true);
  assert.equal(postRes.result.body.likeCount, 25);
  assert.equal(state.likes.get('old-post'), 25);
});

test('claps: concurrent and repeated requests increment once, localhost does not increment', async () => {
  process.env.VISITOR_HASH_SALT = 'counter-salt';
  const { client, state } = createMockCounterSupabase({ claps: { 'clap-post': 4 } });
  const handler = createClapsHandler({ getSupabase: () => client, isRateLimitedFn: () => false });

  const visitorId = 'visitor-clap-001';
  const results = await Promise.all(
    Array.from({ length: 4 }, async () => {
      const { res, result } = createMockRes();
      await handler(makeReq({ body: { slug: 'clap-post', visitorId } }), res);
      return result;
    }),
  );

  for (const r of results) {
    assert.equal(r.statusCode, 200);
    assert.equal(r.body.clapCount, 5);
  }
  assert.equal(results.filter((r) => !r.body.alreadyClapped).length, 1);
  assert.equal(state.clapVisitors.has(`clap-post::${hashClapVisitorId('counter-salt', visitorId)}`), true);

  // Localhost guard
  const localRes = createMockRes();
  await handler(
    makeReq({
      headers: { host: 'localhost:5173', 'x-forwarded-for': '127.0.0.1' },
      body: { slug: 'clap-post', visitorId: 'another-local-visitor' },
    }),
    localRes.res,
  );
  assert.equal(localRes.result.statusCode, 200);
  assert.equal(localRes.result.body.clapCount, 5);
  assert.equal(state.claps.get('clap-post'), 5);
});

test('photo-likes: like increments once, repeated unlike decrements at most once, batch GET recognizes hashed visitors', async () => {
  process.env.VISITOR_HASH_SALT = 'counter-salt';
  const { client, state } = createMockCounterSupabase({ photoLikes: { photo1: 7 } });
  const handler = createPhotoLikesHandler({ getSupabase: () => client, isRateLimitedFn: () => false });

  const visitorId = 'photo-visitor-uuid-001';

  // Concurrent likes -> 1 increment (7 -> 8)
  const likeResults = await Promise.all(
    Array.from({ length: 4 }, async () => {
      const { res, result } = createMockRes();
      await handler(makeReq({ body: { photoId: 'photo1', visitorId, action: 'like' } }), res);
      return result;
    }),
  );
  for (const r of likeResults) {
    assert.equal(r.statusCode, 200);
    assert.equal(r.body.likeCount, 8);
    assert.equal(r.body.hasLiked, true);
  }
  assert.equal(state.photoVisitors.has(`photo1::${hashPhotoVisitorId('counter-salt', visitorId)}`), true);

  // Batch GET sees hasLiked: true
  const batchRes = createMockRes();
  await handler(makeReq({ method: 'GET', url: `/api/photo-likes?photoIds=photo1&visitorId=${visitorId}` }), batchRes.res);
  assert.equal(batchRes.result.statusCode, 200);
  assert.equal(batchRes.result.body.counts.photo1, 8);
  assert.equal(batchRes.result.body.hasLiked.photo1, true);

  // Repeated unlike -> decrements only once (8 -> 7) and stays 7 on second unlike!
  const unlike1 = createMockRes();
  await handler(makeReq({ body: { photoId: 'photo1', visitorId, action: 'unlike' } }), unlike1.res);
  assert.equal(unlike1.result.body.likeCount, 7);
  assert.equal(unlike1.result.body.hasLiked, false);

  const unlike2 = createMockRes();
  await handler(makeReq({ body: { photoId: 'photo1', visitorId, action: 'unlike' } }), unlike2.res);
  assert.equal(unlike2.result.body.likeCount, 7);
  assert.equal(state.photoLikes.get('photo1'), 7);
});

test('likes, claps, and photo-likes handle invalid input and DB RPC errors safely without corrupting counts', async () => {
  process.env.VISITOR_HASH_SALT = 'counter-salt';
  const { client: okClient, state } = createMockCounterSupabase({
    likes: { s: 1 },
    claps: { s: 1 },
    photoLikes: { p: 1 },
  });
  const { client: failClient } = createMockCounterSupabase({ failRpc: true });

  const likesOk = createLikesHandler({ getSupabase: () => okClient, isRateLimitedFn: () => false });
  const clapsOk = createClapsHandler({ getSupabase: () => okClient, isRateLimitedFn: () => false });
  const photosOk = createPhotoLikesHandler({ getSupabase: () => okClient, isRateLimitedFn: () => false });

  for (const [h, body] of [
    [likesOk, { slug: 's', visitorId: 'bad' }],
    [clapsOk, { slug: 'bad slug!', visitorId: 'valid-visitor-1234' }],
    [photosOk, { photoId: 'p', visitorId: 'valid-visitor-1234', action: 'invalid' }],
  ] as const) {
    const { res, result } = createMockRes();
    await h(makeReq({ body }), res);
    assert.equal(result.statusCode, 400);
  }
  assert.equal(state.likes.get('s'), 1);
  assert.equal(state.claps.get('s'), 1);
  assert.equal(state.photoLikes.get('p'), 1);

  const likesFail = createLikesHandler({ getSupabase: () => failClient, isRateLimitedFn: () => false });
  const clapsFail = createClapsHandler({ getSupabase: () => failClient, isRateLimitedFn: () => false });
  const photosFail = createPhotoLikesHandler({ getSupabase: () => failClient, isRateLimitedFn: () => false });

  for (const [h, body] of [
    [likesFail, { slug: 's', visitorId: 'valid-visitor-1234' }],
    [clapsFail, { slug: 's', visitorId: 'valid-visitor-1234' }],
    [photosFail, { photoId: 'p', visitorId: 'valid-visitor-1234', action: 'like' }],
  ] as const) {
    const { res, result } = createMockRes();
    await h(makeReq({ body }), res);
    assert.equal(result.statusCode, 500);
  }
});
