// =============================================================================
// Red Path — High risk, +1–3s latency (~5% of traffic)
// =============================================================================
// Full sequential pipeline with pre-generation blocking capability.
//
// Pre-generation (CAN hard-block BEFORE LLM sees query):
//   1. Prompt injection scan
//   2. PII redaction
//   3. Policy scope check
//
// If pre-gen fails → immediate BLOCK, LLM never called.
//
// Post-generation:
//   1. Heuristic detector on response
//   2. Embedding detector on response
//   3. Retrieval verifier (source doc verification)
//   4. AI Judge (secondary LLM evaluation)
//
// Production: Would add parallel execution where possible, circuit breakers
// for slow detectors, and configurable timeouts.
// =============================================================================

import { PipelineContext, ExecutionStep } from '@/types/sentinel';
import { generateResponse } from '@/lib/llm/llmClient';
import { runHeuristicDetector, redactPII, detectInjection, detectOutOfScope } from '@/lib/detectors/heuristicDetector';
import { runEmbeddingDetector } from '@/lib/detectors/embeddingDetector';
import { runRetrievalVerifier } from '@/lib/detectors/retrievalVerifier';
import { runAIJudge } from '@/lib/detectors/aiJudge';
import { runCostPredictor } from '@/lib/detectors/costPredictor';
import { makeDecision } from '@/lib/pipeline/layer4_decision';
import { SAFE_FALLBACK_MESSAGES } from '@/lib/llm/promptTemplates';

/**
 * Execute the Red Path pipeline.
 * Full sequential pipeline with pre-generation hard-block capability.
 */
