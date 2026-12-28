// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, POST } from '@/app/api/cozy/pinky/route';

const use = vi.hoisted(() => ({ count: 0, signedOut: false, documents: [] as string[] }));
vi.mock('@/services/cozyDriveVault', () => {
  class VaultError extends Error {
    constructor(readonly reason: string) {
      super(reason);
    }
  }
  return {
    VaultError,
    admitLogin: async () => {
      if (use.signedOut) throw new VaultError('signed_out');
      return {
        uid: 'ann',
        documents: 'https://firestore.example/v1/projects/p/databases/(default)/documents',
        request: async (_url: string, body: { writes: [{ transform: { document: string } }] }) => {
          use.documents.push(body.writes[0].transform.document);
          return Response.json({
            writeResults: [{ transformResults: [{ integerValue: String(++use.count) }] }],
          });
        },
      };
    },
  };
});

const URL_ = 'https://cozy-reader.example/api/cozy/pinky';
const post = (body: unknown, headers: Record<string, string> = { authorization: 'Bearer login' }) =>
  POST(new NextRequest(URL_, { method: 'POST', body: JSON.stringify(body), headers }));

describe('/api/cozy/pinky', () => {
  const upstream = vi.fn();
  beforeEach(() => {
    upstream.mockReset();
    Object.assign(use, { count: 0, signedOut: false, documents: [] });
    vi.stubGlobal('fetch', upstream);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('passes the question and the login on, always as the ebook assistant', async () => {
    upstream.mockResolvedValue(Response.json({ ok: true, message: '恩典' }));
    const response = await post({ word: 'grace', mode: 'explain', app: 'desktop' });
    expect(await response.json()).toEqual({ ok: true, message: '恩典' });
    const [url, init] = upstream.mock.calls[0]!;
    expect(url).toBe('https://linfamily.pages.dev/api/pinky-assistant');
    expect(init.headers.Authorization).toBe('Bearer login');
    expect(JSON.parse(init.body)).toEqual({ word: 'grace', mode: 'explain', app: 'ebook' });
  });

  it('keeps a refusal, and never asks without a login', async () => {
    upstream.mockResolvedValue(Response.json({ ok: false, error: 'not_member' }, { status: 403 }));
    const refused = await post({ word: 'x' });
    expect([refused.status, (await refused.json()).error]).toEqual([403, 'not_member']);
    upstream.mockClear();
    expect((await post({ word: 'x' }, {})).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('stops asking the AI after 50 questions a day', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-28T17:00:00Z') });
    use.count = 49;
    upstream.mockResolvedValue(Response.json({ ok: true, message: 'a' }));
    expect((await post({ word: 'x' })).status).toBe(200);
    const refused = await post({ word: 'x' });
    expect([refused.status, (await refused.json()).error]).toEqual([429, 'daily_limit']);
    expect(upstream).toHaveBeenCalledOnce();
    // Already the next day in Taiwan.
    expect(use.documents[0]).toMatch(/^projects\/p\/.*\/pinkyUse\/ann_2026-12-29$/);
    vi.useRealTimers();
  });

  it('refuses a login that was blocked, before asking', async () => {
    use.signedOut = true;
    expect((await post({ word: 'x' })).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('answers 502 when LinFamily is down or answers with a page', async () => {
    upstream.mockRejectedValueOnce(new TypeError('network'));
    expect((await post({ word: 'x' })).status).toBe(502);
    upstream.mockResolvedValueOnce(new Response('<html>'));
    expect((await post({ word: 'x' })).status).toBe(502);
  });

  it('plays an answer as same-origin audio', async () => {
    upstream.mockResolvedValue(new Response('mp3'));
    const response = await GET(
      new NextRequest(`${URL_}?q=${encodeURIComponent('你好')}&lang=zh-TW`),
    );
    expect(response.headers.get('content-type')).toBe('audio/mpeg');
    expect(new URL(upstream.mock.calls[0]![0]).searchParams.get('q')).toBe('你好');
    expect((await GET(new NextRequest(URL_))).status).toBe(400);
  });
});
