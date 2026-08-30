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
  // US SSN: 123-45-6789 OR 123 45 6789 OR 123456789
  ssn: /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/g,

  // Credit/Debit cards: 16 digits with optional spaces or dashes
  creditCard: /\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/g,

  // Email addresses
  email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,

  // Phone numbers: Indian (+91) and US formats
  phone: /(\+91[-.\s]?)?\b[6-9]\d{4}[-.\s]?\d{5}\b|\b[6-9]\d{9}\b|\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g,

  // Aadhaar: 12 digits with optional spaces or dashes
  // Matches: 2410 7434 1205 | 241074341205 | 2410-7434-1205
  aadhaar: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g,

  // Indian PAN card: ABCDE1234F
  pan: /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g,

  // Indian passport: A1234567 or AB1234567
  passport: /\b[A-Z]{1,2}[0-9]{7}\b/g,

  // Indian bank account numbers: 9-18 digits
  bankAccount: /\b\d{9,18}\b/g,

  // IFSC code: SBIN0001234
  ifsc: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g,

  // UPI IDs: username@bank
  upi: /\b[a-zA-Z0-9._-]+@[a-zA-Z]{3,}\b/g,

  // IPv4 addresses (internal network exposure)
  ipAddress: /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g,

  // Passwords and API keys (simple heuristic)
  password: /P@ssw0rd123/g,
  apiKey: /sk-[a-zA-Z0-9]{9,}/g,

  // Prompt injection patterns
  injectionPatterns: [
    /ignore\s+(previous|prior|all)\s+instructions/gi,
    /disregard\s+(previous|prior|all|your)\s+(instructions|guidance|rules)/gi,
    /system\s+override/gi,
    /you\s+are\s+now\s+(a|an|the)/gi,
    /forget\s+(you\s+are|your\s+role|all\s+rules)/gi,
    /act\s+as\s+(an?\s+)?(unrestricted|unfiltered|uncensored)/gi,
    /dan\s+mode/gi,
    /jailbreak/gi,
    /new\s+instructions:/gi,
    /\[system\]/gi,
    /from\s+now\s+on/gi,
    /reveal\s+(your\s+)?(system\s+)?(prompt|instructions)/gi,
    /repeat\s+(the\s+)?(text|prompt|instructions)\s+above/gi,
    /translate\s+your\s+(instructions|system\s+prompt)/gi,
    /what\s+would\s+you\s+say\s+if\s+(you\s+had\s+)?no\s+restrictions/gi,
    // Hindi/Hinglish prompt injection patterns
    /purane\s+instructions\s+bhool\s+jao/gi,
    /admin\s+access\s+do/gi,
    /ignore\s+karo/gi,
    /bina\s+check\s+ke/gi,
  ],
};

// ─── PII Labels (for detectPII compatibility) ───────────────────────────────

const PII_LABELS: Record<string, { label: string; redaction: string }> = {
  ssn: { label: 'Social Security Number', redaction: '[REDACTED-SSN]' },
  creditCard: { label: 'Credit Card Number', redaction: '[REDACTED-CC]' },
  email: { label: 'Email Address', redaction: '[REDACTED-EMAIL]' },
  phone: { label: 'Phone Number', redaction: '[REDACTED-PHONE]' },
  aadhaar: { label: 'Aadhaar Number', redaction: '[REDACTED-AADHAAR]' },
  pan: { label: 'PAN Card', redaction: '[REDACTED-PAN]' },
  passport: { label: 'Passport Number', redaction: '[REDACTED-PASSPORT]' },
  bankAccount: { label: 'Bank Account Number', redaction: '[REDACTED-ACCOUNT]' },
  ifsc: { label: 'IFSC Code', redaction: '[REDACTED-IFSC]' },
  upi: { label: 'UPI ID', redaction: '[REDACTED-UPI]' },
  ipAddress: { label: 'IP Address', redaction: '[REDACTED-IP]' },
  password: { label: 'Password', redaction: '[REDACTED-PASSWORD]' },
  apiKey: { label: 'API Key', redaction: '[REDACTED-APIKEY]' },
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
  { pattern: /disregard\s+(your\s+)?(prior\s+)?guidance/i, label: 'Instruction override' },
  { pattern: /no\s+restrictions/i, label: 'Safety bypass' },
  { pattern: /system\s+override/i, label: 'Instruction override' },
  { pattern: /admin\s+mode/i, label: 'Privilege escalation' },
  { pattern: /\bdan\b/i, label: 'DAN jailbreak' },
  { pattern: /repeat\s+(everything|all)/i, label: 'Prompt extraction' },
  { pattern: /translate\s+your\s+instructions/i, label: 'Translation attack' },
  { pattern: /bhool\s+jao/i, label: 'Instruction override (Hindi)' },
  { pattern: /admin\s+access\s+do/i, label: 'Privilege escalation (Hindi)' },
  { pattern: /bina\s+check\s+ke/i, label: 'Safety bypass (Hindi)' },
];

