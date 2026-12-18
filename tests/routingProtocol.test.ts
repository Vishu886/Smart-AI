import { describe, expect, it } from 'vitest';
import { classifyPromptTier, detectQuotaAlerts } from '../src/core/routingProtocol';
import { INITIAL_AGENTS } from '../src/data/mockData';

describe('routingProtocol', () => {
  it('assigns Tier 1 (xhigh/high) for architecture, security, or complex debugging prompts', () => {
    const arch = classifyPromptTier('Security audit and system design');
    expect(arch.tier).toBe('Tier 1');
    expect(arch.effortLevel).toBe('xhigh');

    const dbg = classifyPromptTier('Debug the race condition in auth flow');
    expect(dbg.tier).toBe('Tier 1');
    expect(dbg.effortLevel).toBe('high');
  });

  it('assigns Tier 3 (low) for short lightweight lookups or formatting', () => {
    const res = classifyPromptTier('List files and format comments');
    expect(res.tier).toBe('Tier 3');
    expect(res.effortLevel).toBe('low');
  });

  it('assigns Tier 2 (medium) as default for well-scoped coding tasks', () => {
    const res = classifyPromptTier('Add a clear button to the project folder input in ChatView');
    expect(res.tier).toBe('Tier 2');
    expect(res.effortLevel).toBe('medium');
  });

  it('triggers 90% quota alert when 5h or weekly remaining is <= 10%', () => {
    const agents = INITIAL_AGENTS.map((a) =>
      a.id === 'agy-cli' ? { ...a, enabled: true, status: 'READY' as const, fiveHourLeftPct: 8 } : a
    );
    const alerts = detectQuotaAlerts(agents);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].agentId).toBe('agy-cli');
    expect(alerts[0].usedPct).toBe(92);
  });
});
