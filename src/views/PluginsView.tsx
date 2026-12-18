import React, { useState } from 'react';
import { Check, Plug, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { PluginHook } from '../types/orchestrator';

const TARGET_AGENT_OPTIONS = ['agy-cli', 'claude-cli', 'gemini-cli', 'chatgpt-cli'];

export const PluginsView: React.FC = () => {
  const { plugins, addPlugin, togglePlugin, removePlugin, showToast } = useOrchestrator();

  const [showForm, setShowForm] = useState(true);
  const [name, setName] = useState('Pre-Prompt Rust Clippy Lint');
  const [trigger, setTrigger] = useState('/pre-prompt-lint');
  const [hookType, setHookType] = useState<PluginHook['hookType']>('Pre-Prompt Command');
  const [command, setCommand] = useState('cargo clippy --message-format=short -- -D warnings');
  const [targetAgents, setTargetAgents] = useState<string[]>(['agy-cli', 'claude-cli']);

  const toggleTargetAgent = (agentId: string) => {
    setTargetAgents((prev) =>
      prev.includes(agentId) ? prev.filter((id) => id !== agentId) : [...prev, agentId]
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !trigger.trim() || !command.trim()) return;
    addPlugin({
      name: name.trim(),
      trigger: trigger.trim(),
      hookType,
      command: command.trim(),
      targetAgents: targetAgents.length ? targetAgents : ['agy-cli'],
      enabled: true,
    });
    setName('');
    setTrigger('/');
    setCommand('');
  };

  const orchestratorPlugins = plugins.filter((p) => p.source === 'orchestrator');
  const discoveredPlugins = plugins.filter((p) => p.source !== 'orchestrator');

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight">Plugins</h1>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            Manage /slash-command workflows, pre-prompt hooks, and auto-discovered CLI plugins.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => showToast('Synced 2 local CLI plugins from ~/.agy and ~/.claude')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--color-card)] hover:bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[12px] font-medium cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync CLI Plugins
          </button>
          <button
            onClick={() => setShowForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] text-white text-[12px] font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Custom Plugin
          </button>
        </div>
      </div>

      {/* New Custom Plugin Form Card */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="p-4 rounded-xl bg-[var(--color-card)] border border-[#8755F5]/60 space-y-3.5"
        >
          <h3 className="text-[14px] font-semibold">New Custom Plugin</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">Plugin Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Pre-Prompt Rust Clippy Lint"
                className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] focus:border-[#8755F5] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">
                /slash-command Trigger
              </label>
              <input
                type="text"
                value={trigger}
                onChange={(e) => setTrigger(e.target.value)}
                placeholder="/pre-prompt-lint"
                className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] text-[#A36AFF] focus:border-[#8755F5] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">Hook Type</label>
              <select
                value={hookType}
                onChange={(e) => setHookType(e.target.value as PluginHook['hookType'])}
                aria-label="Hook Type"
                className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] focus:border-[#8755F5] focus:outline-none"
              >
                <option value="Pre-Prompt Command">Pre-Prompt Command</option>
                <option value="Post-Response Command">Post-Response Command</option>
                <option value="System Addon">System Addon</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">
              Command / Hook Script
            </label>
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="cargo clippy --message-format=short -- -D warnings"
              className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] focus:border-[#8755F5] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] text-[var(--color-text-muted)]">Target Agents:</span>
              {TARGET_AGENT_OPTIONS.map((agentId) => {
                const selected = targetAgents.includes(agentId);
                return (
                  <button
                    key={agentId}
                    type="button"
                    onClick={() => toggleTargetAgent(agentId)}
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
                Save Plugin
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Orchestrator Plugins Grid */}
      <div className="space-y-2.5">
        <h3 className="text-[14px] font-semibold">Orchestrator Plugins ({orchestratorPlugins.length})</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {orchestratorPlugins.map((plug) => (
            <div
              key={plug.id}
              className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#231B42] text-[#A36AFF] border border-[#8755F5]/40 font-mono text-[12px]">
                      {plug.trigger}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[11px] text-[var(--color-text-muted)]">
                      {plug.hookType}
                    </span>
                  </div>

                  <button
                    onClick={() => togglePlugin(plug.id)}
                    aria-label={`Toggle ${plug.trigger}`}
                    className={`w-5 h-5 rounded flex items-center justify-center cursor-pointer ${
                      plug.enabled
                        ? 'bg-[#8755F5] text-white'
                        : 'bg-[var(--color-input)] border border-[var(--color-border-hairline)]'
                    }`}
                  >
                    {plug.enabled && <Check className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <p className="text-[12px] text-[var(--color-text-muted)] mt-2.5">{plug.description}</p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--color-border-subtle)]">
                <div className="flex flex-wrap gap-1.5">
                  {plug.targetAgents.map((a) => (
                    <span
                      key={a}
                      className="px-2 py-0.5 rounded bg-[var(--color-elevated)] font-mono text-[11px] text-[var(--color-text-muted)]"
                    >
                      {a}
                    </span>
                  ))}
                </div>
                <button
                  onClick={() => removePlugin(plug.id)}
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

      {/* Discovered Local CLI Plugins */}
      <div className="space-y-2.5">
        <h3 className="text-[14px] font-semibold">
          Discovered Local CLI Plugins ({discoveredPlugins.length})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {discoveredPlugins.map((plug) => (
            <div
              key={plug.id}
              className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col gap-2"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#231B42] text-[#A36AFF] font-mono text-[12px]">
                    {plug.trigger}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#0F2924] text-[#16C784] font-mono text-[11px]">
                    {plug.source}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  {plug.targetAgents[0]}
                </span>
              </div>
              <div className="font-mono text-[11px] text-[var(--color-text-muted)]">{plug.filePath}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
