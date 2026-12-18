import { describe, expect, it } from 'vitest';
import { calculatePromptTokens, estimateTokens } from '../src/core/tokenizer';

describe('tokenizer', () => {
  it('calculates prose vs code vs mixed character ratios accurately', () => {
    const sample = 'a'.repeat(130);
    expect(calculatePromptTokens(sample, 'prose')).toBe(Math.ceil(130 / 4)); // 33
    expect(calculatePromptTokens(sample, 'code')).toBe(Math.ceil(130 / 3.25)); // 40
    expect(calculatePromptTokens(sample, 'mixed')).toBe(Math.ceil(130 / 3.6)); // 37
  });

  it('computes single round-trip tokens and low cost tier', () => {
    const result = estimateTokens({
      prompt: 'Hello world', // 11 chars -> 3 prose tokens
      contentMode: 'prose',
      overheadTokens: 2500,
      historyTokens: 0,
      roundTrips: 1,
      avgToolOutputTokens: 600,
      avgModelOutputTokens: 350,
    });

    expect(result.promptTokens).toBe(3);
    expect(result.totalInputTokens).toBe(2503);
    expect(result.totalOutputTokens).toBe(350);
    expect(result.grandTotalTokens).toBe(2853);
    expect(result.costTier).toBe('low');
    expect(result.rounds).toHaveLength(1);
  });

  it('compounds input tokens across 4 round-trips', () => {
    const result = estimateTokens({
      prompt: 'a'.repeat(100), // 25 prose tokens
      contentMode: 'prose',
      overheadTokens: 2500,
      historyTokens: 500,
      roundTrips: 4,
      avgToolOutputTokens: 600,
      avgModelOutputTokens: 350,
    });

    // Base = 2500 + 500 + 25 = 3025; step increment = 950
    // Round 1: 3025, Round 2: 3975, Round 3: 4925, Round 4: 5875 => sum = 17800
    expect(result.rounds.map((r) => r.inputTokens)).toEqual([3025, 3975, 4925, 5875]);
    expect(result.totalInputTokens).toBe(17800);
    expect(result.totalOutputTokens).toBe(1400);
    expect(result.grandTotalTokens).toBe(19200);
    expect(result.costTier).toBe('medium');
  });

  it('classifies high cost tier and generates optimization tips for heavy sessions', () => {
    const result = estimateTokens({
      prompt: 'x'.repeat(400),
      contentMode: 'code',
      overheadTokens: 2500,
      historyTokens: 12000,
      roundTrips: 6,
      avgToolOutputTokens: 1500,
      avgModelOutputTokens: 400,
    });

    expect(result.costTier).toBe('high');
    expect(result.tips.some((t) => t.includes('10k'))).toBe(true);
    expect(result.tips.some((t) => t.includes('round-trips'))).toBe(true);
  });
});
