import React, { useState } from 'react';
import { Check, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';

const AGENT_OPTIONS = ['claude-cli', 'agy-cli', 'chatgpt-cli', 'gemini-cli'];

export const McpServersView: React.FC = () => {
  const { mcps, addMcp, toggleMcp, removeMcp, showToast } = useOrchestrator();

  const [filter, setFilter] = useState<'all' | 'agy' | 'claude' | 'codex' | 'orchestrator'>('all');
  const [showForm, setShowForm] = useState(true);
  const [name, setName] = useState('Local Postgres Analytics');
  const [trigger, setTrigger] = useState('@postgres');
  const [transport, setTransport] = useState<'stdio' | 'http'>('stdio');
  const [commandOrUrl, setCommandOrUrl] = useState(
    'npx -y @modelcontextprotocol/server-postgres postgresql://localhost:5432/orchestrator'
  );
  const [attachedAgents, setAttachedAgents] = useState<string[]>(['claude-cli', 'agy-cli']);

  const toggleAgent = (agentId: string) => {
    setAttachedAgents((prev) =>
      prev.includes(agentId) ? prev.filter((id) => id !== agentId) : [...prev, agentId]
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !trigger.trim() || !commandOrUrl.trim()) return;
    addMcp({
      name: name.trim(),
      trigger: trigger.trim(),
      transport,
      commandOrUrl: commandOrUrl.trim(),
      attachedAgents: attachedAgents.length ? attachedAgents : ['agy-cli'],
      enabled: true,
    });
    setName('');
    setTrigger('@');
    setCommandOrUrl('');
  };

  const filteredMcps = mcps.filter((m) => (filter === 'all' ? true : m.source === filter));
  const orchestratorMcps = filteredMcps.filter((m) => m.source === 'orchestrator');
  const discoveredMcps = filteredMcps.filter((m) => m.source !== 'orchestrator');

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[20px] font-semibold tracking-tight">MCP Servers</h1>
          <div className="flex items-center gap-1.5">
            {(['all', 'agy', 'claude', 'codex', 'orchestrator'] as const).map((pill) => (
              <button
                key={pill}
                onClick={() => setFilter(pill)}
                className={`px-3 py-1 rounded-full text-[11px] font-medium capitalize border transition-colors cursor-pointer ${
                  filter === pill
                    ? 'bg-[#231B42] text-[#A36AFF] border-[#8755F5]'
                    : 'bg-[var(--color-card)] text-[var(--color-text-muted)] border-[var(--color-border-hairline)] hover:text-white'
                }`}
              >
                {pill}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => showToast('Synced MCP configs from ~/.agy/mcp_config.json & ~/.claude.json')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--color-card)] hover:bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[12px] font-medium cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync from CLIs
          </button>
          <button
            onClick={() => setShowForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] text-white text-[12px] font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add MCP Server
          </button>
        </div>
      </div>

      {/* Register MCP Server Form Card */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="p-4 rounded-xl bg-[var(--color-card)] border border-[#8755F5]/60 space-y-3.5"
        >
          <h3 className="text-[14px] font-semibold">Register MCP Server</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">Server Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Local Postgres Analytics"
                className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] focus:border-[#8755F5] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">
                @mention Trigger
              </label>
              <input
                type="text"
                value={trigger}
                onChange={(e) => setTrigger(e.target.value)}
                placeholder="@postgres"
                className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] text-[#A36AFF] focus:border-[#8755F5] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">Transport</label>
              <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)]">
                {(['stdio', 'http'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTransport(t)}
                    className={`py-1.5 rounded-md font-mono text-[12px] cursor-pointer ${
                      transport === t
                        ? 'bg-[var(--color-elevated)] text-white border border-[var(--color-border-hairline)]'
                        : 'text-[var(--color-text-muted)]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">
              Command or SSE URL
            </label>
            <input
              type="text"
              value={commandOrUrl}
              onChange={(e) => setCommandOrUrl(e.target.value)}
              placeholder="npx -y @modelcontextprotocol/server-postgres postgresql://localhost:5432/orchestrator"
              className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] focus:border-[#8755F5] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] text-[var(--color-text-muted)]">Attached Agents:</span>
              {AGENT_OPTIONS.map((agentId) => {
                const selected = attachedAgents.includes(agentId);
                return (
                  <button
                    key={agentId}
                    type="button"
                    onClick={() => toggleAgent(agentId)}
                    className={`px-2.5 py-1 rounded-full font-mono text-[11px] border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#231B42] text-[#A36AFF] border-[#8755F5]'
                        : 'bg-[var(--color-elevated)] text-[var(--color-text-muted)] border-[var(--color-border-hairline)]'
                    }`}
                  >
                    {agentId}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[12px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] text-white text-[12px] font-medium cursor-pointer"
              >
                Save Server
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Orchestrator MCP Servers List */}
      <div className="space-y-2.5">
        <h3 className="text-[14px] font-semibold">
          Orchestrator MCP Servers ({orchestratorMcps.length})
        </h3>
        <div className="space-y-3">
          {orchestratorMcps.map((mcp) => (
            <div
              key={mcp.id}
              className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#231B42] text-[#A36AFF] border border-[#8755F5]/40 font-mono text-[12px]">
                    {mcp.trigger}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] font-mono text-[11px] text-[var(--color-text-muted)]">
                    {mcp.transport}
                  </span>
                  <span className="text-[14px] font-semibold">{mcp.name}</span>
                </div>
                <div className="font-mono text-[11px] text-[var(--color-text-muted)] truncate">
                  {mcp.commandOrUrl}
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {mcp.attachedAgents.map((ag) => (
                  <span
                    key={ag}
                    className="px-2 py-0.5 rounded bg-[var(--color-elevated)] font-mono text-[11px] text-[var(--color-text-muted)]"
                  >
                    {ag}
                  </span>
                ))}
                <button
                  onClick={() => toggleMcp(mcp.id)}
                  aria-label={`Toggle ${mcp.trigger}`}
                  className={`w-5 h-5 rounded flex items-center justify-center cursor-pointer ${
                    mcp.enabled
                      ? 'bg-[#8755F5] text-white'
                      : 'bg-[var(--color-input)] border border-[var(--color-border-hairline)]'
                  }`}
                >
                  {mcp.enabled && <Check className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => removeMcp(mcp.id)}
                  className="text-[11px] text-[var(--color-text-muted)] hover:text-[#F05868] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Discovered CLI MCP Servers Grid */}
      <div className="space-y-2.5">
        <h3 className="text-[14px] font-semibold">
          Discovered CLI MCP Servers ({discoveredMcps.length})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {discoveredMcps.map((mcp) => (
            <div
              key={mcp.id}
              className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#231B42] text-[#A36AFF] font-mono text-[12px]">
                    {mcp.trigger}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#0F2924] text-[#16C784] font-mono text-[11px]">
                    {mcp.source}
                  </span>
                </div>
                <div className="font-mono text-[11px] text-[var(--color-text-muted)] mt-1.5">
                  {mcp.configPath}
                </div>
              </div>
              <span className="text-[12px] font-medium text-[#16C784]">{mcp.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
