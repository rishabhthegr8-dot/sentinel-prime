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
    <div className="min-h-[calc(100vh-4rem)]">
      {/* Hero Section */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-cyan-500/5 via-transparent to-transparent" />
        <div className="max-w-5xl mx-auto px-6 py-12 relative">
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-xs font-medium mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              Accenture Innovation Challenge 2026 — ControlPlane.ai Track
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-4">
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-500">
                Sentinel Prime
              </span>
            </h1>
            <p className="text-lg text-gray-400 max-w-2xl mx-auto">
              AI Response Risk Checker — a model-agnostic proxy that scores every AI interaction 
              across <span className="text-emerald-400 font-medium">Performance</span>,{' '}
              <span className="text-amber-400 font-medium">Cost</span>, and{' '}
              <span className="text-rose-400 font-medium">Responsibility</span> risk dimensions.
            </p>
          </div>

          {/* Three-Path Visual */}
          <div className="grid grid-cols-3 gap-4 mb-10 max-w-3xl mx-auto">
            <div className="glass-card-sm p-4 text-center border-emerald-500/20">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center mx-auto mb-2 text-emerald-400">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <p className="text-sm font-semibold text-emerald-400">Green Path</p>
              <p className="text-[10px] text-gray-500 mt-1">~70% traffic • 0ms added</p>
              <p className="text-[10px] text-gray-400 mt-0.5">Instant pass, async audit</p>
            </div>
            <div className="glass-card-sm p-4 text-center border-amber-500/20">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center mx-auto mb-2 text-amber-400">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
              </div>
              <p className="text-sm font-semibold text-amber-400">Yellow Path</p>
              <p className="text-[10px] text-gray-500 mt-1">~25% traffic • +50-150ms</p>
              <p className="text-[10px] text-gray-400 mt-0.5">Cost control + checks</p>
            </div>
            <div className="glass-card-sm p-4 text-center border-rose-500/20">
              <div className="w-10 h-10 rounded-full bg-rose-500/20 flex items-center justify-center mx-auto mb-2 text-rose-400">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <p className="text-sm font-semibold text-rose-400">Red Path</p>
              <p className="text-[10px] text-gray-500 mt-1">~5% traffic • +1-3s</p>
              <p className="text-[10px] text-gray-400 mt-0.5">Full pipeline + can block</p>
            </div>
          </div>

          {/* Query Input */}
          <QueryInput onSubmit={handleSubmit} isLoading={isLoading} />

          {/* Error */}
          {error && (
            <div className="mt-6 p-4 glass-card border-rose-500/30 bg-rose-500/5">
              <p className="text-sm text-rose-400">
                <span className="font-semibold">Error:</span> {error}
              </p>
            </div>
          )}

          {/* Loading state */}
          {isLoading && (
            <div className="mt-8 glass-card p-8 flex flex-col items-center gap-4">
              <div className="w-12 h-12 rounded-full border-2 border-cyan-500/30 border-t-cyan-400 animate-spin" />
              <p className="text-sm text-gray-400">
                Running Sentinel Prime pipeline...
              </p>
              <div className="flex gap-2">
                <div className="w-2 h-2 rounded-full bg-cyan-400/40 animate-pulse" style={{ animationDelay: '0ms' }} />
                <div className="w-2 h-2 rounded-full bg-cyan-400/40 animate-pulse" style={{ animationDelay: '300ms' }} />
                <div className="w-2 h-2 rounded-full bg-cyan-400/40 animate-pulse" style={{ animationDelay: '600ms' }} />
              </div>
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
    </div>
  );
}
