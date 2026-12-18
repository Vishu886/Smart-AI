export interface DiscoveredMcp {
  id: string;
  name: string;
  trigger: string;
  transport: 'stdio' | 'http';
  commandOrUrl: string;
  source: 'agy' | 'claude' | 'codex';
}

export interface DiscoveredPlugin {
  id: string;
  name: string;
  trigger: string;
  source: 'agy' | 'claude';
}

export interface LocalEnvScanResult {
  workspacePath?: string;
  binaries: Record<string, string | null>;
  configs: {
    googleAccount?: string | null;
    agyAuthenticated?: boolean;
    agyPlan?: string;
    claudeAccount: string | null;
    claudePlan?: string;
    geminiAuthenticated: boolean;
    codexAuthenticated: boolean;
    agyMcpCount: number;
    ollamaModels: string[];
    discoveredMcps?: DiscoveredMcp[];
    discoveredPlugins?: DiscoveredPlugin[];
  };
}

export interface AgentStreamEvent {
  type: 'thought' | 'tool' | 'delta' | 'tick' | 'done';
  kind?: 'thought' | 'explore' | 'edit' | 'command';
  text?: string;
  detail?: string;
  status?: 'running' | 'done' | 'error';
  label?: string;
  elapsedSec?: number;
  ok?: boolean;
  output?: string;
  modelUsed?: string;
  tokensIn?: number;
  tokensOut?: number;
  thinkingTokens?: number;
  error?: string;
}

export interface LiveUsageResult {
  ok: boolean;
  agy?: {
    fiveHourRemainingPct: number | null;
    fiveHourResetIn: string;
    fiveHourResetIso?: string | null;
    weeklyRemainingPct: number | null;
    weeklyResetIn: string;
    weeklyResetIso?: string | null;
  } | null;
  claude?: {
    plan: string;
    fiveHourRemainingPct: number;
    fiveHourResetIn: string;
    fiveHourResetIso?: string | null;
    weeklyRemainingPct: number;
    weeklyResetIn: string;
    weeklyResetIso?: string | null;
    fiveHourUsedCount?: number;
    weeklyUsedCount?: number;
  } | null;
  error?: string;
}

interface SmartAiElectronApi {
  isElectron: boolean;
  scanLocalEnv: () => Promise<LocalEnvScanResult>;
  getLiveUsage?: () => Promise<LiveUsageResult>;
  verifyApiKey: (payload: { provider: 'openai' | 'anthropic' | 'gemini'; apiKey: string }) => Promise<{ ok: boolean; count?: number; error?: string }>;
  testOllama: (url: string) => Promise<{ ok: boolean; models?: string[]; error?: string }>;
  triggerCliLogin: (providerId: string, forceNew?: boolean) => Promise<{ ok: boolean; method?: string; message?: string }>;
  runAgentPrompt: (payload: { agentId: string; prompt: string; apiKey?: string; endpointUrl?: string; folderPath?: string }) => Promise<{ ok: boolean; output?: string; modelUsed?: string; tokensIn?: number; tokensOut?: number; error?: string }>;
  runAgentStream?: (payload: { agentId: string; prompt: string; apiKey?: string; endpointUrl?: string; folderPath?: string }) => Promise<{ ok: boolean; output?: string; modelUsed?: string; tokensIn?: number; tokensOut?: number; thinkingTokens?: number; error?: string }>;
  onAgentStream?: (cb: (evt: AgentStreamEvent) => void) => () => void;
  saveHandover?: (payload: { content: string; folderPath?: string }) => Promise<{ ok: boolean; path?: string; error?: string }>;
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
  try {
    const res = await fetch('/api/local/scan');
    if (res.ok) return (await res.json()) as LocalEnvScanResult;
  } catch {
    // ignore when served statically without Vite local bridge
  }
  return null;
}

export async function saveHandoverToDisk(
  content: string,
  folderPath?: string
): Promise<{ ok: boolean; path?: string }> {
  if (window.smartAi?.saveHandover) {
    return window.smartAi.saveHandover({ content, folderPath });
  }
  try {
    const res = await fetch('/api/local/save-handover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, folderPath }),
    });
    if (res.ok) return (await res.json()) as { ok: boolean; path?: string };
  } catch {
    // ignore if static
  }
  return { ok: false };
}

