import React, { useState } from 'react';
import { Check, Plus, Plug, RefreshCw, Trash2 } from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { SERVER_TOOLS, ownerOf } from '../core/extensions';
import type { MCPServer } from '../types/orchestrator';

/** "NAME=value" or "Name: value", one on each line */
function readValues(text: string): { name: string; value: string }[] | string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const values = lines.map((l) => l.match(/^([A-Za-z_][\w-]*)\s*[=:]\s*(.+)$/));
  const bad = values.findIndex((v) => !v);
  if (bad >= 0) return `Line ${bad + 1} of the values has to look like NAME=value`;
  return values.map((v) => ({ name: v![1], value: v![2] }));
}

const ServerRow: React.FC<{ mcp: MCPServer }> = ({ mcp }) => {
  const { checks, checkMcp, changeMcp, removeMcp } = useOrchestrator();
  const check = checks[mcp.id];
  const owner = ownerOf(mcp);
  const chip = (on: boolean) => `px-2 py-0.5 rounded font-mono text-[11px] border ${on ? 'bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border-[var(--color-primary)]/60' : 'bg-[var(--color-elevated)] text-[var(--color-text-muted)] border-transparent'}`;
  return (
    <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border border-[var(--color-primary)]/40 font-mono text-[12px]">{mcp.trigger}</span>
            <span className="px-2 py-0.5 rounded-full bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] font-mono text-[11px] text-[var(--color-text-muted)]">{mcp.transport}</span>
            {owner && <span className="px-2 py-0.5 rounded-full bg-[var(--color-ready-bg)] text-[var(--color-ready)] font-mono text-[11px]">{mcp.source}</span>}
            <span className="text-[14px] font-semibold">{mcp.name}</span>
          </div>
          <div className="font-mono text-[11px] text-[var(--color-text-muted)] truncate" title={mcp.commandOrUrl}>{mcp.commandOrUrl}</div>
          {mcp.secretNames && mcp.secretNames.length > 0 && <div className="text-[11px] text-[var(--color-text-muted)]">Saved values: {mcp.secretNames.join(', ')}</div>}
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => checkMcp(mcp)}
            disabled={check?.state === 'checking'}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[11px] cursor-pointer disabled:opacity-60"
          >
            <Plug className="w-3 h-3" />
            {check?.state === 'checking' ? 'Checking...' : 'Check'}
          </button>
          <button
            onClick={() => changeMcp(mcp.id, { enabled: !mcp.enabled })}
            aria-label={`Use ${mcp.trigger}`}
            aria-pressed={mcp.enabled}
            className={`w-5 h-5 rounded flex items-center justify-center cursor-pointer ${mcp.enabled ? 'bg-[var(--color-primary)] text-white' : 'bg-[var(--color-input)] border border-[var(--color-border-hairline)]'}`}
          >
            {mcp.enabled && <Check className="w-3.5 h-3.5" />}
          </button>
          {!owner && (
            <button onClick={() => removeMcp(mcp.id)} className="text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-limit)] inline-flex items-center gap-1 cursor-pointer">
              <Trash2 className="w-3 h-3" />
              Remove
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--color-text-muted)]">
        <span>For:</span>
        {owner && !SERVER_TOOLS.includes(owner) && <span className={chip(true)}>{owner}</span>}
        {SERVER_TOOLS.map((agent) => {
          const on = agent === owner || mcp.attachedAgents.includes(agent);
          return (
            <button
              key={agent}
              type="button"
              disabled={agent === owner}
              aria-pressed={on}
              onClick={() => changeMcp(mcp.id, { attachedAgents: on ? mcp.attachedAgents.filter((a) => a !== agent) : [...mcp.attachedAgents, agent] })}
              className={`${chip(on)} ${agent === owner ? '' : 'cursor-pointer'}`}
            >
              {agent}
            </button>
          );
        })}
        <label className="inline-flex items-center gap-1.5 ml-2 cursor-pointer">
          <input type="checkbox" checked={Boolean(mcp.allTools)} onChange={(e) => changeMcp(mcp.id, { allTools: e.target.checked })} />
          Always allow all its tools, also those that change something
        </label>
      </div>

      {check?.state === 'done' && (
        <div className={`text-[12px] whitespace-pre-wrap break-words ${check.ok ? 'text-[var(--color-ready)]' : 'text-[var(--color-limit)]'}`}>
          {check.ok ? (
            <>
              It answers and has {check.tools?.length ?? 0} tools, {check.tools?.filter((t) => t.readOnly).length ?? 0} of them marked as only reading
              {check.tools?.length ? <span className="block font-mono text-[11px] text-[var(--color-text-muted)] mt-1">{check.tools.map((t) => t.name).join(', ')}</span> : null}
            </>
          ) : (
            check.error
          )}
        </div>
      )}
    </div>
  );
};

