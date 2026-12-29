export type NavView =
  | 'dashboard'
  | 'tasks'
  | 'accounts'
  | 'plugins'
  | 'mcps'
  | 'chat'
  | 'history'
  | 'settings'
  | 'spec';

export type AppMode = 'LIVE' | 'DEMO';

export type RoutingPolicy =
  | 'CLI-First (Highest Quota Left)'
  | 'Strict Local / CLI Only'
  | 'Lowest Latency'
  | 'Round-Robin Quota Balance';

export type AgentTier = 'LOCAL' | 'FREE' | 'PAID';

export type AgentStatus =
  | 'READY'
  | 'COOLDOWN'
  | 'LIMIT'
  | 'NEEDS_LOGIN'
  | 'MISSING_CLI'
  | 'DISABLED';

export interface AgentAccount {
  id: string;
  label: string;
  emailOrHandle: string;
  providerId: string;
  providerName: string;
  tier: AgentTier;
  planLabel?: string; // Real plan status e.g. PRO, MAX, OAUTH, PAID, LOCAL
  authStatus: 'Authenticated' | 'Cooldown' | 'Expired';
  cooldownSeconds?: number;
  remainingPct: number;
  resetIn: string;
  order: number;
  /** A key is saved for this account. The key itself never reaches the page. */
  hasKey?: boolean;
  endpointUrl?: string;
  isReal?: boolean;
}

export interface AIAgent {
  id: string;
  name: string;
  provider: string;
  description: string;
  tier: AgentTier;
  planLabel?: string;
  status: AgentStatus;
  enabled: boolean;
  cooldownSeconds?: number;
  rpmUsed: number;
  rpmLimit: number;
  rpdUsed: number;
  rpdLimit: number;
  spendUsed?: number;
  spendCap?: number;
  resetIn: string;
  fiveHourLeftPct?: number;
  fiveHourResetIn?: string;
  fiveHourResetIso?: string | null;
  weeklyLeftPct?: number;
  weeklyResetIn?: string;
  weeklyResetIso?: string | null;
  missingBinary?: string;
  activeAccountId?: string;
  accountsCount: number;
  skills: string[];
  usageSharePct: number;
}

export interface MCPServer {
  id: string;
  name: string;
  trigger: string; // e.g. @filesystem
  transport: 'stdio' | 'http';
  commandOrUrl: string;
  description: string;
  attachedAgents: string[];
  enabled: boolean;
  source: 'orchestrator' | 'agy' | 'claude' | 'codex';
  configPath?: string;
  status: 'Connected' | 'Disconnected';
}

export interface PluginHook {
  id: string;
  name: string;
  trigger: string; // e.g. /security-audit
  hookType: 'Pre-Prompt Command' | 'Post-Response Command' | 'System Addon';
  command: string;
  description: string;
  targetAgents: string[];
  enabled: boolean;
  source: 'orchestrator' | 'agy' | 'claude';
  filePath?: string;
}

export interface RouteStepPlan {
  stepId: string;
  label: string;
  agentId: string;
  accountLabel: string;
  skillMatch: string;
  quotaLeft: string;
  score: number;
  reason: string;
}

export interface TraceLogEntry {
  id: string;
  timestamp: string;
  type: 'info' | 'planner' | 'warning' | 'success' | 'error';
  message: string;
}

export interface StepOutput {
  stepId: string;
  agentId: string;
  accountLabel: string;
  tags: string[];
  failoverFrom?: string;
  tokensIn: number;
  tokensOut: number;
  cost: string;
  latencyMs: number;
  output: string;
}

export interface TaskRun {
  id: string;
  title: string;
  prompt: string;
  project: string;
  agentSummary: string;
  stepsCount: number;
  durationSec: number;
  tokens: number;
  status: 'Completed' | 'Running' | 'Failed';
  errorReason?: string;
  timestamp: string;
  plan?: RouteStepPlan[];
  logs?: TraceLogEntry[];
  outputs?: StepOutput[];
}

export type ActivityStepKind = 'thought' | 'explore' | 'edit' | 'command';
export type ActivityStepStatus = 'running' | 'done' | 'error';

export interface ActivityStep {
  id: string;
  kind: ActivityStepKind;
  status: ActivityStepStatus;
  label: string;          // e.g. filename, command, or reasoning summary
  detail?: string;        // full command, stdout/stderr, diff, or full thought
  startedAtMs: number;
  durationSec?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  activitySteps?: ActivityStep[];
  orchestration?: {
    summary: string;
    model?: string;
    tokensIn?: number;
    tokensOut?: number;
    estimatedTokens?: number;
    costTier?: 'low' | 'medium' | 'high';
    stepsCount: number;
    durationSec: number;
    cost: string;
    steps: { label: string; status: 'done' | 'streaming' | 'upcoming' }[];
    mcpNote?: string;
  };
  codeBlock?: {
    filename: string;
    language: string;
    code: string;
  };
}

export interface ChatThread {
  id: string;
  title: string;
  project: string;
  folderPath: string;
  messages: ChatMessage[];
}
