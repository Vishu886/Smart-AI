import React, { useState } from 'react';
import {
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Folder,
  Pin,
  Plus,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { AutocompleteComposer, HighlightedTokens } from '../components/AutocompleteComposer';
import { FolderButton } from '../components/FolderButton';
import { AgentActivityFeed } from '../components/AgentActivityFeed';
import { CodeBlockPanel } from '../components/CodeBlockPanel';
import { MarkdownResponse } from '../components/MarkdownResponse';
import { calculatePromptTokens, estimateTokens } from '../core/tokenizer';
import { classifyPromptTier } from '../core/routingProtocol';
import { quotaText } from '../core/routing';
import { greeting, runsIn, tokensOf, until } from '../core/usage';

export const ChatView: React.FC = () => {
  const {
    userName,
    activeFolder,
    setActiveFolder,
    agents,
    runs,
    stopChat,
    regenerateAnswer,
    pinProject,
    chatThreads,
    activeChatId,
    sendChatMessage,
    liveChatStatus,
    showToast,
  } = useOrchestrator();

  const activeThread = chatThreads.find((t) => t.id === activeChatId) ?? null;
  const [composerText, setComposerText] = useState('');
  const [folderExpanded, setFolderExpanded] = useState(true);
  const folderPath = activeFolder;
  const setFolderPath = setActiveFolder;
  const [routeMode, setRouteMode] = useState('Auto Route (Best Free)');

  // Follow the newest message, unless the user scrolled up to read something.
  const scroller = React.useRef<HTMLDivElement>(null);
  const following = React.useRef(true);
  React.useEffect(() => {
    following.current = true;
  }, [activeChatId, activeThread?.messages.length]);
  React.useEffect(() => {
    if (following.current) scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [activeChatId, activeThread?.messages.length, liveChatStatus]);

  const readyCount = agents.filter((a) => a.status === 'READY' && a.enabled).length;
  const freeCount = agents.filter((a) => a.tier === 'FREE' || a.tier === 'LOCAL').length;
  const today = runsIn(runs, 'Today');
  const tokens = tokensOf(today);
  const live = liveChatStatus?.threadId === activeChatId ? liveChatStatus : null;

  // What was said so far is sent along, so it counts too
  const historyTokens = React.useMemo(() => (activeThread?.messages ?? []).reduce((sum, m) => sum + calculatePromptTokens(m.content, 'mixed'), 0), [activeThread]);

  // Real-time token estimate as the user types in Chat
  const livePromptEstimate = React.useMemo(() => {
    const hasCode = /```|function\s|const\s|import\s|class\s|\.tsx|\.ts|\.rs/i.test(composerText);
    const toolMentions = (composerText.match(/(@[a-zA-Z0-9_-]+|\/[a-zA-Z0-9_-]+)/g) || []).length;
    return estimateTokens({
      prompt: composerText,
      contentMode: hasCode ? 'code' : 'mixed',
      overheadTokens: 2500,
      historyTokens,
      roundTrips: Math.max(1, 1 + toolMentions),
      avgToolOutputTokens: 600,
      avgModelOutputTokens: 350,
    });
  }, [composerText, historyTokens]);

  const liveTier = React.useMemo(() => classifyPromptTier(composerText), [composerText]);

  const handleSend = async () => {
    if (!composerText.trim() || liveChatStatus) return;
    setComposerText('');
    // Nothing was sent, for example because no AI is ready. The text must not be lost then.
    if (!(await sendChatMessage(composerText, routeMode))) setComposerText((now) => now || composerText);
  };

  const handleCopy = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => showToast('Answer copied'),
      () => showToast('The answer could not be copied')
    );

  const handlePinCurrentFolder = () => {
    const folderName = folderPath.split(/[\\/]/).filter(Boolean).pop() || folderPath;
    pinProject(folderName);
  };

  return (
    <div className="flex-1 flex min-h-0 w-full text-[13px]">
      {/* Center Stage (New Chat & History live in the main left sidebar under Spec & Tokens) */}
      <section className="flex-1 flex flex-col min-w-0 bg-[var(--color-canvas)]">
        <div
          ref={scroller}
          onScroll={({ currentTarget: el }) => (following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80)}
          className="flex-1 overflow-y-auto p-5"
        >
          {!activeThread || activeThread.messages.length === 0 ? (
            /* Empty State */
            <div className="h-full flex flex-col items-center justify-center max-w-2xl mx-auto text-center space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] font-mono text-[12px]">
                <span className="w-2 h-2 rounded-full bg-[var(--color-ready)]" />
                <span>
                  {readyCount}/{agents.length} Agents Ready • {freeCount} Free/CLI
                </span>
              </div>

              <div>
                <h1 className="text-[26px] font-semibold tracking-tight flex items-center justify-center gap-2">
                  <Sparkles className="w-6 h-6 text-[var(--color-primary-secondary)]" />
                  {greeting()}, {userName}.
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
              {activeThread.messages.map((msg, msgIdx) =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] text-[13px]">
                      <HighlightedTokens text={msg.content} />
                      {msg.sentAlong && (
                        <details className="mt-2 text-[11px] text-[var(--color-text-muted)]">
                          <summary className="cursor-pointer">Sent along with it</summary>
                          <pre className="mt-1.5 max-h-60 overflow-auto whitespace-pre-wrap break-words font-mono">{msg.sentAlong}</pre>
                        </details>
                      )}
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="space-y-3">
                    {msg.orchestration && (
                      <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-2 font-medium">
                              <span className={`w-2 h-2 rounded-full ${msg.failed ? 'bg-[var(--color-limit)]' : 'bg-[var(--color-ready)]'}`} />
                              {msg.orchestration.summary}
                            </span>
                            {msg.orchestration.model && (
                              <span className="px-2 py-0.5 rounded-md bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border border-[var(--color-primary)]/40 font-mono text-[11px]">
                                Model: {msg.orchestration.model}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                            {msg.orchestration.tokensIn !== undefined && msg.orchestration.tokensOut !== undefined
                              ? `${msg.orchestration.tokensIn.toLocaleString()} in + ${msg.orchestration.tokensOut.toLocaleString()} out (${(
                                  msg.orchestration.tokensIn + msg.orchestration.tokensOut
                                ).toLocaleString()} tok) • `
                              : 'tokens not reported • '}
                            {msg.orchestration.durationSec}s •{' '}
                            {msg.orchestration.cost}
                          </span>
                        </div>

                        {msg.orchestration.note && (
                          <div className="font-mono text-[11px] text-[var(--color-accent-blue)]">
                            {msg.orchestration.note}
                          </div>
                        )}
                      </div>
                    )}

                    {msg.activitySteps && msg.activitySteps.length > 0 && (
                      <AgentActivityFeed steps={msg.activitySteps} isStreaming={false} defaultCollapsed />
                    )}

                    <MarkdownResponse
                      content={msg.content}
                      userPrompt={
                        msgIdx > 0 && activeThread.messages[msgIdx - 1]?.role === 'user'
                          ? activeThread.messages[msgIdx - 1].content
                          : ''
                      }
                      onToast={showToast}
                    />

                    {msg.codeBlock && (
                      <CodeBlockPanel
                        initialCode={msg.codeBlock.code}
                        language={msg.codeBlock.language}
                        filename={msg.codeBlock.filename}
                        onCopyToast={showToast}
                      />
                    )}

                    <div className="flex items-center gap-3 text-[11px] text-[var(--color-text-muted)]">
                      <button
                        onClick={() => handleCopy(msg.content)}
                        className="inline-flex items-center gap-1 hover:text-[var(--color-text-primary)] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        Copy
                      </button>
                      {msgIdx === activeThread.messages.length - 1 && !liveChatStatus && (
                        <button
                          onClick={() => regenerateAnswer(routeMode)}
                          title="Ask again. This answer is replaced."
                          className="inline-flex items-center gap-1 hover:text-[var(--color-text-primary)] cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Regenerate
                        </button>
                      )}
                      <button
                        onClick={() => setComposerText(activeThread.messages[msgIdx - 1]?.content ?? '')}
                        title="Put the question back into the box"
                        className="inline-flex items-center gap-1 hover:text-[var(--color-text-primary)] cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        Edit
                      </button>
                    </div>
                  </div>
                )
              )}

              {/* Live In-Progress Status + Activity Feed */}
              {live && (
                <div className="space-y-2.5">
                  <div className="px-3.5 py-2.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-primary)]/60 font-mono text-[12px] flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[var(--color-text-primary)]">
                      <span className="w-2 h-2 rounded-full bg-[var(--color-cooldown)] animate-pulse" />
                      {live.currentAction}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[var(--color-text-muted)] text-[11px]">{live.elapsedSec > 0 && `${live.elapsedSec}s`}</span>
                      <span className="px-2 py-0.5 rounded-md bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border border-[var(--color-primary)]/40 text-[11px]">
                        Model: {live.modelLabel}
                      </span>
                    </div>
                  </div>

                  <AgentActivityFeed steps={live.activitySteps} isStreaming={true} />

                  {live.streamingText && (
                    <div className="p-3.5 rounded-xl bg-[var(--color-card)]/60 border border-[var(--color-border-subtle)] font-sans text-[13px] text-[var(--color-text-primary)] whitespace-pre-wrap">
                      {live.streamingText}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Project Composer (Expanded / Collapsed) */}
        <div className="p-4 border-t border-[var(--color-border-subtle)] bg-[var(--color-canvas)]">
          <div className="max-w-3xl mx-auto p-3 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2.5">
            {folderExpanded ? (
              <div className="p-2.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)] space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] font-medium">
                      Project
                    </span>
                    <span className="text-[var(--color-text-muted)]">Project folder</span>
                  </div>
                  <button
                    onClick={() => setFolderExpanded(false)}
                    aria-label="Collapse project folder"
                    className="text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <input
                      type="text"
                      value={folderPath}
                      onChange={(e) => setFolderPath(e.target.value)}
                      placeholder="No folder selected (optional)"
                      aria-label="Project folder path"
                      className="w-full pl-2.5 pr-8 py-1.5 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] focus:border-[var(--color-primary)]"
                    />
                    {folderPath && (
                      <button
                        type="button"
                        onClick={() => {
                          setFolderPath('');
                          showToast('Cleared project folder');
                        }}
                        title="Clear folder location"
                        aria-label="Clear folder location"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-[var(--color-text-muted)] hover:text-[var(--color-limit)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <FolderButton
                    icon
                    label="Choose folder"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-hairline)] text-[12px] cursor-pointer"
                  />
                  <button
                    onClick={handlePinCurrentFolder}
                    title="Pin current project folder to sidebar"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-hairline)] text-[12px] cursor-pointer"
                  >
                    <Pin className="w-3.5 h-3.5 text-[var(--color-primary-secondary)]" />
                    Pin
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)] text-[12px]">
                <div className="flex items-center gap-2 font-mono">
                  <span className="px-2 py-0.5 rounded bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] font-sans">Project</span>
                  <span>{folderPath || 'No folder selected'}</span>
                </div>
                <div className="flex items-center gap-2">
                  {folderPath && (
                    <button
                      type="button"
                      onClick={() => {
                        setFolderPath('');
                        showToast('Cleared project folder');
                      }}
                      className="text-[var(--color-text-muted)] hover:text-[var(--color-limit)] text-[11px] cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    onClick={() => setFolderExpanded(true)}
                    className="text-[var(--color-primary-secondary)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    Change
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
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
                  className="w-8 h-8 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
                  aria-label="Attach context"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <select
                  value={routeMode}
                  onChange={(e) => setRouteMode(e.target.value)}
                  aria-label="Chat routing mode"
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[12px]"
                >
                  <option value="Auto Route (Best Free)">Auto Route (Best Free)</option>
                  {agents.map((ag) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.id} ({ag.status === 'READY' ? 'Ready' : ag.status.toLowerCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                {composerText.trim().length > 0 && (
                  <>
                    <span
                      className="px-2 py-0.5 rounded-full font-mono text-[10px] border bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border-[var(--color-primary)]/40"
                      title={`${liveTier.agentRole} (${liveTier.effortLevel}): ${liveTier.reason}`}
                    >
                      {liveTier.tier} • {liveTier.effortLevel}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-mono text-[10px] border ${
                      livePromptEstimate.costTier === 'low'
                        ? 'bg-[var(--color-ready-bg)] text-[var(--color-ready)] border-[var(--color-ready)]/30'
                        : livePromptEstimate.costTier === 'medium'
                        ? 'bg-[var(--color-cooldown-bg)] text-[var(--color-cooldown)] border-[var(--color-cooldown)]/30'
                        : 'bg-[var(--color-limit-bg)] text-[var(--color-limit)] border-[var(--color-limit)]/30'
                    }`}
                    title={livePromptEstimate.tips[0]}
                  >
                    Est. ~{livePromptEstimate.grandTotalTokens.toLocaleString()} tok •{' '}
                    {livePromptEstimate.costTier.toUpperCase()}
                    </span>
                  </>
                )}
                {liveChatStatus ? (
                  <button
                    onClick={stopChat}
                    className="h-8 px-3 rounded-lg bg-[var(--color-limit-bg)] hover:bg-[var(--color-limit)]/30 text-[var(--color-limit)] border border-[var(--color-limit)]/40 flex items-center gap-1.5 text-[12px] font-medium cursor-pointer"
                  >
                    <Square className="w-3 h-3" />
                    {live ? 'Stop' : 'Stop the other chat'}
                  </button>
                ) : (
                  <button
                    onClick={handleSend}
                    disabled={!composerText.trim()}
                    className="w-8 h-8 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-50 text-white flex items-center justify-center cursor-pointer"
                    aria-label="Send message"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Right Rail: Agent Fleet (7) */}
      <aside className="w-[260px] shrink-0 bg-[var(--color-sidebar)] border-l border-[var(--color-border-subtle)] flex-col justify-between p-3 hidden xl:flex">
        <div className="space-y-3 overflow-y-auto">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-semibold">Agent Fleet ({agents.length})</h3>
          </div>

          <div className="space-y-2">
            {agents.map((ag) => {
              const statusLabel =
                ag.status === 'READY'
                  ? `${ag.tier} • READY`
                  : ag.status === 'COOLDOWN'
                  ? `LIMIT • ${until(ag.limitedUntil ?? 0)}`
                  : ag.status === 'DISABLED'
                  ? 'DISABLED'
                  : 'UNAVAILABLE';
              const statusColor =
                ag.status === 'READY'
                  ? 'text-[var(--color-ready)]'
                  : ag.status === 'COOLDOWN'
                  ? 'text-[var(--color-cooldown)]'
                  : 'text-[var(--color-disabled)]';

              const rightMetric = ag.status === 'DISABLED' ? 'Off' : ag.tier === 'PAID' ? 'Paid' : ag.status === 'READY' ? quotaText(ag) : '';

              return (
                <div
                  key={ag.id}
                  className="p-2.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold truncate">{ag.name}</div>
                    <div className={`font-mono text-[11px] ${statusColor}`}>{statusLabel}</div>
                  </div>
                  <div className="font-mono text-[12px] text-[var(--color-text-muted)] shrink-0">
                    {rightMetric}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pinned Usage (Today) Footer */}
        <div className="pt-3 border-t border-[var(--color-border-subtle)] space-y-2">
          <div className="text-[12px] font-semibold text-[var(--color-text-muted)]">Usage (Today)</div>
          <div className="grid grid-cols-3 gap-1.5 font-mono">
            <div className="p-2 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-subtle)]">
              <div className="text-[10px] text-[var(--color-text-muted)]">Requests</div>
              <div className="text-[12px] font-semibold">{today.length}</div>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-subtle)]">
              <div className="text-[10px] text-[var(--color-text-muted)]">Tokens</div>
              <div className="text-[12px] font-semibold text-[var(--color-ready)]" title={tokens.unknown ? `${tokens.unknown} requests did not report their tokens` : undefined}>
                {tokens.total.toLocaleString()}
                {tokens.unknown > 0 && '+'}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-subtle)]">
              <div className="text-[10px] text-[var(--color-text-muted)]">Paid</div>
              <div className="text-[12px] font-semibold">{today.filter((r) => r.paid).length}</div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
