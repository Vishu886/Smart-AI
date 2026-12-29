import React from 'react';
import { AlertTriangle, Ban, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import type { TaskRun } from '../types/orchestrator';

export const TaskStatusIcon: React.FC<{ status: TaskRun['status'] }> = ({ status }) => {
  const [Icon, color] = {
    Completed: [CheckCircle2, 'text-[var(--color-ready)]'] as const,
    Partial: [AlertTriangle, 'text-[var(--color-cooldown)]'] as const,
    Running: [Loader2, 'text-[var(--color-accent-blue)] animate-spin'] as const,
    Failed: [XCircle, 'text-[var(--color-limit)]'] as const,
    Stopped: [Ban, 'text-[var(--color-disabled)]'] as const,
  }[status];
  return (
    <span role="img" aria-label={status} title={status} className="shrink-0">
      <Icon className={`w-4 h-4 ${color}`} />
    </span>
  );
};
