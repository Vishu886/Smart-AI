import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

/** For when a screen, or the whole app, cannot be shown. */
export const Trouble: React.FC<{ title: string; text: string; detail: string; onRetry: () => void }> = ({ title, text, detail, onRetry }) => (
  <div role="alert" className="w-full max-w-xl mx-auto my-16 p-5">
    <div className="p-5 rounded-xl bg-[var(--color-card)] border border-[var(--color-limit)]/50 space-y-3">
      <h1 className="text-[16px] font-semibold flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 text-[var(--color-limit)] shrink-0" />
        {title}
      </h1>
      <p className="text-[13px] text-[var(--color-text-muted)]">{text}</p>
      <pre className="p-2.5 rounded-lg bg-[var(--color-elevated)] font-mono text-[11px] whitespace-pre-wrap break-words max-h-40 overflow-auto">{detail}</pre>
      <button
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-[12px] font-medium cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        Try again
      </button>
    </div>
  </div>
);

/** One broken screen must not take the menu, a running answer or the saving with it. */
export class ScreenGuard extends React.Component<{ children: React.ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <Trouble
        title="This screen stopped working"
        text="Your chats and settings are still there, and the other screens work."
        detail={error.message || String(error)}
        onRetry={() => this.setState({ error: undefined })}
      />
    );
  }
}
