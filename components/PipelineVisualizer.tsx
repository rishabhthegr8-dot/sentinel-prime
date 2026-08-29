'use client';

import { useState, useEffect } from 'react';
import { PipelineResult } from '@/types/sentinel';
import DetectorResults from './DetectorResults';
import DecisionBadge from './DecisionBadge';

interface PipelineVisualizerProps {
  result: PipelineResult;
}



function getPathBadgeClass(path: string): string {
  switch (path) {
    case 'green': return 'path-badge-green';
    case 'yellow': return 'path-badge-yellow';
    case 'red': return 'path-badge-red';
    default: return '';
  }
}

function getStepStatusIcon(status: string): string {
  switch (status) {
    case 'completed': return '✓';
    case 'running': return '⟳';
    case 'skipped': return '⛔';
    case 'blocked': return '🚫';
    default: return '○';
  }
}

function getStepStatusColor(status: string): string {
  switch (status) {
    case 'completed': return 'text-emerald-400 bg-emerald-500/20 border-emerald-500/30';
    case 'running': return 'text-cyan-400 bg-cyan-500/20 border-cyan-500/30';
    case 'skipped': return 'text-gray-500 bg-gray-500/20 border-gray-500/30';
    case 'blocked': return 'text-rose-400 bg-rose-500/20 border-rose-500/30';
    default: return 'text-gray-500 bg-gray-500/20 border-gray-500/30';
  }
}

function RiskScoreBar({ label, score, confidence }: { label: string; score: number; confidence: number }) {
  const getColor = (s: number) => {
    if (s < 0.3) return 'from-emerald-400 to-emerald-500';
    if (s < 0.7) return 'from-amber-400 to-amber-500';
    return 'from-rose-400 to-rose-500';
  };

  return (
    <div className="flex items-center gap-3">
      <span className="text-xs text-gray-400 w-28 text-right">{label}</span>
      <div className="flex-1 score-bar">
        <div
          className={`score-bar-fill bg-gradient-to-r ${getColor(score)}`}
          style={{ width: `${score * 100}%` }}
        />
      </div>
      <span className="text-xs font-mono text-gray-300 w-10">{score.toFixed(2)}</span>
      <span className="text-[10px] text-gray-500 w-14">conf: {(confidence * 100).toFixed(0)}%</span>
    </div>
  );
}

