import { AIAgent, AgentAccount, TaskRun } from '../types/orchestrator';
import { limitsOf, quotaText } from './routing';
import { until } from './usage';

export type ModelTier = 'Tier 1' | 'Tier 2' | 'Tier 3';
export type EffortLevel = 'low' | 'medium' | 'high' | 'xhigh';

export interface TierAssignment {
  tier: ModelTier;
  tierName: string;
  agentRole: string;
  effortLevel: EffortLevel;
  reason: string;
}

export interface QuotaAlert {
  agentId: string;
  usedPct: number;
  leftPct: number;
  windowLabel: string;
}

export function classifyPromptTier(prompt: string): TierAssignment {
  const lower = prompt.toLowerCase();

  if (/\b(architect|system design|ambiguous|security|audit|root cause)\b/.test(lower)) {
    return {
      tier: 'Tier 1',
      tierName: 'High-Reasoning / Frontier',
      agentRole: 'Architect / Security Reviewer',
      effortLevel: 'xhigh',
      reason: 'System architecture, security review, or deep root-cause analysis',
    };
  }

  if (
    /\b(refactor|debug|race condition|deadlock|migration|multi-file|complex)\b/.test(lower) ||
    prompt.length > 450
  ) {
    return {
      tier: 'Tier 1',
      tierName: 'High-Reasoning / Frontier',
      agentRole: 'Builder / Debugger',
      effortLevel: 'high',
      reason: 'Multi-file refactor, tricky debugging, or complex state logic',
    };
  }

  if (
    /\b(format|rename|typo|docstring|comment|boilerplate|search|list|find|log|summarize|hi|hello|status)\b/.test(
      lower
    ) &&
    prompt.length < 120
  ) {
    return {
      tier: 'Tier 3',
      tierName: 'Lightweight / Subagent',
      agentRole: 'Docs / Utility Agent',
      effortLevel: 'low',
      reason: 'Fast, low-cost lookup, formatting, or simple query',
    };
  }

  return {
    tier: 'Tier 2',
    tierName: 'Fast / Balanced',
    agentRole: /\b(ui|css|layout|style|button|card|theme)\b/.test(lower)
      ? 'UI/UX & Styling Agent'
      : 'Builder / Feature Dev',
    effortLevel: 'medium',
    reason: 'Well-scoped coding, UI, API, or test task',
  };
}

/** Warns only about figures the tool itself reported, never about an estimate. */
export function detectQuotaAlerts(agents: AIAgent[], now = Date.now()): QuotaAlert[] {
  const alerts: QuotaAlert[] = [];
  for (const ag of agents) {
    if (!ag.enabled || ag.status === 'DISABLED' || ag.usageIsEstimate) continue;
    const low = limitsOf(ag, now).find((w) => w.left <= 10);
    if (low) alerts.push({ agentId: ag.id, usedPct: 100 - low.left, leftPct: low.left, windowLabel: low.resetsAt ? `${low.name}, resets in ${until(low.resetsAt, now)}` : low.name });
  }
  return alerts;
}

export const HANDOVER_COPY_PROMPT =
  "Read HANDOVER.md in full, verify the current file state, and execute the remaining tasks under 'Remaining Agent Prompts' in order using the specified effort levels. Update HANDOVER.md again if quota reaches 90%.";

export function buildHandoverMarkdown(params: {
  userName: string;
  lastPrompt: string;
  agents: AIAgent[];
  accounts: AgentAccount[];
  tasks: TaskRun[];
  alerts: QuotaAlert[];
}): string {
  const { userName, lastPrompt, agents, accounts, tasks, alerts } = params;
  const nowIso = new Date().toISOString();

  const alertLines = alerts.length
    ? alerts.map((a) => `- **${a.agentId}**: ${a.usedPct}% used (${a.leftPct}% remaining) — ${a.windowLabel}`)
    : ['- No active agent has crossed 90% yet (manual handover generated).'];

  const readyAgents = agents
    .filter((a) => a.enabled && a.status === 'READY')
    .map((a) => `- \`${a.id}\` (${a.planLabel || a.tier}): ${quotaText(a)}`);

  const recentTaskLines = tasks.slice(0, 5).map(
    (t) => `- [${t.status}] ${t.title} — ${t.agentSummary} (${t.tokens === undefined ? 'tokens not reported' : `${t.tokens.toLocaleString()} tok`}, ${t.durationSec}s)`
  );

  return `# Automated Quota Handover — Smart AI

**Generated:** ${nowIso}
${userName ? `**User:** ${userName}\n` : ''}
---

## 1. Goal & Original Request
${lastPrompt || 'Active multi-agent orchestration session in Smart AI.'}

---

## 2. Completed Work
${recentTaskLines.length ? recentTaskLines.join('\n') : '- Session initialized with linked local CLIs.'}

---

## 3. Current State
- **Linked Accounts:** ${accounts.length} active (${accounts.map((a) => `${a.label} [${a.providerId}]`).join(', ') || 'None'})
- **Available Healthy Agents:**
${readyAgents.length ? readyAgents.join('\n') : '  - None currently READY'}

---

## 4. Quota Snapshot (≥90% Threshold Triggered)
${alertLines.join('\n')}

---

## 5. Remaining Agent Prompts (Ordered Queue)
1. **Agent / Role:** Builder / Feature Dev — **Effort:** \`medium\`
   - **Instruction:** Continue the active task using a healthy agent from Section 3.
2. **Agent / Role:** QA / Reviewer — **Effort:** \`medium\`
   - **Instruction:** Run \`npm test && npm run build\` and verify zero regressions.

---

## 6. Continuation Prompt for Next Agent
> ${HANDOVER_COPY_PROMPT}
`;
}
