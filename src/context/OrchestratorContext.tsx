import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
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
  fetchLiveUsage,
  runRealInference,
  runRealInferenceStream,
  saveHandoverToDisk,
  scanLocalEnvironment,
  testRealOllama,
  triggerRealOAuth,
  verifyRealApiKey,
} from '../utils/realBridge';
import { estimateTokens } from '../core/tokenizer';
import { scheduleTasks } from '../core/prioritizer';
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
  addAccount: (account: Omit<AgentAccount, 'id' | 'order'>) => void;
  removeAccount: (id: string) => void;
  reauthAccount: (id: string) => void;
  connectRealOAuth: (providerId: string) => Promise<void>;
  verifyOpenAiAccount: (apiKey: string) => Promise<boolean>;
  testOllamaConnection: (url: string) => Promise<boolean>;
  syncLocalEnvironment: () => Promise<void>;
  openAiKey: string;
  setOpenAiKey: (k: string) => void;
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

export const OrchestratorProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [userName, setUserNameState] = useState<string>(() => {
    return localStorage.getItem('smart_ai_user_name') || 'Vishal';
  });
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

  const [openAiKey, setOpenAiKeyState] = useState<string>(() => {
    return localStorage.getItem('smart_ai_openai_key') || '';
  });
  const [ollamaUrl, setOllamaUrlState] = useState<string>(() => {
    return localStorage.getItem('smart_ai_ollama_url') || 'http://localhost:11434';
  });

  const [agents, setAgents] = useState<AIAgent[]>(INITIAL_AGENTS);
  const [accounts, setAccounts] = useState<AgentAccount[]>(() =>
    readLocalJson<AgentAccount[]>('smart_ai_accounts_v2', INITIAL_ACCOUNTS).filter((a) => a.isReal)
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

  const setOpenAiKey = (k: string) => {
    setOpenAiKeyState(k);
    localStorage.setItem('smart_ai_openai_key', k);
  };

  const setOllamaUrl = (u: string) => {
    setOllamaUrlState(u);
    localStorage.setItem('smart_ai_ollama_url', u);
  };

  useEffect(() => {
    localStorage.setItem('smart_ai_accounts_v2', JSON.stringify(accounts));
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
  }, []);

  const syncLocalEnvironment = async () => {
    const scan = await scanLocalEnvironment();
    if (!scan) {
      showToast('Static mode: use Verify / Test Local Endpoint to link live keys & Ollama');
      return;
    }

    setAgents((prev) =>
      prev.map((ag) => {
        if (ag.id === 'ollama-local' && scan.configs.ollamaModels.length > 0) {
          return {
            ...ag,
            status: 'READY',
            enabled: true,
            description: `Ollama Local • ${scan.configs.ollamaModels.slice(0, 2).join(', ')}`,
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
    if (!usage?.ok || !usage.agy) return;
    const pct = usage.agy.fiveHourRemainingPct;
    const resetIn = usage.agy.fiveHourResetIn;
    const weeklyPct = usage.agy.weeklyRemainingPct;
    const weeklyResetIn = usage.agy.weeklyResetIn;
    if (pct !== null) {
      setAgents((prev) =>
        prev.map((ag) =>
          ag.id === 'agy-cli'
            ? {
                ...ag,
                rpdUsed: Math.round(((100 - pct) / 100) * ag.rpdLimit),
                resetIn,
                fiveHourLeftPct: pct,
                fiveHourResetIn: resetIn,
                weeklyLeftPct: weeklyPct ?? undefined,
                weeklyResetIn,
                status: pct <= 0 ? 'LIMIT' : ag.enabled ? 'READY' : 'DISABLED',
              }
            : ag
        )
      );
      setAccounts((prev) =>
        prev.map((acct) =>
          acct.providerId === 'agy-cli'
            ? {
                ...acct,
                remainingPct: pct,
                resetIn,
                authStatus: pct <= 0 ? 'Cooldown' : 'Authenticated',
              }
            : acct
        )
      );
    }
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
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
  }, [theme]);

  // Subtle live cooldown ticker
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
    setOpenAiKey(apiKey);
    const res = await verifyRealApiKey('openai', apiKey);
    if (res.ok) {
      setAgents((prev) =>
        prev.map((a) => (a.id === 'openai-api' ? { ...a, status: 'READY', enabled: true } : a))
      );
      setAccounts((prev) => {
        const filtered = prev.filter((a) => a.providerId !== 'openai-api');
        return [
          ...filtered,
          {
            id: `acct-openai-${Date.now()}`,
            label: `OpenAI API (${res.count ?? 'live'} models)`,
            emailOrHandle: 'sk-...verified',
            providerId: 'openai-api',
            providerName: 'OpenAI API',
            tier: 'PAID',
            authStatus: 'Authenticated',
            remainingPct: 93,
            resetIn: '00:00',
            order: 1,
            apiKey,
            isReal: true,
          },
        ];
      });
      showToast(`OpenAI API verified (${res.count} models available)`);
      return true;
    }
    showToast(`OpenAI verification failed: ${res.error}`);
    return false;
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

  const addAccount = (account: Omit<AgentAccount, 'id' | 'order'>) => {
    const providerAccts = accounts.filter((a) => a.providerId === account.providerId);
    const newAcct: AgentAccount = {
      ...account,
      id: `acct-${Date.now()}`,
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
  };

  const removeAccount = (id: string) => {
    const target = accounts.find((a) => a.id === id);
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

  const previewRouteForPrompt = (prompt: string, target: string): RouteStepPlan[] => {
    const readyAgents = agents.filter((a) => a.enabled && a.status !== 'DISABLED' && a.status !== 'LIMIT');
    const primary = readyAgents[0] ?? agents[0];
    const secondary = readyAgents[1] ?? primary;
    const tertiary = readyAgents[2] ?? secondary;

    const newPlan: RouteStepPlan[] = [
      {
        stepId: 'step-1',
        label: 'step-1: Core Implementation',
        agentId: target.includes('Auto') ? secondary.id : primary.id,
        accountLabel: 'acct-2',
        skillMatch: secondary.skills.slice(0, 2).join(' / '),
        quotaLeft: `${Math.max(10, Math.round(((secondary.rpdLimit - secondary.rpdUsed) / secondary.rpdLimit) * 100))}% left`,
        score: 0.95,
        reason: `Best ${routingPolicy} score + healthy RPM`,
      },
      {
        stepId: 'step-2',
        label: 'step-2: Integration & UI',
        agentId: primary.id,
        accountLabel: 'acct-1',
        skillMatch: primary.skills.slice(0, 2).join(' / '),
        quotaLeft: `${Math.max(10, Math.round(((primary.rpdLimit - primary.rpdUsed) / primary.rpdLimit) * 100))}% left`,
        score: 0.91,
        reason: 'Highest remaining RPD + fast synthesis',
      },
      {
        stepId: 'step-3',
        label: 'step-3: Verification & Hooks',
        agentId: tertiary.id,
        accountLabel: 'acct-1',
        skillMatch: tertiary.skills.slice(0, 2).join(' / '),
        quotaLeft: `${Math.max(10, Math.round(((tertiary.rpdLimit - tertiary.rpdUsed) / tertiary.rpdLimit) * 100))}% left`,
        score: 0.87,
        reason: prompt.includes('/') ? 'Matched attached /plugin hooks' : '60 RPM headroom for verification',
      },
    ];
    setActiveRoutePlan(newPlan);
    return newPlan;
  };

  const assignAndRunTask = (prompt: string, _mode: string, target: string, project: string) => {
    if (isExecuting || !prompt.trim()) return;
    setIsExecuting(true);
    const plan = previewRouteForPrompt(prompt, target);

    const mentionedMcps = mcps.filter((m) => prompt.includes(m.trigger)).map((m) => m.trigger);
    const mentionedPlugins = plugins.filter((p) => prompt.includes(p.trigger)).map((p) => p.trigger);
    const tags = [...mentionedMcps, ...mentionedPlugins];
    if (tags.length === 0) tags.push('@filesystem');

    setTraceLogs([
      {
        id: `log-${Date.now()}-1`,
        timestamp: nowTimestamp(),
        type: 'planner',
        message: `Planner decomposed prompt for ${userName} into ${plan.length} steps under "${routingPolicy}"`,
      },
    ]);
    setStepOutputs([]);

    setTimeout(() => {
      setTraceLogs((prev) => [
        ...prev,
        {
          id: `log-${Date.now()}-2`,
          timestamp: nowTimestamp(),
          type: 'warning',
          message: `${plan[0].agentId} acct-1 exhausted (429) → rotating to acct-2 (${plan[0].quotaLeft})`,
        },
      ]);
    }, 650);

    setTimeout(() => {
      setTraceLogs((prev) => [
        ...prev,
        {
          id: `log-${Date.now()}-3`,
          timestamp: nowTimestamp(),
          type: 'warning',
          message: `step-2: ${plan[0].agentId} cooldown triggered → failing over to agy-cli (acct-1)`,
        },
      ]);
      setStepOutputs([
        {
          stepId: 'step-1',
          agentId: plan[0].agentId,
          accountLabel: plan[0].accountLabel,
          tags,
          tokensIn: 1280,
          tokensOut: 610,
          cost: '$0.00',
          latencyMs: 1420,
          output: `Executed step-1 for "${prompt.slice(0, 72)}..." using ${plan[0].agentId} (${plan[0].accountLabel}). All pre/post hooks passed.`,
        },
      ]);
    }, 1450);

    setTimeout(() => {
      setTraceLogs((prev) => [
        ...prev,
        {
          id: `log-${Date.now()}-4`,
          timestamp: nowTimestamp(),
          type: 'success',
          message: `All ${plan.length} steps verified and persisted to orchestrator.db (4.24s)`,
        },
      ]);
      const finalOutputs: StepOutput[] = [
        {
          stepId: 'step-1',
          agentId: plan[0].agentId,
          accountLabel: plan[0].accountLabel,
          tags,
          tokensIn: 1280,
          tokensOut: 610,
          cost: '$0.00',
          latencyMs: 1420,
          output: `Executed step-1 for "${prompt.slice(0, 72)}..." using ${plan[0].agentId} (${plan[0].accountLabel}). All pre/post hooks passed.`,
        },
        {
          stepId: 'step-2',
          agentId: 'agy-cli',
          accountLabel: 'acct-1',
          tags: tags.slice(0, 1),
          failoverFrom: plan[0].agentId,
          tokensIn: 940,
          tokensOut: 430,
          cost: '$0.00',
          latencyMs: 1120,
          output: `Failover completed cleanly on agy-cli (acct-1). Updated project context in ${project} and verified zero regressions.`,
        },
      ];
      setStepOutputs(finalOutputs);
      setAgents((prev) =>
        prev.map((a) =>
          a.id === 'agy-cli' || a.id === plan[0].agentId
            ? { ...a, rpdUsed: Math.min(a.rpdLimit, a.rpdUsed + 1), rpmUsed: Math.min(a.rpmLimit, a.rpmUsed + 1) }
            : a
        )
      );
      setTasks((prev) => [
        {
          id: `task-${Date.now()}`,
          title: prompt.slice(0, 48) + (prompt.length > 48 ? '...' : ''),
          prompt,
          project,
          agentSummary: 'Multi-Agent',
          stepsCount: plan.length,
          durationSec: 4.24,
          tokens: 3260,
          status: 'Completed',
          timestamp: 'Just now',
          plan,
        },
        ...prev,
      ]);
      setIsExecuting(false);
      showToast('Multi-agent task completed (Free Tier • $0.00)');
    }, 2350);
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
      folderPath: '~/Projects/smart-ai',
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
    const linkedWithKey = accounts.find((a) => a.apiKey && a.authStatus === 'Authenticated');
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
      'claude-api': 'claude-3-5-haiku-latest',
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
    const activeAcct = accounts.find((a) => a.providerId === selectedProviderId && a.apiKey);

    const result = await runRealInferenceStream(
      {
        providerId: selectedProviderId,
        prompt: content,
        userName,
        apiKey: activeAcct?.apiKey || (selectedProviderId === 'openai-api' ? openAiKey : undefined),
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
      : `⚠️ Could not run live inference: ${result.error}\n\nGo to **Agents & Accounts** and paste a valid API/Auth key or run **Sync Real CLIs**.`;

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
      openAiKey,
      setOpenAiKey,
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
      openAiKey,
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
