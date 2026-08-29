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
      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="flex items-center justify-center gap-3 py-20">
          <div className="w-8 h-8 rounded-full border-2 border-cyan-500/30 border-t-cyan-400 animate-spin" />
          <span className="text-gray-400">Loading dashboard...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-100">Audit Dashboard</h1>
        <p className="text-sm text-gray-400 mt-1">
          Layer 6 — Immutable audit log with Layer 7 calibration feedback
        </p>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
          <StatCard
            label="Total Requests"
            value={stats.total_requests.toString()}
            icon="📊"
          />
          <StatCard
            label="Green Path"
            value={stats.requests_by_path.green.toString()}
            subValue={stats.total_requests > 0 ? `${((stats.requests_by_path.green / stats.total_requests) * 100).toFixed(0)}%` : '0%'}
            color="emerald"
            icon="🟢"
          />
          <StatCard
            label="Yellow Path"
            value={stats.requests_by_path.yellow.toString()}
            subValue={stats.total_requests > 0 ? `${((stats.requests_by_path.yellow / stats.total_requests) * 100).toFixed(0)}%` : '0%'}
            color="amber"
            icon="🟡"
          />
          <StatCard
            label="Red Path"
            value={stats.requests_by_path.red.toString()}
            subValue={stats.total_requests > 0 ? `${((stats.requests_by_path.red / stats.total_requests) * 100).toFixed(0)}%` : '0%'}
            color="rose"
            icon="🔴"
          />
          <StatCard
            label="Block Rate"
            value={`${(stats.block_rate * 100).toFixed(1)}%`}
            icon="🛡️"
          />
          <StatCard
            label="Pending Review"
            value={stats.flagged_for_review.toString()}
            icon="⚡"
            highlight={stats.flagged_for_review > 0}
          />
        </div>
      )}

      {/* Latency & Decision Stats */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Avg Latency by Path */}
          <div className="glass-card p-5">
            <h3 className="text-sm font-semibold text-gray-300 mb-4">Avg Latency by Path</h3>
            <div className="space-y-3">
              {(['green', 'yellow', 'red'] as const).map((path) => {
                const latency = stats.avg_latency_by_path[path];
                const maxLatency = Math.max(...Object.values(stats.avg_latency_by_path), 1);
                const colors = {
                  green: 'from-emerald-400 to-emerald-500',
                  yellow: 'from-amber-400 to-amber-500',
                  red: 'from-rose-400 to-rose-500',
                };
                return (
                  <div key={path} className="flex items-center gap-3">
                    <span className="text-xs text-gray-400 w-14 capitalize">{path}</span>
                    <div className="flex-1 h-5 bg-white/5 rounded-lg overflow-hidden">
                      <div
                        className={`h-full bg-gradient-to-r ${colors[path]} rounded-lg flex items-center justify-end px-2 transition-all duration-700`}
                        style={{ width: `${Math.max(5, (latency / maxLatency) * 100)}%` }}
                      >
                        <span className="text-[10px] font-mono text-white/90">
                          {latency}ms
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Decision Distribution */}
          <div className="glass-card p-5">
            <h3 className="text-sm font-semibold text-gray-300 mb-4">Decision Distribution</h3>
            <div className="grid grid-cols-2 gap-3">
              {(['allow', 'edit', 'block', 'escalate'] as const).map((d) => {
                const count = stats.decisions[d];
                const colors = {
                  allow: 'text-emerald-400 bg-emerald-500/10',
                  edit: 'text-amber-400 bg-amber-500/10',
                  block: 'text-rose-400 bg-rose-500/10',
                  escalate: 'text-orange-400 bg-orange-500/10',
                };
                return (
                  <div key={d} className={`rounded-lg p-3 ${colors[d]}`}>
                    <p className="text-2xl font-bold">{count}</p>
                    <p className="text-xs uppercase font-semibold tracking-wider mt-1">{d}</p>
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
          <h3 className="text-sm font-semibold text-gray-300 mb-4 flex items-center gap-2">
            <span>📐</span> Calibration Stats (Layer 7 — Feedback Loop)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {calibration.map((cal) => (
              <div key={cal.use_case} className="glass-card-sm p-4">
                <p className="text-xs font-semibold text-gray-300 mb-3 capitalize">
                  {cal.use_case.replace('_', ' ')}
                </p>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="bg-white/5 rounded-lg p-2">
                    <p className="text-lg font-bold text-gray-200">{cal.total_flagged}</p>
                    <p className="text-[10px] text-gray-500">Flagged</p>
                  </div>
                  <div className="bg-white/5 rounded-lg p-2">
                    <p className="text-lg font-bold text-gray-200">{cal.reviewed}</p>
                    <p className="text-[10px] text-gray-500">Reviewed</p>
                  </div>
                  <div className="bg-emerald-500/10 rounded-lg p-2">
                    <p className="text-lg font-bold text-emerald-400">
                      {cal.reviewed > 0 ? `${(cal.true_positive_rate * 100).toFixed(0)}%` : '—'}
                    </p>
                    <p className="text-[10px] text-emerald-500">True Positive</p>
                  </div>
                  <div className="bg-amber-500/10 rounded-lg p-2">
                    <p className="text-lg font-bold text-amber-400">
                      {cal.reviewed > 0 ? `${(cal.false_positive_rate * 100).toFixed(0)}%` : '—'}
                    </p>
                    <p className="text-[10px] text-amber-500">False Positive</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-gray-600 mt-3">
            💡 In production, false positive rates would feed back into triage threshold calibration via ML retraining.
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
            className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-cyan-500/30 w-48"
          />
          <select
            value={filters.use_case}
            onChange={(e) => setFilters((f) => ({ ...f, use_case: e.target.value }))}
            className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-sm text-gray-300 focus:outline-none focus:border-cyan-500/30"
          >
            <option value="">All Use Cases</option>
            <option value="hr_copilot">HR Helpdesk</option>
            <option value="banking_bot">Banking Bot</option>
            <option value="loan_decision">Loan Decision</option>
          </select>
          <select
            value={filters.risk_path}
            onChange={(e) => setFilters((f) => ({ ...f, risk_path: e.target.value }))}
            className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-sm text-gray-300 focus:outline-none focus:border-cyan-500/30"
          >
            <option value="">All Paths</option>
            <option value="green">Green</option>
            <option value="yellow">Yellow</option>
            <option value="red">Red</option>
          </select>
          <select
            value={filters.decision}
            onChange={(e) => setFilters((f) => ({ ...f, decision: e.target.value }))}
            className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-sm text-gray-300 focus:outline-none focus:border-cyan-500/30"
          >
            <option value="">All Decisions</option>
            <option value="ALLOW">Allow</option>
            <option value="EDIT">Edit</option>
            <option value="BLOCK">Block</option>
            <option value="ESCALATE">Escalate</option>
          </select>
          <button
            onClick={() => { setFilters({ use_case: '', risk_path: '', decision: '', search: '' }); }}
            className="px-3 py-1.5 text-xs text-gray-400 hover:text-gray-200 transition-colors"
          >
            Clear filters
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
  icon,
  color,
  highlight,
}: {
  label: string;
  value: string;
  subValue?: string;
  icon: string;
  color?: string;
  highlight?: boolean;
}) {
  return (
    <div className={`glass-card p-4 ${highlight ? 'border-orange-500/30' : ''}`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-lg">{icon}</span>
        {subValue && (
          <span className={`text-xs font-mono ${
            color === 'emerald' ? 'text-emerald-400' :
            color === 'amber' ? 'text-amber-400' :
            color === 'rose' ? 'text-rose-400' :
            'text-gray-400'
          }`}>{subValue}</span>
        )}
      </div>
      <p className="text-2xl font-bold text-gray-100">{value}</p>
      <p className="text-xs text-gray-500 mt-1">{label}</p>
    </div>
  );
}
