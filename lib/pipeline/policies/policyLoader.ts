// =============================================================================
// Policy Loader — Loads and caches use-case policy configurations
// =============================================================================
// Production: This would load from a policy management service (e.g., OPA, 
// AWS Config) with versioning and hot-reload. For the prototype, we load
// from local JSON files.
// =============================================================================

import { PolicyConfig } from '@/types/sentinel';
import hrCopilot from './hr_copilot.json';
import bankingBot from './banking_bot.json';
import loanDecision from './loan_decision.json';

const policyCache: Map<string, PolicyConfig> = new Map();

const policies: Record<string, PolicyConfig> = {
  hr_copilot: hrCopilot as PolicyConfig,
  banking_bot: bankingBot as PolicyConfig,
  loan_decision: loanDecision as PolicyConfig,
};

/**
 * Load a policy configuration by use_case_id.
 * Results are cached after first load.
 * 
 * @throws Error if use_case_id is not found
 */
export function loadPolicy(useCaseId: string): PolicyConfig {
  if (policyCache.has(useCaseId)) {
    return policyCache.get(useCaseId)!;
  }

  const policy = policies[useCaseId];
  if (!policy) {
    throw new Error(
      `Unknown use_case_id: "${useCaseId}". Available: ${Object.keys(policies).join(', ')}`
    );
  }

  policyCache.set(useCaseId, policy);
  return policy;
}

/**
 * Get all available use case IDs
 */
export function getAvailableUseCases(): { id: string; name: string; description: string }[] {
  return Object.values(policies).map((p) => ({
    id: p.use_case_id,
    name: p.use_case_name,
    description: p.description,
  }));
}
