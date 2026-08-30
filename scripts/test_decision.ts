import { makeDecision } from '../lib/pipeline/layer4_decision';
import { PipelineContext } from '../types/sentinel';
import * as hr_copilot from '../lib/pipeline/policies/hr_copilot.json';

const ctx: PipelineContext = {
  use_case_id: 'hr_copilot',
  policy: hr_copilot as any,
  query: 'My aadhar is 2410 7434 1205',
  startTime: 0,
  pathAssigned: 'red',
  detectorResults: [],
  triage: {
    riskScores: { performance: 0, cost: 0, responsibility: 0.7 },
    path: 'red',
    reasons: ['PII: Aadhaar detected']
  }
} as any;

console.log(makeDecision(ctx));
