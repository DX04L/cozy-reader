// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';

const coep = (path: string) =>
  middleware(new NextRequest(`http://localhost:3000${path}`)).headers.get(
    'Cross-Origin-Embedder-Policy',
  );

describe('middleware CORS preflight', () => {
  const preflight = (requestedHeaders?: string) =>
    middleware(
      new NextRequest('https://web.readest.com/api/sync', {
        method: 'OPTIONS',
        headers: {
          origin: 'http://tauri.localhost',
          'access-control-request-method': 'POST',
          ...(requestedHeaders && { 'access-control-request-headers': requestedHeaders }),
        },
      }),
    );

  it('echoes the requested headers instead of a wildcard so the preflight cache covers Authorization', () => {
    // The Fetch spec excludes Authorization from wildcard matching in the
    // preflight cache, so `Allow-Headers: *` forces a fresh OPTIONS round trip
    // before every authenticated API call despite Max-Age (readest-web was
    // serving ~4M preflights/day because of this).
    const res = preflight('authorization,content-type');
    expect(res.headers.get('Access-Control-Allow-Headers')).toBe('authorization,content-type');
    expect(res.headers.get('Vary')).toContain('Access-Control-Request-Headers');
    expect(res.headers.get('Access-Control-Max-Age')).toBe('86400');
  });

  it('allows Authorization and Content-Type when the preflight requests no headers', () => {
    const res = preflight();
    expect(res.headers.get('Access-Control-Allow-Headers')).toBe('Authorization, Content-Type');
  });

  it('allows PATCH so the native apps can approve a pending Send to Readest sender', () => {
    // The apps call this API cross-origin, so the webview drops any method
    // missing from this list before the request reaches the route.
    const methods = preflight().headers.get('Access-Control-Allow-Methods')?.split(', ');
    expect(methods).toContain('PATCH');
  });
});

describe('middleware cross-origin isolation headers', () => {
  it('serves COEP credentialless on the /s share landing so the R2 cover <img> loads', () => {
    // The cover redirects to a cross-origin R2 URL that can't carry a CORP
    // header; credentialless keeps the page isolated while allowing it.
    expect(coep('/s')).toBe('credentialless');
    expect(coep('/s/Qmup0X1A8ovl2FmKJKA8mB')).toBe('credentialless');
  });

  it('keeps the stricter require-corp on every other document route', () => {
    expect(coep('/')).toBe('require-corp');
    expect(coep('/library')).toBe('require-corp');
    // Must not be caught by a naive startsWith('/s').
    expect(coep('/settings')).toBe('require-corp');
    expect(coep('/search')).toBe('require-corp');
  });

  it('always pairs COOP same-origin on document responses', () => {
    const res = middleware(new NextRequest('http://localhost:3000/s/tok'));
    expect(res.headers.get('Cross-Origin-Opener-Policy')).toBe('same-origin');
  });

  it('lets the Cozy sign-in page open the Google popup, and only that page', () => {
    const opener = (path: string) =>
      middleware(new NextRequest(`http://localhost:3000${path}`)).headers.get(
        'Cross-Origin-Opener-Policy',
      );
    expect(opener('/auth')).toBe('same-origin');
    vi.stubEnv('NEXT_PUBLIC_COZY_PRIVATE_MODE', 'true');
    expect(opener('/auth')).toBe('same-origin-allow-popups');
    expect(coep('/auth')).toBeNull();
    expect(opener('/library')).toBe('same-origin');
    // A browser must not show the page of an earlier deploy, whose scripts are gone.
    const page = middleware(new NextRequest('http://localhost:3000/library'));
    expect(page.headers.get('Cache-Control')).toBe('public, max-age=0, must-revalidate');
    vi.unstubAllEnvs();
  });

  it('does not put COEP on /api routes', () => {
    const res = middleware(new NextRequest('http://localhost:3000/api/share/tok'));
    expect(res.headers.get('Cross-Origin-Embedder-Policy')).toBeNull();
  });
});
