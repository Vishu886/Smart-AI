import React, { useState } from 'react';
import { Cpu } from 'lucide-react';
import { TokenEstimator } from '../components/TokenEstimator';
import { TaskPrioritizer } from '../components/TaskPrioritizer';
import { AgentLoopView } from '../components/AgentLoopView';

export const PlannerView: React.FC = () => {
  const [tab, setTab] = useState<'all' | 'tokens' | 'tasks'>('all');
  const [roundTrips, setRoundTrips] = useState(3);
  const [waveCount, setWaveCount] = useState(3);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight flex items-center gap-2">
            <Cpu className="w-5 h-5 text-[var(--color-primary-secondary)]" />
            Token & Task Planner
          </h1>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            Estimate multi-round-trip token compounding, schedule phase-ordered parallel DAG waves, and step through the agent loop.
          </p>
        </div>

        <div className="flex items-center p-0.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-hairline)] self-start">
          {[
            { id: 'all', label: 'Split View' },
            { id: 'tokens', label: 'Token Estimator' },
            { id: 'tasks', label: 'Task Prioritizer' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium cursor-pointer ${
                tab === item.id
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Panel 3: Agent Loop Simulator */}
      <AgentLoopView roundTrips={roundTrips} waveCount={waveCount} />

      {/* Panel 1: Token Estimator */}
      {(tab === 'all' || tab === 'tokens') && (
        <TokenEstimator roundTrips={roundTrips} onRoundTripsChange={setRoundTrips} />
      )}

      {/* Panel 2: Task Prioritizer */}
      {(tab === 'all' || tab === 'tasks') && (
        <TaskPrioritizer onWaveCountChange={setWaveCount} />
      )}
    </div>
  );
};
