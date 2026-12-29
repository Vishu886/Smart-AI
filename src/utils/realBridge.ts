import { runDemo, stopDemo } from '../core/demo';
import { eraseVersion1, fromVersion1, loadFromStorage, cleanState, STATE_ENTRY, SavedState } from '../core/savedState';

export interface DiscoveredMcp {
  id: string;
  name: string;
  trigger: string;
  transport: 'stdio' | 'http';
  commandOrUrl: string;
  source: 'agy' | 'claude' | 'gemini';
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
export type FailReason = 'limit' | 'login' | 'timeout' | 'stopped' | 'missing' | 'folder' | 'trust' | 'mcp' | 'approval' | 'refused' | 'other';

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
  /** The answer reached the longest length the API allows */
  tooLong?: boolean;
  /** What the tool itself said about its limit. `resetsAt` is in ms. */
  limit?: { reached: boolean; resetsAt?: number; usedPct?: number; window?: '5h' | 'weekly' };
}

/** An MCP server for a run. The values of its variables are looked up by name on the other side. */
export interface ServerSpec {
  id: string;
  key: string;
  allTools?: boolean;
  transport?: 'stdio' | 'http';
  target?: string;
  secrets?: string[];
  from?: { source: 'claude' | 'agy' | 'gemini'; key: string };
}

/** A question for the user. Only `npm run dev` asks in the page, the desktop app has its own window for it. */
export interface Question {
  id: string;
  title: string;
  text: string;
  detail: string;
}

export interface CommandResult {
  ok: boolean;
  code?: number;
  output?: string;
  reason?: FailReason;
  error?: string;
}
export interface CheckResult {
  ok: boolean;
  name?: string;
  tools?: { name: string; readOnly: boolean }[];
  reason?: FailReason;
  error?: string;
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
    /** Counted from the local history against assumed allowances */
    estimated?: boolean;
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
  /** Only when the user allowed it. Without it the tools may read, but not change files. */
  mayEdit?: boolean;
  servers?: ServerSpec[];
}

type Answer<T = object> = { ok: boolean; error?: string } & T;