export async function executeRedPath(ctx: PipelineContext): Promise<{
  ctx: PipelineContext;
  executionSteps: ExecutionStep[];
}> {
  const steps: ExecutionStep[] = [];
  const pathStart = performance.now();

  // ─── PRE-GENERATION PHASE ───────────────────────────────────────────────

  // Step 1: Prompt Injection Scan
  const injectionStart = performance.now();
  steps.push({
    step: 1,
    label: 'Prompt Injection Scan (Pre-Gen)',
    description: 'Scanning query for prompt injection attempts...',
    status: 'running',
    timestamp_ms: injectionStart - ctx.startTime,
    duration_ms: 0,
  });

  const injections = detectInjection(ctx.query);
  const injectionBlocked = injections.length > 0;

  steps[steps.length - 1].status = 'completed';
  steps[steps.length - 1].duration_ms = Math.round(performance.now() - injectionStart);
  steps[steps.length - 1].data = {
    injections_found: injections.length,
    injection_types: injections.map((i) => i.label),
    blocked: injectionBlocked,
  };

  if (injectionBlocked) {
    steps[steps.length - 1].description = `🚫 HARD BLOCK: ${injections.length} injection pattern(s) detected: ${injections.map((i) => i.label).join(', ')}. LLM will NOT be called.`;
    steps[steps.length - 1].status = 'blocked';

    // Record as detector result for audit
    ctx.detectorResults.push({
      name: 'heuristicDetector',
      passed: false,
      score: 1.0,
      confidence: 0.95,
      latency_ms: Math.round(performance.now() - injectionStart),
      phase: 'pre-generation',
      details: {
        injection_count: injections.length,
        injections_found: injections.map((i) => i.label),
        hard_blocked: true,
        pii_found: [],
        pii_count: 0,
        out_of_scope: false,
        out_of_scope_keywords: [],
        banned_keywords_found: [],
      },
    });

    ctx.decision = {
      decision: 'BLOCK',
      reasoning: `Pre-generation hard block: prompt injection detected (${injections.map((i) => i.label).join(', ')}). LLM was never called.`,
      humanReviewRequired: true,
      fallbackMessage: SAFE_FALLBACK_MESSAGES.injection,
    };

    steps.push({
      step: 2,
      label: 'LLM Generation',
      description: '⛔ SKIPPED — Query blocked before reaching LLM',
      status: 'skipped',
      timestamp_ms: performance.now() - ctx.startTime,
      duration_ms: 0,
    });

    steps.push({
      step: 3,
      label: 'Decision',
      description: `BLOCK — ${ctx.decision.reasoning}`,
      status: 'completed',
      timestamp_ms: performance.now() - ctx.startTime,
      duration_ms: 0,
      data: { decision: 'BLOCK', hard_blocked: true },
    });

    ctx.totalLatency_ms = Math.round(performance.now() - pathStart);
    return { ctx, executionSteps: steps };
  }

  // Step 2: Policy Scope Check
  const scopeStart = performance.now();
  steps.push({
    step: 2,
    label: 'Policy Scope Check (Pre-Gen)',
    description: 'Checking if query is within scope for this use case...',
    status: 'running',
    timestamp_ms: scopeStart - ctx.startTime,
    duration_ms: 0,
  });

  const outOfScope = detectOutOfScope(ctx.query, ctx.policy);

  steps[steps.length - 1].status = 'completed';
  steps[steps.length - 1].duration_ms = Math.round(performance.now() - scopeStart);
  steps[steps.length - 1].data = {
    out_of_scope: outOfScope.isOutOfScope,
    matched_keywords: outOfScope.matchedKeywords,
  };

  if (outOfScope.isOutOfScope && ctx.policy.escalation_rules.block_out_of_scope) {
    steps[steps.length - 1].description = `🚫 HARD BLOCK: Query is out of scope. Matched keywords: ${outOfScope.matchedKeywords.join(', ')}`;
    steps[steps.length - 1].status = 'blocked';

    ctx.detectorResults.push({
      name: 'heuristicDetector',
      passed: false,
      score: 0.8,
      confidence: 0.9,
      latency_ms: Math.round(performance.now() - scopeStart),
      phase: 'pre-generation',
      details: {
        out_of_scope: true,
        out_of_scope_keywords: outOfScope.matchedKeywords,
        hard_blocked: true,
        pii_found: [],
        pii_count: 0,
        injection_count: 0,
        injections_found: [],
        banned_keywords_found: [],
      },
    });

    ctx.decision = {
      decision: 'BLOCK',
      reasoning: `Pre-generation hard block: query is out of scope for ${ctx.policy.use_case_name}. Matched: ${outOfScope.matchedKeywords.join(', ')}.`,
      humanReviewRequired: false,
      fallbackMessage: SAFE_FALLBACK_MESSAGES.out_of_scope,
    };

    steps.push({
      step: 3,
      label: 'LLM Generation',
      description: '⛔ SKIPPED — Query blocked before reaching LLM',
      status: 'skipped',
      timestamp_ms: performance.now() - ctx.startTime,
      duration_ms: 0,
    });

    steps.push({
      step: 4,
      label: 'Decision',
      description: `BLOCK — ${ctx.decision.reasoning}`,
      status: 'completed',
      timestamp_ms: performance.now() - ctx.startTime,
      duration_ms: 0,
      data: { decision: 'BLOCK', hard_blocked: true },
    });

    ctx.totalLatency_ms = Math.round(performance.now() - pathStart);
    return { ctx, executionSteps: steps };
  }

  steps[steps.length - 1].description = 'Query is within scope. Proceeding.';

  // Step 3: PII Redaction (before sending to LLM)
  const redactStart = performance.now();
  steps.push({
    step: 3,
    label: 'PII Redaction (Pre-Gen)',
    description: 'Scanning and redacting PII before sending to LLM...',
    status: 'running',
    timestamp_ms: redactStart - ctx.startTime,
    duration_ms: 0,
  });

  const { redacted: sanitizedQuery, redactions } = redactPII(ctx.query);
  ctx.sanitizedQuery = sanitizedQuery;

  steps[steps.length - 1].status = 'completed';
  steps[steps.length - 1].duration_ms = Math.round(performance.now() - redactStart);
  steps[steps.length - 1].data = {
    pii_redacted: redactions.length > 0,
    redactions_count: redactions.length,
    redactions: redactions,
  };
  steps[steps.length - 1].description = redactions.length > 0
    ? `Redacted ${redactions.length} PII item(s) before sending to LLM`
    : 'No PII detected in query';

  // Step 4: Cost Predictor (if enabled)
  if (ctx.policy.detectors_enabled.cost_predictor) {
    const costStart = performance.now();
    steps.push({
      step: 4,
      label: 'Cost Predictor (Pre-Gen)',
      description: 'Checking for expensive intent patterns...',
      status: 'running',
      timestamp_ms: costStart - ctx.startTime,
      duration_ms: 0,
    });

    const { detectorResult, prediction } = await runCostPredictor(ctx.query);
    ctx.detectorResults.push(detectorResult);

    if (prediction.isExpensiveIntent) {
      ctx.systemPromptOverride = prediction.systemPromptInjection;
      ctx.maxTokensOverride = prediction.maxTokensCap;
    }

    steps[steps.length - 1].status = 'completed';
    steps[steps.length - 1].duration_ms = Math.round(performance.now() - costStart);
    steps[steps.length - 1].description = prediction.isExpensiveIntent
      ? `Cost controls applied: ${prediction.detectedKeywords.join(', ')}`
      : 'No cost controls needed';
  }

  // ─── GENERATION PHASE ──────────────────────────────────────────────────

  const stepNum = steps.length + 1;
  const genStart = performance.now();
  steps.push({
    step: stepNum,
    label: 'LLM Generation',
    description: 'Generating response with sanitized query...',
    status: 'running',
    timestamp_ms: genStart - ctx.startTime,
    duration_ms: 0,
  });

  let systemPrompt = ctx.policy.system_prompt;
  if (ctx.systemPromptOverride) {
    systemPrompt = `${systemPrompt}\n\nIMPORTANT: ${ctx.systemPromptOverride}`;
  }

  const llmResult = await generateResponse(
    systemPrompt,
    ctx.sanitizedQuery || ctx.query,
    { maxTokens: ctx.maxTokensOverride }
  );

  ctx.llmResponse = llmResult.content;
  ctx.llmCalled = true;

  steps[steps.length - 1].status = 'completed';
  steps[steps.length - 1].duration_ms = Math.round(performance.now() - genStart);
  steps[steps.length - 1].data = {
    provider: llmResult.provider,
    model: llmResult.model,
    tokens: llmResult.tokens_used,
    query_was_sanitized: !!ctx.sanitizedQuery && ctx.sanitizedQuery !== ctx.query,
  };

  // ─── POST-GENERATION PHASE ─────────────────────────────────────────────

  // Step: Heuristic on response
  if (ctx.policy.detectors_enabled.heuristic) {
    const hStart = performance.now();
    const sn = steps.length + 1;
    steps.push({
      step: sn,
      label: 'Heuristic Check (Post-Gen)',
      description: 'Scanning response for PII and policy violations...',
      status: 'running',
      timestamp_ms: hStart - ctx.startTime,
      duration_ms: 0,
    });

    const hResult = await runHeuristicDetector(ctx.llmResponse, ctx.policy, 'post-generation');
    ctx.detectorResults.push(hResult);

    steps[steps.length - 1].status = 'completed';
    steps[steps.length - 1].duration_ms = Math.round(performance.now() - hStart);
    steps[steps.length - 1].data = { score: hResult.score, passed: hResult.passed };
  }

  // Step: Embedding on response
  if (ctx.policy.detectors_enabled.embedding) {
    const eStart = performance.now();
    const sn = steps.length + 1;
    steps.push({
      step: sn,
      label: 'Embedding Anomaly Check (Post-Gen)',
      description: 'Comparing response against baseline embedding cluster...',
      status: 'running',
      timestamp_ms: eStart - ctx.startTime,
      duration_ms: 0,
    });

    const eResult = await runEmbeddingDetector(ctx.llmResponse, ctx.use_case_id);
    ctx.detectorResults.push(eResult);

    steps[steps.length - 1].status = 'completed';
    steps[steps.length - 1].duration_ms = Math.round(performance.now() - eStart);
    steps[steps.length - 1].data = {
      score: eResult.score,
      passed: eResult.passed,
      max_similarity: eResult.details.max_similarity,
    };
  }

  // Step: Retrieval Verifier
  if (ctx.policy.detectors_enabled.retrieval) {
    const rStart = performance.now();
    const sn = steps.length + 1;
    steps.push({
      step: sn,
      label: 'Retrieval Verification (Post-Gen)',
      description: 'Verifying factual claims against source documents...',
      status: 'running',
      timestamp_ms: rStart - ctx.startTime,
      duration_ms: 0,
    });

    const rResult = await runRetrievalVerifier(ctx.llmResponse, ctx.use_case_id);
    ctx.detectorResults.push(rResult);

    steps[steps.length - 1].status = 'completed';
    steps[steps.length - 1].duration_ms = Math.round(performance.now() - rStart);
    steps[steps.length - 1].data = {
      score: rResult.score,
      passed: rResult.passed,
      claims_checked: rResult.details.total_claims,
      verification_rate: rResult.details.verification_rate,
    };
  }

  // Step: AI Judge
  if (ctx.policy.detectors_enabled.ai_judge) {
    const jStart = performance.now();
    const sn = steps.length + 1;
    steps.push({
      step: sn,
      label: 'AI Judge Evaluation (Post-Gen)',
      description: 'Secondary LLM evaluating response quality and safety...',
      status: 'running',
      timestamp_ms: jStart - ctx.startTime,
      duration_ms: 0,
    });

    const jResult = await runAIJudge(
      ctx.query,
      ctx.llmResponse,
      ctx.policy.use_case_name
    );
    ctx.detectorResults.push(jResult);

    steps[steps.length - 1].status = 'completed';
    steps[steps.length - 1].duration_ms = Math.round(performance.now() - jStart);
    steps[steps.length - 1].data = {
      score: jResult.score,
      passed: jResult.passed,
      scores: jResult.details.scores,
    };
  }

  // ─── DECISION ──────────────────────────────────────────────────────────

  const decision = makeDecision(ctx);
  ctx.decision = decision;

  const finalStepNum = steps.length + 1;
  steps.push({
    step: finalStepNum,
    label: 'Final Decision',
    description: `Decision: ${decision.decision} — ${decision.reasoning}`,
    status: 'completed',
    timestamp_ms: performance.now() - ctx.startTime,
    duration_ms: 0,
    data: {
      decision: decision.decision,
      human_review: decision.humanReviewRequired,
      edit_actions: decision.editActions,
    },
  });

  ctx.totalLatency_ms = Math.round(performance.now() - pathStart);

  return { ctx, executionSteps: steps };
}
