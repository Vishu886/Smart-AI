import React from 'react';
import { Clock, Cpu, LayoutGrid, ShieldCheck, UserRound } from 'lucide-react';
import { AppearanceCard } from '../components/AppearanceCard';
import { TaskStatusIcon } from '../components/TaskStatusIcon';
import { POLICIES } from '../core/routing';
import { ago } from '../core/usage';
import type { Settings } from '../core/savedState';
import { useOrchestrator } from '../context/OrchestratorContext';

export const HistoryView: React.FC = () => {
  const { tasks, openTask, setActiveView } = useOrchestrator();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight">History</h1>
        <p className="text-[12px] text-[var(--color-text-muted)]">
          The last 200 tasks. Open one to see its plan, log and answers again.
        </p>
      </div>

      <div className="space-y-3">
        {tasks.length === 0 && (
          <div className="p-8 rounded-xl border border-dashed border-[var(--color-border-hairline)] text-center space-y-3">
            <p className="text-[13px]">Nothing has run yet.</p>
            <p className="text-[12px] text-[var(--color-text-muted)]">Tasks show up here with their plan and answers. Chats are in the list on the left.</p>
            <button
              onClick={() => setActiveView('tasks')}
              className="px-4 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-[12px] font-medium cursor-pointer"
            >
              Start a task
            </button>
          </div>
        )}
        {tasks.map((task) => (
          <button
            key={task.id}
            onClick={() => {
              openTask(task.id);
              setActiveView('tasks');
            }}
            className="w-full text-left p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] hover:border-[var(--color-primary)]/60 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <TaskStatusIcon status={task.status} />
                <span className="text-[14px] font-semibold">{task.title}</span>
                <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] text-[11px] font-medium">
                  {task.agentSummary}
                </span>
                {task.demo && <span className="text-[11px] text-[var(--color-cooldown)]">demo</span>}
              </div>
              <p className="text-[12px] text-[var(--color-text-muted)] line-clamp-3">{task.prompt}</p>
              {task.errorReason && <p className="text-[12px] text-[var(--color-cooldown)]">{task.status}: {task.errorReason}</p>}
            </div>

            <div className="flex items-center gap-4 font-mono text-[11px] text-[var(--color-text-muted)] shrink-0">
              <span>{task.stepsCount} step{task.stepsCount === 1 ? '' : 's'}</span>
              <span>{task.durationSec}s</span>
              <span>{task.tokens === undefined ? 'tokens not reported' : `${task.tokens.toLocaleString()} tok`}</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {ago(task.at)}
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

const INPUT = 'w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px]';

/** A number that is taken over when the user leaves the field, so that typing "600" does not set 6 and 60 on the way. */
const NumberField: React.FC<{ label: string; hint: string; value: number; min: number; max: number; onChange: (n: number) => void }> = ({ label, hint, value, min, max, onChange }) => (
  <label className="block">
    <span className="block text-[11px] text-[var(--color-text-muted)] mb-1">{label}</span>
    <input
      key={value}
      type="number"
      min={min}
      max={max}
      defaultValue={value}
      onBlur={(e) => {
        const n = Math.round(Number(e.target.value));
        const next = e.target.value && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : value;
        e.target.value = String(next);
        if (next !== value) onChange(next);
      }}
      className={INPUT}
    />
    <span className="block text-[11px] text-[var(--color-text-muted)] mt-1">{hint}</span>
  </label>
);

const Switch: React.FC<{ label: string; hint: string; checked: boolean; onChange: (on: boolean) => void }> = ({ label, hint, checked, onChange }) => (
  <label className="sm:col-span-2 flex items-center justify-between gap-4 p-3 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)] cursor-pointer">
    <span>
      <span className="block text-[12px]">{label}</span>
      <span className="block text-[11px] text-[var(--color-text-muted)] mt-0.5">{hint}</span>
    </span>
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-[var(--color-primary)] w-4 h-4 shrink-0 cursor-pointer" />
  </label>
);

const choice = (on: boolean) =>
  `px-3.5 py-2 rounded-lg text-[12px] font-medium border cursor-pointer ${
    on
      ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary-secondary)]'
      : 'bg-[var(--color-elevated)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] border-[var(--color-border-hairline)]'
  }`;

export const SettingsView: React.FC = () => {
  const { appMode, setAppMode, settings, updateSettings, setUserName, theme, setTheme, setActiveView } = useOrchestrator();
  const set = <K extends keyof Settings>(name: K) => (value: Settings[K]) => updateSettings({ [name]: value });

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight">Settings</h1>
        <p className="text-[12px] text-[var(--color-text-muted)]">Changes apply at once and are saved by themselves.</p>
      </div>

      <div className="p-5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-4">
        <h3 className="text-[14px] font-semibold flex items-center gap-2">
          <UserRound className="w-4 h-4 text-[var(--color-primary-secondary)]" />
          You & the look
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="block text-[11px] text-[var(--color-text-muted)] mb-1">Your name</span>
            <input
              key={settings.userName}
              defaultValue={settings.userName}
              maxLength={40}
              placeholder="What the AIs should call you"
              onBlur={(e) => setUserName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px]"
            />
          </label>
          <div>
            <span className="block text-[11px] text-[var(--color-text-muted)] mb-1">Theme</span>
            <div className="flex gap-2">
              {(['dark', 'light'] as const).map((t) => (
                <button key={t} onClick={() => setTheme(t)} aria-pressed={theme === t} className={`${choice(theme === t)} flex-1 capitalize`}>
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="p-5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-4">
        <h3 className="text-[14px] font-semibold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[var(--color-primary-secondary)]" />
          Routing, Limits & Permissions
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block sm:col-span-2">
            <span className="block text-[11px] text-[var(--color-text-muted)] mb-1">Default Routing Policy</span>
            <select value={settings.policy} onChange={(e) => set('policy')(e.target.value as Settings['policy'])} className={INPUT}>
              {POLICIES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <NumberField
            label="Longest run (seconds)"
            hint="A run that takes longer is ended. What it had written stays."
            value={settings.timeoutSec}
            min={10}
            max={7200}
            onChange={set('timeoutSec')}
          />
          <NumberField
            label="Pause after a limit (seconds)"
            hint="Only used when an AI does not say when it is available again."
            value={settings.waitSec}
            min={10}
            max={86400}
            onChange={set('waitSec')}
          />
          <Switch
            label="Move the work when an AI reaches its limit"
            hint="The next AI from another provider gets the conversation and what was already written."
            checked={settings.switchAtLimit}
            onChange={set('switchAtLimit')}
          />
          <Switch
            label="Paid keys may be picked by themselves"
            hint="Off: a key that costs money is only picked when nothing free is set up, or when you choose it."
            checked={settings.allowPaid}
            onChange={set('allowPaid')}
          />
          <Switch
            label="AI tools may change files"
            hint="Only for chat and the first step of a task, meant for the project folder you chose. Off: the tools are told to only read. Checks and comparisons never change files."
            checked={settings.mayEdit}
            onChange={set('mayEdit')}
          />
        </div>
      </div>

      <div className="p-5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-3">
        <h3 className="text-[14px] font-semibold flex items-center gap-2">
          <Cpu className="w-4 h-4 text-[var(--color-ready)]" />
          Mode
        </h3>
        <p className="text-[12px] text-[var(--color-text-muted)]">LIVE asks your real AIs. DEMO shows made-up answers and sends nothing.</p>
        <div className="flex items-center gap-3">
          {(['LIVE', 'DEMO'] as const).map((mode) => (
            <button
              key={mode}
              onClick={() => setAppMode(mode)}
              aria-pressed={appMode === mode}
              className={choice(appMode === mode)}
            >
              {mode === 'LIVE' ? 'LIVE (your AIs)' : 'DEMO (nothing is sent)'}
            </button>
          ))}
        </div>
      </div>

      <AppearanceCard />

      <div className="flex flex-wrap gap-2.5">
        <button onClick={() => updateSettings({ setupDone: false })} className={choice(false)}>
          Show the first-run page again
        </button>
        <button onClick={() => setActiveView('spec')} className={`${choice(false)} inline-flex items-center gap-1.5`}>
          <LayoutGrid className="w-3.5 h-3.5" />
          Component sheet for developers
        </button>
      </div>
    </div>
  );
};
