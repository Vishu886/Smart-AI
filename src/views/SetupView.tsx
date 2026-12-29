import React, { useState } from 'react';
import { ArrowRight, Bot, Folder, RefreshCw, User } from 'lucide-react';
import { FolderButton } from '../components/FolderButton';
import { useOrchestrator } from '../context/OrchestratorContext';
import type { AgentStatus, NavView } from '../types/orchestrator';
import { isElectronRuntime } from '../utils/realBridge';

const CARD = 'p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-3';
const BUTTON =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium cursor-pointer';

const STATE: Record<AgentStatus, string> = {
  READY: 'Ready',
  COOLDOWN: 'At its limit',
  NEEDS_LOGIN: 'Not signed in',
  MISSING_CLI: 'Not installed',
  DISABLED: 'Not running',
};

/** The first start: one page, everything on it can be left out. It starts no AI. */
export const SetupView: React.FC = () => {
  const { settings, updateSettings, setActiveView, setAppMode, agents, signIn, syncLocalEnvironment, activeFolder, toast } = useOrchestrator();
  const isDemo = settings.mode === 'DEMO';
  const [name, setName] = useState(settings.userName);

  const finish = (view: NavView, demo = false) => {
    updateSettings({ userName: name.trim(), setupDone: true });
    setAppMode(demo ? 'DEMO' : 'LIVE');
    setActiveView(view);
  };

  // An AI that needs a paid key is not something to deal with on the first page.
  const shown = agents.filter((a) => a.tier !== 'PAID');
  const ready = agents.filter((a) => a.status === 'READY').length;

  return (
    <main className="h-[calc(100vh/var(--zoom,1))] overflow-y-auto bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          finish('chat');
        }}
        className="max-w-2xl mx-auto p-5 py-10 space-y-4"
      >
        <div className="flex items-center gap-3.5 mb-2">
          <img src="./logo.png" alt="" className="w-12 h-12 rounded-xl border border-[var(--color-primary)]/40" />
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight">Welcome to Smart AI</h1>
            <p className="text-[13px] text-[var(--color-text-muted)]">One place for the AIs you already have. You can change all of this later.</p>
          </div>
        </div>

        <section className={CARD}>
          <h2 className="text-[14px] font-semibold flex items-center gap-2">
            <User className="w-4 h-4 text-[var(--color-primary-secondary)]" />
            Your name
          </h2>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            autoFocus
            autoComplete="off"
            aria-label="Your name"
            placeholder="What the AIs should call you (optional)"
            className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[13px]"
          />
        </section>

        <section className={CARD}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[14px] font-semibold flex items-center gap-2">
              <Bot className="w-4 h-4 text-[var(--color-primary-secondary)]" />
              AIs on this computer
            </h2>
            {!isDemo && (
              <button type="button" onClick={syncLocalEnvironment} className={BUTTON}>
                <RefreshCw className="w-3.5 h-3.5" />
                Look again
              </button>
            )}
          </div>
          <ul className="divide-y divide-[var(--color-border-subtle)]">
            {isDemo && <li className="py-2 text-[12px] text-[var(--color-text-muted)]">DEMO is on, so nothing was looked at. Start turns it off.</li>}
            {!isDemo && shown.map((a) => (
              <li key={a.id} className="py-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium truncate">{a.id === 'ollama-local' ? 'Ollama' : a.provider}</div>
                  <div className="text-[11px] text-[var(--color-text-muted)] truncate">{a.description}</div>
                </div>
                <span className="flex items-center gap-2 shrink-0">
                  <span className={`text-[12px] ${a.status === 'READY' ? 'text-[var(--color-ready)] font-medium' : 'text-[var(--color-text-muted)]'}`}>{STATE[a.status]}</span>
                  {a.status === 'NEEDS_LOGIN' && (
                    <button type="button" onClick={() => signIn(a.id)} className={BUTTON}>
                      Sign in
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {!isDemo && ready === 0 && (
            <p className="text-[12px] text-[var(--color-text-muted)]">
              None is ready yet. Install one of these tools and look again, or{' '}
              <button type="button" onClick={() => finish('accounts')} className="text-[var(--color-primary-secondary)] underline cursor-pointer">
                add an API key
              </button>
              .
            </p>
          )}
        </section>

        <section className={CARD}>
          <h2 className="text-[14px] font-semibold flex items-center gap-2">
            <Folder className="w-4 h-4 text-[var(--color-primary-secondary)]" />
            Project folder
          </h2>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            The AIs can read the files in it. They are told not to change any until you allow that in Settings.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <FolderButton icon label="Choose folder" className={`${BUTTON} max-w-full`} />
            {(isElectronRuntime() || !activeFolder) && (
              <span className="font-mono text-[12px] text-[var(--color-text-muted)] break-all">{activeFolder || 'No folder, which is fine for chatting'}</span>
            )}
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button type="button" onClick={() => finish('dashboard', true)} className={BUTTON}>
            Look around with made-up answers
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-[13px] font-medium cursor-pointer"
          >
            Start
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        <p role="status" className="text-[12px] text-[var(--color-text-muted)] min-h-5">{toast}</p>
      </form>
    </main>
  );
};
