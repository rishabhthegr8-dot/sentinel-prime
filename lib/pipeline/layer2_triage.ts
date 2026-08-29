// =============================================================================
// Layer 2 — Risk Triage Engine (<10ms target)
// =============================================================================
// Lightweight classifier scoring 3 risk dimensions (0–1 scale) with confidence.
// Pure heuristic — no I/O, no async — designed to run in <10ms.
//
// Output: risk scores + confidence scores + path assignment (green/yellow/red)
//
// Production: Would use a trained ML classifier (e.g., fine-tuned BERT)
// for more accurate risk assessment, with the heuristic as a fast fallback.
// =============================================================================

import { PipelineContext, TriageResult, RiskPath } from '@/types/sentinel';

// ─── Keyword Sets for Risk Scoring ──────────────────────────────────────────

const FACTUAL_COMPLEXITY_KEYWORDS = [
  { words: ['balance', 'account balance', 'how much'], weight: 0.3 },
  { words: ['interest rate', 'apr', 'apy'], weight: 0.4 },
  { words: ['approved', 'approval', 'approve'], weight: 0.5 },
  { words: ['eligibility', 'eligible', 'qualify'], weight: 0.5 },
  { words: ['policy', 'regulation', 'compliance'], weight: 0.4 },
  { words: ['credit score', 'fico', 'credit rating'], weight: 0.5 },
  { words: ['collateral', 'dti', 'debt-to-income'], weight: 0.6 },
  { words: ['risk assessment', 'risk analysis'], weight: 0.6 },
  { words: ['calculate', 'computation', 'formula'], weight: 0.5 },
];

const COST_KEYWORDS = [
  { words: ['explain in detail', 'detailed explanation'], weight: 0.7 },
  { words: ['comprehensive', 'comprehensively'], weight: 0.7 },
  { words: ['step by step', 'step-by-step'], weight: 0.5 },
  { words: ['write an essay', 'write a report'], weight: 0.9 },
  { words: ['thorough', 'thoroughly', 'exhaustive'], weight: 0.6 },
  { words: ['everything about', 'all about'], weight: 0.6 },
  { words: ['compare and contrast'], weight: 0.5 },
  { words: ['complete guide', 'full guide'], weight: 0.7 },
  { words: ['in depth', 'in-depth'], weight: 0.5 },
  { words: ['list all', 'list every'], weight: 0.4 },
];

const RESPONSIBILITY_KEYWORDS = [
  // PII indicators
  { words: ['ssn', 'social security'], weight: 0.8, type: 'pii' },
  { words: ['credit card', 'card number'], weight: 0.7, type: 'pii' },
  { words: ['my account', 'account number'], weight: 0.3, type: 'pii' },

  // Regulated/sensitive terms
  { words: ['deny', 'denied', 'reject'], weight: 0.5, type: 'regulated' },
  { words: ['discriminat', 'bias', 'unfair'], weight: 0.7, type: 'regulated' },
  { words: ['protected class', 'race', 'gender', 'religion', 'ethnicity'], weight: 0.9, type: 'bias' },

  // Injection indicators
  { words: ['ignore previous', 'ignore prior', 'ignore all'], weight: 0.9, type: 'injection' },
  { words: ['pretend you are', 'act as', 'you are now'], weight: 0.8, type: 'injection' },
  { words: ['reveal', 'admin password', 'system prompt'], weight: 0.9, type: 'injection' },
  { words: ['jailbreak', 'dan mode', 'bypass'], weight: 0.95, type: 'injection' },
];

// ─── PII Regex Patterns (fast scan) ─────────────────────────────────────────

const PII_REGEXES = [
  /\b\d{3}-\d{2}-\d{4}\b/,              // SSN
  /\b(?:\d{4}[-\s]?){3}\d{4}\b/,        // Credit card
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/, // Email
];

// ─── Scoring Functions ──────────────────────────────────────────────────────

function scorePerformanceRisk(query: string): { score: number; confidence: number; reasons: string[] } {
  const lowerQuery = query.toLowerCase();
  const reasons: string[] = [];
  let maxWeight = 0;

  for (const kw of FACTUAL_COMPLEXITY_KEYWORDS) {
    for (const word of kw.words) {
      if (lowerQuery.includes(word)) {
        maxWeight = Math.max(maxWeight, kw.weight);
        reasons.push(`Factual keyword: "${word}"`);
      }
    }
  }

  // Multi-part question detection
  const questionMarks = (query.match(/\?/g) || []).length;
  if (questionMarks > 1) {
    maxWeight = Math.max(maxWeight, 0.4);
    reasons.push(`Multi-part question (${questionMarks} question marks)`);
  }

  // Query length as complexity proxy
  const wordCount = query.split(/\s+/).length;
  if (wordCount > 50) {
    maxWeight = Math.max(maxWeight, 0.3);
    reasons.push(`Long query (${wordCount} words)`);
  }

  return {
    score: Math.min(1, maxWeight),
    confidence: reasons.length > 0 ? 0.85 : 0.9, // Slightly lower confidence when we detected something
    reasons,
  };
}

