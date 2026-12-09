import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createVisitHandler, hashLegacyVisitor, hashVisitorId } from '../api/visit.js';
import type { ApiRequest, ApiResponse } from '../api/_utils.js';
import { getVisitorId } from '../src/lib/visitor.js';

interface MockDbState {
  visitors: Set<string>;
  visitorCount: number;
  lock: Promise<void>;
}

function createMockSupabase(initialCount = 0, initialVisitors: string[] = []): {
  client: SupabaseClient;
  state: MockDbState;
} {
  const state: MockDbState = {
    visitors: new Set(initialVisitors),
    visitorCount: initialCount,
    lock: Promise.resolve(),
  };

  // Serialize RPC execution like PostgreSQL pg_advisory_xact_lock + row lock
  const runSerialized = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    const prev = state.lock;
    let release!: () => void;
    state.lock = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      // Yield once to exercise async interleaving under concurrent calls
      await Promise.resolve();
      return await fn();
    } finally {
      release();
    }
  };

  const client = {
    from(table: string) {
      assert.equal(table, 'site_stats');
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  return { data: { visitor_count: state.visitorCount }, error: null };
                },
              };
            },
          };
        },
      };
    },
    async rpc(fnName: string, params: { visitor_id_input: string; legacy_visitor_id_input?: string | null }) {
      assert.equal(fnName, 'record_site_visit');
      return runSerialized(() => {
        const canonical = params.visitor_id_input;
        const legacy = params.legacy_visitor_id_input ?? null;

        if (state.visitors.has(canonical)) {
          return {
            data: { success: true, isNewVisitor: false, visitorCount: state.visitorCount },
            error: null,
          };
        }

        if (legacy && state.visitors.has(legacy)) {
          state.visitors.add(canonical);
          return {
            data: { success: true, isNewVisitor: false, visitorCount: state.visitorCount },
            error: null,
          };
        }

        state.visitors.add(canonical);
        state.visitorCount += 1;
        return {
          data: { success: true, isNewVisitor: true, visitorCount: state.visitorCount },
          error: null,
        };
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
      'user-agent': 'Mozilla/5.0 TestBrowser',
    },
    body: {},
    ...overrides,
  };
}

test('same visitor ID submitted repeatedly increments count only once', async () => {
  process.env.VISITOR_HASH_SALT = 'test-salt-secret';
  const { client, state } = createMockSupabase(100);
  const handler = createVisitHandler({
    getSupabase: () => client,
    isRateLimitedFn: () => false,
  });

  const visitorId = '11111111-2222-4333-8444-555555555555';

  for (let i = 0; i < 4; i++) {
    const { res, result } = createMockRes();
    await handler(makeReq({ body: { visitorId } }), res);
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.visitorCount, 101);
  }

  assert.equal(state.visitorCount, 101);
  assert.equal(state.visitors.size, 1);
  // Raw visitorId, IP, and User-Agent must never be stored
  assert.equal(state.visitors.has(visitorId), false);
  assert.equal(state.visitors.has(hashVisitorId('test-salt-secret', visitorId)), true);
});

test('same visitor ID from a different IP or User-Agent does not increment', async () => {
  process.env.VISITOR_HASH_SALT = 'test-salt-secret';
  const { client, state } = createMockSupabase(50);
  const handler = createVisitHandler({
    getSupabase: () => client,
    isRateLimitedFn: () => false,
  });

  const visitorId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

  const first = createMockRes();
  await handler(
    makeReq({
      headers: {
        host: 'codewithrahul.vercel.app',
        'x-forwarded-for': '198.51.100.1',
        'user-agent': 'Desktop Chrome',
      },
      body: { visitorId },
    }),
    first.res,
  );
  assert.equal(first.result.body.visitorCount, 51);

  const second = createMockRes();
  await handler(
    makeReq({
      headers: {
        host: 'codewithrahul.vercel.app',
        'x-forwarded-for': '198.51.100.99',
        'user-agent': 'Mobile Safari / VPN',
      },
      body: { visitorId },
    }),
    second.res,
  );
  assert.equal(second.result.statusCode, 200);
  assert.equal(second.result.body.visitorCount, 51);
  assert.equal(state.visitorCount, 51);
});

test('different visitor IDs each increment once', async () => {
  process.env.VISITOR_HASH_SALT = 'test-salt-secret';
  const { client, state } = createMockSupabase(10);
  const handler = createVisitHandler({
    getSupabase: () => client,
    isRateLimitedFn: () => false,
  });

  const ids = ['visitor-id-alpha-001', 'visitor-id-bravo-002', 'visitor-id-charlie-003'];
  for (let i = 0; i < ids.length; i++) {
    const { res, result } = createMockRes();
    await handler(makeReq({ body: { visitorId: ids[i] } }), res);
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.visitorCount, 11 + i);
  }

  assert.equal(state.visitorCount, 13);
  assert.equal(state.visitors.size, 3);
});

test('concurrent requests using the same visitor ID result in only one increment', async () => {
  process.env.VISITOR_HASH_SALT = 'test-salt-secret';
  const { client, state } = createMockSupabase(200);
  const handler = createVisitHandler({
    getSupabase: () => client,
    isRateLimitedFn: () => false,
  });

  const visitorId = 'concurrent-visitor-uuid-1234';
  const responses = await Promise.all(
    Array.from({ length: 6 }, async () => {
      const { res, result } = createMockRes();
      await handler(makeReq({ body: { visitorId } }), res);
      return result;
    }),
  );

  for (const r of responses) {
    assert.equal(r.statusCode, 200);
    assert.equal(r.body.visitorCount, 201);
  }
  assert.equal(state.visitorCount, 201);
  assert.equal(state.visitors.size, 1);
});

