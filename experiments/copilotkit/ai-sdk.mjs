// Optional Vercel AI SDK model caller. All domain-specific checks remain in createGuide.
export const replySchema = {
  type: 'object', additionalProperties: false,
  properties: {
    status: { type: 'string', enum: ['answered', 'unavailable', 'unknown', 'out_of_scope'] },
    answer: { type: 'string' },
    sources: { type: 'array', items: { type: 'string' } },
    steps: { anyOf: [
      { type: 'null' },
      { type: 'object', additionalProperties: false, properties: { type: { const: 'task' }, id: { type: 'string' } }, required: ['type', 'id'] },
      { type: 'object', additionalProperties: false, properties: { type: { const: 'element' }, id: { type: 'string' } }, required: ['type', 'id'] },
      { type: 'object', additionalProperties: false, properties: { type: { const: 'route' }, path: { type: 'string' } }, required: ['type', 'path'] },
    ] },
  },
  required: ['status', 'answer', 'sources', 'steps'],
};

export function createSdkModel({ generateText, output, model, timeoutMs = 20000, onUsage = () => {} }) {
  if (typeof generateText !== 'function' || !model || !output) throw new TypeError('SDK generator, output schema and model required');
  return { call: async ({ system, user }) => {
    const result = await generateText({ model, system, prompt: user, output, temperature: 0,
      maxOutputTokens: 600, maxRetries: 0, abortSignal: AbortSignal.timeout(timeoutMs) });
    if (!result.output || typeof result.output !== 'object') throw new Error('SDK returned no structured answer');
    onUsage(result.usage);
    return JSON.stringify(result.output);
  } };
}

export async function loadSdkModel(config) {
  const { generateText, Output, jsonSchema } = await import('ai');
  if (!config.name) throw new Error('model name required');
  let model;
  if (config.provider === 'anthropic') {
    const { createAnthropic } = await import('@ai-sdk/anthropic');
    const baseURL = config.baseURL ? config.baseURL.replace(/\/$/, '') + '/v1' : undefined;
    model = createAnthropic({ apiKey: config.apiKey, baseURL })(config.name);
  } else if (config.provider === 'openai') {
    const { createOpenAI } = await import('@ai-sdk/openai');
    model = createOpenAI({ apiKey: config.apiKey, baseURL: config.baseURL }).chat(config.name);
  } else throw new Error('unsupported provider');
  return createSdkModel({ ...config, generateText, model, output: Output.object({ schema: jsonSchema(replySchema) }) });
}
