const { neon } = require('@neondatabase/serverless');

async function setup() {
  if (!process.env.DATABASE_URL) {
    console.error("ERROR: DATABASE_URL is not set.");
    process.exit(1);
  }

  const sql = neon(process.env.DATABASE_URL);

  console.log("Creating tables and indexes...");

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

  await sql`CREATE INDEX IF NOT EXISTS idx_use_case ON audit_log(use_case)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_risk_path ON audit_log(risk_path)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_decision ON audit_log(decision)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_timestamp ON audit_log(timestamp)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_human_review ON audit_log(human_review_required)`;

  console.log("Database setup complete!");
}

setup().catch(console.error);