test('invalid or missing visitor ID returns 400 safely without incrementing', async () => {
  process.env.VISITOR_HASH_SALT = 'test-salt-secret';
  const { client, state } = createMockSupabase(77);
  const handler = createVisitHandler({
    getSupabase: () => client,
    isRateLimitedFn: () => false,
  });

  const badPayloads = [{}, { visitorId: '' }, { visitorId: 'short' }, { visitorId: 'bad id with spaces!' }, { visitorId: 12345 }];
  for (const body of badPayloads) {
    const { res, result } = createMockRes();
    await handler(makeReq({ body }), res);
    assert.equal(result.statusCode, 400);
    assert.equal(typeof result.body.error, 'string');
  }

  assert.equal(state.visitorCount, 77);
  assert.equal(state.visitors.size, 0);
});

test('localhost requests do not increment visitor count', async () => {
  process.env.VISITOR_HASH_SALT = 'test-salt-secret';
  const { client, state } = createMockSupabase(88);
  const handler = createVisitHandler({
    getSupabase: () => client,
    isRateLimitedFn: () => false,
  });

  const { res, result } = createMockRes();
  await handler(
    makeReq({
      headers: {
        host: 'localhost:5173',
        'x-forwarded-for': '127.0.0.1',
      },
      body: { visitorId: 'local-dev-visitor-1234' },
    }),
    res,
  );

  assert.equal(result.statusCode, 200);
  assert.equal(result.body.visitorCount, 88);
  assert.equal(state.visitorCount, 88);
  assert.equal(state.visitors.size, 0);
});

test('legacy IP/UA visitor is backfilled to canonical hash without incrementing existing count', async () => {
  process.env.VISITOR_HASH_SALT = 'test-salt-secret';
  const ip = '203.0.113.55';
  const ua = 'LegacyBrowser/1.0';
  const legacyHash = hashLegacyVisitor('test-salt-secret', ip, ua);
  const { client, state } = createMockSupabase(500, [legacyHash]);

  const handler = createVisitHandler({
    getSupabase: () => client,
    isRateLimitedFn: () => false,
  });

  const visitorId = 'migrated-browser-id-9876';
  const first = createMockRes();
  await handler(
    makeReq({
      headers: {
        host: 'codewithrahul.vercel.app',
        'x-forwarded-for': ip,
        'user-agent': ua,
      },
      body: { visitorId },
    }),
    first.res,
  );

  assert.equal(first.result.statusCode, 200);
  assert.equal(first.result.body.visitorCount, 500);
  assert.equal(state.visitorCount, 500);
  assert.equal(state.visitors.has(legacyHash), true);
  assert.equal(state.visitors.has(hashVisitorId('test-salt-secret', visitorId)), true);

  // Subsequent visit from a completely different IP still does not increment
  const second = createMockRes();
  await handler(
    makeReq({
      headers: {
        host: 'codewithrahul.vercel.app',
        'x-forwarded-for': '198.51.100.200',
        'user-agent': 'NewBrowser/2.0',
      },
      body: { visitorId },
    }),
    second.res,
  );

  assert.equal(second.result.statusCode, 200);
  assert.equal(second.result.body.visitorCount, 500);
});

test('missing VISITOR_HASH_SALT returns 500 safely', async () => {
  const prevSalt = process.env.VISITOR_HASH_SALT;
  delete process.env.VISITOR_HASH_SALT;
  try {
    const { client, state } = createMockSupabase(42);
    const handler = createVisitHandler({
      getSupabase: () => client,
      isRateLimitedFn: () => false,
    });

    const { res, result } = createMockRes();
    await handler(makeReq({ body: { visitorId: 'valid-visitor-id-1234' } }), res);
    assert.equal(result.statusCode, 500);
    assert.equal(state.visitorCount, 42);
  } finally {
    if (prevSalt !== undefined) process.env.VISITOR_HASH_SALT = prevSalt;
  }
});

test('getVisitorId persists a single ID across repeated calls via localStorage/cookie', () => {
  const storage = new Map<string, string>();
  const origWindow = (globalThis as any).window;
  const origLocalStorage = (globalThis as any).localStorage;
  const origDocument = (globalThis as any).document;

  try {
    let cookieStore = '';
    (globalThis as any).window = {};
    (globalThis as any).localStorage = {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
    };
    (globalThis as any).document = {
      get cookie() {
        return cookieStore;
      },
      set cookie(val: string) {
        cookieStore = val.split(';')[0];
      },
    };

    const id1 = getVisitorId();
    const id2 = getVisitorId();
    assert.ok(id1.length >= 8);
    assert.equal(id1, id2);
    assert.equal(storage.get('blog_visitor_id'), id1);
    assert.ok(cookieStore.includes(encodeURIComponent(id1)));
  } finally {
    (globalThis as any).window = origWindow;
    (globalThis as any).localStorage = origLocalStorage;
    (globalThis as any).document = origDocument;
  }
});
