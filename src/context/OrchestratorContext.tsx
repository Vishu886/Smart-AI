import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { HANDOVER_COPY_PROMPT, buildHandoverMarkdown, detectQuotaAlerts } from '../core/routingProtocol';
import { SavedState, VERSION, agentPrefs } from '../core/savedState';
import { AppMode, RoutingPolicy } from '../types/orchestrator';
import { LoadedState, canStore, loadState, saveHandoverToDisk, setDemo, storeState } from '../utils/realBridge';
import { Trouble } from '../components/Trouble';
import { useAccounts } from './useAccounts';
import { useChat } from './useChat';
import { useExtensions } from './useExtensions';
import { useRunner } from './useRunner';
import { useSettings } from './useSettings';
import { useTasks } from './useTasks';

function useToast() {
  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3500);
  };
  return { toast, showToast };
}

/** Writes the state a moment after the last change, and at once when the window closes. */
function useAutoSave(state: SavedState) {
  const waiting = useRef<SavedState | null>(null);
  const [saveProblem, setSaveProblem] = useState<string>();
  const latest = useRef(state);
  latest.current = state;
  const save = async (next = waiting.current) => {
    waiting.current = null;
    if (!next || !canStore()) return;
    const { ok, error } = await storeState(next).catch((err: Error) => ({ ok: false, error: err.message }));
    setSaveProblem(ok ? undefined : (error ?? 'the reason is not known'));
  };
  useEffect(() => {
    waiting.current = state;
    const timer = setTimeout(() => save(), 400);
    return () => clearTimeout(timer);
  }, [state]);
  useEffect(() => {
    const flush = () => void save();
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, []);
  return { saveProblem, saveNow: () => save(latest.current) };
}

/** Puts the five parts together. The screens only know useOrchestrator(). */
function useEverything({ state: initial, problem }: LoadedState) {
  const { toast, showToast } = useToast();
  const { settings, update, setMode, ...ui } = useSettings(initial.settings, showToast);
  const { addFound, ...extensions } = useExtensions(initial, settings, showToast);
  const { rawAgents, markLimited, learnFrom, refreshUsage, ...fleet } = useAccounts(initial, settings, update, showToast, addFound);
  const { agents, accounts } = fleet;
  const runner = useRunner(initial.runs, { agents, accounts, settings, markLimited, learnFrom, refreshUsage });
  const { mcps, plugins } = extensions;
  const tasks = useTasks(initial.tasks, { runner, settings, mcps, plugins, showToast });
  const chat = useChat(initial, { runner, settings, mcps, plugins, showToast });
  const isBusy = Boolean(tasks.runningId || chat.live);

  const [notice, setNotice] = useState(problem);

  const saved = useMemo<SavedState>(
    () => ({
      version: VERSION,
      settings,
      agents: agentPrefs(rawAgents),
      accounts,
      mcps,
      plugins,
      chats: chat.chatThreads,
      activeChatId: chat.activeChatId,
      pinned: chat.pinnedProjects,
      tasks: tasks.tasks,
      runs: runner.runs,
    }),
    [settings, rawAgents, accounts, mcps, plugins, chat.chatThreads, chat.activeChatId, chat.pinnedProjects, tasks.tasks, runner.runs]
  );
  const { saveProblem, saveNow } = useAutoSave(saved);

  const quotaAlerts = useMemo(() => detectQuotaAlerts(agents), [agents]);

  const generateAndSaveHandover = async (folderPath?: string) => {
    const thread = chat.chatThreads.find((t) => t.id === chat.activeChatId);
    const realTasks = tasks.tasks.filter((t) => !t.demo);
    const lastPrompt = [...(thread?.messages ?? [])].reverse().find((m) => m.role === 'user' && !m.demo)?.content || realTasks[0]?.prompt || '';
    const md = buildHandoverMarkdown({ userName: settings.userName, lastPrompt, agents, accounts, tasks: realTasks, alerts: quotaAlerts });
    const { ok } = await saveHandoverToDisk(md, folderPath || thread?.folderPath);
    if (!ok) {
      const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'HANDOVER.md';
      a.click();
      URL.revokeObjectURL(url);
    }
    const copied = await navigator.clipboard.writeText(HANDOVER_COPY_PROMPT).then(() => true, () => false);
    showToast(`${ok ? 'Saved' : 'Downloaded'} HANDOVER.md${copied ? ' and copied the prompt for it' : ''}`);
  };

  return {
    ...ui,
    ...extensions,
    ...fleet,
    toast,
    showToast,
    /** Something the user has to know. It stays until they close it. */
    notice,
    closeNotice: () => setNotice(undefined),

    settings,
    updateSettings: update,
    saveNow,
    /** Why the last changes are not saved. It stays until saving works again. */
    saveProblem,
    userName: settings.userName,
    activeFolder: settings.folder,
    setActiveFolder: (folder: string) => update({ folder }),
    appMode: settings.mode,
    setAppMode: (mode: AppMode) => {
      if (mode === settings.mode) return;
      if (isBusy) showToast('Stop what is running first');
      else setMode(mode);
    },
    theme: settings.theme,
    setTheme: (theme: SavedState['settings']['theme']) => update({ theme }),
    toggleTheme: () => update({ theme: settings.theme === 'dark' ? 'light' : 'dark' }),
    routingPolicy: settings.policy,
    setRoutingPolicy: (policy: RoutingPolicy) => update({ policy }),

    quotaAlerts,
    generateAndSaveHandover,
    runs: runner.runs,

    tasks: tasks.tasks,
    activeRoutePlan: tasks.shown.plan,
    traceLogs: tasks.shown.logs,
    stepOutputs: tasks.shown.outputs,
    isExecuting: Boolean(tasks.runningId),
    previewRouteForPrompt: tasks.preview,
    assignAndRunTask: tasks.run,
    stopTask: tasks.stop,
    openTask: tasks.open,

    chatThreads: chat.chatThreads,
    activeChatId: chat.activeChatId,
    setActiveChatId: chat.setActiveChatId,
    createNewChat: chat.createNewChat,
    deleteChat: chat.deleteChat,
    sendChatMessage: chat.send,
    regenerateAnswer: chat.regenerate,
    stopChat: chat.stop,
    liveChatStatus: chat.live,
    pinnedProjects: chat.pinnedProjects,
    pinProject: chat.pinProject,
    unpinProject: chat.unpinProject,
  };
}

const OrchestratorContext = createContext<ReturnType<typeof useEverything> | null>(null);

const Loaded: React.FC<{ loaded: LoadedState; children: React.ReactNode }> = ({ loaded, children }) => (
  <OrchestratorContext.Provider value={useEverything(loaded)}>{children}</OrchestratorContext.Provider>
);

let loading: Promise<LoadedState> | null = null;

/**
 * Nothing can be saved before the saved state is there. When it cannot be loaded the app does not start with an empty
 * one, because that would be saved over the real chats.
 */
export const OrchestratorProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loaded, setLoaded] = useState<LoadedState | null>(null);
  const [error, setError] = useState<string>();
  const load = () => {
    setError(undefined);
    loading ??= loadState();
    loading.then(
      (res) => {
        setDemo(res.state.settings.mode === 'DEMO');
        setLoaded(res);
      },
      (err: Error) => {
        loading = null;
        setError(err?.message || String(err));
      }
    );
  };
  useEffect(load, []);
  if (error !== undefined) return <Trouble title="Your saved chats and settings could not be loaded" text="Nothing was changed or deleted." detail={error} onRetry={load} />;
  return loaded && <Loaded loaded={loaded}>{children}</Loaded>;
};

export function useOrchestrator() {
  const ctx = useContext(OrchestratorContext);
  if (!ctx) throw new Error('useOrchestrator must be used within OrchestratorProvider');
  return ctx;
}
