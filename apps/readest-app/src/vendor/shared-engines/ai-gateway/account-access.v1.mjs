/* account-access.v1.mjs — server-only, per-account authorization/routing for ai-gateway.
 * The host must supply a VERIFIED account (never browser-supplied flags), its own
 * credential vault and an atomic shared quota reservation. No database or provider
 * credentials are embedded here. Do not import into browser bundles.
 */
import { callAI, isAIConfigured } from './ai-gateway.v1.js';

const denied = (why, source = 'none') => ({ok:false,source,why,value:null,text:'',model:'',usage:{in:0,out:0}});

async function run(env, options, source) {
  if (!isAIConfigured(env)) return denied('not_configured', source);
  const r = await callAI(env, options);
  // Provider error details can contain secrets or request data. Never return them
  // to a host API caller; only the gateway's normalized reason is propagated.
  return {ok:r.ok,source,why:r.why,value:r.value,text:r.text,model:r.model,usage:r.usage};
}

/**
 * account: {uid, active, eligible, sharedAi}, trusted server-side values.
 * adapters:
 *   personalEnv(uid): provider env, or exactly null if no personal credential;
 *   sharedEnv(): provider env or null, server-only;
 *   reserveShared(uid): atomic per-user AND global quota reservation, true if
 *     reserved, false if exhausted. Throw on unavailable quota store.
 * options: server-controlled ai-gateway options; validate client content first.
 *
 * Own credential wins even when incorrect or over quota; NEVER spend shared
 * quota as a fallback. Missing eligibility and authorization fail closed.
 */
export async function callAccountAI(account, adapters, options) {
  if (!account || typeof account.uid !== 'string' || !account.uid.trim() || account.active !== true)
    return denied('not_authorized');
  if (account.eligible !== true) return denied('not_eligible');
  let source = 'none';
  try {
    const personal = await adapters.personalEnv(account.uid);
    if (personal !== null) {
      source = 'personal';
      return await run(personal, options, source);
    }
    if (account.sharedAi !== true) return denied('not_configured');
    source = 'shared';
    const shared = await adapters.sharedEnv();
    if (shared === null || !isAIConfigured(shared)) return denied('not_configured',source);
    const reserved = await adapters.reserveShared(account.uid);
    if (reserved === false) return denied('daily_limit',source);
    if (reserved !== true) return denied('service',source);
    return await run(shared,options,source);
  } catch {
    // Do not log or return credential-vault/provider exception messages.
    return denied('service',source);
  }
}
