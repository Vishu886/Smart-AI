/** Web APIs. Only the main process calls these, so a key never has to be in the page. */
const { reasonFor } = require('./adapters.cjs');

const DEFAULT_MODEL = { openai: 'gpt-4o-mini', gemini: 'gemini-2.5-flash', anthropic: 'claude-haiku-5-5', ollama: 'llama3.2' };

/** Which web API an agent uses once it has a key. A key saved for one is never sent to another. */
const PROVIDER_OF = {
  'openai-api': 'openai',
  'chatgpt-cli': 'openai',
  'claude-api': 'anthropic',
  'claude-cli': 'anthropic',
  'gemini-cli': 'gemini',
  'agy-cli': 'gemini',
};

function ollamaUrl(value) {
  const url = new URL(value || 'http://localhost:11434');
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw new Error('The Ollama address must start with http:// or https://');
  return url.href.replace(/\/+$/, '');
}

const headersFor = (provider, key) =>
  provider === 'openai' ? { Authorization: `Bearer ${key}` }
  : provider === 'anthropic' ? { 'x-api-key': key, 'anthropic-version': '2023-06-01' }
  : provider === 'gemini' ? { 'x-goog-api-key': key }
  : {};

const modelsUrl = {
  openai: 'https://api.openai.com/v1/models',
  anthropic: 'https://api.anthropic.com/v1/models?limit=100',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',
};

async function readJson(res, name) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data.error?.message || (typeof data.error === 'string' && data.error) || `${name} answered with HTTP ${res.status}`;
    throw Object.assign(new Error(message), { reason: res.status === 429 ? 'limit' : res.status === 401 || res.status === 403 ? 'login' : reasonFor(message) });
  }
  return data;
}

/** The models this key or this Ollama can really use, asked live. */
async function listModels({ provider, key, endpointUrl, fetch, signal }) {
  const url = provider === 'ollama' ? `${ollamaUrl(endpointUrl)}/api/tags` : modelsUrl[provider];
  if (!url) throw new Error('Unknown provider');
  const data = await readJson(await fetch(url, { headers: headersFor(provider, key), signal }), provider);
  if (provider === 'gemini') {
    return (data.models || [])
      .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''));
  }
  return provider === 'ollama' ? (data.models || []).map((m) => m.name) : (data.data || []).map((m) => m.id);
}

async function ask({ provider, key, endpointUrl, model, system, messages, fetch, signal }) {
  const use = model || DEFAULT_MODEL[provider];
  const post = async (url, body) =>
    readJson(
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headersFor(provider, key) },
        body: JSON.stringify(body),
        signal,
      }),
      provider
    );
  const withSystem = system ? [{ role: 'system', content: system }, ...messages] : messages;
  if (provider === 'openai') {
    const d = await post('https://api.openai.com/v1/chat/completions', { model: use, messages: withSystem });
    return { output: d.choices?.[0]?.message?.content || '', modelUsed: d.model || use, tokensIn: d.usage?.prompt_tokens, tokensOut: d.usage?.completion_tokens };
  }
  if (provider === 'anthropic') {
    const d = await post('https://api.anthropic.com/v1/messages', { model: use, max_tokens: 8192, ...(system ? { system } : {}), messages });
    const text = (d.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
    return { output: text, modelUsed: d.model || use, tokensIn: d.usage?.input_tokens, tokensOut: d.usage?.output_tokens };
  }
  if (provider === 'gemini') {
    const d = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(use)}:generateContent`, {
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    });
    const text = (d.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
    return { output: text, modelUsed: use, tokensIn: d.usageMetadata?.promptTokenCount, tokensOut: d.usageMetadata?.candidatesTokenCount };
  }
  const d = await post(`${ollamaUrl(endpointUrl)}/api/chat`, { model: use, stream: false, messages: withSystem });
  return { output: d.message?.content || '', modelUsed: d.model || use, tokensIn: d.prompt_eval_count, tokensOut: d.eval_count };
}

module.exports = { ask, listModels, ollamaUrl, PROVIDER_OF, DEFAULT_MODEL };
