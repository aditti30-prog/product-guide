// One model call. Anthropic's Messages API or any OpenAI-compatible /chat/completions endpoint
// (OpenAI, Ollama, vLLM, LM Studio...). Plain fetch, no SDK. Or pass your own function.

/**
 * @param {object} model
 * @param {'anthropic'|'openai'} [model.provider]
 * @param {string} [model.baseURL]
 * @param {string} [model.apiKey]
 * @param {string} [model.name]
 * @param {number} [model.timeoutMs]
 * @param {(input:{system:string,user:string})=>Promise<string>} [model.call] custom caller (tests, other providers)
 */
export function makeModelCaller(model) {
  if (typeof model?.call === 'function') return model.call;
  const provider = model?.provider ?? 'openai';
  const timeoutMs = model?.timeoutMs ?? 20000;
  if (!model?.name) throw new Error('model.name is required');

  if (provider === 'anthropic') {
    const base = (model.baseURL ?? 'https://api.anthropic.com').replace(/\/$/, '');
    return async ({ system, user }) => {
      const res = await fetch(`${base}/v1/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': model.apiKey ?? '', 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: model.name, max_tokens: 600, temperature: 0, system, messages: [{ role: 'user', content: user }] }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`model call failed: HTTP ${res.status}`);
      const data = await res.json();
      return (data.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('');
    };
  }

  const base = (model.baseURL ?? 'https://api.openai.com/v1').replace(/\/$/, '');
  return async ({ system, user }) => {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(model.apiKey ? { authorization: `Bearer ${model.apiKey}` } : {}) },
      body: JSON.stringify({ model: model.name, temperature: 0, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`model call failed: HTTP ${res.status}`);
    const data = await res.json();
    return data.choices?.[0]?.message?.content ?? '';
  };
}