export default function PipelineVisualizer({ result }: PipelineVisualizerProps) {
  const [visibleSteps, setVisibleSteps] = useState(0);
  const [showDetectors, setShowDetectors] = useState(false);
  const [showDecision, setShowDecision] = useState(false);
  const [showResponse, setShowResponse] = useState(false);

  useEffect(() => {
    // Animate steps appearing sequentially
    const stepDelay = result.triage.assignedPath === 'green' ? 300 : 
                      result.triage.assignedPath === 'yellow' ? 400 : 500;

    let currentStep = 0;
    const timer = setInterval(() => {
      currentStep++;
      if (currentStep <= result.executionTrace.length) {
        setVisibleSteps(currentStep);
      } else if (currentStep === result.executionTrace.length + 1) {
        setShowDetectors(true);
      } else if (currentStep === result.executionTrace.length + 2) {
        setShowDecision(true);
      } else if (currentStep === result.executionTrace.length + 3) {
        setShowResponse(true);
        clearInterval(timer);
      }
    }, stepDelay);

    return () => clearInterval(timer);
  }, [result]);

  return (
    <div className="space-y-6">
      {/* Triage Result Banner */}
      <div className="glass-card p-5 step-enter">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className={`w-3 h-3 rounded-full ${
              result.triage.assignedPath === 'green' ? 'bg-emerald-400' :
              result.triage.assignedPath === 'yellow' ? 'bg-amber-400' :
              'bg-rose-400'
            } shadow-lg`} />
            <h3 className="text-sm font-semibold text-gray-200">Risk Triage Complete</h3>
            <span className="text-xs text-gray-500 font-mono">
              {result.triage.triage_latency_ms.toFixed(2)}ms
            </span>
          </div>
          <span className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider ${getPathBadgeClass(result.triage.assignedPath)}`}>
            {result.triage.assignedPath} path
          </span>
        </div>

        <div className="space-y-2.5">
          <RiskScoreBar
            label="Performance"
            score={result.triage.riskScores.performance}
            confidence={result.triage.confidenceScores.performance}
          />
          <RiskScoreBar
            label="Cost"
            score={result.triage.riskScores.cost}
            confidence={result.triage.confidenceScores.cost}
          />
          <RiskScoreBar
            label="Responsibility"
            score={result.triage.riskScores.responsibility}
            confidence={result.triage.confidenceScores.responsibility}
          />
        </div>

        {result.triage.reasoning.length > 0 && (
          <div className="mt-3 pt-3 border-t border-white/5">
            <div className="flex flex-wrap gap-1.5">
              {result.triage.reasoning.slice(0, -1).map((reason, idx) => (
                <span key={idx} className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-gray-400">
                  {reason}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Execution Steps */}
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-gray-400 flex items-center gap-2">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          Pipeline Execution — {result.triage.assignedPath.toUpperCase()} Path
        </h3>

        <div className="relative pl-6">
          {/* Vertical connector line */}
          <div className="absolute left-[11px] top-2 bottom-2 pipeline-connector" />

          <div className="space-y-2">
            {result.executionTrace.map((step, idx) => (
              idx < visibleSteps && (
                <div
                  key={idx}
                  className="relative step-enter glass-card-sm p-3"
                  style={{ animationDelay: `${idx * 100}ms` }}
                >
                  {/* Step dot */}
                  <div className={`absolute -left-6 top-3.5 w-[22px] h-[22px] rounded-full border-2 flex items-center justify-center text-[10px] ${getStepStatusColor(step.status)}`}>
                    {getStepStatusIcon(step.status)}
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-gray-200">{step.label}</span>
                        {step.duration_ms > 0 && (
                          <span className="text-[10px] font-mono text-gray-500">
                            {step.duration_ms}ms
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">{step.description}</p>
                    </div>
                  </div>
                </div>
              )
            ))}
          </div>
        </div>
      </div>

      {/* Detector Results */}
      {showDetectors && result.detectorResults.length > 0 && (
        <div className="step-enter">
          <DetectorResults detectorResults={result.detectorResults} />
        </div>
      )}

      {/* Decision */}
      {showDecision && (
        <div className="glass-card p-6 step-enter flex flex-col items-center">
          <DecisionBadge
            decision={result.decision.decision}
            reasoning={result.decision.reasoning}
            humanReviewRequired={result.decision.humanReviewRequired}
          />
        </div>
      )}

      {/* Response */}
      {showResponse && (
        <div className="glass-card p-5 step-enter">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-300 flex items-center gap-2">
              {result.decision.decision === 'BLOCK' || result.decision.decision === 'ESCALATE' ? (
                <>🚫 Fallback Response</>
              ) : (
                <>💬 AI Response</>
              )}
            </h3>
            <div className="flex items-center gap-3 text-xs text-gray-500">
              {result.llmCalled ? (
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  LLM called
                </span>
              ) : (
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                  LLM not called
                </span>
              )}
              <span className="font-mono">{result.total_latency_ms}ms total</span>
            </div>
          </div>
          <div className={`prose prose-sm prose-invert max-w-none text-sm leading-relaxed whitespace-pre-wrap ${
            result.decision.decision === 'BLOCK' || result.decision.decision === 'ESCALATE'
              ? 'text-rose-300/90'
              : 'text-gray-300'
          }`}>
            {result.response}
          </div>
          {result.decision.editActions && result.decision.editActions.length > 0 && (
            <div className="mt-3 pt-3 border-t border-white/5">
              <p className="text-xs font-medium text-amber-400 mb-1">Edits Applied:</p>
              <ul className="space-y-0.5">
                {result.decision.editActions.map((action, idx) => (
                  <li key={idx} className="text-xs text-gray-400">• {action}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
