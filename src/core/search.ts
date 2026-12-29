/** Finds things by name for the search box of the dashboard. */
import type { AIAgent, ChatThread, MCPServer, NavView, PluginHook, TaskRun } from '../types/orchestrator';

export interface Hit {
  kind: 'AI' | 'Chat' | 'Task' | 'Server' | 'Plugin';
  id: string;
  label: string;
  detail: string;
  view: NavView;
}

const MAX_EACH = 4;

export function search(
  text: string,
  all: { agents: AIAgent[]; chats: ChatThread[]; tasks: TaskRun[]; mcps: MCPServer[]; plugins: PluginHook[] }
): Hit[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const pick = (hits: Hit[]) => hits.filter((h) => words.every((w) => `${h.label} ${h.detail}`.toLowerCase().includes(w))).slice(0, MAX_EACH);
  return [
    ...pick(all.agents.map((a) => ({ kind: 'AI', id: a.id, label: a.name, detail: a.description, view: 'accounts' }))),
    ...pick(all.chats.map((c) => ({ kind: 'Chat', id: c.id, label: c.title, detail: c.messages.find((m) => m.role === 'user')?.content ?? '', view: 'chat' }))),
    ...pick(all.tasks.map((t) => ({ kind: 'Task', id: t.id, label: t.title, detail: t.prompt, view: 'tasks' }))),
    ...pick(all.mcps.map((m) => ({ kind: 'Server', id: m.id, label: m.name, detail: m.trigger, view: 'mcps' }))),
    ...pick(all.plugins.map((p) => ({ kind: 'Plugin', id: p.id, label: p.name, detail: p.trigger, view: 'plugins' }))),
  ];
}
