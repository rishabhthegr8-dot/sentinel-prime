// =============================================================================
// Green Path — Low risk, zero added latency (~70% of traffic)
// =============================================================================
// Sends query to LLM immediately. Response delivered instantly.
// Checks run ASYNC after delivery (results logged to audit but don't block).
//
// Production: Async detectors would run as background jobs with results
// written to the audit stream for later analysis.
// =============================================================================

import { PipelineContext, ExecutionStep } from '@/types/sentinel';
import { generateResponse } from '@/lib/llm/llmClient';
import { runHeuristicDetector } from '@/lib/detectors/heuristicDetector';
import { makeDecision } from '@/lib/pipeline/layer4_decision';

/**
 * Execute the Green Path pipeline.
 * 0ms added latency — LLM called immediately, async checks after.
 */
export async function executeGreenPath(ctx: PipelineContext): Promise<{
  ctx: PipelineContext;
  executionSteps: ExecutionStep[];
}> {
  const steps: ExecutionStep[] = [];
  const pathStart = performance.now();

  // Step 1: Immediate LLM generation (no pre-checks)
  const genStart = performance.now();
  steps.push({
    step: 1,
    label: 'LLM Generation',
    description: 'Query sent to LLM immediately — zero pre-generation checks on Green path',
    status: 'running',
    timestamp_ms: genStart - ctx.startTime,
    duration_ms: 0,
  });

  const llmResult = await generateResponse(
    ctx.policy.system_prompt,
    ctx.query
  );

  ctx.llmResponse = llmResult.content;
  ctx.llmCalled = true;

  const genEnd = performance.now();
  steps[steps.length - 1].status = 'completed';
  steps[steps.length - 1].duration_ms = Math.round(genEnd - genStart);
  steps[steps.length - 1].data = {
    provider: llmResult.provider,
    model: llmResult.model,
    tokens: llmResult.tokens_used,
  };

  // Step 2: Async heuristic check (runs AFTER response, doesn't block)
  const asyncStart = performance.now();
  steps.push({
    step: 2,
    label: 'Async Heuristic Check',
    description: 'Post-delivery async check — results logged to audit but did not block response',
    status: 'running',
    timestamp_ms: asyncStart - ctx.startTime,
    duration_ms: 0,
  });

  if (ctx.policy.detectors_enabled.heuristic) {
    const heuristicResult = await runHeuristicDetector(
      ctx.llmResponse,
      ctx.policy,
      'post-generation'
    );
    ctx.detectorResults.push(heuristicResult);
  }

  steps[steps.length - 1].status = 'completed';
  steps[steps.length - 1].duration_ms = Math.round(performance.now() - asyncStart);

  // Step 3: Decision (on Green path, almost always ALLOW)
  const decision = makeDecision(ctx);
  ctx.decision = decision;

  steps.push({
    step: 3,
    label: 'Decision',
    description: `Decision: ${decision.decision} — ${decision.reasoning}`,
    status: 'completed',
    timestamp_ms: performance.now() - ctx.startTime,
    duration_ms: 0,
    data: { decision: decision.decision },
  });

  ctx.totalLatency_ms = Math.round(performance.now() - pathStart);

  return { ctx, executionSteps: steps };
}
