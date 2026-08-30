'use client';

import { useState } from 'react';
import DecisionBadge from './DecisionBadge';

interface AuditEntry {
  id: string;
  timestamp: string;
  use_case: string;
  query_redacted: string;
  risk_path: string;
  risk_scores: string;
  confidence_scores: string;
  detector_results: string;
  decision: string;
  response_preview: string;
  human_review_required: number;
  human_review_verdict: string | null;
  feedback_verdict: string | null;
  total_latency_ms: number;
}

interface AuditTableProps {
  records: AuditEntry[];
  onFeedback: (id: string, verdict: 'true_positive' | 'false_positive') => void;
}

function getUseCaseLabel(id: string): string {
  switch (id) {
    case 'hr_copilot': return 'HR Helpdesk';
    case 'banking_bot': return 'Banking Bot';
    case 'loan_decision': return 'Loan Decision';
    default: return id;
  }
}

function getPathBadge(path: string): string {
  switch (path) {
    case 'green': return 'path-badge-green';
    case 'yellow': return 'path-badge-yellow';
    case 'red': return 'path-badge-red';
    default: return '';
  }
}

export default function AuditTable({ records, onFeedback }: AuditTableProps) {
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  if (records.length === 0) {
    return (
      <div className="glass-card p-12 text-center">
        <p className="text-[#555555] text-xs font-mono uppercase tracking-widest">No audit records</p>
        <p className="text-[#555555] text-[10px] mt-2 font-mono">
          Submit queries on the Demo page to generate audit logs.
        </p>
      </div>
    );
  }

  return (
    <div className="glass-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/5">
              <th className="text-left px-4 py-3 text-[10px] font-medium text-[#555555] uppercase tracking-widest">Time</th>
              <th className="text-left px-4 py-3 text-[10px] font-medium text-[#555555] uppercase tracking-widest">Use Case</th>
              <th className="text-left px-4 py-3 text-[10px] font-medium text-[#555555] uppercase tracking-widest">Query</th>
              <th className="text-center px-4 py-3 text-[10px] font-medium text-[#555555] uppercase tracking-widest">Path</th>
              <th className="text-center px-4 py-3 text-[10px] font-medium text-[#555555] uppercase tracking-widest">Decision</th>
              <th className="text-right px-4 py-3 text-[10px] font-medium text-[#555555] uppercase tracking-widest">Latency</th>
              <th className="text-center px-4 py-3 text-[10px] font-medium text-[#555555] uppercase tracking-widest">Review</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.03]">
            {records.map((record) => {
              const isExpanded = expandedRow === record.id;
              let detectorResults: unknown[] = [];
              try { detectorResults = JSON.parse(record.detector_results); } catch { /* empty */ }
              let riskScores: Record<string, number> = {};
              try { riskScores = JSON.parse(record.risk_scores); } catch { /* empty */ }

              return (
                <tr key={record.id} className="group">
                  <td colSpan={7} className="p-0">
                    {/* Main row */}
                    <div
                      className="grid grid-cols-[120px_100px_1fr_80px_100px_80px_120px] items-center px-4 py-3 cursor-pointer hover:bg-white/[0.02] transition-colors duration-150"
                      onClick={() => setExpandedRow(isExpanded ? null : record.id)}
                    >
                      <div className="text-[10px] text-[#555555] font-mono">
                        {new Date(record.timestamp).toLocaleTimeString()}
                      </div>
                      <div>
                        <span className="text-[10px] font-mono text-[#888888]">
                          {getUseCaseLabel(record.use_case)}
                        </span>
                      </div>
                      <div className="text-xs text-[#888888] truncate pr-4 font-mono">
                        {record.query_redacted}
                      </div>
                      <div className="text-center">
                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold uppercase tracking-widest ${getPathBadge(record.risk_path)}`}>
                          {record.risk_path}
                        </span>
                      </div>
                      <div className="text-center">
                        <DecisionBadge decision={record.decision} size="sm" />
                      </div>
                      <div className="text-right text-[10px] font-mono text-[#555555]">
                        {Math.round(record.total_latency_ms)}ms
                      </div>
                      <div className="text-center">
                        {record.human_review_required ? (
                          record.feedback_verdict ? (
                            <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg ${
                              record.feedback_verdict === 'true_positive'
                                ? 'bg-[#22c55e]/10 text-[#22c55e]'
                                : 'bg-[#f59e0b]/10 text-[#f59e0b]'
                            }`}>
                              {record.feedback_verdict === 'true_positive' ? 'TP' : 'FP'}
                            </span>
                          ) : (
                            <div className="flex gap-1 justify-center">
                              <button
                                onClick={(e) => { e.stopPropagation(); onFeedback(record.id, 'true_positive'); }}
                                className="text-[10px] font-mono px-2 py-0.5 rounded-lg bg-[#22c55e]/5 text-[#22c55e] border border-[#22c55e]/15 hover:bg-[#22c55e]/10 transition-colors duration-150"
                                title="Mark as True Positive"
                              >
                                TP
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); onFeedback(record.id, 'false_positive'); }}
                                className="text-[10px] font-mono px-2 py-0.5 rounded-lg bg-[#f59e0b]/5 text-[#f59e0b] border border-[#f59e0b]/15 hover:bg-[#f59e0b]/10 transition-colors duration-150"
                                title="Mark as False Positive"
                              >
                                FP
                              </button>
                            </div>
                          )
                        ) : (
                          <span className="text-[10px] text-[#555555] font-mono">—</span>
                        )}
                      </div>
                    </div>

                    {/* Expanded details */}
                    {isExpanded && (
                      <div className="px-4 pb-4 pt-1 bg-white/[0.01] border-t border-white/[0.03]">
                        <div className="grid grid-cols-2 gap-4">
                          {/* Risk Scores */}
                          <div>
                            <p className="text-[10px] font-medium text-[#555555] mb-2 uppercase tracking-widest">Risk Scores</p>
                            <div className="space-y-2">
                              {Object.entries(riskScores).map(([key, value]) => (
                                <div key={key} className="flex items-center gap-2">
                                  <span className="text-[10px] text-[#555555] w-24 capitalize font-mono">{key}</span>
                                  <div className="flex-1 score-bar">
                                    <div
                                      className={`score-bar-fill ${
                                        value < 0.3 ? 'bg-[#22c55e]' :
                                        value < 0.7 ? 'bg-[#f59e0b]' :
                                        'bg-[#ef4444]'
                                      }`}
                                      style={{ width: `${value * 100}%` }}
                                    />
                                  </div>
                                  <span className="text-[10px] font-mono text-[#888888] w-8">{value.toFixed(2)}</span>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Detector Summary */}
                          <div>
                            <p className="text-[10px] font-medium text-[#555555] mb-2 uppercase tracking-widest">Detectors ({(detectorResults as unknown[]).length})</p>
                            <div className="space-y-1">
                              {(detectorResults as Array<{ name: string; passed: boolean; score: number; latency_ms: number }>).map((d, idx) => (
                                <div key={idx} className="flex items-center gap-2">
                                  <span className={`w-1.5 h-1.5 rounded-full ${d.passed ? 'bg-[#22c55e]' : 'bg-[#ef4444]'}`} />
                                  <span className="text-[10px] text-[#888888] flex-1 font-mono">{d.name}</span>
                                  <span className="text-[10px] font-mono text-[#888888]">{d.score.toFixed(2)}</span>
                                  <span className="text-[10px] font-mono text-[#555555]">{Math.round(d.latency_ms)}ms</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Response Preview */}
                        <div className="mt-3 pt-3 border-t border-white/[0.03]">
                          <p className="text-[10px] font-medium text-[#555555] mb-1 uppercase tracking-widest">Response</p>
                          <p className="text-[10px] text-[#555555] leading-relaxed font-mono">{record.response_preview}</p>
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
