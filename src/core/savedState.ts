/** Everything that is kept between two starts, in one object with a version. Keys are never part of it. */
import type { AIAgent, AgentAccount, AppMode, ChatThread, MCPServer, PluginHook, RoutingPolicy, RunRecord, TaskRun } from '../types/orchestrator';
import { INITIAL_AGENTS, INITIAL_MCPS, INITIAL_PLUGINS } from '../data/mockData';
import { cleanTrigger } from './extensions';
import { POLICIES } from './routing';

export const VERSION = 2;
export const STATE_ENTRY = 'smart_ai_state_v2';
const MAX_TASKS = 200;

export type AgentPrefs = Pick<AIAgent, 'enabled' | 'model' | 'activeAccountId' | 'limitedUntil' | 'limitTimeKnown'>;

export interface Settings {
  /** What the AIs call the user. Empty: they use no name. */
  userName: string;
  theme: 'dark' | 'light';
  mode: AppMode;
  policy: RoutingPolicy;
  folder: string;
  ollamaUrl: string;
  /** Move the work to another AI when one reaches its limit */
  switchAtLimit: boolean;
  /** Paid keys may be picked without asking, not only when nothing free is set up */
  allowPaid: boolean;
  /** How long to leave an AI alone after a limit, when it did not say when it is available again */
  waitSec: number;
  /** How long one run may take */
  timeoutSec: number;
  /** The AI tools may change files in the chosen folder */
  mayEdit: boolean;
  /** The first-run screen was finished or skipped. Only somebody who never used the app sees it. */
  setupDone: boolean;
}

export interface SavedState {
  version: typeof VERSION;
  settings: Settings;
  agents: Record<string, AgentPrefs>;
  accounts: AgentAccount[];
  mcps: MCPServer[];
  plugins: PluginHook[];
  chats: ChatThread[];
  activeChatId: string | null;
  pinned: string[];
  tasks: TaskRun[];
  runs: RunRecord[];
}

export const DEFAULT_SETTINGS: Settings = {
  userName: '', theme: 'dark', mode: 'LIVE', policy: POLICIES[0], folder: '', ollamaUrl: 'http://localhost:11434',
  switchAtLimit: true, allowPaid: false, waitSec: 300, timeoutSec: 600, mayEdit: false, setupDone: true,
};

const list = <T>(v: unknown, ok: (x: any) => boolean): T[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && ok(x)) : []) as T[];
/** Made by looking at the tools, by this version or by 1.4.0. All other accounts are keys the user entered. */
export const isToolSignIn = (a: Pick<AgentAccount, 'id'>): boolean => /^acct-(?:tool|real|ollama)-/.test(a.id);
const hasId = (x: any) => typeof x.id === 'string';
const within = (v: unknown, min: number, max: number, other: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : other);

const usable = (x: any) => hasId(x) && typeof x.trigger === 'string' && typeof x.name === 'string';
const cleanServer = (m: MCPServer): MCPServer => ({
  ...m,
  trigger: cleanTrigger('@', m.trigger),
  commandOrUrl: String(m.commandOrUrl ?? ''),
  attachedAgents: Array.isArray(m.attachedAgents) ? m.attachedAgents : [],
});

