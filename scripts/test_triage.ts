import { triageRequest } from '../lib/pipeline/layer2_triage';
import { runHeuristicDetector } from '../lib/detectors/heuristicDetector';
import * as hr_copilot from '../lib/pipeline/policies/hr_copilot.json';

const query = 'How do I reset my VPN password';
const ctx = { query, data_sensitivity_level: 'medium' } as any;

console.log(triageRequest(ctx));
runHeuristicDetector(query, hr_copilot as any, 'pre-generation').then(console.log);
