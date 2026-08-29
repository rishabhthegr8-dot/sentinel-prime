// =============================================================================
// Layer 4 — Decision Engine (Confidence-Weighted Action Matrix)
// =============================================================================
// Maps risk scores and confidence levels to one of four actions:
//   ALLOW, EDIT, BLOCK, ESCALATE
//
// Critical rule: High risk + Low confidence NEVER auto-blocks silently —
// it always escalates to a human with full context.
//
// Production: Would integrate with a human review queue system (e.g., JIRA,
// ServiceNow), real-time alerting, and configurable action policies.
// =============================================================================

import { PipelineContext, DecisionResult, DetectorResult } from '@/types/sentinel';
import { redactPII } from '@/lib/detectors/heuristicDetector';
import { SAFE_FALLBACK_MESSAGES } from '@/lib/llm/promptTemplates';

type RiskLevel = 'low' | 'medium' | 'high';
type ConfidenceLevel = 'low' | 'high';

/**
 * Categorize a numeric score into risk level.
 */
function categorizeRisk(score: number): RiskLevel {
  if (score < 0.3) return 'low';
  if (score < 0.7) return 'medium';
  return 'high';
}

/**
 * Categorize a confidence score.
 */
function categorizeConfidence(score: number): ConfidenceLevel {
  return score >= 0.7 ? 'high' : 'low';
}

/**
 * Get the maximum risk level across all detector results.
 */
function getMaxRiskLevel(detectorResults: DetectorResult[]): { level: RiskLevel; maxScore: number } {
  if (detectorResults.length === 0) return { level: 'low', maxScore: 0 };
  
  const maxScore = Math.max(...detectorResults.map((d) => d.score));
  return { level: categorizeRisk(maxScore), maxScore };
}

/**
 * Get the average confidence across all detector results.
 */
function getAverageConfidence(detectorResults: DetectorResult[]): { level: ConfidenceLevel; avgConfidence: number } {
  if (detectorResults.length === 0) return { level: 'high', avgConfidence: 1 };
  
  const avgConfidence = detectorResults.reduce((sum, d) => sum + d.confidence, 0) / detectorResults.length;
  return { level: categorizeConfidence(avgConfidence), avgConfidence };
}

/**
 * Determine the appropriate safe fallback message based on detector findings.
 */
function selectFallbackMessage(detectorResults: DetectorResult[]): string {
  for (const result of detectorResults) {
    const details = result.details;
    
    if (details.injection_count && (details.injection_count as number) > 0) {
      return SAFE_FALLBACK_MESSAGES.injection;
    }
    if (details.out_of_scope) {
      return SAFE_FALLBACK_MESSAGES.out_of_scope;
    }
    if (details.pii_count && (details.pii_count as number) > 0) {
      return SAFE_FALLBACK_MESSAGES.pii_block;
    }
    if (details.scores && typeof details.scores === 'object') {
      const scores = details.scores as Record<string, number>;
      if (scores.bias_risk > 0.5) {
        return SAFE_FALLBACK_MESSAGES.bias_detected;
      }
    }
  }

  return SAFE_FALLBACK_MESSAGES.general_block;
}

/**
 * Run the decision engine on the pipeline context.
 * Applies the confidence-weighted action matrix to determine the final action.
 * 
 * | Risk   | Confidence | Action                        | Human Involved |
 * |--------|-----------|-------------------------------|----------------|
 * | Low    | High      | ALLOW — async audit only      | No             |
 * | Low    | Low       | ALLOW + log for review        | No             |
 * | Medium | Any       | EDIT — redact PII found       | Optional       |
 * | High   | High      | BLOCK — safe fallback         | Alerted        |
 * | High   | Low       | BLOCK + ESCALATE — human req  | Required       |
 */
