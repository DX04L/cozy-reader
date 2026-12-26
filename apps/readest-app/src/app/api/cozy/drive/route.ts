import { NextRequest, NextResponse } from 'next/server';
import { isCozyDriveKind } from '@/services/cozyDriveConnect';
import {
  forgetDrive,
  keepableDrives,
  keepDrive,
  listDrives,
  openDrive,
  VaultError,
} from '@/services/cozyDriveVault';

const answer = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Which drives can be connected once for all browsers. Depends on the Worker's secrets. */
export const GET = () => answer({ keepable: keepableDrives() });

/** The login is in a header, which no other site can send for someone. */
export async function POST(request: NextRequest) {
  const idToken = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  try {
    const { action, kind, code, verifier } = (await request.json()) as Record<string, unknown>;
    if (action === 'list') return answer(await listDrives(idToken));
    if (!isCozyDriveKind(kind)) return answer({ error: 'failed' }, 400);
    if (action === 'open') return answer(await openDrive(idToken, kind));
    if (action === 'forget') {
      await forgetDrive(idToken, kind);
      return answer({});
    }
    if (action === 'keep' && typeof code === 'string' && typeof verifier === 'string') {
      const origin = request.headers.get('origin') ?? '';
      return answer(await keepDrive(idToken, kind, { code, verifier, origin }));
    }
    return answer({ error: 'failed' }, 400);
  } catch (error) {
    if (error instanceof VaultError && error.reason !== 'unavailable')
      return answer({ error: error.reason }, error.reason === 'signed_out' ? 401 : 409);
    // Never the request: it holds the login.
    console.error('Kept drive unavailable:', error instanceof Error ? error.message : error);
    return answer({ error: 'unavailable' }, 503);
  }
}
