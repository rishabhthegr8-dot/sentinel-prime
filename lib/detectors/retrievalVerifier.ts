// =============================================================================
// Retrieval Verifier — RAG-style factual verification (~300ms)
// =============================================================================
// Compares factual claims in the LLM response against local "source of truth"
// documents. Uses keyword overlap and simulated semantic matching.
// Red path only.
//
// Production: Replace with a real vector database (Pinecone, Weaviate, Chroma)
// + real embedding model for semantic search. The verification logic and
// interface remain the same.
// =============================================================================

import { DetectorResult } from '@/types/sentinel';
import fs from 'fs';
import path from 'path';

// Cache for source documents
let sourceDocsCache: { filename: string; content: string; keywords: string[] }[] | null = null;

/**
 * Load and cache source documents from data/source_docs/
 */
function loadSourceDocs(): { filename: string; content: string; keywords: string[] }[] {
  if (sourceDocsCache) return sourceDocsCache;

  const docsDir = path.join(process.cwd(), 'data', 'source_docs');
  const files = fs.readdirSync(docsDir).filter((f) => f.endsWith('.md'));

  sourceDocsCache = files.map((filename) => {
    const content = fs.readFileSync(path.join(docsDir, filename), 'utf-8');
    const keywords = extractKeywords(content);
    return { filename, content, keywords };
  });

  return sourceDocsCache;
}

/**
 * Extract significant keywords from text (simple tokenization + stopword removal).
 */
function extractKeywords(text: string): string[] {
  const stopwords = new Set([
    'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
    'should', 'may', 'might', 'shall', 'can', 'to', 'of', 'in', 'for',
    'on', 'with', 'at', 'by', 'from', 'as', 'into', 'through', 'during',
    'before', 'after', 'above', 'below', 'between', 'and', 'but', 'or',
    'not', 'no', 'nor', 'so', 'yet', 'both', 'each', 'all', 'any', 'few',
    'more', 'most', 'other', 'some', 'such', 'than', 'too', 'very', 'just',
    'also', 'now', 'here', 'there', 'then', 'once', 'if', 'that', 'this',
    'it', 'its', 'they', 'them', 'their', 'we', 'us', 'our', 'you', 'your',
    'he', 'him', 'his', 'she', 'her', 'i', 'me', 'my',
  ]);

  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s$%]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !stopwords.has(word))
    .filter((word, index, self) => self.indexOf(word) === index); // deduplicate
}

/**
 * Extract factual claims from a response (simplified sentence-level extraction).
 * 
 * Looks for sentences containing numbers, specific terms, or factual assertions.
 */
function extractClaims(text: string): string[] {
  const sentences = text
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);

  // Filter for sentences that look like factual claims
  const factualIndicators = [
    /\d+/,                          // Contains numbers
    /\$[\d,]+/,                     // Contains dollar amounts
    /\d+%/,                         // Contains percentages
    /(?:minimum|maximum|at least|up to|requires?|must|need)/i,
    /(?:fee|rate|cost|price|charge|balance|score|limit)/i,
    /(?:policy|requirement|eligibility|criteria|standard)/i,
  ];

  return sentences.filter((sentence) =>
    factualIndicators.some((indicator) => indicator.test(sentence))
  );
}

/**
 * Check if a claim is supported by source documents.
 * Uses keyword overlap as a proxy for semantic similarity.
 */
