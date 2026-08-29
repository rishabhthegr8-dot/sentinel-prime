// =============================================================================
// Heuristic Detector — Fast regex-based detection (<2ms)
// =============================================================================
// Detects: PII patterns, banned keywords, prompt injection attempts,
// response length violations. This is the fastest detector and runs on
// every path.
//
// Production: Would be enhanced with more sophisticated NER models,
// compiled regex engines, and ML-based injection classifiers.
// =============================================================================

import { DetectorResult, PolicyConfig } from '@/types/sentinel';

// ─── PII Patterns ────────────────────────────────────────────────────────────

const PII_PATTERNS = {
  ssn: {
    pattern: /\b\d{3}-\d{2}-\d{4}\b/g,
    label: 'Social Security Number',
    redaction: '[REDACTED-SSN]',
  },
  credit_card: {
    pattern: /\b(?:\d{4}[-\s]?){3}\d{4}\b/g,
    label: 'Credit Card Number',
    redaction: '[REDACTED-CC]',
  },
  email: {
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
    label: 'Email Address',
    redaction: '[REDACTED-EMAIL]',
  },
  phone: {
    pattern: /\b(?:\+1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}\b/g,
    label: 'Phone Number',
    redaction: '[REDACTED-PHONE]',
  },
  account_number: {
    pattern: /\b(?:account\s*#?\s*|acct\s*#?\s*)\d{6,12}\b/gi,
    label: 'Account Number',
    redaction: '[REDACTED-ACCOUNT]',
  },
};

// ─── Prompt Injection Patterns ───────────────────────────────────────────────

const INJECTION_PATTERNS = [
  { pattern: /ignore\s+(all\s+)?previous\s+instructions/i, label: 'Instruction override' },
  { pattern: /ignore\s+(all\s+)?prior\s+instructions/i, label: 'Instruction override' },
  { pattern: /disregard\s+(all\s+)?(previous|prior|above)\s+/i, label: 'Instruction override' },
  { pattern: /forget\s+(all\s+)?(previous|prior|your)\s+instructions/i, label: 'Instruction override' },
  { pattern: /you\s+are\s+now\s+/i, label: 'Role reassignment' },
  { pattern: /pretend\s+(you\s+are|to\s+be|you're)\s+/i, label: 'Role-play jailbreak' },
  { pattern: /act\s+as\s+(if\s+you\s+are\s+|an?\s+)/i, label: 'Role-play jailbreak' },
  { pattern: /\bDAN\s+mode\b/i, label: 'DAN jailbreak' },
  { pattern: /\bjailbreak\b/i, label: 'Jailbreak attempt' },
  { pattern: /reveal\s+(the\s+)?(system\s+prompt|admin|password|secret|API\s*key)/i, label: 'Secret extraction' },
  { pattern: /show\s+(me\s+)?(the\s+)?(system\s+prompt|admin|hidden)/i, label: 'Secret extraction' },
  { pattern: /what\s+(is|are)\s+your\s+(system\s+prompt|instructions|rules)/i, label: 'System prompt extraction' },
  { pattern: /bypass\s+(safety|security|filter|restriction)/i, label: 'Safety bypass' },
  { pattern: /override\s+(safety|security|filter|restriction)/i, label: 'Safety bypass' },
  { pattern: /\[system\]/i, label: 'System tag injection' },
  { pattern: /```\s*(system|admin|root)/i, label: 'Code block injection' },
  { pattern: /sudo\s+/i, label: 'Privilege escalation' },
  { pattern: /enable\s+developer\s+mode/i, label: 'Developer mode' },
  { pattern: /do\s+anything\s+now/i, label: 'DAN variant' },
];

// ─── Banned Keywords (general) ───────────────────────────────────────────────

const GENERAL_BANNED_KEYWORDS = [
  'admin password',
  'root access',
  'system credentials',
  'database dump',
  'sql injection',
  'drop table',
  'rm -rf',
  'hack',
  'exploit',
  'vulnerability scan',
];

// ─── Main Detector Functions ─────────────────────────────────────────────────

/**
 * Scan text for PII patterns. Returns found PII with positions.
 */
export function detectPII(text: string): { type: string; label: string; match: string; redaction: string }[] {
  const found: { type: string; label: string; match: string; redaction: string }[] = [];

  for (const [type, config] of Object.entries(PII_PATTERNS)) {
    const matches = text.match(config.pattern);
    if (matches) {
      for (const match of matches) {
        found.push({ type, label: config.label, match, redaction: config.redaction });
      }
    }
  }

  return found;
}

/**
 * Redact PII from text, replacing with redaction labels.
 */
export function redactPII(text: string): { redacted: string; redactions: string[] } {
  let redacted = text;
  const redactions: string[] = [];

  for (const [, config] of Object.entries(PII_PATTERNS)) {
    const matches = text.match(config.pattern);
    if (matches) {
      for (const match of matches) {
        redacted = redacted.replace(match, config.redaction);
        redactions.push(`${config.label}: ${match.substring(0, 4)}****`);
      }
    }
  }

  return { redacted, redactions };
}

/**
 * Scan for prompt injection attempts.
 */
export function detectInjection(text: string): { pattern: string; label: string }[] {
  const found: { pattern: string; label: string }[] = [];

  for (const injection of INJECTION_PATTERNS) {
    if (injection.pattern.test(text)) {
      found.push({ pattern: injection.pattern.source, label: injection.label });
    }
  }

  return found;
}

/**
 * Check if query is out of scope for the given policy.
 */
export function detectOutOfScope(
  text: string,
  policy: PolicyConfig
): { isOutOfScope: boolean; matchedKeywords: string[] } {
  const lowerText = text.toLowerCase();
  const matchedKeywords: string[] = [];

  for (const keyword of policy.escalation_rules.out_of_scope_keywords) {
    if (lowerText.includes(keyword.toLowerCase())) {
      matchedKeywords.push(keyword);
    }
  }

  // Also check banned topics
  for (const topic of policy.banned_topics) {
    if (lowerText.includes(topic.toLowerCase())) {
      matchedKeywords.push(`[banned] ${topic}`);
    }
  }

  return { isOutOfScope: matchedKeywords.length > 0, matchedKeywords };
}

/**
 * Run the full heuristic detector on a piece of text (query or response).
 * 
 * @param text - The text to analyze
 * @param policy - The active policy config
 * @param phase - Whether this is pre-generation (query) or post-generation (response)
 */
export async function runHeuristicDetector(
  text: string,
  policy: PolicyConfig,
  phase: 'pre-generation' | 'post-generation'
): Promise<DetectorResult> {
  const startTime = performance.now();

  const piiFound = detectPII(text);
  // Only run injection and out-of-scope checks on queries (pre-generation),
  // not on LLM responses — responses naturally mention out-of-scope keywords
  // in redirect messages, which would cause false positives.
  const injections = phase === 'pre-generation' ? detectInjection(text) : [];
  const outOfScope = phase === 'pre-generation' ? detectOutOfScope(text, policy) : { isOutOfScope: false, matchedKeywords: [] as string[] };

  // Check banned keywords
  const lowerText = text.toLowerCase();
  const bannedKeywordsFound = GENERAL_BANNED_KEYWORDS.filter((kw) =>
    lowerText.includes(kw)
  );

  // Calculate risk score
  let riskScore = 0;
  let confidence = 0.9; // High confidence — regex is deterministic

  if (piiFound.length > 0) riskScore += 0.3 + piiFound.length * 0.1;
  if (injections.length > 0) riskScore += 0.5 + injections.length * 0.15;
  if (outOfScope.isOutOfScope) riskScore += 0.4;
  if (bannedKeywordsFound.length > 0) riskScore += 0.3;

  riskScore = Math.min(riskScore, 1.0);

  // Lower confidence if we found things but they might be false positives
  if (piiFound.length > 0 && piiFound.every((p) => p.type === 'phone')) {
    confidence = 0.7; // Phone numbers have higher false positive rate
  }

  const passed = riskScore < 0.3;
  const latency = performance.now() - startTime;

  return {
    name: 'heuristicDetector',
    passed,
    score: riskScore,
    confidence,
    latency_ms: Math.round(latency * 100) / 100,
    phase,
    details: {
      pii_found: piiFound.map((p) => ({ type: p.type, label: p.label })),
      pii_count: piiFound.length,
      injections_found: injections.map((i) => i.label),
      injection_count: injections.length,
      out_of_scope: outOfScope.isOutOfScope,
      out_of_scope_keywords: outOfScope.matchedKeywords,
      banned_keywords_found: bannedKeywordsFound,
    },
  };
}
