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
    case 'skipped': return '—';
    case 'blocked': return '✕';
    default: return '○';
  }
}

function getStepStatusColor(status: string): string {
  switch (status) {
    case 'completed': return 'text-[#f5f5f5] border-white/20';
    case 'running': return 'text-[#f5f5f5] border-white/20';
    case 'skipped': return 'text-[#555555] border-white/5';
    case 'blocked': return 'text-[#ef4444] border-[#ef4444]/20';
    default: return 'text-[#555555] border-white/5';
  }
}

function RiskScoreBar({ label, score, confidence }: { label: string; score: number; confidence: number }) {
  const getColor = (s: number) => {
    if (s < 0.3) return 'bg-[#22c55e]';
    if (s < 0.7) return 'bg-[#f59e0b]';
    return 'bg-[#ef4444]';
  };

  return (
    <div className="flex items-center gap-3">
      <span className="text-[10px] text-[#555555] w-28 text-right uppercase tracking-widest font-medium">{label}</span>
      <div className="flex-1 score-bar">
        <div
          className={`score-bar-fill ${getColor(score)}`}
          style={{ width: `${score * 100}%` }}
        />
      </div>
      <span className="text-sm font-mono font-bold text-[#f5f5f5] w-12 text-right">{score.toFixed(2)}</span>
      <span className="text-[10px] text-[#555555] w-12 font-mono">{(confidence * 100).toFixed(0)}%</span>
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
      {/* Triage Result */}
      <div className="glass-card p-5 step-enter">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className={`w-2 h-2 rounded-full ${
              result.triage.assignedPath === 'green' ? 'bg-[#22c55e]' :
              result.triage.assignedPath === 'yellow' ? 'bg-[#f59e0b]' :
              'bg-[#ef4444]'
            }`} />
            <h3 className="text-[10px] font-medium text-[#555555] uppercase tracking-widest">Risk Triage</h3>
            <span className="text-[10px] text-[#555555] font-mono">
              {result.triage.triage_latency_ms.toFixed(2)}ms
            </span>
          </div>
          <span className={`px-3 py-1 rounded-lg text-[10px] font-mono font-bold uppercase tracking-widest ${getPathBadgeClass(result.triage.assignedPath)}`}>
            {result.triage.assignedPath} path
          </span>
        </div>

        <div className="space-y-3">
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
          <div className="mt-4 pt-4 border-t border-white/5">
            <div className="flex flex-wrap gap-1.5">
              {result.triage.reasoning.slice(0, -1).map((reason, idx) => (
                <span key={idx} className="text-[10px] px-2 py-0.5 rounded bg-white/[0.03] text-[#555555] font-mono">
                  {reason}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Execution Steps — Vertical Timeline */}
      <div className="space-y-2">
        <h3 className="text-[10px] font-medium text-[#555555] uppercase tracking-widest flex items-center gap-2 mb-3">
          Pipeline Execution — {result.triage.assignedPath.toUpperCase()} Path
        </h3>

        <div className="relative pl-8">
          {/* Vertical connector line */}
          <div className="absolute left-[11px] top-2 bottom-2 pipeline-connector" />

          <div className="space-y-1">
            {result.executionTrace.map((step, idx) => (
              idx < visibleSteps && (
                <div
                  key={idx}
                  className="relative step-enter glass-card p-3"
                  style={{ animationDelay: `${idx * 50}ms` }}
                >
                  {/* Step dot */}
                  <div className={`absolute -left-8 top-3 w-[22px] h-[22px] rounded-full border flex items-center justify-center text-[10px] font-mono bg-[#080808] ${getStepStatusColor(step.status)}`}>
                    {getStepStatusIcon(step.status)}
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-medium text-[#f5f5f5] uppercase tracking-wider">{step.label}</span>
                        {step.duration_ms > 0 && (
                          <span className="text-[10px] font-mono text-[#555555]">
                            {step.duration_ms}ms
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-[#555555] mt-0.5 leading-relaxed">{step.description}</p>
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
            <h3 className="text-[10px] font-medium text-[#555555] uppercase tracking-widest">
              {result.decision.decision === 'BLOCK' || result.decision.decision === 'ESCALATE'
                ? 'Fallback Response'
                : 'AI Response'}
            </h3>
            <div className="flex items-center gap-3 text-[10px] text-[#555555] font-mono">
              {result.llmCalled ? (
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e]" />
                  LLM called
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#ef4444]" />
                  LLM not called
                </span>
              )}
              <span>{result.total_latency_ms}ms total</span>
            </div>
          </div>
          <div className={`text-sm leading-relaxed whitespace-pre-wrap ${
            result.decision.decision === 'BLOCK' || result.decision.decision === 'ESCALATE'
              ? 'text-[#ef4444]/80'
              : 'text-[#888888]'
          }`}>
            {result.response}
          </div>
          {result.decision.editActions && result.decision.editActions.length > 0 && (
            <div className="mt-3 pt-3 border-t border-white/5">
              <p className="text-[10px] font-mono font-medium text-[#f59e0b] mb-1 uppercase tracking-widest">Edits Applied</p>
              <ul className="space-y-0.5">
                {result.decision.editActions.map((action, idx) => (
                  <li key={idx} className="text-[10px] text-[#555555] font-mono">— {action}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
