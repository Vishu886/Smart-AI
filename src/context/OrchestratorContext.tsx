import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { applySavedCustomTheme } from '../utils/customTheme';
import {
  AIAgent,
  ActivityStep,
  AgentAccount,
  AppMode,
  ChatThread,
  MCPServer,
  NavView,
  PluginHook,
  RouteStepPlan,
  RoutingPolicy,
  StepOutput,
  TaskRun,
  TraceLogEntry,
} from '../types/orchestrator';
import {
  INITIAL_ACCOUNTS,
  INITIAL_AGENTS,
  INITIAL_CHAT_THREADS,
  INITIAL_MCPS,
  INITIAL_PINNED_PROJECTS,
  INITIAL_PLUGINS,
  INITIAL_ROUTE_PLAN,
  INITIAL_STEP_OUTPUTS,
  INITIAL_TASKS,
  INITIAL_TRACE_LOGS,
} from '../data/mockData';
import {
  FailReason,
  eraseSavedStateKeys,
  fetchKeysInfo,
  fetchLiveUsage,
  newRunId,
  removeApiKey,
  runAgent,
  saveApiKey,
  saveHandoverToDisk,
  scanLocalEnvironment,
  testRealOllama,
  triggerRealOAuth,
  verifyRealApiKey,
} from '../utils/realBridge';
import { estimateTokens } from '../core/tokenizer';
import { scheduleTasks } from '../core/prioritizer';
import { OPENAI_ACCOUNT, OPENAI_ENTRY, OldKey, eraseOldKeys, findOldKeys, moveOldKeys, providerOfAgent, storeAccounts } from '../core/oldKeys';
import {
  HANDOVER_COPY_PROMPT,
  QuotaAlert,
  buildHandoverMarkdown,
  classifyPromptTier,
  detectQuotaAlerts,
} from '../core/routingProtocol';

interface OrchestratorContextValue {
  userName: string;
  setUserName: (name: string) => void;
  activeFolder: string;
  setActiveFolder: (folder: string) => void;
  activeView: NavView;
  setActiveView: (v: NavView) => void;
  appMode: AppMode;
  setAppMode: (m: AppMode) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  routingPolicy: RoutingPolicy;
  setRoutingPolicy: (p: RoutingPolicy) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  autoRotateAccounts: boolean;
  setAutoRotateAccounts: (v: boolean) => void;
  cooldownWindowSec: number;
  setCooldownWindowSec: (s: number) => void;
  quotaAlerts: QuotaAlert[];
  generateAndSaveHandover: (folderPath?: string) => Promise<void>;

  agents: AIAgent[];
  toggleAgentEnabled: (id: string) => void;
  setAgentActiveAccount: (agentId: string, accountId: string) => void;
  resetQuotas: () => void;
  signInAgent: (agentId: string) => void;

  accounts: AgentAccount[];
  addAccount: (account: Omit<AgentAccount, 'id' | 'order' | 'hasKey'>, apiKey?: string) => Promise<boolean>;
  removeAccount: (id: string) => void;
  reauthAccount: (id: string) => void;
  connectRealOAuth: (providerId: string) => Promise<void>;
  verifyOpenAiAccount: (apiKey: string) => Promise<boolean>;
  testOllamaConnection: (url: string) => Promise<boolean>;
  syncLocalEnvironment: () => Promise<void>;
  /** Folders the AI tools may work in */
  allowedFolders: string[];
  /** Keys from version 1 that are still stored as plain text */
  oldKeysLeft: number;
  forgetOldKeys: () => Promise<void>;
  ollamaUrl: string;
  setOllamaUrl: (u: string) => void;

  mcps: MCPServer[];
  addMcp: (mcp: Omit<MCPServer, 'id' | 'status' | 'source' | 'description'>) => void;
  toggleMcp: (id: string) => void;
  removeMcp: (id: string) => void;

  plugins: PluginHook[];
  addPlugin: (plugin: Omit<PluginHook, 'id' | 'source' | 'description'>) => void;
  togglePlugin: (id: string) => void;
  removePlugin: (id: string) => void;

  tasks: TaskRun[];
  activeRoutePlan: RouteStepPlan[];
  traceLogs: TraceLogEntry[];
  stepOutputs: StepOutput[];
  isExecuting: boolean;
  previewRouteForPrompt: (prompt: string, target: string) => RouteStepPlan[];
  assignAndRunTask: (prompt: string, mode: string, target: string, project: string) => void;

  pinnedProjects: string[];
  pinProject: (name: string) => void;
  unpinProject: (name: string) => void;
  chatThreads: ChatThread[];
  activeChatId: string | null;
  setActiveChatId: (id: string | null) => void;
  createNewChat: () => void;
  deleteChat: (id: string) => void;
  sendChatMessage: (content: string, folderPath: string, routeMode: string) => void;
  isSendingChat: boolean;
  liveChatStatus: {
    agentId: string;
    modelLabel: string;
    currentAction: string;
    thoughtText: string;
    elapsedSec: number;
    streamingText: string;
    activityLog: { status: 'running' | 'done'; label: string }[];
    activitySteps: ActivityStep[];
    estimatedTokens: number;
    costTier: 'low' | 'medium' | 'high';
    wavesCount: number;
    steps: { label: string; status: 'done' | 'streaming' | 'upcoming' }[];
  } | null;

  toast: string | null;
  showToast: (msg: string) => void;
}

const OrchestratorContext = createContext<OrchestratorContextValue | null>(null);

