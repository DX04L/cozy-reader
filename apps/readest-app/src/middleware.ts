import { NextRequest, NextResponse } from 'next/server';
import { HOST_ORIGINS } from '@/services/cozyHost';
import { isCozyPrivateMode } from '@/services/cozyPrivacy';

const allowedOrigins = [
  'https://web.readest.com',
  'https://tauri.localhost',
  'http://tauri.localhost',
  'http://localhost:3000',
  'http://localhost:3001',
  'tauri://localhost',
];

const corsOptions = {
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

export function middleware(request: NextRequest) {
  const isApi = request.nextUrl.pathname.startsWith('/api/');

  if (isApi) {
    const origin = request.headers.get('origin') ?? '';
    const isAllowedOrigin = allowedOrigins.includes(origin);

    if (request.method === 'OPTIONS') {
      // Echo the requested headers rather than answering `*`: the Fetch spec
      // excludes `Authorization` from wildcard matching in the browser's
      // preflight cache, so a wildcard answer forces a fresh OPTIONS round
      // trip before every authenticated API call despite Max-Age.
      const requestedHeaders = request.headers.get('access-control-request-headers');
      const preflightHeaders = new Headers({
        ...corsOptions,
        'Access-Control-Allow-Headers': requestedHeaders || 'Authorization, Content-Type',
        Vary: 'Origin, Access-Control-Request-Headers',
        ...(isAllowedOrigin && { 'Access-Control-Allow-Origin': origin }),
      });

      return new NextResponse(null, {
        status: 200,
        headers: preflightHeaders,
      });
    }

    const response = NextResponse.next();

    if (isAllowedOrigin) {
      response.headers.set('Access-Control-Allow-Origin', origin);
    }

    Object.entries(corsOptions).forEach(([key, value]) => {
      response.headers.set(key, value);
    });

    return response;
  }

  // Cross-origin isolation enables SharedArrayBuffer, which the Turso WASM
  // thread pool requires (initThreadPool hangs without it). Set on every
  // document response, not just /api/* — `crossOriginIsolated` is a property
  // of the top-level browsing context, determined by the document's headers.
  const response = NextResponse.next();
  const path = request.nextUrl.pathname;
  // Google sign-in opens a popup and a cross-origin helper frame, which an isolated page
  // cuts off. Nothing on the sign-in page needs SharedArrayBuffer.
  if (isCozyPrivateMode() && path === '/auth') {
    response.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    return response;
  }
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  // The prerendered pages allow a browser to show a month-old copy first. After a deploy that copy
  // asks for scripts that are gone, so always fetch the page.
  if (isCozyPrivateMode())
    response.headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
  // The /s share landing embeds the book cover via an <img> that redirects to a
  // cross-origin R2 presigned URL. Under COEP: require-corp the browser blocks
  // that image, because R2 can't attach a Cross-Origin-Resource-Policy header to
  // a presigned GET. `credentialless` keeps the page cross-origin isolated — so
  // EnvContext can still boot the Turso replica (SharedArrayBuffer) here when the
  // user has sync enabled — while dropping the CORP requirement for no-cors
  // subresources, letting the cover load with no client-side change. Every other
  // route keeps the stricter require-corp.
  const coep = path === '/s' || path.startsWith('/s/') ? 'credentialless' : 'require-corp';
  response.headers.set('Cross-Origin-Embedder-Policy', coep);
  if (path === '/clc-logout')
    response.headers.set('Content-Security-Policy', `frame-ancestors ${HOST_ORIGINS.join(' ')}`);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.json).*)'],
};
