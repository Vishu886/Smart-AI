import React, { useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Compass,
  Copy,
  Edit3,
  Folder,
  FolderPlus,
  LayoutDashboard,
  Mic,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Server,
  Sparkles,
} from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { AutocompleteComposer, HighlightedTokens } from '../components/AutocompleteComposer';

export const ChatView: React.FC = () => {
  const {
    agents,
    chatThreads,
    activeChatId,
    setActiveChatId,
    createNewChat,
    sendChatMessage,
    setActiveView,
    showToast,
  } = useOrchestrator();

  const activeThread = chatThreads.find((t) => t.id === activeChatId) ?? chatThreads[0];
  const [composerText, setComposerText] = useState('');
  const [folderExpanded, setFolderExpanded] = useState(true);
  const [folderPath, setFolderPath] = useState(activeThread?.folderPath || '~/Projects/website-redesign');
  const [routeMode, setRouteMode] = useState('Auto Route (Best Free)');
  const [copiedCode, setCopiedCode] = useState(false);

  const readyCount = agents.filter((a) => a.status === 'READY' && a.enabled).length;
  const freeCount = agents.filter((a) => a.tier === 'FREE' || a.tier === 'LOCAL').length;

  const handleSend = () => {
    if (!composerText.trim()) return;
    sendChatMessage(composerText, folderPath, routeMode);
    setComposerText('');
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    showToast('Code copied to clipboard');
    setTimeout(() => setCopiedCode(false), 1500);
  };

  return (
    <div className="flex-1 flex min-h-0 w-full">
      {/* Left Sidebar (Chat Navigation) */}
      <aside className="w-[230px] shrink-0 bg-[var(--color-sidebar)] border-r border-[var(--color-border-subtle)] flex flex-col justify-between p-3 hidden md:flex">
        <div className="space-y-4 overflow-y-auto pr-1">
          <button
            onClick={createNewChat}
            className="w-full py-2 px-3 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] text-white text-[12px] font-medium flex items-center justify-between transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              New Chat
            </span>
            <span className="font-mono text-[10px] opacity-80">Ctrl N</span>
          </button>

          <div className="space-y-0.5 text-[12px]">
            {[
              { label: 'Dashboard', icon: LayoutDashboard, onClick: () => setActiveView('dashboard') },
              { label: 'Search', icon: Search, shortcut: 'Ctrl K', onClick: () => setActiveView('dashboard') },
              { label: 'Projects', icon: Folder, onClick: () => setActiveView('tasks') },
              { label: 'Your Library', icon: BookOpen, onClick: () => setActiveView('history') },
              { label: 'Explore', icon: Compass, onClick: () => setActiveView('spec') },
              { label: 'Plugins', icon: Plug, onClick: () => setActiveView('plugins') },
              { label: 'MCP Servers', icon: Server, onClick: () => setActiveView('mcps') },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  onClick={item.onClick}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-white hover:bg-[var(--color-elevated)] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </span>
                  {item.shortcut && <span className="font-mono text-[10px]">{item.shortcut}</span>}
                </button>
              );
            })}
          </div>

          <div>
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
              Pinned Projects
            </div>
            <div className="space-y-1 text-[12px]">
              {['agent-orchestrator-rs', 'Lightshift (Unreal)'].map((proj) => (
                <div
                  key={proj}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-elevated)] cursor-pointer"
                >
                  <Folder className="w-3.5 h-3.5 text-[#A36AFF]" />
                  <span className="truncate">{proj}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
              Chat History
            </div>
            <div className="space-y-1 text-[12px]">
              {chatThreads.map((thread) => (
                <button
                  key={thread.id}
                  onClick={() => setActiveChatId(thread.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg truncate transition-colors cursor-pointer ${
                    thread.id === activeThread.id
                      ? 'bg-[#231B42] text-white border border-[#8755F5]/50'
                      : 'text-[var(--color-text-muted)] hover:bg-[var(--color-elevated)]'
                  }`}
                >
                  {thread.title}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* User Footer */}
        <div className="pt-3 border-t border-[var(--color-border-subtle)] flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#8755F5] to-[#438FEA] flex items-center justify-center text-[12px] font-semibold text-white shrink-0">
            V
          </div>
          <div className="min-w-0">
            <div className="text-[12px] font-semibold truncate">Vishal</div>
            <div className="text-[10px] text-[var(--color-text-muted)] truncate">
              Free Tier • Local CLIs
            </div>
          </div>
        </div>
      </aside>

      {/* Center Stage */}
      <section className="flex-1 flex flex-col min-w-0 bg-[var(--color-canvas)]">
        <div className="flex-1 overflow-y-auto p-5">
          {activeThread.messages.length === 0 ? (
            /* Empty State */
            <div className="h-full flex flex-col items-center justify-center max-w-2xl mx-auto text-center space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] font-mono text-[11px]">
                <span className="w-2 h-2 rounded-full bg-[#16C784]" />
                <span>
                  {readyCount}/{agents.length} Agents Ready • {freeCount} Free/CLI
                </span>
              </div>

              <div>
                <h1 className="text-[28px] font-semibold tracking-tight flex items-center justify-center gap-2">
                  <Sparkles className="w-6 h-6 text-[#A36AFF]" />
                  Good evening, Vishal.
                </h1>
                <p className="text-[13px] text-[var(--color-text-muted)] mt-1">
                  Ask, plan, build, or route multi-step tasks across your AI agents.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                {['Write', 'Learn', 'Code', 'Agent Plan'].map((intent) => (
                  <button
                    key={intent}
                    onClick={() =>
                      setComposerText(`${intent}: Analyze @filesystem and prepare an execution plan`)
                    }
                    className="px-3.5 py-1.5 rounded-full bg-[var(--color-card)] hover:bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[12px] cursor-pointer"
                  >
                    {intent}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* Active Conversation */
            <div className="max-w-3xl mx-auto space-y-5">
              {activeThread.messages.map((msg) =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] text-[13px]">
                      <HighlightedTokens text={msg.content} />
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="space-y-3">
                    {msg.orchestration && (
                      <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                          <span className="inline-flex items-center gap-2 font-medium">
                            <span className="w-2 h-2 rounded-full bg-[#16C784]" />
                            {msg.orchestration.summary}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                            {msg.orchestration.stepsCount} steps • {msg.orchestration.durationSec}s •{' '}
                            {msg.orchestration.cost}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {msg.orchestration.steps.map((st, idx) => (
                            <span
                              key={idx}
                              className={`px-2.5 py-1 rounded-full font-mono text-[11px] border ${
                                st.status === 'done'
                                  ? 'bg-[#0F2924] text-[#16C784] border-[#16C784]/30'
                                  : 'bg-[#2B2214] text-[#F4B740] border-[#F4B740]/30'
                              }`}
                            >
                              {st.status === 'done' ? '✓' : '◷'} {st.label}
                            </span>
                          ))}
                        </div>

                        {msg.orchestration.mcpNote && (
                          <div className="font-mono text-[11px] text-[#438FEA]">
                            {msg.orchestration.mcpNote}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="text-[13px] leading-relaxed text-[#E2E8F0]">{msg.content}</div>

                    {msg.codeBlock && (
                      <div className="rounded-xl bg-[#0B1120] border border-[var(--color-border-hairline)] overflow-hidden">
                        <div className="px-3.5 py-2 border-b border-[var(--color-border-subtle)] flex items-center justify-between text-[11px] font-mono text-[var(--color-text-muted)]">
                          <span className="inline-flex items-center gap-1.5">
                            <Code2 className="w-3.5 h-3.5 text-[#A36AFF]" />
                            {msg.codeBlock.filename}
                          </span>
                          <button
                            onClick={() => handleCopyCode(msg.codeBlock!.code)}
                            className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                          >
                            {copiedCode ? (
                              <Check className="w-3 h-3 text-[#16C784]" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            Copy
                          </button>
                        </div>
                        <pre className="p-3.5 font-mono text-[12px] overflow-x-auto text-[#E2E8F0]">
                          <code>{msg.codeBlock.code}</code>
                        </pre>
                      </div>
                    )}

                    <div className="flex items-center gap-3 text-[11px] text-[var(--color-text-muted)]">
                      <button
                        onClick={() => showToast('Response copied')}
                        className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        Copy
                      </button>
                      <button
                        onClick={() => showToast('Re-routing through next healthy agent')}
                        className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Regenerate
                      </button>
                      <button
                        onClick={() => setComposerText(activeThread.messages[0]?.content ?? '')}
                        className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        Edit
                      </button>
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </div>

        {/* Project Composer (Expanded / Collapsed) */}
        <div className="p-4 border-t border-[var(--color-border-subtle)] bg-[var(--color-canvas)]">
          <div className="max-w-3xl mx-auto p-3 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2.5">
            {/* Project Folder Selector Bar */}
            {folderExpanded ? (
              <div className="p-2.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)] space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#231B42] text-[#A36AFF] font-medium">
                      Project
                    </span>
                    <span className="text-[var(--color-text-muted)]">Project folder</span>
                  </div>
                  <button
                    onClick={() => setFolderExpanded(false)}
                    aria-label="Collapse project folder"
                    className="text-[var(--color-text-muted)] hover:text-white cursor-pointer"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={folderPath}
                    onChange={(e) => setFolderPath(e.target.value)}
                    aria-label="Project folder path"
                    className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[11px]"
                  />
                  <button
                    onClick={() => showToast(`Selected folder ${folderPath}`)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-hairline)] text-[11px] cursor-pointer"
                  >
                    <Folder className="w-3 h-3" />
                    Choose folder
                  </button>
                  <button
                    onClick={() => setFolderPath('~/Projects/new-orchestrated-app')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-hairline)] text-[11px] cursor-pointer"
                  >
                    <FolderPlus className="w-3 h-3" />
                    New folder
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)] text-[11px]">
                <div className="flex items-center gap-2 font-mono">
                  <span className="px-2 py-0.5 rounded bg-[#231B42] text-[#A36AFF] font-sans">Project</span>
                  <span>{folderPath}</span>
                </div>
                <button
                  onClick={() => setFolderExpanded(true)}
                  className="text-[#A36AFF] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  Change
                  <ChevronDown className="w-3 h-3" />
                </button>
              </div>
            )}

            <AutocompleteComposer
              value={composerText}
              onChange={setComposerText}
              onSubmit={handleSend}
              placeholder="How can I help you today? (Type @ for MCPs, / for Plugins)"
              rows={2}
            />

            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setComposerText((prev) => `${prev} @filesystem `)}
                  className="w-7 h-7 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] flex items-center justify-center text-[var(--color-text-muted)] hover:text-white cursor-pointer"
                  aria-label="Attach context"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <select
                  value={routeMode}
                  onChange={(e) => setRouteMode(e.target.value)}
                  aria-label="Chat routing mode"
                  className="px-2.5 py-1 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[11px]"
                >
                  <option>Auto Route (Best Free)</option>
                  <option>agy-cli (Local)</option>
                  <option>claude-cli (acct-2)</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => showToast('Voice input ready')}
                  className="w-7 h-7 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] flex items-center justify-center text-[var(--color-text-muted)] hover:text-white cursor-pointer"
                  aria-label="Voice input"
                >
                  <Mic className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handleSend}
                  className="w-7 h-7 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] text-white flex items-center justify-center cursor-pointer"
                  aria-label="Send message"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Right Rail: Agent Fleet (7) */}
      <aside className="w-[260px] shrink-0 bg-[var(--color-sidebar)] border-l border-[var(--color-border-subtle)] flex-col justify-between p-3 hidden xl:flex">
        <div className="space-y-3 overflow-y-auto">
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-semibold">Agent Fleet ({agents.length})</h3>
          </div>

          <div className="space-y-2">
            {agents.map((ag) => {
              const rpdLeftPct = Math.max(0, Math.round(((ag.rpdLimit - ag.rpdUsed) / ag.rpdLimit) * 100));
              const statusLabel =
                ag.status === 'READY'
                  ? `${ag.tier} • READY`
                  : ag.status === 'COOLDOWN'
                  ? `COOLDOWN ${ag.cooldownSeconds ?? 18}s`
                  : ag.status === 'LIMIT'
                  ? 'LIMIT REACHED'
                  : ag.status === 'DISABLED'
                  ? 'DISABLED'
                  : 'UNAVAILABLE';
              const statusColor =
                ag.status === 'READY'
                  ? 'text-[#16C784]'
                  : ag.status === 'COOLDOWN'
                  ? 'text-[#F4B740]'
                  : ag.status === 'LIMIT'
                  ? 'text-[#F05868]'
                  : 'text-[#77849C]';

              const rightMetric =
                ag.spendCap !== undefined
                  ? `$${Math.max(0, ag.spendCap - (ag.spendUsed ?? 0)).toFixed(2)} left`
                  : ag.status === 'DISABLED'
                  ? 'Off'
                  : `${rpdLeftPct}% RPD`;

              return (
                <div
                  key={ag.id}
                  className="p-2.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[12px] font-semibold truncate">{ag.name}</div>
                    <div className={`font-mono text-[10px] ${statusColor}`}>{statusLabel}</div>
                  </div>
                  <div className="font-mono text-[11px] text-[var(--color-text-muted)] shrink-0">
                    {rightMetric}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pinned Usage (Today) Footer */}
        <div className="pt-3 border-t border-[var(--color-border-subtle)] space-y-2">
          <div className="text-[11px] font-semibold text-[var(--color-text-muted)]">Usage (Today)</div>
          <div className="grid grid-cols-3 gap-1.5 font-mono">
            <div className="p-2 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-subtle)]">
              <div className="text-[9px] text-[var(--color-text-muted)]">Requests</div>
              <div className="text-[11px] font-semibold">3,420</div>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-subtle)]">
              <div className="text-[9px] text-[var(--color-text-muted)]">Tokens</div>
              <div className="text-[11px] font-semibold text-[#16C784]">2.18M</div>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-subtle)]">
              <div className="text-[9px] text-[var(--color-text-muted)]">Spend</div>
              <div className="text-[11px] font-semibold">$4.28</div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