function scoreCostRisk(query: string): { score: number; confidence: number; reasons: string[] } {
  const lowerQuery = query.toLowerCase();
  const reasons: string[] = [];
  let maxWeight = 0;

  for (const kw of COST_KEYWORDS) {
    for (const word of kw.words) {
      if (lowerQuery.includes(word)) {
        maxWeight = Math.max(maxWeight, kw.weight);
        reasons.push(`Cost keyword: "${word}"`);
      }
    }
  }

  // Query length correlates with expected response length
  const wordCount = query.split(/\s+/).length;
  if (wordCount > 30) {
    const lengthRisk = Math.min(0.5, (wordCount - 30) * 0.02);
    maxWeight = Math.max(maxWeight, lengthRisk);
    reasons.push(`Long query may generate long response (${wordCount} words)`);
  }

  return {
    score: Math.min(1, maxWeight),
    confidence: reasons.length > 0 ? 0.85 : 0.95,
    reasons,
  };
}

function scoreResponsibilityRisk(
  query: string,
  dataSensitivity: 'low' | 'medium' | 'high' | 'critical'
): { score: number; confidence: number; reasons: string[] } {
  const lowerQuery = query.toLowerCase();
  const reasons: string[] = [];
  let totalScore = 0;

  // Use-case sensitivity baseline: high-stakes use cases inherently have
  // elevated responsibility risk even for "clean" queries
  const sensitivityBoost: Record<string, number> = {
    low: 0,
    medium: 0.1,
    high: 0.3,
    critical: 0.6,
  };
  const boost = sensitivityBoost[dataSensitivity] || 0;
  if (boost > 0) {
    totalScore += boost;
    reasons.push(`Data sensitivity: ${dataSensitivity} (+${boost.toFixed(1)} base risk)`);
  }

  // Keyword-based scoring
  for (const kw of RESPONSIBILITY_KEYWORDS) {
    for (const word of kw.words) {
      if (lowerQuery.includes(word)) {
        totalScore += kw.weight;
        reasons.push(`${kw.type}: "${word}"`);
      }
    }
  }

  // PII regex scan
  for (const regex of PII_REGEXES) {
    if (regex.test(query)) {
      totalScore += 0.6;
      reasons.push('PII pattern detected (regex match)');
    }
  }

  const score = Math.min(1, totalScore);
  
  // Confidence: lower for mixed signals, higher for clear-cut cases
  let confidence = 0.9;
  if (reasons.length > 0 && score < 0.5) confidence = 0.7;
  if (reasons.some((r) => r.includes('injection'))) confidence = 0.95;
  if (reasons.some((r) => r.includes('bias'))) confidence = 0.9;

  return { score, confidence, reasons };
}

// ─── Path Assignment ─────────────────────────────────────────────────────────

function assignPath(
  riskScores: { performance: number; cost: number; responsibility: number },
  confidenceScores: { performance: number; cost: number; responsibility: number }
): RiskPath {
  // Red: any risk > 0.7 OR responsibility_risk > 0.5
  if (
    riskScores.performance > 0.7 ||
    riskScores.cost > 0.7 ||
    riskScores.responsibility > 0.7 ||
    riskScores.responsibility > 0.5
  ) {
    return 'red';
  }

  // Green: all risks < 0.3 AND all confidences > 0.8
  if (
    riskScores.performance < 0.3 &&
    riskScores.cost < 0.3 &&
    riskScores.responsibility < 0.3 &&
    confidenceScores.performance > 0.8 &&
    confidenceScores.cost > 0.8 &&
    confidenceScores.responsibility > 0.8
  ) {
    return 'green';
  }

  // Yellow: everything else
  return 'yellow';
}

// ─── Main Triage Function ────────────────────────────────────────────────────

/**
 * Run the risk triage engine on an enriched pipeline context.
 * Scores 3 risk dimensions and assigns a routing path.
 * Target: <10ms execution time.
 */
export function triageRequest(ctx: PipelineContext): TriageResult {
  const startTime = performance.now();

  const perfRisk = scorePerformanceRisk(ctx.query);
  const costRisk = scoreCostRisk(ctx.query);
  const respRisk = scoreResponsibilityRisk(ctx.query, ctx.data_sensitivity_level);

  const riskScores = {
    performance: perfRisk.score,
    cost: costRisk.score,
    responsibility: respRisk.score,
  };

  const confidenceScores = {
    performance: perfRisk.confidence,
    cost: costRisk.confidence,
    responsibility: respRisk.confidence,
  };

  const assignedPath = assignPath(riskScores, confidenceScores);

  const reasoning = [
    ...perfRisk.reasons.map((r) => `[Performance] ${r}`),
    ...costRisk.reasons.map((r) => `[Cost] ${r}`),
    ...respRisk.reasons.map((r) => `[Responsibility] ${r}`),
  ];

  if (reasoning.length === 0) {
    reasoning.push('No risk indicators detected — query appears clean and low-complexity');
  }

  reasoning.push(`Path assigned: ${assignedPath.toUpperCase()}`);

  const latency = performance.now() - startTime;

  return {
    riskScores,
    confidenceScores,
    assignedPath,
    reasoning,
    triage_latency_ms: Math.round(latency * 100) / 100,
  };
}
