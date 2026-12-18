import { ContentMode, CostTier, RoundTripDetail, TokenBreakdown, TokenEstimateInput } from './types';

const CHARS_PER_TOKEN: Record<ContentMode, number> = {
  prose: 4,
  code: 3.25,
  mixed: 3.6,
};

export function calculatePromptTokens(prompt: string, contentMode: ContentMode): number {
  if (!prompt) return 0;
  return Math.ceil(prompt.length / CHARS_PER_TOKEN[contentMode]);
}

export function classifyCostTier(roundTrips: number, grandTotalTokens: number): CostTier {
  if (roundTrips === 1 && grandTotalTokens < 5000) return 'low';
  if (roundTrips <= 4 && grandTotalTokens < 25000) return 'medium';
  return 'high';
}

export function estimateTokens(input: TokenEstimateInput): TokenBreakdown {
  const promptTokens = calculatePromptTokens(input.prompt, input.contentMode);
  const roundTrips = Math.max(1, Math.floor(input.roundTrips || 1));
  const overheadTokens = Math.max(0, input.overheadTokens || 0);
  const historyTokens = Math.max(0, input.historyTokens || 0);
  const avgToolOutputTokens = Math.max(0, input.avgToolOutputTokens || 0);
  const avgModelOutputTokens = Math.max(0, input.avgModelOutputTokens || 0);

  const rounds: RoundTripDetail[] = [];
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let cumulativeTokens = 0;

  for (let i = 1; i <= roundTrips; i++) {
    const inputTokens =
      overheadTokens +
      historyTokens +
      promptTokens +
      (i - 1) * (avgToolOutputTokens + avgModelOutputTokens);
    const outputTokens = avgModelOutputTokens;
    totalInputTokens += inputTokens;
    totalOutputTokens += outputTokens;
    cumulativeTokens += inputTokens + outputTokens;

    rounds.push({
      step: i,
      inputTokens,
      outputTokens,
      cumulativeTokens,
    });
  }

  const grandTotalTokens = totalInputTokens + totalOutputTokens;
  const costTier = classifyCostTier(roundTrips, grandTotalTokens);

  const tips: string[] = [];
  if (historyTokens > 10000) {
    tips.push('History exceeds 10k tokens — compact or summarize older turns before continuing.');
  }
  if (roundTrips > 4) {
    tips.push('More than 4 tool round-trips compounds context rapidly — name exact file paths/symbols to reduce search turns.');
  }
  if (avgToolOutputTokens > 1200 && roundTrips > 1) {
    tips.push('Large tool outputs multiply across later turns — read targeted line ranges instead of whole files.');
  }
  if (input.contentMode === 'code' && promptTokens > 1500) {
    tips.push('Large code prompt (~3.25 chars/token) — attach only the relevant function or diff.');
  }
  if (tips.length === 0) {
    tips.push('Token footprint is lean and well-scoped for single-pass or short tool execution.');
  }

  return {
    promptTokens,
    totalInputTokens,
    totalOutputTokens,
    grandTotalTokens,
    costTier,
    rounds,
    tips,
  };
}
