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

function getUseCaseColor(id: string): string {
  switch (id) {
    case 'hr_copilot': return 'text-sky-400 bg-sky-500/10';
    case 'banking_bot': return 'text-violet-400 bg-violet-500/10';
    case 'loan_decision': return 'text-pink-400 bg-pink-500/10';
    default: return 'text-gray-400 bg-gray-500/10';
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
        <div className="text-4xl mb-3">📋</div>
        <p className="text-gray-400 text-sm">No audit records yet.</p>
        <p className="text-gray-500 text-xs mt-1">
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
            <tr className="border-b border-white/10">
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Time</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Use Case</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Query</th>
              <th className="text-center px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Path</th>
              <th className="text-center px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Decision</th>
              <th className="text-right px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Latency</th>
              <th className="text-center px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Review</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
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
                      className="grid grid-cols-[120px_100px_1fr_80px_100px_80px_120px] items-center px-4 py-3 cursor-pointer hover:bg-white/[0.02] transition-colors"
                      onClick={() => setExpandedRow(isExpanded ? null : record.id)}
                    >
                      <div className="text-xs text-gray-400 font-mono">
                        {new Date(record.timestamp).toLocaleTimeString()}
                      </div>
                      <div>
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${getUseCaseColor(record.use_case)}`}>
                          {getUseCaseLabel(record.use_case)}
                        </span>
                      </div>
                      <div className="text-xs text-gray-300 truncate pr-4">
                        {record.query_redacted}
                      </div>
                      <div className="text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${getPathBadge(record.risk_path)}`}>
                          {record.risk_path}
                        </span>
                      </div>
                      <div className="text-center">
                        <DecisionBadge decision={record.decision} size="sm" />
                      </div>
                      <div className="text-right text-xs font-mono text-gray-400">
                        {Math.round(record.total_latency_ms)}ms
                      </div>
                      <div className="text-center">
                        {record.human_review_required ? (
                          record.feedback_verdict ? (
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              record.feedback_verdict === 'true_positive'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-amber-500/20 text-amber-400'
                            }`}>
                              {record.feedback_verdict === 'true_positive' ? 'True +' : 'False +'}
                            </span>
                          ) : (
                            <div className="flex gap-1 justify-center">
                              <button
                                onClick={(e) => { e.stopPropagation(); onFeedback(record.id, 'true_positive'); }}
                                className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 transition-colors"
                                title="Mark as True Positive"
                              >
                                TP
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); onFeedback(record.id, 'false_positive'); }}
                                className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 transition-colors"
                                title="Mark as False Positive"
                              >
                                FP
                              </button>
                            </div>
                          )
                        ) : (
                          <span className="text-[10px] text-gray-600">—</span>
                        )}
                      </div>
                    </div>

                    {/* Expanded details */}
                    {isExpanded && (
                      <div className="px-4 pb-4 pt-1 bg-white/[0.01] border-t border-white/5">
                        <div className="grid grid-cols-2 gap-4">
                          {/* Risk Scores */}
                          <div>
                            <p className="text-xs font-semibold text-gray-400 mb-2">Risk Scores</p>
                            <div className="space-y-1.5">
                              {Object.entries(riskScores).map(([key, value]) => (
                                <div key={key} className="flex items-center gap-2">
                                  <span className="text-[10px] text-gray-500 w-24 capitalize">{key}</span>
                                  <div className="flex-1 score-bar">
                                    <div
                                      className={`score-bar-fill bg-gradient-to-r ${
                                        value < 0.3 ? 'from-emerald-400 to-emerald-500' :
                                        value < 0.7 ? 'from-amber-400 to-amber-500' :
                                        'from-rose-400 to-rose-500'
                                      }`}
                                      style={{ width: `${value * 100}%` }}
                                    />
                                  </div>
                                  <span className="text-[10px] font-mono text-gray-400 w-8">{value.toFixed(2)}</span>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Detector Summary */}
                          <div>
                            <p className="text-xs font-semibold text-gray-400 mb-2">Detectors ({(detectorResults as unknown[]).length})</p>
                            <div className="space-y-1">
                              {(detectorResults as Array<{ name: string; passed: boolean; score: number; latency_ms: number }>).map((d, idx) => (
                                <div key={idx} className="flex items-center gap-2">
                                  <span className={`w-1.5 h-1.5 rounded-full ${d.passed ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                                  <span className="text-[10px] text-gray-400 flex-1">{d.name}</span>
                                  <span className="text-[10px] font-mono text-gray-500">{d.score.toFixed(2)}</span>
                                  <span className="text-[10px] font-mono text-gray-600">{Math.round(d.latency_ms)}ms</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Response Preview */}
                        <div className="mt-3 pt-3 border-t border-white/5">
                          <p className="text-xs font-semibold text-gray-400 mb-1">Response Preview</p>
                          <p className="text-xs text-gray-500 leading-relaxed">{record.response_preview}</p>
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
