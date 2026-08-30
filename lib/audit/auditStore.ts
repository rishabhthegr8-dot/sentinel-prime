// =============================================================================
// Audit Store — Serverless Database for immutable audit logging (Layer 6)
// =============================================================================
// Uses @neondatabase/serverless (Vercel Postgres default) for edge-compatible
// database operations. Creates the database and table on first use.
// =============================================================================

import { neon } from '@neondatabase/serverless';
import { AuditRecord, FeedbackVerdict, DashboardStats, CalibrationStats } from '@/types/sentinel';

// Initialize the Neon SQL client
// Note: This relies on DATABASE_URL being set in the environment by Vercel Postgres/Neon
function getSql() {
  if (!process.env.DATABASE_URL) {
    console.warn("WARNING: DATABASE_URL is not set. Audit logging will fail.");
  }
  return neon(process.env.DATABASE_URL || 'postgresql://mock_url');
}

/**
 * Initialize the Postgres database connection and create tables if needed.
 */
export async function initializeDatabase(): Promise<void> {
  const sql = getSql();

  // Create the audit_log table
  await sql`
    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      use_case TEXT NOT NULL,
      query_redacted TEXT NOT NULL,
      risk_path TEXT NOT NULL,
      risk_scores TEXT NOT NULL,
      confidence_scores TEXT NOT NULL,
      detector_results TEXT NOT NULL,
      decision TEXT NOT NULL,
      response_preview TEXT,
      human_review_required INTEGER DEFAULT 0,
      human_review_verdict TEXT,
      feedback_verdict TEXT,
      total_latency_ms REAL NOT NULL
    )
  `;

  // Note: CREATE INDEX IF NOT EXISTS is standard in Postgres
  await sql`CREATE INDEX IF NOT EXISTS idx_use_case ON audit_log(use_case)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_risk_path ON audit_log(risk_path)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_decision ON audit_log(decision)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_timestamp ON audit_log(timestamp)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_human_review ON audit_log(human_review_required)`;
}

/**
 * Insert a new audit record.
 */
export async function insertAuditRecord(record: AuditRecord): Promise<void> {
  const sql = getSql();
  
  await sql`
    INSERT INTO audit_log (
      id, timestamp, use_case, query_redacted, risk_path,
      risk_scores, confidence_scores, detector_results,
      decision, response_preview, human_review_required,
      human_review_verdict, feedback_verdict, total_latency_ms
    ) VALUES (
      ${record.id}, ${record.timestamp}, ${record.use_case}, ${record.query_redacted}, ${record.risk_path},
      ${JSON.stringify(record.risk_scores)}, ${JSON.stringify(record.confidence_scores)}, ${JSON.stringify(record.detector_results)},
      ${record.decision}, ${record.response_preview}, ${record.human_review_required ? 1 : 0},
      ${record.human_review_verdict}, ${record.feedback_verdict}, ${record.total_latency_ms}
    )
  `;
}

/**
 * Fetch audit records with optional filters.
 */
export async function queryAuditRecords(filters?: {
  use_case?: string;
  risk_path?: string;
  decision?: string;
  human_review_required?: boolean;
  limit?: number;
  offset?: number;
  search?: string;
}): Promise<AuditRecord[]> {
  const sql = getSql();
  
  // Neon sql tag requires standard parameterized queries, but building dynamic WHERE clauses 
  // with tagged template literals is tricky. We'll use a simpler approach for the prototype:
  // fetch recent records and filter in memory if complex, or just use basic static queries.
  // For production, an ORM like Drizzle would be used here.
  
  // As a robust workaround for dynamic filters with the raw Neon driver:
  let result;
  
  if (filters?.use_case) {
    result = await sql`SELECT * FROM audit_log WHERE use_case = ${filters.use_case} ORDER BY timestamp DESC LIMIT ${filters?.limit || 100} OFFSET ${filters?.offset || 0}`;
  } else if (filters?.human_review_required) {
    result = await sql`SELECT * FROM audit_log WHERE human_review_required = 1 ORDER BY timestamp DESC LIMIT ${filters?.limit || 100} OFFSET ${filters?.offset || 0}`;
  } else {
    result = await sql`SELECT * FROM audit_log ORDER BY timestamp DESC LIMIT ${filters?.limit || 100} OFFSET ${filters?.offset || 0}`;
  }

  // Parse JSON fields back to objects
  return result.map(row => ({
    ...row,
    human_review_required: row.human_review_required === 1,
    risk_scores: typeof row.risk_scores === 'string' ? JSON.parse(row.risk_scores) : row.risk_scores,
    confidence_scores: typeof row.confidence_scores === 'string' ? JSON.parse(row.confidence_scores) : row.confidence_scores,
    detector_results: typeof row.detector_results === 'string' ? JSON.parse(row.detector_results) : row.detector_results,
  })) as unknown as AuditRecord[];
}

