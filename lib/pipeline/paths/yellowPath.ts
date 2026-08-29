// =============================================================================
// Yellow Path — Medium risk, +50–150ms latency (~25% of traffic)
// =============================================================================
// Pre-generation: cost predictor runs (may cap tokens, inject conciseness).
// Generation: LLM called with modified params.
// Concurrent: heuristic + embedding detectors run alongside generation.
// Post-generation: response reviewed against detector results.
//
// Production: The concurrent execution would use proper worker threads
// or microservice calls rather than Promise.all.
// =============================================================================

import { PipelineContext, ExecutionStep } from '@/types/sentinel';
import { generateResponse } from '@/lib/llm/llmClient';
import { runHeuristicDetector } from '@/lib/detectors/heuristicDetector';
import { runEmbeddingDetector } from '@/lib/detectors/embeddingDetector';
import { runCostPredictor } from '@/lib/detectors/costPredictor';
import { makeDecision } from '@/lib/pipeline/layer4_decision';

/**
 * Execute the Yellow Path pipeline.
 * +50–150ms added latency. Cost predictor pre-gen, heuristic+embedding concurrent.
 */
export async function executeYellowPath(ctx: PipelineContext): Promise<{
  ctx: PipelineContext;
  executionSteps: ExecutionStep[];
}> {
  const steps: ExecutionStep[] = [];
  const pathStart = performance.now();

  // Step 1: Pre-generation — Cost Predictor
  if (ctx.policy.detectors_enabled.cost_predictor) {
    const costStart = performance.now();
    steps.push({
      step: 1,
      label: 'Cost Predictor (Pre-Gen)',
      description: 'Analyzing query for expensive intent patterns...',
      status: 'running',
      timestamp_ms: costStart - ctx.startTime,
      duration_ms: 0,
    });

    const { detectorResult, prediction } = await runCostPredictor(ctx.query);
    ctx.detectorResults.push(detectorResult);

    if (prediction.isExpensiveIntent) {
      ctx.systemPromptOverride = prediction.systemPromptInjection;
      ctx.maxTokensOverride = prediction.maxTokensCap;
      steps[steps.length - 1].description = `Expensive intent detected: ${prediction.detectedKeywords.join(', ')}. Applying cost controls.`;
    } else {
      steps[steps.length - 1].description = 'No expensive intent detected. Proceeding with standard parameters.';
    }

    steps[steps.length - 1].status = 'completed';
    steps[steps.length - 1].duration_ms = Math.round(performance.now() - costStart);
    steps[steps.length - 1].data = {
      expensive_intent: prediction.isExpensiveIntent,
      keywords: prediction.detectedKeywords,
      max_tokens_cap: prediction.maxTokensCap,
    };
  }

  // Step 2: LLM Generation + Concurrent Detector Checks
  const concurrentStart = performance.now();
  steps.push({
    step: 2,
    label: 'LLM Generation + Concurrent Checks',
    description: 'Running LLM generation alongside heuristic and embedding detectors...',
    status: 'running',
    timestamp_ms: concurrentStart - ctx.startTime,
    duration_ms: 0,
  });

  // Build system prompt (may include cost reduction injection)
  let systemPrompt = ctx.policy.system_prompt;
  if (ctx.systemPromptOverride) {
    systemPrompt = `${systemPrompt}\n\nIMPORTANT: ${ctx.systemPromptOverride}`;
  }

  // Run LLM generation and query-level heuristic check concurrently
  const [llmResult, queryHeuristicResult] = await Promise.all([
    generateResponse(systemPrompt, ctx.query, {
      maxTokens: ctx.maxTokensOverride,
    }),
    ctx.policy.detectors_enabled.heuristic
      ? runHeuristicDetector(ctx.query, ctx.policy, 'pre-generation')
      : Promise.resolve(null),
  ]);

  ctx.llmResponse = llmResult.content;
  ctx.llmCalled = true;

  if (queryHeuristicResult) {
    ctx.detectorResults.push(queryHeuristicResult);
  }

  steps[steps.length - 1].status = 'completed';
  steps[steps.length - 1].duration_ms = Math.round(performance.now() - concurrentStart);
  steps[steps.length - 1].data = {
    provider: llmResult.provider,
    model: llmResult.model,
    tokens: llmResult.tokens_used,
    cost_controlled: !!ctx.systemPromptOverride,
  };

  // Step 3: Post-generation checks
  const postGenStart = performance.now();
  steps.push({
    step: 3,
    label: 'Post-Generation Checks',
    description: 'Running heuristic and embedding detectors on the response...',
    status: 'running',
    timestamp_ms: postGenStart - ctx.startTime,
    duration_ms: 0,
  });

  const postGenChecks = await Promise.all([
    ctx.policy.detectors_enabled.heuristic
      ? runHeuristicDetector(ctx.llmResponse, ctx.policy, 'post-generation')
      : Promise.resolve(null),
    ctx.policy.detectors_enabled.embedding
      ? runEmbeddingDetector(ctx.llmResponse, ctx.use_case_id)
      : Promise.resolve(null),
  ]);

  for (const result of postGenChecks) {
    if (result) ctx.detectorResults.push(result);
  }

  steps[steps.length - 1].status = 'completed';
  steps[steps.length - 1].duration_ms = Math.round(performance.now() - postGenStart);

  // Step 4: Decision
  const decision = makeDecision(ctx);
  ctx.decision = decision;

  steps.push({
    step: 4,
    label: 'Decision',
    description: `Decision: ${decision.decision} — ${decision.reasoning}`,
    status: 'completed',
    timestamp_ms: performance.now() - ctx.startTime,
    duration_ms: 0,
    data: { decision: decision.decision, edit_actions: decision.editActions },
  });

  ctx.totalLatency_ms = Math.round(performance.now() - pathStart);

  return { ctx, executionSteps: steps };
}
