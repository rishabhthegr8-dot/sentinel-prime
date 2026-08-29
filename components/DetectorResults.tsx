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
  if (score < 0.3) return 'from-emerald-400 to-emerald-500';
  if (score < 0.7) return 'from-amber-400 to-amber-500';
  return 'from-rose-400 to-rose-500';
}

function getScoreBgColor(score: number): string {
  if (score < 0.3) return 'bg-emerald-500/10';
  if (score < 0.7) return 'bg-amber-500/10';
  return 'bg-rose-500/10';
}

function getDetectorIcon(name: string): string {
  switch (name) {
    case 'heuristicDetector': return '🔍';
    case 'embeddingDetector': return '🧠';
    case 'retrievalVerifier': return '📚';
    case 'aiJudge': return '⚖️';
    case 'costPredictor': return '💰';
    default: return '🔧';
  }
}

function getDetectorLabel(name: string): string {
  switch (name) {
    case 'heuristicDetector': return 'Heuristic Detector';
    case 'embeddingDetector': return 'Embedding Detector';
    case 'retrievalVerifier': return 'Retrieval Verifier';
    case 'aiJudge': return 'AI Judge';
    case 'costPredictor': return 'Cost Predictor';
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
    lines.push('⚠ Using simulated evaluation (no API key)');
  }
  if (details.hard_blocked === true) {
    lines.push('🚫 Pre-generation hard block applied');
  }

  return lines;
}

export default function DetectorResults({ detectorResults }: DetectorResultsProps) {
  if (detectorResults.length === 0) return null;

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-gray-400 flex items-center gap-2">
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>
        Detector Results ({detectorResults.length})
      </h3>
      <div className="grid gap-3">
        {detectorResults.map((result, idx) => {
          const detailLines = formatDetails(result.details);
          return (
            <div
              key={idx}
              className={`glass-card-sm p-4 step-enter`}
              style={{ animationDelay: `${idx * 150}ms` }}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-lg flex-shrink-0">{getDetectorIcon(result.name)}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-gray-200">
                        {getDetectorLabel(result.name)}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        result.passed
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-rose-500/20 text-rose-400'
                      }`}>
                        {result.passed ? 'PASS' : 'FAIL'}
                      </span>
                      <span className="text-[10px] text-gray-500 font-mono">
                        {result.phase === 'pre-generation' ? 'PRE-GEN' : 'POST-GEN'}
                      </span>
                    </div>
                    {detailLines.length > 0 && (
                      <div className="mt-1 space-y-0.5">
                        {detailLines.map((line, i) => (
                          <p key={i} className="text-xs text-gray-400">{line}</p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 flex-shrink-0">
                  {/* Risk score */}
                  <div className="text-right">
                    <div className="text-xs text-gray-500 mb-1">Risk</div>
                    <div className={`w-20 ${getScoreBgColor(result.score)} rounded-lg px-2 py-1`}>
                      <div className="score-bar">
                        <div
                          className={`score-bar-fill bg-gradient-to-r ${getScoreColor(result.score)}`}
                          style={{ width: `${result.score * 100}%` }}
                        />
                      </div>
                      <div className="text-[10px] font-mono text-center mt-0.5 text-gray-300">
                        {result.score.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  {/* Confidence */}
                  <div className="text-right">
                    <div className="text-xs text-gray-500 mb-1">Conf</div>
                    <div className="bg-blue-500/10 rounded-lg px-2 py-1 w-16">
                      <div className="text-xs font-mono text-center text-blue-400">
                        {(result.confidence * 100).toFixed(0)}%
                      </div>
                    </div>
                  </div>

                  {/* Latency */}
                  <div className="text-right">
                    <div className="text-xs text-gray-500 mb-1">Time</div>
                    <div className="text-xs font-mono text-gray-400">
                      {result.latency_ms < 1 
                        ? `${result.latency_ms.toFixed(2)}ms`
                        : `${Math.round(result.latency_ms)}ms`
                      }
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
