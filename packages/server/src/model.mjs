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

  const base = (model.baseURL ?? (provider === 'anthropic' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1')).replace(/\/$/, '');
  async function post(path, headers, body) {
    const res = await fetch(base + path, {
      method: 'POST', headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`model call failed: HTTP ${res.status}`);
    return res.json();
  }
  if (provider === 'anthropic') {
    return async ({ system, user }) => {
      const data = await post('/v1/messages', { 'x-api-key': model.apiKey ?? '', 'anthropic-version': '2023-06-01' },
        { model: model.name, max_tokens: 600, system, messages: [{ role: 'user', content: user }] });
      return (data.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('');
    };
  }
  return async ({ system, user }) => {
    const data = await post('/chat/completions', model.apiKey ? { authorization: `Bearer ${model.apiKey}` } : {},
      { model: model.name, temperature: 0, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] });
    return data.choices?.[0]?.message?.content ?? '';
  };
}
