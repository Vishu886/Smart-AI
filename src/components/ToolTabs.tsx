import React from 'react';
import { useOrchestrator } from '../context/OrchestratorContext';

/** MCP servers and plugins are one entry in the menu, because both are things an AI can use in a message. */
export const ToolTabs: React.FC = () => {
  const { activeView, setActiveView } = useOrchestrator();
  return (
    <nav aria-label="Kinds of tools" className="inline-flex p-0.5 mb-5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-hairline)]">
      {([['mcps', 'MCP servers (@)'], ['plugins', 'Plugins (/)']] as const).map(([id, label]) => (
        <button
          key={id}
          onClick={() => setActiveView(id)}
          aria-current={activeView === id ? 'page' : undefined}
          className={`px-3.5 py-1.5 rounded-md text-[12px] font-medium cursor-pointer ${
            activeView === id ? 'bg-[var(--color-primary)] text-white' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          {label}
        </button>
      ))}
    </nav>
  );
};
