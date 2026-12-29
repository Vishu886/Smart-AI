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
  authStatus: 'Authenticated' | 'Expired';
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
  /** It said it reached a limit. Until then (ms) it is not used. */
  limitedUntil?: number;
  /** The tool itself named that time. Otherwise it is the waiting time from Settings. */
  limitTimeKnown?: boolean;
  /** Only there when the tool reported it, or marked as an estimate below. */
  fiveHourLeftPct?: number;
  fiveHourResetIn?: string;
  fiveHourResetIso?: string | null;
  weeklyLeftPct?: number;
  weeklyResetIn?: string;
  weeklyResetIso?: string | null;
  /** The figures above are counted by us against assumed allowances. They never block or rank an AI. */
  usageIsEstimate?: boolean;
  /** The user's choice between the tool's own sign-in and the saved keys. '' is the sign-in. */
  activeAccountId?: string;
  /** Empty means the tool's own default */
  model?: string;
  skills: string[];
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
  source: 'orchestrator' | 'agy' | 'claude' | 'codex' | 'gemini';
  /** Variables (stdio) or headers (http) it needs. The values are in the key store and never here. */
  secretNames?: string[];
  /** Also tools that are not marked as only reading, and also when AI tools may not change files */
  allTools?: boolean;
}

export interface PluginHook {
  id: string;
  name: string;
  trigger: string; // e.g. /security-audit
  hookType: 'Pre-Prompt Command' | 'Post-Response Command' | 'System Addon';
  command: string;
  description: string;
  enabled: boolean;
  /** Only plugins made here can be started here. The others run inside their own tool. */
  source: 'orchestrator' | 'agy' | 'claude';
}

export type StepKind = 'work' | 'check' | 'opinion' | 'compare';

export interface RouteStepPlan {
  stepId: string;
  kind: StepKind;
  label: string;
  agentId: string;
  accountLabel: string;
  skillMatch: string;
  quotaLeft: string;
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
  label: string;
  agentId: string;
  accountLabel: string;
  tags: string[];
  /** Only for the command of a plugin */
  exitCode?: number;
  status: 'running' | 'done' | 'failed' | 'skipped';
  /** The AIs that reached a limit on this step, in order */
  failoverFrom?: string[];
  tokensIn?: number;
  tokensOut?: number;
  cost: string;
  latencyMs: number;
  output: string;
  error?: string;
}

export interface TaskRun {
  id: string;
  title: string;
  prompt: string;
  project: string;
  agentSummary: string;
  stepsCount: number;
  durationSec: number;
  /** Missing when no tool reported it */
  tokens?: number;
  /** Partial: the work is done, but it was not checked or compared */
  status: 'Completed' | 'Partial' | 'Running' | 'Failed' | 'Stopped';
  errorReason?: string;
  /** When it started, in ms. 0 when an older version did not save it. */
  at: number;
  demo?: boolean;
  plan?: RouteStepPlan[];
  logs?: TraceLogEntry[];
  outputs?: StepOutput[];
}

/** One real request to an AI. All usage figures are counted from these. */
export interface RunRecord {
  at: number;
  agentId: string;
  ok: boolean;
  /** Went to a web API with a key, so somebody pays for it */
  paid: boolean;
  ms: number;
  tokensIn?: number;
  tokensOut?: number;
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
  /** Sent to the AI together with a user's message: output of commands, plugin texts, servers */
  sentAlong?: string;
  /** Commands that ran after this answer. The next message takes their output along. */
  commandsAfter?: { trigger: string; command: string; code?: number; output: string; error?: string }[];
  /** In ms, 0 when an older version did not save it */
  at: number;
  /** Which AI answered */
  agentId?: string;
  /** The AI did not finish. `partial` is what it had said by then; `content` also explains what went wrong. */
  failed?: boolean;
  partial?: string;
  /** Made up in DEMO mode. Never sent to a real AI as part of the conversation. */
  demo?: boolean;
  activitySteps?: ActivityStep[];
  orchestration?: {
    summary: string;
    model?: string;
    tokensIn?: number;
    tokensOut?: number;
    durationSec: number;
    cost: string;
    note?: string;
  };
  codeBlock?: {
    filename: string;
    language: string;
    code: string;
  };
}

/** A conversation the tool itself remembers. Only usable while nothing was said without it. */
export interface ToolSession {
  id: string;
  agentId: string;
  accountId: string;
  folderPath: string;
  /** How many messages of the thread it has seen */
  upTo: number;
}

export interface ChatThread {
  id: string;
  title: string;
  project: string;
  folderPath: string;
  messages: ChatMessage[];
  session?: ToolSession;
}
