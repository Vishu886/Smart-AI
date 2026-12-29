import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { Hit, search } from '../core/search';

export const SearchBox: React.FC = () => {
  const { agents, chatThreads, tasks, mcps, plugins, setActiveView, setActiveChatId, openTask } = useOrchestrator();
  const [text, setText] = useState('');
  const hits = search(text, { agents, chats: chatThreads, tasks, mcps, plugins });

  const open = (hit: Hit) => {
    if (hit.kind === 'Chat') setActiveChatId(hit.id);
    if (hit.kind === 'Task') openTask(hit.id);
    setActiveView(hit.view);
  };

  return (
    <form
      role="search"
      className="relative w-full sm:w-80"
      onSubmit={(e) => {
        e.preventDefault();
        if (hits[0]) open(hits[0]);
      }}
      onKeyDown={(e) => e.key === 'Escape' && setText('')}
    >
      <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
      <input
        id="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoComplete="off"
        aria-label="Search"
        placeholder="Search chats, tasks, AIs, tools..."
        className="w-full pl-9 pr-14 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] placeholder:text-[var(--color-text-muted)] text-[12px]"
      />
      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-[var(--color-elevated)] border border-[var(--color-border-subtle)] font-mono text-[10px] text-[var(--color-text-muted)]">
        Ctrl K
      </span>
      {text.trim() && (
        <div className="absolute right-0 left-0 top-full mt-1.5 z-30 p-1 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] shadow-2xl max-h-96 overflow-y-auto">
          <p role="status" className={hits.length ? 'sr-only' : 'px-3 py-2 text-[12px] text-[var(--color-text-muted)]'}>
            {hits.length ? `${hits.length} found` : 'Nothing found'}
          </p>
          {hits.map((hit) => (
            <button
              key={`${hit.kind}-${hit.id}`}
              type="button"
              onClick={() => open(hit)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-[var(--color-elevated)] cursor-pointer"
            >
              <span className="w-12 shrink-0 text-[10px] text-[var(--color-text-muted)]">{hit.kind}</span>
              <span className="min-w-0">
                <span className="block text-[12px] truncate">{hit.label}</span>
                {hit.detail && hit.detail !== hit.label && <span className="block text-[11px] text-[var(--color-text-muted)] truncate">{hit.detail}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
    </form>
  );
};
