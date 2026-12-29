import React, { useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { isOurs, tokensIn } from '../core/extensions';

interface AutocompleteComposerProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  rows?: number;
  ref?: React.Ref<ComposerHandle>;
}

export interface ComposerHandle {
  focus: () => void;
  /** Puts an @ at the end and shows the servers to choose from */
  chooseServer: () => void;
}

export const HighlightedTokens: React.FC<{ text: string }> = ({ text }) => {
  const { mcps, plugins } = useOrchestrator();
  const known = new Set([...mcps, ...plugins.filter(isOurs)].map((x) => x.trigger));
  const used = tokensIn(text).filter((t) => known.has(t));
  const parts = used.length ? text.split(new RegExp(`(${used.map((t) => `${t}(?![\\w-])`).join('|')})`, 'gi')) : [text];
  return (
    <>
      {parts.map((part, idx) => {
        if (known.has(part.toLowerCase())) {
          return (
            <span
              key={idx}
              className="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border border-[var(--color-primary)]/40 font-mono text-[12px]"
            >
              {part}
            </span>
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </>
  );
};

export const AutocompleteComposer: React.FC<AutocompleteComposerProps> = ({
  value,
  onChange,
  onSubmit,
  placeholder = 'Type @ for MCP servers, / for plugins...',
  rows = 3,
  ref,
}) => {
  const listId = useId();
  const { mcps, plugins } = useOrchestrator();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [triggerType, setTriggerType] = useState<'@' | '/' | null>(null);
  const [query, setQuery] = useState('');
  const [triggerIndex, setTriggerIndex] = useState<number>(-1);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const items = useMemo(() => {
    if (triggerType === '@') {
      return mcps
        .filter((m) => m.enabled && m.trigger.toLowerCase().includes(`@${query.toLowerCase()}`))
        .map((m) => ({
          id: m.id,
          label: m.trigger,
          detail: m.description,
        }));
    }
    if (triggerType === '/') {
      return plugins
        .filter((p) => isOurs(p) && p.enabled && p.trigger.toLowerCase().includes(`/${query.toLowerCase()}`))
        .map((p) => ({
          id: p.id,
          label: p.trigger,
          detail: p.hookType,
        }));
    }
    return [];
  }, [triggerType, query, mcps, plugins]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [triggerType, query]);

  useImperativeHandle(ref, () => ({
    focus: () => textareaRef.current?.focus(),
    chooseServer: () => {
      const next = value && !/\s$/.test(value) ? `${value} @` : `${value}@`;
      change(next, next.length);
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
        textareaRef.current?.setSelectionRange(next.length, next.length);
      });
    },
  }));

  const change = (nextVal: string, cursor: number) => {
    onChange(nextVal);

    const textBeforeCursor = nextVal.slice(0, cursor);
    const match = textBeforeCursor.match(/(?:^|\s)([@/])([a-zA-Z0-9_-]*)$/);

    if (match) {
      const symbol = match[1] as '@' | '/';
      const word = match[2];
      const idx = textBeforeCursor.lastIndexOf(symbol);
      setTriggerType(symbol);
      setQuery(word);
      setTriggerIndex(idx);
    } else {
      setTriggerType(null);
      setQuery('');
      setTriggerIndex(-1);
    }
  };

  const insertSuggestion = (label: string) => {
    if (triggerIndex < 0) return;
    const cursor = textareaRef.current?.selectionStart ?? value.length;
    const before = value.slice(0, triggerIndex);
    const after = value.slice(cursor);
    const next = `${before}${label} ${after}`;
    onChange(next);
    setTriggerType(null);
    setQuery('');
    setTriggerIndex(-1);
    requestAnimationFrame(() => {
      const pos = before.length + label.length + 1;
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(pos, pos);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      onSubmit?.();
      return;
    }

    if (triggerType && items.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => (i + 1) % items.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => (i - 1 + items.length) % items.length);
      } else if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        insertSuggestion(items[selectedIndex].label);
      } else if (e.key === 'Escape') {
        setTriggerType(null);
      }
    }
  };

  // Only what will really be used is shown as attached
  const tokens = useMemo(() => {
    const known = new Set([...mcps, ...plugins.filter(isOurs)].filter((x) => x.enabled).map((x) => x.trigger));
    return tokensIn(value).filter((t) => known.has(t));
  }, [value, mcps, plugins]);

  const open = Boolean(triggerType) && items.length > 0;

  return (
    <div className="relative">
      <textarea
        ref={textareaRef}
        rows={rows}
        value={value}
        onChange={(e) => change(e.target.value, e.target.selectionStart ?? e.target.value.length)}
        role="combobox"
        aria-autocomplete="list"
        aria-label={placeholder}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${selectedIndex}` : undefined}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className="w-full rounded-xl bg-[var(--color-input)] border border-[var(--color-border-hairline)] focus:border-[var(--color-primary)] px-3.5 py-2.5 text-[13px] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] resize-none"
      />

      {/* Styled inline token pills */}
      {tokens.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 mt-2">
          <span className="text-[11px] text-[var(--color-text-muted)]">Attached:</span>
          {tokens.map((tok) => (
            <span
              key={tok}
              className="px-2 py-0.5 rounded-full bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border border-[var(--color-primary)]/40 font-mono text-[11px]"
            >
              {tok}
            </span>
          ))}
        </div>
      )}

      {/* Autocomplete Popover */}
      {open && (
        <div className="absolute left-0 right-0 bottom-full mb-2 z-50 rounded-xl bg-[var(--color-sidebar)] border border-[var(--color-primary)]/60 shadow-2xl overflow-hidden">
          <div className="px-3 py-1.5 border-b border-[var(--color-border-subtle)] flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
            <span className="font-semibold tracking-wide uppercase">
              {triggerType === '@' ? 'MCP servers' : 'Plugins'}
            </span>
            <span className="font-mono text-[var(--color-primary-secondary)]">
              Enter to insert
            </span>
          </div>
          <div id={listId} role="listbox" className="max-h-52 overflow-y-auto p-1">
            {items.map((item, idx) => (
              <button
                key={item.id}
                id={`${listId}-${idx}`}
                role="option"
                aria-selected={idx === selectedIndex}
                tabIndex={-1}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertSuggestion(item.label);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                  idx === selectedIndex
                    ? 'bg-[var(--color-primary-bg)] border border-[var(--color-primary)]/50 text-[var(--color-text-primary)]'
                    : 'hover:bg-[var(--color-elevated)] text-[var(--color-text-muted)]'
                }`}
              >
                <span className="font-mono text-[12px] text-[var(--color-primary-secondary)] font-medium">{item.label}</span>
                <span className="text-[11px] text-[var(--color-disabled)] truncate ml-3">{item.detail}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
