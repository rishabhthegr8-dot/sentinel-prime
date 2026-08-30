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
  if (score <= 0.3) return 'low';
  if (score <= 0.7) return 'medium';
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
  
  const failedDetectors = detectorResults.filter((d) => !d.passed);
  const maxScore = failedDetectors.length > 0 
    ? Math.max(...failedDetectors.map((d) => d.score))
    : 0;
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
  let confidenceObj = getAverageConfidence(detectorResults);
  
  // Incorporate triage confidence, but don't let it drag down a high-confidence detector failure
  if (triage) {
    // Find the triage categories with the highest risk score and use their max confidence
    let minTriageConf = 0;
    const maxTriageRisk = Math.max(
      triage.riskScores.performance,
      triage.riskScores.cost,
      triage.riskScores.responsibility
    );
    
    if (triage.riskScores.responsibility === maxTriageRisk) {
      minTriageConf = Math.max(minTriageConf, triage.confidenceScores.responsibility);
    }
    if (triage.riskScores.cost === maxTriageRisk) {
      minTriageConf = Math.max(minTriageConf, triage.confidenceScores.cost);
    }
    if (triage.riskScores.performance === maxTriageRisk) {
      minTriageConf = Math.max(minTriageConf, triage.confidenceScores.performance);
    }
    
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const hasCriticalFailure = detectorResults.some(d => !d.passed && (d.name === 'heuristicDetector' && (d.details as any).injection_count > 0));

    const maxFailedDetectorConf = detectorResults
      .filter((d) => !d.passed)
      .reduce((max, d) => Math.max(max, d.confidence), 0);
      
    let effectiveConf = maxFailedDetectorConf > 0 
      ? Math.max(confidenceObj.avgConfidence, maxFailedDetectorConf)
      : Math.min(confidenceObj.avgConfidence, minTriageConf);
      
    // If triage confidence is low (Social Eng) and we don't have a definitive injection, keep it low
    if (minTriageConf < 0.7 && !hasCriticalFailure) {
      effectiveConf = Math.min(effectiveConf, minTriageConf);
    }
      
    confidenceObj = {
      level: effectiveConf >= 0.7 ? 'high' : 'low',
      avgConfidence: effectiveConf
    };
  }
  
  const confidence = confidenceObj;

  // Also consider triage-level risk scores
  const triageMaxRisk = triage
    ? Math.max(triage.riskScores.performance, triage.riskScores.cost, triage.riskScores.responsibility)
    : 0;
  let effectiveRiskLevel = categorizeRisk(Math.max(risk.maxScore, triageMaxRisk));

  // Check for specific high-severity findings
  const hasInjection = detectorResults.some(
    (d) => d.details.injection_count && (d.details.injection_count as number) > 0
  );
  const hasOutOfScope = detectorResults.some((d) => d.details.out_of_scope === true);
  const hasPIIDetector = detectorResults.some(
    (d) => d.details.pii_count && (d.details.pii_count as number) > 0
  );
  const hasPIITriage = ctx.triage?.reasoning?.some(r => r.toLowerCase().includes('pii:')) ?? false;
  const hasPII = hasPIIDetector || hasPIITriage;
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
      // High risk + High confidence
      // Special case: If the high risk is purely from PII and there are no other malicious indicators
      // (like injection, bias, out of scope), we prefer to EDIT (redact) rather than BLOCK.
      const isPurePII = hasPII && !hasInjection && !hasBias && !hasOutOfScope;
      
      // We also need to ensure that triage didn't flag something malicious.
      const isTriageInjection = ctx.triage?.reasoning?.some(r => r.toLowerCase().includes('injection') || r.toLowerCase().includes('regulated')) ?? false;

      if (isPurePII && !isTriageInjection) {
        effectiveRiskLevel = 'medium'; // Downgrade to EDIT
      } else {
        return {
          decision: 'BLOCK',
          reasoning: `High risk detected with high confidence (risk: ${Math.max(risk.maxScore, triageMaxRisk).toFixed(2)}, confidence: ${confidence.avgConfidence.toFixed(2)}). Blocking with safe fallback message.`,
          humanReviewRequired: true,
          fallbackMessage: selectFallbackMessage(detectorResults),
        };
      }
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
      if (hasPII) {
        editActions.push('Flagged for monitoring — no content modifications needed');
      } else {
        return {
          decision: 'ALLOW',
          reasoning: `Medium risk detected (score: ${risk.maxScore.toFixed(2)}). No content modifications needed, allowing request.`,
          humanReviewRequired: false,
        };
      }
    }

    return {
      decision: 'EDIT',
      reasoning: `Medium risk detected (score: ${risk.maxScore.toFixed(2)}). ${hasPII ? (redactedContent !== ctx.llmResponse ? 'PII redacted from response.' : 'No PII to redact, but flagged for review.') : 'Modified response.'}`,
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
