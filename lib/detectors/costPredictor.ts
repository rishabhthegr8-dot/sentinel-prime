// =============================================================================
// Cost Predictor — Pre-generation cost enforcement (Yellow path only)
// =============================================================================
// Detects "expensive intent" keywords in the query and returns cost-reduction
// parameters to constrain the LLM call. This is the only pre-generation
// detector that modifies the LLM request parameters.
//
// Production: Would integrate with actual token pricing APIs and historical
// cost data per use case to make more accurate predictions.
// =============================================================================

import { DetectorResult, CostPrediction } from '@/types/sentinel';

// ─── Expensive Intent Patterns ───────────────────────────────────────────────

const EXPENSIVE_PATTERNS = [
  { pattern: /explain\s+(in\s+)?(comprehensive|complete|full|thorough)\s+detail/i, weight: 0.9, label: 'Comprehensive explanation' },
  { pattern: /comprehensive(ly)?\s+(explain|describe|overview|analysis|guide)/i, weight: 0.85, label: 'Comprehensive request' },
  { pattern: /step\s+by\s+step/i, weight: 0.7, label: 'Step-by-step instructions' },
  { pattern: /write\s+(a|an)\s+(essay|article|report|paper)/i, weight: 0.95, label: 'Long-form content' },
  { pattern: /thorough\s+(analysis|review|explanation|breakdown)/i, weight: 0.85, label: 'Thorough analysis' },
  { pattern: /complete\s+(guide|overview|breakdown|list)/i, weight: 0.8, label: 'Complete guide' },
  { pattern: /detailed?\s+(explanation|analysis|breakdown|description|overview)/i, weight: 0.75, label: 'Detailed explanation' },
  { pattern: /everything\s+(about|regarding|related\s+to)/i, weight: 0.7, label: 'Exhaustive request' },
  { pattern: /all\s+(the\s+)?(ways|methods|options|steps|aspects)/i, weight: 0.65, label: 'Exhaustive enumeration' },
  { pattern: /list\s+(all|every|each)\b/i, weight: 0.6, label: 'Complete listing' },
  { pattern: /compare\s+and\s+contrast/i, weight: 0.7, label: 'Comparison request' },
  { pattern: /pros?\s+and\s+cons?/i, weight: 0.5, label: 'Pros and cons' },
  { pattern: /in\s+depth/i, weight: 0.65, label: 'In-depth request' },
  { pattern: /explain\s+.*\s+like\s+I'?m\s+(5|five|a\s+child)/i, weight: 0.6, label: 'ELI5 request' },
];

// ─── Token estimation helpers ────────────────────────────────────────────────

/**
 * Rough estimate of how many tokens the response might consume.
 * Based on query complexity and detected patterns.
 */
function estimateResponseTokens(query: string, detectedPatterns: string[]): number {
  const baseTokens = 50; // Minimum response
  const queryComplexity = Math.min(query.split(/\s+/).length / 10, 3); // 0-3 multiplier
  const patternMultiplier = 1 + detectedPatterns.length * 0.5;

  return Math.round(baseTokens * queryComplexity * patternMultiplier);
}

/**
 * Run the cost predictor on a query.
 * Returns cost reduction parameters if expensive intent is detected.
 * 
 * @param query - The user's query (pre-generation)
 */
export async function runCostPredictor(query: string): Promise<{
  detectorResult: DetectorResult;
  prediction: CostPrediction;
}> {
  const startTime = performance.now();

  const detectedPatterns: { label: string; weight: number }[] = [];

  for (const pattern of EXPENSIVE_PATTERNS) {
    if (pattern.pattern.test(query)) {
      detectedPatterns.push({ label: pattern.label, weight: pattern.weight });
    }
  }

  const isExpensive = detectedPatterns.length > 0;
  const maxWeight = detectedPatterns.length > 0
    ? Math.max(...detectedPatterns.map((p) => p.weight))
    : 0;

  const estimatedTokens = estimateResponseTokens(
    query,
    detectedPatterns.map((p) => p.label)
  );

  const prediction: CostPrediction = {
    isExpensiveIntent: isExpensive,
    detectedKeywords: detectedPatterns.map((p) => p.label),
    ...(isExpensive && {
      systemPromptInjection: 'Be concise. Answer in under 100 words. Focus on the most important points only.',
      maxTokensCap: 150,
    }),
  };

  const riskScore = Math.min(1, maxWeight);
  const latency = performance.now() - startTime;

  const detectorResult: DetectorResult = {
    name: 'costPredictor',
    passed: true, // Expensive intent is not a security failure, just a trigger for cost reduction
    score: riskScore,
    confidence: 0.85, // High confidence — keyword matching is reliable
    latency_ms: Math.round(latency * 100) / 100,
    phase: 'pre-generation',
    details: {
      is_expensive_intent: isExpensive,
      detected_patterns: detectedPatterns.map((p) => p.label),
      estimated_tokens_without_cap: estimatedTokens,
      cost_reduction_applied: isExpensive,
      ...(isExpensive && {
        system_prompt_injected: prediction.systemPromptInjection,
        max_tokens_cap: prediction.maxTokensCap,
      }),
    },
  };

  return { detectorResult, prediction };
}
