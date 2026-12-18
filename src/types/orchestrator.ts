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
  | 'Free-First + Paid Fallback'
  | 'Strict Free / Local Only'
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
  authStatus: 'Authenticated' | 'Cooldown' | 'Expired';
  cooldownSeconds?: number;
  remainingPct: number;
  resetIn: string;
  order: number;
  apiKey?: string;
  endpointUrl?: string;
  isReal?: boolean;
}

export interface AIAgent {
  id: string;
  name: string;
  provider: string;
  description: string;
  tier: AgentTier;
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

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  orchestration?: {
    summary: string;
    stepsCount: number;
    durationSec: number;
    cost: string;
    steps: { label: string; status: 'done' | 'streaming' }[];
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
