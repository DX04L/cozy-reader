import { NextRequest, NextResponse } from 'next/server';
import { ENTRY_TOKEN_KEY } from '@/services/cozyHost';
import { exchangeSiteLogin } from '@/services/cozyEntry';
import { VERSE_KEY } from '@/services/cozyVerseCover';

/** Refusals an administrator has to fix; the person's own login is fine. */
const SETUP_REASONS = ['not_configured', 'service_account_refused', 'site_not_trusted'];

/**
 * A trusted site's page posts its login here as a form, so the token is never in an address.
 * The browser sets Origin itself, so another site cannot sign anyone in this way.
 */
export async function POST(request: NextRequest) {
  let customToken: string;
  let verse = '';
  try {
    const form = await request.formData();
    const token = form.get('token');
    verse = String(form.get('verse') ?? '');
    if (typeof token !== 'string') throw new Error('token_format');
    customToken = await exchangeSiteLogin(request.headers.get('origin') ?? '', token);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.warn('Trusted-site login refused:', reason);
    const entry = SETUP_REASONS.includes(reason) ? 'setup' : 'refused';
    return new NextResponse(null, {
      status: 303,
      headers: { Location: `/auth?entry=${entry}`, 'Cache-Control': 'no-store' },
    });
  }
  // Session storage rather than a cookie: inside the trusted site's frame, browsers drop ours.
  const nonce = crypto.randomUUID();
  // The waiting screen goes on with the verse that the site's page was showing.
  const carry = /^\d{1,3}$/.test(verse)
    ? `sessionStorage.setItem(${JSON.stringify(VERSE_KEY)},'${verse}:'+Date.now());`
    : '';
  const script = `${carry}sessionStorage.setItem(${JSON.stringify(ENTRY_TOKEN_KEY)},${JSON.stringify(customToken)});location.replace('/auth?entry=ready')`;
  return new NextResponse(
    `<!doctype html><meta charset="utf-8"><title>Cozy Reader</title><script nonce="${nonce}">${script}</script>`,
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'`,
      },
    },
  );
}
