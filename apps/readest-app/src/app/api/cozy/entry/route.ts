import { NextRequest, NextResponse } from 'next/server';
import { exchangeSiteLogin } from '@/services/cozyEntry';

const COOKIE = '__Host-cozy-entry';
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'strict', path: '/' } as const;

/**
 * A trusted site's page posts its login here as a form, so the token is never in an address.
 * The browser sets Origin itself, so another site cannot sign anyone in this way.
 */
export async function POST(request: NextRequest) {
  let result = 'refused';
  let customToken = '';
  try {
    const token = (await request.formData()).get('token');
    if (typeof token !== 'string') throw new Error('token_format');
    customToken = await exchangeSiteLogin(request.headers.get('origin') ?? '', token);
    result = 'ready';
  } catch (error) {
    console.warn('Trusted-site login refused:', error instanceof Error ? error.message : error);
  }
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: `/auth?entry=${result}`, 'Cache-Control': 'no-store' },
  });
  if (customToken) response.cookies.set(COOKIE, customToken, { ...cookieOptions, maxAge: 60 });
  return response;
}

/** Hands the login to our own sign-in page, once. */
export async function PUT(request: NextRequest) {
  const token = request.cookies.get(COOKIE)?.value ?? null;
  const response = NextResponse.json({ token }, { headers: { 'Cache-Control': 'no-store' } });
  response.cookies.set(COOKIE, '', { ...cookieOptions, maxAge: 0 });
  return response;
}
