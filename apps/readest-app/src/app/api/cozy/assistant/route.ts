import { NextRequest, NextResponse } from 'next/server';
import {
  aiKeyStatus,
  askAssistant,
  AssistantError,
  forgetAiKey,
  saveAiKey,
} from '@/services/cozyAiKeys';
import { VaultError } from '@/services/cozyDriveVault';
import type { AssistantQuestion, AssistantRefusal } from '@/services/cozyAssistantTypes';

// A question with its history is the largest body.
const MAX_BODY = 50_000;
const STATUS: Partial<Record<AssistantRefusal, number>> = {
  signed_out: 401,
  bad_request: 400,
  quota: 429,
  timeout: 504,
  unavailable: 503,
};

const answer = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const refusal = (error: AssistantRefusal) => answer({ error }, STATUS[error] ?? 409);

/** The login is in a header, which no other site can send for someone. */
export async function POST(request: NextRequest) {
  const idToken = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return refusal('bad_request');
    const body = JSON.parse(text) as Record<string, unknown>;
    if (body['action'] === 'status') return answer(await aiKeyStatus(idToken));
    if (body['action'] === 'forget') return answer(await forgetAiKey(idToken));
    if (body['action'] === 'save' && typeof body['key'] === 'string')
      return answer(await saveAiKey(idToken, body['key'].trim(), body['adult'] === true));
    if (body['action'] === 'ask')
      return answer({
        message: await askAssistant(idToken, (body['question'] ?? {}) as AssistantQuestion),
      });
    return refusal('bad_request');
  } catch (error) {
    if (error instanceof AssistantError) return refusal(error.reason);
    if (error instanceof VaultError)
      return refusal(error.reason === 'signed_out' ? 'signed_out' : 'unavailable');
    if (error instanceof SyntaxError) return refusal('bad_request');
    // Never the request or the message: they can hold the key, the login or the reader's text.
    console.error('AI assistant unavailable:', error instanceof Error ? error.name : 'unknown');
    return refusal('unavailable');
  }
}
