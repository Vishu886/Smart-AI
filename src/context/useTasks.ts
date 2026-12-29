import { useState } from 'react';
import type { MCPServer, PluginHook, RouteStepPlan, StepOutput, TaskRun, TraceLogEntry } from '../types/orchestrator';
import type { Settings } from '../core/savedState';
import { accountFor, pickAgent, providerOf, rankAgents } from '../core/routing';
import { planTask, runTask } from '../core/taskRunner';
import { costText, sumTokens } from '../core/usage';
import type { Runner } from './useRunner';

interface Shown {
  taskId?: string;
  plan: RouteStepPlan[];
  logs: TraceLogEntry[];
  outputs: StepOutput[];
}

const clock = (): string => {
  const d = new Date();
  return `${d.toTimeString().slice(0, 8)}.${String(d.getMilliseconds()).padStart(3, '0')}`;
};

export function useTasks(
  initial: TaskRun[],
  { runner, settings, mcps, plugins, showToast }: { runner: Runner; settings: Settings; mcps: MCPServer[]; plugins: PluginHook[]; showToast: (msg: string) => void }
) {
  const [tasks, setTasks] = useState(initial);
  const [shown, setShown] = useState<Shown>({ plan: [], logs: [], outputs: [] });
  const [runningId, setRunningId] = useState<string | null>(null);

  const preview = (prompt: string, target: string, mode: string): RouteStepPlan[] => {
    if (!prompt.trim()) return [];
    const plan = planTask(runner.routeInput(), prompt, mode, target);
    if ('problem' in plan) {
      showToast(plan.problem);
      setShown({ plan: [], logs: [], outputs: [] });
      return [];
    }
    setShown({ plan: plan.steps, logs: [], outputs: [] });
    return plan.steps;
  };

  const run = async (prompt: string, mode: string, target: string, project: string) => {
    if (runningId || !prompt.trim()) return;
    const plan = preview(prompt, target, mode);
    if (!plan.length) return;

    const id = `task-${Date.now()}`;
    const at = Date.now();
    const demo = settings.mode === 'DEMO';
    const { folder, mayEdit } = settings;
    const logs: TraceLogEntry[] = [];
    const outputs = new Map<string, StepOutput>();
    const show = () => setShown((prev) => (prev.taskId === id ? { ...prev, logs: [...logs], outputs: [...outputs.values()] } : prev));
    const log = (type: TraceLogEntry['type'], message: string) => {
      logs.push({ id: `${id}-${logs.length}`, timestamp: clock(), type, message });
      show();
    };
    const tags = [...mcps, ...plugins].filter((x) => prompt.includes(x.trigger)).map((x) => x.trigger);
    const task: TaskRun = {
      id,
      title: prompt.length > 48 ? `${prompt.slice(0, 48)}…` : prompt,
      prompt,
      project: folder || project,
      agentSummary: [...new Set(plan.map((s) => s.agentId))].join(', '),
      stepsCount: plan.length,
      durationSec: 0,
      status: 'Running',
      at,
      demo: demo || undefined,
      plan,
    };

    runner.begin(id);
    setRunningId(id);
    setTasks((prev) => [task, ...prev].slice(0, 200));
    setShown({ taskId: id, plan, logs, outputs: [] });
    log('planner', `${plan.length} step${plan.length > 1 ? 's' : ''} in ${folder || 'no folder'} • files ${mayEdit && folder ? 'may be changed in step 1' : 'are only read'}`);

    const result = await runTask(plan, prompt, mayEdit, tags, {
      stopped: () => runner.isStopped(id),
      costText: (res) => (demo ? 'demo' : costText(res, res.pick.paid, res.pick.agent.id)),
      onStep: (output) => {
        outputs.set(output.stepId, output);
        if (output.status === 'done') log('success', `${output.label}: ${output.agentId} finished in ${(output.latencyMs / 1000).toFixed(1)} s`);
        else if (output.status === 'failed') log('error', `${output.label}: ${output.error}`);
        else if (output.status === 'skipped') log('warning', `${output.label}: not run`);
        else show();
      },
      run: async (step, turns, stepMayEdit, avoid) => {
        // The plan is from before the first step. Its AI may have reached its limit since then.
        const input = runner.routeInput();
        const planned = pickAgent(input, step.agentId);
        const others = rankAgents(input).filter((p) => !avoid.some((id) => providerOf(id) === providerOf(p.agent.id)));
        // A check is worth more when a different company does it.
        const mayReplace = runner.maySwitch();
        const first = 'problem' in planned ? (mayReplace ? others.find((p) => providerOf(p.agent.id) !== providerOf(step.agentId)) : undefined) : planned;
        if (!first) {
          const agent = input.agents.find((a) => a.id === step.agentId)!;
          const problem = 'problem' in planned ? planned.problem : 'No AI is ready';
          return { ok: false, reason: 'other', error: problem, from: [], pick: { agent, account: accountFor(agent, input.accounts), paid: false, reason: '' } };
        }
        avoid.push(first.agent.id);
        if (first.agent.id !== step.agentId) log('warning', `${step.agentId} is not available now, ${first.agent.id} takes over`);
        log('info', `${step.label}: asking ${first.agent.id}`);
        let text = '';
        return runner.execute({
          group: id,
          first,
          turns,
          mayEdit: stepMayEdit,
          folderPath: folder,
          avoid,
          onSwitch: (from, to) => {
            text = '';
            avoid.push(to.agent.id);
            log('warning', `${from.agent.id} reached its limit → ${to.agent.id} goes on with the work so far`);
          },
          onEvent: (evt, by) => {
            if (evt.type === 'tool' && evt.label && evt.status !== 'running') log(evt.status === 'error' ? 'warning' : 'info', `${by.agent.id} ran ${evt.label}`);
            if (evt.type === 'delta' && evt.text) {
              text += evt.text;
              outputs.set(step.stepId, { ...outputs.get(step.stepId)!, agentId: by.agent.id, output: text });
              show();
            }
          },
        });
      },
    }).catch((err: Error) => ({ status: 'Failed' as const, errorReason: err.message, outputs: [...outputs.values()] }));

    log(result.status === 'Completed' ? 'success' : result.status === 'Failed' ? 'error' : 'warning', result.errorReason ? `${result.status}: ${result.errorReason}` : result.status);
    const known = result.outputs.map(sumTokens).filter((n): n is number => n !== undefined);
    const finished: TaskRun = {
      ...task,
      agentSummary: [...new Set(result.outputs.filter((o) => o.status !== 'skipped').map((o) => o.agentId))].join(', '),
      durationSec: Number(((Date.now() - at) / 1000).toFixed(1)),
      tokens: known.length ? known.reduce((a, b) => a + b, 0) : undefined,
      status: result.status,
      errorReason: result.errorReason,
      logs: [...logs],
      outputs: result.outputs,
    };
    setTasks((prev) => prev.map((t) => (t.id === id ? finished : t)));
    runner.end(id);
    setRunningId(null);
    showToast(result.status === 'Completed' ? 'Task finished' : `Task: ${result.errorReason ?? result.status}`);
  };

  return {
    tasks,
    shown,
    runningId,
    preview,
    run,
    stop: () => runningId && runner.stop(runningId),
    /** Shows the plan, log and answers of an earlier task again */
    open: (id: string) => {
      const task = tasks.find((t) => t.id === id);
      if (task && id !== runningId) setShown({ taskId: id, plan: task.plan ?? [], logs: task.logs ?? [], outputs: task.outputs ?? [] });
    },
  };
}
