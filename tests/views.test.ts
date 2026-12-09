import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createViewsHandler, hashBlogVisitorId } from '../api/views.js';
import type { ApiRequest, ApiResponse } from '../api/_utils.js';

interface MockViewsDbState {
  uniqueViews: Set<string>; // `${blog_slug}::${visitor_hash}`
  blogCounts: Map<string, number>;
  lock: Promise<void>;
}

function createMockViewsSupabase(initialCounts: Record<string, number> = {}): {
  client: SupabaseClient;
  state: MockViewsDbState;
} {
  const state: MockViewsDbState = {
    uniqueViews: new Set<string>(),
    blogCounts: new Map(Object.entries(initialCounts)),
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
      assert.equal(table, 'blog_views');
      return {
        select() {
          return {
            eq(_col: string, slug: string) {
              return {
                async maybeSingle() {
                  return {
                    data: state.blogCounts.has(slug)
                      ? { view_count: state.blogCounts.get(slug) }
                      : null,
                    error: null,
                  };
                },
              };
            },
          };
        },
      };
    },
    async rpc(fnName: string, params: { blog_slug_input: string; visitor_hash_input: string }) {
      assert.equal(fnName, 'record_blog_view');
      return runSerialized(() => {
        const key = `${params.blog_slug_input}::${params.visitor_hash_input}`;
        if (state.uniqueViews.has(key)) {
          return {
            data: {
              success: true,
              isNewView: false,
              viewCount: state.blogCounts.get(params.blog_slug_input) ?? 0,
            },
            error: null,
          };
        }

        state.uniqueViews.add(key);
        const nextCount = (state.blogCounts.get(params.blog_slug_input) ?? 0) + 1;
        state.blogCounts.set(params.blog_slug_input, nextCount);
        return {
          data: {
            success: true,
            isNewView: true,
            viewCount: nextCount,
          },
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

test('same browser + same blog repeatedly increments only once', async () => {
  process.env.VISITOR_HASH_SALT = 'blog-test-salt';
  const { client, state } = createMockViewsSupabase({ 'how-nextauth-works': 42 });
  const handler = createViewsHandler({
    getSupabase: () => client,
    isRateLimitedFn: () => false,
  });

  const visitorId = '11111111-2222-4333-8444-555555555555';
  const slug = 'how-nextauth-works';

  for (let i = 0; i < 4; i++) {
    const { res, result } = createMockRes();
    await handler(makeReq({ body: { slug, visitorId } }), res);
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.slug, slug);
    assert.equal(result.body.viewCount, 43);
  }

  assert.equal(state.blogCounts.get(slug), 43);
  assert.equal(state.uniqueViews.size, 1);
  // Raw visitorId is never stored
  const expectedHash = hashBlogVisitorId('blog-test-salt', visitorId);
  assert.equal(state.uniqueViews.has(`${slug}::${visitorId}`), false);
  assert.equal(state.uniqueViews.has(`${slug}::${expectedHash}`), true);
});

test('same browser + different blogs increments each blog once', async () => {
  process.env.VISITOR_HASH_SALT = 'blog-test-salt';
  const { client, state } = createMockViewsSupabase({ 'blog-one': 5, 'blog-two': 12 });
  const handler = createViewsHandler({
    getSupabase: () => client,
    isRateLimitedFn: () => false,
  });

  const visitorId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

  const r1 = createMockRes();
  await handler(makeReq({ body: { slug: 'blog-one', visitorId } }), r1.res);
  assert.equal(r1.result.body.viewCount, 6);

  const r2 = createMockRes();
  await handler(makeReq({ body: { slug: 'blog-two', visitorId } }), r2.res);
  assert.equal(r2.result.body.viewCount, 13);

  // Re-visiting blog-one still stays at 6
  const r3 = createMockRes();
  await handler(makeReq({ body: { slug: 'blog-one', visitorId } }), r3.res);
  assert.equal(r3.result.body.viewCount, 6);

  assert.equal(state.blogCounts.get('blog-one'), 6);
  assert.equal(state.blogCounts.get('blog-two'), 13);
  assert.equal(state.uniqueViews.size, 2);
});

test('different browsers + same blog each count once', async () => {
  process.env.VISITOR_HASH_SALT = 'blog-test-salt';
  const { client, state } = createMockViewsSupabase({ 'mcp-guide': 10 });
  const handler = createViewsHandler({
    getSupabase: () => client,
    isRateLimitedFn: () => false,
  });

  const visitors = ['browser-one-uuid-001', 'browser-two-uuid-002', 'browser-three-uuid-003'];
  for (let i = 0; i < visitors.length; i++) {
    const { res, result } = createMockRes();
    await handler(makeReq({ body: { slug: 'mcp-guide', visitorId: visitors[i] } }), res);
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.viewCount, 11 + i);
  }

  assert.equal(state.blogCounts.get('mcp-guide'), 13);
  assert.equal(state.uniqueViews.size, 3);
});

test('same visitor ID with different IP and User-Agent increments only once', async () => {
  process.env.VISITOR_HASH_SALT = 'blog-test-salt';
  const { client, state } = createMockViewsSupabase({ 'linux-commands': 20 });
  const handler = createViewsHandler({
    getSupabase: () => client,
    isRateLimitedFn: () => false,
  });

  const visitorId = 'network-roaming-uuid-9999';

  const first = createMockRes();
  await handler(
    makeReq({
      headers: {
        host: 'codewithrahul.vercel.app',
        'x-forwarded-for': '198.51.100.1',
        'user-agent': 'Desktop Chrome',
      },
      body: { slug: 'linux-commands', visitorId },
    }),
    first.res,
  );
  assert.equal(first.result.body.viewCount, 21);

  const second = createMockRes();
  await handler(
    makeReq({
      headers: {
        host: 'codewithrahul.vercel.app',
        'x-forwarded-for': '198.51.100.88',
        'user-agent': 'Mobile Safari / VPN',
      },
      body: { slug: 'linux-commands', visitorId },
    }),
    second.res,
  );
  assert.equal(second.result.statusCode, 200);
  assert.equal(second.result.body.viewCount, 21);
  assert.equal(state.blogCounts.get('linux-commands'), 21);
});

test('concurrent duplicate requests for same blog and visitor increment only once', async () => {
  process.env.VISITOR_HASH_SALT = 'blog-test-salt';
  const { client, state } = createMockViewsSupabase({ 'rag-ai-chatbot': 99 });
  const handler = createViewsHandler({
    getSupabase: () => client,
    isRateLimitedFn: () => false,
  });

  const visitorId = 'concurrent-blog-visitor-1234';
  const responses = await Promise.all(
    Array.from({ length: 6 }, async () => {
      const { res, result } = createMockRes();
      await handler(makeReq({ body: { slug: 'rag-ai-chatbot', visitorId } }), res);
      return result;
    }),
  );

  for (const r of responses) {
    assert.equal(r.statusCode, 200);
    assert.equal(r.body.viewCount, 100);
  }
  assert.equal(state.blogCounts.get('rag-ai-chatbot'), 100);
  assert.equal(state.uniqueViews.size, 1);
});

test('invalid or missing visitorId and invalid blog slug return 400 safely', async () => {
  process.env.VISITOR_HASH_SALT = 'blog-test-salt';
  const { client, state } = createMockViewsSupabase({ 'valid-slug': 30 });
  const handler = createViewsHandler({
    getSupabase: () => client,
    isRateLimitedFn: () => false,
  });

  const invalidCases = [
    { slug: '', visitorId: 'valid-visitor-1234' },
    { slug: 'invalid slug with spaces!', visitorId: 'valid-visitor-1234' },
    { slug: 'valid-slug', visitorId: '' },
    { slug: 'valid-slug', visitorId: 'short' },
    { slug: 'valid-slug', visitorId: 'bad id!' },
  ];

  for (const body of invalidCases) {
    const { res, result } = createMockRes();
    await handler(makeReq({ body }), res);
    assert.equal(result.statusCode, 400);
    assert.equal(typeof result.body.error, 'string');
  }

  assert.equal(state.blogCounts.get('valid-slug'), 30);
  assert.equal(state.uniqueViews.size, 0);
});

test('localhost requests do not increment production view counts', async () => {
  process.env.VISITOR_HASH_SALT = 'blog-test-salt';
  const { client, state } = createMockViewsSupabase({ 'existing-post': 75 });
  const handler = createViewsHandler({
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
      body: { slug: 'existing-post', visitorId: 'local-dev-visitor-1234' },
    }),
    res,
  );

  assert.equal(result.statusCode, 200);
  assert.equal(result.body.viewCount, 75);
  assert.equal(state.blogCounts.get('existing-post'), 75);
  assert.equal(state.uniqueViews.size, 0);
});

test('missing VISITOR_HASH_SALT returns 500 safely without mutating existing counts', async () => {
  const prevSalt = process.env.VISITOR_HASH_SALT;
  delete process.env.VISITOR_HASH_SALT;
  try {
    const { client, state } = createMockViewsSupabase({ 'existing-post': 55 });
    const handler = createViewsHandler({
      getSupabase: () => client,
      isRateLimitedFn: () => false,
    });

    const { res, result } = createMockRes();
    await handler(makeReq({ body: { slug: 'existing-post', visitorId: 'valid-visitor-1234' } }), res);
    assert.equal(result.statusCode, 500);
    assert.equal(state.blogCounts.get('existing-post'), 55);
  } finally {
    if (prevSalt !== undefined) process.env.VISITOR_HASH_SALT = prevSalt;
  }
});