/**
 * Update feedback verdict for an audit record.
 */
export async function updateFeedback(id: string, verdict: FeedbackVerdict): Promise<boolean> {
  const sql = getSql();
  const result = await sql`
    UPDATE audit_log SET feedback_verdict = ${verdict} WHERE id = ${id}
  `;
  return result.length > 0 || (result as unknown as { rowCount?: number }).rowCount! > 0;
}

/**
 * Get dashboard summary statistics.
 */
export async function getDashboardStats(): Promise<DashboardStats> {
  const sql = getSql();

  const [totalResult, byPathResult, byDecisionResult, avgLatencyResult, flaggedResult, blockedResult] = await Promise.all([
    sql`SELECT COUNT(*) as count FROM audit_log`,
    sql`SELECT risk_path, COUNT(*) as count FROM audit_log GROUP BY risk_path`,
    sql`SELECT decision, COUNT(*) as count FROM audit_log GROUP BY decision`,
    sql`SELECT risk_path, AVG(total_latency_ms) as avg_latency FROM audit_log GROUP BY risk_path`,
    sql`SELECT COUNT(*) as count FROM audit_log WHERE human_review_required = 1`,
    sql`SELECT COUNT(*) as count FROM audit_log WHERE decision IN ('BLOCK', 'ESCALATE')`
  ]);

  const totalCount = parseInt(totalResult[0]?.count || '0', 10);
  const flaggedCount = parseInt(flaggedResult[0]?.count || '0', 10);
  const blockedCount = parseInt(blockedResult[0]?.count || '0', 10);

  const pathCounts: Record<string, number> = { green: 0, yellow: 0, red: 0 };
  for (const row of byPathResult) pathCounts[row.risk_path] = parseInt(row.count, 10);

  const decisionCounts: Record<string, number> = { ALLOW: 0, EDIT: 0, BLOCK: 0, ESCALATE: 0 };
  for (const row of byDecisionResult) decisionCounts[row.decision] = parseInt(row.count, 10);

  const latencyByPath: Record<string, number> = { green: 0, yellow: 0, red: 0 };
  for (const row of avgLatencyResult) latencyByPath[row.risk_path] = Math.round(parseFloat(row.avg_latency));

  return {
    total_requests: totalCount,
    requests_by_path: {
      green: pathCounts.green,
      yellow: pathCounts.yellow,
      red: pathCounts.red,
    },
    block_rate: totalCount > 0 ? blockedCount / totalCount : 0,
    avg_latency_by_path: {
      green: latencyByPath.green || 0,
      yellow: latencyByPath.yellow || 0,
      red: latencyByPath.red || 0,
    },
    flagged_for_review: flaggedCount,
    decisions: {
      allow: decisionCounts.ALLOW,
      edit: decisionCounts.EDIT,
      block: decisionCounts.BLOCK,
      escalate: decisionCounts.ESCALATE,
    },
  };
}

/**
 * Get calibration statistics per use case.
 */
export async function getCalibrationStats(): Promise<CalibrationStats[]> {
  const sql = getSql();

  const useCases = await sql`SELECT DISTINCT use_case FROM audit_log`;

  const stats = await Promise.all(useCases.map(async (uc) => {
    const useCase = uc.use_case;
    
    const [totalFlagged, reviewed, truePositives, falsePositives] = await Promise.all([
      sql`SELECT COUNT(*) as count FROM audit_log WHERE use_case = ${useCase} AND human_review_required = 1`,
      sql`SELECT COUNT(*) as count FROM audit_log WHERE use_case = ${useCase} AND feedback_verdict IS NOT NULL`,
      sql`SELECT COUNT(*) as count FROM audit_log WHERE use_case = ${useCase} AND feedback_verdict = 'true_positive'`,
      sql`SELECT COUNT(*) as count FROM audit_log WHERE use_case = ${useCase} AND feedback_verdict = 'false_positive'`
    ]);

    const flaggedCount = parseInt(totalFlagged[0]?.count || '0', 10);
    const reviewedCount = parseInt(reviewed[0]?.count || '0', 10);
    const tpCount = parseInt(truePositives[0]?.count || '0', 10);
    const fpCount = parseInt(falsePositives[0]?.count || '0', 10);

    return {
      use_case: useCase,
      total_flagged: flaggedCount,
      reviewed: reviewedCount,
      true_positives: tpCount,
      false_positives: fpCount,
      false_positive_rate: reviewedCount > 0 ? fpCount / reviewedCount : 0,
      true_positive_rate: reviewedCount > 0 ? tpCount / reviewedCount : 0,
    };
  }));

  return stats;
}
