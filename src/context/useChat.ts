import { useState } from 'react';
import type { ChatMessage, ChatThread, MCPServer, PluginHook } from '../types/orchestrator';
import { LiveRun, applyEvent, finishSteps, startLive } from '../core/activity';
import { historyFor, sessionFor } from '../core/conversation';
import { outcome, sentAlong, whatIsUsed } from '../core/extensions';
import type { FailoverResult } from '../core/failover';
import { isAuto, pickAgent, rankAgents } from '../core/routing';
import type { SavedState, Settings } from '../core/savedState';
import { costText } from '../core/usage';
import type { FailReason } from '../utils/realBridge';
import type { Runner } from './useRunner';

const NEXT_STEP: Record<FailReason, string> = {
  limit: 'No other AI could take over. Try again later, or set up another one.',
  login: 'Sign in again, or add an API key, in **AIs**.',
  timeout: 'You can send it again, or allow more time in **Settings**. Nothing was repeated automatically.',
  stopped: '',
  missing: 'Install the tool, then press **Sync Real CLIs** in **AIs**.',
  folder: 'Choose the project folder again.',
  trust: 'Send it again and allow the folder when asked. With `npm run dev`, set `SMART_AI_TRUST_GEMINI=1` for folders you trust.',
  mcp: 'Nothing was sent. **Check** the server in **Tools**.',
  approval: 'Nothing was sent.',
  refused: 'Nothing was sent.',
  other: '',
};

