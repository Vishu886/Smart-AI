import { useState } from 'react';
import type { MCPServer, PluginHook } from '../types/orchestrator';
import { cleanTrigger, isOurs, specOf } from '../core/extensions';
import type { Settings } from '../core/savedState';
import { CheckResult, LocalEnvScanResult, checkServer, removeApiKey, saveApiKey } from '../utils/realBridge';

export type Check = { state: 'checking' } | (CheckResult & { state: 'done'; at: number });

export interface NewServer {
  name: string;
  trigger: string;
  transport: 'stdio' | 'http';
  commandOrUrl: string;
  attachedAgents: string[];
  allTools: boolean;
  values: { name: string; value: string }[];
}

/** The list of MCP servers and plugins. How a message uses them is in core/extensions.ts. */
export function useExtensions(initial: { mcps: MCPServer[]; plugins: PluginHook[] }, settings: Settings, showToast: (msg: string) => void) {
  const [mcps, setMcps] = useState(initial.mcps);
  const [plugins, setPlugins] = useState(initial.plugins);
  /** Only what was really tried since the app was opened. Nothing is called connected from memory. */
  const [checks, setChecks] = useState<Record<string, Check>>({});

  /** What the tools have themselves. It follows their settings; what the user set here about it stays. */
  const addFound = ({ configs }: LocalEnvScanResult) => {
    setMcps((prev) => {
      const ours = prev.filter((m) => m.source === 'orchestrator');
      const taken = new Set(ours.map((m) => m.trigger));
      const found = (configs.discoveredMcps ?? []).map((m): MCPServer => {
        const known = prev.find((p) => p.id === m.id && p.source !== 'orchestrator');
        let trigger = cleanTrigger('@', m.trigger);
        if (trigger === '@' || taken.has(trigger)) trigger = cleanTrigger('@', `${m.source}-${m.name}`);
        for (let n = 2; taken.has(trigger); n++) trigger = cleanTrigger('@', `${m.source}-${n}-${m.name}`);
        taken.add(trigger);
        return {
          ...m,
          trigger,
          description: `${m.transport} • from the settings of ${m.source}`,
          attachedAgents: known?.attachedAgents ?? [],
          enabled: known?.enabled ?? true,
          allTools: known?.allTools,
        };
      });
      return [...ours, ...found];
    });
    setPlugins((prev) => [
      ...prev.filter(isOurs),
      ...(configs.discoveredPlugins ?? []).map((d): PluginHook => ({ ...d, hookType: 'System Addon', command: '', description: 'Runs inside Antigravity itself', enabled: true })),
    ]);
  };

  const check = async (m: MCPServer) => {
    setChecks((prev) => ({ ...prev, [m.id]: { state: 'checking' } }));
    const res = await checkServer(specOf(m), settings.folder || undefined).catch((err: Error): CheckResult => ({ ok: false, error: err.message }));
    setChecks((prev) => ({ ...prev, [m.id]: { ...res, state: 'done', at: Date.now() } }));
  };

  const changeMcp = (id: string, change: Partial<MCPServer>) => setMcps((prev) => prev.map((m) => (m.id === id ? { ...m, ...change } : m)));

  return {
    mcps,
    plugins,
    checks,
    addFound,
    checkMcp: check,
    /** Answers with what is wrong, or with nothing when it was added. */
    addMcp: async ({ values, ...input }: NewServer): Promise<string | undefined> => {
      const trigger = cleanTrigger('@', input.trigger);
      if (trigger === '@') return 'The @name needs letters or numbers';
      if (mcps.some((m) => m.trigger === trigger)) return `${trigger} is already in the list`;
      const id = `mcp-${Date.now()}`;
      for (const v of values) {
        const saved = await saveApiKey(`mcp:${id}:${v.name}`, 'mcp', v.value);
        if (!saved.ok) {
          for (const done of values) await removeApiKey(`mcp:${id}:${done.name}`);
          return `${v.name} could not be saved: ${saved.error}`;
        }
      }
      const server: MCPServer = { ...input, id, trigger, source: 'orchestrator', enabled: true, secretNames: values.map((v) => v.name), description: `${input.transport} • ${input.commandOrUrl.slice(0, 32)}` };
      setMcps((prev) => [server, ...prev]);
      void check(server);
      return undefined;
    },
    changeMcp,
    removeMcp: (id: string) => {
      mcps.find((m) => m.id === id)?.secretNames?.forEach((name) => void removeApiKey(`mcp:${id}:${name}`));
      setMcps((prev) => prev.filter((m) => m.id !== id));
      showToast('MCP server removed');
    },
    addPlugin: (plugin: Pick<PluginHook, 'name' | 'trigger' | 'hookType' | 'command'> & { description?: string }): string | undefined => {
      const trigger = cleanTrigger('/', plugin.trigger);
      if (trigger === '/') return 'The /name needs letters or numbers';
      if (plugins.some((p) => isOurs(p) && p.trigger === trigger)) return `${trigger} is already in the list`;
      setPlugins((prev) => [{ ...plugin, id: `plug-${Date.now()}`, trigger, source: 'orchestrator', enabled: true, description: plugin.description ?? '' }, ...prev]);
      showToast(`Added ${trigger}. Write it in a message to use it.`);
      return undefined;
    },
    togglePlugin: (id: string) => setPlugins((prev) => prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p))),
    removePlugin: (id: string) => {
      setPlugins((prev) => prev.filter((p) => p.id !== id));
      showToast('Plugin removed');
    },
  };
}