interface SmartAiElectronApi {
  isElectron: boolean;
  scanLocalEnv: () => Promise<LocalEnvScanResult>;
  getLiveUsage: () => Promise<LiveUsageResult>;
  keysInfo: () => Promise<KeysInfo>;
  saveKey: (p: { id: string; provider: KeyProvider | 'mcp'; value: string }) => Promise<Answer<{ kept?: 'encrypted' | 'session' }>>;
  removeKey: (p: { id: string }) => Promise<Answer>;
  eraseOldKeys: () => Promise<Answer>;
  verifyApiKey: (p: { provider: KeyProvider; value: string } | { id: string }) => Promise<Answer<{ count?: number }>>;
  listModels: (p: { provider: KeyProvider | 'ollama'; accountId?: string; endpointUrl?: string }) => Promise<Answer<{ models?: string[] }>>;
  testOllama: (p: { url: string }) => Promise<Answer<{ models?: string[] }>>;
  triggerCliLogin: (p: { providerId: string; forceNew: boolean }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  runAgentStream: (p: RunRequest) => Promise<RunResult>;
  stopRun: (p: { runId: string }) => Promise<Answer>;
  checkServer: (p: { runId: string; server: ServerSpec; folderPath?: string }) => Promise<CheckResult>;
  runCommand: (p: { runId: string; command: string; folderPath: string; timeoutSec?: number }) => Promise<CommandResult>;
  canRun: (p: { commands: string[] }) => Promise<Answer<{ can?: boolean[] }>>;
  onAgentStream: (cb: (evt: AgentStreamEvent) => void) => () => void;
  saveHandover: (p: { content: string; folderPath: string }) => Promise<Answer<{ path?: string }>>;
  selectFolder: () => Promise<string | null>;
  loadDiskState: () => Promise<{ state?: unknown; oldUserName?: string; problem?: string; error?: string }>;
  saveDiskState: (data: SavedState) => Promise<Answer>;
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

/**
 * DEMO mode is decided here, in the one place every request passes. While it is on, no AI, sign-in, scan or web API is
 * reached.
 */
let demo = false;
export const setDemo = (on: boolean): void => {
  demo = on;
};
const DEMO_OFF = { ok: false, error: 'This is switched off in DEMO mode' };

export async function scanLocalEnvironment(): Promise<LocalEnvScanResult | null> {
  if (demo) return null;
  const scan = window.smartAi ? await window.smartAi.scanLocalEnv() : await devCall<LocalEnvScanResult>('scan');
  return scan?.binaries ? scan : null;
}

export async function saveHandoverToDisk(content: string, folderPath?: string): Promise<{ ok: boolean; path?: string; error?: string }> {
  if (!folderPath) return { ok: false };
  if (window.smartAi) return window.smartAi.saveHandover({ content, folderPath });
  return (await devCall<Answer<{ path?: string }>>('save-handover', { content, folderPath })) ?? { ok: false };
}

export async function fetchLiveUsage(): Promise<LiveUsageResult | null> {
  if (demo) return null;
  return window.smartAi ? window.smartAi.getLiveUsage() : devCall<LiveUsageResult>('usage');
}

export async function fetchKeysInfo(): Promise<KeysInfo | null> {
  const info = window.smartAi ? await window.smartAi.keysInfo() : await devCall<KeysInfo>('keys-info');
  return info?.keys ? info : null;
}

/** Hands a key over once. There is no way to read it back into the page. */
export async function saveApiKey(id: string, provider: KeyProvider | 'mcp', value: string): Promise<Answer<{ kept?: 'encrypted' | 'session' }>> {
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
  if (demo) return DEMO_OFF;
  const value = apiKey.trim();
  if (!value) return { ok: false, error: 'The API key is empty' };
  if (window.smartAi) return window.smartAi.verifyApiKey({ provider, value });
  return (await devCall<Answer<{ count?: number }>>('verify', { provider, value })) ?? NOT_CONNECTED;
}

/** Asks the provider whether a key that is already saved still works. */
export async function verifySavedKey(id: string): Promise<Answer<{ count?: number }>> {
  if (demo) return DEMO_OFF;
  if (window.smartAi) return window.smartAi.verifyApiKey({ id });
  return (await devCall<Answer<{ count?: number }>>('verify', { id })) ?? NOT_CONNECTED;
}

export async function listModels(provider: KeyProvider | 'ollama', accountId?: string, endpointUrl?: string): Promise<Answer<{ models?: string[] }>> {
  if (demo) return DEMO_OFF;
  const p = { provider, accountId, endpointUrl };
  if (window.smartAi) return window.smartAi.listModels(p);
  return (await devCall<Answer<{ models?: string[] }>>('models', p)) ?? NOT_CONNECTED;
}

export async function testRealOllama(url: string): Promise<Answer<{ models?: string[] }>> {
  if (demo) return DEMO_OFF;
  if (window.smartAi) return window.smartAi.testOllama({ url });
  return (await devCall<Answer<{ models?: string[] }>>('ollama', { url })) ?? NOT_CONNECTED;
}

export const newRunId = (): string => `run-${crypto.randomUUID()}`;

export async function stopRun(runId: string): Promise<void> {
  if (demo) return stopDemo(runId);
  if (window.smartAi) await window.smartAi.stopRun({ runId });
  else await devCall('stop', { runId });
}

/**
 * Runs one request, once. If the connection breaks half way it is reported as a failure and never started again by
 * itself: the tool may already have changed files or used up part of a limit.
 */
export const runAgent = (request: RunRequest, onEvent: (evt: AgentStreamEvent) => void): Promise<RunResult> => withQuestions(() => runOnce(request, onEvent));

/** Starts or calls a server and lists its tools. */
export async function checkServer(server: ServerSpec, folderPath?: string): Promise<CheckResult> {
  if (demo) return DEMO_OFF;
  const p = { runId: newRunId(), server, folderPath };
  if (window.smartAi) return window.smartAi.checkServer(p);
  return withQuestions(async () => (await devCall<CheckResult>('check-server', p)) ?? NOT_CONNECTED);
}

/** Runs the command of a plugin. In DEMO mode nothing is started. */
export async function runCommand(p: { runId: string; command: string; folderPath: string; timeoutSec?: number }): Promise<CommandResult> {
  if (demo) return { ok: true, code: 0, output: '(Demo: this command was not started)' };
  if (window.smartAi) return window.smartAi.runCommand(p);
  return withQuestions(async () => (await devCall<CommandResult>('run-command', p)) ?? NOT_CONNECTED);
}

/** For each command whether its program is installed, or null when nobody can tell. */
export async function canRun(commands: string[]): Promise<boolean[] | null> {
  if (demo) return null;
  const res = window.smartAi ? await window.smartAi.canRun({ commands }) : await devCall<Answer<{ can?: boolean[] }>>('can-run', { commands });
  return res?.can ?? null;
}

/** `npm run dev` only: shows the question here and tries again. Nothing was started before the answer. */
async function withQuestions<T extends { ok: boolean; reason?: FailReason; error?: string }>(start: () => Promise<T>): Promise<T> {
  for (;;) {
    const res = await start();
    const ask = (res as T & { ask?: Question }).ask;
    if (res.reason !== 'approval' || !ask) return res;
    const yes = window.confirm(`${ask.title}\n\n${ask.text}\n\n${ask.detail}\n\nOK allows it until "npm run dev" is stopped.`);
    const told = await devCall<Answer>('approve', { id: ask.id, reply: yes ? 'always' : 'no' });
    if (!yes || !told?.ok) return { ...res, reason: 'refused', error: yes ? told?.error ?? NOT_CONNECTED.error : 'It was not allowed, so nothing was started' };
  }
}

async function runOnce(request: RunRequest, onEvent: (evt: AgentStreamEvent) => void): Promise<RunResult> {
  if (demo) return runDemo(request, onEvent);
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
  if (demo) return { ok: false, message: DEMO_OFF.error };
  const p = { providerId, forceNew };
  const res = window.smartAi
    ? await window.smartAi.triggerCliLogin(p)
    : await devCall<{ ok: boolean; message?: string; error?: string }>('login', p);
  return { ok: Boolean(res?.ok), message: res?.message || res?.error || NOT_CONNECTED.error };
}

export interface LoadedState {
  state: SavedState;
  /** Something the user should know about their saved chats */
  problem?: string;
}

let mayStore = true;
/** false while the saved state belongs to a newer version. A notice says so, and trying again would not help. */
export const canStore = () => mayStore;

/** In the desktop app the state is a file, in the browser an entry in its storage. */
export async function loadState(): Promise<LoadedState> {
  const found: { state?: unknown; oldUserName?: string; problem?: string; error?: string; locked?: boolean } = window.smartAi
    ? await window.smartAi.loadDiskState()
    : loadFromStorage(localStorage);
  // The app must not start with an empty state then, because that would be saved over the real one.
  if (found.error) throw new Error(found.error);
  // The notice says why. Nothing is written until the app is updated.
  if (found.locked) mayStore = false;
  const { problem } = found;
  if (found.state) return { state: cleanState(found.state), problem };
  const state = problem ? cleanState(null) : fromVersion1(localStorage, found.oldUserName);
  if (!problem && (await storeState(state)).ok) eraseVersion1(localStorage);
  return { state, problem };
}

export async function storeState(state: SavedState): Promise<Answer> {
  if (!mayStore) return { ok: false, error: 'The saved chats belong to a newer version' };
  if (window.smartAi) return window.smartAi.saveDiskState(state);
  try {
    localStorage.setItem(STATE_ENTRY, JSON.stringify(state));
    return { ok: true };
  } catch {
    return { ok: false, error: 'The browser has no room left for it. Delete some chats.' };
  }
}
