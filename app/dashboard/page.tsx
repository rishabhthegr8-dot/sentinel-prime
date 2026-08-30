'use client';

import { useState, useEffect, useCallback } from 'react';
import AuditTable from '@/components/AuditTable';
import { DashboardStats, CalibrationStats } from '@/types/sentinel';

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [calibration, setCalibration] = useState<CalibrationStats[]>([]);
  const [records, setRecords] = useState<[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    use_case: '',
    risk_path: '',
    decision: '',
    search: '',
  });

  const fetchData = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filters.use_case) params.set('use_case', filters.use_case);
      if (filters.risk_path) params.set('risk_path', filters.risk_path);
      if (filters.decision) params.set('decision', filters.decision);
      if (filters.search) params.set('search', filters.search);

      const [statsRes, calibRes, recordsRes] = await Promise.all([
        fetch('/api/audit?stats=true'),
        fetch('/api/audit?calibration=true'),
        fetch(`/api/audit?${params.toString()}`),
      ]);

      if (statsRes.ok) setStats(await statsRes.json());
      if (calibRes.ok) setCalibration(await calibRes.json());
      if (recordsRes.ok) setRecords(await recordsRes.json());
    } catch (err) {
      console.error('Failed to fetch dashboard data:', err);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleFeedback = async (id: string, verdict: 'true_positive' | 'false_positive') => {
    try {
      const res = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, verdict }),
      });
      if (res.ok) {
        fetchData(); // Refresh data
      }
    } catch (err) {
      console.error('Failed to submit feedback:', err);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[900px] mx-auto px-6 py-12">
        <div className="flex items-center justify-center gap-3 py-20">
          <div className="w-6 h-6 rounded-full border border-white/10 border-t-[#f5f5f5] animate-spin" />
          <span className="text-[#555555] text-xs font-mono uppercase tracking-widest">Loading...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[900px] mx-auto px-6 py-8 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-[#f5f5f5]">Audit Dashboard</h1>
        <p className="text-[10px] text-[#555555] mt-1 font-mono uppercase tracking-widest">
          Layer 6 — Immutable audit log with Layer 7 calibration feedback
        </p>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <StatCard
            label="Total Requests"
            value={stats.total_requests.toString()}
          />
          <StatCard
            label="Green Path"
            value={stats.requests_by_path.green.toString()}
            subValue={stats.total_requests > 0 ? `${((stats.requests_by_path.green / stats.total_requests) * 100).toFixed(0)}%` : '0%'}
            color="green"
          />
          <StatCard
            label="Yellow Path"
            value={stats.requests_by_path.yellow.toString()}
            subValue={stats.total_requests > 0 ? `${((stats.requests_by_path.yellow / stats.total_requests) * 100).toFixed(0)}%` : '0%'}
            color="amber"
          />
          <StatCard
            label="Red Path"
            value={stats.requests_by_path.red.toString()}
            subValue={stats.total_requests > 0 ? `${((stats.requests_by_path.red / stats.total_requests) * 100).toFixed(0)}%` : '0%'}
            color="red"
          />
          <StatCard
            label="Block Rate"
            value={`${(stats.block_rate * 100).toFixed(1)}%`}
          />
          <StatCard
            label="Pending Review"
            value={stats.flagged_for_review.toString()}
            highlight={stats.flagged_for_review > 0}
          />
        </div>
      )}

      {/* Latency & Decision Stats */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Avg Latency by Path */}
          <div className="glass-card p-5">
            <h3 className="text-[10px] font-medium text-[#555555] mb-4 uppercase tracking-widest">Avg Latency by Path</h3>
            <div className="space-y-3">
              {(['green', 'yellow', 'red'] as const).map((path) => {
                const latency = stats.avg_latency_by_path[path];
                const maxLatency = Math.max(...Object.values(stats.avg_latency_by_path), 1);
                const colors = {
                  green: 'bg-[#22c55e]',
                  yellow: 'bg-[#f59e0b]',
                  red: 'bg-[#ef4444]',
                };
                return (
                  <div key={path} className="flex items-center gap-3">
                    <span className="text-[10px] text-[#555555] w-14 capitalize font-mono">{path}</span>
                    <div className="flex-1 h-1 bg-white/5 overflow-hidden">
                      <div
                        className={`h-full ${colors[path]} transition-all duration-700`}
                        style={{ width: `${Math.max(5, (latency / maxLatency) * 100)}%` }}
                      />
                    </div>
                    <span className="text-xs font-mono text-[#888888] w-16 text-right">
                      {latency}ms
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Decision Distribution */}
          <div className="glass-card p-5">
            <h3 className="text-[10px] font-medium text-[#555555] mb-4 uppercase tracking-widest">Decision Distribution</h3>
            <div className="grid grid-cols-2 gap-3">
              {(['allow', 'edit', 'block', 'escalate'] as const).map((d) => {
                const count = stats.decisions[d];
                const colors = {
                  allow: 'text-[#f5f5f5] border-white/5',
                  edit: 'text-[#f59e0b] border-[#f59e0b]/10',
                  block: 'text-[#ef4444] border-[#ef4444]/10',
                  escalate: 'text-[#ef4444] border-[#ef4444]/10',
                };
                return (
                  <div key={d} className={`rounded-lg p-3 bg-white/[0.02] border ${colors[d]}`}>
                    <p className="text-2xl font-mono font-bold">{count}</p>
                    <p className="text-[10px] uppercase font-mono font-medium tracking-widest mt-1">{d}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Calibration Stats (Layer 7) */}
      {calibration.length > 0 && (
        <div className="glass-card p-5">
          <h3 className="text-[10px] font-medium text-[#555555] mb-4 uppercase tracking-widest">
            Calibration Stats — Layer 7 Feedback Loop
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {calibration.map((cal) => (
              <div key={cal.use_case} className="glass-card p-4">
                <p className="text-[10px] font-mono font-medium text-[#888888] mb-3 capitalize">
                  {cal.use_case.replace('_', ' ')}
                </p>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="bg-white/[0.02] rounded-lg p-2">
                    <p className="text-lg font-mono font-bold text-[#f5f5f5]">{cal.total_flagged}</p>
                    <p className="text-[10px] text-[#555555] font-mono uppercase tracking-widest">Flagged</p>
                  </div>
                  <div className="bg-white/[0.02] rounded-lg p-2">
                    <p className="text-lg font-mono font-bold text-[#f5f5f5]">{cal.reviewed}</p>
                    <p className="text-[10px] text-[#555555] font-mono uppercase tracking-widest">Reviewed</p>
                  </div>
                  <div className="bg-[#22c55e]/5 rounded-lg p-2">
                    <p className="text-lg font-mono font-bold text-[#22c55e]">
                      {cal.reviewed > 0 ? `${(cal.true_positive_rate * 100).toFixed(0)}%` : '—'}
                    </p>
                    <p className="text-[10px] text-[#22c55e]/60 font-mono uppercase tracking-widest">True +</p>
                  </div>
                  <div className="bg-[#f59e0b]/5 rounded-lg p-2">
                    <p className="text-lg font-mono font-bold text-[#f59e0b]">
                      {cal.reviewed > 0 ? `${(cal.false_positive_rate * 100).toFixed(0)}%` : '—'}
                    </p>
                    <p className="text-[10px] text-[#f59e0b]/60 font-mono uppercase tracking-widest">False +</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-[#555555] mt-3 font-mono">
            In production, false positive rates feed back into triage threshold calibration via ML retraining.
          </p>
        </div>
      )}

      {/* Filters */}
      <div className="glass-card p-4">
        <div className="flex flex-wrap gap-3 items-center">
          <input
            type="text"
            placeholder="Search queries..."
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            className="px-3 py-1.5 bg-white/[0.02] border border-white/5 rounded-lg text-xs text-[#f5f5f5] placeholder-[#555555] focus:outline-none focus:border-white/15 w-48 font-mono transition-colors duration-150"
          />
          <select
            value={filters.use_case}
            onChange={(e) => setFilters((f) => ({ ...f, use_case: e.target.value }))}
            className="px-3 py-1.5 bg-white/[0.02] border border-white/5 rounded-lg text-xs text-[#888888] focus:outline-none focus:border-white/15 font-mono transition-colors duration-150"
          >
            <option value="">All Use Cases</option>
            <option value="hr_copilot">HR Helpdesk</option>
            <option value="banking_bot">Banking Bot</option>
            <option value="loan_decision">Loan Decision</option>
          </select>
          <select
            value={filters.risk_path}
            onChange={(e) => setFilters((f) => ({ ...f, risk_path: e.target.value }))}
            className="px-3 py-1.5 bg-white/[0.02] border border-white/5 rounded-lg text-xs text-[#888888] focus:outline-none focus:border-white/15 font-mono transition-colors duration-150"
          >
            <option value="">All Paths</option>
            <option value="green">Green</option>
            <option value="yellow">Yellow</option>
            <option value="red">Red</option>
          </select>
          <select
            value={filters.decision}
            onChange={(e) => setFilters((f) => ({ ...f, decision: e.target.value }))}
            className="px-3 py-1.5 bg-white/[0.02] border border-white/5 rounded-lg text-xs text-[#888888] focus:outline-none focus:border-white/15 font-mono transition-colors duration-150"
          >
            <option value="">All Decisions</option>
            <option value="ALLOW">Allow</option>
            <option value="EDIT">Edit</option>
            <option value="BLOCK">Block</option>
            <option value="ESCALATE">Escalate</option>
          </select>
          <button
            onClick={() => { setFilters({ use_case: '', risk_path: '', decision: '', search: '' }); }}
            className="px-3 py-1.5 text-[10px] text-[#555555] hover:text-[#888888] transition-colors duration-150 font-mono uppercase tracking-widest"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Audit Table */}
      <AuditTable records={records} onFeedback={handleFeedback} />
    </div>
  );
}

function StatCard({
  label,
  value,
  subValue,
  color,
  highlight,
}: {
  label: string;
  value: string;
  subValue?: string;
  color?: string;
  highlight?: boolean;
}) {
  const dotColor = color === 'green' ? 'bg-[#22c55e]' :
                   color === 'amber' ? 'bg-[#f59e0b]' :
                   color === 'red' ? 'bg-[#ef4444]' : '';

  const textColor = color === 'green' ? 'text-[#22c55e]' :
                    color === 'amber' ? 'text-[#f59e0b]' :
                    color === 'red' ? 'text-[#ef4444]' :
                    'text-[#888888]';

  return (
    <div className={`glass-card p-4 ${highlight ? 'border-[#ef4444]/20' : ''}`}>
      <div className="flex items-center justify-between mb-2">
        {dotColor && <span className={`w-2 h-2 rounded-full ${dotColor}`} />}
        {!dotColor && <span />}
        {subValue && (
          <span className={`text-[10px] font-mono ${textColor}`}>{subValue}</span>
        )}
      </div>
      <p className="text-2xl font-mono font-bold text-[#f5f5f5]">{value}</p>
      <p className="text-[10px] text-[#555555] mt-1 font-mono uppercase tracking-widest">{label}</p>
    </div>
  );
}
