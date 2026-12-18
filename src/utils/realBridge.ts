export interface LocalEnvScanResult {
  binaries: Record<string, string | null>;
  configs: {
    claudeAccount: string | null;
    geminiAuthenticated: boolean;
    codexAuthenticated: boolean;
    agyMcpCount: number;
    ollamaModels: string[];
  };
}

interface SmartAiElectronApi {
  isElectron: boolean;
  scanLocalEnv: () => Promise<LocalEnvScanResult>;
  verifyApiKey: (payload: { provider: 'openai' | 'anthropic' | 'gemini'; apiKey: string }) => Promise<{ ok: boolean; count?: number; error?: string }>;
  testOllama: (url: string) => Promise<{ ok: boolean; models?: string[]; error?: string }>;
  triggerCliLogin: (providerId: string) => Promise<{ ok: boolean; method?: string; message?: string }>;
  runAgentPrompt: (payload: { agentId: string; prompt: string; apiKey?: string; endpointUrl?: string }) => Promise<{ ok: boolean; output?: string; tokensIn?: number; tokensOut?: number; error?: string }>;
  selectFolder: () => Promise<string | null>;
  loadDiskState: () => Promise<Record<string, unknown> | null>;
  saveDiskState: (data: Record<string, unknown>) => Promise<{ ok: boolean }>;
}

declare global {
  interface Window {
    smartAi?: SmartAiElectronApi;
    showDirectoryPicker?: () => Promise<{ name: string }>;
  }
}

export const isElectronRuntime = (): boolean => Boolean(window.smartAi?.isElectron);

export async function scanLocalEnvironment(): Promise<LocalEnvScanResult | null> {
  if (window.smartAi?.scanLocalEnv) {
    return window.smartAi.scanLocalEnv();
  }
  return null;
}

export async function verifyRealApiKey(
  provider: 'openai' | 'anthropic' | 'gemini',
  apiKey: string
): Promise<{ ok: boolean; count?: number; error?: string }> {
  const key = apiKey.trim();
  if (!key) return { ok: false, error: 'API / Auth key is empty' };

  if (window.smartAi?.verifyApiKey && provider !== 'gemini') {
    return window.smartAi.verifyApiKey({ provider, apiKey: key });
  }

  try {
    if (provider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${key}` },
      });
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      return { ok: true, count: (data.data || []).length };
    }

    if (provider === 'gemini') {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`
      );
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      return { ok: true, count: (data.models || []).length };
    }

    const res = await fetch('https://api.anthropic.com/v1/models', {
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function testRealOllama(url: string): Promise<{ ok: boolean; models?: string[]; error?: string }> {
  if (window.smartAi?.testOllama) {
    return window.smartAi.testOllama(url);
  }
  try {
    const clean = (url || 'http://localhost:11434').replace(/\/+$/, '');
    const res = await fetch(`${clean}/api/tags`);
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = await res.json();
    return { ok: true, models: (data.models || []).map((m: { name: string }) => m.name) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Cannot reach Ollama' };
  }
}

export async function runRealInference(params: {
  providerId: string;
  prompt: string;
  userName: string;
  apiKey?: string;
  endpointUrl?: string;
  modelName?: string;
}): Promise<{ ok: boolean; output?: string; tokensIn?: number; tokensOut?: number; error?: string }> {
  const { providerId, prompt, userName, apiKey, endpointUrl, modelName } = params;
  const systemInstruction = `You are Smart AI, an intelligent AI orchestrator. Address the user as ${userName}. Be concise and helpful.`;

  // Try Electron IPC first if available for CLI binaries
  if (window.smartAi?.runAgentPrompt && !apiKey && providerId !== 'ollama-local') {
    const res = await window.smartAi.runAgentPrompt({
      agentId: providerId,
      prompt: `${systemInstruction}\n\nUser: ${prompt}`,
      endpointUrl,
    });
    if (res.ok) return res;
  }

  try {
    // Gemini (gemini-cli / agy-cli with Gemini key)
    if ((providerId === 'gemini-cli' || providerId === 'agy-cli') && apiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          apiKey.trim()
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error?.message || `Gemini HTTP ${res.status}` };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return {
        ok: true,
        output: text,
        tokensIn: data.usageMetadata?.promptTokenCount || 0,
        tokensOut: data.usageMetadata?.candidatesTokenCount || 0,
      };
    }

    // OpenAI (openai-api / chatgpt-cli with OpenAI key)
    if ((providerId === 'openai-api' || providerId === 'chatgpt-cli') && apiKey) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: prompt },
          ],
          max_tokens: 800,
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error?.message || `OpenAI HTTP ${res.status}` };
      return {
        ok: true,
        output: data.choices?.[0]?.message?.content || '',
        tokensIn: data.usage?.prompt_tokens || 0,
        tokensOut: data.usage?.completion_tokens || 0,
      };
    }

    // Anthropic / Claude (claude-api / claude-cli with Anthropic key)
    if ((providerId === 'claude-api' || providerId === 'claude-cli') && apiKey) {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey.trim(),
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: 'claude-3-5-haiku-latest',
          max_tokens: 800,
          system: systemInstruction,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error?.message || `Claude HTTP ${res.status}` };
      return {
        ok: true,
        output: data.content?.[0]?.text || '',
        tokensIn: data.usage?.input_tokens || 0,
        tokensOut: data.usage?.output_tokens || 0,
      };
    }

    // Ollama Local
    if (providerId === 'ollama-local') {
      const clean = (endpointUrl || 'http://localhost:11434').replace(/\/+$/, '');
      const res = await fetch(`${clean}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: modelName || 'llama3.2',
          stream: false,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: prompt },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || `Ollama HTTP ${res.status}` };
      return {
        ok: true,
        output: data.message?.content || '',
        tokensIn: data.prompt_eval_count || 0,
        tokensOut: data.eval_count || 0,
      };
    }

    return {
      ok: false,
      error: `No live API/Auth key linked for ${providerId}. Add a valid API key in Agents & Accounts.`,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Request failed' };
  }
}

export async function triggerRealOAuth(providerId: string): Promise<{ ok: boolean; message: string }> {
  if (window.smartAi?.triggerCliLogin) {
    const res = await window.smartAi.triggerCliLogin(providerId);
    return { ok: res.ok, message: res.message || 'Launched OAuth sign-in' };
  }
  const urls: Record<string, string> = {
    'agy-cli': 'https://antigravity.google/',
    'claude-cli': 'https://console.anthropic.com/settings/keys',
    'chatgpt-cli': 'https://platform.openai.com/api-keys',
    'gemini-cli': 'https://aistudio.google.com/apikey',
  };
  const target = urls[providerId];
  if (target) {
    window.open(target, '_blank', 'noopener,noreferrer');
    return { ok: true, message: `Opened ${target} to get your API/Auth key` };
  }
  return { ok: false, message: 'Unknown provider' };
}
