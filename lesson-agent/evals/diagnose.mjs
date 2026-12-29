// Temporary: which other models does this plan offer, and how fast do they use it up?
import { OPENCODE_CHAT_URL, newOpencodeSessionId, opencodeHeaders } from '../../functions/shared/model-routing.js';
const base = OPENCODE_CHAT_URL.replace('/chat/completions', '');
const h = opencodeHeaders(process.env.OPENCODE_API_KEY, newOpencodeSessionId());
const list = await (await fetch(`${base}/models`, { headers: h })).json();
const ids = (list.data || []).map(m => m.id);
console.log('DIAG models', ids.join(' '));
const pick = ids.filter(i => !/gpt|claude|gemini|deepseek|embed|decision|jev|free/i.test(i)).slice(0, 25);
await Promise.all(pick.map(async model => {
  try {
    const r = await fetch(OPENCODE_CHAT_URL, { method: 'POST', headers: h, signal: AbortSignal.timeout(40000),
      body: JSON.stringify({ model, messages: [{ role: 'user', content: 'What is 17*23? Reply with only the number.' }], max_tokens: 300, thinking: { type: 'disabled' } }) });
    const t = await r.text(); if (!r.ok) return console.log('DIAG', model, r.status, t.slice(0, 160));
    const c = JSON.parse(t); const o = c.usage.opencode || {};
    console.log('DIAG', model, JSON.stringify(c.choices[0].message.content), `in ${c.usage.prompt_tokens} out ${c.usage.completion_tokens} list ${o.list_cost} allowance ${o.allowance} factor ${(o.allowance / o.list_cost).toFixed(2)}`);
  } catch (e) { console.log('DIAG', model, e.message); }
}));
