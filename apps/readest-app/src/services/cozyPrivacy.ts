// The isolated Cozy web deployment must never use upstream account credentials.
export const isCozyPrivateMode = () => process.env['NEXT_PUBLIC_COZY_PRIVATE_MODE'] === 'true';

export const COZY_DISABLED_AUTH_URL = 'https://pilot-auth.invalid';
export const COZY_DISABLED_API_URL = 'https://pilot-api.invalid';
export const COZY_DISABLED_AUTH_KEY = 'pilot-local-placeholder-not-a-secret';

export const rejectUpstreamRequest: typeof fetch = async () => {
  return new Response(
    JSON.stringify({ message: 'Upstream account service disabled in Cozy Reader' }),
    {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    },
  );
};
