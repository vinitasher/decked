/* Reviewed model routing for generated flashcard content. */

export const PRIMARY_MODEL = 'gpt-5.6-luna';
export const FALLBACK_MODEL = 'deepseek-v4.1-flash';
export const API_MODEL_SEQUENCE = [PRIMARY_MODEL, FALLBACK_MODEL];
export const CARD_MODEL_SEQUENCE = [
  PRIMARY_MODEL,
  FALLBACK_MODEL,
  FALLBACK_MODEL,
  FALLBACK_MODEL
];
export const CLI_MODEL_SEQUENCE = [
  PRIMARY_MODEL,
  `opencode-go/${FALLBACK_MODEL}`
];

/* OpenCode Go rejects chat requests that do not carry an x-opencode-session
   header (400 MissingSessionID) and asks clients to identify themselves with
   their own user agent. One session id covers one card or entry, including
   its retries, so the provider can route and cache them together. */
export const OPENCODE_CHAT_URL = 'https://opencode.ai/zen/go/v1/chat/completions';
export const OPENCODE_USER_AGENT = 'decked/1.0';

/* The request fields that keep a model from thinking at length. OpenCode Go
   answers 400 when a GPT model is sent `thinking`; those take an effort. */
export function thinkingOptions(model) {
  return model.startsWith('gpt-')
    ? { reasoning_effort: 'low' }
    : { thinking: { type: 'disabled' } };
}

export function newOpencodeSessionId() {
  return `decked-${crypto.randomUUID()}`;
}

export function opencodeHeaders(apiKey, sessionId) {
  return {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'User-Agent': OPENCODE_USER_AGENT,
    'x-opencode-session': sessionId
  };
}
