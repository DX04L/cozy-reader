import { NextRequest, NextResponse } from 'next/server';
import { admitLogin, VaultError } from '@/services/cozyDriveVault';

// Pinky-L answers on LinFamily. Its pages can't be framed here (the reader is cross-origin
// isolated, see middleware.ts), so the reader talks to it through this route.
const PINKY = 'https://linfamily.pages.dev/api';
// A spoken question is the largest body: 20 seconds of audio.
const MAX_BODY = 1_050_000;
const TIMEOUT_MS = 30_000;
/** Questions one account can ask in a day (Taiwan time): the owner pays for the AI. */
const DAILY_LIMIT = 50;

/**
 * Counts this question and tells whether it is still within the day's limit. Kept in Firestore
 * `pinkyUse/{uid}_{day}`, which no rule opens to anyone.
 */
async function countQuestion(idToken: string): Promise<boolean> {
  const { uid, documents, request } = await admitLogin(idToken);
  const day = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
  const root = documents.slice(documents.indexOf('projects/'));
  const response = await request(`${documents}:commit`, {
    writes: [
      {
        transform: {
          document: `${root}/pinkyUse/${uid}_${day}`,
          fieldTransforms: [{ fieldPath: 'count', increment: { integerValue: '1' } }],
        },
      },
    ],
  });
  if (!response.ok) throw new Error('count_unavailable');
  const { writeResults } = (await response.json()) as {
    writeResults: { transformResults: { integerValue: string }[] }[];
  };
  return Number(writeResults[0]!.transformResults[0]!.integerValue) <= DAILY_LIMIT;
}

const answer = (error: string, status: number) =>
  NextResponse.json({ ok: false, error }, { status, headers: { 'Cache-Control': 'no-store' } });

/** Asks Pinky-L. LinFamily itself checks the reader's login, which is only passed on. */
export async function POST(request: NextRequest) {
  const authorization = request.headers.get('authorization');
  if (!authorization) return answer('missing_token', 401);
  try {
    const body = await request.text();
    if (body.length > MAX_BODY) return answer('request_too_large', 413);
    const question = JSON.parse(body) as object;
    if (!(await countQuestion(authorization.replace(/^Bearer /, ''))))
      return answer('daily_limit', 429);
    const response = await fetch(`${PINKY}/pinky-assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authorization },
      body: JSON.stringify({ ...question, app: 'ebook' }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return NextResponse.json(await response.json(), {
      status: response.status,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof VaultError && error.reason === 'signed_out')
      return answer('invalid_token', 401);
    // Never the request: it holds the login and the reader's text.
    console.error('Pinky-L unavailable:', error instanceof Error ? error.name : 'unknown');
    return answer('unavailable', 502);
  }
}

/** Reads an answer aloud. Same-origin, since the isolated page blocks audio of other sites. */
export async function GET(request: NextRequest) {
  const text = request.nextUrl.searchParams.get('q')?.slice(0, 180) ?? '';
  const lang = request.nextUrl.searchParams.get('lang') ?? '';
  if (!text) return answer('bad_request', 400);
  try {
    const response = await fetch(`${PINKY}/tts?${new URLSearchParams({ q: text, lang })}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return answer('unavailable', 502);
    return new NextResponse(response.body, {
      headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, max-age=3600' },
    });
  } catch {
    return answer('unavailable', 502);
  }
}
