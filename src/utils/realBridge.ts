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
  /** Folders the AI tools may work in */
  allowedFolders?: string[];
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
  type: 'thought' | 'tool' | 'delta' | 'tick' | 'done' | 'end';
  runId?: string;
  stepId?: string;
  kind?: 'thought' | 'explore' | 'edit' | 'command';
  text?: string;
  detail?: string;
  status?: 'running' | 'done' | 'error';
  label?: string;
  elapsedSec?: number;
  ok?: boolean;
}

export type KeyProvider = 'openai' | 'anthropic' | 'gemini';

/** Why a run did not finish. `limit` can move to another AI, the others need the user. */
export type FailReason = 'limit' | 'login' | 'timeout' | 'stopped' | 'missing' | 'folder' | 'trust' | 'other';

/** Token counts and cost are only there when the tool or provider reported them. */
export interface RunResult {
  ok: boolean;
  output?: string;
  reason?: FailReason;
  error?: string;
  modelUsed?: string;
  tokensIn?: number;
  tokensOut?: number;
  costUsd?: number;
  sessionId?: string;
}

export interface KeysInfo {
  /** Whether keys can be stored encrypted on this computer */
  canSave: boolean;
  keys: { id: string; provider: KeyProvider; kept: 'encrypted' | 'session' }[];
  oldKeysLeft: number;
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

export interface RunRequest {
  runId: string;
  agentId: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  system?: string;
  accountId?: string;
  sessionId?: string;
  model?: string;
  folderPath?: string;
  endpointUrl?: string;
  timeoutSec?: number;
}

type Answer<T = object> = { ok: boolean; error?: string } & T;

interface SmartAiElectronApi {
  isElectron: boolean;
  scanLocalEnv: () => Promise<LocalEnvScanResult>;
  getLiveUsage: () => Promise<LiveUsageResult>;
  keysInfo: () => Promise<KeysInfo>;
  saveKey: (p: { id: string; provider: KeyProvider; value: string }) => Promise<Answer<{ kept?: 'encrypted' | 'session' }>>;
  removeKey: (p: { id: string }) => Promise<Answer>;
  eraseOldKeys: () => Promise<Answer>;
  verifyApiKey: (p: { provider: KeyProvider; value: string } | { id: string }) => Promise<Answer<{ count?: number }>>;
  listModels: (p: { provider: KeyProvider | 'ollama'; accountId?: string; endpointUrl?: string }) => Promise<Answer<{ models?: string[] }>>;
  testOllama: (p: { url: string }) => Promise<Answer<{ models?: string[] }>>;
  triggerCliLogin: (p: { providerId: string; forceNew: boolean }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  runAgentStream: (p: RunRequest) => Promise<RunResult>;
  stopRun: (p: { runId: string }) => Promise<Answer>;
  onAgentStream: (cb: (evt: AgentStreamEvent) => void) => () => void;
  saveHandover: (p: { content: string; folderPath: string }) => Promise<Answer<{ path?: string }>>;
  selectFolder: () => Promise<string | null>;
  loadDiskState: () => Promise<Record<string, unknown> | null>;
  saveDiskState: (data: Record<string, unknown>) => Promise<Answer>;
}

declare global {
  interface Window {
    smartAi?: SmartAiElectronApi;
  }
}

export const isElectronRuntime = (): boolean => Boolean(window.smartAi?.isElectron);

/** `npm run dev` puts a fresh token in the page on every start; the local server accepts nothing without it. */
const devToken = (): string => document.querySelector<HTMLMetaElement>('meta[name="smart-ai-token"]')?.content || '';

function devRequest(route: string, body: object = {}): Promise<Response> {
  return fetch(`/api/local/${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Smart-Ai-Token': devToken() },
    body: JSON.stringify(body),
  });
}

async function devCall<T>(route: string, body: object = {}): Promise<T | null> {
  if (!devToken()) return null;
  try {
    return (await (await devRequest(route, body)).json()) as T;
  } catch {
    return null;
  }
}

const NOT_CONNECTED = { ok: false, error: 'Open the desktop app, or start this page with "npm run dev"' };

export async function scanLocalEnvironment(): Promise<LocalEnvScanResult | null> {
  const scan = window.smartAi ? await window.smartAi.scanLocalEnv() : await devCall<LocalEnvScanResult>('scan');
  return scan?.binaries ? scan : null;
}

export async function saveHandoverToDisk(content: string, folderPath?: string): Promise<{ ok: boolean; path?: string; error?: string }> {
  if (!folderPath) return { ok: false };
  if (window.smartAi) return window.smartAi.saveHandover({ content, folderPath });
  return (await devCall<Answer<{ path?: string }>>('save-handover', { content, folderPath })) ?? { ok: false };
}

export async function fetchLiveUsage(): Promise<LiveUsageResult | null> {
  return window.smartAi ? window.smartAi.getLiveUsage() : devCall<LiveUsageResult>('usage');
}

export async function fetchKeysInfo(): Promise<KeysInfo | null> {
  const info = window.smartAi ? await window.smartAi.keysInfo() : await devCall<KeysInfo>('keys-info');
  return info?.keys ? info : null;
}

/** Hands a key over once. There is no way to read it back into the page. */
export async function saveApiKey(id: string, provider: KeyProvider, value: string): Promise<Answer<{ kept?: 'encrypted' | 'session' }>> {
  const p = { id, provider, value: value.trim() };
  if (window.smartAi) return window.smartAi.saveKey(p);
  return (await devCall<Answer<{ kept?: 'encrypted' | 'session' }>>('save-key', p)) ?? NOT_CONNECTED;
}

export async function removeApiKey(id: string): Promise<void> {
  if (window.smartAi) await window.smartAi.removeKey({ id });
  else await devCall('remove-key', { id });
}

/** Keys that version 1 wrote into its state file (desktop app only). */
export async function eraseSavedStateKeys(): Promise<Answer> {
  return window.smartAi ? window.smartAi.eraseOldKeys() : { ok: true };
}

export async function verifyRealApiKey(provider: KeyProvider, apiKey: string): Promise<Answer<{ count?: number }>> {
  const value = apiKey.trim();
  if (!value) return { ok: false, error: 'The API key is empty' };
  if (window.smartAi) return window.smartAi.verifyApiKey({ provider, value });
  return (await devCall<Answer<{ count?: number }>>('verify', { provider, value })) ?? NOT_CONNECTED;
}

export async function listModels(provider: KeyProvider | 'ollama', accountId?: string, endpointUrl?: string): Promise<Answer<{ models?: string[] }>> {
  const p = { provider, accountId, endpointUrl };
  if (window.smartAi) return window.smartAi.listModels(p);
  return (await devCall<Answer<{ models?: string[] }>>('models', p)) ?? NOT_CONNECTED;
}

export async function testRealOllama(url: string): Promise<Answer<{ models?: string[] }>> {
  if (window.smartAi) return window.smartAi.testOllama({ url });
  return (await devCall<Answer<{ models?: string[] }>>('ollama', { url })) ?? NOT_CONNECTED;
}

export const newRunId = (): string => `run-${crypto.randomUUID()}`;

export async function stopRun(runId: string): Promise<void> {
  if (window.smartAi) await window.smartAi.stopRun({ runId });
  else await devCall('stop', { runId });
}

/**
 * Runs one request, once. If the connection breaks half way it is reported as a failure and never started again by
 * itself: the tool may already have changed files or used up part of a limit.
 */
export async function runAgent(request: RunRequest, onEvent: (evt: AgentStreamEvent) => void): Promise<RunResult> {
  if (window.smartAi) {
    const unsubscribe = window.smartAi.onAgentStream((evt) => {
      if (evt.runId === request.runId) onEvent(evt);
    });
    try {
      return await window.smartAi.runAgentStream(request);
    } finally {
      unsubscribe();
    }
  }
  if (!devToken()) return { ...NOT_CONNECTED, reason: 'missing' };

  let result: RunResult | null = null;
  try {
    const res = await devRequest('run-stream', request);
    if (!res.ok || !res.body) {
      const data = (await res.json().catch(() => null)) as RunResult | null;
      return { ok: false, reason: 'other', error: data?.error || `The local server answered with HTTP ${res.status}` };
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let rest = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const parts = (rest + decoder.decode(value, { stream: true })).split('\n\n');
      rest = parts.pop() || '';
      for (const part of parts) {
        if (!part.startsWith('data:')) continue;
        const evt = JSON.parse(part.slice(5)) as AgentStreamEvent & RunResult;
        if (evt.type === 'end') result = evt;
        else onEvent(evt);
      }
    }
  } catch (err) {
    return { ok: false, reason: 'other', error: `The connection to the local server broke: ${err instanceof Error ? err.message : 'unknown error'}` };
  }
  return result ?? { ok: false, reason: 'other', error: 'The answer was cut off. It was not started again.' };
}

export async function triggerRealOAuth(providerId: string, forceNew = true): Promise<{ ok: boolean; message: string }> {
  const p = { providerId, forceNew };
  const res = window.smartAi
    ? await window.smartAi.triggerCliLogin(p)
    : await devCall<{ ok: boolean; message?: string; error?: string }>('login', p);
  return { ok: Boolean(res?.ok), message: res?.message || res?.error || NOT_CONNECTED.error };
}
