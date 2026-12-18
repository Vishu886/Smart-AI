import React, { useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Folder,
  Mic,
  Pin,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { AutocompleteComposer, HighlightedTokens } from '../components/AutocompleteComposer';
import { AgentActivityFeed } from '../components/AgentActivityFeed';
import { CodeBlockPanel } from '../components/CodeBlockPanel';
import { MarkdownResponse } from '../components/MarkdownResponse';
import { estimateTokens } from '../core/tokenizer';
import { classifyPromptTier } from '../core/routingProtocol';

export const ChatView: React.FC = () => {
  const {
    userName,
    activeFolder,
    setActiveFolder,
    agents,
    tasks,
    pinProject,
    chatThreads,
    activeChatId,
    sendChatMessage,
    isSendingChat,
    liveChatStatus,
    showToast,
  } = useOrchestrator();

  const activeThread = chatThreads.find((t) => t.id === activeChatId) ?? null;
  const [composerText, setComposerText] = useState('');
  const [folderExpanded, setFolderExpanded] = useState(true);
  const folderPath = activeFolder;
  const setFolderPath = setActiveFolder;
  const [routeMode, setRouteMode] = useState('Auto Route (Best Free)');
  const dirInputRef = React.useRef<HTMLInputElement>(null);

  const readyCount = agents.filter((a) => a.status === 'READY' && a.enabled).length;
  const freeCount = agents.filter((a) => a.tier === 'FREE' || a.tier === 'LOCAL').length;
  const totalRequests = agents.reduce((sum, a) => sum + a.rpdUsed, 0);
  const totalTokens = tasks.reduce((sum, t) => sum + t.tokens, 0);
  const totalSpend = agents.reduce((sum, a) => sum + (a.spendUsed ?? 0), 0);

  // Real-time token estimate as the user types in Chat
  const livePromptEstimate = React.useMemo(() => {
    const hasCode = /```|function\s|const\s|import\s|class\s|\.tsx|\.ts|\.rs/i.test(composerText);
    const toolMentions = (composerText.match(/(@[a-zA-Z0-9_-]+|\/[a-zA-Z0-9_-]+)/g) || []).length;
    return estimateTokens({
      prompt: composerText,
      contentMode: hasCode ? 'code' : 'mixed',
      overheadTokens: 2500,
      historyTokens: 0,
      roundTrips: Math.max(1, 1 + toolMentions),
      avgToolOutputTokens: 600,
      avgModelOutputTokens: 350,
    });
  }, [composerText]);

  const liveTier = React.useMemo(() => classifyPromptTier(composerText), [composerText]);

  const handleSend = () => {
    if (!composerText.trim()) return;
    sendChatMessage(composerText, folderPath, routeMode);
    setComposerText('');
  };

  const handleChooseFolder = async () => {
    if (window.smartAi?.selectFolder) {
      const picked = await window.smartAi.selectFolder();
      if (picked) {
        setFolderPath(picked);
        showToast(`Selected folder ${picked}`);
        return;
      }
    }
    if (typeof window.showDirectoryPicker === 'function') {
      try {
        const dirHandle = await window.showDirectoryPicker();
        setFolderPath(dirHandle.name);
        showToast(`Selected folder: ${dirHandle.name}`);
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    dirInputRef.current?.click();
  };

  const handleFallbackDirPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const rel = files[0].webkitRelativePath || files[0].name;
      const topFolder = rel.split('/')[0];
      if (topFolder) {
        setFolderPath(topFolder);
        showToast(`Selected folder: ${topFolder}`);
      }
    }
  };

  const handlePinCurrentFolder = () => {
    const folderName = folderPath.split(/[\\/]/).filter(Boolean).pop() || folderPath;
    pinProject(folderName);
  };

  return (
    <div className="flex-1 flex min-h-0 w-full text-[13px]">
      {/* Center Stage (New Chat & History live in the main left sidebar under Spec & Tokens) */}
      <section className="flex-1 flex flex-col min-w-0 bg-[var(--color-canvas)]">
        <div className="flex-1 overflow-y-auto p-5">
          {!activeThread || activeThread.messages.length === 0 ? (
            /* Empty State */
            <div className="h-full flex flex-col items-center justify-center max-w-2xl mx-auto text-center space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] font-mono text-[12px]">
                <span className="w-2 h-2 rounded-full bg-[#16C784]" />
                <span>
                  {readyCount}/{agents.length} Agents Ready • {freeCount} Free/CLI
                </span>
              </div>

              <div>
                <h1 className="text-[26px] font-semibold tracking-tight flex items-center justify-center gap-2">
                  <Sparkles className="w-6 h-6 text-[#A36AFF]" />
                  Good evening, {userName}.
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
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="space-y-3">
                    {msg.orchestration && (
                      <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-2 font-medium">
                              <span className="w-2 h-2 rounded-full bg-[#16C784]" />
                              {msg.orchestration.summary}
                            </span>
                            {msg.orchestration.model && (
                              <span className="px-2 py-0.5 rounded-md bg-[#231B42] text-[#A36AFF] border border-[#8755F5]/40 font-mono text-[11px]">
                                Model: {msg.orchestration.model}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                            {msg.orchestration.tokensIn !== undefined && msg.orchestration.tokensOut !== undefined
                              ? `${msg.orchestration.tokensIn.toLocaleString()} in + ${msg.orchestration.tokensOut.toLocaleString()} out (${(
                                  msg.orchestration.tokensIn + msg.orchestration.tokensOut
                                ).toLocaleString()} tok) • `
                              : ''}
                            {msg.orchestration.stepsCount} steps • {msg.orchestration.durationSec}s •{' '}
                            {msg.orchestration.cost}
                          </span>
                        </div>

                        {msg.orchestration.mcpNote && (
                          <div className="font-mono text-[11px] text-[#438FEA]">
                            {msg.orchestration.mcpNote}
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

              {/* Live In-Progress Status + Activity Feed */}
              {isSendingChat && liveChatStatus && (
                <div className="space-y-2.5">
                  <div className="px-3.5 py-2.5 rounded-xl bg-[var(--color-card)] border border-[#8755F5]/60 font-mono text-[12px] flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[#E2E8F0]">
                      <span className="w-2 h-2 rounded-full bg-[#F4B740] animate-pulse" />
                      {liveChatStatus.currentAction}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-[var(--color-elevated)] text-[var(--color-text-muted)] border border-[var(--color-border-hairline)] text-[11px]">
                        Est. ~{liveChatStatus.estimatedTokens.toLocaleString()} tok ({liveChatStatus.costTier.toUpperCase()})
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#231B42] text-[#A36AFF] border border-[#8755F5]/40 text-[11px]">
                        Model: {liveChatStatus.modelLabel}
                      </span>
                    </div>
                  </div>

                  <AgentActivityFeed steps={liveChatStatus.activitySteps} isStreaming={true} />

                  {liveChatStatus.streamingText && (
                    <div className="p-3.5 rounded-xl bg-[var(--color-card)]/60 border border-[var(--color-border-subtle)] font-sans text-[13px] text-[#E2E8F0] whitespace-pre-wrap">
                      {liveChatStatus.streamingText}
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
                      className="w-full pl-2.5 pr-8 py-1.5 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] focus:border-[#8755F5] focus:outline-none"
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
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-[var(--color-text-muted)] hover:text-[#F05868] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    onClick={handleChooseFolder}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-hairline)] text-[12px] cursor-pointer"
                  >
                    <Folder className="w-3.5 h-3.5" />
                    Choose folder
                  </button>
                  <input
                    ref={dirInputRef}
                    type="file"
                    onChange={handleFallbackDirPick}
                    className="hidden"
                    {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
                  />
                  <button
                    onClick={handlePinCurrentFolder}
                    title="Pin current project folder to sidebar"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-hairline)] text-[12px] cursor-pointer"
                  >
                    <Pin className="w-3.5 h-3.5 text-[#A36AFF]" />
                    Pin
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)] text-[12px]">
                <div className="flex items-center gap-2 font-mono">
                  <span className="px-2 py-0.5 rounded bg-[#231B42] text-[#A36AFF] font-sans">Project</span>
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
                      className="text-[var(--color-text-muted)] hover:text-[#F05868] text-[11px] cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    onClick={() => setFolderExpanded(true)}
                    className="text-[#A36AFF] hover:underline inline-flex items-center gap-1 cursor-pointer"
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
                  className="w-8 h-8 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] flex items-center justify-center text-[var(--color-text-muted)] hover:text-white cursor-pointer"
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
                      className="px-2 py-0.5 rounded-full font-mono text-[10px] border bg-[#231B42] text-[#A36AFF] border-[#8755F5]/40"
                      title={`${liveTier.agentRole} (${liveTier.effortLevel}): ${liveTier.reason}`}
                    >
                      {liveTier.tier} • {liveTier.effortLevel}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-mono text-[10px] border ${
                      livePromptEstimate.costTier === 'low'
                        ? 'bg-[#0F2924] text-[#16C784] border-[#16C784]/30'
                        : livePromptEstimate.costTier === 'medium'
                        ? 'bg-[#2B2214] text-[#F4B740] border-[#F4B740]/30'
                        : 'bg-[#2E151E] text-[#F05868] border-[#F05868]/30'
                    }`}
                    title={livePromptEstimate.tips[0]}
                  >
                    Est. ~{livePromptEstimate.grandTotalTokens.toLocaleString()} tok •{' '}
                    {livePromptEstimate.costTier.toUpperCase()}
                    </span>
                  </>
                )}
                <button
                  onClick={() => showToast('Voice input ready')}
                  className="w-8 h-8 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] flex items-center justify-center text-[var(--color-text-muted)] hover:text-white cursor-pointer"
                  aria-label="Voice input"
                >
                  <Mic className="w-4 h-4" />
                </button>
                <button
                  onClick={handleSend}
                  className="w-8 h-8 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] text-white flex items-center justify-center cursor-pointer"
                  aria-label="Send message"
                >
                  <ArrowUp className="w-4 h-4" />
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
            <h3 className="text-[14px] font-semibold">Agent Fleet ({agents.length})</h3>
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
              <div className="text-[12px] font-semibold">{totalRequests}</div>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-subtle)]">
              <div className="text-[10px] text-[var(--color-text-muted)]">Tokens</div>
              <div className="text-[12px] font-semibold text-[#16C784]">{totalTokens.toLocaleString()}</div>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-subtle)]">
              <div className="text-[10px] text-[var(--color-text-muted)]">Spend</div>
              <div className="text-[12px] font-semibold">${totalSpend.toFixed(2)}</div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
