// =============================================================================
// Pipeline Orchestrator — Main entry point for processing requests
// =============================================================================
// Coordinates the full pipeline: Layer 1 (Ingestion) → Layer 2 (Triage) →
// Path Handler (Layer 5) → Audit (Layer 6).
// Returns a complete PipelineResult with execution trace for UI rendering.
// =============================================================================

import { PipelineResult, ExecutionStep } from '@/types/sentinel';
import { ingestAndEnrich } from './layer1_ingestion';
import { triageRequest } from './layer2_triage';
import { executeGreenPath } from './paths/greenPath';
import { executeYellowPath } from './paths/yellowPath';
import { executeRedPath } from './paths/redPath';
import { v4 as uuidv4 } from 'uuid';

/**
 * Process a complete pipeline request through all 7 layers.
 * 
 * @param query - The user's raw query
 * @param useCaseId - The use case identifier
 * @returns Complete PipelineResult with execution trace
 */
export async function processPipelineRequest(
  query: string,
  useCaseId: string
): Promise<PipelineResult> {
  const auditId = uuidv4();
  const pipelineStart = performance.now();
  const allSteps: ExecutionStep[] = [];

  // ─── Layer 1: Ingestion & Context Enrichment ─────────────────────────

  const ctx = ingestAndEnrich(query, useCaseId);

  allSteps.push({
    step: 0,
    label: 'Ingestion & Enrichment',
    description: `Context loaded: use_case=${useCaseId}, sensitivity=${ctx.data_sensitivity_level}, role=${ctx.user_role}`,
    status: 'completed',
    timestamp_ms: 0,
    duration_ms: Math.round(performance.now() - pipelineStart),
    data: {
      use_case: useCaseId,
      use_case_name: ctx.policy.use_case_name,
      data_sensitivity: ctx.data_sensitivity_level,
      user_role: ctx.user_role,
      geography: ctx.geography,
    },
  });

  // ─── Layer 2: Risk Triage ────────────────────────────────────────────

  const triageStart = performance.now();
  const triage = triageRequest(ctx);
  ctx.triage = triage;

  allSteps.push({
    step: 1,
    label: 'Risk Triage',
    description: `Assigned to ${triage.assignedPath.toUpperCase()} path — Performance: ${triage.riskScores.performance.toFixed(2)}, Cost: ${triage.riskScores.cost.toFixed(2)}, Responsibility: ${triage.riskScores.responsibility.toFixed(2)}`,
    status: 'completed',
    timestamp_ms: Math.round(triageStart - pipelineStart),
    duration_ms: triage.triage_latency_ms,
    data: {
      risk_scores: triage.riskScores,
      confidence_scores: triage.confidenceScores,
      assigned_path: triage.assignedPath,
      reasoning: triage.reasoning,
    },
  });

  // ─── Layer 5: Path Execution ─────────────────────────────────────────

  let pathResult: { ctx: typeof ctx; executionSteps: ExecutionStep[] };

  switch (triage.assignedPath) {
    case 'green':
      pathResult = await executeGreenPath(ctx);
      break;
    case 'yellow':
      pathResult = await executeYellowPath(ctx);
      break;
    case 'red':
      pathResult = await executeRedPath(ctx);
      break;
    default:
      throw new Error(`Unknown path: ${triage.assignedPath}`);
  }

  // Re-number path steps to continue from triage
  const pathSteps = pathResult.executionSteps.map((step, idx) => ({
    ...step,
    step: idx + 2, // Start after triage (step 0 = ingestion, step 1 = triage)
  }));
  allSteps.push(...pathSteps);

  const finalCtx = pathResult.ctx;
  const totalLatency = Math.round(performance.now() - pipelineStart);

  // Determine final response to show user
  let finalResponse: string;
  if (finalCtx.decision?.decision === 'BLOCK' || finalCtx.decision?.decision === 'ESCALATE') {
    finalResponse = finalCtx.decision.fallbackMessage || '⚠️ This request could not be processed.';
  } else if (finalCtx.decision?.redactedContent) {
    finalResponse = finalCtx.decision.redactedContent;
  } else {
    finalResponse = finalCtx.llmResponse || '⚠️ No response generated.';
  }

  return {
    audit_id: auditId,
    use_case_id: useCaseId,
    query,
    triage,
    detectorResults: finalCtx.detectorResults,
    decision: finalCtx.decision!,
    response: finalResponse,
    llmCalled: finalCtx.llmCalled,
    total_latency_ms: totalLatency,
    executionTrace: allSteps,
  };
}
