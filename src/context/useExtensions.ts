import { useState } from 'react';
import type { MCPServer, PluginHook } from '../types/orchestrator';
import type { LocalEnvScanResult } from '../utils/realBridge';

/** MCP servers and plugins. They are only a list so far; connecting and running them is stage 3 of the plan. */
export function useExtensions(initial: { mcps: MCPServer[]; plugins: PluginHook[] }, showToast: (msg: string) => void) {
  const [mcps, setMcps] = useState(initial.mcps);
  const [plugins, setPlugins] = useState(initial.plugins);

  /** Adds what is new. A name that is already in the list is left as the user set it. */
  const addFound = ({ configs }: LocalEnvScanResult) => {
    setMcps((prev) => [
      ...prev,
      ...(configs.discoveredMcps ?? [])
        .filter((m) => !prev.some((p) => p.trigger === m.trigger))
        .map((m) => ({
          ...m,
          description: `${m.transport} • Discovered from ${m.source}`,
          attachedAgents: m.source === 'claude' ? ['claude-cli'] : ['agy-cli'],
          enabled: true,
          status: 'Disconnected' as const,
        })),
    ]);
    setPlugins((prev) => [
      ...prev,
      ...(configs.discoveredPlugins ?? [])
        .filter((d) => !prev.some((p) => p.trigger === d.trigger))
        .map((d) => ({
          ...d,
          hookType: 'System Addon' as const,
          command: d.trigger,
          description: `Discovered ${d.source} plugin`,
          targetAgents: ['agy-cli'],
          enabled: true,
        })),
    ]);
  };

  return {
    mcps,
    plugins,
    addFound,
    addMcp: (mcp: Omit<MCPServer, 'id' | 'status' | 'source' | 'description'>) => {
      const trigger = mcp.trigger.startsWith('@') ? mcp.trigger : `@${mcp.trigger}`;
      setMcps((prev) => [
        { ...mcp, id: `mcp-${Date.now()}`, trigger, source: 'orchestrator', status: 'Disconnected', description: `${mcp.transport} • ${mcp.commandOrUrl.slice(0, 32)}` },
        ...prev,
      ]);
      showToast(`Added ${trigger} to the list`);
    },
    toggleMcp: (id: string) => setMcps((prev) => prev.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m))),
    removeMcp: (id: string) => {
      setMcps((prev) => prev.filter((m) => m.id !== id));
      showToast('MCP server removed');
    },
    addPlugin: (plugin: Omit<PluginHook, 'id' | 'source' | 'description'>) => {
      const trigger = plugin.trigger.startsWith('/') ? plugin.trigger : `/${plugin.trigger}`;
      setPlugins((prev) => [
        { ...plugin, id: `plug-${Date.now()}`, trigger, source: 'orchestrator', description: `${plugin.hookType}: \`${plugin.command}\`` },
        ...prev,
      ]);
      showToast(`Added ${trigger} to the list`);
    },
    togglePlugin: (id: string) => setPlugins((prev) => prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p))),
    removePlugin: (id: string) => {
      setPlugins((prev) => prev.filter((p) => p.id !== id));
      showToast('Plugin removed');
    },
  };
}
