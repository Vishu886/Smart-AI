import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Play, RotateCcw } from 'lucide-react';

interface AgentLoopViewProps {
  roundTrips: number;
  waveCount: number;
}

const STAGES = [
  {
    id: 'context',
    title: '1. Context',
    detail: 'Assemble system overhead, conversation history, and prompt tokens.',
  },
  {
    id: 'plan',
    title: '2. Plan',
    detail: 'Decompose tasks into phase-ordered DAG waves (clarify → read → write → verify).',
  },
  {
    id: 'execute',
    title: '3. Tool Execution',
    detail: 'Dispatch parallel reads or targeted writes across healthy CLI/API agents.',
  },
  {
    id: 'observe',
    title: '4. Observe',
    detail: 'Append tool outputs to context and check quota / 429 failover state.',
  },
  {
    id: 'verify',
    title: '5. Verify',
    detail: 'Run final tests/build checks after all writes complete before answering.',
  },
];

export const AgentLoopView: React.FC<AgentLoopViewProps> = ({ roundTrips, waveCount }) => {
  const [activeStage, setActiveStage] = useState(0);

  return (
    <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-semibold">Agent Loop Simulator</h3>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            Synced with <span className="font-mono text-[var(--color-primary-secondary)]">{roundTrips}</span> round-trips &{' '}
            <span className="font-mono text-[var(--color-ready)]">{waveCount}</span> execution waves.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveStage((s) => (s + 1) % STAGES.length)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-[12px] font-medium cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Next Stage
          </button>
          <button
            onClick={() => setActiveStage(0)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[12px] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
        {STAGES.map((stage, idx) => {
          const isActive = idx === activeStage;
          const isDone = idx < activeStage;
          return (
            <React.Fragment key={stage.id}>
              <button
                onClick={() => setActiveStage(idx)}
                className={`flex-1 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[var(--color-primary-bg)] border-[var(--color-primary)] shadow-md shadow-[var(--color-primary)]/20'
                    : isDone
                    ? 'bg-[var(--color-ready-bg)]/60 border-[var(--color-ready)]/40'
                    : 'bg-[var(--color-elevated)] border-[var(--color-border-subtle)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-[12px] font-semibold">{stage.title}</span>
                  {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-ready)]" />}
                </div>
                <p className="text-[11px] text-[var(--color-text-muted)] leading-snug">
                  {stage.detail}
                </p>
              </button>
              {idx < STAGES.length - 1 && (
                <ArrowRight className="w-4 h-4 text-[var(--color-text-muted)] hidden lg:block shrink-0" />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
