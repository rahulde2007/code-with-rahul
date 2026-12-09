import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface ApiRequest {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
  on?: (event: string, listener: (...args: any[]) => void) => void;
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  setHeader(name: string, value: string): void;
  json(body: unknown): void;
}

export const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
export const SLUG_REGEX = /^[a-zA-Z0-9_-]{1,200}$/;
export const VISITOR_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

const MAX_BODY_BYTES = 64 * 1024;

// Cache Supabase admin client instance across warm serverless invocations
let cachedClient: SupabaseClient | null = null;

export function getAdminSupabase(): SupabaseClient {
  if (cachedClient) return cachedClient;

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error('Supabase admin credentials (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) are missing.');
  }

  cachedClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedClient;
}

// In-memory IP rate limiter
interface RateLimitEntry {
  count: number;
  resetTime: number;
}
const rateLimitMap = new Map<string, RateLimitEntry>();

export function isRateLimited(ip: string, limit = 60, windowMs = 60 * 1000): boolean {
  const now = Date.now();

  // Prune map if large
  if (rateLimitMap.size > 5000) {
    for (const [key, entry] of Array.from(rateLimitMap.entries())) {
      if (entry.resetTime < now) {
        rateLimitMap.delete(key);
      }
    }
  }

  const record = rateLimitMap.get(ip);
  if (!record || record.resetTime < now) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + windowMs });
    return false;
  }

  if (record.count >= limit) {
    return true;
  }

  record.count += 1;
  return false;
}

export function getClientIp(req: ApiRequest): string {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (forwarded) {
    const rawIp = Array.isArray(forwarded) ? forwarded[0] : forwarded.split(',')[0];
    return rawIp.trim();
  }
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  if (Array.isArray(realIp) && typeof realIp[0] === 'string' && realIp[0].trim()) {
    return realIp[0].trim();
  }
  return req.socket?.remoteAddress || '127.0.0.1';
}

export function isLocalhostRequest(req: ApiRequest): boolean {
  const rawHost = req.headers?.host;
  const hostHeader = Array.isArray(rawHost) ? rawHost[0] ?? '' : rawHost ?? '';
  const hostname = hostHeader.trim().toLowerCase().replace(/:\d+$/, '');
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
}

export async function parseRequestBody(req: ApiRequest): Promise<Record<string, any>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, any>;
  }
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
      return {};
    }
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  // If req is a stream (e.g. Node IncomingMessage in Vite dev server)
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let aborted = false;

    req.on?.('data', (chunk: Buffer | string) => {
      if (aborted) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        aborted = true;
        resolve({});
        return;
      }
      chunks.push(buf);
    });
    req.on?.('end', () => {
      if (aborted) return;
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        const parsed = raw ? JSON.parse(raw) : {};
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      } catch {
        resolve({});
      }
    });
    req.on?.('error', () => resolve({}));
  });
}

export function parseRequestQuery(req: ApiRequest): Record<string, string> {
  if (req.query && typeof req.query === 'object') {
    const result: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.query)) {
      if (typeof v === 'string') result[k] = v;
      else if (Array.isArray(v) && typeof v[0] === 'string') result[k] = v[0];
    }
    return result;
  }
  if (req.url) {
    try {
      const url = new URL(req.url, 'http://localhost');
      const result: Record<string, string> = {};
      for (const [k, v] of Array.from(url.searchParams.entries())) {
        result[k] = v;
      }
      return result;
    } catch {
      return {};
    }
  }
  return {};
}
