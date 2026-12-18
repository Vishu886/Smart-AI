export type ContentMode = 'prose' | 'code' | 'mixed';
export type CostTier = 'low' | 'medium' | 'high';
export type TaskPhase = 'clarify' | 'read' | 'write' | 'verify';

export interface TokenEstimateInput {
  prompt: string;
  contentMode: ContentMode;
  overheadTokens: number;        // Default: 2500
  historyTokens: number;         // Default: 0
  roundTrips: number;            // Default: 1 (1 = no tools)
  avgToolOutputTokens: number;   // Default: 600
  avgModelOutputTokens: number;  // Default: 350
}

export interface RoundTripDetail {
  step: number;
  inputTokens: number;
  outputTokens: number;
  cumulativeTokens: number;
}

export interface TokenBreakdown {
  promptTokens: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  grandTotalTokens: number;
  costTier: CostTier;
  rounds: RoundTripDetail[];
  tips: string[];
}

export interface TaskItem {
  id: string;
  title: string;
  phase: TaskPhase;
  dependsOn: string[];
  isRisky?: boolean;
  isAmbiguous?: boolean;
  userPriority?: number; // Lower number = higher priority
}

export interface ExecutionWave {
  waveIndex: number;
  tasks: TaskItem[];     // Tasks in the same wave can run in parallel
  reason: string;        // Why this wave is scheduled here
}

export interface ExecutionPlan {
  waves: ExecutionWave[];
  error?: string;        // Set if circular dependency or invalid ID is detected
}
