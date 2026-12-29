import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Check,
  Code,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  Heading1,
  Heading2,
  Italic,
  List,
  Maximize2,
  Minimize2,
  Table as TableIcon,
} from 'lucide-react';
import { RichMarkdownBody } from './MarkdownResponse';

interface WritingBlockPanelProps {
  initialTitle?: string;
  initialContent: string;
  onToast?: (msg: string) => void;
}

export const WritingBlockPanel: React.FC<WritingBlockPanelProps> = ({
  initialTitle = 'Generated Document',
  initialContent,
  onToast,
}) => {
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  const [mode, setMode] = useState<'preview' | 'edit'>('preview');
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  // The browser keeps the keyboard inside, closes it with Escape and gives the focus back.
  useEffect(() => {
    if (expanded) dialogRef.current?.showModal();
  }, [expanded]);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    onToast?.('Document copied to clipboard');
    setTimeout(() => setCopied(false), 1500);
  };

  const handleExport = (ext: 'md' | 'txt') => {
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'document';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    onToast?.(`Exported ${slug}.${ext}`);
  };

  const insertFormatting = (prefix: string, suffix = '') => {
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) => `${prev}\n${prefix}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const selected = content.slice(start, end);
    const next = `${content.slice(0, start)}${prefix}${selected}${suffix}${content.slice(end)}`;
    setContent(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + prefix.length + selected.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const panelContent = (
    <div
      className={`rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] overflow-hidden flex flex-col ${
        expanded ? 'w-full max-w-4xl max-h-[calc(88vh/var(--zoom,1))] shadow-2xl' : 'my-2'
      }`}
    >
      {/* Document Header */}
      <div className="px-3.5 py-2.5 border-b border-[var(--color-border-subtle)] bg-[var(--color-sidebar)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <FileText className="w-4 h-4 text-[var(--color-primary-secondary)] shrink-0" />
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Document Title"
            className="bg-transparent text-[13px] font-semibold text-[var(--color-text-primary)] border-b border-transparent focus:border-[var(--color-primary)] truncate min-w-[140px] flex-1"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex items-center p-0.5 rounded-md bg-[var(--color-canvas)] border border-[var(--color-border-subtle)]">
            <button
              type="button"
              onClick={() => setMode('preview')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] cursor-pointer ${
                mode === 'preview' ? 'bg-[var(--color-primary)] text-white' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <Eye className="w-3 h-3" />
              Rich View
            </button>
            <button
              type="button"
              onClick={() => setMode('edit')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] cursor-pointer ${
                mode === 'edit' ? 'bg-[var(--color-primary)] text-white' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <Edit3 className="w-3 h-3" />
              Edit
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--color-elevated)] hover:bg-[var(--color-input)] text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-[var(--color-ready)]" /> : <Copy className="w-3 h-3" />}
            Copy
          </button>

          <button
            type="button"
            onClick={() => handleExport('md')}
            title="Export as Markdown (.md)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--color-elevated)] hover:bg-[var(--color-input)] text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <Download className="w-3 h-3" />
            .md
          </button>

          <button
            type="button"
            onClick={() => handleExport('txt')}
            title="Export as Plain Text (.txt)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--color-elevated)] hover:bg-[var(--color-input)] text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            .txt
          </button>

          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? 'Minimize document' : 'Expand document'}
            className="p-1 rounded bg-[var(--color-elevated)] hover:bg-[var(--color-input)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Formatting Toolbar (in Edit mode) */}
      {mode === 'edit' && (
        <div className="px-3.5 py-1.5 border-b border-[var(--color-border-subtle)] bg-[var(--color-elevated)] flex flex-wrap items-center gap-1">
          {[
            { label: 'H1', icon: Heading1, action: () => insertFormatting('# ') },
            { label: 'H2', icon: Heading2, action: () => insertFormatting('## ') },
            { label: 'Bold', icon: Bold, action: () => insertFormatting('**', '**') },
            { label: 'Italic', icon: Italic, action: () => insertFormatting('*', '*') },
            { label: 'List', icon: List, action: () => insertFormatting('\n- ') },
            {
              label: 'Table',
              icon: TableIcon,
              action: () => insertFormatting('\n| Column 1 | Column 2 |\n| --- | --- |\n| Value 1 | Value 2 |\n'),
            },
            { label: 'Code', icon: Code, action: () => insertFormatting('\n```ts\n', '\n```\n') },
          ].map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.label}
                type="button"
                onClick={tool.action}
                title={tool.label}
                className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-[var(--color-elevated)] text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Body */}
      <div className={`overflow-y-auto ${expanded ? 'flex-1 p-5' : 'max-h-[420px] p-4'}`}>
        {mode === 'edit' ? (
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={expanded ? 22 : 12}
            aria-label="Document Content Editor"
            className="w-full bg-transparent text-[13px] leading-relaxed text-[var(--color-text-primary)] resize-y"
          />
        ) : (
          <RichMarkdownBody content={content} onToast={onToast} />
        )}
      </div>
    </div>
  );

  if (expanded) {
    return (
      <dialog
        ref={dialogRef}
        aria-label={title}
        onClose={() => setExpanded(false)}
        className="m-auto w-full max-w-4xl bg-transparent text-[var(--color-text-primary)] backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      >
        {panelContent}
      </dialog>
    );
  }

  return panelContent;
};
