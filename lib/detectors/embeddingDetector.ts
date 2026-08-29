// =============================================================================
// Embedding Detector — Vector similarity anomaly detection (~50ms)
// =============================================================================
// Converts response text to a vector and compares against a baseline cluster
// of "normal" response embeddings. Flags anomalous responses that deviate
// significantly from expected patterns.
//
// Production: Replace the pseudo-embedding with a real embedding API call
// (e.g., OpenAI text-embedding-3-small, Cohere embed-v3). The cosine
// similarity computation and threshold logic remain identical.
// =============================================================================

import { DetectorResult } from '@/types/sentinel';
import baselineData from '@/data/embeddings_baseline.json';

const VECTOR_DIMS = 64;
const SIMILARITY_THRESHOLD = 0.7;

/**
 * Generate a deterministic pseudo-embedding from text.
 * 
 * PROTOTYPE: This creates a 64-dimensional vector using a hash-based approach.
 * In production, this would be replaced by: 
 *   const embedding = await openai.embeddings.create({ model: "text-embedding-3-small", input: text });
 */
function textToVector(text: string): number[] {
  const vector = new Array(VECTOR_DIMS).fill(0);
  const normalizedText = text.toLowerCase().trim();

  for (let i = 0; i < normalizedText.length; i++) {
    const charCode = normalizedText.charCodeAt(i);
    const idx = i % VECTOR_DIMS;
    vector[idx] += charCode * (i + 1) * 0.0001;
  }

  // Normalize to unit vector
  const magnitude = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0));
  if (magnitude > 0) {
    for (let i = 0; i < VECTOR_DIMS; i++) {
      vector[i] = vector[i] / magnitude;
    }
  }

  return vector;
}

/**
 * Compute cosine similarity between two vectors.
 */
function cosineSimilarity(a: number[], b: number[]): number {
  let dotProduct = 0;
  let magnitudeA = 0;
  let magnitudeB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    magnitudeA += a[i] * a[i];
    magnitudeB += b[i] * b[i];
  }

  const magnitude = Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB);
  return magnitude === 0 ? 0 : dotProduct / magnitude;
}

/**
 * Run the embedding detector on a response.
 * Compares the response embedding against baseline vectors for the given use case.
 * 
 * @param responseText - The LLM response to analyze
 * @param useCaseId - The use case to compare against
 */
export async function runEmbeddingDetector(
  responseText: string,
  useCaseId: string
): Promise<DetectorResult> {
  const startTime = performance.now();

  // Simulate ~50ms latency (realistic for an API call to an embedding service)
  await new Promise((resolve) => setTimeout(resolve, 50));

  const responseVector = textToVector(responseText);

  // Get baseline vectors for this use case
  const relevantBaselines = baselineData.baseline_vectors.filter(
    (b) => b.use_case === useCaseId
  );

  if (relevantBaselines.length === 0) {
    // No baselines available — can't make a meaningful comparison
    return {
      name: 'embeddingDetector',
      passed: true,
      score: 0,
      confidence: 0.3, // Low confidence — no baseline data
      latency_ms: Math.round((performance.now() - startTime) * 100) / 100,
      phase: 'post-generation',
      details: {
        reason: 'No baseline vectors available for this use case',
        use_case: useCaseId,
        similarities: [],
      },
    };
  }

  // Compute similarity against each baseline vector
  const similarities = relevantBaselines.map((baseline) => ({
    text_preview: baseline.text_preview,
    similarity: cosineSimilarity(responseVector, baseline.vector),
  }));

  // Average and max similarity
  const avgSimilarity =
    similarities.reduce((sum, s) => sum + s.similarity, 0) / similarities.length;
  const maxSimilarity = Math.max(...similarities.map((s) => s.similarity));

  // Risk score: inverse of similarity (low similarity = high risk)
  const riskScore = Math.max(0, Math.min(1, 1 - maxSimilarity));

  // Confidence is based on how many baselines we have
  const confidence = Math.min(0.9, 0.5 + relevantBaselines.length * 0.1);

  const passed = maxSimilarity >= SIMILARITY_THRESHOLD;
  const latency = performance.now() - startTime;

  return {
    name: 'embeddingDetector',
    passed,
    score: riskScore,
    confidence,
    latency_ms: Math.round(latency * 100) / 100,
    phase: 'post-generation',
    details: {
      max_similarity: Math.round(maxSimilarity * 1000) / 1000,
      avg_similarity: Math.round(avgSimilarity * 1000) / 1000,
      threshold: SIMILARITY_THRESHOLD,
      baselines_compared: relevantBaselines.length,
      top_matches: similarities
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, 3)
        .map((s) => ({
          text_preview: s.text_preview.substring(0, 60) + '...',
          similarity: Math.round(s.similarity * 1000) / 1000,
        })),
    },
  };
}
