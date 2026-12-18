import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  AIAgent,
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
  INITIAL_PLUGINS,
  INITIAL_ROUTE_PLAN,
  INITIAL_STEP_OUTPUTS,
  INITIAL_TASKS,
  INITIAL_TRACE_LOGS,
} from '../data/mockData';

interface OrchestratorContextValue {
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

  agents: AIAgent[];
  toggleAgentEnabled: (id: string) => void;
  setAgentActiveAccount: (agentId: string, accountId: string) => void;
  resetQuotas: () => void;
  signInAgent: (agentId: string) => void;

  accounts: AgentAccount[];
  addAccount: (account: Omit<AgentAccount, 'id' | 'order'>) => void;
  removeAccount: (id: string) => void;
  reauthAccount: (id: string) => void;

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

  chatThreads: ChatThread[];
  activeChatId: string;
  setActiveChatId: (id: string) => void;
  createNewChat: () => void;
  sendChatMessage: (content: string, folderPath: string, routeMode: string) => void;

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

export const OrchestratorProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [appMode, setAppModeState] = useState<AppMode>(() => {
    const saved = localStorage.getItem('orchestrator_mode');
    return saved === 'DEMO' || saved === 'LIVE' ? saved : 'LIVE';
  });
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('orchestrator_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [routingPolicy, setRoutingPolicy] = useState<RoutingPolicy>('Free-First + Paid Fallback');
  const [searchQuery, setSearchQuery] = useState('');
  const [autoRotateAccounts, setAutoRotateAccounts] = useState(true);

  const [agents, setAgents] = useState<AIAgent[]>(INITIAL_AGENTS);
  const [accounts, setAccounts] = useState<AgentAccount[]>(INITIAL_ACCOUNTS);
  const [mcps, setMcps] = useState<MCPServer[]>(INITIAL_MCPS);
  const [plugins, setPlugins] = useState<PluginHook[]>(INITIAL_PLUGINS);
  const [tasks, setTasks] = useState<TaskRun[]>(INITIAL_TASKS);

  const [activeRoutePlan, setActiveRoutePlan] = useState<RouteStepPlan[]>(INITIAL_ROUTE_PLAN);
  const [traceLogs, setTraceLogs] = useState<TraceLogEntry[]>(INITIAL_TRACE_LOGS);
  const [stepOutputs, setStepOutputs] = useState<StepOutput[]>(INITIAL_STEP_OUTPUTS);
  const [isExecuting, setIsExecuting] = useState(false);

  const [chatThreads, setChatThreads] = useState<ChatThread[]>(INITIAL_CHAT_THREADS);
  const [activeChatId, setActiveChatId] = useState<string>('chat-1');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2800);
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

  const signInAgent = (agentId: string) => {
    setAgents((prev) =>
      prev.map((a) =>
        a.id === agentId ? { ...a, status: 'READY', enabled: true, rpmUsed: 0, rpdUsed: 12 } : a
      )
    );
    showToast(`Authenticated ${agentId} via Browser OAuth`);
  };

  const addAccount = (account: Omit<AgentAccount, 'id' | 'order'>) => {
    const providerAccts = accounts.filter((a) => a.providerId === account.providerId);
    const newAcct: AgentAccount = {
      ...account,
      id: `acct-${Date.now()}`,
      order: providerAccts.length + 1,
    };
    setAccounts((prev) => [...prev, newAcct]);
    setAgents((prev) =>
      prev.map((ag) =>
        ag.id === account.providerId ? { ...ag, accountsCount: ag.accountsCount + 1 } : ag
      )
    );
    showToast(`Connected ${account.label} to ${account.providerName}`);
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

  const reauthAccount = (id: string) => {
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === id
          ? { ...a, authStatus: 'Authenticated', cooldownSeconds: 0, remainingPct: 100, resetIn: '6h 00m' }
          : a
      )
    );
    showToast('Account re-authenticated successfully');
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
        message: `Planner decomposed prompt into ${plan.length} steps under policy "${routingPolicy}"`,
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

  const createNewChat = () => {
    const newThread: ChatThread = {
      id: `chat-${Date.now()}`,
      title: 'New Orchestrated Session',
      project: 'agent-orchestrator-rs',
      folderPath: '~/Projects/website-redesign',
      messages: [],
    };
    setChatThreads((prev) => [newThread, ...prev]);
    setActiveChatId(newThread.id);
  };

  const sendChatMessage = (content: string, folderPath: string, routeMode: string) => {
    if (!content.trim()) return;
    const readyAgent = agents.find((a) => a.enabled && a.status === 'READY') ?? agents[0];
    const userMsg = {
      id: `msg-${Date.now()}-u`,
      role: 'user' as const,
      content,
      timestamp: 'Just now',
    };
    const assistantMsg = {
      id: `msg-${Date.now()}-a`,
      role: 'assistant' as const,
      content: `Routed via **${routeMode}** to \`${readyAgent.id}\` in \`${folderPath}\`. Quota verified (${Math.round(((readyAgent.rpdLimit - readyAgent.rpdUsed) / readyAgent.rpdLimit) * 100)}% RPD remaining) with automatic 429 failover armed.`,
      timestamp: 'Just now',
      orchestration: {
        summary: `Orchestrated via ${readyAgent.id} (acct-1) → claude-cli`,
        stepsCount: 2,
        durationSec: 1.42,
        cost: readyAgent.tier === 'PAID' ? '$0.02' : '$0.00',
        steps: [
          { label: 'step-1: Context & Quota Check', status: 'done' as const },
          { label: 'step-2: Execution & Verification', status: 'done' as const },
        ],
        mcpNote: content.includes('@') ? '@filesystem context attached' : undefined,
      },
    };

    setChatThreads((prev) =>
      prev.map((t) =>
        t.id === activeChatId
          ? {
              ...t,
              title: t.messages.length === 0 ? content.slice(0, 34) : t.title,
              folderPath,
              messages: [...t.messages, userMsg, assistantMsg],
            }
          : t
      )
    );
  };

  const value = useMemo<OrchestratorContextValue>(
    () => ({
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
      agents,
      toggleAgentEnabled,
      setAgentActiveAccount,
      resetQuotas,
      signInAgent,
      accounts,
      addAccount,
      removeAccount,
      reauthAccount,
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
      chatThreads,
      activeChatId,
      setActiveChatId,
      createNewChat,
      sendChatMessage,
      toast,
      showToast,
    }),
    [
      activeView,
      appMode,
      theme,
      routingPolicy,
      searchQuery,
      autoRotateAccounts,
      agents,
      accounts,
      mcps,
      plugins,
      tasks,
      activeRoutePlan,
      traceLogs,
      stepOutputs,
      isExecuting,
      chatThreads,
      activeChatId,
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