export function useChat(
  initial: Pick<SavedState, 'chats' | 'activeChatId' | 'pinned'>,
  { runner, settings, mcps, plugins, showToast }: { runner: Runner; settings: Settings; mcps: MCPServer[]; plugins: PluginHook[]; showToast: (msg: string) => void }
) {
  const [chatThreads, setThreads] = useState(initial.chats);
  const [activeChatId, setActiveChatId] = useState(initial.activeChatId);
  const [pinnedProjects, setPinned] = useState(initial.pinned);
  const [live, setLive] = useState<(LiveRun & { threadId: string }) | null>(null);

  const newThread = (title: string, folderPath: string): ChatThread => ({
    id: `chat-${Date.now()}`,
    title,
    project: folderPath.split(/[\\/]/).filter(Boolean).pop() || 'Workspace',
    folderPath,
    messages: [],
  });

  /** `base` is the chat as it stands before this message. */
  const ask = async (base: ChatThread, content: string, routeMode: string) => {
    if (live || !content.trim()) return false;
    const folderPath = settings.folder;
    const demo = settings.mode === 'DEMO';

    const used = whatIsUsed(content, { mcps, plugins }, base.messages.filter((m) => m.role === 'user' && !m.demo).map((m) => m.content));
    if ('problem' in used) {
      showToast(used.problem);
      return false;
    }
    if ((used.before.length || used.after.length) && !folderPath) {
      showToast('Choose a project folder first. The command of a plugin runs there.');
      return false;
    }

    const input = runner.routeInput(used.servers);
    // In Auto the AI that knows this chat goes on with it, unless the policy is to take turns.
    const lastAgent = [...base.messages].reverse().find((m) => m.agentId)?.agentId;
    const known = isAuto(routeMode) && settings.policy !== 'Round-Robin Quota Balance' ? rankAgents(input).find((p) => p.agent.id === lastAgent) : undefined;
    const first = known ?? pickAgent(input, routeMode);
    if ('problem' in first) {
      showToast(first.problem);
      return false;
    }

    const user: ChatMessage = { id: `msg-${Date.now()}-u`, role: 'user', content, at: Date.now(), demo: demo || undefined };
    const thread: ChatThread = { ...base, title: base.messages.length ? base.title : content.slice(0, 34), folderPath, messages: [...base.messages, user] };
    const store = (next: ChatThread) => setThreads((prev) => (prev.some((t) => t.id === next.id) ? prev.map((t) => (t.id === next.id ? next : t)) : prev));
    setThreads((prev) => (prev.some((t) => t.id === thread.id) ? prev.map((t) => (t.id === thread.id ? thread : t)) : [thread, ...prev]));
    setActiveChatId(thread.id);

    runner.begin(thread.id);
    // Kept outside React, because the finished steps are needed right after the last event.
    let state = startLive(first.agent.id, first.agent.model || first.agent.name);
    const show = () => setLive({ ...state, threadId: thread.id });
    show();
    const began = Date.now();
    const onEvent = (evt: Parameters<typeof applyEvent>[1]) => {
      state = applyEvent(state, evt);
      show();
    };
    const before = await runner.commands(thread.id, used.before, folderPath, onEvent);
    const last = base.messages[base.messages.length - 1];
    user.sentAlong = sentAlong(used, before.done, last?.commandsAfter);
    store({ ...thread });
    const turns = demo ? [{ role: 'user' as const, content }] : historyFor(thread.messages);
    const notSent = (error: string): FailoverResult => ({ ok: false, reason: runner.isStopped(thread.id) ? 'stopped' : 'refused', error, pick: first, from: [] });
    const result = before.problem ? notSent(before.problem) : await runner
      .execute({
        group: thread.id,
        first,
        turns,
        mayEdit: settings.mayEdit,
        folderPath,
        sessionId: demo ? undefined : sessionFor(base, first.agent.id, first.account?.id ?? '', folderPath),
        servers: used.servers,
        onEvent,
        onSwitch: (from, to) => {
          const steps = [
            ...finishSteps(state.activitySteps, false),
            { id: `switch-${Date.now()}`, kind: 'thought' as const, status: 'done' as const, label: `${from.agent.id} reached its limit, ${to.agent.id} goes on`, detail: state.streamingText || undefined, startedAtMs: Date.now(), durationSec: 0 },
          ];
          state = startLive(to.agent.id, to.agent.model || to.agent.name, steps);
          show();
        },
      })
      .catch((err: Error): FailoverResult => ({ ok: false, reason: 'other', error: err.message, output: state.streamingText, pick: first, from: [] }));
    const after = result.ok ? await runner.commands(thread.id, used.after, folderPath, onEvent) : { done: [] };
    runner.end(thread.id);

    const agentId = result.pick.agent.id;
    const partial = result.output?.trim() || undefined;
    const stopped = result.reason === 'stopped';
    const ending = stopped ? '*Stopped.*' : [`⚠️ ${result.error}`, NEXT_STEP[result.reason ?? 'other']].filter(Boolean).join('\n\n');
    const reply: ChatMessage = {
      id: `msg-${Date.now()}-a`,
      role: 'assistant',
      at: Date.now(),
      demo: demo || undefined,
      content: result.ok ? `${partial ?? ''}${result.tooLong ? '\n\n*The answer reached the longest length this AI allows. Ask it to go on.*' : ''}` : [partial, ending].filter(Boolean).join('\n\n'),
      agentId,
      failed: result.ok ? undefined : true,
      partial: result.ok ? undefined : partial,
      commandsAfter: after.done.length ? after.done : undefined,
      activitySteps: finishSteps(state.activitySteps, result.ok),
      orchestration: {
        summary: result.ok ? `Answered by ${agentId}` : stopped ? `Stopped ${agentId}` : `${agentId} did not finish`,
        model: result.modelUsed,
        tokensIn: result.tokensIn,
        tokensOut: result.tokensOut,
        durationSec: Number(((Date.now() - began) / 1000).toFixed(1)),
        cost: demo ? 'demo' : costText(result, result.pick.paid, agentId),
        note: [
          result.from.length ? `Limit reached: ${result.from.join(', ')} → ${agentId}` : result.pick.reason,
          used.servers.length ? `Servers: ${used.servers.map((s) => s.trigger).join(', ')}` : '',
          after.done.map((r) => `${r.trigger} ${outcome(r)}`).join(', '),
          folderPath && `Folder: ${folderPath} (${settings.mayEdit ? 'may change files' : 'reads only'})`,
        ].filter(Boolean).join(' • '),
      },
    };
    const messages = [...thread.messages, reply];
    const sessionId = result.ok && !demo ? result.sessionId : undefined;
    store({
      ...thread,
      messages,
      // After a failure the tool may remember something else than what is on the screen, so the whole chat is sent next time.
      session: demo ? base.session : sessionId ? { id: sessionId, agentId, accountId: result.pick.account?.id ?? '', folderPath, upTo: messages.length } : undefined,
    });
    setLive(null);
    return true;
  };

  const active = chatThreads.find((t) => t.id === activeChatId);

  return {
    chatThreads,
    activeChatId,
    setActiveChatId,
    pinnedProjects,
    live,
    stop: () => live && runner.stop(live.threadId),
    /** Resolves to false when nothing was sent, so the text can stay in the box. */
    send: (content: string, routeMode: string) => ask(active ?? newThread(content.slice(0, 34), settings.folder), content, routeMode),
    /** Asks the last question again. The old answer is replaced. */
    regenerate: (routeMode: string) => {
      const at = active ? active.messages.map((m) => m.role).lastIndexOf('user') : -1;
      if (!active || at < 0) return;
      ask({ ...active, messages: active.messages.slice(0, at), session: undefined }, active.messages[at].content, routeMode);
    },
    createNewChat: () => {
      // One empty chat is enough
      const empty = chatThreads.find((t) => !t.messages.length && t.id !== live?.threadId);
      if (empty) return setActiveChatId(empty.id);
      const thread = newThread('New Chat', settings.folder);
      setThreads((prev) => [thread, ...prev]);
      setActiveChatId(thread.id);
    },
    deleteChat: (id: string) => {
      runner.stop(id);
      const next = chatThreads.filter((t) => t.id !== id);
      setThreads(next);
      if (activeChatId === id) setActiveChatId(next[0]?.id ?? null);
    },
    pinProject: (name: string) => {
      const clean = name.trim();
      if (!clean) return;
      setPinned((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
      showToast(`Pinned project "${clean}"`);
    },
    unpinProject: (name: string) => setPinned((prev) => prev.filter((p) => p !== name)),
  };
}