export const McpServersView: React.FC = () => {
  const { mcps, addMcp, syncLocalEnvironment } = useOrchestrator();

  const [filter, setFilter] = useState<'all' | 'agy' | 'claude' | 'gemini' | 'orchestrator'>('all');
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState('@');
  const [transport, setTransport] = useState<'stdio' | 'http'>('stdio');
  const [commandOrUrl, setCommandOrUrl] = useState('');
  const [attachedAgents, setAttachedAgents] = useState<string[]>(SERVER_TOOLS);
  const [values, setValues] = useState('');
  const [allTools, setAllTools] = useState(false);
  const [problem, setProblem] = useState<string | undefined>();

  const toggleAgent = (agentId: string) => {
    setAttachedAgents((prev) =>
      prev.includes(agentId) ? prev.filter((id) => id !== agentId) : [...prev, agentId]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const read = readValues(values);
    if (typeof read === 'string') return setProblem(read);
    if (!name.trim() || !commandOrUrl.trim()) return setProblem('Give it a name and a command or address');
    const wrong = await addMcp({ name: name.trim(), trigger: trigger.replace(/^@$/, '') || name, transport, commandOrUrl: commandOrUrl.trim(), attachedAgents, allTools, values: read });
    setProblem(wrong);
    if (wrong) return;
    setName('');
    setTrigger('@');
    setCommandOrUrl('');
    setValues('');
    setAllTools(false);
    setShowForm(false);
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
            {(['all', 'agy', 'claude', 'gemini', 'orchestrator'] as const).map((pill) => (
              <button
                key={pill}
                onClick={() => setFilter(pill)}
                className={`px-3 py-1 rounded-full text-[11px] font-medium capitalize border transition-colors cursor-pointer ${
                  filter === pill
                    ? 'bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border-[var(--color-primary)]'
                    : 'bg-[var(--color-card)] text-[var(--color-text-muted)] border-[var(--color-border-hairline)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {pill}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={syncLocalEnvironment}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--color-card)] hover:bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[12px] font-medium cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync from CLIs
          </button>
          <button
            onClick={() => setShowForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-[12px] font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add MCP Server
          </button>
        </div>
      </div>

      <p className="text-[12px] text-[var(--color-text-muted)]">
        Write a server's @name in a message and the AI can use its tools for the rest of that chat. Antigravity only uses servers from its own settings,
        and AIs that work with an API key cannot use any.
      </p>

      {/* Register MCP Server Form Card */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-primary)]/60 space-y-3.5"
        >
          <h3 className="text-[14px] font-semibold">Register MCP Server</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="block">
              <span className="block text-[11px] text-[var(--color-text-muted)] mb-1">Server Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Workspace files"
                className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] focus:border-[var(--color-primary)]"
              />
            </label>

            <label className="block">
              <span className="block text-[11px] text-[var(--color-text-muted)] mb-1">
                @mention Trigger
              </span>
              <input
                type="text"
                value={trigger}
                onChange={(e) => setTrigger(e.target.value)}
                placeholder="@files"
                className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] text-[var(--color-primary-secondary)] focus:border-[var(--color-primary)]"
              />
            </label>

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
                        ? 'bg-[var(--color-elevated)] text-[var(--color-text-primary)] border border-[var(--color-border-hairline)]'
                        : 'text-[var(--color-text-muted)]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="block">
            <span className="block text-[11px] text-[var(--color-text-muted)] mb-1">
              {transport === 'http' ? 'Address' : 'Command (one program, no shell)'}
            </span>
            <input
              type="text"
              value={commandOrUrl}
              onChange={(e) => setCommandOrUrl(e.target.value)}
              placeholder={transport === 'http' ? 'https://example.com/mcp' : 'npx -y @modelcontextprotocol/server-filesystem .'}
              className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] focus:border-[var(--color-primary)]"
            />
          </label>

          <div>
            <label className="block text-[11px] text-[var(--color-text-muted)] mb-1" htmlFor="mcp-values">
              {transport === 'http' ? 'Headers it needs' : 'Variables it needs'}, one on each line. They are kept with your API keys and not shown again.
            </label>
            <textarea
              id="mcp-values"
              rows={2}
              value={values}
              onChange={(e) => setValues(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder={transport === 'http' ? 'Authorization: Bearer ...' : 'API_TOKEN=...'}
              className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] focus:border-[var(--color-primary)]"
            />
          </div>

          <label className="flex items-center gap-2 text-[12px] text-[var(--color-text-muted)] cursor-pointer">
            <input type="checkbox" checked={allTools} onChange={(e) => setAllTools(e.target.checked)} />
            Always allow all its tools. Without this, only tools marked as reading are used while "AI tools may change files" is off.
          </label>
          {problem && <div role="alert" className="text-[12px] text-[var(--color-limit)]">{problem}</div>}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] text-[var(--color-text-muted)]">For:</span>
              {SERVER_TOOLS.map((agentId) => {
                const selected = attachedAgents.includes(agentId);
                return (
                  <button
                    key={agentId}
                    type="button"
                    onClick={() => toggleAgent(agentId)}
                    className={`px-2.5 py-1 rounded-full font-mono text-[11px] border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border-[var(--color-primary)]'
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
                className="px-4 py-1.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-[12px] font-medium cursor-pointer"
              >
                Save and check
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Orchestrator MCP Servers List */}
      <div className="space-y-2.5">
        <h3 className="text-[14px] font-semibold">
          Your MCP Servers ({orchestratorMcps.length})
        </h3>
        {orchestratorMcps.length === 0 && (
          <p className="p-4 rounded-xl border border-dashed border-[var(--color-border-hairline)] text-[12px] text-[var(--color-text-muted)]">{filter === 'all' || filter === 'orchestrator' ? 'None yet. A server gives the AIs more to work with, for example your files or a database. Press Add MCP Server.' : 'Not shown with this filter.'}</p>
        )}
        <div className="space-y-3">{orchestratorMcps.map((m) => <ServerRow key={m.id} mcp={m} />)}</div>
      </div>

      {/* Discovered CLI MCP Servers Grid */}
      <div className="space-y-2.5">
        <h3 className="text-[14px] font-semibold">
          Found in Your AI Tools ({discoveredMcps.length})
        </h3>
        {discoveredMcps.length === 0 && (
          <p className="p-4 rounded-xl border border-dashed border-[var(--color-border-hairline)] text-[12px] text-[var(--color-text-muted)]">None found. Servers that you set up in Claude, Gemini or Antigravity show up here after Sync from CLIs.</p>
        )}
        <div className="space-y-3">{discoveredMcps.map((m) => <ServerRow key={m.id} mcp={m} />)}</div>
      </div>
    </div>
  );
};