function nowTimestamp(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const systemText = (userName: string) =>
  `You are Smart AI, an intelligent AI orchestrator. Address the user as ${userName}. Be concise and helpful.`;

const NEXT_STEP: Record<FailReason, string> = {
  limit: 'This AI has reached its limit. Try again later or choose another one.',
  login: 'Sign in again, or add an API key, in **Agents & Accounts**.',
  timeout: 'You can send it again. Nothing was repeated automatically.',
  stopped: '',
  missing: 'Install the tool, then press **Sync Real CLIs** in **Agents & Accounts**.',
  folder: 'Choose the project folder again.',
  trust: 'Send it again and allow the folder when asked. With `npm run dev`, set `SMART_AI_TRUST_GEMINI=1` for folders you trust.',
  other: '',
};

export const OrchestratorProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [userName, setUserNameState] = useState<string>(() => {
    return localStorage.getItem('smart_ai_user_name') || 'Vishal';
  });
  const [activeFolder, setActiveFolderState] = useState<string>(() => {
    return localStorage.getItem('smart_ai_active_folder') || '';
  });
  const setActiveFolder = (folder: string) => {
    setActiveFolderState(folder);
    localStorage.setItem('smart_ai_active_folder', folder);
  };
  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [appMode, setAppModeState] = useState<AppMode>(() => {
    const saved = localStorage.getItem('orchestrator_mode');
    return saved === 'DEMO' || saved === 'LIVE' ? saved : 'LIVE';
  });
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('orchestrator_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [routingPolicy, setRoutingPolicy] = useState<RoutingPolicy>('CLI-First (Highest Quota Left)');
  const [searchQuery, setSearchQuery] = useState('');
  const [autoRotateAccounts, setAutoRotateAccounts] = useState(true);
  const [cooldownWindowSec, setCooldownWindowSec] = useState<number>(() => {
    const saved = Number(localStorage.getItem('smart_ai_cooldown_sec'));
    return Number.isFinite(saved) && saved > 0 ? saved : 18;
  });

  const [allowedFolders, setAllowedFolders] = useState<string[]>([]);
  // Read before anything writes the account list, see storeAccounts().
  const oldKeys = useRef<OldKey[] | null>(null);
  if (!oldKeys.current) oldKeys.current = findOldKeys(localStorage);
  const [oldKeysLeft, setOldKeysLeft] = useState(0);
  const [ollamaUrl, setOllamaUrlState] = useState<string>(() => {
    return localStorage.getItem('smart_ai_ollama_url') || 'http://localhost:11434';
  });

  const [agents, setAgents] = useState<AIAgent[]>(INITIAL_AGENTS);
  const [accounts, setAccounts] = useState<AgentAccount[]>(() =>
    readLocalJson<AgentAccount[]>('smart_ai_accounts_v2', INITIAL_ACCOUNTS)
      .filter((a) => a.isReal)
      .map(({ apiKey: _moved, ...a }: AgentAccount & { apiKey?: string }) => ({ ...a, hasKey: false }))
  );
  const [mcps, setMcps] = useState<MCPServer[]>(INITIAL_MCPS);
  const [plugins, setPlugins] = useState<PluginHook[]>(INITIAL_PLUGINS);
  const [tasks, setTasks] = useState<TaskRun[]>(INITIAL_TASKS);

  const [activeRoutePlan, setActiveRoutePlan] = useState<RouteStepPlan[]>(INITIAL_ROUTE_PLAN);
  const [traceLogs, setTraceLogs] = useState<TraceLogEntry[]>(INITIAL_TRACE_LOGS);
  const [stepOutputs, setStepOutputs] = useState<StepOutput[]>(INITIAL_STEP_OUTPUTS);
  const [isExecuting, setIsExecuting] = useState(false);

  const [pinnedProjects, setPinnedProjects] = useState<string[]>(() =>
    readLocalJson('smart_ai_pinned_projects', INITIAL_PINNED_PROJECTS)
  );
  const [chatThreads, setChatThreads] = useState<ChatThread[]>(() =>
    readLocalJson('smart_ai_chat_threads', INITIAL_CHAT_THREADS)
  );
  const [activeChatId, setActiveChatId] = useState<string | null>(() => {
    const saved = readLocalJson<ChatThread[]>('smart_ai_chat_threads', INITIAL_CHAT_THREADS);
    return saved[0]?.id ?? null;
  });
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [liveChatStatus, setLiveChatStatus] = useState<OrchestratorContextValue['liveChatStatus']>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3000);
  };

  const quotaAlerts = useMemo(() => detectQuotaAlerts(agents), [agents]);

  const generateAndSaveHandover = async (folderPath?: string) => {
    const activeThread = chatThreads.find((t) => t.id === activeChatId);
    const lastUserMsg = [...(activeThread?.messages ?? [])].reverse().find((m) => m.role === 'user');
    const md = buildHandoverMarkdown({
      userName,
      lastPrompt: lastUserMsg?.content || tasks[0]?.prompt || '',
      agents,
      accounts,
      tasks,
      alerts: quotaAlerts,
    });

    const saved = await saveHandoverToDisk(md, folderPath || activeThread?.folderPath);
    if (!saved.ok) {
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'HANDOVER.md';
      a.click();
      URL.revokeObjectURL(url);
    }
    try {
      await navigator.clipboard.writeText(HANDOVER_COPY_PROMPT);
    } catch {
      // ignore clipboard errors
    }
    showToast(
      saved.ok
        ? `Saved HANDOVER.md & copied handover prompt`
        : `Downloaded HANDOVER.md & copied handover prompt`
    );
  };

  const setUserName = (name: string) => {
    const cleaned = name.trim() || 'Vishal';
    setUserNameState(cleaned);
    localStorage.setItem('smart_ai_user_name', cleaned);
    if (window.smartAi?.saveDiskState) {
      window.smartAi.saveDiskState({ userName: cleaned, accounts, pinnedProjects, chatThreads });
    }
    showToast(`AI will now call you "${cleaned}"`);
  };

  const setOllamaUrl = (u: string) => {
    setOllamaUrlState(u);
    localStorage.setItem('smart_ai_ollama_url', u);
  };

  useEffect(() => {
    storeAccounts(localStorage, accounts, oldKeys.current ?? []);
  }, [accounts]);

  useEffect(() => {
    localStorage.setItem('smart_ai_pinned_projects', JSON.stringify(pinnedProjects));
  }, [pinnedProjects]);

  useEffect(() => {
    localStorage.setItem('smart_ai_chat_threads', JSON.stringify(chatThreads));
  }, [chatThreads]);

  // Hydrate from Electron disk state (if in Electron) & always scan local CLIs/sessions
  useEffect(() => {
    if (window.smartAi) {
      window.smartAi.loadDiskState().then((disk) => {
        if (disk && typeof disk.userName === 'string' && disk.userName.trim()) {
          setUserNameState(disk.userName);
        }
      });
    }
    syncLocalEnvironment();
    // StrictMode runs effects twice; the keys must be moved once.
    if (!keysLoaded.current) {
      keysLoaded.current = true;
      loadKeys();
    }
  }, []);

  const keysLoaded = useRef(false);

  const loadKeys = async () => {
    if (!(await fetchKeysInfo())) return;
    const hadOpenAi = oldKeys.current?.some((k) => k.id === OPENAI_ACCOUNT);
    const { moved, left } = await moveOldKeys(localStorage, saveApiKey);
    oldKeys.current = left;
    const info = await fetchKeysInfo();
    if (!info) return;
    const saved = new Set(info.keys.map((k) => k.id));
    if (hadOpenAi && saved.has(OPENAI_ACCOUNT)) {
      setAccounts((prev) => (prev.some((a) => a.id === OPENAI_ACCOUNT) ? prev : [...prev, openAiAccount(OPENAI_ACCOUNT, 'OpenAI API')]));
    }
    setAccounts((prev) => prev.map((a) => ({ ...a, hasKey: saved.has(a.id) })));
    setAgents((prev) =>
      prev.map((a) => (a.id === 'openai-api' && info.keys.some((k) => k.provider === 'openai') ? { ...a, status: 'READY' } : a))
    );
    setOldKeysLeft(Math.max(left.length, info.oldKeysLeft));
    if (moved) showToast(`${moved} API key${moved > 1 ? 's are' : ' is'} now stored encrypted`);
  };

  const forgetOldKeys = async () => {
    const res = await eraseSavedStateKeys();
    if (!res.ok) {
      showToast(`The old keys could not be erased: ${res.error}`);
      return;
    }
    oldKeys.current = [];
    eraseOldKeys(localStorage);
    setOldKeysLeft(0);
    showToast('The old plain-text keys are erased');
  };

  const openAiAccount = (id: string, label: string): AgentAccount => ({
    id,
    label,
    emailOrHandle: 'API key',
    providerId: 'openai-api',
    providerName: 'OpenAI API',
    tier: 'PAID',
    authStatus: 'Authenticated',
    remainingPct: 100,
    resetIn: 'Pay per use',
    order: 1,
    hasKey: true,
    isReal: true,
  });

  const syncLocalEnvironment = async () => {
    const scan = await scanLocalEnvironment();
    if (!scan) {
      showToast('Static mode: use Verify / Test Local Endpoint to link live keys & Ollama');
      return;
    }

    setAllowedFolders(scan.allowedFolders ?? []);
    if (scan.workspacePath && !localStorage.getItem('smart_ai_active_folder')) {
      setActiveFolder(scan.workspacePath);
    }

    setAgents((prev) =>
      prev.map((ag) => {
        if (ag.id === 'ollama-local') {
          if (scan.configs.ollamaModels.length > 0) {
            return {
              ...ag,
              status: 'READY',
              enabled: true,
              description: `Ollama Local • ${scan.configs.ollamaModels.slice(0, 2).join(', ')}`,
            };
          }
          return {
            ...ag,
            status: 'DISABLED',
            enabled: false,
            description: 'Ollama not running on http://localhost:11434',
          };
        }
        const bin = scan.binaries[ag.id];
        if (ag.id === 'agy-cli' && (bin || scan.configs.agyAuthenticated)) {
          return {
            ...ag,
            status: 'READY',
            enabled: true,
            resetIn: 'Live CLI',
            planLabel: scan.configs.agyPlan || 'PERSONAL',
          };
        }
        if (ag.id === 'claude-cli' && (bin || scan.configs.claudeAccount)) {
          const plan = scan.configs.claudePlan || 'FREE';
          return {
            ...ag,
            status: 'READY',
            enabled: true,
            resetIn: 'Live CLI',
            tier: plan === 'FREE' ? 'FREE' : 'PAID',
            planLabel: plan,
          };
        }
        if (ag.id === 'gemini-cli' && (bin || scan.configs.geminiAuthenticated)) {
          return {
            ...ag,
            status: 'READY',
            enabled: true,
            resetIn: 'Live CLI',
            planLabel: scan.configs.agyPlan || 'GOOGLE',
          };
        }
        if (ag.tier !== 'PAID' && bin === null && ag.id !== 'ollama-local') {
          return { ...ag, status: 'MISSING_CLI', missingBinary: ag.id.replace('-cli', '') };
        }
        if (bin) {
          return { ...ag, status: 'READY' };
        }
        return ag;
      })
    );

    if (scan.configs.googleAccount) {
      const planLabel = scan.configs.agyPlan || 'PERSONAL';
      setAccounts((prev) => {
        const idx = prev.findIndex(
          (a) => a.emailOrHandle === scan.configs.googleAccount && a.providerId === 'agy-cli'
        );
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], planLabel };
          return next;
        }
        return [
          {
            id: `acct-real-agy-${Date.now()}`,
            label: scan.configs.googleAccount!,
            emailOrHandle: scan.configs.googleAccount!,
            providerId: 'agy-cli',
            providerName: 'Antigravity',
            tier: 'FREE',
            planLabel,
            authStatus: 'Authenticated',
            remainingPct: 100,
            resetIn: 'Live CLI',
            order: 1,
            isReal: true,
          },
          ...prev,
        ];
      });
    }

    if (scan.configs.claudeAccount) {
      const planLabel = scan.configs.claudePlan || 'FREE';
      setAccounts((prev) => {
        const idx = prev.findIndex(
          (a) => a.emailOrHandle === scan.configs.claudeAccount && a.providerId === 'claude-cli'
        );
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], planLabel };
          return next;
        }
        return [
          {
            id: `acct-real-claude-${Date.now()}`,
            label: scan.configs.claudeAccount!,
            emailOrHandle: scan.configs.claudeAccount!,
            providerId: 'claude-cli',
            providerName: 'Claude Code',
            tier: planLabel === 'FREE' ? 'FREE' : 'PAID',
            planLabel,
            authStatus: 'Authenticated',
            remainingPct: 100,
            resetIn: 'Live CLI',
            order: 1,
            isReal: true,
          },
          ...prev,
        ];
      });
    }

    if (scan.configs.discoveredMcps?.length) {
      setMcps((prev) => {
        const existingTriggers = new Set(prev.map((m) => m.trigger));
        const added = scan.configs.discoveredMcps!
          .filter((m) => !existingTriggers.has(m.trigger))
          .map((m) => ({
            id: m.id,
            name: m.name,
            trigger: m.trigger,
            transport: m.transport,
            commandOrUrl: m.commandOrUrl,
            description: `${m.transport} • Discovered from ${m.source}`,
            attachedAgents: m.source === 'claude' ? ['claude-cli'] : ['agy-cli'],
            enabled: true,
            source: m.source,
            status: 'Connected' as const,
          }));
        return added.length ? [...prev, ...added] : prev;
      });
    }

    if (scan.configs.discoveredPlugins?.length) {
      setPlugins((prev) => {
        const existingTriggers = new Set(prev.map((p) => p.trigger));
        const added = scan.configs.discoveredPlugins!
          .filter((p) => !existingTriggers.has(p.trigger))
          .map((p) => ({
            id: p.id,
            name: p.name,
            trigger: p.trigger,
            hookType: 'System Addon' as const,
            command: p.trigger,
            description: `Discovered ${p.source} plugin`,
            targetAgents: ['agy-cli'],
            enabled: true,
            source: p.source,
          }));
        return added.length ? [...prev, ...added] : prev;
      });
    }

    showToast('Synced real local CLI, accounts & MCP environment');

    // Also pull real live quota from `agy usage`
    refreshLiveUsage();
  };

  const refreshLiveUsage = async () => {
    const usage = await fetchLiveUsage();
    if (!usage?.ok) return;

    const agyUsage = usage.agy;
    const claudeUsage = usage.claude;

    if (!agyUsage && !claudeUsage) return;

    setAgents((prev) =>
      prev.map((ag) => {
        if (ag.id === 'agy-cli' && agyUsage && agyUsage.fiveHourRemainingPct !== null) {
          const pct = agyUsage.fiveHourRemainingPct;
          return {
            ...ag,
            rpdUsed: Math.round(((100 - pct) / 100) * ag.rpdLimit),
            resetIn: agyUsage.fiveHourResetIn,
            fiveHourLeftPct: pct,
            fiveHourResetIn: agyUsage.fiveHourResetIn,
            fiveHourResetIso: agyUsage.fiveHourResetIso ?? null,
            weeklyLeftPct: agyUsage.weeklyRemainingPct ?? undefined,
            weeklyResetIn: agyUsage.weeklyResetIn,
            weeklyResetIso: agyUsage.weeklyResetIso ?? null,
            status: pct <= 0 ? 'LIMIT' : ag.enabled ? 'READY' : 'DISABLED',
          };
        }
        if (ag.id === 'claude-cli' && claudeUsage) {
          const pct = claudeUsage.fiveHourRemainingPct;
          return {
            ...ag,
            resetIn: claudeUsage.fiveHourResetIn,
            fiveHourLeftPct: pct,
            fiveHourResetIn: claudeUsage.fiveHourResetIn,
            fiveHourResetIso: claudeUsage.fiveHourResetIso ?? null,
            weeklyLeftPct: claudeUsage.weeklyRemainingPct,
            weeklyResetIn: claudeUsage.weeklyResetIn,
            weeklyResetIso: claudeUsage.weeklyResetIso ?? null,
            status: pct <= 0 ? 'LIMIT' : ag.status,
          };
        }
        return ag;
      })
    );

    setAccounts((prev) =>
      prev.map((acct) => {
        if (acct.providerId === 'agy-cli' && agyUsage && agyUsage.fiveHourRemainingPct !== null) {
          const pct = agyUsage.fiveHourRemainingPct;
          return {
            ...acct,
            remainingPct: pct,
            resetIn: agyUsage.fiveHourResetIn,
            authStatus: pct <= 0 ? 'Cooldown' : 'Authenticated',
          };
        }
        if (acct.providerId === 'claude-cli' && claudeUsage) {
          const pct = claudeUsage.fiveHourRemainingPct;
          return {
            ...acct,
            remainingPct: pct,
            resetIn: claudeUsage.fiveHourResetIn,
            authStatus: pct <= 0 ? 'Cooldown' : acct.authStatus,
          };
        }
        return acct;
      })
    );
  };

  const setAppMode = (m: AppMode) => {
    setAppModeState(m);
    localStorage.setItem('orchestrator_mode', m);
    showToast(`Switched to ${m === 'LIVE' ? 'LIVE (CLIs & APIs)' : 'DEMO (Offline)'} mode`);
  };

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      localStorage.setItem('orchestrator_theme', next);
      return next;
    });
  };

  useEffect(() => {
    applySavedCustomTheme();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
  }, [theme]);

  // Real-time 1s cooldown & reset countdown ticker for agents and accounts
  useEffect(() => {
    const timer = setInterval(() => {
      setAgents((prev) =>
        prev.map((a) => {
          if (a.status === 'COOLDOWN' && a.cooldownSeconds && a.cooldownSeconds > 0) {
            const nextSec = a.cooldownSeconds - 1;
            if (nextSec === 0) {
              return { ...a, status: 'READY', cooldownSeconds: 0, rpmUsed: Math.max(0, a.rpmUsed - 4) };
            }
            return { ...a, cooldownSeconds: nextSec };
          }
          return a;
        })
      );
      setAccounts((prev) =>
        prev.map((acct) => {
          if (acct.authStatus === 'Cooldown' && acct.cooldownSeconds && acct.cooldownSeconds > 0) {
            const nextSec = acct.cooldownSeconds - 1;
            if (nextSec === 0) {
              return { ...acct, authStatus: 'Authenticated', cooldownSeconds: 0 };
            }
            return { ...acct, cooldownSeconds: nextSec };
          }
          return acct;
        })
      );
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const toggleAgentEnabled = (id: string) => {
    setAgents((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const nextEnabled = !a.enabled;
        return {
          ...a,
          enabled: nextEnabled,
          status: nextEnabled ? (a.rpdUsed >= a.rpdLimit ? 'LIMIT' : 'READY') : 'DISABLED',
        };
      })
    );
  };

  const setAgentActiveAccount = (agentId: string, accountId: string) => {
    setAgents((prev) => prev.map((a) => (a.id === agentId ? { ...a, activeAccountId: accountId } : a)));
  };

  const resetQuotas = () => {
    setAgents((prev) =>
      prev.map((a) => ({
        ...a,
        rpmUsed: 0,
        rpdUsed: 0,
        spendUsed: a.spendCap ? 0 : a.spendUsed,
        cooldownSeconds: 0,
        status: a.enabled ? 'READY' : 'DISABLED',
      }))
    );
    showToast('All agent RPM/RPD quotas reset to 100%');
  };

  const signInAgent = async (agentId: string) => {
    await connectRealOAuth(agentId);
    setAgents((prev) =>
      prev.map((a) =>
        a.id === agentId ? { ...a, status: 'READY', enabled: true, rpmUsed: 0, rpdUsed: 12 } : a
      )
    );
  };

  const connectRealOAuth = async (providerId: string) => {
    const res = await triggerRealOAuth(providerId);
    showToast(res.message);
  };

  const verifyOpenAiAccount = async (apiKey: string): Promise<boolean> => {
    const res = await verifyRealApiKey('openai', apiKey);
    if (!res.ok) {
      showToast(`OpenAI verification failed: ${res.error}`);
      return false;
    }
    const id = accounts.find((a) => a.providerId === 'openai-api')?.id ?? OPENAI_ACCOUNT;
    const saved = await saveApiKey(id, 'openai', apiKey);
    if (!saved.ok) {
      showToast(`The key works but could not be saved: ${saved.error}`);
      return false;
    }
    // The new key replaces an old plain-text one, so that must not come back at the next start.
    oldKeys.current = (oldKeys.current ?? []).filter((k) => k.id !== id && k.id !== OPENAI_ACCOUNT);
    localStorage.removeItem(OPENAI_ENTRY);
    setOldKeysLeft((n) => Math.min(n, oldKeys.current!.length));
    setAgents((prev) => prev.map((a) => (a.id === 'openai-api' ? { ...a, status: 'READY', enabled: true } : a)));
    setAccounts((prev) => [
      ...prev.filter((a) => a.id !== id),
      openAiAccount(id, `OpenAI API (${res.count ?? 'live'} models)`),
    ]);
    showToast(
      saved.kept === 'encrypted'
        ? `OpenAI API verified (${res.count} models available)`
        : 'OpenAI API verified. The key is kept only until you close the app.'
    );
    return true;
  };

  const testOllamaConnection = async (url: string): Promise<boolean> => {
    setOllamaUrl(url);
    const res = await testRealOllama(url);
    if (res.ok) {
      setAgents((prev) =>
        prev.map((a) =>
          a.id === 'ollama-local'
            ? {
                ...a,
                status: 'READY',
                enabled: true,
                description: `Local LLM • ${res.models?.slice(0, 2).join(', ') || url}`,
              }
            : a
        )
      );
      setAccounts((prev) => {
        const filtered = prev.filter((a) => a.providerId !== 'ollama-local');
        return [
          ...filtered,
          {
            id: `acct-ollama-${Date.now()}`,
            label: `Ollama (${res.models?.length ?? 0} models)`,
            emailOrHandle: url,
            providerId: 'ollama-local',
            providerName: 'Ollama Local',
            tier: 'LOCAL',
            authStatus: 'Authenticated',
            remainingPct: 100,
            resetIn: 'Unlimited',
            order: 1,
            endpointUrl: url,
            isReal: true,
          },
        ];
      });
      showToast(`Connected to Ollama (${res.models?.length ?? 0} models ready)`);
      return true;
    }
    showToast(`Ollama unreachable: ${res.error}`);
    return false;
  };

  const addAccount = async (account: Omit<AgentAccount, 'id' | 'order' | 'hasKey'>, apiKey?: string): Promise<boolean> => {
    const id = `acct-${Date.now()}`;
    if (apiKey) {
      const saved = await saveApiKey(id, providerOfAgent(account.providerId), apiKey);
      if (!saved.ok) {
        showToast(`The key could not be saved: ${saved.error}`);
        return false;
      }
    }
    const providerAccts = accounts.filter((a) => a.providerId === account.providerId);
    const newAcct: AgentAccount = {
      ...account,
      id,
      hasKey: Boolean(apiKey),
      order: providerAccts.length + 1,
      isReal: true,
    };
    setAccounts((prev) => [...prev, newAcct]);
    setAgents((prev) =>
      prev.map((ag) =>
        ag.id === account.providerId
          ? {
              ...ag,
              accountsCount: ag.accountsCount + 1,
              status: 'READY',
              enabled: true,
              resetIn: ag.tier === 'LOCAL' ? 'Unlimited' : 'Live Key',
            }
          : ag
      )
    );
    showToast(`Linked ${account.label} to ${account.providerName}`);
    return true;
  };

  const removeAccount = (id: string) => {
    const target = accounts.find((a) => a.id === id);
    if (target?.hasKey) removeApiKey(id);
    const old = oldKeys.current?.find((k) => k.id === id);
    if (old) {
      oldKeys.current = oldKeys.current!.filter((k) => k !== old);
      if (localStorage.getItem(OPENAI_ENTRY)?.trim() === old.value) localStorage.removeItem(OPENAI_ENTRY);
      setOldKeysLeft((n) => Math.max(0, n - 1));
    }
    setAccounts((prev) => prev.filter((a) => a.id !== id));
    if (target) {
      setAgents((prev) =>
        prev.map((ag) =>
          ag.id === target.providerId
            ? { ...ag, accountsCount: Math.max(0, ag.accountsCount - 1) }
            : ag
        )
      );
      showToast(`Removed account ${target.label}`);
    }
  };

  const reauthAccount = async (id: string) => {
    const target = accounts.find((a) => a.id === id);
    if (target) {
      await connectRealOAuth(target.providerId);
    }
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === id
          ? { ...a, authStatus: 'Authenticated', cooldownSeconds: 0, remainingPct: 100, resetIn: '6h 00m' }
          : a
      )
    );
  };

  const addMcp = (mcp: Omit<MCPServer, 'id' | 'status' | 'source' | 'description'>) => {
    const trigger = mcp.trigger.startsWith('@') ? mcp.trigger : `@${mcp.trigger}`;
    const newMcp: MCPServer = {
      ...mcp,
      id: `mcp-${Date.now()}`,
      trigger,
      source: 'orchestrator',
      status: 'Connected',
      description: `${mcp.transport} • ${mcp.commandOrUrl.slice(0, 32)}`,
    };
    setMcps((prev) => [newMcp, ...prev]);
    showToast(`Registered MCP server ${trigger}`);
  };

  const toggleMcp = (id: string) => {
    setMcps((prev) => prev.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m)));
  };

  const removeMcp = (id: string) => {
    setMcps((prev) => prev.filter((m) => m.id !== id));
    showToast('MCP server removed');
  };

  const addPlugin = (plugin: Omit<PluginHook, 'id' | 'source' | 'description'>) => {
    const trigger = plugin.trigger.startsWith('/') ? plugin.trigger : `/${plugin.trigger}`;
    const newPlugin: PluginHook = {
      ...plugin,
      id: `plug-${Date.now()}`,
      trigger,
      source: 'orchestrator',
      description: `${plugin.hookType} executing \`${plugin.command}\``,
    };
    setPlugins((prev) => [newPlugin, ...prev]);
    showToast(`Added plugin ${trigger}`);
  };

  const togglePlugin = (id: string) => {
    setPlugins((prev) => prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p)));
  };

  const removePlugin = (id: string) => {
    setPlugins((prev) => prev.filter((p) => p.id !== id));
    showToast('Plugin removed');
  };

  const previewRouteForPrompt = (prompt: string, target: string, mode = 'Smart Auto-Distribute'): RouteStepPlan[] => {
    if (!prompt.trim()) {
      setActiveRoutePlan([]);
      showToast('Enter a task prompt first to preview route');
      return [];
    }

    const readyAgents = agents
      .filter((a) => a.enabled && a.status === 'READY')
      .sort((a, b) => {
        const leftA = a.fiveHourLeftPct ?? Math.round(((a.rpdLimit - a.rpdUsed) / Math.max(1, a.rpdLimit)) * 100);
        const leftB = b.fiveHourLeftPct ?? Math.round(((b.rpdLimit - b.rpdUsed) / Math.max(1, b.rpdLimit)) * 100);
        return leftB - leftA;
      });

    if (readyAgents.length === 0) {
      setActiveRoutePlan([]);
      showToast('No READY agents available. Link an account or sync local CLIs first.');
      return [];
    }

    const explicit = agents.find((a) => target.startsWith(a.id) && a.enabled && a.status === 'READY');
    const primary = explicit ?? readyAgents[0];
    const secondary = readyAgents[1] ?? primary;
    const tierInfo = classifyPromptTier(prompt);

    const quotaStr = (ag: AIAgent) => {
      const left = ag.fiveHourLeftPct ?? Math.round(((ag.rpdLimit - ag.rpdUsed) / Math.max(1, ag.rpdLimit)) * 100);
      return `${left}% left`;
    };
    const acctFor = (ag: AIAgent) =>
      accounts.find((ac) => ac.providerId === ag.id)?.label || 'Local CLI';

    if (mode === 'Single Best Agent') {
      const single: RouteStepPlan[] = [
        {
          stepId: 'step-1',
          label: `step-1: ${tierInfo.agentRole}`,
          agentId: primary.id,
          accountLabel: acctFor(primary),
          skillMatch: `${tierInfo.tier} • ${tierInfo.effortLevel}`,
          quotaLeft: quotaStr(primary),
          score: 0.96,
          reason: `${routingPolicy} • ${tierInfo.reason}`,
        },
      ];
      setActiveRoutePlan(single);
      return single;
    }

    const newPlan: RouteStepPlan[] = [
      {
        stepId: 'step-1',
        label: `step-1: ${tierInfo.agentRole}`,
        agentId: primary.id,
        accountLabel: acctFor(primary),
        skillMatch: `${tierInfo.tier} • ${tierInfo.effortLevel}`,
        quotaLeft: quotaStr(primary),
        score: 0.95,
        reason: `Highest quota (${routingPolicy})`,
      },
      {
        stepId: 'step-2',
        label: 'step-2: Verify & Summarize',
        agentId: secondary.id,
        accountLabel: acctFor(secondary),
        skillMatch: 'Tier 3 • low',
        quotaLeft: quotaStr(secondary),
        score: 0.9,
        reason:
          secondary.id === primary.id
            ? 'Single ready CLI handles verification'
            : 'Secondary ready CLI for verification',
      },
    ];
    setActiveRoutePlan(newPlan);
    return newPlan;
  };

  const assignAndRunTask = async (prompt: string, mode: string, target: string, project: string) => {
    if (isExecuting || !prompt.trim()) return;
    const plan = previewRouteForPrompt(prompt, target, mode);
    if (plan.length === 0) return;

    setIsExecuting(true);
    const tierInfo = classifyPromptTier(prompt);
    const mentionedMcps = mcps.filter((m) => prompt.includes(m.trigger)).map((m) => m.trigger);
    const mentionedPlugins = plugins.filter((p) => prompt.includes(p.trigger)).map((p) => p.trigger);
    const tags = [...mentionedMcps, ...mentionedPlugins];

    setTraceLogs([
      {
        id: `log-${Date.now()}-1`,
        timestamp: nowTimestamp(),
        type: 'planner',
        message: `Planner assigned ${tierInfo.tier} (${tierInfo.effortLevel}) • ${plan.length} step(s) in ${activeFolder || 'workspace'}`,
      },
    ]);
    setStepOutputs([]);

    const step = plan[0];
    const activeAcct = accounts.find((a) => a.providerId === step.agentId && a.hasKey);

    setTraceLogs((prev) => [
      ...prev,
      {
        id: `log-${Date.now()}-start`,
        timestamp: nowTimestamp(),
        type: 'info',
        message: `Dispatching ${step.stepId} to ${step.agentId} (${step.accountLabel})...`,
      },
    ]);

    const t0 = performance.now();
    let result = await runAgent(
      {
        runId: newRunId(),
        agentId: step.agentId,
        messages: [{ role: 'user', content: prompt }],
        system: systemText(userName),
        accountId: activeAcct?.id,
        endpointUrl: ollamaUrl,
        folderPath: activeFolder,
      },
      (evt) => {
        if (evt.type === 'tool' && evt.label) {
          setTraceLogs((prev) => [
            ...prev,
            {
              id: `log-${Date.now()}-${Math.random()}`,
              timestamp: nowTimestamp(),
              type: evt.status === 'error' ? 'warning' : 'info',
              message: `${evt.status === 'running' ? 'Running' : 'Ran'} (${evt.label})`,
            },
          ]);
        }
      }
    );

    let usedAgentId = step.agentId;
    let failoverFrom: string | undefined;

    // Real 429 / rate-limit failover to next READY agent
    if (result.reason === 'limit' && autoRotateAccounts) {
      setAgents((prev) =>
        prev.map((a) =>
          a.id === step.agentId ? { ...a, status: 'COOLDOWN', cooldownSeconds: cooldownWindowSec } : a
        )
      );
      const fallback = agents.find((a) => a.id !== step.agentId && a.enabled && a.status === 'READY');
      if (fallback) {
        failoverFrom = step.agentId;
        usedAgentId = fallback.id;
        setTraceLogs((prev) => [
          ...prev,
          {
            id: `log-${Date.now()}-failover`,
            timestamp: nowTimestamp(),
            type: 'warning',
            message: `${step.agentId} hit rate limit (${cooldownWindowSec}s cooldown) → failing over to ${fallback.id}`,
          },
        ]);
        const fbAcct = accounts.find((a) => a.providerId === fallback.id && a.hasKey);
        result = await runAgent(
          {
            runId: newRunId(),
            agentId: fallback.id,
            messages: [{ role: 'user', content: prompt }],
            system: systemText(userName),
            accountId: fbAcct?.id,
            endpointUrl: ollamaUrl,
            folderPath: activeFolder,
          },
          () => {}
        );
      }
    }

    const latencyMs = Math.round(performance.now() - t0);
    const durationSec = Number((latencyMs / 1000).toFixed(2));
    const tokensIn = result.tokensIn || 0;
    const tokensOut = result.tokensOut || 0;

    setTraceLogs((prev) => [
      ...prev,
      {
        id: `log-${Date.now()}-done`,
        timestamp: nowTimestamp(),
        type: result.ok ? 'success' : 'error',
        message: result.ok
          ? `Completed via ${usedAgentId} (${result.modelUsed || usedAgentId}) in ${durationSec}s`
          : `Failed: ${result.error}`,
      },
    ]);

    const outputCard: StepOutput = {
      stepId: step.stepId,
      agentId: usedAgentId,
      accountLabel: accounts.find((a) => a.providerId === usedAgentId)?.label || 'Local CLI',
      tags,
      failoverFrom,
      tokensIn,
      tokensOut,
      cost: '$0.00',
      latencyMs,
      output: result.ok ? result.output || '(Empty response)' : `Error: ${result.error}`,
    };
    setStepOutputs([outputCard]);

    if (result.ok) {
      setAgents((prev) =>
        prev.map((a) =>
          a.id === usedAgentId ? { ...a, rpdUsed: a.rpdUsed + 1, rpmUsed: a.rpmUsed + 1 } : a
        )
      );
      setTasks((prev) => [
        {
          id: `task-${Date.now()}`,
          title: prompt.slice(0, 48) + (prompt.length > 48 ? '...' : ''),
          prompt,
          project: activeFolder || project,
          agentSummary: `${usedAgentId} (${result.modelUsed || usedAgentId})`,
          stepsCount: plan.length,
          durationSec,
          tokens: tokensIn + tokensOut,
          status: 'Completed',
          timestamp: 'Just now',
          plan,
        },
        ...prev,
      ]);
      if (usedAgentId === 'agy-cli') refreshLiveUsage();
      showToast(`Task completed via ${usedAgentId} (${durationSec}s)`);
    } else {
      showToast(`Task failed: ${result.error}`);
    }

    setIsExecuting(false);
  };

  const pinProject = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setPinnedProjects((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    showToast(`Pinned project "${clean}"`);
  };

  const unpinProject = (name: string) => {
    setPinnedProjects((prev) => prev.filter((p) => p !== name));
  };

  const createNewChat = () => {
    const newThread: ChatThread = {
      id: `chat-${Date.now()}`,
      title: 'New Chat',
      project: 'Current Workspace',
      folderPath: activeFolder,
      messages: [],
    };
    setChatThreads((prev) => [newThread, ...prev]);
    setActiveChatId(newThread.id);
  };

  const deleteChat = (id: string) => {
    setChatThreads((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (activeChatId === id) {
        setActiveChatId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const sendChatMessage = async (content: string, folderPath: string, routeMode: string) => {
    if (!content.trim() || isSendingChat) return;

    const explicitAgent = agents.find((a) => routeMode.startsWith(a.id));
    const linkedWithKey = accounts.find((a) => a.hasKey && a.authStatus === 'Authenticated');
    const ollamaReady = agents.find((a) => a.id === 'ollama-local' && a.status === 'READY' && a.enabled);
    const readyAgent =
      explicitAgent ??
      (linkedWithKey ? agents.find((a) => a.id === linkedWithKey.providerId) : null) ??
      ollamaReady ??
      agents.find((a) => a.enabled && a.status === 'READY') ??
      agents[0];

    const selectedProviderId = readyAgent.id;
    const defaultModelLabel: Record<string, string> = {
      'agy-cli': 'agy (Antigravity CLI)',
      'claude-cli': 'claude (Claude Code CLI)',
      'chatgpt-cli': 'codex (OpenAI Codex CLI)',
      'gemini-cli': 'gemini (Gemini CLI)',
      'openai-api': 'gpt-4o-mini',
      'claude-api': 'Claude (Anthropic API)',
      'ollama-local': 'llama3.2 (Ollama)',
    };
    const modelLabel = defaultModelLabel[selectedProviderId] || selectedProviderId;

    let targetThreadId = activeChatId;
    if (!targetThreadId) {
      const created: ChatThread = {
        id: `chat-${Date.now()}`,
        title: content.slice(0, 34),
        project: folderPath.split(/[\\/]/).filter(Boolean).pop() || 'Workspace',
        folderPath,
        messages: [],
      };
      targetThreadId = created.id;
      setChatThreads((prev) => [created, ...prev]);
      setActiveChatId(created.id);
    }

    const userMsg = {
      id: `msg-${Date.now()}-u`,
      role: 'user' as const,
      content,
      timestamp: 'Just now',
    };

    // Immediately show user's message + live orchestration progress
    setChatThreads((prev) =>
      prev.map((t) =>
        t.id === targetThreadId
          ? {
              ...t,
              title: t.messages.length === 0 ? content.slice(0, 34) : t.title,
              folderPath,
              messages: [...t.messages, userMsg],
            }
          : t
      )
    );

    // Live token estimation, tier classification & DAG wave prioritization
    const tierInfo = classifyPromptTier(content);
    const hasCode = /```|function\s|const\s|import\s|class\s|\.tsx|\.ts|\.rs/i.test(content);
    const toolMentions = (content.match(/(@[a-zA-Z0-9_-]+|\/[a-zA-Z0-9_-]+)/g) || []).length;
    const estimate = estimateTokens({
      prompt: content,
      contentMode: hasCode ? 'code' : 'mixed',
      overheadTokens: 2500,
      historyTokens: 0,
      roundTrips: Math.max(1, 1 + toolMentions),
      avgToolOutputTokens: 600,
      avgModelOutputTokens: 350,
    });

    const plan = scheduleTasks([
      { id: 'c1', title: 'Context & Quota Check', phase: 'read', dependsOn: [] },
      { id: 'c2', title: `Execute via ${modelLabel}`, phase: 'write', dependsOn: ['c1'] },
      { id: 'c3', title: 'Observe & Verify Output', phase: 'verify', dependsOn: ['c2'] },
    ]);

    setIsSendingChat(true);
    let capturedSteps: ActivityStep[] = [
      {
        id: `act-${Date.now()}-0`,
        kind: 'thought',
        status: 'running',
        label: 'Analyzing prompt and assembling context...',
        startedAtMs: Date.now(),
      },
    ];
    setLiveChatStatus({
      agentId: selectedProviderId,
      modelLabel,
      thoughtText: 'Analyzing prompt and assembling context...',
      elapsedSec: 0,
      streamingText: '',
      activityLog: [],
      activitySteps: capturedSteps,
      estimatedTokens: estimate.grandTotalTokens,
      costTier: estimate.costTier,
      wavesCount: plan.waves.length,
      currentAction: `Context → Plan (${plan.waves.length} waves) → Running ${modelLabel}...`,
      steps: [
        { label: '1. Context', status: 'done' },
        { label: '2. Plan', status: 'done' },
        { label: `3. Tool Execution (${selectedProviderId})`, status: 'streaming' },
        { label: '4. Observe', status: 'upcoming' },
        { label: '5. Verify', status: 'upcoming' },
      ],
    });

    const startTime = performance.now();
    const activeAcct = accounts.find((a) => a.providerId === selectedProviderId && a.hasKey);

    const result = await runAgent(
      {
        runId: newRunId(),
        agentId: selectedProviderId,
        messages: [{ role: 'user', content }],
        system: systemText(userName),
        accountId: activeAcct?.id,
        endpointUrl: ollamaUrl,
        folderPath,
      },
      (evt) => {
        setLiveChatStatus((prev) => {
          if (!prev) return prev;
          const nextElapsed = evt.elapsedSec ?? prev.elapsedSec;
          const now = Date.now();
          let nextSteps = [...prev.activitySteps];

          const closeRunningThoughts = () => {
            nextSteps = nextSteps.map((s) =>
              s.kind === 'thought' && s.status === 'running'
                ? { ...s, status: 'done', durationSec: Number(((now - s.startedAtMs) / 1000).toFixed(1)) }
                : s
            );
          };

          if (evt.type === 'tick') {
            return { ...prev, elapsedSec: nextElapsed };
          }
          if (evt.type === 'thought' && evt.text) {
            const last = nextSteps[nextSteps.length - 1];
            if (last && last.kind === 'thought' && last.status === 'running') {
              nextSteps[nextSteps.length - 1] = {
                ...last,
                label: evt.text,
                detail: evt.detail || last.detail || evt.text,
              };
            } else {
              closeRunningThoughts();
              nextSteps.push({
                id: `act-${now}-${nextSteps.length}`,
                kind: 'thought',
                status: 'running',
                label: evt.text,
                detail: evt.detail || evt.text,
                startedAtMs: now,
              });
            }
            capturedSteps = nextSteps;
            return {
              ...prev,
              elapsedSec: nextElapsed,
              thoughtText: evt.text,
              activitySteps: nextSteps,
              currentAction: `Thought for ${nextElapsed}s`,
            };
          }
          if (evt.type === 'tool' && evt.label) {
            closeRunningThoughts();
            const kind = evt.kind || 'command';
            const status = evt.status || 'running';
            const idx = nextSteps.findIndex(
              (s) => s.kind === kind && s.label === evt.label && s.status === 'running'
            );
            if (idx >= 0) {
              nextSteps[idx] = {
                ...nextSteps[idx],
                status,
                detail: evt.detail || nextSteps[idx].detail,
                durationSec:
                  status !== 'running'
                    ? Number(((now - nextSteps[idx].startedAtMs) / 1000).toFixed(1))
                    : undefined,
              };
            } else {
              nextSteps.push({
                id: `act-${now}-${nextSteps.length}`,
                kind,
                status,
                label: evt.label,
                detail: evt.detail,
                startedAtMs: now,
                durationSec: status !== 'running' ? 0.1 : undefined,
              });
            }
            capturedSteps = nextSteps;

            const existsIdx = prev.activityLog.findIndex((a) => a.label === evt.label);
            const nextLog = [...prev.activityLog];
            const logStatus = status === 'running' ? 'running' : 'done';
            if (existsIdx >= 0) {
              nextLog[existsIdx] = { status: logStatus, label: evt.label };
            } else {
              nextLog.push({ status: logStatus, label: evt.label });
            }
            return {
              ...prev,
              elapsedSec: nextElapsed,
              activityLog: nextLog,
              activitySteps: nextSteps,
              currentAction:
                status === 'running' ? `Running (${evt.label})... ${nextElapsed}s` : `Ran (${evt.label})`,
            };
          }
          if (evt.type === 'delta' && evt.text) {
            closeRunningThoughts();
            capturedSteps = nextSteps;
            return {
              ...prev,
              elapsedSec: nextElapsed,
              activitySteps: nextSteps,
              streamingText: prev.streamingText + evt.text,
              currentAction: `Streaming response from ${modelLabel}...`,
              steps: [
                { label: '1. Context', status: 'done' },
                { label: '2. Plan', status: 'done' },
                { label: `3. Tool Execution (${selectedProviderId})`, status: 'done' },
                { label: '4. Observe', status: 'streaming' },
                { label: '5. Verify', status: 'upcoming' },
              ],
            };
          }
          return prev;
        });
      }
    );

    const endNow = Date.now();
    const finalizedSteps: ActivityStep[] = capturedSteps.map((s) =>
      s.status === 'running'
        ? {
            ...s,
            status: result.ok ? 'done' : 'error',
            durationSec: Number(((endNow - s.startedAtMs) / 1000).toFixed(1)),
          }
        : s
    );
    const elapsedSec = Number(((performance.now() - startTime) / 1000).toFixed(2));
    const tokensIn = result.tokensIn || 0;
    const tokensOut = result.tokensOut || 0;
    const resolvedModel = result.modelUsed || modelLabel;

    const replyText = result.ok
      ? result.output || '(Empty response)'
      : [result.output, `⚠️ ${result.error}`, NEXT_STEP[result.reason ?? 'other']].filter(Boolean).join('\n\n');

    const assistantMsg = {
      id: `msg-${Date.now()}-a`,
      role: 'assistant' as const,
      content: replyText,
      timestamp: 'Just now',
      activitySteps: finalizedSteps,
      orchestration: {
        summary: result.ok
          ? `Answered for ${userName} via ${selectedProviderId}`
          : `Failed on ${selectedProviderId}`,
        model: resolvedModel,
        tokensIn,
        tokensOut,
        estimatedTokens: estimate.grandTotalTokens,
        costTier: estimate.costTier,
        stepsCount: 5,
        durationSec: elapsedSec,
        cost: readyAgent.tier === 'PAID' ? '$0.01' : '$0.00',
        steps: [
          { label: '1. Context', status: 'done' as const },
          { label: `2. Plan (${plan.waves.length} waves)`, status: 'done' as const },
          {
            label: result.ok ? `3. Execute (${resolvedModel})` : '3. Auth / CLI required',
            status: 'done' as const,
          },
          { label: '4. Observe', status: 'done' as const },
          { label: result.ok ? '5. Verify' : '5. Skipped', status: 'done' as const },
        ],
        mcpNote: `${folderPath ? `Folder: ${folderPath} • ` : ''}${tierInfo.tier} (${tierInfo.tierName}) • Est: ~${estimate.grandTotalTokens.toLocaleString()} tok (${estimate.costTier.toUpperCase()})`,
      },
    };

    if (result.ok) {
      const tokCount = tokensIn + tokensOut;
      setAgents((prev) =>
        prev.map((a) =>
          a.id === selectedProviderId
            ? { ...a, rpdUsed: a.rpdUsed + 1, rpmUsed: a.rpmUsed + 1 }
            : a
        )
      );
      setTasks((prev) => [
        {
          id: `task-${Date.now()}`,
          title: content.slice(0, 48),
          prompt: content,
          project: folderPath,
          agentSummary: `${selectedProviderId} (${resolvedModel})`,
          stepsCount: 3,
          durationSec: elapsedSec,
          tokens: tokCount,
          status: 'Completed',
          timestamp: 'Just now',
        },
        ...prev,
      ]);
      if (selectedProviderId === 'agy-cli') {
        refreshLiveUsage();
      }
    } else if (result.reason === 'login') {
      setAgents((prev) =>
        prev.map((a) => (a.id === selectedProviderId ? { ...a, status: 'NEEDS_LOGIN' } : a))
      );
      setAccounts((prev) =>
        prev.map((ac) =>
          ac.providerId === selectedProviderId ? { ...ac, authStatus: 'Expired' } : ac
        )
      );
      showToast(`${selectedProviderId} needs re-authentication`);
    } else if (result.reason === 'limit') {
      setAgents((prev) =>
        prev.map((a) =>
          a.id === selectedProviderId
            ? { ...a, status: 'COOLDOWN', cooldownSeconds: cooldownWindowSec }
            : a
        )
      );
      showToast(`${selectedProviderId} hit rate limit — ${cooldownWindowSec}s cooldown started`);
    }

    setChatThreads((prev) =>
      prev.map((t) =>
        t.id === targetThreadId
          ? {
              ...t,
              messages: [...t.messages, assistantMsg],
            }
          : t
      )
    );
    setLiveChatStatus(null);
    setIsSendingChat(false);
  };

  const value = useMemo<OrchestratorContextValue>(
    () => ({
      userName,
      setUserName,
      activeFolder,
      setActiveFolder,
      activeView,
      setActiveView,
      appMode,
      setAppMode,
      theme,
      toggleTheme,
      routingPolicy,
      setRoutingPolicy,
      searchQuery,
      setSearchQuery,
      autoRotateAccounts,
      setAutoRotateAccounts,
      cooldownWindowSec,
      setCooldownWindowSec,
      quotaAlerts,
      generateAndSaveHandover,
      agents,
      toggleAgentEnabled,
      setAgentActiveAccount,
      resetQuotas,
      signInAgent,
      accounts,
      addAccount,
      removeAccount,
      reauthAccount,
      connectRealOAuth,
      verifyOpenAiAccount,
      testOllamaConnection,
      syncLocalEnvironment,
      allowedFolders,
      oldKeysLeft,
      forgetOldKeys,
      ollamaUrl,
      setOllamaUrl,
      mcps,
      addMcp,
      toggleMcp,
      removeMcp,
      plugins,
      addPlugin,
      togglePlugin,
      removePlugin,
      tasks,
      activeRoutePlan,
      traceLogs,
      stepOutputs,
      isExecuting,
      previewRouteForPrompt,
      assignAndRunTask,
      pinnedProjects,
      pinProject,
      unpinProject,
      chatThreads,
      activeChatId,
      setActiveChatId,
      createNewChat,
      deleteChat,
      sendChatMessage,
      isSendingChat,
      liveChatStatus,
      toast,
      showToast,
    }),
    [
      userName,
      activeFolder,
      activeView,
      appMode,
      theme,
      routingPolicy,
      searchQuery,
      autoRotateAccounts,
      cooldownWindowSec,
      quotaAlerts,
      agents,
      accounts,
      allowedFolders,
      oldKeysLeft,
      ollamaUrl,
      mcps,
      plugins,
      tasks,
      activeRoutePlan,
      traceLogs,
      stepOutputs,
      isExecuting,
      pinnedProjects,
      chatThreads,
      activeChatId,
      isSendingChat,
      liveChatStatus,
      toast,
    ]
  );

  return <OrchestratorContext.Provider value={value}>{children}</OrchestratorContext.Provider>;
};

export function useOrchestrator() {
  const ctx = useContext(OrchestratorContext);
  if (!ctx) throw new Error('useOrchestrator must be used within OrchestratorProvider');
  return ctx;
}
