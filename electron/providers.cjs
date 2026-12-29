/** Web APIs. Only the main process calls these, so a key never has to be in the page. */
const { reasonFor } = require('./adapters.cjs');

const DEFAULT_MODEL = { openai: 'gpt-4o-mini', gemini: 'gemini-2.5-flash', anthropic: 'claude-haiku-5-5' };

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

/** The answer arrives in pieces: "data: {...}" lines from the web APIs, one JSON object per line from Ollama. */
async function* pieces(res) {
  const decoder = new TextDecoder();
  let rest = '';
  const read = (line) => {
    const json = line.replace(/^data:/, '').trim();
    return json.startsWith('{') ? JSON.parse(json) : null; // skips "event:", ":" and "[DONE]" lines
  };
  for await (const chunk of res.body) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split(/\r?\n/);
    rest = lines.pop();
    for (const line of lines) {
      const data = read(line);
      if (data) yield data;
    }
  }
  const data = read(rest);
  if (data) yield data;
}

/**
 * How to ask each API, and how to read one piece of its answer: { text, end, ... }. `end` is the reason it stopped;
 * an answer without one was cut off on the way.
 */
const chat = {
  openai: {
    request: ({ model, system, messages }) => ({
      url: 'https://api.openai.com/v1/chat/completions',
      body: { model, messages: withSystem(system, messages), stream: true, stream_options: { include_usage: true } },
    }),
    read: (d) => ({ text: d.choices?.[0]?.delta?.content, end: d.choices?.[0]?.finish_reason, model: d.model, tokensIn: d.usage?.prompt_tokens, tokensOut: d.usage?.completion_tokens }),
  },
  anthropic: {
    request: ({ model, system, messages }) => ({
      url: 'https://api.anthropic.com/v1/messages',
      body: { model, max_tokens: 8192, stream: true, ...(system ? { system } : {}), messages },
    }),
    read: (d) => ({
      text: d.type === 'content_block_delta' && d.delta?.type === 'text_delta' ? d.delta.text : undefined,
      end: d.type === 'message_delta' ? d.delta?.stop_reason : undefined,
      model: d.message?.model,
      tokensIn: d.message?.usage?.input_tokens,
      tokensOut: d.type === 'message_delta' ? d.usage?.output_tokens : undefined,
    }),
  },
  gemini: {
    request: ({ model, system, messages }) => ({
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
      body: {
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      },
    }),
    read: (d) => ({
      text: (d.candidates?.[0]?.content?.parts || []).map((p) => (p.thought ? '' : p.text || '')).join(''),
      end: d.candidates?.[0]?.finishReason || d.promptFeedback?.blockReason,
      tokensIn: d.usageMetadata?.promptTokenCount,
      tokensOut: d.usageMetadata?.candidatesTokenCount,
    }),
  },
  ollama: {
    request: ({ model, system, messages, endpointUrl }) => ({
      url: `${ollamaUrl(endpointUrl)}/api/chat`,
      body: { model, stream: true, messages: withSystem(system, messages) },
    }),
    read: (d) => ({ text: d.message?.content, end: d.done ? d.done_reason || 'stop' : undefined, model: d.model, tokensIn: d.prompt_eval_count, tokensOut: d.eval_count }),
  },
};
const withSystem = (system, messages) => (system ? [{ role: 'system', content: system }, ...messages] : messages);

async function ask({ provider, key, endpointUrl, model, system, messages, fetch, signal, onText = () => {} }) {
  let use = model || DEFAULT_MODEL[provider];
  if (!use) {
    // Ollama has no model of its own: take the first one installed.
    [use] = await listModels({ provider, endpointUrl, fetch, signal });
    if (!use) throw new Error('Ollama has no model yet. Install one with "ollama pull".');
  }
  const { url, body } = chat[provider].request({ model: use, system, messages, endpointUrl });
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headersFor(provider, key) },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) await readJson(res, provider);

  const out = { output: '', modelUsed: use, tokensIn: undefined, tokensOut: undefined };
  let end;
  for await (const d of pieces(res)) {
    if (d.error) {
      const message = d.error.message || String(d.error);
      throw Object.assign(new Error(message), { reason: reasonFor(`${d.error.type || ''} ${message}`) });
    }
    const p = chat[provider].read(d);
    if (p.text) {
      out.output += p.text;
      onText(p.text);
    }
    end = p.end || end;
    out.modelUsed = p.model || out.modelUsed;
    out.tokensIn = p.tokensIn ?? out.tokensIn;
    out.tokensOut = p.tokensOut ?? out.tokensOut;
  }
  if (!end) throw new Error(`The answer from ${provider} was cut off`);
  if (/^(?:length|max_tokens)$/i.test(end)) out.tooLong = true;
  return out;
}

module.exports = { ask, listModels, ollamaUrl, PROVIDER_OF, DEFAULT_MODEL };
