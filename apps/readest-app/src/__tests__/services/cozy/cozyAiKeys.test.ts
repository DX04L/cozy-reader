import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/cozy/assistant/route';
import type { NextRequest } from 'next/server';

const KEY = 'AQ.test-key_0123456789-abcd';
type Fields = Record<string, { stringValue: string }>;
type Write = { update: { name: string; fields: Fields }; updateMask: { fieldPaths: string[] } };
type GeminiCall = { url: string; key: string; body: { contents: { parts: { text: string }[] }[] } };

// The Firestore documents, and what Google answers.
let documents: Map<string, Fields>;
let admitted: number;
let gemini: () => Response;
let asked: GeminiCall[];

vi.mock('@/services/cozyEntry', () => ({
  cozyServiceAccount: () => ({ project_id: 'cozy-test' }),
  connectAsServer: async () => ({
    request: async (url: string, body?: { writes: [Write] }) => {
      if (!body) {
        const fields = documents.get(url.split('/documents/')[1]!);
        return fields ? Response.json({ fields }) : new Response(null, { status: 404 });
      }
      const [{ update, updateMask }] = body.writes;
      const path = update.name.split('/documents/')[1]!;
      const fields = { ...documents.get(path) };
      for (const field of updateMask.fieldPaths) {
        if (update.fields[field]) fields[field] = update.fields[field]!;
        else delete fields[field];
      }
      documents.set(path, fields);
      return Response.json({});
    },
  }),
}));

const says = (text: string) => () =>
  Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
const fails = (status: number) => () =>
  Response.json({ error: { message: `refused ${KEY}` } }, { status });

const call = async (uid: string, body: object) => {
  const response = await POST(
    new Request('https://cozy.example/api/cozy/assistant', {
      method: 'POST',
      headers: { Authorization: `Bearer x.${btoa(JSON.stringify({ sub: uid }))}.x` },
      body: JSON.stringify(body),
    }) as NextRequest,
  );
  const text = await response.text();
  // Whatever happens, no answer holds the key.
  expect(text).not.toContain(KEY);
  return { status: response.status, body: JSON.parse(text) };
};
const save = (uid = 'ann', more: object = {}) =>
  call(uid, { action: 'save', key: KEY, adult: true, ...more });
const ask = (uid = 'ann', question: object = { mode: 'explain', word: 'hesed' }) =>
  call(uid, { action: 'ask', question });

beforeEach(() => {
  documents = new Map();
  admitted = 404;
  gemini = says('OK');
  asked = [];
  vi.stubEnv('COZY_GOOGLE_CLIENT_SECRET', 'g-secret');
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.includes('/files/drive-access-check')) return new Response(null, { status: admitted });
    if (!url.startsWith('https://generativelanguage.googleapis.com/')) throw new Error(url);
    const key = new Headers(init!.headers).get('x-goog-api-key')!;
    asked.push({ url, key, body: JSON.parse(String(init!.body)) });
    return gemini();
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a reader's own Gemini key", () => {
  it('is tested, kept encrypted, and answers questions', async () => {
    expect((await save()).body).toEqual({ available: true, last4: 'abcd' });
    expect(JSON.stringify([...documents])).not.toContain(KEY);
    expect((await call('ann', { action: 'status' })).body.last4).toBe('abcd');

    gemini = says(' 慈愛。 ');
    expect((await ask()).body).toEqual({ message: '慈愛。' });
    expect(asked.at(-1)!.key).toBe(KEY);
    expect(asked.at(-1)!.url).not.toContain(KEY);
    expect(asked.at(-1)!.body.contents[0]!.parts[0]!.text).toContain('hesed');
  });

  it('is not kept when Google refuses it, or without being an adult', async () => {
    gemini = fails(400);
    expect(await save()).toEqual({ status: 409, body: { error: 'key' } });
    gemini = says('OK');
    expect((await save('ann', { adult: false })).body).toEqual({ error: 'not_adult' });
    expect((await save('ann', { key: 'not a key' })).body).toEqual({ error: 'key' });
    expect(documents.size).toBe(0);
  });

  it('is kept when only its quota is used up, which the reader is told', async () => {
    gemini = fails(429);
    expect((await save()).body.last4).toBe('abcd');
    expect(await ask()).toEqual({ status: 429, body: { error: 'quota' } });
  });

  it('is never used for, or opened by, another account', async () => {
    await save('ann');
    asked = [];
    expect((await ask('ben')).body).toEqual({ error: 'not_configured' });
    documents.set('aiKeys/ben', documents.get('aiKeys/ann')!);
    expect((await ask('ben')).body).toEqual({ error: 'not_configured' });
    expect(asked).toEqual([]);
  });

  it('is gone once deleted', async () => {
    await save();
    expect((await call('ann', { action: 'forget' })).body.last4).toBeNull();
    expect(documents.get('aiKeys/ann')).toEqual({});
    expect((await ask()).body).toEqual({ error: 'not_configured' });
  });
});

it('answers nobody whose login is refused', async () => {
  admitted = 403;
  for (const answer of [await save(), await ask(), await call('ann', { action: 'status' })])
    expect(answer).toEqual({ status: 401, body: { error: 'signed_out' } });
  expect(asked).toEqual([]);
});

it('sends at most 320 characters of the book, and refuses what is not a question', async () => {
  await save();
  await ask('ann', { mode: 'explain', word: '字'.repeat(400) });
  expect(asked.at(-1)!.body.contents[0]!.parts[0]!.text.match(/字{300,}/)![0]).toHaveLength(320);
  for (const question of [
    null,
    {},
    { mode: 'chat' },
    { mode: 'translate', word: 'a', language: 'x' },
  ])
    expect((await call('ann', { action: 'ask', question })).status).toBe(400);
});

it('logs neither the key nor the text when something breaks', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const info = vi.spyOn(console, 'log').mockImplementation(() => {});
  await save();
  gemini = () => {
    throw new Error(`lost ${KEY} hesed`);
  };
  expect((await ask()).status).toBe(503);
  const logged = JSON.stringify([...log.mock.calls, ...info.mock.calls]);
  expect(logged).not.toContain(KEY);
  expect(logged).not.toContain('hesed');
});
