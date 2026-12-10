// One model call. Native JSON schema where supported; explicit legacy tool/text modes.
// Provider compatibility is a configuration contract, not a question-specific retry.
const REPLY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    status: { type: 'string', enum: ['answered', 'unavailable', 'unknown', 'out_of_scope'] },
    answer: { type: 'string' },
    sources: { type: 'array', items: { type: 'string' } },
    steps: {
      anyOf: [
        { type: 'null' },
        { type: 'object', additionalProperties: false, properties: { type: { type: 'string', enum: ['task', 'element'] }, id: { type: 'string' } }, required: ['type', 'id'] },
        { type: 'object', additionalProperties: false, properties: { type: { type: 'string', enum: ['route'] }, path: { type: 'string' } }, required: ['type', 'path'] },
      ],
    },
  },
  required: ['status', 'answer', 'sources', 'steps'],
};
const REPLY_NAME = 'reply';
const DESCRIPTION = 'Send the guide reply.';
const failed = (category) => { throw new Error('model response failed: ' + category); };

export function makeModelCaller(model) {
  if (typeof model?.call === 'function') return model.call;
  const provider = model?.provider ?? 'openai';
  if (!['anthropic', 'openai'].includes(provider)) throw new Error('unsupported model provider');
  if (!model?.name) throw new Error('model.name is required');
  const timeoutMs = model.timeoutMs ?? 20000;
  const format = model.replyFormat ?? (model.structuredOutput === false ? 'text' : provider === 'anthropic' ? 'json_schema' : 'tool');
  if (!['json_schema', 'tool', 'text'].includes(format)) throw new Error('invalid replyFormat');
  if (model.structuredOutput === false && format !== 'text') throw new Error('conflicting model output settings');
  const maxTokens = model.maxOutputTokens ?? (format === 'json_schema' ? 1200 : 600);
  if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 16000) throw new Error('invalid maxOutputTokens');
  if (model.anthropicEffort !== undefined && (provider !== 'anthropic' || !['low','medium','high','xhigh','max'].includes(model.anthropicEffort))) throw new Error('invalid anthropicEffort');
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
      const body = { model: model.name, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] };
      if (format === 'json_schema') body.output_config = { format: { type: 'json_schema', schema: REPLY_SCHEMA } };
      if (format === 'tool') {
        body.tools = [{ name: REPLY_NAME, description: DESCRIPTION, input_schema: REPLY_SCHEMA }];
        body.tool_choice = { type: 'tool', name: REPLY_NAME };
      }
      if (model.anthropicEffort) body.output_config = { ...body.output_config, effort: model.anthropicEffort };
      const data = await post('/v1/messages', { 'x-api-key': model.apiKey ?? '', 'anthropic-version': '2023-06-01' }, body);
      if (data.stop_reason === 'refusal') failed('REFUSAL');
      if (['max_tokens','model_context_window_exceeded'].includes(data.stop_reason)) failed('TRUNCATED');
      if (data.stop_reason && !['end_turn','stop_sequence','tool_use'].includes(data.stop_reason)) failed('INCOMPLETE');
      const content = Array.isArray(data.content) ? data.content : [];
      const calls = content.filter(c => c.type === 'tool_use');
      if (calls.length) {
        if (format !== 'tool' || calls.length !== 1 || calls[0].name !== REPLY_NAME) failed('UNEXPECTED_TOOL');
        if (!calls[0].input || typeof calls[0].input !== 'object' || Array.isArray(calls[0].input)) failed('INVALID_REPLY');
        return JSON.stringify(calls[0].input);
      }
      if (format === 'tool' || data.stop_reason === 'tool_use') failed('MISSING_TOOL');
      const text = content.filter(c => c.type === 'text').map(c => c.text).join('');
      if (!text.trim()) failed('EMPTY_REPLY');
      return text;
    };
  }
  return async ({ system, user }) => {
    const body = { model: model.name, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] };
    // OpenAI-compatible servers vary; opt in to the token parameter and native schema if supported.
    if (model.maxOutputTokens !== undefined) body.max_completion_tokens = maxTokens;
    if (format === 'json_schema') body.response_format = { type: 'json_schema', json_schema: { name: REPLY_NAME, strict: true, schema: REPLY_SCHEMA } };
    if (format === 'tool') {
      body.tools = [{ type: 'function', function: { name: REPLY_NAME, description: DESCRIPTION, parameters: REPLY_SCHEMA } }];
      body.tool_choice = { type: 'function', function: { name: REPLY_NAME } };
    }
    const data = await post('/chat/completions', model.apiKey ? { authorization: `Bearer ${model.apiKey}` } : {}, body);
    const choices = data.choices ?? [];
    if (choices.length !== 1) failed('INVALID_REPLY');
    const { message: msg = {}, finish_reason: finish } = choices[0];
    if (msg.refusal || finish === 'content_filter') failed('REFUSAL');
    if (finish === 'length') failed('TRUNCATED');
    if (finish && !['stop','tool_calls'].includes(finish)) failed('INCOMPLETE');
    const calls = msg.tool_calls ?? [];
    if (calls.length) {
      if (format !== 'tool' || calls.length !== 1 || calls[0].function?.name !== REPLY_NAME) failed('UNEXPECTED_TOOL');
      const text = calls[0].function.arguments;
      if (typeof text !== 'string' || !text.trim()) failed('INVALID_REPLY');
      return text;
    }
    if (format === 'tool' || finish === 'tool_calls') failed('MISSING_TOOL');
    if (typeof msg.content !== 'string' || !msg.content.trim()) failed('EMPTY_REPLY');
    return msg.content;
  };
}
