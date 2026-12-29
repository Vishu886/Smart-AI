import React, { useMemo, useState } from 'react';
import { Check, Code2, Copy, Download, Edit3, Eye } from 'lucide-react';

interface CodeBlockPanelProps {
  initialCode: string;
  language?: string;
  filename?: string;
  onCopyToast?: (msg: string) => void;
}

const KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while',
  'import', 'export', 'from', 'default', 'async', 'await', 'try', 'catch',
  'class', 'interface', 'type', 'extends', 'implements', 'new', 'throw', 'public', 'private', 'void', 'float', 'int', 'bool', 'string',
  'fn', 'pub', 'impl', 'struct', 'enum', 'match', 'use', 'mod', 'mut', 'self',
  'def', 'elif', 'pass', 'with', 'as', 'in', 'is', 'not', 'and', 'or', 'true', 'false', 'null', 'None', 'using', 'namespace',
]);

function highlightLine(line: string): React.ReactNode[] {
  // Tokenize comments, strings, numbers, and identifiers/keywords
  const tokenRegex = /(\/\/.*$|#.*$|`[^`]*`|"[^"]*"|'[^']*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      parts.push(line.slice(lastIdx, match.index));
    }
    const tok = match[0];
    let cls = 'text-[var(--color-text-primary)]';
    if (tok.startsWith('//') || tok.startsWith('#')) {
      cls = 'text-[var(--color-disabled)] italic';
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      cls = 'text-[var(--color-ready)]';
    } else if (/^\d/.test(tok)) {
      cls = 'text-[var(--color-cooldown)]';
    } else if (KEYWORDS.has(tok)) {
      cls = 'text-[var(--color-primary-secondary)] font-medium';
    } else if (/^[A-Z]/.test(tok)) {
      cls = 'text-[var(--color-accent-blue)]';
    }
    parts.push(
      <span key={`${match.index}-${tok}`} className={cls}>
        {tok}
      </span>
    );
    lastIdx = tokenRegex.lastIndex;
  }

  if (lastIdx < line.length) {
    parts.push(line.slice(lastIdx));
  }
  return parts.length > 0 ? parts : [' '];
}

function autoFormatSingleLineCode(raw: string): string {
  if (raw.includes('\n') || (!raw.includes(';') && !raw.includes('{'))) return raw;
  let indent = 0;
  let out = '';
  const tokens = raw.split(/(\{|\}|;)/g);
  for (const tok of tokens) {
    const t = tok.trim();
    if (!t) continue;
    if (t === '{') {
      out += ' {\n' + '  '.repeat(++indent);
    } else if (t === '}') {
      indent = Math.max(0, indent - 1);
      out = out.trimEnd() + '\n' + '  '.repeat(indent) + '}\n' + '  '.repeat(indent);
    } else if (t === ';') {
      out += ';\n' + '  '.repeat(indent);
    } else {
      out += (out.endsWith('\n') || out.endsWith('  ') || out === '' ? '' : ' ') + t;
    }
  }
  return out.trim();
}

export const CodeBlockPanel: React.FC<CodeBlockPanelProps> = ({
  initialCode,
  language = 'text',
  filename,
  onCopyToast,
}) => {
  const [code, setCode] = useState(() => autoFormatSingleLineCode(initialCode));
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [copied, setCopied] = useState(false);

  const lines = useMemo(() => code.split('\n'), [code]);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    onCopyToast?.('Code copied to clipboard');
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    const extMap: Record<string, string> = {
      typescript: 'ts',
      ts: 'ts',
      tsx: 'tsx',
      javascript: 'js',
      js: 'js',
      rust: 'rs',
      python: 'py',
      py: 'py',
      csharp: 'cs',
      cs: 'cs',
      json: 'json',
      html: 'html',
      css: 'css',
      bash: 'sh',
      sh: 'sh',
    };
    const ext = extMap[language.toLowerCase()] || 'txt';
    const name = filename || `snippet.${ext}`;
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    onCopyToast?.(`Exported ${name}`);
  };

  return (
    <div className="always-dark rounded-xl bg-[var(--color-canvas)] border border-[var(--color-border-hairline)] overflow-hidden my-2">
      {/* Code Container Header */}
      <div className="px-3.5 py-2 border-b border-[var(--color-border-subtle)] bg-[var(--color-sidebar)] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--color-text-muted)]">
        <div className="flex items-center gap-2">
          <Code2 className="w-3.5 h-3.5 text-[var(--color-primary-secondary)]" />
          <span className="text-[var(--color-text-primary)] font-medium">{filename || language}</span>
          {filename && (
            <span className="px-1.5 py-0.5 rounded bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] text-[10px]">
              {language}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex items-center p-0.5 rounded-md bg-[var(--color-canvas)] border border-[var(--color-border-subtle)]">
            <button
              type="button"
              onClick={() => setMode('view')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] cursor-pointer ${
                mode === 'view' ? 'bg-[var(--color-primary)] text-white' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <Eye className="w-3 h-3" />
              Viewer
            </button>
            <button
              type="button"
              onClick={() => setMode('edit')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] cursor-pointer ${
                mode === 'edit' ? 'bg-[var(--color-primary)] text-white' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <Edit3 className="w-3 h-3" />
              Editor
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--color-elevated)] hover:bg-[var(--color-input)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-[var(--color-ready)]" /> : <Copy className="w-3 h-3" />}
            Copy
          </button>
          <button
            type="button"
            onClick={handleDownload}
            title="Download code file"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--color-elevated)] hover:bg-[var(--color-input)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <Download className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Code Viewer (Syntax-Highlighted) or Code Editor */}
      {mode === 'edit' ? (
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          rows={Math.min(18, Math.max(4, lines.length))}
          spellCheck={false}
          aria-label="Code Editor"
          className="w-full p-3.5 bg-[var(--color-canvas)] font-mono text-[12px] leading-relaxed text-[var(--color-text-primary)] resize-y"
        />
      ) : (
        <div className="overflow-x-auto p-3.5 font-mono text-[12px] leading-relaxed">
          <table className="w-full border-collapse">
            <tbody>
              {lines.map((line, i) => (
                <tr key={i} className="hover:bg-[var(--color-elevated)]/40">
                  <td className="select-none pr-3 text-right text-[var(--color-disabled)] w-8 align-top tabular-nums">
                    {i + 1}
                  </td>
                  <td className="whitespace-pre text-[var(--color-text-primary)]">{highlightLine(line)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
