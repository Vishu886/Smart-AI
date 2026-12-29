import React from 'react';
import { CodeBlockPanel } from './CodeBlockPanel';
import { WritingBlockPanel } from './WritingBlockPanel';

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const tok = match[0];
    if (tok.startsWith('`')) {
      parts.push(
        <code
          key={match.index}
          className="px-1.5 py-0.5 rounded bg-[var(--color-elevated)] text-[var(--color-primary-secondary)] font-mono text-[12px]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    } else if (tok.startsWith('**')) {
      parts.push(
        <strong key={match.index} className="font-semibold text-[var(--color-text-primary)]">
          {tok.slice(2, -2)}
        </strong>
      );
    } else if (tok.startsWith('*')) {
      parts.push(
        <em key={match.index} className="italic text-[var(--color-text-primary)]">
          {tok.slice(1, -1)}
        </em>
      );
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }
  return parts;
}

function renderProseSegment(segment: string, keyPrefix: string): React.ReactNode {
  const lines = segment.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Markdown Table detection
    if (
      line.trim().startsWith('|') &&
      i + 1 < lines.length &&
      /^\s*\|[\s:-]+\|/.test(lines[i + 1])
    ) {
      const headerCells = line
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(
          lines[i]
            .split('|')
            .map((c) => c.trim())
            .filter(Boolean)
        );
        i++;
      }
      elements.push(
        <div key={`${keyPrefix}-tbl-${i}`} className="overflow-x-auto my-2 rounded-lg border border-[var(--color-border-subtle)]">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead className="bg-[var(--color-sidebar)] text-[var(--color-text-muted)]">
              <tr>
                {headerCells.map((h, idx) => (
                  <th key={idx} className="py-2 px-3 font-semibold border-b border-[var(--color-border-subtle)]">
                    {renderInlineMarkdown(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {rows.map((r, rIdx) => (
                <tr key={rIdx}>
                  {r.map((cell, cIdx) => (
                    <td key={cIdx} className="py-2 px-3 text-[var(--color-text-primary)]">
                      {renderInlineMarkdown(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    if (line.startsWith('### ')) {
      elements.push(
        <h3 key={`${keyPrefix}-h3-${i}`} className="text-[14px] font-semibold text-[var(--color-text-primary)] mt-3 mb-1">
          {renderInlineMarkdown(line.slice(4))}
        </h3>
      );
      i++;
      continue;
    }
    if (line.startsWith('## ')) {
      elements.push(
        <h2 key={`${keyPrefix}-h2-${i}`} className="text-[15px] font-semibold text-[var(--color-text-primary)] mt-3 mb-1">
          {renderInlineMarkdown(line.slice(3))}
        </h2>
      );
      i++;
      continue;
    }
    if (line.startsWith('# ')) {
      elements.push(
        <h1 key={`${keyPrefix}-h1-${i}`} className="text-[17px] font-semibold text-[var(--color-text-primary)] mt-2 mb-1.5">
          {renderInlineMarkdown(line.slice(2))}
        </h1>
      );
      i++;
      continue;
    }

    // Bullet / Numbered Lists
    if (/^\s*[-*]\s+/.test(line)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        listItems.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      elements.push(
        <ul key={`${keyPrefix}-ul-${i}`} className="list-disc pl-5 space-y-1 my-1.5 text-[var(--color-text-primary)]">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>
      );
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        listItems.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      elements.push(
        <ol key={`${keyPrefix}-ol-${i}`} className="list-decimal pl-5 space-y-1 my-1.5 text-[var(--color-text-primary)]">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    elements.push(
      <p key={`${keyPrefix}-p-${i}`} className="text-[13px] leading-relaxed text-[var(--color-text-primary)] my-1">
        {renderInlineMarkdown(line)}
      </p>
    );
    i++;
  }

  return elements;
}

export const RichMarkdownBody: React.FC<{ content: string; onToast?: (msg: string) => void }> = ({
  content,
  onToast,
}) => {
  // A fence can be longer than three marks, and only one of the same length closes it
  const fenceRegex = /(?<!`)(`{3,})([a-zA-Z0-9_#+-]*)(?:\r?\n|\s+)([\s\S]*?)(?<!`)\1(?!`)/g;
  const blocks: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      const prose = content.slice(lastIndex, match.index);
      blocks.push(<div key={`prose-${idx}`}>{renderProseSegment(prose, `seg-${idx}`)}</div>);
    }
    const lang = match[2] || 'text';
    const code = match[3].replace(/\n$/, '');
    blocks.push(
      <CodeBlockPanel key={`code-${idx}`} initialCode={code} language={lang} onCopyToast={onToast} />
    );
    lastIndex = fenceRegex.lastIndex;
    idx++;
  }

  if (lastIndex < content.length) {
    blocks.push(
      <div key={`prose-end`}>{renderProseSegment(content.slice(lastIndex), 'seg-end')}</div>
    );
  }

  return <div className="space-y-1">{blocks}</div>;
};

function isWritingRequest(userPrompt: string, responseContent: string): boolean {
  const promptIntent = /\b(write|draft|email|mail|letter|prompt|essay|blog|document|readme|summary|report|article|proposal|cover letter)\b/i;
  const hasRichDocStructure = /^#{1,3}\s/m.test(responseContent) || /^Subject:/im.test(responseContent);
  return promptIntent.test(userPrompt) || (hasRichDocStructure && !responseContent.trim().startsWith('⚠️'));
}

export const MarkdownResponse: React.FC<{
  content: string;
  userPrompt?: string;
  onToast?: (msg: string) => void;
}> = ({ content, userPrompt = '', onToast }) => {
  if (isWritingRequest(userPrompt, content)) {
    const headingMatch = content.match(/^#\s+(.+)$/m);
    const subjectMatch = content.match(/^Subject:\s*(.+)$/im);
    const derivedTitle =
      headingMatch?.[1]?.trim() ||
      subjectMatch?.[1]?.trim() ||
      (userPrompt ? userPrompt.slice(0, 48) : 'Document Draft');

    return (
      <WritingBlockPanel
        initialTitle={derivedTitle}
        initialContent={content}
        onToast={onToast}
      />
    );
  }

  return <RichMarkdownBody content={content} onToast={onToast} />;
};
