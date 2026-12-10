// One model call. Anthropic's Messages API or any OpenAI-compatible /chat/completions endpoint
// (OpenAI, Ollama, vLLM, LM Studio...). Plain fetch, no SDK. Or pass your own function.
// The reply is requested as a forced tool call so its shape is structured; the server still
// parses tolerantly and validates every field, so a model that ignores the tool still works.
// No temperature is sent: some current models (e.g. Claude Haiku 5.5) reject non-default sampling.

const REPLY_TOOL = {
  name: 'reply',
  description: 'Send the guide reply.',
  schema: {
    type: 'object',
    properties: {
      status: { type: 'string', enum: ['answered', 'unavailable', 'unknown', 'out_of_scope'] },
      answer: { type: 'string' },
      sources: { type: 'array', items: { type: 'string' } },
      steps: {
        anyOf: [
          { type: 'null' },
          { type: 'object', properties: { type: { type: 'string', enum: ['task', 'element', 'route'] }, id: { type: 'string' }, path: { type: 'string' } }, required: ['type'] },
        ],
      },
    },
    required: ['status', 'answer', 'sources', 'steps'],
  },
};

/**
 * @param {object} model
 * @param {'anthropic'|'openai'} [model.provider]
 * @param {string} [model.baseURL]
 * @param {string} [model.apiKey]
 * @param {string} [model.name]
 * @param {number} [model.timeoutMs]
 * @param {boolean} [model.structuredOutput] default true; set false for endpoints without tool calling
 * @param {(input:{system:string,user:string})=>Promise<string>} [model.call] custom caller (tests, other providers)
 */
export function makeModelCaller(model) {
  if (typeof model?.call === 'function') return model.call;
  const provider = model?.provider ?? 'openai';
  const timeoutMs = model?.timeoutMs ?? 20000;
  const structured = model?.structuredOutput !== false;
  if (!model?.name) throw new Error('model.name is required');

  if (provider === 'anthropic') {
    const base = (model.baseURL ?? 'https://api.anthropic.com').replace(/\/$/, '');
    return async ({ system, user }) => {
      const body = { model: model.name, max_tokens: 600, system, messages: [{ role: 'user', content: user }] };
      if (structured) {
        body.tools = [{ name: REPLY_TOOL.name, description: REPLY_TOOL.description, input_schema: REPLY_TOOL.schema }];
        body.tool_choice = { type: 'tool', name: REPLY_TOOL.name };
      }
      const res = await fetch(`${base}/v1/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': model.apiKey ?? '', 'anthropic-version': '2023-06-01' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`model call failed: HTTP ${res.status}`);
      const content = (await res.json()).content ?? [];
      const call = content.find((c) => c.type === 'tool_use');
      if (call) return call.name === REPLY_TOOL.name ? JSON.stringify(call.input) : '';
      return content.filter((c) => c.type === 'text').map((c) => c.text).join('');
    };
  }

  const base = (model.baseURL ?? 'https://api.openai.com/v1').replace(/\/$/, '');
  return async ({ system, user }) => {
    const body = { model: model.name, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] };
    if (structured) {
      body.tools = [{ type: 'function', function: { name: REPLY_TOOL.name, description: REPLY_TOOL.description, parameters: REPLY_TOOL.schema } }];
      body.tool_choice = { type: 'function', function: { name: REPLY_TOOL.name } };
    }
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(model.apiKey ? { authorization: `Bearer ${model.apiKey}` } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`model call failed: HTTP ${res.status}`);
    const msg = (await res.json()).choices?.[0]?.message ?? {};
    const call = msg.tool_calls?.[0]?.function;
    if (call) return call.name === REPLY_TOOL.name ? call.arguments ?? '' : '';
    return msg.content ?? '';
  };
}
