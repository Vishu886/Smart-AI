import React from 'react';
import {
  ChevronDown,
  GitBranch,
  History,
  LayoutDashboard,
  MessageSquare,
  Plug,
  RotateCcw,
  Settings,
  Sun,
  Moon,
  User,
  UserCheck,
  X,
  Pencil,
  Check,
  Plus,
  Folder,
  Trash2,
  X as XIcon,
  AlertTriangle,
} from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { NavView, RoutingPolicy } from '../types/orchestrator';
import { POLICIES } from '../core/routing';

interface AppShellProps {
  children: React.ReactNode;
}

/** `also` are the screens that are reached from this one, so its entry stays marked there. */
const NAV_ITEMS: { id: NavView; label: string; icon: React.ComponentType<{ className?: string }>; also?: NavView }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'tasks', label: 'Tasks', icon: GitBranch },
  { id: 'history', label: 'History', icon: History },
  { id: 'accounts', label: 'AIs', icon: UserCheck },
  { id: 'mcps', label: 'Tools', icon: Plug, also: 'plugins' },
  { id: 'settings', label: 'Settings', icon: Settings, also: 'spec' },
];

const HEADER_BUTTON =
  'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer';

/** A browser keeps Ctrl+N for itself */
const HAS_NEW_CHAT_KEY = Boolean(window.smartAi);

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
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
    agents,
    refreshLimits,
    saveNow,
    saveProblem,
    quotaAlerts,
    generateAndSaveHandover,
    pinnedProjects,
    unpinProject,
    chatThreads,
    activeChatId,
    setActiveChatId,
    createNewChat,
    deleteChat,
    showToast,
    toast,
    notice,
    closeNotice,
  } = useOrchestrator();

  const [isEditingName, setIsEditingName] = React.useState(false);
  /** The chat whose delete button was pressed once. The second press deletes it. */
  const [deleting, setDeleting] = React.useState<string | null>(null);
  const [nameDraft, setNameDraft] = React.useState(userName);

  React.useEffect(() => {
    setNameDraft(userName);
  }, [userName]);

  const newChat = () => {
    createNewChat();
    setActiveView('chat');
  };

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setActiveView('dashboard');
        // The dashboard may have to be shown first
        requestAnimationFrame(() => document.getElementById('search')?.focus());
      } else if (key === 'n' && HAS_NEW_CHAT_KEY) {
        e.preventDefault();
        newChat();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const commitName = () => {
    setUserName(nameDraft);
    setIsEditingName(false);
  };

  const readyCount = agents.filter((a) => a.status === 'READY' && a.enabled).length;
  const freeCliCount = agents.filter((a) => a.tier === 'FREE' || a.tier === 'LOCAL').length;

  const isChatView = activeView === 'chat';

  return (
    <div className="h-[calc(100vh/var(--zoom,1))] overflow-hidden flex flex-col bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <a href="#content" onClick={(e) => { e.preventDefault(); document.getElementById('content')?.focus(); }} className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:px-3 focus:py-2 focus:rounded-lg focus:bg-[var(--color-primary)] focus:text-white">
        Skip to the content
      </a>

      {/* Top Status Bar */}
      <header className="border-b border-[var(--color-border-subtle)] bg-[var(--color-sidebar)]/95 backdrop-blur sticky top-0 z-40">
        <div className="px-4 h-12 flex items-center justify-between gap-3">
          {/* Left Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="./logo.png"
              alt="Smart AI Logo"
              className="w-8 h-8 rounded-lg object-cover shadow-sm shrink-0 border border-[var(--color-primary)]/40"
            />
            <div className="leading-tight truncate">
              <div className="text-[15px] font-semibold tracking-tight flex items-center gap-2">
                <span>Smart AI</span>
                {appMode === 'DEMO' && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--color-cooldown-bg)] text-[var(--color-cooldown)] border border-[var(--color-cooldown)]/30">
                    DEMO OFFLINE
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[var(--color-text-muted)]">
                AI Agent Orchestrator
              </div>
            </div>
          </div>

          {/* Right Status + Mode + Policy */}
          <div className="flex items-center gap-2.5 flex-wrap justify-end">
            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[12px] font-mono">
              <span className="w-2 h-2 rounded-full bg-[var(--color-ready)] animate-pulse" />
              <span>
                {readyCount}/{agents.length} Ready
              </span>
              <span className="text-[var(--color-text-muted)]">•</span>
              <span className="text-[var(--color-accent-blue)]">{freeCliCount} Free/CLI</span>
            </div>

            <button onClick={refreshLimits} title="Ask the AI tools again how much of their limits is left" className={HEADER_BUTTON}>
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Refresh usage</span>
              <span className="sr-only xl:hidden">Refresh usage</span>
            </button>
            <button onClick={toggleTheme} aria-label={theme === 'dark' ? 'Light theme' : 'Dark theme'} title={theme === 'dark' ? 'Light theme' : 'Dark theme'} className={HEADER_BUTTON}>
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {/* LIVE / DEMO Segmented Toggle */}
            <div className="flex items-center p-0.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)]">
              <button
                onClick={() => setAppMode('LIVE')}
                aria-pressed={appMode === 'LIVE'}
                title="Your real AIs answer"
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  appMode === 'LIVE'
                    ? 'bg-[var(--color-primary)] text-white shadow-sm'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                ▶ LIVE
              </button>
              <button
                onClick={() => setAppMode('DEMO')}
                aria-pressed={appMode === 'DEMO'}
                title="Made-up answers. Nothing is sent."
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  appMode === 'DEMO'
                    ? 'bg-[var(--color-primary)] text-white shadow-sm'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                DEMO
              </button>
            </div>

            {/* Routing Policy Dropdown */}
            <div className="relative">
              <select
                value={routingPolicy}
                onChange={(e) => {
                  setRoutingPolicy(e.target.value as RoutingPolicy);
                  showToast(`Routing policy: ${e.target.value}`);
                }}
                aria-label="Routing Policy"
                className="appearance-none pl-3 pr-7 py-1.5 rounded-lg bg-[var(--color-ready-bg)] text-[var(--color-ready)] border border-[var(--color-ready)]/30 text-[12px] font-medium cursor-pointer focus:border-[var(--color-primary)]"
              >
                {POLICIES.map((p) => (
                  <option key={p} value={p} className="bg-[var(--color-sidebar)] text-[var(--color-text-primary)]">
                    {p}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--color-ready)] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {saveProblem && (
          <div role="alert" className="px-4 py-1.5 border-t border-[var(--color-limit)]/40 bg-[var(--color-limit-bg)] text-[var(--color-limit)] flex items-center justify-between gap-2 text-[12px]">
            <span className="break-words min-w-0">Your last changes are not saved: {saveProblem}</span>
            <button onClick={saveNow} className="px-2.5 py-1 rounded-md border border-current font-semibold text-[11px] cursor-pointer shrink-0">
              Try again
            </button>
          </div>
        )}

        {notice && (
          <div role="alert" className="px-4 py-1.5 border-t border-[var(--color-limit)]/40 bg-[var(--color-limit-bg)] text-[var(--color-limit)] flex items-center justify-between gap-2 text-[12px]">
            <span className="break-all">{notice}</span>
            <button onClick={closeNotice} aria-label="Close this message" className="p-1 hover:text-[var(--color-text-primary)] cursor-pointer shrink-0">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 90% Quota Threshold & Automated Handover Banner */}
        {quotaAlerts.length > 0 && (
          <div role="status" className="px-4 py-1.5 border-t border-[var(--color-cooldown)]/40 bg-[var(--color-cooldown-bg)] text-[var(--color-cooldown)] flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                <strong>Close to the limit:</strong>{' '}
                {quotaAlerts.map((a) => `${a.agentId} (${a.usedPct}% used • ${a.windowLabel})`).join(', ')}
              </span>
            </div>
            <button
              onClick={() => generateAndSaveHandover()}
              className="px-2.5 py-1 rounded-md bg-[var(--color-cooldown)] text-[var(--color-on-cooldown)] font-semibold text-[11px] hover:opacity-90 cursor-pointer"
            >
              Write HANDOVER.md for the next AI
            </button>
          </div>
        )}
      </header>

      {/* Main Body — unified sidebar across ALL views */}
      <div className="flex-1 flex min-h-0">
          {/* Left Sidebar (~220px) */}
          <aside className="w-[220px] shrink-0 bg-[var(--color-sidebar)] border-r border-[var(--color-border-subtle)] flex flex-col justify-between p-3 hidden lg:flex min-h-0">
            <div className="flex-1 min-h-0 flex flex-col">
              {/* Profile (Editable Name) */}
              <div className="flex flex-col items-center py-3 border-b border-[var(--color-border-subtle)] mb-2.5 shrink-0">
                <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-[var(--color-primary)] to-[var(--color-accent-blue)] p-0.5 mb-2">
                  <div className="w-full h-full rounded-full bg-[var(--color-card)] flex items-center justify-center text-[15px] font-semibold text-[var(--color-text-primary)]">
                    {userName ? userName.charAt(0).toUpperCase() : <User className="w-5 h-5" />}
                  </div>
                </div>
                {isEditingName ? (
                  <div className="flex items-center gap-1.5 w-full px-1">
                    <input
                      type="text"
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitName();
                        if (e.key === 'Escape') {
                          setNameDraft(userName);
                          setIsEditingName(false);
                        }
                      }}
                      autoFocus
                      maxLength={40}
                      placeholder="Your name"
                      aria-label="Your Name for AI"
                      className="w-full px-2 py-1 rounded bg-[var(--color-input)] border border-[var(--color-primary)] text-[13px] text-center"
                    />
                    <button
                      onClick={commitName}
                      aria-label="Save Name"
                      className="p-1 rounded bg-[var(--color-primary)] text-white cursor-pointer shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setIsEditingName(true)}
                    title="Click to edit the name AI calls you"
                    className="group inline-flex items-center gap-1.5 text-[14px] font-semibold hover:text-[var(--color-primary-secondary)] transition-colors cursor-pointer"
                  >
                    <span className="max-w-[150px] truncate">{userName ? `Hi, ${userName}!` : 'Add your name'}</span>
                    <Pencil className="w-3 h-3 " />
                  </button>
                )}
                <div className="text-[11px] text-[var(--color-text-muted)]">{readyCount} of {agents.length} AIs ready</div>
              </div>

              {/* Navigation */}
              <nav aria-label="Screens" className="space-y-1 shrink-0">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id || activeView === item.also;
                  return (
                    <button
                      key={item.id}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setActiveView(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-all cursor-pointer ${
                        active
                          ? 'bg-[var(--color-primary)] text-white shadow-sm shadow-[var(--color-primary)]/25'
                          : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-elevated)]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              {/* Persistent New Chat & Scrollable Chat History */}
              <div className="mt-3 pt-3 border-t border-[var(--color-border-subtle)] flex-1 min-h-0 flex flex-col gap-2.5">
                <button
                  onClick={newChat}
                  className="w-full py-1.5 px-3 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-[12px] font-medium flex items-center justify-between transition-colors shrink-0 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5" />
                    New Chat
                  </span>
                  {HAS_NEW_CHAT_KEY && <span className="font-mono text-[10px]">Ctrl N</span>}
                </button>

                <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
                  <div>
                    <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                      Pinned Projects
                    </div>
                    {pinnedProjects.length === 0 ? (
                      <div className="px-1.5 text-[11px] text-[var(--color-text-muted)]">
                        None pinned
                      </div>
                    ) : (
                      <div className="space-y-0.5 text-[12px]">
                        {pinnedProjects.map((proj) => (
                          <div
                            key={proj}
                            className="group flex items-center justify-between gap-1 px-2 py-1 rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-elevated)]"
                          >
                            <button
                              onClick={() => setActiveView('chat')}
                              className="flex items-center gap-1.5 min-w-0 cursor-pointer"
                            >
                              <Folder className="w-3.5 h-3.5 text-[var(--color-primary-secondary)] shrink-0" />
                              <span className="truncate">{proj}</span>
                            </button>
                            <button
                              onClick={() => unpinProject(proj)}
                              aria-label={`Unpin ${proj}`}
                              className="p-0.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--color-limit)] cursor-pointer"
                            >
                              <XIcon className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                      Chat History
                    </div>
                    {chatThreads.length === 0 ? (
                      <div className="px-1.5 text-[11px] text-[var(--color-text-muted)]">
                        No chats yet
                      </div>
                    ) : (
                      <div className="space-y-0.5 text-[12px]">
                        {chatThreads.map((thread) => (
                          <div
                            key={thread.id}
                            className={`group flex items-center justify-between gap-1 px-2 py-1 rounded-lg transition-colors ${
                              activeView === 'chat' && thread.id === activeChatId
                                ? 'bg-[var(--color-primary-bg)] text-[var(--color-text-primary)] border border-[var(--color-primary)]/50'
                                : 'text-[var(--color-text-muted)] hover:bg-[var(--color-elevated)]'
                            }`}
                          >
                            <button
                              onClick={() => {
                                setActiveChatId(thread.id);
                                setActiveView('chat');
                              }}
                              aria-current={activeView === 'chat' && thread.id === activeChatId ? 'true' : undefined}
                              className="flex-1 text-left truncate cursor-pointer"
                            >
                              {thread.title}
                            </button>
                            <button
                              onClick={() => {
                                if (thread.messages.length && deleting !== thread.id) return setDeleting(thread.id);
                                setDeleting(null);
                                deleteChat(thread.id);
                              }}
                              onBlur={() => setDeleting(null)}
                              onKeyDown={(e) => e.key === 'Escape' && setDeleting(null)}
                              aria-label={deleting === thread.id ? `Really delete ${thread.title}? This cannot be undone.` : `Delete ${thread.title}`}
                              className={`p-0.5 cursor-pointer shrink-0 ${
                                deleting === thread.id ? 'text-[var(--color-limit)] text-[11px] font-semibold' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--color-limit)]'
                              }`}
                            >
                              {deleting === thread.id ? 'Delete?' : <Trash2 className="w-3 h-3" />}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* Mobile Nav Bar */}
          <nav aria-label="Screens" className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--color-sidebar)] border-t border-[var(--color-border-subtle)] flex overflow-x-auto px-2 py-1.5 gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id || activeView === item.also;
              return (
                <button
                  key={item.id}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveView(item.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] whitespace-nowrap cursor-pointer ${
                    active ? 'bg-[var(--color-primary)] text-white' : 'text-[var(--color-text-muted)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Main Content Area */}
          {isChatView ? (
            <main id="content" tabIndex={-1} className="outline-none flex-1 flex min-h-0 overflow-hidden pb-14 lg:pb-0">{children}</main>
          ) : (
            <main id="content" tabIndex={-1} className="outline-none flex-1 overflow-y-auto p-5 lg:p-6 pb-20 lg:pb-8">
              <div className="max-w-[1380px] mx-auto">{children}</div>
            </main>
          )}
        </div>

      {/* Toast Notification */}
      <div role="status" className="fixed bottom-16 lg:bottom-5 right-5 z-50 max-w-[min(28rem,calc(100vw-2.5rem))]">
        {toast && (
          <div className="px-4 py-2.5 rounded-xl bg-[var(--color-primary-bg)] border border-[var(--color-primary)] text-[var(--color-text-primary)] text-[12px] font-medium shadow-xl flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[var(--color-ready)] shrink-0" />
            <span className="break-words min-w-0">{toast}</span>
          </div>
        )}
      </div>
    </div>
  );
};
