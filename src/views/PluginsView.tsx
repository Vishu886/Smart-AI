import React, { useEffect, useMemo, useState } from 'react';
import { Check, Download, Plus, RefreshCw, Search, Store, Trash2 } from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { PluginHook } from '../types/orchestrator';
import { canRun } from '../utils/realBridge';
import {
  MARKETPLACE_CATEGORIES,
  MARKETPLACE_PLUGINS,
  MarketplacePluginItem,
} from '../data/marketplacePlugins';

const TYPE_TEXT: Record<PluginHook['hookType'], string> = {
  'Pre-Prompt Command': 'Runs first, and the AI gets its output',
  'Post-Response Command': 'Runs after the answer, and its output goes along with your next message',
  'System Addon': 'Text that is added to your message',
};

export const PluginsView: React.FC = () => {
  const { plugins, addPlugin, togglePlugin, removePlugin, syncLocalEnvironment, showToast } = useOrchestrator();

  const [showForm, setShowForm] = useState(false);
  const [mktSearch, setMktSearch] = useState('');
  const [mktCategory, setMktCategory] = useState<string>('All');
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState('/');
  const [hookType, setHookType] = useState<PluginHook['hookType']>('Pre-Prompt Command');
  const [command, setCommand] = useState('');
  const [problem, setProblem] = useState<string | undefined>();
  /** Ready-made plugins whose program is not on this computer. null while nobody can tell. */
  const [missing, setMissing] = useState<Set<string> | null>(null);
  useEffect(() => {
    const items = MARKETPLACE_PLUGINS.filter((m) => m.hookType !== 'System Addon');
    let gone = false;
    canRun(items.map((m) => m.command)).then((can) => !gone && setMissing(can && new Set(items.filter((_, i) => !can[i]).map((m) => m.id))));
    return () => {
      gone = true;
    };
  }, []);

  const filteredMarketplace = useMemo(() => {
    const q = mktSearch.trim().toLowerCase();
    return MARKETPLACE_PLUGINS.filter((item) => {
      const catMatch = mktCategory === 'All' || item.category === mktCategory;
      if (!catMatch || missing?.has(item.id)) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.trigger.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [mktSearch, mktCategory, missing]);

  const handleInstallFromMarketplace = (item: MarketplacePluginItem) => {
    const wrong = addPlugin({ name: item.name, trigger: item.trigger, hookType: item.hookType, command: item.command, description: item.description });
    if (wrong) showToast(wrong);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !command.trim()) return setProblem('Give it a name and a command or text');
    const wrong = addPlugin({ name: name.trim(), trigger: trigger.replace(/^\/$/, '') || name, hookType, command: command.trim() });
    setProblem(wrong);
    if (wrong) return;
    setName('');
    setTrigger('/');
    setCommand('');
    setShowForm(false);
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
            Write a plugin's /name in a message to use it. A command runs in the project folder, and you are asked before it runs for the first time.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={syncLocalEnvironment}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--color-card)] hover:bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[12px] font-medium cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync CLI Plugins
          </button>
          <button
            onClick={() => setShowForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-[12px] font-medium cursor-pointer"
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
          className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-primary)]/60 space-y-3.5"
        >
          <h3 className="text-[14px] font-semibold">New Custom Plugin</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="block">
              <span className="block text-[11px] text-[var(--color-text-muted)] mb-1">Plugin Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Run the tests"
                className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] focus:border-[var(--color-primary)]"
              />
            </label>

            <label className="block">
              <span className="block text-[11px] text-[var(--color-text-muted)] mb-1">
                /slash-command Trigger
              </span>
              <input
                type="text"
                value={trigger}
                onChange={(e) => setTrigger(e.target.value)}
                placeholder="/tests"
                className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] text-[var(--color-primary-secondary)] focus:border-[var(--color-primary)]"
              />
            </label>

            <div>
              <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">Hook Type</label>
              <select
                value={hookType}
                onChange={(e) => setHookType(e.target.value as PluginHook['hookType'])}
                aria-label="Hook Type"
                className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] focus:border-[var(--color-primary)]"
              >
                <option value="Pre-Prompt Command">Pre-Prompt Command</option>
                <option value="Post-Response Command">Post-Response Command</option>
                <option value="System Addon">System Addon</option>
              </select>
            </div>
          </div>

          <label className="block">
            <span className="block text-[11px] text-[var(--color-text-muted)] mb-1">
              {hookType === 'System Addon' ? 'Text for the AI' : 'Command (one program, no shell)'}. {TYPE_TEXT[hookType]}.
            </span>
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder={hookType === 'System Addon' ? 'Explain every change in one sentence.' : 'npm test'}
              className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] focus:border-[var(--color-primary)]"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div role="alert" className="text-[12px] text-[var(--color-limit)]">{problem}</div>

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
                Save Plugin
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Orchestrator Plugins Grid */}
      <div className="space-y-2.5">
        <h3 className="text-[14px] font-semibold">Your Plugins ({orchestratorPlugins.length})</h3>
        {orchestratorPlugins.length === 0 && (
          <p className="p-4 rounded-xl border border-dashed border-[var(--color-border-hairline)] text-[12px] text-[var(--color-text-muted)]">None yet. Take a ready-made one from below, or press Add Custom Plugin.</p>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {orchestratorPlugins.map((plug) => (
            <div
              key={plug.id}
              className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border border-[var(--color-primary)]/40 font-mono text-[12px]">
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
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'bg-[var(--color-input)] border border-[var(--color-border-hairline)]'
                    }`}
                  >
                    {plug.enabled && <Check className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <p className="text-[12px] text-[var(--color-text-muted)] mt-2.5">{plug.description || TYPE_TEXT[plug.hookType]}</p>
                <div className="mt-2 px-2.5 py-1.5 rounded-lg bg-[var(--color-elevated)] font-mono text-[11px] text-[var(--color-text-muted)] break-words">{plug.command}</div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--color-border-subtle)]">
                <span className="text-[12px] font-medium truncate">{plug.name}</span>
                <button
                  onClick={() => removePlugin(plug.id)}
                  className="text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-limit)] inline-flex items-center gap-1 cursor-pointer"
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
          Plugins of Your AI Tools ({discoveredPlugins.length})
        </h3>
        {discoveredPlugins.length === 0 && (
          <p className="p-4 rounded-xl border border-dashed border-[var(--color-border-hairline)] text-[12px] text-[var(--color-text-muted)]">None found. Plugins of your AI tools show up here after Sync CLI Plugins.</p>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {discoveredPlugins.map((plug) => (
            <div
              key={plug.id}
              className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border border-[var(--color-primary)]/40 font-mono text-[12px] shrink-0">
                    {plug.trigger}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--color-ready-bg)] text-[var(--color-ready)] font-mono text-[11px] shrink-0">
                    {plug.source}
                  </span>
                  <span className="text-[12px] font-medium truncate">{plug.name}</span>
                </div>

              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)]">
                <span className="truncate">{plug.description}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Plugin Marketplace */}
      <div className="space-y-3 pt-2 border-t border-[var(--color-border-subtle)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-[var(--color-primary-secondary)]" />
            <h3 className="text-[14px] font-semibold">
              Ready-Made Plugins ({filteredMarketplace.length})
            </h3>
            <span className="text-[11px] text-[var(--color-text-muted)]">
              {missing?.size ? `• ${missing.size} more need a program that is not on this computer` : '• Commands and texts to start from'}
            </span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={mktSearch}
              onChange={(e) => setMktSearch(e.target.value)}
              placeholder="Search marketplace..."
              aria-label="Search plugin marketplace"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-hairline)] text-[12px] focus:border-[var(--color-primary)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {MARKETPLACE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setMktCategory(cat)}
              className={`px-3 py-1 rounded-full text-[11px] border transition-colors cursor-pointer ${
                mktCategory === cat
                  ? 'bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border-[var(--color-primary)]'
                  : 'bg-[var(--color-card)] text-[var(--color-text-muted)] border-[var(--color-border-hairline)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredMarketplace.length === 0 && <p className="text-[12px] text-[var(--color-text-muted)] py-3">Nothing fits. Try another word or category.</p>}
          {filteredMarketplace.map((item) => {
            const installed = plugins.some(
              (p) => p.source === 'orchestrator' && p.trigger === item.trigger
            );
            return (
              <div
                key={item.id}
                className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13px] font-semibold">{item.name}</span>
                        <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border border-[var(--color-primary)]/40 font-mono text-[11px]">
                          {item.trigger}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-[var(--color-text-muted)] flex-wrap">
                        <span>{item.hookType}</span>
                        <span>•</span>
                        <span>{item.category}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={installed}
                      onClick={() => handleInstallFromMarketplace(item)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium shrink-0 transition-colors ${
                        installed
                          ? 'bg-[var(--color-ready-bg)] text-[var(--color-ready)] border border-[var(--color-ready)]/30 cursor-default'
                          : 'bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white cursor-pointer'
                      }`}
                    >
                      {installed ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Added
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          Add
                        </>
                      )}
                    </button>
                  </div>

                  <p className="text-[12px] text-[var(--color-text-muted)]">{item.description}</p>
                </div>

                <div className="px-2.5 py-1.5 rounded-lg bg-[var(--color-elevated)] font-mono text-[11px] text-[var(--color-text-muted)] break-words">
                  {item.command}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
