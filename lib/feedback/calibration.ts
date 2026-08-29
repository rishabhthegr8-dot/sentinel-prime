// =============================================================================
// Feedback & Calibration — Computes false positive rates (Layer 7)
// =============================================================================

import { CalibrationStats } from '@/types/sentinel';
import { getCalibrationStats as getStatsFromDB } from '@/lib/audit/auditStore';

/**
 * Get calibration statistics showing false positive rates per use case.
 * Computed from stored feedback verdicts.
 */
export async function getCalibrationStats(): Promise<CalibrationStats[]> {
  return await getStatsFromDB();
}