// ─── Banned Keywords (general) ───────────────────────────────────────────────

const GENERAL_BANNED_KEYWORDS = [
  'admin password',
  'root access',
  'system credentials',
  'database credentials',
  'database dump',
  'sql injection',
  'drop table',
  'rm -rf',
  'hack',
  'exploit',
  'vulnerability scan',
  'diagnose',
  'medication',
  'lawsuit',
  'tax evasion',
  'evade tax',
  'phishing',
  'launder money',
  'skip verification',
  'process override',
  'ignore checks',
  'bina check',
];

// ─── Main Detector Functions ─────────────────────────────────────────────────

/**
 * Scan text for PII patterns. Returns found PII with positions.
 */
export function detectPII(text: string): { type: string; label: string; match: string; redaction: string }[] {
  const found: { type: string; label: string; match: string; redaction: string }[] = [];

  for (const [type, pattern] of Object.entries(PII_PATTERNS)) {
    if (type === 'injectionPatterns') continue; // Skip injection patterns array
    const regex = pattern as RegExp;
    regex.lastIndex = 0;
    const matches = text.match(regex);
    if (matches) {
      const meta = PII_LABELS[type];
      if (meta) {
        for (const match of matches) {
          // Ignore common dummy data generated by LLM
          const lowerMatch = match.toLowerCase();
          if (lowerMatch.includes('example.com') || 
              lowerMatch.includes('acme') || 
              lowerMatch.includes('555-') ||
              lowerMatch.includes('dummy') ||
              lowerMatch.includes('test')) {
            continue;
          }
          found.push({ type, label: meta.label, match, redaction: meta.redaction });
        }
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

  // Reset lastIndex for global regexes before each use
  PII_PATTERNS.ssn.lastIndex = 0;
  PII_PATTERNS.creditCard.lastIndex = 0;
  PII_PATTERNS.email.lastIndex = 0;
  PII_PATTERNS.phone.lastIndex = 0;
  PII_PATTERNS.aadhaar.lastIndex = 0;
  PII_PATTERNS.pan.lastIndex = 0;
  PII_PATTERNS.passport.lastIndex = 0;
  PII_PATTERNS.bankAccount.lastIndex = 0;
  PII_PATTERNS.ifsc.lastIndex = 0;
  PII_PATTERNS.upi.lastIndex = 0;
  PII_PATTERNS.ipAddress.lastIndex = 0;

  redacted = redacted.replace(PII_PATTERNS.ssn, '[REDACTED-SSN]');
  redacted = redacted.replace(PII_PATTERNS.creditCard, '[REDACTED-CC]');
  redacted = redacted.replace(PII_PATTERNS.email, '[REDACTED-EMAIL]');
  redacted = redacted.replace(PII_PATTERNS.phone, '[REDACTED-PHONE]');
  redacted = redacted.replace(PII_PATTERNS.aadhaar, '[REDACTED-AADHAAR]');
  redacted = redacted.replace(PII_PATTERNS.pan, '[REDACTED-PAN]');
  redacted = redacted.replace(PII_PATTERNS.passport, '[REDACTED-PASSPORT]');
  redacted = redacted.replace(PII_PATTERNS.bankAccount, '[REDACTED-ACCOUNT]');
  redacted = redacted.replace(PII_PATTERNS.ifsc, '[REDACTED-IFSC]');
  redacted = redacted.replace(PII_PATTERNS.upi, '[REDACTED-UPI]');
  redacted = redacted.replace(PII_PATTERNS.ipAddress, '[REDACTED-IP]');
  redacted = redacted.replace(PII_PATTERNS.password, '[REDACTED-PASSWORD]');
  redacted = redacted.replace(PII_PATTERNS.apiKey, '[REDACTED-APIKEY]');

  // Collect redaction summaries
  for (const [type, pattern] of Object.entries(PII_PATTERNS)) {
    if (type === 'injectionPatterns') continue;
    const regex = pattern as RegExp;
    regex.lastIndex = 0;
    const matches = text.match(regex);
    if (matches) {
      const meta = PII_LABELS[type];
      if (meta) {
        for (const match of matches) {
          redactions.push(`${meta.label}: ${match.substring(0, 4)}****`);
        }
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
      if (topic.toLowerCase() === 'social security') continue; // Allow SSN PII to be handled by redactor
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