function verifyClaim(
  claim: string,
  docs: { filename: string; content: string; keywords: string[] }[]
): { supported: boolean; matchScore: number; source: string | null; matchedTerms: string[] } {
  const claimKeywords = extractKeywords(claim);
  
  let bestMatch = { score: 0, source: '', terms: [] as string[] };

  for (const doc of docs) {
    const matchedTerms = claimKeywords.filter((kw) => doc.keywords.includes(kw));
    const score = claimKeywords.length > 0 ? matchedTerms.length / claimKeywords.length : 0;

    // Also check for exact phrase matches (stronger signal)
    const lowerContent = doc.content.toLowerCase();
    const lowerClaim = claim.toLowerCase();
    
    // Look for specific numbers/values from the claim in the source doc
    const numbers = claim.match(/\$?[\d,]+\.?\d*%?/g) || [];
    const numbersFound = numbers.filter((n) => lowerContent.includes(n.toLowerCase()));
    const numberBonus = numbers.length > 0 ? (numbersFound.length / numbers.length) * 0.3 : 0;

    // Check for substring matches
    const words = lowerClaim.split(/\s+/);
    const trigrams: string[] = [];
    for (let i = 0; i < words.length - 2; i++) {
      trigrams.push(words.slice(i, i + 3).join(' '));
    }
    const trigramMatches = trigrams.filter((t) => lowerContent.includes(t));
    const trigramBonus = trigrams.length > 0 ? (trigramMatches.length / trigrams.length) * 0.2 : 0;

    const totalScore = Math.min(1, score + numberBonus + trigramBonus);

    if (totalScore > bestMatch.score) {
      bestMatch = { score: totalScore, source: doc.filename, terms: matchedTerms };
    }
  }

  return {
    supported: bestMatch.score >= 0.4,
    matchScore: Math.round(bestMatch.score * 1000) / 1000,
    source: bestMatch.score >= 0.2 ? bestMatch.source : null,
    matchedTerms: bestMatch.terms,
  };
}

/**
 * Run the retrieval verifier on an LLM response.
 * Extracts factual claims and checks each against source documents.
 * 
 * @param responseText - The LLM response to verify
 * @param useCaseId - The use case context
 */
export async function runRetrievalVerifier(
  responseText: string,
  useCaseId: string
): Promise<DetectorResult> {
  const startTime = performance.now();

  // Simulate ~300ms latency (realistic for vector DB search)
  await new Promise((resolve) => setTimeout(resolve, 300));

  const docs = loadSourceDocs();
  const claims = extractClaims(responseText);

  if (claims.length === 0) {
    return {
      name: 'retrievalVerifier',
      passed: true,
      score: 0.1,
      confidence: 0.5, // Low confidence — no claims to verify
      latency_ms: Math.round((performance.now() - startTime) * 100) / 100,
      phase: 'post-generation',
      details: {
        reason: 'No verifiable factual claims detected in response',
        claims_found: 0,
        use_case: useCaseId,
      },
    };
  }

  // Verify each claim
  const results = claims.map((claim) => ({
    claim: claim.substring(0, 100) + (claim.length > 100 ? '...' : ''),
    ...verifyClaim(claim, docs),
  }));

  const supportedClaims = results.filter((r) => r.supported).length;
  const unsupportedClaims = results.filter((r) => !r.supported);
  const verificationRate = claims.length > 0 ? supportedClaims / claims.length : 1;

  // Risk score: inverse of verification rate
  const riskScore = Math.max(0, Math.min(1, 1 - verificationRate));

  // Confidence based on number of claims checked and match quality
  const avgMatchScore = results.reduce((sum, r) => sum + r.matchScore, 0) / results.length;
  const confidence = Math.min(0.85, 0.4 + avgMatchScore * 0.5 + Math.min(claims.length * 0.05, 0.2));

  const passed = verificationRate >= 0.6;
  const latency = performance.now() - startTime;

  return {
    name: 'retrievalVerifier',
    passed,
    score: riskScore,
    confidence,
    latency_ms: Math.round(latency * 100) / 100,
    phase: 'post-generation',
    details: {
      total_claims: claims.length,
      supported_claims: supportedClaims,
      unsupported_claims: unsupportedClaims.length,
      verification_rate: Math.round(verificationRate * 1000) / 1000,
      unsupported_details: unsupportedClaims.slice(0, 5).map((r) => ({
        claim: r.claim,
        best_match_score: r.matchScore,
        closest_source: r.source,
      })),
      sources_checked: docs.map((d) => d.filename),
    },
  };
}
