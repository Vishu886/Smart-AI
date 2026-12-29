import React from 'react';
import { AlertTriangle, Ban, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import type { TaskRun } from '../types/orchestrator';

export const TaskStatusIcon: React.FC<{ status: TaskRun['status'] }> = ({ status }) => {
  const [Icon, color] = {
    Completed: [CheckCircle2, 'text-[#16C784]'] as const,
    Partial: [AlertTriangle, 'text-[#F4B740]'] as const,
    Running: [Loader2, 'text-[#438FEA] animate-spin'] as const,
    Failed: [XCircle, 'text-[#F05868]'] as const,
    Stopped: [Ban, 'text-[#77849C]'] as const,
  }[status];
  return (
    <span role="img" aria-label={status} title={status} className="shrink-0">
      <Icon className={`w-4 h-4 ${color}`} />
    </span>
  );
};
