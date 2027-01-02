/* ai-gateway.v1.js — 共用「呼叫 AI」閘道（Cloudflare Pages Functions／Workers，ESM）。
 * 所有站的 AI 功能都走這裡：以後換供應商、換金鑰、換模型名單、看用量，只改這一處。
 *
 *   import { callAI } from './ai-gateway.js';
 *   const r = await callAI(env, { task:'learn-coach', system, user, json:true, temperature:.45,
 *                                 maxOutputTokens:600, timeoutMs:4200, models:[…], accept: text => 驗證後的值或 null });
 *   r = { ok, value, text, model, why, errors:[{model,why,detail}], usage:{in,out} }
 *
 * 設定（Cloudflare 環境變數，都可選）：
 *   AI_PROVIDER / READING_AI_PROVIDER  供應商，預設 gemini（目前只實作 gemini；加新供應商只要在 PROVIDERS 加一個轉接器）
 *   GEMINI_API_KEY                      金鑰（機密）。換金鑰只改這個變數
 *   AI_MODELS                           逗號分隔，覆蓋各功能預設的模型名單（模型下架時一次全換）
 *   AI_USAGE                            KV 綁定。有綁就累計每日用量：u:YYYY-MM-DD:task → {calls,fail,in,out}（之後的後台讀這個）
 * why 代碼：not_configured / provider / quota / key / model / service / timeout / bad_output。
 * 版本 1.0.0（候選）。 */

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/models/';

function whyOfStatus(s) { return s === 429 ? 'quota' : (s === 400 || s === 401 || s === 403) ? 'key' : s === 404 ? 'model' : 'service'; }

const PROVIDERS = {
  gemini: {
    keyOf: env => env.GEMINI_API_KEY,
    async call(env, model, o, signal) {
      const parts = (o.parts || [{ text: o.user ?? '' }]).map(p => p.audio ? { inlineData: { mimeType: p.audio.mime, data: p.audio.data } } : { text: String(p.text ?? '') });
      const body = { contents: [{ role: 'user', parts }], generationConfig: { temperature: o.temperature ?? 0.5, maxOutputTokens: o.maxOutputTokens ?? 1024 } };
      if (o.system) body.systemInstruction = { parts: [{ text: o.system }] };
      if (o.json) body.generationConfig.responseMimeType = 'application/json';
      const res = await fetch(GEMINI + model + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': PROVIDERS.gemini.keyOf(env) }, body: JSON.stringify(body), signal });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, status: res.status, detail: String((d.error && d.error.message) || res.status).slice(0, 80) };
      const text = ((d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || []).filter(x => !x.thought).map(x => x.text || '').join('');
      const u = d.usageMetadata || {};
      return { ok: true, text, usage: { in: u.promptTokenCount || 0, out: u.candidatesTokenCount || 0 } };
    }
  }
};

async function record(env, task, r) {
  try {
    console.log(JSON.stringify({ ai: task || 'unknown', ok: r.ok, why: r.why || '', model: r.model || '', in: r.usage.in, out: r.usage.out }));
    const kv = env.AI_USAGE; if (!kv || !kv.get || !kv.put) return;
    const day = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10), k = 'u:' + day + ':' + (task || 'unknown');
    const cur = JSON.parse((await kv.get(k)) || '{"calls":0,"fail":0,"in":0,"out":0}');
    cur.calls++; if (!r.ok) cur.fail++; cur.in += r.usage.in; cur.out += r.usage.out;
    await kv.put(k, JSON.stringify(cur), { expirationTtl: 60 * 60 * 24 * 90 });
  } catch (e) { /* 記錄失敗不影響功能 */ }
}

/** 前置檢查用：目前設定的供應商是否已備齊金鑰（取代各檔自己判斷 GEMINI_API_KEY） */
export function isAIConfigured(env) {
  const name = String(env.AI_PROVIDER || env.READING_AI_PROVIDER || 'gemini');
  return Object.hasOwn(PROVIDERS, name) && !!PROVIDERS[name].keyOf(env);
}

export async function callAI(env, o) {
  const name = String(env.AI_PROVIDER || env.READING_AI_PROVIDER || 'gemini');
  const prov = Object.hasOwn(PROVIDERS, name) ? PROVIDERS[name] : null;
  const out = { ok: false, value: null, text: '', model: '', why: '', errors: [], usage: { in: 0, out: 0 } };
  if (!prov) { out.why = 'provider'; return out; }
  if (!prov.keyOf(env)) { out.why = 'not_configured'; return out; }
  const list = (env.AI_MODELS ? String(env.AI_MODELS).split(',').map(s => s.trim()).filter(Boolean) : null) || o.models || [];
  for (const model of list) {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), o.timeoutMs || 10000);
    try {
      const r = await prov.call(env, model, o, ac.signal);
      if (!r.ok) { const why = whyOfStatus(r.status); out.why = why; out.errors.push({ model, why, detail: r.detail }); continue; }
      out.usage.in += r.usage.in; out.usage.out += r.usage.out;
      let value = r.text.trim();
      if (o.accept) { try { value = o.accept(r.text); } catch (e) { value = null; } }
      if (value === null || value === undefined || value === false || (!o.accept && value === '')) { out.why = 'bad_output'; out.errors.push({ model, why: 'bad_output', detail: '空白或格式不對' }); continue; }
      out.ok = true; out.value = value; out.text = r.text; out.model = model; out.why = '';
      break;
    } catch (e) {
      const why = e && e.name === 'AbortError' ? 'timeout' : 'service'; out.why = why; out.errors.push({ model, why, detail: why === 'timeout' ? '逾時' : '連線失敗' });
    } finally { clearTimeout(timer); }
  }
  if (!out.ok && !out.why) out.why = 'service';
  await record(env, o.task, out);
  return out;
}