export async function fetchLiveUsage(): Promise<LiveUsageResult | null> {
  if (window.smartAi?.getLiveUsage) {
    return window.smartAi.getLiveUsage();
  }
  try {
    const res = await fetch('/api/local/usage');
    if (res.ok) return (await res.json()) as LiveUsageResult;
  } catch {
    // ignore if static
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
  folderPath?: string;
  modelName?: string;
}): Promise<{ ok: boolean; output?: string; modelUsed?: string; tokensIn?: number; tokensOut?: number; error?: string }> {
  const { providerId, prompt, userName, apiKey, endpointUrl, folderPath, modelName } = params;
  const systemInstruction = `You are Smart AI, an intelligent AI orchestrator. Address the user as ${userName}. Be concise and helpful.`;

  // 1) Try Electron IPC first if available for CLI binaries
  if (window.smartAi?.runAgentPrompt && !apiKey && providerId !== 'ollama-local') {
    const res = await window.smartAi.runAgentPrompt({
      agentId: providerId,
      prompt: `${systemInstruction}\n\nUser: ${prompt}`,
      endpointUrl,
      folderPath,
    });
    if (res.ok) return res;
  }

  // 2) Try Vite local bridge (/api/local/run) in browser mode for local CLIs
  if (!window.smartAi && !apiKey && providerId !== 'ollama-local') {
    try {
      const res = await fetch('/api/local/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: providerId,
          prompt: `${systemInstruction}\n\nUser: ${prompt}`,
          endpointUrl,
          folderPath,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.ok) return data;
      }
    } catch {
      // fall through to direct API checks
    }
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
        modelUsed: 'gemini-2.5-flash',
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
        modelUsed: 'gpt-4o-mini',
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
        modelUsed: 'claude-3-5-haiku-latest',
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
        modelUsed: modelName || 'llama3.2 (Ollama)',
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

export async function runRealInferenceStream(
  params: {
    providerId: string;
    prompt: string;
    userName: string;
    apiKey?: string;
    endpointUrl?: string;
    folderPath?: string;
  },
  onEvent: (evt: AgentStreamEvent) => void
): Promise<{ ok: boolean; output?: string; modelUsed?: string; tokensIn?: number; tokensOut?: number; thinkingTokens?: number; error?: string }> {
  const { providerId, prompt, userName, apiKey, endpointUrl, folderPath } = params;
  const systemInstruction = `You are Smart AI, an intelligent AI orchestrator. Address the user as ${userName}. Be concise and helpful.`;

  // 1) Electron IPC streaming
  if (window.smartAi?.runAgentStream && window.smartAi?.onAgentStream && !apiKey && providerId !== 'ollama-local') {
    const unsub = window.smartAi.onAgentStream(onEvent);
    try {
      return await window.smartAi.runAgentStream({
        agentId: providerId,
        prompt: `${systemInstruction}\n\nUser: ${prompt}`,
        endpointUrl,
        folderPath,
      });
    } finally {
      unsub();
    }
  }

  // 2) Vite SSE streaming (/api/local/run-stream) in browser mode
  if (!window.smartAi && !apiKey && providerId !== 'ollama-local') {
    try {
      const res = await fetch('/api/local/run-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: providerId,
          prompt: `${systemInstruction}\n\nUser: ${prompt}`,
          endpointUrl,
          folderPath,
        }),
      });
      if (res.ok && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        let finalDone: AgentStreamEvent | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const parts = buf.split('\n\n');
          buf = parts.pop() || '';
          for (const part of parts) {
            const line = part.trim();
            if (!line.startsWith('data:')) continue;
            try {
              const evt = JSON.parse(line.slice(5).trim()) as AgentStreamEvent;
              onEvent(evt);
              if (evt.type === 'done') finalDone = evt;
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
        if (finalDone) {
          return {
            ok: Boolean(finalDone.ok),
            output: finalDone.output,
            modelUsed: finalDone.modelUsed,
            tokensIn: finalDone.tokensIn,
            tokensOut: finalDone.tokensOut,
            thinkingTokens: finalDone.thinkingTokens,
            error: finalDone.error,
          };
        }
      }
    } catch {
      // fall back to non-streaming
    }
  }

  onEvent({ type: 'thought', text: `Preparing ${providerId} request...`, elapsedSec: 0.1 });
  onEvent({ type: 'tool', status: 'running', label: `${providerId} inference`, elapsedSec: 0.2 });
  const res = await runRealInference(params);
  onEvent({ type: 'tool', status: 'done', label: `${providerId} inference`, elapsedSec: 0.5 });
  return res;
}

export async function triggerRealOAuth(
  providerId: string,
  forceNew = true
): Promise<{ ok: boolean; message: string }> {
  if (window.smartAi?.triggerCliLogin) {
    const res = await window.smartAi.triggerCliLogin(providerId, forceNew);
    return { ok: res.ok, message: res.message || 'Launched OAuth sign-in' };
  }
  try {
    const res = await fetch('/api/local/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ providerId, forceNew }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.ok) return { ok: true, message: data.message || 'Launched OAuth sign-in' };
    }
  } catch {
    // fallback to browser portal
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
