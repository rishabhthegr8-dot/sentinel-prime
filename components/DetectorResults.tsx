'use client';

interface DetectorResultsProps {
  detectorResults: {
    name: string;
    passed: boolean;
    score: number;
    confidence: number;
    latency_ms: number;
    phase: string;
    details: Record<string, unknown>;
  }[];
}

function getScoreColor(score: number): string {
  if (score < 0.3) return 'bg-[#22c55e]';
  if (score < 0.7) return 'bg-[#f59e0b]';
  return 'bg-[#ef4444]';
}

function getDetectorLabel(name: string): string {
  switch (name) {
    case 'heuristicDetector': return 'heuristic_detector';
    case 'embeddingDetector': return 'embedding_detector';
    case 'retrievalVerifier': return 'retrieval_verifier';
    case 'aiJudge': return 'ai_judge';
    case 'costPredictor': return 'cost_predictor';
    default: return name;
  }
}

function formatDetails(details: Record<string, unknown>): string[] {
  const lines: string[] = [];

  if (details.pii_count && (details.pii_count as number) > 0) {
    const piiFound = details.pii_found as { type: string; label: string }[];
    lines.push(`PII detected: ${piiFound.map(p => p.label).join(', ')}`);
  }
  if (details.injection_count && (details.injection_count as number) > 0) {
    const injections = details.injections_found as string[];
    lines.push(`Injection patterns: ${injections.join(', ')}`);
  }
  if (details.out_of_scope === true) {
    const keywords = details.out_of_scope_keywords as string[];
    lines.push(`Out of scope: ${keywords.join(', ')}`);
  }
  if (details.max_similarity !== undefined) {
    lines.push(`Max similarity: ${(details.max_similarity as number).toFixed(3)}`);
  }
  if (details.verification_rate !== undefined) {
    lines.push(`Claims verified: ${((details.verification_rate as number) * 100).toFixed(0)}%`);
  }
  if (details.total_claims !== undefined) {
    lines.push(`Claims checked: ${details.total_claims}`);
  }
  if (details.is_expensive_intent) {
    const patterns = details.detected_patterns as string[];
    lines.push(`Expensive patterns: ${patterns.join(', ')}`);
  }
  if (details.max_tokens_cap) {
    lines.push(`Token cap applied: ${details.max_tokens_cap}`);
  }
  if (details.scores && typeof details.scores === 'object') {
    const scores = details.scores as Record<string, number>;
    const entries = Object.entries(scores).map(([k, v]) => `${k}: ${v.toFixed(2)}`);
    lines.push(entries.join(' | '));
  }
  if (details.used_mock === true) {
    lines.push('Using simulated evaluation (no API key)');
  }
  if (details.hard_blocked === true) {
    lines.push('Pre-generation hard block applied');
  }

  return lines;
}

export default function DetectorResults({ detectorResults }: DetectorResultsProps) {
  if (detectorResults.length === 0) return null;

  return (
    <div>
      <h3 className="text-[10px] font-medium text-[#555555] uppercase tracking-widest mb-3">
        Detector Results ({detectorResults.length})
      </h3>
      <div className="glass-card overflow-hidden">
        {detectorResults.map((result, idx) => {
          const detailLines = formatDetails(result.details);
          return (
            <div
              key={idx}
              className={`step-enter px-4 py-3 ${idx > 0 ? 'border-t border-white/[0.03]' : ''}`}
              style={{ animationDelay: `${idx * 100}ms` }}
            >
              <div className="flex items-center gap-4">
                {/* Detector name */}
                <span className="text-xs font-mono text-[#f5f5f5] w-40 flex-shrink-0">
                  {getDetectorLabel(result.name)}
                </span>

                {/* Score — large mono */}
                <span className="text-lg font-mono font-bold text-[#f5f5f5] w-14 text-right flex-shrink-0">
                  {result.score.toFixed(2)}
                </span>

                {/* Score bar */}
                <div className="flex-1 score-bar">
                  <div
                    className={`score-bar-fill ${getScoreColor(result.score)}`}
                    style={{ width: `${result.score * 100}%` }}
                  />
                </div>

                {/* Pass/Fail dot */}
                <span className={`w-2 h-2 rounded-full flex-shrink-0 ${
                  result.passed ? 'bg-[#22c55e]' : 'bg-[#ef4444]'
                }`} />

                {/* Phase */}
                <span className="text-[10px] text-[#555555] font-mono w-16 flex-shrink-0 text-right uppercase">
                  {result.phase === 'pre-generation' ? 'pre-gen' : 'post-gen'}
                </span>

                {/* Latency */}
                <span className="text-[10px] font-mono text-[#555555] w-16 flex-shrink-0 text-right">
                  {result.latency_ms < 1 
                    ? `${result.latency_ms.toFixed(2)}ms`
                    : `${Math.round(result.latency_ms)}ms`
                  }
                </span>
              </div>

              {/* Detail lines */}
              {detailLines.length > 0 && (
                <div className="mt-1.5 pl-40 ml-4">
                  {detailLines.map((line, i) => (
                    <p key={i} className="text-[10px] text-[#555555] font-mono">{line}</p>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