/** Makes a complete, usable state out of whatever was stored. A damaged part costs that part, not everything. */
export function cleanState(raw: any): SavedState {
  const s = raw?.settings ?? {};
  const d = DEFAULT_SETTINGS;
  const text = (v: unknown, other: string) => (typeof v === 'string' ? v : other);
  const chats = list<ChatThread>(raw?.chats, (t) => hasId(t) && Array.isArray(t.messages)).map((t) => ({
    ...t,
    messages: list<ChatThread['messages'][number]>(t.messages, (m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').map((m) => ({ ...m, at: m.at ?? 0 })),
  }));
  return {
    version: VERSION,
    settings: {
      userName: text(s.userName, '').trim(),
      theme: s.theme === 'light' ? 'light' : 'dark',
      mode: s.mode === 'DEMO' ? 'DEMO' : 'LIVE',
      policy: POLICIES.includes(s.policy) ? s.policy : d.policy,
      folder: text(s.folder, ''),
      ollamaUrl: text(s.ollamaUrl, '') || d.ollamaUrl,
      switchAtLimit: s.switchAtLimit !== false,
      allowPaid: s.allowPaid === true,
      waitSec: within(s.waitSec, 10, 86400, d.waitSec),
      timeoutSec: within(s.timeoutSec, 10, 7200, d.timeoutSec),
      mayEdit: s.mayEdit === true,
      setupDone: s.setupDone !== false,
    },
    agents: raw?.agents && typeof raw.agents === 'object' ? raw.agents : {},
    accounts: list<AgentAccount & { apiKey?: string }>(raw?.accounts, hasId).map(({ apiKey: _never, ...a }) => ({
      ...a,
      // Version 1 called every account free, also one with a key that is billed.
      tier: isToolSignIn(a) ? a.tier : 'PAID',
      authStatus: a.authStatus === 'Expired' ? 'Expired' : 'Authenticated',
    })),
    mcps: Array.isArray(raw?.mcps) ? list<MCPServer>(raw.mcps, usable).map(cleanServer) : INITIAL_MCPS,
    plugins: Array.isArray(raw?.plugins) ? list<PluginHook>(raw.plugins, (p) => usable(p) && typeof p.command === 'string') : INITIAL_PLUGINS,
    chats,
    activeChatId: chats.some((t) => t.id === raw?.activeChatId) ? raw.activeChatId : chats[0]?.id ?? null,
    pinned: Array.isArray(raw?.pinned) ? raw.pinned.filter((p: unknown) => typeof p === 'string') : [],
    // Whatever was running when the app closed is not running any more.
    tasks: list<TaskRun>(raw?.tasks, (t) => hasId(t) && typeof t.prompt === 'string').slice(0, MAX_TASKS).map((t) =>
      t.status === 'Running' ? { ...t, status: 'Stopped', errorReason: 'The app was closed while this was running' } : t
    ),
    runs: list<RunRecord>(raw?.runs, (r) => typeof r.at === 'number' && typeof r.agentId === 'string'),
  };
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

const parse = (storage: Storage, name: string): any => {
  try {
    return JSON.parse(storage.getItem(name) || 'null');
  } catch {
    return null;
  }
};

/** What version 1.4.0 kept in the browser storage. The account list stays there while it still holds old keys. */
const OLD_ENTRIES = [
  'smart_ai_user_name', 'smart_ai_active_folder', 'orchestrator_mode', 'orchestrator_theme', 'smart_ai_cooldown_sec',
  'smart_ai_ollama_url', 'smart_ai_pinned_projects', 'smart_ai_chat_threads',
];

export function fromVersion1(storage: Storage, oldUserName?: string): SavedState {
  const get = (name: string) => storage.getItem(name) || undefined;
  const usedBefore = oldUserName !== undefined || [...OLD_ENTRIES, 'smart_ai_accounts_v2'].some((name) => storage.getItem(name) !== null);
  return cleanState({
    settings: {
      setupDone: usedBefore,
      userName: get('smart_ai_user_name') ?? oldUserName,
      theme: get('orchestrator_theme'),
      mode: get('orchestrator_mode'),
      folder: get('smart_ai_active_folder'),
      ollamaUrl: get('smart_ai_ollama_url'),
      waitSec: get('smart_ai_cooldown_sec') ? Number(get('smart_ai_cooldown_sec')) : undefined,
    },
    accounts: list<AgentAccount>(parse(storage, 'smart_ai_accounts_v2'), (a) => a.isReal),
    pinned: parse(storage, 'smart_ai_pinned_projects'),
    // The error texts of version 1 were saved like answers. Mark them, so that no AI takes them for its own words.
    chats: list<ChatThread>(parse(storage, 'smart_ai_chat_threads'), (t) => Array.isArray(t.messages)).map((t) => ({
      ...t,
      messages: t.messages.map((m: any) => (m?.role === 'assistant' && /^(?:⚠️|Missing live credentials|Error:)/.test(m.content) ? { ...m, failed: true } : m)),
    })),
  });
}

/** Only after the new state was stored safely */
export const eraseVersion1 = (storage: Storage): void => OLD_ENTRIES.forEach((name) => storage.removeItem(name));

/** The browser's side of electron/stateFile.cjs */
export function loadFromStorage(storage: Storage, now = Date.now()): { state: any; problem?: string; locked?: boolean } {
  const text = storage.getItem(STATE_ENTRY);
  if (!text) return { state: null };
  const state = parse(storage, STATE_ENTRY);
  if (!Number.isInteger(state?.version)) {
    storage.setItem(`${STATE_ENTRY}_damaged_${now}`, text);
    storage.removeItem(STATE_ENTRY);
    return { state: null, problem: 'The saved chats could not be read. They were set aside in the browser storage.' };
  }
  if (state.version > VERSION) return { state: null, locked: true, problem: 'The saved chats belong to a newer version of Smart AI. Nothing is saved until you update.' };
  return { state };
}

export const agentPrefs = (agents: AIAgent[]): Record<string, AgentPrefs> =>
  Object.fromEntries(agents.map(({ id, enabled, model, activeAccountId, limitedUntil, limitTimeKnown }) => [id, { enabled, model, activeAccountId, limitedUntil, limitTimeKnown }]));

export const agentsWith = (prefs: Record<string, Partial<AgentPrefs>>): AIAgent[] =>
  INITIAL_AGENTS.map((a) => {
    const p = prefs[a.id];
    if (!p || typeof p !== 'object') return a;
    const enabled = typeof p.enabled === 'boolean' ? p.enabled : a.enabled;
    return {
      ...a,
      enabled,
      model: typeof p.model === 'string' ? p.model : undefined,
      activeAccountId: typeof p.activeAccountId === 'string' ? p.activeAccountId : undefined,
      limitedUntil: typeof p.limitedUntil === 'number' ? p.limitedUntil : undefined,
      limitTimeKnown: p.limitTimeKnown === true,
    };
  });
