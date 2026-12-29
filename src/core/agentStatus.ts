import type { AIAgent, AgentAccount, AgentStatus } from '../types/orchestrator';
import { accountFor, isLimited } from './routing';

export interface Found {
  /** Where each tool is on this computer, null when it is missing. Undefined until the first look. */
  binaries?: Record<string, string | null>;
  ollama: boolean;
  /** AIs that answered "sign in first" */
  signedOut: ReadonlySet<string>;
}

/** The state of an AI is always worked out from what is known, never set by hand. */
export function statusOf(agent: AIAgent, accounts: AgentAccount[], found: Found, now = Date.now()): AgentStatus {
  if (!agent.enabled) return 'DISABLED';
  if (agent.id === 'ollama-local') return found.ollama ? 'READY' : 'DISABLED';
  const hasKey = Boolean(accountFor(agent, accounts));
  if (!hasKey) {
    if (agent.tier === 'PAID' || !found.binaries) return 'NEEDS_LOGIN';
    if (!found.binaries[agent.id]) return 'MISSING_CLI';
  }
  if (found.signedOut.has(agent.id)) return 'NEEDS_LOGIN';
  return isLimited(agent, now) ? 'COOLDOWN' : 'READY';
}

export const binaryName = (agentId: string): string => (agentId === 'chatgpt-cli' ? 'codex' : agentId.replace('-cli', ''));
