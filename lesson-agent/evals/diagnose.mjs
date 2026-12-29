// Temporary: which request shapes does OpenCode accept for the writer model?
import { OPENCODE_CHAT_URL, PRIMARY_MODEL, FALLBACK_MODEL, newOpencodeSessionId, opencodeHeaders } from '../../functions/shared/model-routing.js';
import { buildLessonPrompt, validateLesson } from '../../functions/shared/learn.js';
import { readFileSync, readdirSync } from 'node:fs';

const off = { thinking: { type: 'disabled' } };
const ok = 'Reply with the JSON {"ok":true} and nothing else.';
const dir = new URL('./plans/', import.meta.url);
const file = readdirSync(dir)[0];
const saved = JSON.parse(readFileSync(new URL(file, dir)));
const plan = saved.plan || saved;
const concept = plan.concepts[0];
const long = buildLessonPrompt(plan, concept);
async function call(label, model, prompt, extra) {
  const t = Date.now();
  try {
    const r = await fetch(OPENCODE_CHAT_URL, { method: 'POST', headers: opencodeHeaders(process.env.OPENCODE_API_KEY, newOpencodeSessionId()),
      body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], max_tokens: 8192, ...extra }), signal: AbortSignal.timeout(120000) });
    const text = await r.text();
    let note = text.slice(0, 260);
    if (r.ok) {
      const c = JSON.parse(text); const out = c.choices?.[0]?.message?.content || '';
      let valid = '';
      if (prompt === long) { try { validateLesson(JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)), concept); valid = 'valid lesson'; } catch (e) { valid = `invalid: ${e.message}`; } }
      note = `${c.choices?.[0]?.finish_reason} chars=${out.length} usage=${JSON.stringify(c.usage)} ${valid}`;
    }
    console.log(`DIAG ${label} | ${model} | HTTP ${r.status} | ${Date.now() - t} ms | ${note}`);
  } catch (e) { console.log(`DIAG ${label} | ${model} | ${e.name}: ${e.message} | ${Date.now() - t} ms`); }
}
await Promise.all([
  call('as Decked sends it', PRIMARY_MODEL, ok, { temperature: 0.4, ...off }),
  call('no thinking field', PRIMARY_MODEL, ok, { temperature: 0.4 }),
  call('no thinking, no temperature', PRIMARY_MODEL, ok, {}),
  call('effort none', PRIMARY_MODEL, ok, { temperature: 0.4, reasoning_effort: 'none' }),
  call('effort low', PRIMARY_MODEL, ok, { reasoning_effort: 'low' }),
  call('lesson, no thinking field', PRIMARY_MODEL, long, { temperature: 0.4 }),
  call('lesson, no thinking, no temperature', PRIMARY_MODEL, long, {}),
  call('lesson, effort none', PRIMARY_MODEL, long, { reasoning_effort: 'none' }),
  call('lesson, effort low', PRIMARY_MODEL, long, { reasoning_effort: 'low' }),
  call('lesson, as Decked sends it', FALLBACK_MODEL, long, { temperature: 0.4, ...off }),
]);
