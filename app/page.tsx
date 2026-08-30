'use client';

import { useState } from 'react';
import QueryInput from '@/components/QueryInput';
import PipelineVisualizer from '@/components/PipelineVisualizer';
import { PipelineResult } from '@/types/sentinel';

export default function Home() {
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (query: string, useCaseId: string) => {
    setIsLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch('/api/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, use_case_id: useCaseId }),
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Pipeline request failed');
      }

      const data: PipelineResult = await response.json();
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)]">
      <div className="max-w-[900px] mx-auto px-6 py-16">
        {/* Header */}
        <div className="mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white/[0.03] border border-white/5 text-[#888888] text-[10px] font-mono uppercase tracking-widest mb-6">
            <span className="w-1 h-1 rounded-full bg-[#22c55e] animate-pulse" />
            Accenture Innovation Challenge 2026
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-4 text-[#f5f5f5]">
            Sentinel Prime
          </h1>
          <p className="text-sm text-[#888888] max-w-xl leading-relaxed">
            AI Response Risk Checker — a model-agnostic proxy that scores every AI interaction
            across{' '}
            <span className="text-[#22c55e] font-medium">Performance</span>,{' '}
            <span className="text-[#f59e0b] font-medium">Cost</span>, and{' '}
            <span className="text-[#ef4444] font-medium">Responsibility</span> risk dimensions.
          </p>
        </div>

        {/* Three-Path Cards */}
        <div className="grid grid-cols-3 gap-3 mb-12">
          <div className="glass-card p-4 border-l-2 border-l-[#22c55e]/30">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-2 h-2 rounded-full bg-[#22c55e]" />
              <span className="text-xs font-medium text-[#f5f5f5]">Green Path</span>
            </div>
            <span className="text-[10px] font-mono text-[#555555]">0ms added</span>
          </div>
          <div className="glass-card p-4 border-l-2 border-l-[#f59e0b]/30">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-2 h-2 rounded-full bg-[#f59e0b]" />
              <span className="text-xs font-medium text-[#f5f5f5]">Yellow Path</span>
            </div>
            <span className="text-[10px] font-mono text-[#555555]">+50-150ms</span>
          </div>
          <div className="glass-card p-4 border-l-2 border-l-[#ef4444]/30">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-2 h-2 rounded-full bg-[#ef4444]" />
              <span className="text-xs font-medium text-[#f5f5f5]">Red Path</span>
            </div>
            <span className="text-[10px] font-mono text-[#555555]">+1-3s</span>
          </div>
        </div>

        {/* Query Input */}
        <QueryInput onSubmit={handleSubmit} isLoading={isLoading} />

        {/* Error */}
        {error && (
          <div className="mt-6 p-4 glass-card border-[#ef4444]/20 bg-[#ef4444]/[0.03]">
            <p className="text-xs text-[#ef4444] font-mono">
              <span className="font-bold uppercase tracking-widest">Error:</span> {error}
            </p>
          </div>
        )}

        {/* Loading state */}
        {isLoading && (
          <div className="mt-8 glass-card p-8 flex flex-col items-center gap-4">
            <div className="w-8 h-8 rounded-full border border-white/10 border-t-[#f5f5f5] animate-spin" />
            <p className="text-xs text-[#555555] font-mono uppercase tracking-widest">
              Running pipeline...
            </p>
          </div>
        )}

        {/* Pipeline Results */}
        {result && !isLoading && (
          <div className="mt-8">
            <PipelineVisualizer result={result} />
          </div>
        )}
      </div>
    </div>
  );
}
