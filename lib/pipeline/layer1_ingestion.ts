// =============================================================================
// Layer 1 — Ingestion & Context Enrichment
// =============================================================================
// Tags each query with context metadata and loads the relevant policy config.
// This is the entry point of the pipeline.
//
// Production: Would pull user context from session stores, geography from IP,
// data sensitivity from data classification services, and session history
// from conversation databases.
// =============================================================================

import { PipelineContext } from '@/types/sentinel';
import { loadPolicy } from '@/lib/pipeline/policies/policyLoader';

/**
 * Enrich a raw query with context metadata and policy configuration.
 * 
 * @param query - The raw user query
 * @param useCaseId - The use case identifier
 * @returns Enriched PipelineContext ready for triage
 */
export function ingestAndEnrich(query: string, useCaseId: string): PipelineContext {
  const policy = loadPolicy(useCaseId);

  // Determine data sensitivity from policy
  const sensitivityMap: Record<string, 'low' | 'medium' | 'high' | 'critical'> = {
    hr_copilot: 'low',
    banking_bot: 'high',
    loan_decision: 'critical',
  };

  return {
    query,
    use_case_id: useCaseId,

    // Context enrichment
    // Production: These would be pulled from authentication, session, and geo-IP services
    user_role: useCaseId === 'loan_decision' ? 'loan_officer' : 'end_user',
    geography: 'US',
    session_history: [], // Prototype: no session history
    data_sensitivity_level: sensitivityMap[useCaseId] || 'medium',
    policy,

    // Processing state (populated later in pipeline)
    llmCalled: false,
    detectorResults: [],
    startTime: performance.now(),
  };
}
