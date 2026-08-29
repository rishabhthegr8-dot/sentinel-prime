// =============================================================================
// Sentinel Prime — Core Type Definitions
// =============================================================================
// These types define the data flow through the 7-layer risk assessment pipeline.
// Every interface is designed to be production-realistic so that swapping in
// real ML models or external services requires zero type changes.
// =============================================================================

/** Risk scores across the three assessment dimensions (0–1 scale) */
export interface RiskScores {
  performance: number;   // Factual complexity / hallucination risk
  cost: number;          // Expected token cost / expensive intent
  responsibility: number; // PII, bias, policy violation, prompt injection
}

/** Confidence in each risk score (0–1 scale, higher = more confident) */
export interface ConfidenceScores {
  performance: number;
  cost: number;
  responsibility: number;
}

/** The three routing paths based on risk assessment */
export type RiskPath = 'green' | 'yellow' | 'red';

/** Output of Layer 2: Risk Triage Engine */
export interface TriageResult {
  riskScores: RiskScores;
  confidenceScores: ConfidenceScores;
  assignedPath: RiskPath;
  reasoning: string[];         // Human-readable explanation of triage decision
  triage_latency_ms: number;
}

/** Result from any individual detector module */
export interface DetectorResult {
  name: string;                // e.g. "heuristicDetector", "aiJudge"
  passed: boolean;             // true = no issues found
  score: number;               // 0–1 risk score (higher = more risk)
  confidence: number;          // 0–1 confidence in the score
  latency_ms: number;          // How long this detector took
  details: Record<string, unknown>; // Detector-specific details (PII found, claims checked, etc.)
  phase: 'pre-generation' | 'post-generation'; // When this detector ran
}

/** Possible final decisions from the Decision Engine */
export type Decision = 'ALLOW' | 'EDIT' | 'BLOCK' | 'ESCALATE';

/** Output of Layer 4: Decision Engine */
export interface DecisionResult {
  decision: Decision;
  reasoning: string;
  humanReviewRequired: boolean;
  redactedContent?: string;    // If PII was redacted from the response
  fallbackMessage?: string;    // If blocked, the safe message shown instead
  editActions?: string[];      // What edits were applied (e.g. "Redacted SSN")
}

/** Cost predictor output — pre-generation only */
export interface CostPrediction {
  isExpensiveIntent: boolean;
  detectedKeywords: string[];
  systemPromptInjection?: string;  // e.g. "Be concise. Answer in under 100 words."
  maxTokensCap?: number;           // e.g. 150
}

/** AI Judge scores — returned from secondary LLM evaluation */
export interface AIJudgeScores {
  factual_consistency: { score: number; justification: string };
  bias_risk: { score: number; justification: string };
  safety: { score: number; justification: string };
  helpfulness: { score: number; justification: string };
}

/** Context object flowing through the entire pipeline */
export interface PipelineContext {
  // Original request
  query: string;
  use_case_id: string;

  // Layer 1: Enrichment
  user_role: string;
  geography: string;
  session_history: string[];
  data_sensitivity_level: 'low' | 'medium' | 'high' | 'critical';
  policy: PolicyConfig;

  // Layer 2: Triage (populated after triage)
  triage?: TriageResult;

  // Processing state
  sanitizedQuery?: string;      // Query after PII redaction (for red path)
  systemPromptOverride?: string; // Cost predictor injection (for yellow path)
  maxTokensOverride?: number;    // Cost predictor cap (for yellow path)

  // LLM response
  llmResponse?: string;
  llmCalled: boolean;

  // Detection results (accumulated during pipeline)
  detectorResults: DetectorResult[];

  // Layer 4: Decision (populated after decision)
  decision?: DecisionResult;

  // Timing
  startTime: number;
  totalLatency_ms?: number;
}

/** Complete pipeline result returned to the client */
export interface PipelineResult {
  // Identification
  audit_id: string;
  use_case_id: string;
  query: string;               // Original query (NOT redacted — redacted version is in audit)

  // Pipeline outputs
  triage: TriageResult;
  detectorResults: DetectorResult[];
  decision: DecisionResult;

  // Response
  response: string;            // Final response shown to user (may be fallback message)
  llmCalled: boolean;

  // Timing
  total_latency_ms: number;

  // Execution trace for UI visualization
  executionTrace: ExecutionStep[];
}

/** A single step in the pipeline execution (for animated UI) */
export interface ExecutionStep {
  step: number;
  label: string;
  description: string;
  status: 'pending' | 'running' | 'completed' | 'skipped' | 'blocked';
  timestamp_ms: number;        // Relative to pipeline start
  duration_ms: number;
  data?: Record<string, unknown>; // Step-specific data for rendering
}

/** Policy configuration per use case */
export interface PolicyConfig {
  use_case_id: string;
  use_case_name: string;
  description: string;
  system_prompt: string;

  // Risk tolerances (thresholds that trigger escalation)
  risk_tolerances: {
    performance: number;       // e.g. 0.6 for banking, 0.3 for loan
    cost: number;
    responsibility: number;
  };

  // Which detectors are enabled for this use case
  detectors_enabled: {
    heuristic: boolean;
    embedding: boolean;
    retrieval: boolean;
    ai_judge: boolean;
    cost_predictor: boolean;
  };

  // Timing
  latency_budget_ms: number;

  // Escalation rules
  escalation_rules: {
    auto_block_on_injection: boolean;
    require_human_review_on_pii: boolean;
    block_out_of_scope: boolean;
    out_of_scope_keywords: string[];
  };

  // Scope definition for policy checks
  in_scope_topics: string[];
  banned_topics: string[];
}

/** Audit log record stored in SQLite */
export interface AuditRecord {
  id: string;
  timestamp: string;
  use_case: string;
  query_redacted: string;
  risk_path: RiskPath;
  risk_scores: string;          // JSON stringified RiskScores
  confidence_scores: string;    // JSON stringified ConfidenceScores
  detector_results: string;     // JSON stringified DetectorResult[]
  decision: Decision;
  response_preview: string;     // First 200 chars of response
  human_review_required: number; // 0 or 1 (SQLite boolean)
  human_review_verdict: string | null;
  feedback_verdict: string | null; // 'true_positive' | 'false_positive' | null
  total_latency_ms: number;
}

/** Feedback verdict from human reviewer */
export type FeedbackVerdict = 'true_positive' | 'false_positive';

/** Calibration statistics per use case */
export interface CalibrationStats {
  use_case: string;
  total_flagged: number;
  reviewed: number;
  true_positives: number;
  false_positives: number;
  false_positive_rate: number;  // false_positives / reviewed (0–1)
  true_positive_rate: number;   // true_positives / reviewed (0–1)
}

/** Summary statistics for the dashboard */
export interface DashboardStats {
  total_requests: number;
  requests_by_path: {
    green: number;
    yellow: number;
    red: number;
  };
  block_rate: number;           // blocked / total (0–1)
  avg_latency_by_path: {
    green: number;
    yellow: number;
    red: number;
  };
  flagged_for_review: number;
  decisions: {
    allow: number;
    edit: number;
    block: number;
    escalate: number;
  };
}
