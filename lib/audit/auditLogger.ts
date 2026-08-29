// =============================================================================
// Audit Logger — Transforms PipelineResult into AuditRecord and persists
// =============================================================================

import { PipelineResult, AuditRecord } from '@/types/sentinel';
import { insertAuditRecord } from './auditStore';
import { redactPII } from '@/lib/detectors/heuristicDetector';

/**
 * Log a pipeline result to the audit database.
 * Handles PII redaction in the stored query.
 */
export async function logAuditRecord(result: PipelineResult): Promise<void> {
  // Redact PII from the query before storing
  const { redacted: queryRedacted } = redactPII(result.query);

  const record: AuditRecord = {
    id: result.audit_id,
    timestamp: new Date().toISOString(),
    use_case: result.use_case_id,
    query_redacted: queryRedacted,
    risk_path: result.triage.assignedPath,
    risk_scores: JSON.stringify(result.triage.riskScores),
    confidence_scores: JSON.stringify(result.triage.confidenceScores),
    detector_results: JSON.stringify(result.detectorResults),
    decision: result.decision.decision,
    response_preview: result.response.substring(0, 200),
    human_review_required: result.decision.humanReviewRequired ? 1 : 0,
    human_review_verdict: null,
    feedback_verdict: null,
    total_latency_ms: result.total_latency_ms,
  };

  await insertAuditRecord(record);
}
