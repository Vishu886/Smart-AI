import { useRef, useState } from 'react';
import type { AIAgent, AgentAccount, MCPServer, PluginHook, RunRecord } from '../types/orchestrator';
import type { Turn } from '../core/conversation';
import { FailoverResult, runWithFailover } from '../core/failover';
import { Pick as Choice, RouteInput, providerOf, rankAgents } from '../core/routing';
import { CommandRun, commandRun, needsOf, outcome, specOf } from '../core/extensions';
import type { Settings } from '../core/savedState';
import { addRun } from '../core/usage';
import { AgentStreamEvent, RunResult, newRunId, runAgent, runCommand, stopRun } from '../utils/realBridge';

export interface Job {
  /** The chat or task it belongs to. Stopping ends everything of that name, also what would have come next. */
  group: string;
  first: Choice;
  turns: Turn[];
  mayEdit: boolean;
  folderPath: string;
  sessionId?: string;
  /** AIs that answer the same question. Their providers are left out at a switch. Read at that moment, because it may grow. */
  avoid?: string[];
  /** MCP servers for this run, and which AIs can use them */
  servers?: MCPServer[];
  onEvent: (evt: AgentStreamEvent, by: Choice) => void;
  onSwitch: (from: Choice, to: Choice) => void;
}

interface Deps {
  agents: AIAgent[];
  accounts: AgentAccount[];
  settings: Settings;
  markLimited: (agentId: string, resetsAt?: number) => void;
  learnFrom: (agentId: string, result: RunResult) => void;
  refreshUsage: () => Promise<void>;
}

const systemText = (userName: string) => `You are Smart AI, an intelligent AI orchestrator. ${userName ? `Address the user as ${userName}. ` : ''}Be concise and helpful.`;

/** The only place that starts an AI. */
export function useRunner(initialRuns: RunRecord[], deps: Deps) {
  const [runs, setRuns] = useState(initialRuns);
  // A run can take minutes. What it needs is read when it needs it, not when it began.
  const latest = useRef({ ...deps, runs });
  latest.current = { ...deps, runs };
  const groups = useRef(new Map<string, { stopped: boolean; runIds: Set<string> }>());

  const routeInput = (servers: MCPServer[] = []): RouteInput => {
    const { agents, accounts, settings, runs: known } = latest.current;
    return { agents, accounts, runs: known, policy: settings.policy, allowPaid: settings.allowPaid, needs: needsOf(servers) };
  };

  const execute = (job: Job): Promise<FailoverResult> => {
    const { mode, switchAtLimit, timeoutSec, userName, ollamaUrl } = latest.current.settings;
    const group = groups.current.get(job.group);
    const isStopped = () => !group || group.stopped;

    const call = async (by: Choice, turns: Turn[], isFirst: boolean): Promise<RunResult> => {
      if (isStopped()) return { ok: false, reason: 'stopped', error: 'Stopped' };
      const runId = newRunId();
      group!.runIds.add(runId);
      const began = Date.now();
      const result = await runAgent(
        {
          runId,
          agentId: by.agent.id,
          messages: turns,
          system: systemText(userName),
          accountId: by.account?.id,
          sessionId: isFirst ? job.sessionId : undefined,
          model: by.agent.model,
          folderPath: job.folderPath,
          endpointUrl: by.agent.id === 'ollama-local' ? ollamaUrl : undefined,
          timeoutSec,
          mayEdit: job.mayEdit,
          servers: job.servers?.map(specOf),
        },
        (evt) => job.onEvent(evt, by)
      ).catch((err: Error): RunResult => ({ ok: false, reason: 'other', error: err.message }));
      group!.runIds.delete(runId);
      if (mode === 'DEMO') return result;
      latest.current.learnFrom(by.agent.id, result);
      // Nothing was asked in these cases.
      if (!['missing', 'folder', 'trust', 'mcp', 'approval', 'refused'].includes(result.reason ?? '')) {
        const at = Date.now();
        setRuns((prev) => addRun(prev, { at, agentId: by.agent.id, ok: result.ok, paid: by.paid, ms: at - began, tokensIn: result.tokensIn, tokensOut: result.tokensOut }));
        if (by.agent.id === 'agy-cli') latest.current.refreshUsage();
      }
      return result;
    };

    return runWithFailover({
      first: job.first,
      turns: job.turns,
      mayEdit: job.mayEdit,
      maySwitch: switchAtLimit,
      call,
      next: (skip) => rankAgents(routeInput(job.servers), skip).find((p) => !job.avoid?.some((id) => providerOf(id) === providerOf(p.agent.id))),
      onLimit: (by, result) => latest.current.markLimited(by.agent.id, result.limit?.reached ? result.limit.resetsAt : undefined),
      onSwitch: job.onSwitch,
      stopped: isStopped,
    });
  };

  /** Runs the commands one after the other. It ends early when one was not allowed or could not be started. */
  const commands = async (name: string, plugins: PluginHook[], folderPath: string, onEvent: (evt: AgentStreamEvent) => void): Promise<{ done: CommandRun[]; problem?: string }> => {
    const done: CommandRun[] = [];
    for (const p of plugins) {
      const group = groups.current.get(name);
      if (!group || group.stopped) return { done, problem: 'Stopped' };
      if (!folderPath) return { done, problem: `${p.trigger} needs a project folder. Choose one first.` };
      const runId = newRunId();
      const evt = { type: 'tool' as const, kind: 'command' as const, runId, stepId: p.trigger, label: `${p.trigger}: ${p.command}` };
      group.runIds.add(runId);
      onEvent({ ...evt, status: 'running' });
      const res = await runCommand({ runId, command: p.command, folderPath, timeoutSec: latest.current.settings.timeoutSec }).catch((err: Error) => ({ ok: false, error: err.message }));
      group.runIds.delete(runId);
      const run = commandRun(p, res);
      // A check that finds something ends with a code other than 0. That is a result, not a failure of ours.
      onEvent({ ...evt, status: res.ok ? 'done' : 'error', detail: [`${p.command}: ${outcome(run)}`, run.output].filter(Boolean).join('\n\n') });
      done.push(run);
      if (!res.ok) return { done, problem: `${p.trigger}: ${run.error}` };
    }
    return { done };
  };

  return {
    runs,
    commands,
    execute,
    routeInput,
    maySwitch: () => latest.current.settings.switchAtLimit,
    begin: (name: string) => void groups.current.set(name, { stopped: false, runIds: new Set() }),
    end: (name: string) => void groups.current.delete(name),
    isStopped: (name: string) => groups.current.get(name)?.stopped !== false,
    stop: (name: string) => {
      const group = groups.current.get(name);
      if (!group) return;
      group.stopped = true;
      group.runIds.forEach((id) => stopRun(id));
    },
  };
}

export type Runner = ReturnType<typeof useRunner>;