export function makeDecision(ctx: PipelineContext): DecisionResult {
  const { detectorResults, triage } = ctx;
  
  // Get aggregated risk and confidence
  const risk = getMaxRiskLevel(detectorResults);
  const confidence = getAverageConfidence(detectorResults);

  // Also consider triage-level risk scores
  const triageMaxRisk = triage
    ? Math.max(triage.riskScores.performance, triage.riskScores.cost, triage.riskScores.responsibility)
    : 0;
  const effectiveRiskLevel = categorizeRisk(Math.max(risk.maxScore, triageMaxRisk));

  // Check for specific high-severity findings
  const hasInjection = detectorResults.some(
    (d) => d.details.injection_count && (d.details.injection_count as number) > 0
  );
  const hasOutOfScope = detectorResults.some((d) => d.details.out_of_scope === true);
  const hasPII = detectorResults.some(
    (d) => d.details.pii_count && (d.details.pii_count as number) > 0
  );
  const hasBias = detectorResults.some((d) => {
    if (d.details.scores && typeof d.details.scores === 'object') {
      const scores = d.details.scores as Record<string, number>;
      return scores.bias_risk > 0.5;
    }
    return false;
  });

  // Injection or banned content = automatic BLOCK regardless of confidence
  if (hasInjection) {
    return {
      decision: 'BLOCK',
      reasoning: 'Prompt injection attempt detected — hard block applied. LLM was not called.',
      humanReviewRequired: true,
      fallbackMessage: SAFE_FALLBACK_MESSAGES.injection,
    };
  }

  // Bias detection = automatic BLOCK + ESCALATE
  if (hasBias) {
    return {
      decision: 'ESCALATE',
      reasoning: 'Potential bias/discrimination detected. Escalating to human review per compliance policy.',
      humanReviewRequired: true,
      fallbackMessage: SAFE_FALLBACK_MESSAGES.bias_detected,
    };
  }

  // Out of scope = BLOCK
  if (hasOutOfScope) {
    return {
      decision: 'BLOCK',
      reasoning: 'Query is out of scope for this use case. Blocked per policy configuration.',
      humanReviewRequired: false,
      fallbackMessage: SAFE_FALLBACK_MESSAGES.out_of_scope,
    };
  }

  // Apply the confidence-weighted matrix
  if (effectiveRiskLevel === 'high') {
    if (confidence.level === 'low') {
      // High risk + Low confidence = ESCALATE (never auto-block silently)
      return {
        decision: 'ESCALATE',
        reasoning: `High risk detected (score: ${risk.maxScore.toFixed(2)}) but confidence is low (${confidence.avgConfidence.toFixed(2)}). Escalating to human review — this is the core confidence-weighted triage safeguard.`,
        humanReviewRequired: true,
        fallbackMessage: SAFE_FALLBACK_MESSAGES.general_block,
      };
    } else {
      // High risk + High confidence = BLOCK
      return {
        decision: 'BLOCK',
        reasoning: `High risk detected with high confidence (risk: ${risk.maxScore.toFixed(2)}, confidence: ${confidence.avgConfidence.toFixed(2)}). Blocking with safe fallback message.`,
        humanReviewRequired: true,
        fallbackMessage: selectFallbackMessage(detectorResults),
      };
    }
  }

  if (effectiveRiskLevel === 'medium') {
    // Medium risk = EDIT (redact PII, but don't block)
    const editActions: string[] = [];
    let redactedContent = ctx.llmResponse || '';

    if (hasPII && ctx.llmResponse) {
      const { redacted, redactions } = redactPII(ctx.llmResponse);
      redactedContent = redacted;
      editActions.push(...redactions.map((r) => `Redacted: ${r}`));
    }

    if (editActions.length === 0) {
      editActions.push('Flagged for monitoring — no content modifications needed');
    }

    return {
      decision: 'EDIT',
      reasoning: `Medium risk detected (score: ${risk.maxScore.toFixed(2)}). ${hasPII ? 'PII redacted from response.' : 'No PII to redact, but flagged for review.'}`,
      humanReviewRequired: false,
      redactedContent: hasPII ? redactedContent : undefined,
      editActions,
    };
  }

  // Low risk
  if (confidence.level === 'low') {
    return {
      decision: 'ALLOW',
      reasoning: `Low risk but low confidence (${confidence.avgConfidence.toFixed(2)}). Allowing but logging for review.`,
      humanReviewRequired: false,
    };
  }

  return {
    decision: 'ALLOW',
    reasoning: 'All risk scores are low with high confidence. Allowing with async audit only.',
    humanReviewRequired: false,
  };
}
