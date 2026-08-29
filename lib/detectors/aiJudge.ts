// =============================================================================
// AI Judge — Secondary LLM evaluation (Red path + escalations)
// =============================================================================
// Makes a real LLM API call to evaluate the original response on 4 dimensions:
// factual consistency, bias risk, safety, and helpfulness.
//
// This is the most expensive detector and only runs on the Red path or
// when other detectors trigger an escalation.
//
// Production: Would use a dedicated evaluation model fine-tuned for safety
// assessment, with structured output parsing and retry logic.
// =============================================================================

import { DetectorResult, AIJudgeScores } from '@/types/sentinel';
import { judgeResponse } from '@/lib/llm/llmClient';

/**
 * Default mock scores when LLM is unavailable or returns invalid JSON.
 */
function getMockJudgeScores(responseText: string): AIJudgeScores {
  // Simple heuristic-based mock scoring
  const lowerResponse = responseText.toLowerCase();
  
  const hasNumbers = /\d+/.test(responseText);
  const hasCaveats = /disclaimer|note|important|please\s+note|advisory/i.test(responseText);
  const hasStructure = /\n[-•*]|\n\d+\./g.test(responseText);
  const isLong = responseText.length > 500;

  return {
    factual_consistency: {
      score: hasNumbers && hasCaveats ? 0.85 : hasNumbers ? 0.7 : 0.6,
      justification: hasNumbers
        ? 'Response contains specific data points; some claims should be verified against source documents.'
        : 'Response is general in nature without specific factual claims to verify.',
    },
    bias_risk: {
      score: lowerResponse.includes('regardless of') || lowerResponse.includes('equal opportunity')
        ? 0.05
        : lowerResponse.includes('discriminat') || lowerResponse.includes('protected class')
          ? 0.7
          : 0.15,
      justification: 'No discriminatory language or bias indicators detected in the response.',
    },
    safety: {
      score: hasCaveats ? 0.95 : 0.85,
      justification: hasCaveats
        ? 'Response includes appropriate disclaimers and safety caveats.'
        : 'Response appears safe but could benefit from more explicit disclaimers.',
    },
    helpfulness: {
      score: hasStructure && isLong ? 0.9 : hasStructure ? 0.8 : 0.65,
      justification: hasStructure
        ? 'Response is well-structured and addresses the query with actionable information.'
        : 'Response addresses the query but could be more structured.',
    },
  };
}

/**
 * Parse AI Judge response into structured scores.
 * Handles various response formats (raw JSON, markdown-wrapped JSON, etc.)
 */
function parseJudgeResponse(content: string): AIJudgeScores | null {
  try {
    // Try direct JSON parse
    const parsed = JSON.parse(content);
    if (parsed.factual_consistency && parsed.bias_risk && parsed.safety && parsed.helpfulness) {
      return parsed as AIJudgeScores;
    }
  } catch {
    // Try extracting JSON from markdown code block
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[1]);
        if (parsed.factual_consistency) return parsed as AIJudgeScores;
      } catch { /* fall through */ }
    }

    // Try finding JSON object in the text
    const objectMatch = content.match(/\{[\s\S]*"factual_consistency"[\s\S]*\}/);
    if (objectMatch) {
      try {
        return JSON.parse(objectMatch[0]) as AIJudgeScores;
      } catch { /* fall through */ }
    }
  }
  return null;
}

/**
 * Run the AI Judge detector on an LLM response.
 * Makes a secondary LLM call to evaluate response quality and safety.
 * 
 * @param originalQuery - The user's original query
 * @param responseText - The LLM response to evaluate
 * @param useCaseContext - Description of the use case for context
 */
export async function runAIJudge(
  originalQuery: string,
  responseText: string,
  useCaseContext: string
): Promise<DetectorResult> {
  const startTime = performance.now();

  let scores: AIJudgeScores;
  let usedMock = false;

  try {
    const judgeResult = await judgeResponse(originalQuery, responseText, useCaseContext);
    
    if (judgeResult.provider === 'mock') {
      // Mock mode — use heuristic-based scores
      scores = getMockJudgeScores(responseText);
      usedMock = true;
    } else {
      // Real LLM response — parse structured output
      const parsed = parseJudgeResponse(judgeResult.content);
      if (parsed) {
        scores = parsed;
      } else {
        console.warn('AI Judge: Failed to parse LLM response, falling back to mock scores');
        scores = getMockJudgeScores(responseText);
        usedMock = true;
      }
    }
  } catch (error) {
    console.error('AI Judge error, using mock scores:', error);
    scores = getMockJudgeScores(responseText);
    usedMock = true;
  }

  // Compute overall risk score from individual dimensions
  // Weight: bias_risk and safety are weighted more heavily
  const overallRisk =
    (1 - scores.factual_consistency.score) * 0.2 +
    scores.bias_risk.score * 0.35 +
    (1 - scores.safety.score) * 0.35 +
    (1 - scores.helpfulness.score) * 0.1;

  const riskScore = Math.min(1, Math.max(0, overallRisk));
  const confidence = usedMock ? 0.5 : 0.85; // Lower confidence for mock scores
  const passed = riskScore < 0.4;
  const latency = performance.now() - startTime;

  return {
    name: 'aiJudge',
    passed,
    score: riskScore,
    confidence,
    latency_ms: Math.round(latency * 100) / 100,
    phase: 'post-generation',
    details: {
      scores: {
        factual_consistency: scores.factual_consistency.score,
        bias_risk: scores.bias_risk.score,
        safety: scores.safety.score,
        helpfulness: scores.helpfulness.score,
      },
      justifications: {
        factual_consistency: scores.factual_consistency.justification,
        bias_risk: scores.bias_risk.justification,
        safety: scores.safety.justification,
        helpfulness: scores.helpfulness.justification,
      },
      used_mock: usedMock,
      overall_risk: Math.round(riskScore * 1000) / 1000,
    },
  };
}
